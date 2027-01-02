// ════════════════════════════════════════════════════════════════
// استوديو كتاب القائد: منطق بلا واجهة
// ════════════════════════════════════════════════════════════════
// صيغة الاختبار وحذف كتل المستوى ونقاط الباب تأتي من logic.js على الخادم
// نفسه، فما تراه الإدارة في المعاينة هو ما يصل المشارك حرفيًا.
import { filterHandbookMd, handbookModulesFor, lintHandbookMd, lintQuiz, modelsFor, parseQuiz, POINTS } from '../../supabase/functions/leaders-api/logic.js';
import { RUBRIC_SCALE, rubricLevelAr, SUBMISSION_STATUS_ADMIN, TRACK_COUNT } from '../../supabase/functions/leaders-api/labels.js';
import { peopleAr } from '../../supabase/functions/leaders-api/count-ar.js';

export { filterHandbookMd, lintHandbookMd, lintQuiz, parseQuiz };
export const RANK = { beginner: 1, intermediate: 2, advanced: 3 };
export const FTYPE = { text: 'نص قصير', textarea: 'نص طويل', select: 'اختيار', table: 'جدول', date: 'تاريخ' };
export const HB_VIEWS = [['chapters', 'الأبواب'], ['models', 'النماذج التعليمية'], ['preview', `الكتاب الأم والكتب الـ${TRACK_COUNT}`], ['reviews', 'التقييم']];
export const SUB_FILTER = [...['submitted', 'reviewed', 'returned'].map((k) => [k, SUBMISSION_STATUS_ADMIN[k]]), ['', 'الكل']];
export const QUIZ_TEMPLATE = 'س: نص السؤال\n- خيار\n* الخيار الصحيح\n- خيار\nلماذا: شرح قصير';

export const words = (md) => (String(md || '').replace(/^:::.*$/gm, '').match(/\S+/g) || []).length;
export const tiered = (md) => /^:::(min|only)=/m.test(md || '');
// تقدير النموذج باسم درجته من السلّم الرباعي الواحد (D08): «متميز (4 من 4)». كانت نجومًا خمسًا تُظهر أعلى درجة «4 من 5»
export const ratingLabel = (n) => (rubricLevelAr(n) ? `${rubricLevelAr(n)} (${Math.round(Number(n))} من ${RUBRIC_SCALE.levels.length})` : '');
// الاسم القديم الذي تستورده شاشة المشاركين؛ الدالة نفسها
export const stars = ratingLabel;
export const maxPoints = (quizCount, hasReflection) => POINTS.chapter + quizCount * POINTS.perCorrect + (hasReflection ? POINTS.reflection + POINTS.reflectionApplied : 0);
// أسئلة كُتبت لكن لن تظهر: بلا خيار صحيح أو بأقل من خيارين
export const badQuiz = (md) => String(md || '').split('\n').filter((l) => /^س\s*[:：]/.test(l.trim())).length - parseQuiz(md).length;
// كل ملاحظات الباب: كتله واختباره معًا، والخطأ أولًا
export const chapterLint = (m) => [...lintHandbookMd(m.body_md, m.min_level), ...lintHandbookMd(m.quiz_md, m.min_level), ...lintQuiz(m.quiz_md)]
  .sort((a, b) => (a.level === 'error' ? 0 : 1) - (b.level === 'error' ? 0 : 1));
// مختبرات الباب: تظهر للمشارك أسفل الباب بمطابقة الإطار ومفتاح الباب
export const chapterLabs = (catalog, m) => (catalog.lab_links || []).filter((l) => m && l.dimension === m.dimension && l.chapter_key === m.chapter_key);
// ما يترتب على حذف الباب، يُعرض قبل التأكيد. الخادم يرفض حذف باب له قراء
export function deleteNotice(catalog, m) {
  const done = catalog.book_stats?.chapters?.[m.id]?.done || 0;
  if (done) return { blocked: true, text: `أتمّ هذا الباب ${peopleAr(done)}، وحذفه يمحو تقدمهم ونقاطهم. حرّر محتواه بدل حذفه.` };
  const labs = chapterLabs(catalog, m);
  return {
    blocked: false,
    text: `حذف الباب "${m.title_ar}" نهائيًا من الكتب الـ${TRACK_COUNT}؟${labs.length ? ` يرتبط به ${labs.length} من المختبرات (${labs.map((l) => l.title_ar).join('، ')})، ولن تظهر بعده أسفل أي باب حتى تُربط بباب آخر.` : ''}`,
  };
}
export const SCOPE_VIEW = [['project', 'مشروع'], ['program', 'برنامج'], ['portfolio', 'محفظة']];
export const nextSort = (rows, dim) => Math.max(0, ...rows.filter((x) => x.dimension === dim).map((x) => x.sort || 0)) + 1;
export const splitList = (v) => String(v).split(/[,،]/).map((x) => x.trim()).filter(Boolean);

