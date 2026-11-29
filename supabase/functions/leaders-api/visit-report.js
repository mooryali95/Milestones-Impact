// ════════════════════════════════════════════════════════════════
// تقرير زيارات الموقع بالمرشحات: دوال خالصة بلا قاعدة (يحرسها admin-app/src/visits-report.test.js)
// ════════════════════════════════════════════════════════════════
// قرار المالك «العمود الأوسط» 2026-11-29. admin.visits (system.ts) يتحقق هنا من كل مرشح بقائمة مغلقة أو نمط، فلا يصل
// analytics_report إلا ما يُعرف، ثم يدمج كل خلية أقل من K_MIN زيارات في «أخرى» قبل أن تغادر الخادم، فلا يُستنتج فرد من تقاطع المرشحات.

export const K_MIN = 5;
export const OTHER = '__other__';
export const VISIT_SITES = Object.freeze(['mi-home', 'mi-matrix', 'mi-leaders']);
export const VISIT_CLASSES = Object.freeze(['human', 'verified_bot', 'declared_bot', 'ai_agent', 'suspected_bot', 'unknown']);
// الافتراضي: بشري أو غير مصنف. صفوف المسار القديم كلها unknown، فمرشح human وحده يصفّر اللوحة قبل تفعيل الجامع وفي النافذة الانتقالية
export const LIKELY_HUMAN = 'likely_human';
export const VISIT_CHANNELS = Object.freeze(['direct', 'search', 'social', 'email', 'ai', 'paid', 'referral', 'internal', 'other']);
export const VISIT_DEVICES = Object.freeze(['mobile', 'tablet', 'desktop', 'tv', 'bot']);
export const VISIT_EVENTS = Object.freeze(['cta_click', 'pricing_view', 'signup_start', 'signup_done', 'contact']);
export const MAX_DAYS = 395; // 13 شهرًا: مدة الخام
const DAY = 864e5;
const RIYADH = 3 * 3600e3;

const pick = (v, list) => (typeof v === 'string' && list.includes(v) ? v : null);
const pat = (v, re, n = 100) => (typeof v === 'string' && v.length <= n && re.test(v) ? v : null);

/** بداية يوم الرياض لحظة t، بالتوقيت العالمي */
export const riyadhMidnight = (t) => Math.floor((t + RIYADH) / DAY) * DAY - RIYADH;

/**
 * المرشحات والمدى من طلب الإدارة. class: likely_human افتراضيًا (human أو unknown)، و«all» بلا قيد. المدى days يوم رياض
 * آخرها اليوم الجاري. السابقة تبدأ قبلها بطول المدى وتمتد بقدر ما مضى من الجارية (prevTo)، فاليوم الناقص يقارن بمثله
 * حتى الساعة نفسها لا بيوم كامل. أو from/to (YYYY-MM-DD) مخصصان حتى MAX_DAYS.
 */
export function visitFilters(b = {}, now = Date.now()) {
  const end = riyadhMidnight(now) + DAY;
  let days = Math.min(MAX_DAYS, Math.max(1, Math.round(Number(b.days) || 30)));
  let to = end, from = end - days * DAY;
  const dOk = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
  if (dOk(b.from) && dOk(b.to) && b.from <= b.to) {
    const f = Date.parse(`${b.from}T00:00:00Z`) - RIYADH, t = Date.parse(`${b.to}T00:00:00Z`) - RIYADH + DAY;
    if (f >= end - MAX_DAYS * DAY && t <= end) { from = f; to = t; days = Math.round((t - f) / DAY); }
  }
  const cls = b.class === 'all' ? null : (pick(b.class, VISIT_CLASSES) || LIKELY_HUMAN);
  const conf = Number(b.min_conf);
  const f = {
    site: pick(b.site, VISIT_SITES),
    class: cls,
    min_conf: Number.isInteger(conf) && conf > 0 && conf <= 100 ? conf : null,
    channel: pick(b.channel, VISIT_CHANNELS),
    source: pat(typeof b.source === 'string' ? b.source.toLowerCase() : b.source, /^[a-z0-9._-]{1,100}$/),
    medium: pat(b.medium, /^[a-z0-9._ -]{1,100}$/),
    campaign: pat(b.campaign, /^[a-z0-9._ -]{1,100}$/),
    path: pat(b.path, /^\/[^\s%]{0,200}$/, 200),
    landing: pat(b.landing, /^\/[^\s%]{0,500}$/, 500),
    device: pick(b.device, VISIT_DEVICES),
    browser: pat(b.browser, /^[A-Za-z][A-Za-z ]{1,39}$/, 40),
    os: pat(b.os, /^[A-Za-z][A-Za-z]{1,19}$/, 20),
    inapp: pat(b.inapp, /^[A-Za-z]{1,20}$/, 20),
    country: pat(b.country, /^[A-Z]{2}$/, 2),
    lang: pat(b.lang, /^[a-z]{2,3}$/, 3),
    event: pick(b.event, VISIT_EVENTS),
  };
  // بادئة المسار حرفية: تُهرَّب _ و\ في SQL (analytics_report)، فلا تُحذف هنا ولا يتغير معناها
  const filters = Object.fromEntries(Object.entries(f).filter(([, v]) => v != null));
  const elapsed = Math.max(0, Math.min(now, to) - from);
  return { days, from: new Date(from).toISOString(), to: new Date(to).toISOString(), prevFrom: new Date(from - (to - from)).toISOString(), prevTo: new Date(from - (to - from) + elapsed).toISOString(), filters };
}

