// ════════════════════════════════════════════════════════════════
// جدول التقدم الموحد (تصور جدول التقدم، المرحلة 1): أعمدة الشاشة والتنزيل وحالة الرابط، بلا واجهة ليُختبر وحده
// ════════════════════════════════════════════════════════════════
// الصفوف من admin.progress-table محسوبة على الخادم من مصادرها (قائمة الدفعة وقائمة المبادرات). هنا تعريف واحد للأعمدة
// (key وlabel وwidth وget بنمط rosterExportCols) يُرسم منه الجدول ويُبنى منه ملف التنزيل، فلا يختلفان. أسماء الحالات من
// مصادرها: STATE_AR من cohort-roster.js، وCARD_STATE_AR من labels.js، وحالة الوثيقة بوسمها من initiativeTracks على الخادم.
import { STATE_AR } from './cohort-roster.js';
import { CARD_STATE_AR, countAr, daysAr, DOC_STATE_AR, PROGRESS_TABLE_AR as T } from '../../supabase/functions/leaders-api/labels.js';
import { PROGRESS_KEYS, PROGRESS_PRESETS } from '../../supabase/functions/leaders-api/progress-table.js';

export { PROGRESS_KEYS, STATE_AR };
export const PRESETS = PROGRESS_PRESETS.map((p) => ({ key: p.key, label: T.presets[p.key] }));

/** الجاهزية كما تُعرض: جاهزة أو غير جاهزة قبل الإرسال، ورقمها المحفوظ بعده */
export function readyAr(r) {
  if (!r?.derived || r.readiness == null) return '';
  if (r.ready === true) return `${T.ready.yes} ${r.readiness}٪`;
  if (r.ready === false) return `${T.ready.no} ${r.readiness}٪`;
  return r.readiness_shown ? `${r.readiness}٪ ${T.ready.after}` : '';
}

/** @param {{ date: (d: any) => string }} fmt */
export function progressCols({ date }) {
  const c = T.cols;
  return [
    { key: 'name', label: c.name, width: 26, get: (r) => r.name },
    { key: 'org', label: c.org, width: 24, get: (r) => r.organization },
    { key: 'track', label: c.track, width: 22, get: (r) => r.track },
    { key: 'state', label: c.state, width: 16, get: (r) => STATE_AR[r.state] || '' },
    { key: 'progress', label: c.progress, width: 12, get: (r) => r.progress },
    { key: 'late', label: c.late, width: 10, get: (r) => (r.late ? T.yes : T.no) },
    { key: 'days', label: c.days, width: 14, get: (r) => r.days },
    { key: 'card', label: c.card, width: 18, get: (r) => (r.card_state ? CARD_STATE_AR[r.card_state] : T.none) },
    { key: 'doc', label: c.doc, width: 18, get: (r) => r.doc_label || T.none },
    { key: 'ready', label: c.ready, width: 18, get: readyAr },
    { key: 'reason', label: c.reason, width: 30, get: (r) => r.readiness_reason || '' },
    { key: 'completeness', label: c.completeness, width: 18, get: (r) => (r.completeness?.total ? `${r.completeness.done} من ${r.completeness.total}` : '') },
    { key: 'seen', label: c.seen, width: 16, get: (r) => date(r.last_active_at) },
    { key: 'email', label: c.email, width: 30, sensitive: true, contact: true, get: (r) => r.email },
    { key: 'phone', label: c.phone, width: 16, sensitive: true, contact: true, get: (r) => r.phone },
  ];
}
/** أعمدة الشاشة: أعمدة التنزيل نفسها بلا التواصل ولا السبب (خلية الجاهزية تفتح الفحوص، والسبب يبقى في التنزيل كما هو) */
export const screenCols = (fmt) => progressCols(fmt).filter((c) => !c.contact && c.key !== 'reason');

// ── شكل الصفحة (اعتمده المالك 2026-12-26): أعمدة ستة تجمع حقول الصف، والتنزيل يبقى بحقوله كاملة ──
// parts: مفاتيح screenCols نفسها، فمن أخفى حقلًا من «الأعمدة» يغيب من خليته، والعمود يغيب حين تغيب حقوله كلها
export const LAYOUT = Object.freeze([
  { key: 'name', label: 'المشارك', parts: ['name', 'org', 'track'] },
  { key: 'journey', label: 'التقدم في الرحلة', parts: ['progress', 'state', 'late', 'days'] },
  { key: 'card', label: 'البطاقة', parts: ['card'] },
  { key: 'doc', label: 'الوثيقة', parts: ['doc', 'completeness'] },
  { key: 'ready', label: T.cols.ready, parts: ['ready'] },
  { key: 'seen', label: T.cols.seen, parts: ['seen'] },
]);
/** @param {string[]} hidden مفاتيح الحقول المخفية */
export const layoutOf = (hidden = []) => LAYOUT.map((c) => ({ ...c, parts: c.parts.filter((k) => !hidden.includes(k)) })).filter((c) => c.parts.length);

