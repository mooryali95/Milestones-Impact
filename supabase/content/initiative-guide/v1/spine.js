// ════════════════════════════════════════════════════════════════
// خط الوثيقة («الوثيقة الحية»، اعتمده المالك 2026-11-25): حالات الفصل الأربع، ووحدات العرض بالمستوى، وسطر الرأس
// ════════════════════════════════════════════════════════════════
// دوال صرفة يقرؤها تطبيق المشارك (الخط وداخل الفصل ورحلتي) ولوحة الإدارة (شاشة المراجعة).،
// المصدر: lens.json عبر track-manifest.js، وحالة الفصل من الخادم كما هي (capstone.ts sectionView). لا تغير شيئًا في الجاهزية ولا النقاط ولا البوابات.
import { phaseOf } from './anatomy.js';
import { chapterHours, LENS as LENS_DATA } from '../../../functions/leaders-api/track-manifest.js';
import { dateAr } from '../../../functions/leaders-api/capstone.js';
import { chapterState, hasOpenNote, isClosingSection, isRequiredChapter } from '../../../functions/leaders-api/chapter-state.js';
import { chapterPosition, docProgress, ofChaptersAr, positionAr } from '../../../functions/leaders-api/doc-summary.js';
import { DOC_TERMS_AR } from '../../../functions/leaders-api/labels.js';
import { docUnits } from '../../../functions/leaders-api/doc-order.js';

export { chapterHours };

export const LENS = Object.freeze(LENS_DATA);
// الحالات الأربع كما يراها المشارك. الملاحظة لا تقفل الفصل
export const STATE_AR = Object.freeze({ empty: 'لم يبدأ', writing: 'قيد الكتابة', done: 'منتهٍ', note: `فيه ${DOC_TERMS_AR.advisorNote}` });
export const STATE_ORDER = ['empty', 'writing', 'done', 'note'];

const t = (x) => (x ? Date.parse(x) : 0);

// حالة الفصل وملاحظة الخبير في chapter-state.js (يقرؤه الخادم أيضًا بلا محتوى JSON)، وتُعاد من هنا كما كانت
export { chapterState, hasOpenNote } from '../../../functions/leaders-api/chapter-state.js';


/** قرأه مستشارك (DOC_TERMS_AR.readByAdvisor): قُرئ بعد آخر تعديل، ولا ملاحظة مفتوحة */
export const readByExpert = (s) => s?.status === 'reviewed' && !hasOpenNote(s) && t(s.updated_at) <= t(s.reviewed_at) + 1000;

/** «جديد» عند الخبير: تغيّر بعد آخر قراءة له (أو لم يُقرأ قط)، والمسودة لا تُعرض جديدة */
export const changedSinceRead = (s) => !!s?.status && s.status !== 'draft' && (!s.reviewed_at || t(s.updated_at) > t(s.reviewed_at) + 1000);

/** الفصول التي تُحسب في الإنجاز: المقام الواحد (isRequiredChapter في chapter-state.js) */
const counted = (sections) => (sections || []).filter(isRequiredChapter);
/** فصول الوثيقة الأساسية والفصلان الختاميان بعد التنفيذ، كلٌّ بترتيب الوثيقة */
export const splitClosing = (sections) => ({ core: (sections || []).filter((s) => !isClosingSection(s)), closing: (sections || []).filter(isClosingSection) });

/**
 * وحدات العرض بالمسار: فصل كل إطار يُجمَّع بوحدات مستوى المشارك في إطاره (section.level من الخادم)، لا بمستوى ملخص.
 * وحدة تضم فصولًا من مستويات مختلفة تنقسم، فلا يُعرض فصل احترافي في وحدة تأسيسية. فصل بلا وحدة يصير وحدة وحده.
 * التجميع من المصدر الواحد للترتيب (doc-order.js docUnits) الذي يرتب به الخادم فصول الوثيقة، فتأتي فصول كل وحدة متتالية
 * وأرقامها متصاعدة على الخط كما في «الفصل N من M» والسابق والتالي (قرار المالك 2026-12-06). الختامي لا يُجمَّع مع غيره.
 * يعيد [{ key, title, level, items: [section], phase }]
 */
