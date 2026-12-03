// ════════════════════════════════════════════════════════════════
// ملخص وثيقة المبادرة (توحيد التقدم، المرحلة 4): دوال صرفة يقرؤها الخادم (سطر الوثيقة في الرحلة) وصفحة المبادرة
// ════════════════════════════════════════════════════════════════
// لا حساب جديد: عدّ الفصول بقاعدة رأس الصفحة (chapterState)، والجاهزية والفحوص كما يبنيها الخادم، والدرجة والعتبة من الوثيقة.
// الجاهزية ثانوية دائمًا: لا تقيس جودة المحتوى، والدرجة بعد التقييم وحدها حكم الجودة.
import { chapterState } from './chapter-state.js';
import { STAGE_STEPS } from './capstone-stage.js';
import { countAr } from './labels.js';

/** الفصول المطلوبة (لا اختياري ولا مؤجل) والمنتهي منها @param {any[]} sections فصول sectionView */
export function chapterTally(sections) {
  const req = (sections || []).filter((s) => !s.optional && !s.later && !s.deferred);
  return { done: req.filter((s) => chapterState(s) === 'done').length, total: req.length };
}

/** «قبل الإرسال»: جاهزة، أو ما بقي بأسمائه (فصول ناقصة الحقول ثم فحوص الاتساق غير المستوفاة)
 * @param {{ sections?: any[], checks?: any[], readiness?: number, ready_min?: number }} [o] */
export function beforeSubmit({ sections = [], checks = [], readiness = 0, ready_min = 0 } = {}) {
  const req = (sections || []).filter((s) => !s.optional && !s.later && !s.deferred);
  const left = [...req.filter((s) => !s.complete).map((s) => s.title), ...(checks || []).filter((x) => !x.ok).map((x) => x.title)].filter(Boolean);
  return { ready: !left.length && Number(readiness) >= Number(ready_min), left };
}

const chaptersAr = (n) => countAr(n, 'فصل واحد', 'فصلين', 'فصول', 'فصلًا');

/** سطر الوثيقة في رأس الرحلة: «وثيقة مبادرتك: ٤ من ٧ فصول · بناء الفصول»، وبعد التقييم «درجتها ٧٢ من ١٠٠»
 * @param {{ chapters?: { done: number, total: number }|null, step?: number, score?: number|null }} [o] */
export function docLineAr({ chapters = null, step = 0, score = null } = {}) {
  const st = STAGE_STEPS[Math.max(0, Math.min(STAGE_STEPS.length - 1, Number(step) || 0))][1];
  const ch = chapters?.total ? `${chapters.done} من ${chaptersAr(chapters.total)} · ` : '';
  return { line: `وثيقة مبادرتك: ${ch}${st}`, score: score != null ? `درجتها ${Math.round(Number(score))} من 100` : null };
}

/** صندوق الدرجة: «درجة وثيقتك ٧٢ من ١٠٠ · تجاوزت الحد (٦٠)» */
export function docScoreAr(score, threshold) {
  if (score == null) return null;
  const s = Math.round(Number(score));
  if (threshold == null) return `درجة وثيقتك ${s} من 100`;
  return `درجة وثيقتك ${s} من 100 · ${s >= Number(threshold) ? 'تجاوزت الحد' : 'دون الحد'} (${threshold})`;
}

/** موقع الوثيقة من الشهادة: شرط في الصيغة 2، ووزن من نتيجتك في الصيغة 1 */
export function docRoleAr(formula, weight) {
  if (formula === 2) return 'وثيقتك شرط من شروط شهادتك';
  return weight != null ? `${weight}٪ من نتيجتك الختامية` : null;
}

export const DOC_READY_AR = 'جاهزة للإرسال ✓';
export const READINESS_NOT_QUALITY_AR = 'لا تقيس جودة المحتوى';
