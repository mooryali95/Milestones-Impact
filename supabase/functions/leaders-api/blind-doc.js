// ════════════════════════════════════════════════════════════════
// الوثيقة كما يقرؤها المراجع المستقل (محكّم اللجنة، والرأي الثاني): منطق خالص بلا قاعدة
// ════════════════════════════════════════════════════════════════
// المصدر الواحد للخادم (panel-judge.ts، capstone-second.ts، file.ts) وللواجهة (blindDoc في CapstoneReview.jsx). الخادم هو المرجع:
// ما يخص تقييم غيره لا يصل المستقل في وثيقة ولا في ملفها، والواجهة تعيد التطبيق نفسه قبل الرسم.
import { STATUS_TITLES } from './capstone.js';

// أجزاء الوثيقة التي تحمل تقييم غيره أو قراره. الجديد منها يُضاف هنا وحده
export const REVIEW_PARTS = Object.freeze(['review', 'ai', 'ai_review', 'sponsor', 'second', 'panel', 'self', 'self_scores', 'compare', 'assessments']);
// حالتان تقولان قرار المراجع: تُقرآن «قُدّمت» عند المستقل. المعتمدة من لقطتها المنشورة فتبقى حالتها
const DECIDED = Object.freeze(['accepted', 'returned', 'resubmitting']);
/** حالة الوثيقة عند المستقل، لصف القائمة كما للوثيقة @param {any} status */
export const blindStatus = (status) => (DECIDED.includes(status) ? 'submitted' : status);

/** تسليم نموذج أو بطاقة عند المستقل: المحتوى ووقت التسليم، بلا نتيجة المراجعة ولا نصها
 * @template {Record<string, any>} T @param {T} s @returns {T} */
export const blindSubmission = (s) => ({ ...s, status: ['reviewed', 'returned'].includes(s.status) ? 'submitted' : s.status, rating: null, feedback_ar: null, reviewed_at: null, reviewed_by: null });

/** محتوى تسليم عند المستقل (submissionForScope): الإجابات بأسئلتها، بلا ملاحظة الإعادة السابقة ولا سلسلة الملاحظات
 * @param {any} s @returns {any} */
export const blindContent = (s) => { if (!s) return s; const out = { ...s }; for (const k of ['prev', 'thread', 'threads_ready']) delete out[k]; return out; };

/** @param {any} doc @returns {any} */
export function blindReviewDoc(doc) {
  if (!doc) return doc;
  const out = { ...doc, decisions: [] };
  // review وai وai_review تبقى null صريحة (العارض يقرؤها)، وما سواها يُسقط إن وُجد
  for (const k of REVIEW_PARTS) if (k in out) out[k] = null;
  out.review = null; out.ai = null; out.ai_review = null;
  if (out.meta && DECIDED.includes(out.meta.status)) out.meta = { ...out.meta, status: blindStatus(out.meta.status), status_title: /** @type {Record<string, string>} */ (STATUS_TITLES).submitted };
  return out;
}
