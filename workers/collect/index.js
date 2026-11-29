// ════════════════════════════════════════════════════════════════
// جامع الزيارات عند الحافة (mi-collect) — قرار المالك «العمود الأوسط» 2026-11-29
// ════════════════════════════════════════════════════════════════
// POST /_mi/c على نطاق كل موقع (مسار من نفس الأصل، فلا يتسع connect-src في أي CSP). العامل:
//   1. يرفض ما ليس من أصل معتمد أو يتجاوز الحجم أو المخطط، ويحد كل مصدر (RATE: 300 في الدقيقة، لأن CGNAT الجوال يجمع مستخدمين كثيرين في عنوان)، ويعدّ المرفوض مجمّعًا
//      في analytics_rejections (دقيقة، سبب، موقع) بلا هوية.
//   2. يصنف من UA وrequest.cf (classify.js) ويكتب الصف في page_views بمفتاح الخادم (سر SUPABASE_SERVICE_ROLE_KEY).
// عنوان IP وUA وASN تُقرأ لحظة الطلب ولا تُكتب ولا تُسجَّل: لا سطر سجل في العامل، ولا عمود لها في الجدول (يحرسه اختبار).
// الزائر الفريد يوميًا: hash(ملح اليوم|ip|ua|موقع) مقتطعًا. الملح يولّده العامل في KV (ربط SALTS) بانتهاء 26 ساعة فلا يدخل Postgres
// ولا نسخه الاحتياطية، وبلا الربط يولّده Postgres لكل يوم رياض ويتلف ما سبقه (analytics_salt). لا يُربط زائر عبر يومين حتى عندنا.
import { SITES, buildRow, dailyVisitor, rateKey, riyadhDay, validate } from './classify.js';

const MAX_BODY = 4096;
const json = (status, body = null, extra = {}) => new Response(body == null ? null : JSON.stringify(body), { status, headers: { 'Cache-Control': 'no-store', ...(body == null ? {} : { 'Content-Type': 'application/json' }), ...extra } });

// ── ملح اليوم: مخزن في ذاكرة العامل ليومه وحده، ويُطلب من القاعدة عند تبدل اليوم ──
export function saltCache(fetchSalt, now = () => Date.now()) {
  let cur = null; // { day, salt }
  let pending = null;
  return async function get() {
    const day = riyadhDay(now());
    if (cur && cur.day === day) return cur.salt;
    cur = null; // ملح الأمس يُنسى فور تبدل اليوم، ولو تعذّر جلب الجديد
    if (!pending) pending = Promise.resolve(fetchSalt()).then((r) => (r && r.day === day && r.salt ? (cur = r).salt : null)).finally(() => { pending = null; });
    return pending;
  };
}

// ── ملح اليوم من KV: يولّده أول عامل يحتاجه بعشوائية التشفير، وينتهي بعد 26 ساعة. تسابق عاملين في أول دقيقة قد يعطي ملحين
// لدقائق (KV متسق في النهاية)، فيُعدّ الزائر مرتين في أسوأ الحالات؛ معلن في README ──
export function kvSalt(kv, now = () => Date.now()) {
  return async () => {
    const day = riyadhDay(now());
    const k = `salt:${day}`;
    let salt = await kv.get(k);
    if (!salt) {
      salt = [...crypto.getRandomValues(new Uint8Array(32))].map((x) => x.toString(16).padStart(2, '0')).join('');
      await kv.put(k, salt, { expirationTtl: 26 * 3600 });
    }
    return { day, salt };
  };
}

// ── المرفوض: يُجمع في ذاكرة العامل ويُرسل كل 10 ثوانٍ على الأكثر صفًّا لكل (سبب، موقع)، فالإغراق لا يصير إغراقًا للقاعدة.
// الموقع من القائمة المغلقة أو «other»، والمخزن 50 مفتاحًا على الأكثر، فلا تصنع قيم المهاجم صفوفًا بلا حد ──
export const REJ_MAX_KEYS = 50;
export function rejections(flush, now = () => Date.now(), every = 10_000) {
  const buf = new Map();
  let last = -Infinity;
  return {
    add(reason, site = '') {
      const st = !site ? '' : SITES.includes(site) ? site : 'other';
      let k = `${reason}\u0000${st}`;
      if (!buf.has(k) && buf.size >= REJ_MAX_KEYS) k = `${reason}\u0000other`;
      if (!buf.has(k) && buf.size >= REJ_MAX_KEYS) return;
      buf.set(k, (buf.get(k) || 0) + 1);
    },
    size: () => buf.size,
    async maybeFlush(force = false) {
      if (!buf.size || (!force && now() - last < every)) return null;
      last = now();
      const rows = [...buf].map(([k, n]) => { const [reason, site] = k.split('\u0000'); return { p_reason: reason, p_site: site || null, p_n: n }; });
      buf.clear();
      return flush(rows);
    },
  };
}

