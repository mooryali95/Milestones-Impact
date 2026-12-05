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

// ── المقام الواحد لعدّ الفصول (تدقيق المصدر الواحد لرحلة الوثيقة 2026-12-04) ──
// كل عدّ أو جاهزية أو منع تقديم أو «ما بقي» يقرأ هذين وحدهما، فلا يقول الرأس «من 8» والخط «من 9».
/** الفصل الختامي بعد التنفيذ في العرض: وسمه من الخادم (closing، أو later وdeferred) */
export const isClosingSection = (s) => !!(s?.closing || s?.later || s?.deferred);
/** الفصل المطلوب للتقديم الأول: لا اختياري ولا ختامي ولا مستثنى من الجاهزية (counted: false في حالة الخادم) */
export const isRequiredChapter = (s) => !!s && !s.optional && s.counted !== false && !isClosingSection(s);
