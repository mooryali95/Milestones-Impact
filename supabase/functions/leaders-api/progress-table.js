// ════════════════════════════════════════════════════════════════
// جدول التقدم الموحد (تصور جدول التقدم، المرحلة 1، اعتمده المالك 2026-12-13): نموذج الصف والتصفيات والترتيب والصفحات، صرف
// ════════════════════════════════════════════════════════════════
// لا تعريف ثانٍ لأي قيمة: الرحلة (الحالة والتقدم والتأخر والأيام وآخر نشاط) من صف «المتابعة» في ملف الدفعة (cohortRoster)،
// والبطاقة والوثيقة من صف قائمة المبادرات المحسوب (initiativeRowsFor) ومسار الوثيقة من initiativeTracks، والجاهزية والاكتمال
// من إثراء القائمة نفسه (enrichPage: capstoneState وdocCompleteness)، وظهور الجاهزية من readinessShown، وسببها من رأس رسالة
// المنع نفسها (readinessHeadAr). هذا الملف يجمعها في صف ويصفّي ويرتب فوقها، ويقرؤه الخادم والشاشة معًا.
import { initiativeTracks } from './capstone-stage.js';
import { readinessShown } from './doc-summary.js';
import { readinessHeadAr } from './capstone.js';
import { IDLE_WARN_DAYS } from './now.js';

export const PROGRESS_PER = 50;
export const PROGRESS_IDLE_DAYS = IDLE_WARN_DAYS;
const DAY = 864e5;
/** آخر نشاط كما يعرضه صف «المتابعة»: آخر استعمال للجلسة، وإلا آخر دخول */
export const seenOf = (m) => m?.last_active_at || m?.last_login_at || null;

/**
 * الصف بلا الحقول المشتقة المكلفة (الجاهزية والاكتمال)
 * @param {{ member: any, init?: any, trackTitle?: string | null }} o member: صف cohortRoster، init: صف initiativeRowsFor
 */
export function progressRow({ member, init = null, trackTitle = null }) {
  const cap = init?.cap || null;
  const doc = cap ? initiativeTracks({ doc: cap }).find((t) => t.key === 'doc') || null : null;
  return {
    participant_id: member.id, name: member.name || null, organization: member.organization_name || null, track: trackTitle,
    state: member.state || null, progress: member.progress ?? null, late: !!member.late, days: member.days ?? null, last_active_at: seenOf(member),
    card_state: init?.card_state ?? null, doc_status: init?.status ?? null, doc_state: doc?.state ?? null, doc_label: doc?.label ?? null,
    derived: false,
  };
}

/**
 * الحقول المشتقة من إثراء قائمة المبادرات (enrichPage) لصف واحد
 * @param {any} row من progressRow @param {any} enriched صف enrichPage أو null @param {number} readyMin حد الجاهزية لبرنامجه
 */
export function withDerived(row, enriched, readyMin) {
  const status = enriched?.status ?? row.doc_status;
  const readiness = enriched?.readiness == null ? null : Math.round(Number(enriched.readiness));
  const shown = status != null && readinessShown(status);
  // «جاهزة» سؤال ما قبل الإرسال وحده (مسودة أو معادة)، وبعده تبقى الجاهزية رقمًا محفوظًا يوم التقديم بلا حكم
  const unsent = ['draft', 'returned'].includes(String(status));
  const ready = unsent && readiness != null ? readiness >= readyMin : null;
  return {
    ...row, derived: true, readiness, readiness_shown: shown, ready, ready_min: readyMin,
    readiness_reason: ready === false ? readinessHeadAr(readiness, readyMin) : null,
    completeness: enriched?.completeness ?? null, fully_complete: !!enriched?.fully_complete,
  };
}

const complete = (r) => !!r.completeness && r.completeness.total > 0 && r.completeness.done === r.completeness.total;
const inside = (r) => r.state !== 'out' && r.state !== 'finished';
const idle = (r, now) => inside(r) && (!r.last_active_at || now - Date.parse(r.last_active_at) > PROGRESS_IDLE_DAYS * DAY);

