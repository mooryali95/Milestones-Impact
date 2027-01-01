// أجزاء المبادرة التي تُؤرشف ثم تُحذف (initiative-archive.ts)، وترتيب حذفها. مصدر واحد تقرؤه الدالة واختبار البنية الحقيقية
// (admin-app/src/initiative-archive-sql.test.js)، فلا يُضاف جدول يُحذف بالتسلسل مع الوثيقة ولا يدخل الأرشيف.

// ما يُقرأ كاملًا بالمشارك ويدخل الأرشيف باسم جدوله. المتسامح معه: جدول لم يُرحَّل بعد يُعد فارغًا
export const ARCHIVE_PARTS = Object.freeze(['card_reopen_requests', 'capstone_share_notes', 'capstone_shares', 'capstone_updates', 'capstone_second_opinions',
  'panel_assignments', 'capstone_assessments', 'capstone_change_requests', 'capstone_versions']);
export const TOLERANT_PARTS = new Set(['capstone_assessments', 'capstone_change_requests', 'card_reopen_requests', 'capstone_second_opinions', 'panel_assignments', 'chapter_notes']);
// ملاحظات الفصول تتبع التسليم لا المشارك: يُؤرشف منها ما هو على التسليمات المؤرشفة وحدها، وتُحذف بالتسلسل معها
export const NOTES_PART = 'chapter_notes';

// ترتيب الحذف بالمشارك. النسخ قبل سجل التقييمات: صفوف لجنة التحكيم لا تُحذف مباشرة (ترحيل 20261207110000) بل بالتسلسل مع
// نسختها وحده، وكل صف لجنة له نسخة. فيبقى من السجل ما لا نسخة له، ويُستثنى منه صف اللجنة احتياطًا فلا يوقف الحذف في منتصفه
export const DELETE_STEPS = Object.freeze([
  { table: 'card_reopen_requests' }, { table: 'capstone_share_notes' }, { table: 'capstone_shares' }, { table: 'capstone_updates' },
  { table: 'capstone_change_requests' }, { table: 'capstone_second_opinions' }, { table: 'panel_assignments' },
  { table: 'capstone_versions' }, { table: 'capstone_assessments', not: ['kind', 'panel'] },
]);

// يُحذف بالتسلسل ولا يُؤرشف، بسببه. غير المذكور هنا ولا في الأرشيف يُسقط الاختبار
export const CASCADE_EXEMPT = Object.freeze({
  capstone_ai_eval_items: 'عيّنة قياس جودة المقيّم الآلي، لا جزء من مبادرة المشارك',
  agreement_confirmations: 'على تسليم اتفاق التعلم وحده، وهو لا يُحذف مع المبادرة',
});
