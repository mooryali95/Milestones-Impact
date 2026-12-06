// ════════════════════════════════════════════════════════════════
// زيارات الموقع واتجاه البرنامج: دوال خالصة بلا واجهة (يحرسها visits.test.js)
// ════════════════════════════════════════════════════════════════
// تصور صفحة الزيارات 2026-11-26 (المرحلة 2): ملء الأيام الفارغة، ومقارنة آخر أسبوعين مكتملين، وتطبيع المسارات
// والمصادر نصًّا لا روابط، وضغط الأسابيع الصفرية في الوسط، وإخفاء الأعداد الصغيرة لمن لا يرى المشاركين.

// تصور الزيارات 2026-11-29 («العمود الأوسط»): الأيام بتوقيت الرياض كما يجمع analytics_report، والمرشحات في الرابط، والتصدير
// تجميعي بلا visit_id، ومنشئ روابط UTM. ثوابت المرشحات وقوائمها المغلقة من visit-report.js (المصدر الواحد مع الخادم).

import { OTHER, VISIT_CHANNELS, VISIT_CLASSES, VISIT_DEVICES, VISIT_EVENTS, delta } from '../../supabase/functions/leaders-api/visit-report.js';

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
    by.set(k, o);
  }
  const end = utcDay(now);
  const out = [];
  for (let i = days; i >= 0; i--) {
    const k = utcDay(Date.parse(`${end}T00:00:00Z`) - i * DAY);
    out.push({ day: k, visits: by.get(k)?.visits || 0, views: by.get(k)?.views || 0 });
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
  const by = `${c.dir === 'up' ? 'زيادة' : 'نقص'} ${Math.abs(c.diff)}${c.pct == null ? '' : ` (${Math.abs(c.pct)}%)`}`;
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
export const gapLabel = (n) => (n === 2 ? 'أسبوعان بلا نشاط' : n <= 10 ? `${n} أسابيع بلا نشاط` : `${n} أسبوعًا بلا نشاط`);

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
export const URL_KEYS = ['tab', 'days', 'site', ...FILTER_KEYS];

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
export const REJECT_AR = { bad_origin: 'أصل غير معتمد', rate_limited: 'تجاوز حد المصدر', too_large: 'حمولة كبيرة', bad_json: 'حمولة غير صالحة', bad_site: 'موقع غير معروف', bad_event: 'حدث غير معروف', bad_path: 'مسار غير صالح', bad_visit: 'معرّف زيارة غير صالح', db_error: 'تعذّر الحفظ' };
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

/** هل يُنقر الصف ليصير مرشحًا: بعد له مرشح، وليس «أخرى» ولا فارغًا */
export const filterable = (dim, v) => FILTER_KEYS.includes(dim) && v !== OTHER && v != null && v !== '';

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
export const activeFilters = (f = {}) => FILTER_KEYS.filter((k) => requestOf(f)[k]).map((k) => [k, `${FILTER_AR[k]}: ${k === 'class' ? (f.class === 'all' ? 'كل الفئات' : CLASS_AR[f.class]) : k === 'min_conf' ? `${f[k]}%` : labelOf(k, f[k])}`]);

/** هل الفرق صغير لا يُلوَّن نموًا ولا هبوطًا (دون SMALL_N في الطرفين) */
export const deltaNeutral = (d) => !!d && Math.max(Math.abs(d.cur), Math.abs(d.prev)) < SMALL_N;
/** نص المقارنة بالفترة السابقة لبطاقة. الصغير بلا نسبة: الانتقال من 1 إلى 2 ليس «+100%» */
export function deltaText(d) {
  if (!d || (!d.cur && !d.prev)) return 'لا بيانات للمقارنة';
  if (d.diff && deltaNeutral(d)) return `${d.diff > 0 ? '+' : '−'}${Math.abs(d.diff)} عن الفترة السابقة (عدد صغير)`;
  if (!d.diff) return 'مثل الفترة السابقة';
  return `${d.diff > 0 ? '+' : '−'}${Math.abs(d.diff)}${d.pct == null ? '' : ` (${Math.abs(d.pct)}%)`} عن الفترة السابقة`;
}
/** معدل التفاعل: الزيارات المتفاعلة من الزيارات التي وصل حدث خروجها (لا من كل الزيارات، فالمسار القديم بلا تفاعل) */
export const engageRate = (t = {}) => (Number(t.engage_known) > 0 ? Math.round((Number(t.engaged || 0) / Number(t.engage_known)) * 100) : null);

/** صفوف التصدير التجميعي من التقرير: قسم، بعد، قيمة، زيارات، مشاهدات. بلا visit_id ولا تجزئة، والخلايا الصغيرة مدموجة من الخادم.
 * التصدير بالزر الموحد (Excel)، فاللوحة لا تعرف صيغة تصدير أخرى (exports.test.js) */
export function reportRows(d, on = true) {
  const rows = [];
  const num = (v) => (v == null ? SMALL_AR : Number(v || 0));
  const add = (section, dim, label, visits, views = '') => rows.push({ section, dim, label: String(label ?? ''), visits: num(visits), views: views === '' ? '' : num(views) });
  const t = d?.totals || {};
  add('الإجمالي', '', 'الزيارات والمشاهدات', t.visits, t.views);
  if (d?.prev) add('الفترة السابقة', '', 'الزيارات والمشاهدات', d.prev.visits, d.prev.views);
  for (const x of d?.daily || []) add('يوميًا', 'اليوم', String(x.day).slice(0, 10), x.visits, x.views);
  // قبل الجامع أبعاد الجامع وحده فارغة القيمة، فلا تُصدَّر «غير معروف» بكل الزيارات
  for (const [dim, list] of Object.entries(d?.dims || {})) if (on || !EDGE_ONLY_DIMS.includes(dim)) for (const x of list) add('الجمهور والاكتساب', DIM_AR[dim] || dim, labelOf(dim, x.label), x.visits);
  for (const p of d?.pages || []) add('الصفحات', p.label === OTHER ? '' : siteName(p.site), p.label === OTHER ? OTHER_AR : p.path, p.visits, p.views);
  for (const x of d?.landing || []) add('صفحات الهبوط', '', labelOf('', x.label), x.visits);
  for (const x of d?.classes || []) add('الفئات', '', labelOf('class', x.label), x.visits, x.views);
  for (const x of d?.bots || []) add('البوتات والوكلاء', labelOf('class', x.class), labelOf('', x.label), x.visits, x.views);
  for (const x of d?.rejections || []) add('المرفوض', '', labelOf('reject', x.label), x.n);
  return rows;
}
export const REPORT_COLS = [
  { key: 'section', label: 'القسم', get: (r) => r.section, width: 20 },
  { key: 'dim', label: 'البعد', get: (r) => r.dim, width: 18 },
  { key: 'label', label: 'القيمة', get: (r) => r.label, width: 36 },
  { key: 'visits', label: 'الزيارات', get: (r) => r.visits, width: 12 },
  { key: 'views', label: 'المشاهدات', get: (r) => r.views, width: 12 },
];

// ── منشئ روابط UTM: واتساب ولينكدإن والبريد لا ترسل مُحيلًا، فالرابط الموسوم هو ما يفصلها عن «المباشر» ──
export const UTM_PRESETS = [['whatsapp', 'social', 'واتساب'], ['linkedin', 'social', 'لينكدإن'], ['x', 'social', 'إكس'], ['newsletter', 'email', 'البريد'], ['qr', 'offline', 'رمز QR مطبوع']];
const slug = (v) => String(v || '').trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9._\-؀-ۿ]/g, '').slice(0, 100);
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
