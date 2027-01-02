// ════════════════════════════════════════════════════════════════
// زيارات الموقع واتجاه البرنامج: دوال خالصة بلا واجهة (يحرسها visits.test.js)
// ════════════════════════════════════════════════════════════════
// تصور صفحة الزيارات 2026-11-26 (المرحلة 2): ملء الأيام الفارغة، ومقارنة آخر أسبوعين مكتملين، وتطبيع المسارات
// والمصادر نصًّا لا روابط، وضغط الأسابيع الصفرية في الوسط، وإخفاء الأعداد الصغيرة لمن لا يرى المشاركين.

// تصور الزيارات 2026-11-29 («العمود الأوسط»): الأيام بتوقيت الرياض كما يجمع analytics_report، والمرشحات في الرابط، والتصدير
// تجميعي بلا visit_id، ومنشئ روابط UTM. ثوابت المرشحات وقوائمها المغلقة من visit-report.js (المصدر الواحد مع الخادم).

import { K_MIN, OTHER, VISIT_CHANNELS, VISIT_CLASSES, VISIT_DEVICES, VISIT_EVENTS, VISIT_SITE_URLS, MAX_DAYS, delta, visitFilters } from '../../supabase/functions/leaders-api/visit-report.js';
import { ROBOTS_POLICY } from '../../workers/collect/ai-agents.js';
import { unitAr } from '../../supabase/functions/leaders-api/count-ar.js';

const DAY = 864e5;
const RIYADH = 3 * 3600e3;
const utcDay = (t) => new Date(t + RIYADH).toISOString().slice(0, 10);

export const SITES = [['', 'كل المواقع'], ['mi-home', 'الموقع الرئيسي'], ['mi-matrix', 'مصفوفة التأثير'], ['mi-leaders', 'تطبيق القادة']];
export const siteName = (id) => (SITES.find(([k]) => k && k === id)?.[1]) || id || '';
export const VISIT_DAYS = [7, 30, 90, 180, 395];
/** المدة من الرابط: إحدى المدد المعروفة وإلا 30 */
export const pickDays = (v) => (VISIT_DAYS.includes(Number(v)) ? Number(v) : 30);
/** الموقع من الرابط: معرّف معروف وإلا «كل المواقع» */
export const pickSite = (v) => (SITES.some(([k]) => k && k === v) ? v : '');
/** «آخر 30 يومًا · كل المواقع» */
export const daysLabel = (days) => (days === 7 ? 'آخر 7 أيام' : days === 395 ? 'آخر 13 شهرًا' : `آخر ${days} يومًا`);
export const rangeLabel = (days, site) => `${daysLabel(days)} · ${siteName(site) || 'كل المواقع'}`;

/**
 * يوم لكل تاريخ في مدى الخادم (من اليوم ناقص days إلى اليوم، بتوقيت الرياض كما يجمع analytics_report)،
 * واليوم الغائب صفر. ما يصل خارج المدى يُضاف في موضعه فلا يضيع رقم.
 */
export function fillDays(daily, days, now = Date.now()) {
  const by = new Map();
  for (const r of daily || []) {
    const k = String(r.day || '').slice(0, 10);
    if (!k) continue;
    const o = by.get(k) || { visits: 0, views: 0 };
    o.visits += Number(r.visits || 0); o.views += Number(r.views || 0);
    // يوم أخفى الخادم رقمه لأنه أقل من k: يبقى محدَّدًا لا صفرًا (الرسم يرسمه أثرًا باهتًا والجدول يكتب «أقل من 5»)
    if (r.small) o.small = true;
    by.set(k, o);
  }
  const end = utcDay(now);
  const out = [];
  for (let i = days; i >= 0; i--) {
    const k = utcDay(Date.parse(`${end}T00:00:00Z`) - i * DAY);
    const o = by.get(k);
    out.push(o?.small ? { day: k, visits: o.visits, views: o.views, small: true } : { day: k, visits: o?.visits || 0, views: o?.views || 0 });
    by.delete(k);
  }
  // ما خارج المدى المطلوب يُسقط: لا يغير عدد الأيام ولا المتوسط اليومي ولا مدى المحور
  return out.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
}

/** هل الأسبوع الذي يبدأ في start (الأحد، weekStart في الخادم) لم ينته بعد؟ */
export const isPartialWeek = (start, now = Date.now()) => Date.parse(`${start}T00:00:00Z`) + 7 * DAY > now;

// دون هذا العدد في الطرفين تُعرض المقارنة بلون محايد: الفرق بين 1 و2 ليس «نموًا 100%»
export const SMALL_N = 5;
/**
 * مقارنة آخر أسبوعين مكتملين لمقياس k. weeks مرتبة تصاعديًا كما يعيدها admin.trends، وآخرها قد يكون جاريًا.
 * { cur, prev, diff, pct (null إن كان السابق صفرًا), dir: up|down|same, neutral, week } أو null إن لم يكتمل أسبوعان.
 */
export function weekCompare(weeks, k, now = Date.now()) {
  const done = (weeks || []).filter((w) => !isPartialWeek(w.week, now));
  if (done.length < 2) return null;
  const a = done.at(-1), b = done.at(-2);
  const cur = Number(a[k] || 0), prev = Number(b[k] || 0);
  const diff = cur - prev;
  return {
    cur, prev, diff, week: a.week,
    pct: prev ? Math.round((diff / prev) * 100) : null,
    dir: diff > 0 ? 'up' : diff < 0 ? 'down' : 'same',
    neutral: Math.max(cur, prev) < SMALL_N,
  };
}
/** نص قارئ الشاشة للمقارنة */
export function compareText(c) {
  if (!c) return 'لا أسبوعان مكتملان للمقارنة بعد';
  if (c.dir === 'same') return `${c.cur}، مثل الأسبوع السابق`;
  const by = `${c.dir === 'up' ? 'زيادة' : 'نقص'} ${Math.abs(c.diff)}${c.pct == null ? '' : ` (${Math.abs(c.pct)}٪)`}`;
  return `${c.cur}، ${by} عن الأسبوع السابق (${c.prev})`;
}

