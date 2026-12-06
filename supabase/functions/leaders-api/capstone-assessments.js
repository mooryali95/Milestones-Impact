// ════════════════════════════════════════════════════════════════
// سجل تقييمات الوثيقة (الوثيقة الحية، المرحلة صفر، قرار المالك 2026-12-03): منطق خالص بلا قاعدة
// ════════════════════════════════════════════════════════════════
// كل مراجعة أو قرار على الوثيقة يُضاف صفًا في leaders.capstone_assessments (الترحيل 20261204100000) ولا يُستبدل منه شيء:
// درجات كل بُعد وملاحظاته وخلاصة المراجع والدرجة الكلية، مربوطة بالنسخة التي قُيّمت وببصمة المعيار المطبَّق.
// capstones.scores وnotes وscore تبقى «الحكم الحالي» كما هي، والسجل هو التاريخ الذي يُقاس منه النمو لاحقًا.
// لا يراه المشارك، ولا اسم فيه ولا جهة: صاحب الفعل بريده كما في capstone_versions.created_by.
import { fingerprint } from './doc-quality.js';

// expert: المراجع الأول (المستشار أو المشرف أو الإدارة من لوحة القرار)، ai: الرأي الآلي (المرحلة الثالثة)،
// second: الرأي الثاني (المرحلة الرابعة)، appeal: قرار التظلم. الرأي الآلي قراره suggest وحده ولا درجة كلية له (قيد الترحيل 20261204120000)
// panel: نتيجة لجنة التحكيم (panel_close) أو تجاوز الإدارة لها (override)، الترحيل 20261206100000
export const ASSESSMENT_KINDS = Object.freeze(['expert', 'ai', 'second', 'appeal', 'panel']);
// accept وreturn: قرار المراجعة. rescore وuphold: قرار التظلم. update_accept وupdate_keep: قرار طلب تحديث الجوهر بعد الاعتماد.
// baseline: تقييم خط الأساس بالمعيار نفسه (المرحلة الأولى، الترحيل 20261204100100)، ومنه يُقاس النمو.
// request: طلب تعديل بنطاق وموعد (المرحلة الثانية، الترحيل 20261204100200). suggest: الرأي الآلي المقترح (المرحلة الثالثة، الترحيل 20261204120000).
// opinion: الرأي الثاني لخبير آخر، وfinal_keep وfinal_adjust: قرار الإدارة النهائي بعده (المرحلة الرابعة، الترحيل 20261204120100)
export const ASSESSMENT_DECISIONS = Object.freeze(['accept', 'return', 'rescore', 'uphold', 'update_accept', 'update_keep', 'baseline', 'request', 'suggest', 'opinion', 'final_keep', 'final_adjust', 'panel_close', 'override', 'panel_summary']);

/** المعيار المطبَّق كما يُحفظ: لكل بُعد مفتاحه وعنوانه وإطاره ومراسيه (بمستوى المشارك) ووزنه يوم القرار.
 * @param {any[]} rubric من rubricFor @param {string|null} weighted إطار الأولوية (rubricPriority)، وزنه 2 */
export function appliedRubric(rubric, weighted = null) {
  return (Array.isArray(rubric) ? rubric : []).map((r) => ({
    key: r.key, title: r.title || null, dimension: r.dimension || null,
    anchors: Array.isArray(r.anchors) ? r.anchors.map((a) => String(a ?? '')) : [],
    weight: weighted && r.dimension === weighted ? 2 : 1,
  }));
}

/** بصمة المعيار: تتغير بتغير أي عنوان أو مرساة أو وزن أو سلّم، فلا تُقارن درجتان بمعيارين مختلفين دون علامة.
 * بالصيغة نفسها لبصمة الوثيقة (doc-quality.js fingerprint) @param {any[]} applied من appliedRubric @param {string} scale */
export const rubricFingerprint = (applied, scale) => fingerprint({
  meta: { initiative: 'rubric', version: scale },
  sections: (applied || []).map((r) => ({ key: r.key, fields: [{ key: 'title', value: r.title }, { key: 'dimension', value: r.dimension }, { key: 'anchors', value: r.anchors }, { key: 'weight', value: r.weight }] })),
});

const scoresOf = (/** @type {any} */ s) => {
  if (!s || typeof s !== 'object') return null;
  const out = Object.fromEntries(Object.entries(s).map(([k, v]) => [k, Math.round(Number(v))]).filter(([, v]) => Number(v) >= 1 && Number(v) <= 4));
  return Object.keys(out).length ? out : null;
};
const notesOf = (/** @type {any} */ n) => {
  if (!n || typeof n !== 'object') return null;
  const out = Object.fromEntries(Object.entries(n).map(([k, v]) => [k, String(v ?? '').trim().slice(0, 1500)]).filter(([, v]) => v));
  return Object.keys(out).length ? out : null;
};

/**
 * صف التقييم كما يُكتب. يرمي إن كان النوع أو القرار خارج القائمتين (خطأ برمجي لا خطأ مستخدم).
 * @param {{ participantId: string, versionId?: string|null, kind: string, decision: string, scores?: any, notes?: any, note?: string|null,
 *   score?: number|null, rubric: any[], weighted?: string|null, scale: string, by?: string|null, as?: string|null,
 *   detail?: any, model?: string|null, aiReview?: any, meta?: any }} a
 * detail وmodel للرأي الآلي (شواهد كل بعد وفجواته وثقته، والنموذج)، وaiReview لقرار الخبير الذي قُورن برأي آلي. تُضاف حين تُعطى وحدها
 */
export function assessmentRow(a) {
  if (!ASSESSMENT_KINDS.includes(a.kind)) throw new Error(`نوع تقييم غير معروف: ${a.kind}`);
  if (!ASSESSMENT_DECISIONS.includes(a.decision)) throw new Error(`قرار غير معروف: ${a.decision}`);
  if ((a.kind === 'ai') !== (a.decision === 'suggest')) throw new Error('الرأي الآلي قراره suggest وحده');
  if ((a.kind === 'second') !== (a.decision === 'opinion')) throw new Error('الرأي الثاني قراره opinion وحده');
  if ((a.kind === 'panel') !== (a.decision === 'panel_close' || a.decision === 'override' || a.decision === 'panel_summary')) throw new Error('نتيجة اللجنة قرارها panel_close أو override أو panel_summary وحدها');
  const applied = appliedRubric(a.rubric, a.weighted || null);
  // الرأي الآلي بلا درجة كلية أبدًا، ولو أُعطيت
  const score = a.kind === 'ai' || a.score == null || !Number.isFinite(Number(a.score)) ? null : Math.round(Number(a.score) * 10) / 10;
  return {
    participant_id: a.participantId,
    version_id: a.versionId || null,
    kind: a.kind,
    decision: a.decision,
    scores: scoresOf(a.scores),
    notes: notesOf(a.notes),
    note: a.note ? String(a.note).trim().slice(0, 3000) || null : null,
    score,
    rubric: applied,
    rubric_fingerprint: rubricFingerprint(applied, a.scale),
    scale: a.scale,
    author: a.by || null,
    author_role: a.as || null,
    ...(a.detail && typeof a.detail === 'object' ? { detail: a.detail } : {}),
    ...(a.model ? { model: String(a.model).slice(0, 80) } : {}),
    ...(a.aiReview && typeof a.aiReview === 'object' ? { ai_review: a.aiReview } : {}),
    ...(a.meta && typeof a.meta === 'object' ? { meta: a.meta } : {}),
  };
}
