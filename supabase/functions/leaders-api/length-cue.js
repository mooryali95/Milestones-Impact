// قرينة الطول (تقييم سفراء R1 وT8): الخيار الصحيح أطول من أطول الخطأ بأكثر من الثلث، فيُعرف بطوله لا بفهمه.
// قاعدة واحدة لاختبارات الكتاب (lintQuiz) وأسئلة القياس (itemAnalysis) وخطوات الاختيار في المختبر (labLengthCues).
// تُحسب على النص وحده، فلا تحتاج إجابات. ثلاثة خيارات على الأقل، وأكثر من صحيح واحد يُقاس بأقصرها
export const LENGTH_CUE_RATIO = 1.3;
/** @param {string[]} labels @param {boolean[]} right */
export function lengthCue(labels, right) {
  const len = (t) => String(t || '').trim().length;
  const ok = labels.map(len).filter((_, i) => right[i]);
  const no = labels.map(len).filter((_, i) => !right[i]);
  if (labels.length < 3 || !ok.length || !no.length) return false;
  return Math.min(...ok) > Math.max(...no) * LENGTH_CUE_RATIO;
}