// لون كلمة الحالة: عرض وحده، والقيم وأسماؤها من مصادرها كما هي
const TONE = Object.freeze({
  card: { approved: 'ok', waiting: 'wait', returned: 'bad', draft: '' },
  doc: { approved: 'ok', rated: 'wait', submitted: 'wait', returned: 'bad', resubmitting: 'wait', draft: '' },
});
/** 'ok' أو 'wait' أو 'bad' أو '' للمسودة أو 'none' لمن لم يبدأ @param {'card'|'doc'} col */
export function toneOf(col, r) {
  const v = col === 'card' ? r.card_state : r.doc_state;
  return v ? TONE[col][v] || '' : 'none';
}
/** نسبة شريط الرحلة، أو null حين لا رقم */
export const pctOf = (r) => (r.progress == null ? null : Math.max(0, Math.min(100, Number(r.progress))));
/** «8 من 18 فصلًا»: وحدة الاكتمال الفصول، المطلوبة ومعها الختاميان متى فُتحا (docCompleteness في doc-summary.js) */
export const chaptersAr = (c) => (c?.total ? `${c.done} من ${countAr(c.total, 'فصل واحد', 'فصلين', 'فصول', 'فصلًا')}` : '');
/** سطر ما تحت شريط الرحلة. «على الموعد» يُسمع ولا يُكتب: غياب «متأخر» يقوله */
export function stayAr(r, parts) {
  const on = (k) => parts.includes(k);
  const late = (on('late') && !!r.late) || (on('state') && r.state === 'late');
  const state = on('state') && r.state !== 'late' ? STATE_AR[r.state] || '' : '';
  const days = !on('days') || r.days == null ? '' : r.days === 0 ? 'أول يوم في المرحلة' : `${daysAr(r.days)} في المرحلة`;
  return { late, state, quiet: r.state === 'ontime', days };
}

// ── المشهد ──
/** جملة الدفعة من عدد «متأخر» عند الخادم وعدد أعضائها. العدد غائب: لا حكم */
export function headAr(members, late) {
  if (!members) return T.empty;
  if (late == null) return `${countAr(members, 'عضو واحد', 'عضوان', 'أعضاء', 'عضوًا')} في الدفعة`;
  if (!late) return 'لا أحد متأخر عن موعده';
  if (late === members) return members === 1 ? 'عضوها الوحيد متأخر عن موعده' : members === 2 ? 'العضوان متأخران عن موعدهما' : 'كل أعضائها متأخرون عن موعدهم';
  return late === 1 ? `عضو واحد من ${members} متأخر عن موعده` : late === 2 ? `عضوان من ${members} متأخران عن موعدهما` : `${late} من ${members} متأخرون عن موعدهم`;
}
/**
 * الأعضاء بما اعتُمد لهم، كل عضو في مجموعة واحدة: وثيقة معتمدة، وبطاقة معتمدة دون الوثيقة، ومن بقي. العددان الأولان من الخادم
 * كما هما، والباقي منهما. orphan: وثيقة معتمدة بلا بطاقة معتمدة، فلا يصح أن يُقال عن الباقي «لم تُعتمد بطاقتهم» وحده (label).
 * الأعداد الغائبة أو التي لا يجمعها عدد الأعضاء: null، فلا يُرسم شيء
 */
export function approvedSplit(counts, members) {
  const n = [members, counts?.card_ok, counts?.doc_ok, counts?.card_ok_doc_not];
  if (!n.every((x) => Number.isInteger(x) && x >= 0) || !members) return null;
  const [all, cardOk, doc, card] = n;
  const none = all - card - doc;
  const orphan = all - cardOk - none;
  if (none < 0 || orphan < 0) return null;
  return [
    { key: 'none', n: none, label: orphan ? 'لم يُعتمد لهم شيء بعد' : 'لم تُعتمد بطاقتهم' },
    { key: 'card', n: card, label: 'اعتُمدت بطاقتهم وحدها' },
    { key: 'doc', n: doc, label: 'اعتُمدت وثيقتهم' },
  ];
}
const UNITS = [1, 5, 10, 20, 25, 50, 100];
/** كم عضوًا في كل عمود حتى تتسع الأعمدة: عمود لكل عضو في الدفعة المعتادة، ولعدة أعضاء في الكبيرة @param {{ n: number }[]} groups */
export const tickUnit = (groups, max = 30) => UNITS.find((u) => groups.reduce((s, g) => s + Math.ceil(g.n / u), 0) <= max) || Math.ceil(groups.reduce((s, g) => s + g.n, 0) / max);
/** أعمدة المجموعة: 1 للكامل، وكسر للأخير بقدر من فيه @returns {number[]} */
export const ticksOf = (n, unit) => Array.from({ length: Math.ceil(n / unit) }, (_, i) => Math.min(1, (n - i * unit) / unit));
export const unitAr = (unit) => (unit > 1 ? `كل عمود حتى ${countAr(unit, 'عضو', 'عضوين', 'أعضاء', 'عضوًا')}` : '');

