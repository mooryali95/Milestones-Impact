// ════════════════════════════════════════════════════════════════
// لوحة الفجوات (تصور لوحة الفجوات م4-م6): ما تقرؤه من الوثيقة ومن الدور، لواجهة الخبير والإدارة والتقرير الإداري
// ════════════════════════════════════════════════════════════════
// الحالة نفسها من criterionStatus (capstone.js) وحدها، فلا قاعدة ثانية هنا: تجميع المدخلات وتقسيم الناتج بالإطار.
import { criterionStatus, criterionTally, GENERAL_DIM } from '../../supabase/functions/leaders-api/capstone.js';

/** معايير كل إطار مسطّحة بإطارها: من review_levels.frameworks @param {any[]} frameworks */
export const gapCriteria = (frameworks) => (Array.isArray(frameworks) ? frameworks : [])
  .flatMap((f) => (Array.isArray(f?.criteria) ? f.criteria : []).map((c) => ({ ...c, dimension: c.dimension || f.dimension || null })));

/** الرأي الآلي بصيغة الحالة: { scores } من لوحته الجاهزة (aiPanelView) أو من scores مباشرة @param {any} ai */
export function aiSignal(ai) {
  if (ai?.scores) return ai;
  if (ai?.status !== 'ready' || !ai.criteria) return null;
  const scores = Object.fromEntries(Object.entries(ai.criteria).map(([k, v]) => [k, Number(v?.level)]).filter(([, n]) => n >= 1));
  return Object.keys(scores).length ? { scores } : null;
}

/** إشارات الوثيقة للحالة @param {any} doc @param {{ scores?: any, own?: any, ai?: any, checks?: any[] }} [x] */
export const gapSignals = (doc, x = {}) => ({
  scores: x.scores || null, own: x.own || null, ai: aiSignal(x.ai),
  checks: Array.isArray(x.checks) ? x.checks : Array.isArray(doc?.checks) ? doc.checks : [],
  sections: Array.isArray(doc?.sections) ? doc.sections : [],
  status: doc?.meta?.status || x.status || null,
});

/** دور الخبير في الحالة من سياق المراجعة: المستقل (أعمى، رأي ثانٍ، لجنة، لا يقرّر) يرى البنية ودرجته وحدها @param {any} team @param {boolean} [blind] */
export function expertRole(team, blind = false) {
  if (blind) return 'blind';
  if (team?.my_role === 'second' || team?.my_role === 'panel') return team.my_role;
  if (team && team.can_decide === false) return 'blind';
  return 'decider';
}

/** الحالة لكل معيار مجمّعة بإطارها، وخلاصتها @param {any[]} frameworks @param {any} signals @param {string} role */
export function gapView(frameworks, signals, role) {
  // كل إطار وحده: المعيار نفسه قد يتكرر في إطارين، وحالته في كل منهما من فصول ذلك الإطار
  const groups = (Array.isArray(frameworks) ? frameworks : []).map((f) => ({
    dimension: f?.dimension || GENERAL_DIM, criteria: f?.criteria || [],
    rows: criterionStatus(gapCriteria([f]), signals, /** @type {any} */ (role)),
  }));
  const rows = groups.flatMap((g) => g.rows);
  return { rows, tally: criterionTally(rows), groups };
}

/** عنوان كل فصل بمفتاحه، لروابط الأدلة @param {any} doc */
export const sectionTitles = (doc) => Object.fromEntries((doc?.sections || []).map((s) => [s.key, s.title || s.key]));
