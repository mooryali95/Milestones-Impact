// ════════════════════════════════════════════════════════════════
// عروض قائمة المبادرات: المصدر الواحد للخادم (initiative-list.ts) ولوحة الإدارة (Capstones.jsx)
// ════════════════════════════════════════════════════════════════
// بعدان للتصفية (تصور صفحة المبادرات، المرحلة 1أ): stage مفتاح واحد من مراحل المبادرة (capstone-stage.js)، وflag أعلام
// متداخلة ليست مراحل. قيم status وview القديمة تُترجم إليهما، فيبقى كل رابط محفوظ صالحًا
import { INITIATIVE_STAGE_KEYS, INITIATIVE_STAGE_LABEL } from './capstone-stage.js';
import { NO_REVIEWER_VIEW, REVIEWER_STATE_AR } from './labels.js';
import { STATUS_TITLES_ADMIN } from './capstone.js';

export const SPONSOR_EXPIRED_AR = 'انتهت مهلة الراعي';
/** الأعلام: كل علم شرط على الصف المحسوب، وقد يجتمع علمان في صف، فلا تُجمع عداداتها */
export const CAP_FLAGS = Object.freeze([
  { key: NO_REVIEWER_VIEW, label: REVIEWER_STATE_AR.none, test: (x) => x.initiative_stage === 'submitted' && x.reviewer?.state === 'none' },
  { key: 'sponsor_expired', label: SPONSOR_EXPIRED_AR, test: (x) => x.sponsor_state === 'expired' },
]);
const FLAG_KEYS = CAP_FLAGS.map((f) => f.key);

// العروض السريعة في شريط الفلترة: المراحل بترتيب الطابور أولًا، والأعلام بعد ما تخصه، ثم «الكل»
const BAR = ['submitted', NO_REVIEWER_VIEW, 'accepted', 'sponsor', 'sponsor_expired', 'returned', 'approved', 'chapters', 'card', 'not_started'];
export const CAP_VIEWS = Object.freeze([
  ...BAR.map((k) => (INITIATIVE_STAGE_KEYS.includes(k) ? { key: k, label: INITIATIVE_STAGE_LABEL[k], kind: 'stage' } : { ...CAP_FLAGS.find((f) => f.key === k), kind: 'flag' })),
  { key: 'all', label: 'الكل', kind: 'all' },
]);

// حالات status القديمة (صف capstones) ← مرحلة: «مقيَّمة» تشمل ما ينتظر الراعي، و«مسودة» الفصول
const LEGACY_STATUS = { draft: 'chapters', submitted: 'submitted', returned: 'returned', accepted: 'accepted', approved: 'approved' };

/** العرض (view) أو status القديم ← { stage, flag }. «الكل» وما لا يُعرف: بلا تصفية */
export function viewQuery(view) {
  const v = String(view || '');
  if (INITIATIVE_STAGE_KEYS.includes(v)) return { stage: v, flag: '' };
  if (FLAG_KEYS.includes(v)) return { stage: '', flag: v };
  if (LEGACY_STATUS[v]) return { stage: LEGACY_STATUS[v], flag: '' };
  return { stage: '', flag: '' };
}

// شرائح الجاهزية والانتظار: حدود صريحة يقرؤها الخادم والشاشة
export const READY_BANDS = Object.freeze({ lt50: [0, 49], '50_79': [50, 79], '80p': [80, 100] });
export const READY_AR = Object.freeze({ lt50: 'أقل من 50', '50_79': '50 إلى 79', '80p': '80 فأكثر' });
export const WAITED_DAYS = Object.freeze({ gt7: 7, gt14: 14 });
export const WAITED_AR = Object.freeze({ gt7: 'أكثر من 7 أيام', gt14: 'أكثر من 14 يومًا' });
export const DECIDED_AR = Object.freeze({ admin: 'الإدارة', advisor: 'المستشار', none: 'لم يُقرر' });
export const SORT_KEYS = Object.freeze(['at', 'ready', 'name', 'waited', 'score']);

/** في الشريحة؟ الجاهزية الفارغة (لم تُقس) خارج كل شريحة */
export function inReadyBand(readiness, band) {
  const b = READY_BANDS[band];
  if (!b) return true;
  if (readiness == null) return false;
  const n = Math.round(Number(readiness));
  return n >= b[0] && n <= b[1];
}

// منذ متى ينتظر الصف، بحسب مرحلته (البطاقة والفصول ولم يبدأ: لا عمود بداية موثوقًا)
export function waitingSince(stage, c) {
  if (!c) return null;
  if (stage === 'submitted') return c.submitted_at || null;
  if (stage === 'returned' || stage === 'accepted') return c.reviewed_at || null;
  if (stage === 'sponsor') return c.sponsor_invited_at || c.reviewed_at || null;
  return null;
}
export function waitedDays(since, now = Date.now()) {
  if (!since) return null;
  const t = Date.parse(since);
  return Number.isFinite(t) ? Math.max(0, Math.floor((now - t) / 86400000)) : null;
}

/** الترتيب الافتراضي: طابور المراجعة الأقدم أولًا، وما سواه الأحدث تسليمًا */
export const defaultSort = (q) => (q?.sort && SORT_KEYS.includes(String(q.sort).replace(/^-/, '')) ? String(q.sort) : q?.stage === 'submitted' ? 'at' : '-at');

