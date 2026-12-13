// ════════════════════════════════════════════════════════════════
// جدول التقدم الموحد (تصور جدول التقدم، المرحلة 1): أعمدة الشاشة والتنزيل وحالة الرابط، بلا واجهة ليُختبر وحده
// ════════════════════════════════════════════════════════════════
// الصفوف من admin.progress-table محسوبة على الخادم من مصادرها (قائمة الدفعة وقائمة المبادرات). هنا تعريف واحد للأعمدة
// (key وlabel وwidth وget بنمط rosterExportCols) يُرسم منه الجدول ويُبنى منه ملف التنزيل، فلا يختلفان. أسماء الحالات من
// مصادرها: STATE_AR من cohort-roster.js، وCARD_STATE_AR من labels.js، وحالة الوثيقة بوسمها من initiativeTracks على الخادم.
import { STATE_AR } from './cohort-roster.js';
import { CARD_STATE_AR, PROGRESS_TABLE_AR as T } from '../../supabase/functions/leaders-api/labels.js';
import { daysAr } from '../../supabase/functions/leaders-api/journey.js';
import { PROGRESS_KEYS, PROGRESS_PRESETS } from '../../supabase/functions/leaders-api/progress-table.js';

export { PROGRESS_KEYS, STATE_AR };
export const PRESETS = PROGRESS_PRESETS.map((p) => ({ key: p.key, label: T.presets[p.key] }));

/** الجاهزية كما تُعرض: جاهزة أو غير جاهزة قبل الإرسال، ورقمها المحفوظ بعده */
export function readyAr(r) {
  if (!r?.derived || r.readiness == null) return '';
  if (r.ready === true) return `${T.ready.yes} ${r.readiness}%`;
  if (r.ready === false) return `${T.ready.no} ${r.readiness}%`;
  return r.readiness_shown ? `${r.readiness}% ${T.ready.after}` : '';
}
export const stayAr = (r) => (r.days == null ? '' : r.days === 0 ? 'اليوم' : daysAr(r.days));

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
/** أعمدة الشاشة: أعمدة التنزيل نفسها بلا التواصل */
export const screenCols = (fmt) => progressCols(fmt).filter((c) => !c.contact);

/** خيارات التصفية الحرة: ما لا يتغير من المصادر، والجهات وحالات الوثيقة من الصفوف الظاهرة */
export function filterFields(rows = []) {
  const orgs = [...new Set(rows.map((r) => r.organization).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ar'));
  const docs = new Map(rows.filter((r) => r.doc_state).map((r) => [r.doc_state, r.doc_label]));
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