export function unitsFor(sections, fallbackLevel = 'advanced') {
  // الترقيم لفصول الوثيقة الأساسية وحدها بترتيبها (chapterPosition)؛ الختامي بلا رقم
  let k = 0;
  const list = (sections || []).map((s) => ({ ...s, n: isClosingSection(s) ? null : ++k }));
  return docUnits(list, { key: (s) => s.key, level: (s) => s.level, closing: isClosingSection, fallbackLevel }).map(({ def: d, level, items }) => {
    const solo = items.length === 1 && (!d || d.chapters.length > 1);
    return { key: d && !solo ? `${level}:${d.key}` : items[0].key, title: d && !solo ? d.title : items[0].title, level, items, phase: phaseOf(items[0].key)?.title || '' };
  });
}

/** أسئلة الجاهزية الثلاثة (للكثافة readiness): كل سؤال منتهٍ حين ينتهي فصل من فصوله في الوثيقة */
export function readinessQuestions(sections) {
  const D = LENS.density;
  return D.readiness_questions.map((q, i) => {
    const mine = (sections || []).filter((s) => D.readiness_chapters[i].includes(s.key));
    return { key: `r${i + 1}`, question: q, done: mine.some((s) => chapterState(s) === 'done'), chapters: mine };
  });
}

/** حالة الوحدة من فصولها: ملاحظة إن كان في أحدها، ومنتهية حين تنتهي كلها */
export function unitState(u) {
  const st = u.items.filter((s) => !s.optional).map(chapterState);
  if (u.items.some((s) => chapterState(s) === 'note')) return 'note';
  if (st.length && st.every((x) => x === 'done')) return 'done';
  if (u.items.some((s) => chapterState(s) !== 'empty')) return 'writing';
  return 'empty';
}

/** الفصل التالي المقترح: أول ملاحظة مفتوحة، ثم أول فصل غير منتهٍ بترتيب الوثيقة */
export function nextOf(sections) {
  const c = counted(sections);
  // بعد فصول الوثيقة: الختامي المفتوح للكتابة (غير المؤجل) إن لم ينته
  const open = (sections || []).filter((s) => isClosingSection(s) && !s.deferred);
  return c.find((s) => chapterState(s) === 'note') || c.find((s) => chapterState(s) !== 'done') || open.find((s) => chapterState(s) !== 'done') || null;
}

/** الفصل الذي يلي فصلًا في الوثيقة (للزر «أنهيت ← التالي»): أول غير منتهٍ بعده، وإلا التالي مباشرة */
export function afterOf(sections, id) {
  const i = (sections || []).findIndex((s) => s.id === id);
  if (i < 0) return null;
  const rest = sections.slice(i + 1);
  return rest.find((s) => !s.optional && chapterState(s) !== 'done') || rest[0] || null;
}

/** الفصل السابق بترتيب الفصول كلها (السابق والتالي في ChapterNav.jsx) */
export function beforeOf(sections, id) {
  const i = (sections || []).findIndex((s) => s.id === id);
  return i > 0 ? sections[i - 1] : null;
}

export const hoursAr = (n) => (n <= 1 ? 'ساعة' : n === 2 ? 'ساعتين' : n <= 10 ? `${n} ساعات` : `${n} ساعة`);
const leftAr = (n) => (n === 1 ? 'فصل واحد' : n === 2 ? 'فصلان' : n <= 10 ? `${n} فصول` : `${n} فصلًا`);

/**
 * سطر رأس الخط: «أنجزت X من Y · بقي N فصول، نحو مدة · التالي: ...»
 * يعيد { done, total, left, hours, next, line }
 */