/** الأعمدة التي تُخفى: كل أعمدة الشاشة إلا الاسم */
export const hideableCols = (fmt) => screenCols(fmt).filter((c) => c.key !== 'name');

// تفضيل العرض لكل مدير على هذا الجهاز: الأعمدة المخفية والكثافة. التخزين قد يكون محجوبًا فيعود الافتراضي
export const PREFS_KEY = 'mi_admin_progress_prefs';
const DEFAULT_PREFS = Object.freeze({ hidden: [], density: 'compact' });
export function readPrefs(store = globalThis.localStorage) {
  try {
    const v = JSON.parse(store?.getItem(PREFS_KEY) || 'null');
    if (!v || typeof v !== 'object') return { ...DEFAULT_PREFS };
    return { hidden: Array.isArray(v.hidden) ? v.hidden.filter((k) => typeof k === 'string' && k !== 'name') : [], density: v.density === 'comfy' ? 'comfy' : 'compact' };
  } catch { return { ...DEFAULT_PREFS }; }
}
export function writePrefs(v, store = globalThis.localStorage) {
  try { store?.setItem(PREFS_KEY, JSON.stringify({ hidden: v.hidden || [], density: v.density === 'comfy' ? 'comfy' : 'compact' })); } catch { /* محجوب: للجلسة وحدها */ }
}
// أسماء العروض في صف التبويبات، وما لم يُذكر باسمه في PROGRESS_TABLE_AR.summary. والاسم الكامل في title
const TAB_AR = { card_ok_doc_not: 'البطاقة دون الوثيقة', ready_unsent: 'جاهز ولم يُرسل', complete_waiting: 'وثيقة تنتظر الاعتماد' };
const TAB_ORDER = ['late', 'card_ok', 'card_ok_doc_not', 'doc_ok', 'ready_unsent', 'complete_waiting', 'idle'];
/** عروض الخادم الجاهزة نفسها بأعدادها (res.counts)، والنقر يطبق العرض. count غائب: لم يُحسب بعد */
export const summaryOf = (counts = {}) => [...PROGRESS_PRESETS].sort((a, b) => TAB_ORDER.indexOf(a.key) - TAB_ORDER.indexOf(b.key))
  .map((p) => ({ key: p.key, label: TAB_AR[p.key] || T.summary[p.key] || T.presets[p.key], title: T.presets[p.key], count: counts?.[p.key] ?? null }));

/** جهة الأعضاء الواحدة تُكتب مرة في المشهد لا في كل سطر. '' حين تتعدد أو حين لم يصل الأعضاء كلهم فلا يُعرف */
export function soleOrg(rows, members) {
  if (!rows.length || rows.length < members) return '';
  const org = rows[0].organization || '';
  return rows.every((r) => (r.organization || '') === org) ? org : '';
}

/** خيارات التصفية الحرة: ما لا يتغير من المصادر، والجهات وحالات الوثيقة من الصفوف، ومعها المختار (state) ولو غاب أصحابه */
export function filterFields(rows = [], state = {}) {
  const orgs = [...new Set([...rows.map((r) => r.organization), state.org].filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ar'));
  const docs = new Map(rows.filter((r) => r.doc_state).map((r) => [r.doc_state, r.doc_label]));
  const want = state.doc === 'rated' ? 'accepted' : state.doc;
  if (state.doc && !docs.has(state.doc) && DOC_STATE_AR[want]) docs.set(state.doc, DOC_STATE_AR[want]);
  const yn = [['1', T.yes], ['0', T.no]];
  const c = T.cols;
  return [
    { key: 'state', label: c.state, options: Object.entries(STATE_AR) },
    { key: 'late', label: c.late, options: yn },
    { key: 'card', label: c.card, options: [...Object.entries(CARD_STATE_AR), ['none', T.none]] },
    { key: 'doc', label: c.doc, options: [...docs, ['none', T.none]] },
    { key: 'ready', label: c.ready, options: [['1', T.ready.yes], ['0', T.ready.no]] },
    { key: 'complete', label: c.completeness, options: yn },
    { key: 'org', label: c.org, options: orgs.map((o) => [o, o]) },
  ];
}

/** حالة الرابط ← جسم الطلب: الدفعة والتصفية والترتيب وحدها @param {Record<string, string>} state */
export const requestOf = (state) => Object.fromEntries(Object.entries(state).filter(([k, v]) => v && (k === 'cohort' || PROGRESS_KEYS.includes(k))).map(([k, v]) => [k === 'cohort' ? 'cohort_id' : k, v]));
export const URL_KEYS = ['cohort', ...PROGRESS_KEYS];
