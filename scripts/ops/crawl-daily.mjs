#!/usr/bin/env node
// ════════════════════════════════════════════════════════════════
// قناة الزحف اليومية (البوتات المرحلة 3، اعتماد المالك 2026-12-07): مجاميع الأمس من سجل حافة Cloudflare
// ════════════════════════════════════════════════════════════════
// أغلب الزواحف لا تنفذ JavaScript فلا تصل جامع الزيارات. هذا السكربت يقرأ من GraphQL Analytics (httpRequestsAdaptiveGroups،
// متاح على الخطة المجانية على مستوى الحساب، احتفاظه 32 يومًا) طلبات يوم رياض واحد على المواقع الثلاثة المقيسة: صفحات HTML
// وrobots.txt وllms.txt وsitemap.xml، مجمعة بالمضيف والمسار وUA وفئة Cloudflare للبوت المتحقق منه. ثم يصنف UA بالمصدر الواحد
// نفسه للجامع (classify من workers/collect/classify.js، وقوائمه من shared/ai-crawlers.json) ويرمي البشري، ويقتطع المسار
// ويخفي ما يشبه المعرّف، ويكتب صفوفًا مجمعة بـ analytics_crawl_put. لا يُكتب IP ولا UA ولا يغادران هذه الذاكرة.
// استعلامات قراءة وحدها (لا mutation). السير: .github/workflows/crawl-daily.yml. التشغيل اليدوي:
//   CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=… SUPABASE_SERVICE_ROLE_KEY=… node scripts/ops/crawl-daily.mjs [YYYY-MM-DD] [--dry]
import { classify, robotsPolicy, RULE_VERSION } from '../../workers/collect/classify.js';
import { VISIT_SITE_URLS } from '../../supabase/functions/leaders-api/visit-report.js';

const DAY = 864e5;
const RIYADH = 3 * 3600e3;
export const MAX_ROWS = 3000;      // حد analytics_crawl_put
export const PATHS_PER_SITE = 200; // أعلى المسارات لكل موقع، وما سواها في «*»
export const GQL_LIMIT = 10000;    // أقصى صفوف للاستعلام الواحد في GraphQL Analytics
export const EXTRA_PATHS = Object.freeze(['/robots.txt', '/llms.txt', '/sitemap.xml']);

// المضيف إلى الموقع من مصدر العناوين الواحد (visit-report.js ← _shared/sites.js)
export const HOST_SITE = Object.freeze(Object.fromEntries(Object.entries(VISIT_SITE_URLS).map(([site, url]) => [new URL(url).host, site])));

/** يوم الرياض YYYY-MM-DD وحدّاه بالتوقيت العالمي [from, to) */
export function riyadhDayRange(day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(day)) || Number.isNaN(Date.parse(`${day}T00:00:00Z`))) throw new Error(`يوم غير صالح: ${day}`);
  const from = Date.parse(`${day}T00:00:00Z`) - RIYADH;
  return { day, from: new Date(from).toISOString(), to: new Date(from + DAY).toISOString() };
}
/** أمس بتوقيت الرياض */
export const riyadhYesterday = (now = Date.now()) => new Date(Math.floor((now + RIYADH) / DAY) * DAY - DAY).toISOString().slice(0, 10);

// مقطع يشبه معرّفًا أو رمزًا (رمز دعوة، UUID، تجزئة، رقم طويل): يُخفى ولا يُخزن
const ID_LIKE = /^(?=.*\d)[A-Za-z0-9_-]{16,}$|^[0-9a-f]{8,}(-[0-9a-f]{4,}){2,}$|^\d{6,}$/i;
// منصة القادة: جامعها لا يسجل الرابط الحقيقي (App.jsx يرسل «/<الشاشة>» وحدها)، ومساراتها تحمل ما يدل على شخص
// (/p/<اسم القائد>، و/v/<رقم الشهادة>، و/x و/org)، فلا يُبقى منها إلا المقطع الأول، وما بعده «/*» أيًا كان شكله.
const FIRST_SEGMENT_ONLY = Object.freeze(new Set(['mi-leaders']));
/**
 * بادئة المسار المحدودة: بلا استعلام، مقطعان أولان (وما بعدهما «/*»)، والمقطع الشبيه بالمعرّف «:id»، وحروف المسار وحدها،
 * و120 حرفًا. وفي منصة القادة المقطع الأول وحده.
 */