function rest(env) {
  const base = String(env.SUPABASE_URL || '').replace(/\/$/, '');
  const key = env.SUPABASE_SERVICE_ROLE_KEY || '';
  const h = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
  return {
    ok: !!(base && key),
    rpc: (fn, body) => fetch(`${base}/rest/v1/rpc/${fn}`, { method: 'POST', headers: h, body: JSON.stringify(body || {}) }),
    insert: (row) => fetch(`${base}/rest/v1/page_views`, { method: 'POST', headers: { ...h, Prefer: 'return=minimal' }, body: JSON.stringify(row) }),
  };
}

let state = null;
function init(env) {
  if (state && state.env === env) return state;
  const db = rest(env);
  state = {
    env, db,
    salt: saltCache(env.SALTS ? kvSalt(env.SALTS) : async () => {
      const r = await db.rpc('analytics_salt');
      if (!r.ok) return null;
      const x = await r.json();
      const row = Array.isArray(x) ? x[0] : x;
      return row ? { day: String(row.day).slice(0, 10), salt: row.salt } : null;
    }),
    rej: rejections(async (rows) => { for (const b of rows) await db.rpc('analytics_reject', b).catch(() => null); }),
  };
  return state;
}

// قراءة الجسم تدفقًا بحد MAX_BODY: content-length قد يغيب (chunked)، فلا يُقرأ ما بعد الحد
export async function readCapped(request, max = MAX_BODY) {
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.byteLength;
    if (n > max) { try { await reader.cancel(); } catch { /* مغلق */ } return null; }
    chunks.push(value);
  }
  const all = new Uint8Array(n);
  let o = 0;
  for (const c of chunks) { all.set(c, o); o += c.byteLength; }
  return new TextDecoder().decode(all);
}

const allowed = (env) => String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);

/** المعالج نفسه بلا ربط Cloudflare، ليُختبر بمحاكاة env وctx */
export async function handle(request, env, ctx = { waitUntil() {} }) {
  const url = new URL(request.url);
  const s = init(env);
  if (url.pathname.endsWith('/health') || request.method === 'GET') return json(200, { ok: s.db.ok });
  if (request.method === 'OPTIONS') return json(204);
  if (request.method !== 'POST') return json(405, null, { Allow: 'POST' });
  const reject = (reason, status, site = '') => { s.rej.add(reason, site); ctx.waitUntil(s.rej.maybeFlush()); return json(status); };

  const origin = request.headers.get('origin');
  if (origin && !allowed(env).includes(origin)) return reject('bad_origin', 403);
  const ip = request.headers.get('cf-connecting-ip') || '';
  const salt = await s.salt().catch(() => null);
  const rk = await rateKey(ip, salt || env.RATE_PEPPER || '');
  if (env.RATE) {
    const { success } = await env.RATE.limit({ key: rk });
    if (!success) return reject('rate_limited', 429);
  }
  const len = Number(request.headers.get('content-length') || 0);
  if (len > MAX_BODY) return reject('too_large', 413);
  let text = '';
  try { text = await readCapped(request); } catch { return reject('bad_json', 400); }
  if (text == null) return reject('too_large', 413);
  let body = null;
  try { body = JSON.parse(text); } catch { return reject('bad_json', 400); }
  const v = validate(body);
  if (!v.ok) return reject(v.reason, 400, typeof body?.site === 'string' && body.site.length <= 40 ? body.site : '');
  if (!s.db.ok) return json(503);

  const ua = (request.headers.get('user-agent') || '').slice(0, 512);
  let burst = false;
  if (env.VISIT_RATE) burst = !(await env.VISIT_RATE.limit({ key: `v|${v.ok.visit_id}` })).success;
  // إشارة سلوك لكل مصدر لا لكل زيارة: تدوير visit_id لا يُخفي مصدرًا يرسل أكثر من 20 مشاهدة في الدقيقة
  let burstSource = false;
  if (env.SOURCE_RATE && v.ok.event === 'view') burstSource = !(await env.SOURCE_RATE.limit({ key: `s|${rk}` })).success;
  const visitorDay = await dailyVisitor(salt, ip, ua, v.ok.site);
  const headers = { 'sec-ch-ua': request.headers.get('sec-ch-ua') || '', 'sec-ch-ua-mobile': request.headers.get('sec-ch-ua-mobile') || '', 'sec-ch-ua-platform': request.headers.get('sec-ch-ua-platform') || '' };
  const row = buildRow(v.ok, { ua, cf: request.cf || {}, headers, visitorDay, burst, burstSource, noOrigin: !origin });
  ctx.waitUntil(s.db.insert(row).then((r) => { if (!r.ok) s.rej.add('db_error', v.ok.site); }).catch(() => s.rej.add('db_error', v.ok.site)).then(() => s.rej.maybeFlush()));
  return json(204);
}

export default { fetch: (request, env, ctx) => handle(request, env, ctx).catch(() => json(500)) };