/**
 * صفوف الجدول الأسبوعي من الأحدث: الأسابيع الصفرية كلها في الوسط (بين أسبوعين فيهما نشاط) تصير صف
 * { gap: n, from, to } ولا تُحذف، والصفرية في الطرفين تبقى كما هي.
 */
export function weekRows(weeks, keys) {
  const list = [...(weeks || [])].reverse();
  const zero = (w) => keys.every((k) => !Number(w[k] || 0));
  const first = list.findIndex((w) => !zero(w));
  const last = list.length - 1 - [...list].reverse().findIndex((w) => !zero(w));
  if (first < 0) return list;
  const out = [];
  for (let i = 0; i < list.length; i++) {
    if (i > first && i < last && zero(list[i])) {
      let j = i;
      while (j + 1 < last && zero(list[j + 1])) j++;
      if (j > i) { out.push({ gap: j - i + 1, from: list[j].week, to: list[i].week }); i = j; continue; }
    }
    out.push(list[i]);
  }
  return out;
}
/** «N أسابيع بلا نشاط» */
export const gapLabel = (n) => (n === 2 ? 'أسبوعان بلا نشاط' : `${n} ${unitAr(n, 'أسابيع بلا نشاط', 'أسبوعًا بلا نشاط')}`);

/** عدد أسبوعي صغير (1 أو 2) يُعرض «أقل من 3» لمن لا يرى المشاركين، فلا يُستدل به على شخص */
export const maskSmall = (n, hide) => (hide && Number(n) > 0 && Number(n) < 3 ? 'أقل من 3' : String(Number(n) || 0));

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** مسار صفحة نصًّا مطبَّعًا: بلا استعلام ولا وسم، والمعرّف الطويل أو UUID أو الرقم الطويل يصير :id */
export function normPath(p) {
  const s = String(p || '').split(/[?#]/)[0].trim() || '/';
  return s.split('/').map((seg) => (UUID.test(seg) || /^\d{5,}$/.test(seg) || (seg.length >= 16 && /\d/.test(seg) && /^[\w-]+$/.test(seg)) ? ':id' : seg)).join('/');
}
/** صفحات بعد التطبيع: ما صار مسارًا واحدًا يُجمع */
export function mergePages(pages) {
  const by = new Map();
  for (const p of pages || []) {
    const path = normPath(p.path);
    const k = `${p.site}\u0000${path}`;
    const o = by.get(k) || { site: p.site, path, visits: 0, views: 0 };
    o.visits += Number(p.visits || 0); o.views += Number(p.views || 0);
    by.set(k, o);
  }
  return [...by.values()].sort((a, b) => b.visits - a.visits || b.views - a.views);
}

export const DIRECT = 'مباشر أو غير معروف';
/** المصدر مضيفًا وحده (بلا بروتوكول ولا www ولا مسار)، والفارغ أو «مباشر» يصير DIRECT */
export function refHost(label) {
  const s = String(label || '').trim();
  if (!s || s === 'مباشر') return DIRECT;
  const host = s.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').split(/[/?#:]/)[0].replace(/^www\./i, '').toLowerCase();
  return host || DIRECT;
}
export function mergeRefs(refs) {
  const by = new Map();
  for (const r of refs || []) { const k = refHost(r.label); by.set(k, (by.get(k) || 0) + Number(r.visits || 0)); }
  return [...by].map(([label, visits]) => ({ label, visits })).sort((a, b) => b.visits - a.visits);
}
/** النسبة المئوية مقربة، وصفر حين لا مجموع */
export const pct = (n, total) => (total > 0 ? Math.round((Number(n || 0) / total) * 100) : 0);

// ════════════════════════════════════════════════════════════════
// المرشحات والتسميات والتصدير ومنشئ UTM (المرحلة 3 من تصور 2026-11-29)
// ════════════════════════════════════════════════════════════════

export { OTHER, delta };
export const VISIT_TABS = [['overview', 'نظرة عامة'], ['acquisition', 'الاكتساب'], ['content', 'المحتوى'], ['audience', 'الجمهور'], ['bots', 'البوتات والوكلاء'], ['security', 'الأمن']];
export const pickTab = (v) => (VISIT_TABS.some(([k]) => k === v) ? v : 'overview');
/** مفاتيح الرابط: التبويب والمدة والموقع ثم المرشحات */
export const FILTER_KEYS = ['class', 'min_conf', 'channel', 'source', 'medium', 'campaign', 'path', 'landing', 'device', 'browser', 'os', 'inapp', 'country', 'lang', 'event'];
export const URL_KEYS = ['tab', 'days', 'site', 'from', 'to', 'sort', ...FILTER_KEYS];

export const CLASS_AR = { human: 'بشري', verified_bot: 'بوت متحقق منه', declared_bot: 'بوت معلن غير متحقق', ai_agent: 'وكيل ذكاء اصطناعي', suspected_bot: 'مشتبه', unknown: 'غير مصنف (قبل الجامع)' };
// الافتراضي (القيمة الفارغة) بشري أو غير مصنف: صفوف ما قبل الجامع غير مصنفة، فلا تصفر اللوحة
export const DEFAULT_CLASS_AR = 'بشري أو غير مصنف';
export const CLASS_OPTIONS = [['', DEFAULT_CLASS_AR], ['all', 'كل الفئات'], ...VISIT_CLASSES.map((c) => [c, CLASS_AR[c]])];

// ── صدق الشاشة (المرحلة 1 من تصور البوت والإنسان 2026-12-06): حالة الجامع مصدرها واحد، edge_since في التقرير.
// null: لا صف من جامع الحافة قط، فكل الزيارات غير مصنفة ولا مصدر للمتصفح والنظام والدولة والمدة والتحويلات والمرفوض.
// القيمة الخادمية للمرشح الافتراضي (likely_human) لا تتغير، فالتصدير والروابط كما هي؛ التسمية وحدها تتبع الحالة.
/** هل الجامع مفعّل: في التقرير صف واحد على الأقل من جامع الحافة */
export const collectorOn = (d) => !!d?.edge_since;
export const PENDING_AR = 'يبدأ مع تفعيل الجامع';
export const COLLECTOR_OFF_AR = 'جامع التصنيف غير مفعّل بعد، فلا تصنيف للبوتات';
export const COLLECTOR_HOW_AR = 'يبدأ التصنيف حين يُنشر الجامع ويُربط بالمواقع؛ وما قبله يبقى غير مصنف.';
export const DEFAULT_CLASS_OFF_AR = 'كل الزيارات (غير مصنفة)';
export const DEFAULT_OFF_NOTE = 'التصنيف لا يعمل قبل تفعيل الجامع، فالعرض الافتراضي يشمل كل الزيارات بلا فصل للبوتات.';
/** تسمية الفئة الافتراضية بحسب حالة الجامع: لا تدعي «بشري» وليس شيء مصنفًا */
export const defaultClassAr = (on) => (on ? DEFAULT_CLASS_AR : DEFAULT_CLASS_OFF_AR);
// قبل الجامع لا يقع في الفئات إلا «غير مصنف»، فالفئات الأخرى لا بيانات لها حتى يُفعَّل
export const CLASS_OFF_OK = ['', 'all', 'unknown'];
/** هل فئة مختارة لا يمكن أن تحمل بيانات قبل الجامع */
export const classPending = (cls, on) => !on && !!cls && !CLASS_OFF_OK.includes(cls);
export const CLASS_PENDING_NOTE = 'هذه الفئة يبدأ عدّها مع تفعيل الجامع، فلا زيارات فيها قبله.';
/** بطاقة الزيارات في النظرة العامة: قبل الجامع بلا أقواس متداخلة */
export const visitsCardAr = (cls, on, isDefault) => (!on && isDefault ? 'الزيارات (غير مصنفة)' : `الزيارات (${cls})`);
/** خيارات مرشح الفئة بحسب حالة الجامع: [قيمة، تسمية، معطّل]، والقيم نفسها في الحالتين */
export const classOptions = (on) => (on ? CLASS_OPTIONS
  : [['', DEFAULT_CLASS_OFF_AR], ...CLASS_OPTIONS.slice(1).map(([k, l]) => [k, l, classPending(k, false)])]);
// أبعاد لا مصدر لها إلا الجامع: المسار القديم يتركها فارغة فتظهر «غير معروف 100%» لو عُرضت
export const EDGE_ONLY_DIMS = ['browser', 'os', 'inapp', 'country', 'campaign', 'medium'];
export const CHANNEL_AR = { direct: 'مباشر أو غير معروف', search: 'بحث', social: 'اجتماعي', email: 'بريد', ai: 'مساعدات الذكاء الاصطناعي', paid: 'مدفوع', referral: 'إحالة', internal: 'بين مواقعنا', other: 'حملة أخرى' };
export const DEVICE_AR = { mobile: 'جوال', tablet: 'لوحي', desktop: 'حاسب', tv: 'تلفاز', bot: 'بوت' };
export const AI_KIND_AR = { training: 'تدريب', search: 'بحث وإجابة', user: 'نيابة عن مستخدم' };
export const NET_AR = { residential: 'سكني أو جوال', datacenter: 'مركز بيانات', unknown: 'غير معروف' };
export const EVENT_AR = { cta_click: 'نقر زر الدعوة', pricing_view: 'عرض الأسعار', signup_start: 'بدء التسجيل', signup_done: 'إتمام التسجيل', contact: 'تواصل' };
export const DWELL_AR = { lt2s: 'أقل من ثانيتين', '2-10s': '2 إلى 10 ثوانٍ', '10-30s': '10 إلى 30 ثانية', '30s-2m': '30 ثانية إلى دقيقتين', '2-10m': '2 إلى 10 دقائق', gt10m: 'أكثر من 10 دقائق' };
export const DWELL_ORDER = ['lt2s', '2-10s', '10-30s', '30s-2m', '2-10m', 'gt10m'];
export const REASON_AR = { ua_empty: 'بلا User-Agent', ua_headless: 'متصفح بلا واجهة', ua_automation: 'أداة آلية', webdriver: 'متصفح مُدار آليًا', no_languages: 'بلا لغات متصفح', ua_hints_mismatch: 'هوية متصفح متناقضة', no_origin: 'طلب من خارج المتصفح', datacenter: 'شبكة مركز بيانات', burst: 'مشاهدات متلاحقة', burst_source: 'مشاهدات متلاحقة من مصدر واحد', ua_bot_spoof: 'اسم بوت معروف من شبكة منزلية (انتحال)' };
export const REJECT_AR = { bad_origin: 'أصل غير معتمد', rate_limited: 'تجاوز حد المصدر', too_large: 'حمولة كبيرة', bad_json: 'حمولة غير صالحة', bad_site: 'موقع غير معروف', bad_event: 'حدث غير معروف', bad_path: 'مسار غير صالح', bad_visit: 'معرّف زيارة غير صالح', db_error: 'تعذّر الحفظ', over_cap: 'تجاوز السقف العام' };
export const DIM_AR = { channel: 'القناة', source: 'المصدر', medium: 'الوسيط', campaign: 'الحملة', device: 'الجهاز', browser: 'المتصفح', os: 'النظام', inapp: 'المتصفح المدمج', country: 'الدولة', lang: 'اللغة', net: 'نوع الشبكة' };
export const FILTER_AR = { class: 'الفئة', min_conf: 'أدنى ثقة', path: 'بادئة المسار', landing: 'صفحة الهبوط', event: 'الحدث', ...DIM_AR };
export const OTHER_AR = 'أخرى (قيم بأقل من 5 زيارات لكل منها)';
export const SMALL_AR = 'أقل من 5';
/** رقم خلية قد يخفيها الخادم (null مع small) لأنها أقل من k */
export const cellText = (n, small) => (small || n == null ? SMALL_AR : String(Number(n) || 0));

/** تسمية قيمة بعد بحسب بعدها، و«أخرى» للمدموج، والفارغ «غير معروف» */
export function labelOf(dim, v) {
  if (v === OTHER) return OTHER_AR;
  if (v == null || v === '') return dim === 'source' ? CHANNEL_AR.direct : 'غير معروف';
  const map = { class: CLASS_AR, channel: CHANNEL_AR, device: DEVICE_AR, net: NET_AR, event: EVENT_AR, dwell: DWELL_AR, reason: REASON_AR, reject: REJECT_AR, ai_kind: AI_KIND_AR }[dim];
  if (map) return map[v] || v;
  if (dim === 'country') { try { return new Intl.DisplayNames(['ar'], { type: 'region' }).of(v) || v; } catch { return v; } }
  if (dim === 'lang') { try { return new Intl.DisplayNames(['ar'], { type: 'language' }).of(v) || v; } catch { return v; } }
  return v;
}


const CLEAN = {
  class: (v) => (v === 'all' || VISIT_CLASSES.includes(v) ? v : ''),
  channel: (v) => (VISIT_CHANNELS.includes(v) ? v : ''),
  device: (v) => (VISIT_DEVICES.includes(v) ? v : ''),
  event: (v) => (VISIT_EVENTS.includes(v) ? v : ''),
  min_conf: (v) => (/^\d{1,3}$/.test(v) && Number(v) > 0 && Number(v) <= 100 ? v : ''),
};
/** جسم الطلب إلى admin.visits من حالة الرابط: المعروف وحده، والفارغ لا يُرسل */
export function requestOf(f = {}) {
  const out = { days: pickDays(f.days) };
  const r = customRange(f);
  if (r) { out.from = r.from; out.to = r.to; }
  const site = pickSite(f.site);
  if (site) out.site = site;
  for (const k of FILTER_KEYS) {
    const raw = String(f[k] ?? '').trim();
    const v = CLEAN[k] ? CLEAN[k](raw) : raw.slice(0, 200);
    if (v) out[k] = v;
  }
  return out;
}
/** نص المرشحات كاملًا للعنوان الفرعي للتصدير، والفئة الافتراضية مكتوبة صراحة */
export const filtersText = (f = {}, on = true) => {
  const list = activeFilters(f).map(([, t]) => t);
  if (!requestOf(f).class) list.unshift(`${FILTER_AR.class}: ${defaultClassAr(on)}`);
  return list.join(' · ');
};
/** رقائق المرشحات المفعلة: [مفتاح، نص] */
export const activeFilters = (f = {}) => FILTER_KEYS.filter((k) => requestOf(f)[k]).map((k) => [k, `${FILTER_AR[k]}: ${k === 'class' ? (f.class === 'all' ? 'كل الفئات' : CLASS_AR[f.class]) : k === 'min_conf' ? `${f[k]}٪` : labelOf(k, f[k])}`]);

/** هل الفرق صغير لا يُلوَّن نموًا ولا هبوطًا (دون SMALL_N في الطرفين) */
export const deltaNeutral = (d) => !!d && Math.max(Math.abs(d.cur), Math.abs(d.prev)) < SMALL_N;
/** نص المقارنة بالفترة السابقة لبطاقة. الصغير بلا نسبة: الانتقال من 1 إلى 2 ليس «+100%» */
export function deltaText(d) {
  if (!d || (!d.cur && !d.prev)) return 'لا بيانات للمقارنة';
  if (d.diff && deltaNeutral(d)) return `${d.diff > 0 ? '+' : '−'}${Math.abs(d.diff)} عن الفترة السابقة (عدد صغير)`;
  if (!d.diff) return 'مثل الفترة السابقة';
  return `${d.diff > 0 ? '+' : '−'}${Math.abs(d.diff)}${d.pct == null ? '' : ` (${Math.abs(d.pct)}٪)`} عن الفترة السابقة`;
}
/** معدل التفاعل: الزيارات المتفاعلة من الزيارات التي وصل حدث خروجها (لا من كل الزيارات، فالمسار القديم بلا تفاعل) */
export const engageRate = (t = {}) => (Number(t.engage_known) > 0 ? Math.round((Number(t.engaged || 0) / Number(t.engage_known)) * 100) : null);

/** صفوف التصدير التجميعي من التقرير: قسم، بعد، قيمة، زيارات، مشاهدات، والفترة السابقة لما له مقارنة. بلا visit_id ولا تجزئة،
 * والخلايا الصغيرة مدموجة من الخادم. يغطي كل كتلة تعرضها الشاشة بترتيب التبويبات، وما لا مصدر له إلا الجامع لا يُصدَّر قبله.
 * التصدير بالزر الموحد (Excel)، فاللوحة لا تعرف صيغة تصدير أخرى (exports.test.js) */
export function reportRows(d, on = true) {
  const rows = [];
  const num = (v) => (v == null ? SMALL_AR : Number(v || 0));
  const add = (section, dim, label, visits, views = '', prev = '') => rows.push({ section, dim, label: String(label ?? ''), visits: visits === '' ? '' : num(visits), views: views === '' ? '' : num(views), prev: prev === '' || prev == null ? '' : Number(prev) });
  const t = d?.totals || {}, p = d?.prev || {}, pb = d?.prev_by || {};
  const small = !!t.small;
  // نظرة عامة
  add('الإجمالي', '', 'الزيارات والمشاهدات', t.visits, t.views, p.small ? '' : p.visits);
  if (d?.prev) add('الفترة السابقة', '', 'الزيارات والمشاهدات', p.visits, p.views);
  if (!small) {
    const depth = Number(t.visits) > 0 ? Math.round((Number(t.views || 0) / Number(t.visits)) * 10) / 10 : 0;
    add('الإجمالي', '', 'صفحات لكل زيارة', depth);
    if (on) {
      const av = avgVisitors(d?.daily, d?.edge_since), pav = avgVisitors(d?.prev_daily, d?.edge_since);
      if (av != null) add('الإجمالي', '', 'متوسط الزوار الفريدين يوميًا', av, '', pav);
      const er = engageRate(t);
      if (er != null) add('الإجمالي', '', 'معدل التفاعل %', er, '', engageRate(p));
    }
  }
  for (const x of d?.daily || []) add('يوميًا', 'اليوم', String(x.day).slice(0, 10), x.small ? null : x.visits, x.small ? null : x.views);
  for (const x of d?.classes || []) add('من الزائر', '', labelOf('class', x.label), x.small ? null : x.visits, x.small ? null : x.views);
  if (on && (d?.events || []).length) for (const s of funnelSteps(d)) add('من الزيارة إلى التسجيل', '', s.label, s.visits);
  // الاكتساب: القنوات والمصادر والحملات والوسيط بالسابقة، ثم الهبوط بالتفاعل
  const PREV_DIM = { channel: 'channel', source: 'source', campaign: 'campaign' };
  for (const [dim, list] of Object.entries(d?.dims || {})) {
    if (!on && EDGE_ONLY_DIMS.includes(dim)) continue; // قبل الجامع أبعاد الجامع وحده فارغة القيمة، فلا تُصدَّر «غير معروف» بكل الزيارات
    const pm = PREV_DIM[dim] ? pb[PREV_DIM[dim]] : null;
    for (const x of list) add(['channel', 'source', 'campaign', 'medium'].includes(dim) ? 'الاكتساب' : 'الجمهور', DIM_AR[dim] || dim, labelOf(dim, x.label), x.visits, '', pm && x.label !== OTHER ? pm[x.label] : '');
  }
  for (const x of d?.landing || []) add('صفحات الهبوط', on && x.engaged != null && x.label !== OTHER ? `تفاعل ${pct(x.engaged, x.visits)}٪` : '', labelOf('', x.label), x.visits, '', x.label === OTHER ? '' : pb.landing?.[x.label]);
  // المحتوى
  for (const x of d?.pages || []) add('الصفحات', x.label === OTHER ? '' : siteName(x.site), x.label === OTHER ? OTHER_AR : x.path, x.visits, x.views, x.label === OTHER ? '' : pb.pages?.[`${x.site}\u0000${x.path}`]);
  if (on) {
    for (const k of DWELL_ORDER) { const x = (d?.dwell || []).find((r) => r.label === k); if (x) add('مشاهدات الصفحات حسب مدة البقاء', '', labelOf('dwell', k), x.visits); }
    for (const x of d?.events || []) add('التحويلات', `${x.n ?? SMALL_AR} مرة`, labelOf('event', x.label), x.visits);
  }
  // البوتات والأمن
  for (const x of d?.bots || []) add('البوتات والوكلاء', labelOf('class', x.class), x.label === OTHER ? OTHER_AR : labelOf('', x.label), x.visits, x.views);
  if (on) {
    for (const x of d?.bot_pages || []) add('ما زحفته البوتات', '', x.label === OTHER ? OTHER_AR : x.label, '', x.views);
    for (const x of d?.reasons || []) add('أسباب الاشتباه', '', labelOf('reason', x.label), x.visits);
    for (const x of d?.rejections || []) add('المرفوض', '', labelOf('reject', x.label), x.n);
    for (const x of d?.datacenter || []) add('مراكز البيانات يوميًا', 'اليوم', String(x.day).slice(0, 10), x.small ? null : x.dc, x.small ? null : x.known);
  }
  for (const x of d?.anomalies || []) add('الساعات الشاذة', `المعتاد ${x.median}`, String(x.hour), x.visits);
  // قناة الزحف اليومية: طلبات خادم من سجل Cloudflare لا زيارات، في عمود الزيارات ببعدها «طلبات» فلا تختلط بها
  for (const x of d?.crawl?.bots || []) add('ما زحفته البوتات من سجل Cloudflare', `طلبات، ${labelOf('class', x.class)}`, x.label === OTHER ? OTHER_AR : x.label === x.class ? 'بلا اسم معلن' : x.label, x.small ? null : x.requests);
  for (const x of d?.crawl?.pages || []) add('ما زحفته البوتات من سجل Cloudflare', 'طلبات، الصفحة', x.label === OTHER ? OTHER_AR : x.label, x.small ? null : x.requests);
  return rows;
}
export const REPORT_COLS = [
  { key: 'section', label: 'القسم', get: (r) => r.section, width: 20 },
  { key: 'dim', label: 'البعد', get: (r) => r.dim, width: 18 },
  { key: 'label', label: 'القيمة', get: (r) => r.label, width: 36 },
  { key: 'visits', label: 'الزيارات', get: (r) => r.visits, width: 12 },
  { key: 'views', label: 'المشاهدات', get: (r) => r.views, width: 12 },
  { key: 'prev', label: 'الفترة السابقة', get: (r) => r.prev, width: 14 },
];

// ── منشئ روابط UTM: واتساب ولينكدإن والبريد لا ترسل مُحيلًا، فالرابط الموسوم هو ما يفصلها عن «المباشر» ──
export const UTM_PRESETS = [['whatsapp', 'social', 'واتساب'], ['linkedin', 'social', 'لينكدإن'], ['x', 'social', 'إكس'], ['newsletter', 'email', 'البريد'], ['qr', 'offline', 'رمز QR مطبوع']];
// الحروف العربية تُنقل إلى لاتينية تقريبية، فالحملة المبنية هنا لاتينية صغيرة دائمًا وتُرشَّح بها اللوحة بلا لبس ترميز
const AR_LAT = { 'ا': 'a', 'أ': 'a', 'إ': 'i', 'آ': 'a', 'ء': '', 'ؤ': 'o', 'ئ': 'e', 'ب': 'b', 'ت': 't', 'ث': 'th', 'ج': 'j', 'ح': 'h', 'خ': 'kh', 'د': 'd', 'ذ': 'th', 'ر': 'r', 'ز': 'z', 'س': 's', 'ش': 'sh', 'ص': 's', 'ض': 'd', 'ط': 't', 'ظ': 'z', 'ع': 'a', 'غ': 'gh', 'ف': 'f', 'ق': 'q', 'ك': 'k', 'ل': 'l', 'م': 'm', 'ن': 'n', 'ه': 'h', 'ة': 'a', 'و': 'w', 'ي': 'y', 'ى': 'a', '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9' };
export const utmSlug = (v) => String(v || '').trim().toLowerCase().replace(/[\u0600-\u06ff]/g, (c) => AR_LAT[c] ?? '').replace(/\s+/g, '-').replace(/[^a-z0-9._-]/g, '').replace(/-{2,}/g, '-').slice(0, 100);
/** هل في النص حروف غير لاتينية نُقلت أو حُذفت (فيُنبَّه المستخدم أن الحملة كُتبت لاتينية) */
export const utmTransliterated = (v) => /[^\x00-\x7f]/.test(String(v || ''));
const slug = utmSlug;
/** الرابط الموسوم، أو null إن لم يكن الأساس رابط https على نطاقنا، أو نقص المصدر أو الوسيط أو الحملة */
export function utmUrl(base, { source, medium, campaign, content, term } = {}) {
  let u;
  try { u = new URL(String(base || '').trim()); } catch { return null; }
  if (u.protocol !== 'https:' || !/(^|\.)sunkvalue\.com$/.test(u.hostname)) return null;
  const v = { source: slug(source), medium: slug(medium), campaign: slug(campaign), content: slug(content), term: slug(term) };
  if (!v.source || !v.medium || !v.campaign) return null;
  for (const k of Object.keys(v)) { u.searchParams.delete(`utm_${k}`); if (v[k]) u.searchParams.set(`utm_${k}`, v[k]); }
  return u.toString();
}

// ════════════════════════════════════════════════════════════════
// المرحلة 2 من تصور الزيارات (تحليل كامل وضبط، 2026-12-06)
// ════════════════════════════════════════════════════════════════

// ── المدة: مدد ثابتة، وهذا الشهر والشهر الماضي ومدة مخصصة بتاريخين (from وto في الرابط، والخادم يحسب الأيام منهما) ──
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
/** اليوم بتوقيت الرياض لحظة t */
export const riyadhDayOf = (t) => utcDay(t);
/** أقدم يوم يقبله الخادم بداية لمدى مخصص (visitFilters: MAX_DAYS يومًا آخرها اليوم الجاري) */
export const minFromDay = (now = Date.now()) => utcDay(now - (MAX_DAYS - 1) * 864e5);
/** المدى المخصص من الرابط إن صح (from قبل to أو مثله، ولا يتجاوز اليوم، ولا يبدأ قبل حد الخادم MAX_DAYS) */
export function customRange(f = {}, now = Date.now()) {
  const from = String(f.from || ''), to = String(f.to || '');
  if (!ISO_DAY.test(from) || !ISO_DAY.test(to) || from > to || to > utcDay(now) || from < minFromDay(now)) return null;
  return { from, to };
}
/** هذا الشهر (حتى اليوم) والشهر الماضي كاملًا، بأيام الرياض */
export function monthRange(kind, now = Date.now()) {
  const today = utcDay(now);
  const [y, m] = today.split('-').map(Number);
  if (kind === 'month') return { from: `${today.slice(0, 7)}-01`, to: today };
  const py = m === 1 ? y - 1 : y, pm = m === 1 ? 12 : m - 1;
  const last = new Date(Date.UTC(py, pm, 0)).getUTCDate();
  const mm = String(pm).padStart(2, '0');
  return { from: `${py}-${mm}-01`, to: `${py}-${mm}-${String(last).padStart(2, '0')}` };
}
/** قيمة منتقي المدة من حالة الرابط: عدد أيام، أو month أو lastmonth أو custom */
export function periodOf(f = {}, now = Date.now()) {
  const r = customRange(f, now);
  if (!r) return String(pickDays(f.days));
  for (const k of ['month', 'lastmonth']) { const m = monthRange(k, now); if (m.from === r.from && m.to === r.to) return k; }
  return 'custom';
}
export const PERIOD_EXTRA = [['month', 'هذا الشهر'], ['lastmonth', 'الشهر الماضي'], ['custom', 'مدة مخصصة']];
/** يوم نهاية مدى خادمي (to حصري): اليوم السابق للحظة النهاية بتوقيت الرياض */
export const endDayOf = (iso) => utcDay(Date.parse(iso) - 1);
export const startDayOf = (iso) => utcDay(Date.parse(iso));

// ── رقائق المرشحات من الخادم (d.filters المطبقة وd.dropped المرفوضة)، فلا تبدو اللوحة مرشحة بما لم يُطبق ──
/** ما يطبقه كل تبويب: البوتات والأمن يتبعان الموقع والمدة وحدهما (analytics_report_site) */
export const tabScope = (tab) => (tab === 'bots' || tab === 'security' ? [] : FILTER_KEYS);
export const SCOPE_NOTE = 'هذا القسم يتبع الموقع والمدة وحدهما';
export const INACTIVE_AR = 'لا ينطبق على هذا القسم';
/** نص قيمة مرشح لرقيقته: بادئة المسار تُقال بادئة */
export function chipText(k, v) {
  // المسار المرمّز بالنسبة (%D8%A7) يُعرض بحروفه، ومطابقته تقريبية حتى يُهرَّب % في نمط LIKE (ترحيل المتابعة المؤجل)
  if (k === 'path') {
    if (!v.includes('%')) return `القسم يبدأ بـ ${v}`;
    let shown = v;
    try { shown = decodeURIComponent(v); } catch { /* يبقى كما هو */ }
    return `القسم يبدأ بـ ${shown} (مطابقة تقريبية)`;
  }
  if (k === 'class') return `${FILTER_AR.class}: ${v === 'all' ? 'كل الفئات' : CLASS_AR[v] || v}`;
  if (k === 'min_conf') return `${FILTER_AR.min_conf}: ${v}٪`;
  return `${FILTER_AR[k] || k}: ${labelOf(k, v)}`;
}
/**
 * الرقائق: [مفتاح، نص، { dropped, inactive }]. من الخادم حين يصل التقرير (الفئة الافتراضية likely_human لا رقيقة لها)،
 * ومن الرابط قبله. المرفوض «تعذّر تطبيق مرشح: …»، والمطبق خارج نطاق التبويب باهت بلا أن يُحذف من الرابط.
 */
export function chipsOf(d, f = {}, tab = 'overview') {
  const scope = tabScope(tab);
  const out = [];
  const applied = d?.filters && typeof d.filters === 'object' ? d.filters : null;
  if (applied) {
    for (const k of FILTER_KEYS) {
      const v = applied[k];
      if (v == null || v === '') continue;
      if (k === 'class' && !f.class) continue;
      out.push([k, chipText(k, String(v)), { dropped: false, inactive: !scope.includes(k) }]);
    }
    if (f.class === 'all' && !applied.class) out.push(['class', chipText('class', 'all'), { dropped: false, inactive: !scope.includes('class') }]);
  } else {
    for (const [k] of activeFilters(f)) out.push([k, chipText(k, f[k]), { dropped: false, inactive: !scope.includes(k) }]);
  }
  for (const x of d?.dropped || []) out.push([x.key, x.key === 'range' ? `تعذّر تطبيق المدة المخصصة ${x.value}، والمعروض آخر ${d.days || 30} يومًا` : `تعذّر تطبيق مرشح: ${FILTER_AR[x.key] || x.key} ${x.value}`, { dropped: true, inactive: false }]);
  return out;
}
/** مسح مرشحات التفصيل وحدها: التبويب والموقع والمدة باقية */
export const resetPatch = () => Object.fromEntries(FILTER_KEYS.map((k) => [k, '']));

/** هل تصير القيمة مرشحًا يقبله الخادم (القواعد نفسها: visitFilters)، والجذر '/' لا يرشح شيئًا (بادئة كل المسارات) */
export function filterable(dim, v) {
  if (!FILTER_KEYS.includes(dim) || v === OTHER || v == null || v === '') return false;
  if (dim === 'path' && v === '/') return false;
  return visitFilters({ [dim]: v }).filters[dim] != null;
}

// ── صدق المقاييس ──
/**
 * متوسط الزوار الفريدين يوميًا منذ أول يوم فيه بيانات جامع (visitors > 0). الأيام المخفية (أقل من 5 زيارات) تبقى في المقام
 * بتقدير وسطها (2، وزوارها بين 1 و4)، فلا يُحذف اليوم الضعيف ويبقى القوي فيتضخم المتوسط. وإن زادت المخفية على ربع الأيام
 * فالمتوسط غير متاح (null): التقدير حينها أكبر من أن يُعرض رقمًا.
 */
export const SMALL_DAY_EST = 2;
export function avgVisitors(daily, since) {
  const rows = [...(daily || [])].sort((a, b) => String(a.day ?? '').localeCompare(String(b.day ?? '')));
  // البداية يوم تفعيل الجامع (edge_since) إن عُرف، وإلا أول يوم فيه زوار
  const sinceDay = since && !Number.isNaN(Date.parse(since)) ? utcDay(Date.parse(since)) : null;
  const start = sinceDay ? rows.findIndex((x) => String(x.day ?? '').slice(0, 10) >= sinceDay) : rows.findIndex((x) => !x.small && Number(x.visitors) > 0);
  if (start < 0) return null;
  const days = rows.slice(start);
  if (!days.some((x) => !x.small && Number(x.visitors) > 0)) return null;
  const hidden = days.filter((x) => x.small).length;
  if (hidden * 4 > days.length) return null;
  const known = days.reduce((a, x) => a + (x.small ? SMALL_DAY_EST : Number(x.visitors || 0)), 0);
  return Math.round(known / days.length);
}
/** نسبة التحويل: زيارات الحدث من كل زيارات المدة (لا من مجموع الأحداث) */
export const conversionRate = (visits, d) => pct(visits, Number(d?.totals?.visits || 0));
/** هل المرشحات المفعلة أوصلت الزيارات إلى صفر (لا صغر مخفي) */
export const emptyUnderFilters = (d, f = {}) => !!d?.totals && !d.totals.small && Number(d.totals.visits || 0) === 0 && activeFilters(f).some(([k]) => k !== 'class');
/** لون الفرق: لا أحمر حين الجارية صفر (لا شيء يُقارن)، ولا لون للصغير */
export const deltaTone = (dl) => (!dl || !dl.diff || deltaNeutral(dl) || dl.cur === 0 ? '' : dl.diff > 0 ? 'up' : 'down');

// ── عمود التغير ▲▼ من prev_by، بقاعدة k نفسها: صف مخفي في أي من الفترتين بلا تغير ──
export function rowChange(row, prevMap, key = row?.label) {
  if (!row || !prevMap || row.small || row.label === OTHER || row.visits == null || Number(row.visits) < K_MIN) return null;
  const p = prevMap[key];
  if (p == null) return null;
  return delta(row.visits, p);
}
export const changeText = (dl) => (!dl ? '' : !dl.diff ? 'كما هي' : `${dl.diff > 0 ? '▲' : '▼'} ${dl.pct == null ? Math.abs(dl.diff) : `${Math.abs(dl.pct)}٪`}`);

// ── من الزيارة إلى التسجيل: زيارات بلغت كل خطوة (لا تسلسل صارم)، من مجمع الأحداث القائم ──
export const FUNNEL = ['cta_click', 'pricing_view', 'signup_start', 'signup_done'];
export function funnelSteps(d) {
  const ev = d?.events || [];
  const t = d?.totals || {};
  const steps = [{ key: 'visits', label: 'الزيارات', visits: t.small ? null : Number(t.visits || 0) }];
  for (const k of FUNNEL) {
    const r = ev.find((x) => x.label === k);
    // الغائب: صفر إن لم يصل حدث قط، وإلا «أقل من 5» (قد يكون مدموجًا في «أخرى» تحت k)
    steps.push({ key: k, label: EVENT_AR[k], visits: r ? (r.small ? null : r.visits) : ev.length ? null : 0 });
  }
  return steps;
}

// ── الفرز في الجداول: المفتاح والاتجاه في الرابط (sort=views أو -visits)، والافتراضي الزيارات تنازليًا ──
export function sortRows(rows, sort = '', keys = ['visits', 'views']) {
  const desc = !String(sort).startsWith('+');
  const k = String(sort).replace(/^[+-]/, '');
  const key = keys.includes(k) ? k : keys[0];
  const list = [...(rows || [])];
  const others = list.filter((r) => r.label === OTHER);
  const main = list.filter((r) => r.label !== OTHER);
  main.sort((a, b) => { const x = Number(a[key] ?? -1), y = Number(b[key] ?? -1); return desc ? y - x : x - y; });
  return [...main, ...others];
}
export const sortOf = (sort, keys) => { const k = String(sort || '').replace(/^[+-]/, ''); return { key: keys.includes(k) ? k : keys[0], desc: !String(sort || '').startsWith('+') }; };

// ── تبويبات: سؤال واحد لكل قسم ──
export const TAB_Q = { overview: 'كم زارنا وهل نزيد؟', acquisition: 'من أين جاؤوا وأي حملة نجحت؟', content: 'ماذا قرؤوا وأين دخلوا؟', audience: 'بأي جهاز ومن أي بلد؟', bots: 'من الآليون وماذا زحفوا؟', security: 'هل نتعرض لعبث؟' };

// ── سياسة robots لاسم بوت من المصدر الواحد (shared/ai-crawlers.json) ──
export const robotsOf = (name) => ROBOTS_POLICY[name] || null;
export const BOTS_CAP = 60, BOT_PAGES_CAP = 30, PAGES_CAP = 100;

// ── منشئ UTM: صفحات المواقع المقيسة وحدها من القائمة الواحدة (VISIT_SITE_URLS) ──
export const UTM_BASES = [
  [`${VISIT_SITE_URLS['mi-home']}/leaders/`, 'برنامج القادة في الموقع الرئيسي'],
  [`${VISIT_SITE_URLS['mi-home']}/`, 'الموقع الرئيسي'],
  [`${VISIT_SITE_URLS['mi-leaders']}/`, 'تطبيق القادة'],
  [`${VISIT_SITE_URLS['mi-matrix']}/`, 'مصفوفة التأثير'],
];
export const UTM_DEFAULT_BASE = UTM_BASES[0][0];
/** هل الرابط على موقع مقيس (وإلا لا تُسجَّل الحملة) */
export function measuredBase(base) {
  try { const u = new URL(String(base || '')); return Object.values(VISIT_SITE_URLS).some((x) => new URL(x).hostname === u.hostname); } catch { return false; }
}