export function spineSummary(sections) {
  const c = counted(sections);
  // العدّ من نموذج التقدم الواحد (docProgress)، فلا يختلف الخط عن رأس الصفحة
  const { done, total } = docProgress(sections);
  const left = total - done;
  // الزمن من حقول الفصل الظاهرة (minutes من الخادم، workMinutes)، وإلا تقدير المستوى العام (lens.json)
  const rest = c.filter((s) => chapterState(s) !== 'done').reduce((a, s) => a + (Number.isFinite(s.minutes) ? s.minutes / 60 : chapterHours(s.level)), 0);
  const hours = left ? Math.max(1, Math.round(rest)) : 0;
  const next = nextOf(sections);
  const parts = [`${DOC_TERMS_AR.progress} ${ofChaptersAr({ done, total })}`];
  if (left) parts.push(`بقي ${leftAr(left)}، نحو ${hoursAr(hours)}`);
  else parts.push('أنهيت الفصول كلها');
  if (next) parts.push(`التالي: ${next.title}`);
  return { done, total, left, hours, next, line: parts.join(' · ') };
}

/** موضع الفصل في الوثيقة: «الفصل 5 من 12 · مرحلة ...» */
export function whereOf(sections, id) {
  const pos = chapterPosition(sections, id);
  if (!pos) return '';
  if (pos.closing) return positionAr(pos);
  const ph = phaseOf((sections || []).find((s) => s.id === id).key);
  return `${positionAr(pos)}${ph ? ` · ${ph.title}` : ''}`;
}

/** آخر ما تغيّر في الوثيقة: الفصول بآخر حفظ، الأحدث أولًا */
export const recentChanges = (sections, n = 4) => (sections || []).filter((s) => s.updated_at).sort((a, b) => t(b.updated_at) - t(a.updated_at)).slice(0, n);

/**
 * «جديد في مستواك»: فصول ظهرت بعد آخر زيارة (ترقية المستوى). seen: مفاتيح الفصول التي رآها المشارك من قبل،
 * أو null لأول زيارة فلا يُوسم شيء
 */
export const newInLevel = (sections, seen) => (seen ? (sections || []).filter((s) => !seen.includes(s.key) && !s.updated_at).map((s) => s.key) : []);

// ملاحظات التحسين على الفصول من مصدرها الواحد (chapter-checks.js)، وحدة خفيفة بلا محتوى الخريطة ولا أنماط، فيقرؤها الفصل وحده دون أن يجرّ الخريطة
export { chapterCheckGroups, chapterChecks, checkDetailAr, checkOtherChapters, checksOn } from './chapter-checks.js';

/** زمن الوثيقة بالساعات من دقائقها (docMinutes في الخادم)، بالتقريب نفسه الذي يقول به الخط «نحو N ساعات» */
export const docHoursAr = (minutes) => hoursAr(Math.max(1, Math.round(minutes / 60)));

// الفصلان الختاميان بعد التنفيذ: عنوان المجموعة وسطرها بتاريخ الفتح، مصدر واحد لخط المشارك والمستشار
// other: للمستشار والخبير بصيغة الغائب
export function closingLine(items, other = false) {
  const n = (items || []).length;
  const at = (items || []).map((x) => x.opens_at).filter(Boolean).sort()[0];
  const write = other ? (n === 1 ? 'يكتبه المشارك' : 'يكتبهما المشارك') : n === 1 ? 'تكتبه' : 'تكتبهما';
  const keep = `${n === 1 ? 'ولا يغير' : 'ولا يغيران'} تقييم ${other ? 'وثيقته' : 'وثيقتك'}`;
  return `${write} في الأسبوعين الأخيرين${at ? `، من ${dateAr(at)}،` : '،'} ${keep}`;
}
export const closingTitle = (items) => ((items || []).length === 1 ? 'فصل ختامي بعد التنفيذ' : 'فصلان ختاميان بعد التنفيذ');