/**
 * يدمج كل صف أقل من k (في المفتاح key) في صف «أخرى» واحد يظهر دائمًا ما دام هناك مدموج، فلا يُستنتج المخفي بطرح الظاهر من
 * الإجمالي. إن بقي مجموع «أخرى» أقل من k تُخفى أرقامه (null مع small) ويبقى الصف.
 */
export function kMerge(rows, key = 'visits', k = K_MIN) {
  const keep = [], other = {};
  let merged = 0;
  for (const r of rows || []) {
    if (Number(r[key] || 0) >= k) { keep.push(r); continue; }
    merged++;
    for (const [c, v] of Object.entries(r)) if (typeof v === 'number') other[c] = (other[c] || 0) + v;
  }
  keep.sort((a, b) => Number(b[key] || 0) - Number(a[key] || 0));
  if (merged) {
    const small = Number(other[key] || 0) < k;
    keep.push(small ? { ...Object.fromEntries(Object.keys(other).map((c) => [c, null])), label: OTHER, merged, small: true } : { ...other, label: OTHER, merged });
  }
  return keep;
}

/** يخفي كل رقم في كائن الإجمالي حين تقل زياراته عن k: «أقل من 5» بدل العدد الدقيق تحت مرشحات متقاطعة */
export function kTotals(t = {}, k = K_MIN) {
  const visits = Number(t?.visits || 0);
  if (visits >= k || visits === 0) return { ...(t || {}) };
  return { ...Object.fromEntries(Object.keys(t).map((c) => [c, null])), small: true };
}

/** صفوف يومية: اليوم الأقل من k يُخفى رقمه (small) ولا يُحذف، فيبقى المحور كاملًا */
export function kDaily(rows, key = 'visits', k = K_MIN, cols = ['visits', 'views', 'visitors']) {
  return (rows || []).map((r) => {
    const n = Number(r[key] || 0);
    if (n === 0 || n >= k) return r;
    const o = { ...r, small: true };
    for (const c of cols) if (c in o) o[c] = null;
    return o;
  });
}

/** يخفي الأعداد الأقل من k في صفوف الفئات (بلا دمج: الفئات قائمة مغلقة معروفة) */
const kCells = (rows, key = 'visits', k = K_MIN) => (rows || []).map((r) => (Number(r[key] || 0) > 0 && Number(r[key]) < k ? { ...r, [key]: null, views: null, avg_conf: null, small: true } : r));

/** التقرير كما يغادر الخادم: الجداول بعد k، والأبعاد مجمعة بالبعد، والمقارنة بالفترة السابقة */
export function shapeReport(cur = {}, prev = {}, meta = {}) {
  const dims = {};
  for (const r of cur.dims || []) (dims[r.dim] ||= []).push({ label: r.label ?? '', visits: Number(r.visits || 0) });
  for (const k of Object.keys(dims)) dims[k] = kMerge(dims[k]);
  const totals = kTotals(cur.totals || {});
  // الإجمالي تحت k يعني أن كل خلية تحته أقل من k أيضًا، فتُدمج كلها في «أخرى» بلا أرقام ولا يُستنتج منها ما أخفاه الإجمالي
  const pages = kMerge((cur.pages || []).map((p) => ({ ...p, label: `${p.site}\u0000${p.path}` }))).map((p) => (p.label === OTHER ? p : { site: p.site, path: p.path, views: p.views, visits: p.visits }));
  return {
    success: true, ...meta, k: K_MIN,
    totals, prev: kTotals(prev.totals || {}),
    daily: kDaily(cur.daily),
    pages,
    landing: kMerge(cur.landing),
    dims,
    dwell: kMerge(cur.dwell),
    events: kMerge(cur.events),
    classes: kCells(cur.classes),
    bots: kMerge((cur.bots || []).map((b) => ({ ...b, label: b.label || b.class }))),
    bot_pages: kMerge(cur.bot_pages, 'views'),
    reasons: kMerge(cur.reasons),
    rejections: cur.rejections || [],
    rejections_daily: cur.rejections_daily || [],
    datacenter: kDaily(cur.datacenter, 'known', K_MIN, ['dc', 'known']),
    anomalies: cur.anomalies || [],
    edge_since: cur.edge_since || null,
  };
}

/** فرق ونسبة لبطاقة المقارنة؛ pct null حين السابق صفر */
export function delta(cur, prev) {
  const c = Number(cur || 0), p = Number(prev || 0);
  return { cur: c, prev: p, diff: c - p, pct: p ? Math.round(((c - p) / p) * 100) : null };
}
