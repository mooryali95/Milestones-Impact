// منسوخ جزئيًا من Milestone Impact: supabase/functions/leaders-api/labels.js عند 27d81572b9f12be13889952d7ffe048625517c68 (origin/main).
// يحوي الصادرات التي تستعملها ملفات src/vendor/brand وحدها، بالقيم نفسها حرفيًا.

export const DIMENSIONS = [
  { key: 'milestone', short: 'Milestone', en: 'Milestone · Execution', title: 'إدارة المشروعات' },
  { key: 'impact', short: 'Impact', en: 'Impact · Value', title: 'تحويل المشروع إلى أثر' },
  { key: 'leadership', short: 'Leadership', en: 'Leadership · People', title: 'تمكين القائد' },
];
export const DIM_AR = Object.fromEntries(DIMENSIONS.map((d) => [d.key, d.title]));
export const DIM_SHORT = Object.fromEntries(DIMENSIONS.map((d) => [d.key, d.short]));

export const LEVELS = [
  { key: 'beginner', title: 'تأسيسي', en: 'Foundation', step: 1 },
  { key: 'intermediate', title: 'متوسط', en: 'Intermediate', step: 2 },
  { key: 'advanced', title: 'احترافي', en: 'Professional', step: 3 },
];
export const LEVEL_AR = Object.fromEntries(LEVELS.map((l) => [l.key, l.title]));

export const PARTICIPANT_STATUS = {
  registered: 'مسجّل', profiled: 'أكمل الملف', assessing: 'يجيب على القياس', pending_approval: 'بانتظار الاعتماد',
  placed: 'معتمد المستوى', enrolled: 'في البرنامج', completed: 'أنهى البرنامج', withdrawn: 'منسحب', suspended: 'موقوف',
};
export const FUNNEL = [['registered', 'سجّل'], ['profiled', 'أكمل الملف'], ['assessed', 'أنهى القياس'], ['approved', 'اعتُمد مساره'], ['completed', 'أنهى البرنامج']];

export const DOC_LIVE_AR = 'مسودة للمراجعة';
export const DOC_LIVE_HEAD_AR = 'مسودة للمراجعة · غير معتمدة';
export const DOC_WATERMARK_AR = DOC_LIVE_AR;
export const REPORT_RIGHTS_AR = 'هذه الوثيقة ومحتواها ملكية فكرية لـ Milestone Impact. لا يجوز نسخها أو نشرها أو مشاركتها مع طرف ثالث دون إذن كتابي.';
export const DOC_STAMP_INK = '#0B272F';
export const DOC_SEND_WATERMARK_AR = 'للاطلاع';