// العروض الجاهزة. derived: تحتاج الجاهزية أو الاكتمال، فتُحسب للدفعة كلها على الخادم قبل الصفحات (الخيار أ في التصور)
export const PROGRESS_PRESETS = Object.freeze([
  // بطاقة معتمدة ووثيقة معتمدة: شرطا تصفية عمودي البطاقة والوثيقة نفساهما (PROGRESS_FILTERS)، فلا يختلف العدد عن التصفية
  { key: 'card_ok', derived: false, test: (r) => PROGRESS_FILTERS.card.test('approved', r) },
  { key: 'doc_ok', derived: false, test: (r) => PROGRESS_FILTERS.doc.test('approved', r) },
  { key: 'card_ok_doc_not', derived: false, test: (r) => r.card_state === 'approved' && r.doc_status !== 'approved' },
  { key: 'late', derived: false, test: (r) => r.state === 'late' },
  { key: 'ready_unsent', derived: true, test: (r) => r.ready === true },
  { key: 'complete_waiting', derived: true, test: (r) => complete(r) && ['submitted', 'accepted'].includes(String(r.doc_status)) },
  { key: 'idle', derived: false, test: (r, now) => idle(r, now) },
]);

// التصفيات الحرة على الأعمدة، يجمعها «و». القيمة 'none' لمن لا قيمة له في العمود
const yesNo = (v, x) => (v === '1' ? x === true : v === '0' ? x !== true : true);
export const PROGRESS_FILTERS = Object.freeze({
  state: { derived: false, test: (v, r) => r.state === v },
  late: { derived: false, test: (v, r) => yesNo(v, r.late) },
  card: { derived: false, test: (v, r) => (v === 'none' ? r.card_state == null : r.card_state === v) },
  doc: { derived: false, test: (v, r) => (v === 'none' ? r.doc_state == null : r.doc_state === v) },
  org: { derived: false, test: (v, r) => (r.organization || '') === v },
  ready: { derived: true, test: (v, r) => yesNo(v, r.ready) },
  complete: { derived: true, test: (v, r) => yesNo(v, complete(r)) },
});
export const PROGRESS_KEYS = Object.freeze(['preset', ...Object.keys(PROGRESS_FILTERS), 'sort']);

/** الجسم أو الرابط ← استعلام نظيف بالمفاتيح المعروفة وحدها @param {Record<string, any>} b */
export function cleanQuery(b = {}) {
  /** @type {Record<string, string>} */
  const q = {};
  for (const k of PROGRESS_KEYS) if (b?.[k] != null && String(b[k]).trim()) q[k] = String(b[k]).trim().slice(0, 120);
  if (q.preset && !PROGRESS_PRESETS.some((p) => p.key === q.preset)) delete q.preset;
  if (q.sort && !(q.sort.replace(/^-/, '') in SORT_GET)) delete q.sort;
  return q;
}
/** هل تحتاج التصفية الحقول المشتقة؟ @param {Record<string, string>} q */
export const needsDerived = (q) => !!PROGRESS_PRESETS.find((p) => p.key === q.preset)?.derived || Object.keys(PROGRESS_FILTERS).some((k) => q[k] && PROGRESS_FILTERS[k].derived);

/** شرط الاستعلام كله على صف @param {Record<string, string>} q */
export function matcher(q, now = Date.now()) {
  const preset = PROGRESS_PRESETS.find((p) => p.key === q.preset);
  const fs = Object.keys(PROGRESS_FILTERS).filter((k) => q[k]);
  return (r) => (!preset || preset.test(r, now)) && fs.every((k) => PROGRESS_FILTERS[k].test(q[k], r));
}

/** أعداد العروض الجاهزة: ما لا يحتاج المشتق دائمًا، والمشتق متى حُسب. null: لم يُحسب @param {any[]} rows */
export function presetCounts(rows, derived, now = Date.now()) {
  return Object.fromEntries(PROGRESS_PRESETS.map((p) => [p.key, p.derived && !derived ? null : rows.filter((r) => p.test(r, now)).length]));
}

const SORT_GET = {
  name: (r) => r.name || null, progress: (r) => r.progress ?? null, days: (r) => r.days ?? null,
  seen: (r) => (r.last_active_at ? Date.parse(r.last_active_at) : null),
};
/** ترتيب مستقر، والفارغ آخرًا في الاتجاهين. الافتراضي بالاسم @param {any[]} rows @param {string} [sort] */
export function sortProgress(rows, sort = 'name') {
  const desc = String(sort || '').startsWith('-');
  const get = SORT_GET[String(sort || 'name').replace(/^-/, '')] || SORT_GET.name;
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

// المؤشر: موضع الصف التالي في الترتيب نفسه، نصًا معتمًا للشاشة
export const cursorOf = (n) => (n > 0 ? n.toString(36) : null);
export const offsetOf = (c) => { const n = /^[0-9a-z]{1,8}$/.test(String(c || '')) ? parseInt(String(c), 36) : 0; return Number.isFinite(n) && n > 0 ? n : 0; };
