// قارئ الفصول في صفحة المبادرة (المرحلة 4، 2026-12-15): ترتيب القراءة والعدّاد و«التالي غير المقروء» ووسم كاتب الملاحظة.
// دوال نقية يقرؤها ExpertSpine ويختبرها vitest، والنصوص من labels.js (CHAPTER_READ_AR) وحدها.
import { CHAPTER_STANDING_AR, isClosingSection } from '../../supabase/functions/leaders-api/capstone.js';
import { CHAPTER_READ_AR } from '../../supabase/functions/leaders-api/labels.js';
import { chapterPhase, phaseCounts } from '../../supabase/functions/leaders-api/chapter-phase.js';
import { changedSinceRead, closingLine, closingTitle, STATE_AR, unitsFor } from '../../supabase/content/initiative-guide/v1/spine.js';

/** وحدات الخط كما يراها المشارك، والفصلان الختاميان مجموعة في آخره (المصدر الواحد لعرض الخط وترتيب القارئ) */
export function spineUnits(sections) {
  const all = unitsFor(sections || []);
  const core = all.filter((u) => !u.items.every(isClosingSection));
  const closing = all.flatMap((u) => u.items).filter(isClosingSection);
  return closing.length ? [...core, { key: 'closing', title: closingTitle(closing), line: closingLine(closing, true), items: closing, closing: true }] : core;
}

/** ترتيب القراءة: فصول الخط مسطّحة بترتيب الوثيقة، فالسابق والتالي يتبعان الوثيقة */
export const readerOrder = (sections) => spineUnits(sections).flatMap((u) => u.items);

/** فصل سلّمه المشارك (غير مسودة): مقام العدّاد */
export const isSubmitted = (x) => !!x?.status && x.status !== 'draft';

/** «قرأت N من M»: M الفصول المسلّمة، وN ما لم يتغير منها بعد قراءتك */
export function readCount(sections) {
  const sub = (sections || []).filter(isSubmitted);
  return { n: sub.filter((x) => !changedSinceRead(x)).length, m: sub.length };
}
export const readCountAr = (sections) => { const { n, m } = readCount(sections); return CHAPTER_READ_AR.counter(n, m); };

/** العداد المقسوم (المرحلة ب): «٣ مُرسلة · ٢ مسودة» من chapterPhase، والفصل الذي لم يبدأ لا يُعد */
export const phaseCountAr = (sections) => { const { submitted, drafts } = phaseCounts(sections); return CHAPTER_READ_AR.phases(submitted, drafts); };
export { chapterPhase };

/** التالي غير المقروء بعد الفصل الحالي، يلتف إلى أول القائمة. null إن لم يبق فصل تغيّر بعد قراءتك سوى الحالي */
export function nextUnread(order, fromKey) {
  const list = order || [];
  const at = list.findIndex((x) => x.key === fromKey);
  for (let k = 1; k <= list.length; k += 1) {
    const x = list[(Math.max(at, -1) + k + list.length) % list.length];
    if (x && x.key !== fromKey && changedSinceRead(x)) return x.key;
  }
  return null;
}

/** السابق والتالي في ترتيب القراءة */
export function neighbours(order, key) {
  const list = order || [];
  const i = list.findIndex((x) => x.key === key);
  return { prev: i > 0 ? list[i - 1].key : null, next: i >= 0 && i < list.length - 1 ? list[i + 1].key : null, index: i };
}

/** وسم كاتب الملاحظة (note_by من الخادم): «ملاحظتك»، «ملاحظة الخبير فلان»، «ملاحظة الإدارة» */
export function noteWho(noteBy) {
  // الكاتب غير معروف (تعذّر السجل أو لم يبق إلا القراءات): وسم محايد، فلا تُنسب ملاحظة الإدارة لخبير
  if (!noteBy || noteBy.kind === 'unknown') return CHAPTER_READ_AR.team;
  if (noteBy.mine) return CHAPTER_READ_AR.yours;
  if (noteBy.kind === 'admin') return CHAPTER_READ_AR.admin;
  if (noteBy.kind === 'team') return CHAPTER_READ_AR.team;
  return CHAPTER_READ_AR.expert(noteBy.name || null);
}

/** دليل الشارات في سطر تحت الخلاصة، من مصادر الشارات نفسها */
export const CHIPS_LEGEND_AR = Object.freeze([
  ['جديد', 'تغيّر بعد قراءتك'],
  [STATE_AR.done, 'كُتبت حقوله المطلوبة'],
  ['اختياري', 'لا حقل مطلوبًا فيه لمستواه'],
  ...Object.values(CHAPTER_STANDING_AR).map((t) => [t, 'موقعه من مستوى المشارك في إطاره']),
]);

/** معنى كل شارة بنصها، لتلميح الشارة نفسها بدل سطر شرح ظاهر */
export const CHIP_MEANS = new Map(CHIPS_LEGEND_AR);

/** مفاتيح القارئ هي مفاتيح الطابور نفسها (navKey: ← أو J للتالي، → أو K للسابق، لا في حقل كتابة ولا بمفتاح تعديل).
 * القارئ المفتوح يحمل data-qbusy فيسكت طابور المبادرات (useQueueKeys) ما دام مفتوحًا، فلا يغادر المدير المبادرة وهو يقرأ */
export { navKey as readerKey } from './review-queue.js';

/**
 * Escape يغلق القارئ بحارس مفاتيح التنقل نفسه: لا في حقل كتابة (الملاحظة) ولا بمفتاح تعديل ولا ونافذة حوار مفتوحة
 * @param {KeyboardEvent} e
 */
export function readerEscape(e, doc = globalThis.document) {
  if (e?.key !== 'Escape' || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return false;
  const t = e.target;
  const tag = t?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t?.isContentEditable) return false;
  return !doc?.querySelector?.('[aria-modal="true"], dialog[open]');
}