// ── الكتاب الأم كاملًا: مصدر الكتب الـ27 (المحتوى نفسه الذي يُراجع في «الكتاب الأم») ──
// كل الأبواب والنماذج بكل كتلها، وكل كتلة موسومة بمن يقرؤها، فيرى المحرر
// الأصل كاملًا وما يصل كل مسار منه. يُبنى من بيانات اللوحة بلا طلب للخادم.
export const MASTER = 'MASTER';
const TIER = {
  min: { beginner: 'لكل المستويات', intermediate: 'للمتوسط فأعلى', advanced: 'للاحترافي' },
  only: { beginner: 'للتأسيسي فقط', intermediate: 'للمتوسط فقط', advanced: 'للاحترافي فقط' },
  scope: { project: 'لكل النطاقات', program: 'لقادة البرامج والمحافظ', portfolio: 'لقادة المحافظ' },
};
export const tierLabel = (spec) => String(spec).trim().split(/\s+/)
  .map((t) => { const [k, v] = t.split('='); return TIER[k]?.[v] || t; }).join(' · ');
const ALL = { milestone: 'advanced', impact: 'advanced', leadership: 'advanced' };
export function masterBook(modules, models) {
  return {
    success: true, master: true, levels: ALL,
    chapters: handbookModulesFor(modules || [], ALL).map((m) => ({
      id: m.id, dimension: m.dimension, chapter_key: m.chapter_key, title: m.title_ar, min_level: m.min_level,
      md: m.body_md, reflection: m.reflection_ar || '', quiz: parseQuiz(m.quiz_md),
    })),
    models: modelsFor(models || [], ALL),
  };
}

// أدوات المحرر: [ما يُدرج، التسمية، النمط] · line يُدرج أول السطر · wrap يحيط التحديد · block كتلة مستوى
export const HB_TOOLS = [
  ['## ', 'عنوان', 'line'], ['### ', 'عنوان فرعي', 'line'], ['- ', 'بند', 'line'], ['1. ', 'ترقيم', 'line'], ['**', 'غامق', 'wrap'], ['> ', 'خلاصة', 'line'],
  [':::min=intermediate\n', 'فقرة للمتوسط فأعلى', 'block'], [':::min=advanced\n', 'فقرة للاحترافي', 'block'], [':::only=beginner\n', 'فقرة للتأسيسي فقط', 'block'],
  [':::scope=program\n', 'فقرة لقادة البرامج والمحافظ', 'block'], [':::scope=portfolio\n', 'فقرة لقادة المحافظ', 'block'],
];
// يعيد النص الجديد وموضع المؤشر بعد تطبيق الأداة على التحديد [s0, s1]
export function applyTool(value, s0, s1, [ins, , mode]) {
  if (mode === 'line') {
    const ls = value.lastIndexOf('\n', s0 - 1) + 1;
    return { value: value.slice(0, ls) + ins + value.slice(ls), caret: s1 + ins.length };
  }
  const sel = value.slice(s0, s1);
  const text = mode === 'wrap' ? `**${sel || 'نص غامق'}**`
    : `${s0 && value[s0 - 1] !== '\n' ? '\n' : ''}${ins}${sel || 'اكتب الفقرة هنا'}\n:::\n`;
  return { value: value.slice(0, s0) + text + value.slice(s1), caret: s0 + text.length };
}

// ── مسودات المحررين: تُحفظ في هذا المتصفح حتى يُحفظ الباب أو النموذج ──
// المفتاح لكل سجل (أو لكل إطار حين يكون جديدًا)، وأي خلل في التخزين لا يوقف المحرر
export const draftKey = (entity, m, dim) => `mi_draft_${entity}_${m?.id || `new_${dim}`}`;
export function readDraft(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } }
export function writeDraft(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* */ } }
export function clearDraft(key) { try { localStorage.removeItem(key); } catch { /* */ } }
