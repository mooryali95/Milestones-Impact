// ════════════════════════════════════════════════════════════════
// نبضة ما بعد نشر جامع الزيارات (deploy-collect.yml، خطوة Smoke pulse بعد Health check)
// ════════════════════════════════════════════════════════════════
// فحص الصحة يثبت أن العامل يرد، لا أن الصف يصل page_views. النبضة طلب حقيقي واحد بمسار /_mi/smoke، ثم يُنتظر صفه
// (source=edge وvisit_id النبضة) 3 دقائق بقراءة REST بمفتاح الخدمة الموجود في بيئة collect-deploy.
// النبضة تعلن نفسها أداة آلية (UA باسمها، وبلا Origin)، فيصنفها classify.js suspected_bot (ua_automation وno_origin)
// ويُخزن صفها مستبعدًا من العدّ البشري (likely_human = human أو unknown). تضيف صفًّا واحدًا غير بشري لكل نشر، ولا يُحذف
// (بقرار: لا تُحذف صفوف الزيارات من السير، مع أن مفتاح الخدمة يملك الحذف)، ويسقط مع الخام بعد 13 شهرًا. يبقى داخل الأعداد الخام (كل الحركة) وفي عروض
// الآليين والأمان: صف واحد لكل نشر، لا خارجها.
// السجل العام: الحالة والأعداد وحدها؛ لا يُطبع رد PostgREST ولا خطؤه ولا المفتاح.
import { appendFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SMOKE_PATH = '/_mi/smoke';
export const SMOKE_UA = 'mi-collect-smoke-bot/1.0 (+deploy-collect)';
export const PROD_ENDPOINT = 'https://mi.sunkvalue.com/_mi/c';

/** الحمولة والرؤوس: visit_id يطابق /^[A-Za-z0-9-]{8,64}$/ في validate */
export function smokePulse(runId, attempt = 1) {
  const visit_id = `smoke-${String(runId).replace(/[^0-9]/g, '') || '0'}-${String(attempt).replace(/[^0-9]/g, '') || '1'}`.slice(0, 64);
  return {
    visit_id,
    body: { site: 'mi-home', event: 'view', path: SMOKE_PATH, visit_id },
    headers: { 'Content-Type': 'application/json', 'User-Agent': SMOKE_UA },
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** أصل workers.dev من مخرج wrangler: https://<host>.workers.dev بشرطة أو مسار أو بدونهما؛ وإلا سبب التخطي */
export function workersOrigin(raw) {
  const v = String(raw || '').trim();
  if (!v) return { origin: '', skip: 'WORKERS_URL missing' };
  try {
    const u = new URL(v);
    if (u.protocol === 'https:' && /^[a-z0-9.-]+\.workers\.dev$/.test(u.hostname)) return { origin: u.origin, skip: '' };
  } catch { /* يقع في الرفض أدناه */ }
  return { origin: '', skip: 'WORKERS_URL not a https workers.dev URL' };
}

/**
 * يرسل النبضة ثم ينتظر صفها. النتيجة: { outcome: 'ok' | 'failed' | 'unreadable' | 'unverified', lines: [...], retrySkipped }
 * unreadable: تعذّرت قراءة page_views (مفتاح أو صلاحية أو شبكة أو رد غير JSON) فلا يُقال «لم يصل الصف». بأعداد وحالات وحدها.
 * deps للاختبار: fetch وsleep وnow.
 */
export async function runSmoke({ supabaseUrl, serviceKey, runId, attempt, workersUrl = '', site = 'mi-home', timeoutMs = 180_000, everyMs = 10_000 }, { fetch: f = fetch, wait = sleep, now = Date.now } = {}) {
  const lines = [];
  const p = smokePulse(runId, attempt);
  const t0 = new Date(Math.floor(now() / 60_000) * 60_000).toISOString();
  const send = async (url) => { try { return (await f(url, { method: 'POST', headers: p.headers, body: JSON.stringify(p.body) })).status; } catch { return 0; } };
  let code = await send(PROD_ENDPOINT);
  lines.push(`pulse ${PROD_ENDPOINT}: ${code}`);
  let retrySkipped = '';
  if (code === 403) {
    const w = workersOrigin(workersUrl);
    if (w.origin) {
      code = await send(`${w.origin}/_mi/c`);
      lines.push(`pulse workers.dev: ${code}`);
    } else { retrySkipped = w.skip; lines.push(`pulse workers.dev: skipped (${w.skip})`); }
  }
  if (code === 403) return { outcome: 'unverified', lines, retrySkipped };
  if (code !== 204) return { outcome: 'failed', lines, retrySkipped };

  const base = String(supabaseUrl).replace(/\/$/, '');
  const h = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` };
  // { ok, status, data }: تعذّر القراءة نتيجة منفصلة عن «لا صف»، والحالة 0 للشبكة و-1 لرد غير JSON
  const get = async (q) => {
    let r;
    try { r = await f(`${base}/rest/v1/${q}`, { headers: h }); } catch { return { ok: false, status: 0, data: null }; }
    if (!r.ok) return { ok: false, status: r.status, data: null };
    try { const data = await r.json(); return Array.isArray(data) ? { ok: true, status: r.status, data } : { ok: false, status: -1, data: null }; } catch { return { ok: false, status: -1, data: null }; }
  };
  let arrived = false; let readOk = false; let lastStatus = null;
  for (const end = now() + timeoutMs; !arrived && now() <= end;) {
    const res = await get(`page_views?select=visit_id&source=eq.edge&visit_id=eq.${encodeURIComponent(p.visit_id)}&limit=1`);
    if (res.ok) { readOk = true; if (res.data.length) { arrived = true; break; } } else lastStatus = res.status;
    await wait(everyMs);
  }
  if (!arrived && !readOk) lines.push(`read page_views: unavailable, status ${lastStatus}`);
  else lines.push(`row in page_views: ${arrived ? 'yes' : 'no'}`);
  if (!arrived && readOk && lastStatus !== null) lines.push(`read page_views: intermittent, last failure status ${lastStatus}`);
  // للعرض وحده لا للحكم: المرفوض لهذا الموقع منذ بدء النبضة
  const rr = await get(`analytics_rejections?select=reason,n&site=eq.${site}&reason=in.(db_error,over_cap)&minute=gte.${encodeURIComponent(t0)}`);
  const rej = rr.ok ? rr.data : null;
  if (Array.isArray(rej)) {
    const sum = (r) => rej.filter((x) => x.reason === r).reduce((a, x) => a + (Number(x.n) || 0), 0);
    lines.push(`rejections since t0: db_error=${sum('db_error')} over_cap=${sum('over_cap')}`);
  } else lines.push(`rejections since t0: unread, status ${rr.status}`);
  return { outcome: arrived ? 'ok' : (readOk ? 'failed' : 'unreadable'), lines, retrySkipped };
}

export function supabaseUrlFromWrangler(root) {
  const m = readFileSync(join(root, 'workers/collect/wrangler.toml'), 'utf8').match(/^SUPABASE_URL\s*=\s*"([^"]+)"/m);
  return m ? m[1] : '';
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
  const out = (s) => { if (process.env.GITHUB_STEP_SUMMARY) { try { appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${s}\n`); } catch { /* بلا ملخص */ } } };
  const serviceKey = process.env.SERVICE_KEY || '';
  if (!serviceKey) { console.log('::error::SUPABASE_SERVICE_ROLE_KEY غير مضبوط'); process.exit(1); }
  const r = await runSmoke({ supabaseUrl: supabaseUrlFromWrangler(root), serviceKey, runId: process.env.GITHUB_RUN_ID || '0', attempt: process.env.GITHUB_RUN_ATTEMPT || '1', workersUrl: process.env.WORKERS_URL || '' });
  for (const l of r.lines) console.log(l);
  if (r.outcome === 'ok') { out('### collector smoke: pulse row arrived in page_views'); out(r.lines.map((l) => `- ${l}`).join('\n')); process.exit(0); }
  if (r.outcome === 'unverified') {
    const why = r.retrySkipped ? `403 من النطاق، وإعادة workers.dev تُخطيت: ${r.retrySkipped}` : '403 من النطاق وworkers.dev';
    console.log(`::warning::وصول صف النبضة غير متحقق (${why})`);
    out(`### collector smoke: غير متحقق (${why})`); out(r.lines.map((l) => `- ${l}`).join('\n')); process.exit(0);
  }
  if (r.outcome === 'unreadable') {
    console.log('::error::تعذّرت قراءة page_views بمفتاح الخدمة؛ وصول صف النبضة غير معروف (ليس «لم يصل»)');
    out('### collector smoke: READ FAILED'); out(r.lines.map((l) => `- ${l}`).join('\n')); process.exit(1);
  }
  console.log('::error::لم يصل صف النبضة إلى page_views خلال 3 دقائق');
  out('### collector smoke: FAILED'); out(r.lines.map((l) => `- ${l}`).join('\n')); process.exit(1);
}