/** مفتاح الترتيب لصف محسوب. name: اسم القائد */
const SORT_GET = {
  at: (x) => x.submitted_at || null, ready: (x) => x.readiness ?? null, name: (x) => x.full_name || null,
  waited: (x) => x.waited_days ?? null, score: (x) => x.score ?? null,
};
/** ترتيب مستقر: الفارغ آخرًا في الاتجاهين، ثم participant_id */
export function sortInitiatives(rows, sort) {
  const desc = String(sort || '').startsWith('-');
  const get = SORT_GET[String(sort || '').replace(/^-/, '')] || SORT_GET.at;
  return [...rows].sort((a, b) => {
    const x = get(a), y = get(b);
    if (x == null && y != null) return 1;
    if (y == null && x != null) return -1;
    if (x != null && y != null && x !== y) {
      const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'ar');
      if (c) return desc ? -c : c;
    }
    return String(a.participant_id).localeCompare(String(b.participant_id));
  });
}

/**
 * شروط التصفية على الصف المحسوب، كل بعد منفصل ليُعدّ كل بعد بغير شرطه (العدادات الوجهية).
 * q: نص مطبَّع مسبقًا (match يقرر التطابق). decided: kind من سجل القرار أو null
 * @param {Record<string, any>} q
 * @param {{ match?: ((x: any) => boolean) | null }} [opts]
 * @returns {Record<string, (x: any) => boolean>}
 */
export function predicates(q, { match = null } = {}) {
  const out = {};
  if (q.stage) out.stage = (x) => x.initiative_stage === q.stage;
  const flag = CAP_FLAGS.find((f) => f.key === q.flag);
  if (flag) out.flag = flag.test;
  if (q.org) out.org = (x) => (x.org_id || '') === q.org;
  if (q.scope) out.scope = (x) => (x.scope || '') === q.scope;
  if (q.cohort) out.cohort = (x) => (x.cohort_id || '') === q.cohort;
  if (q.reviewer) out.reviewer = (x) => (q.reviewer === 'none' ? x.reviewer?.state === 'none' : q.reviewer === 'fallback' ? x.reviewer?.state === 'fallback' : x.reviewer_id === q.reviewer);
  if (q.ready && READY_BANDS[q.ready]) out.ready = (x) => inReadyBand(x.readiness, q.ready);
  if (q.waited && WAITED_DAYS[q.waited]) out.waited = (x) => x.waited_days != null && x.waited_days > WAITED_DAYS[q.waited];
  if (q.decided === 'none') out.decided = (x) => !x.decided;
  else if (q.decided === 'admin') out.decided = (x) => x.decided && x.decided_by === 'admin';
  else if (q.decided === 'advisor') out.decided = (x) => x.decided && !!x.decided_by && x.decided_by !== 'admin';
  if (q.q && match) out.q = match;
  return out;
}
export const passes = (preds, x, skip = '') => Object.entries(preds).every(([k, f]) => k === skip || f(x));

/** العدادات الوجهية: المراحل بكل شرط إلا المرحلة، والأعلام بكل شرط إلا العلم */
export function facetCounts(rows, preds) {
  const stages = Object.fromEntries(INITIATIVE_STAGE_KEYS.map((k) => [k, 0]));
  const flags = Object.fromEntries(CAP_FLAGS.map((f) => [f.key, 0]));
  for (const x of rows) {
    if (passes(preds, x, 'stage') && x.initiative_stage in stages) stages[x.initiative_stage] += 1;
    if (passes(preds, x, 'flag')) for (const f of CAP_FLAGS) if (f.test(x)) flags[f.key] += 1;
  }
  return { stages, flags };
}

/** عدادات شريط العروض من عدادات الخادم: المراحل والأعلام بمفاتيحها، و«الكل» مجموع المراحل */
export function viewCounts(counts) {
  const s = counts?.stages || {}, f = counts?.flags || {};
  return { ...s, ...f, all: Object.values(s).reduce((a, n) => a + (Number(n) || 0), 0) };
}

/** مفاتيح جسم الطلب المقبولة، تُقرأ من الرابط ومن الجسم */
export const LIST_KEYS = Object.freeze(['q', 'stage', 'flag', 'org', 'scope', 'cohort', 'reviewer', 'ready', 'waited', 'decided', 'sort']);

// ── العروض القديمة بحالة صف الوثيقة (status) ──
// تقرؤها الشاشة حين يأتي الرد بلا عدادات الخادم (رد قديم أو محاكاة)، فتُصفّى في المتصفح كما كانت قبل المرحلة 1أ.
// طابور المراجعة أولًا، ثم ما قيد البناء، ثم «الكل» للمحفظة كاملة (تحليل لوحة الإدارة 2026-11-15)
export const EXPIRED_PRESET = { key: 'sponsor_expired', label: SPONSOR_EXPIRED_AR, test: (x) => x.sponsor_state === 'expired' };
// «بلا مراجع» (تصور صدق حالة المراجع، المرحلة 1): وثيقة مقدَّمة لا مستشار لها ولا مشرف افتراضي، بعدّادها في الشريط
export const NO_REVIEWER_PRESET = { key: NO_REVIEWER_VIEW, label: REVIEWER_STATE_AR.none, test: (x) => x.status === 'submitted' && x.reviewer?.state === 'none' };
export const CAP_PRESETS = [
  ...['submitted', 'accepted', 'returned', 'approved', 'draft'].map((k) => ({ key: k, label: STATUS_TITLES_ADMIN[k], test: (x) => x.status === k })),
  { key: 'all', label: 'الكل', test: () => true },
];
CAP_PRESETS.splice(CAP_PRESETS.findIndex((p) => p.key === 'accepted') + 1, 0, EXPIRED_PRESET);
CAP_PRESETS.splice(CAP_PRESETS.findIndex((p) => p.key === 'submitted') + 1, 0, NO_REVIEWER_PRESET);