export function crawlPath(path, site = '') {
  const raw = String(path || '/').split(/[?#]/)[0];
  if (!raw.startsWith('/')) return '/';
  const segs = raw.split('/').filter(Boolean);
  const depth = FIRST_SEGMENT_ONLY.has(site) ? 1 : 2;
  const out = segs.slice(0, depth).map((s) => (ID_LIKE.test(s) ? ':id' : s.replace(/[^A-Za-z0-9\-._~%:@!$&'()*+,;=]/g, '').slice(0, 60)));
  const p = `/${out.filter(Boolean).join('/')}${segs.length > depth ? '/*' : ''}`;
  return p.slice(0, 120);
}

/**
 * صف Cloudflare واحد إلى صف مصنف أو null للبشري. التحقق عند Cloudflare (verifiedBotCategory) يقوم مقام cf.verifiedBotCategory
 * في الجامع. والبوت المتحقق منه باسم خارج قوائمنا (Google-Read-Aloud مثلًا) يبقى verified_bot بفئة Cloudflare بلا اسم.
 * نوع الشبكة غير معروف هنا (لا ASN في المجاميع)، فلا يُستنتج انتحال من الشبكة، والتحقق وحده يميز المتحقق من المعلن.
 */
export function classifyRow({ host, path, userAgent, verifiedBotCategory, count }) {
  const site = HOST_SITE[String(host || '').toLowerCase()];
  const n = Math.round(Number(count) || 0);
  // مسار الجامع نفسه (/_mi/c) طلبات قياس لا صفحات تُزحف، وهي معدودة في page_views وanalytics_rejections
  if (!site || n <= 0 || /^\/_mi(\/|$)/.test(String(path || ''))) return null;
  const cat = String(verifiedBotCategory || '').slice(0, 40);
  const c = classify({ ua: String(userAgent || ''), cfVerified: !!cat, net: 'unknown' });
  let cls = c.traffic_class, name = c.bot_name || '';
  if (cat && (cls === 'human' || cls === 'suspected_bot')) { cls = 'verified_bot'; name = ''; }
  if (cls === 'human' || cls === 'unknown') return null;
  return {
    site, path: crawlPath(path, site), traffic_class: cls, bot_name: name.slice(0, 40), ai_kind: c.ai_kind || '',
    robots: (name && robotsPolicy(name)) || '', cf_category: cat, requests: n, rule_version: RULE_VERSION,
  };
}

/** تجميع الصفوف المصنفة بالمفتاح، ثم أعلى PATHS_PER_SITE مسارًا لكل موقع، وما سواها يُجمع في «*» */
export function aggregate(rows, perSite = PATHS_PER_SITE) {
  const key = (r) => [r.site, r.path, r.traffic_class, r.bot_name, r.cf_category].join('\u0000');
  const merge = (map, r) => { const k = key(r); const o = map.get(k); if (o) o.requests += r.requests; else map.set(k, { ...r }); };
  const m = new Map();
  for (const r of rows) if (r) merge(m, r);
  // ترتيب المسارات لكل موقع بمجموع طلباتها
  const pathTotal = new Map();
  for (const r of m.values()) { const k = `${r.site}\u0000${r.path}`; pathTotal.set(k, (pathTotal.get(k) || 0) + r.requests); }
  const keep = new Set();
  const bySite = {};
  for (const [k, n] of pathTotal) (bySite[k.split('\u0000')[0]] ||= []).push([k, n]);
  for (const list of Object.values(bySite)) list.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, perSite).forEach(([k]) => keep.add(k));
  // ملفات السياسة تبقى بأسمائها دائمًا: طيّها في «*» يحسبها زحف صفحات فيُتهم بوت محجوب بتجاهل robots.txt
  for (const site of Object.keys(bySite)) for (const p of EXTRA_PATHS) keep.add(`${site}\u0000${p}`);
  const out = new Map();
  for (const r of m.values()) merge(out, keep.has(`${r.site}\u0000${r.path}`) ? r : { ...r, path: '*' });
  return [...out.values()].sort((a, b) => b.requests - a.requests);
}

// ── GraphQL Analytics: قراءة وحدها ──
const GQL = 'https://api.cloudflare.com/client/v4/graphql';
const HOSTS = Object.keys(HOST_SITE);
/** استعلام يوم واحد. scope account (الافتراضي، يعمل على الخطة المجانية) أو zone */
export function buildQuery({ scope = 'account', tag, from, to, limit = GQL_LIMIT }) {
  if (!/^[0-9a-f]{32}$/.test(String(tag || ''))) throw new Error('معرّف الحساب أو المنطقة غير صالح');
  const filter = `{datetime_geq: "${from}", datetime_lt: "${to}", requestSource: "eyeball", clientRequestHTTPHost_in: ${JSON.stringify(HOSTS)}, OR: [{edgeResponseContentTypeName: "html"}, {clientRequestPath_in: ${JSON.stringify(EXTRA_PATHS)}}]}`;
  const node = scope === 'zone' ? `zones(filter: {zoneTag: "${tag}"})` : `accounts(filter: {accountTag: "${tag}"})`;
  return `query { viewer { ${node} { rows: httpRequestsAdaptiveGroups(limit: ${limit}, filter: ${filter}, orderBy: [count_DESC]) { count dimensions { clientRequestHTTPHost clientRequestPath userAgent verifiedBotCategory } } } } }`;
}

async function gql(token, query, fetchImpl) {
  const r = await fetchImpl(GQL, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.errors?.length) {
    const msg = (j.errors || []).map((e) => `${e.extensions?.code || ''} ${String(e.message || '').replace(/com\.cloudflare\.api\.token\.[0-9a-f]+/g, 'token')}`).join('; ');
    const err = new Error(`GraphQL ${r.status}: ${msg || 'رد غير متوقع'}`);
    err.authz = (j.errors || []).some((e) => e.extensions?.code === 'authz');
    throw err;
  }
  const v = j.data?.viewer;
  return (v?.accounts?.[0] || v?.zones?.[0])?.rows || [];
}

/** صفوف يوم واحد: الحساب أولًا، وعند رفض الصلاحية المنطقة (رمز بقراءة تحليلات المنطقة وحدها) */
export async function fetchDay({ token, accountId, zoneId, day, fetchImpl = fetch }) {
  const { from, to } = riyadhDayRange(day);
  let rows;
  try {
    if (!accountId) throw Object.assign(new Error('لا معرّف حساب'), { authz: true });
    rows = await gql(token, buildQuery({ scope: 'account', tag: accountId, from, to }), fetchImpl);
  } catch (e) {
    if (!e.authz || !zoneId) throw e;
    rows = await gql(token, buildQuery({ scope: 'zone', tag: zoneId, from, to }), fetchImpl);
  }
  // بلوغ الحد يعني أن ما بعده سقط: يُقال ولا يُخفى. الترتيب بالعدد تنازليًا يُبقي الأثقل، والناقص لا يستبدل يومًا مكتوبًا (main)
  const truncated = rows.length >= GQL_LIMIT;
  return { rows: rows.map((x) => ({ host: x.dimensions?.clientRequestHTTPHost, path: x.dimensions?.clientRequestPath, userAgent: x.dimensions?.userAgent, verifiedBotCategory: x.dimensions?.verifiedBotCategory, count: x.count })), truncated };
}

/** هل لليوم صفوف مكتوبة؟ (قراءة بمفتاح الخادم، وservice_role يملك SELECT وحده على الجدول) */
export async function dayExists({ url, key, day, fetchImpl = fetch }) {
  const r = await fetchImpl(`${url}/rest/v1/analytics_crawl_daily?select=day&day=eq.${encodeURIComponent(day)}&limit=1`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });
  if (!r.ok) throw new Error(`analytics_crawl_daily ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return (await r.json()).length > 0;
}

/** يكتب اليوم في القاعدة (يستبدل صفوف اليوم) بمفتاح الخادم */
export async function putDay({ url, key, day, rows, fetchImpl = fetch }) {
  const r = await fetchImpl(`${url}/rest/v1/rpc/analytics_crawl_put`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_day: day, p_rows: rows }),
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`analytics_crawl_put ${r.status}: ${t.slice(0, 300)}`);
  return Number(t) || 0;
}

async function main(argv = process.argv.slice(2), env = process.env) {
  const dry = argv.includes('--dry');
  const day = argv.find((a) => /^\d{4}-\d{2}-\d{2}$/.test(a)) || riyadhYesterday();
  const token = env.CLOUDFLARE_API_TOKEN;
  if (!token) throw new Error('CLOUDFLARE_API_TOKEN غير مضبوط');
  const { rows: raw, truncated } = await fetchDay({ token, accountId: env.CLOUDFLARE_ACCOUNT_ID, zoneId: env.CLOUDFLARE_ZONE_ID, day });
  const rows = aggregate(raw.map(classifyRow));
  if (rows.length > MAX_ROWS) throw new Error(`صفوف اليوم ${rows.length} فوق الحد ${MAX_ROWS}`);
  const total = rows.reduce((s, r) => s + r.requests, 0);
  const ai = rows.filter((r) => r.traffic_class === 'ai_agent').reduce((s, r) => s + r.requests, 0);
  console.log(`crawl ${day}: ${raw.length} مجموعة من Cloudflare، ${rows.length} صفًا مجمعًا، ${total} طلبًا من البوتات (${ai} من وكلاء الذكاء الاصطناعي)${truncated ? '، وبلغ الاستعلام حده فالعدّ ناقص' : ''}`);
  if (truncated) console.log('::warning::بلغ استعلام Cloudflare حده (10000 مجموعة)؛ عدّ اليوم ناقص');
  if (dry) { for (const r of rows.slice(0, 40)) console.log(r.requests, r.site, r.traffic_class, r.bot_name || r.cf_category || '-', r.path); return; }
  const url = env.SUPABASE_URL, key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('SUPABASE_URL أو SUPABASE_SERVICE_ROLE_KEY غير مضبوط');
  // يوم ناقص (بلغ الحد) لا يستبدل يومًا مكتوبًا قبل، فإعادة التشغيل لا تنقص عدًّا كاملًا
  if (truncated && await dayExists({ url, key, day })) {
    console.log(`::warning::لم يُستبدل يوم ${day}: نتيجة Cloudflare ناقصة واليوم مكتوب قبل`);
    return;
  }
  const n = await putDay({ url, key, day, rows });
  console.log(`كُتب ${n} صفًا ليوم ${day}`);
  if (env.GITHUB_STEP_SUMMARY) {
    const { appendFileSync } = await import('node:fs');
    appendFileSync(env.GITHUB_STEP_SUMMARY, `### crawl ${day}: ${n} rows, ${total} bot requests (${ai} AI)${truncated ? ' (truncated)' : ''}\n`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => { console.error(`::error::${e.message}`); process.exit(1); });
}
