// حالة فصل الوثيقة كما يراها المشارك: المصدر الواحد لخط الوثيقة (spine.js يعيد تصديرها) ولعدّ الفصول في «ملخصك» على الخادم
const t = (x) => (x ? Date.parse(x) : 0);

/** ملاحظة الخبير قائمة: كُتبت ولم يعدّل المشارك الفصل بعدها */
export const hasOpenNote = (s) => !!(s?.note && String(s.note).trim()) && t(s.updated_at) <= t(s.reviewed_at) + 1000;

/** حالة الفصل: empty، writing، done، note */
export function chapterState(s) {
  if (!s) return 'empty';
  if (hasOpenNote(s)) return 'note';
  const finished = s.status === 'submitted' || s.status === 'reviewed';
  if (finished && (s.complete || s.optional)) return 'done';
  if (!s.status && !s.updated_at) return 'empty';
  return 'writing';
}
