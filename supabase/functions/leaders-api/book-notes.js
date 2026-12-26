// ════════════════════════════════════════════════════════════════
// الكتاب التفاعلي (اعتماد المالك 2026-12-24): تمييز وملاحظات خاصة، وسؤال الخبير من موضعه. دوال نقية بلا قاعدة
// ════════════════════════════════════════════════════════════════
// الموضع (anchor): مفتاح القسم وبصمة الفقرة ونص المقطع وما قبله وبعده. يحسبه القارئ (book-anchor.js) ويحفظه الخادم كما هو،
// فلا يتغير بتعديل الباب، وما تعذّر موضعه يبقى بنصه في «ملاحظاتي».
// الخصوصية: التمييز والملاحظة لصاحبهما وحده. والسؤال يقرؤه خبيره ومن يتابعه من فريق البرنامج، ولا يصل جهته، ولا يخرج بريد كاتب الرد.
import { BOOK_NOTES_AR as T } from './labels.js';
import { threadsMissing } from './chapter-threads.js';

export const MARKS_TABLE = 'book_marks';
export const QUESTIONS_TABLE = 'book_questions';
export const QUOTE_MAX = 600;
export const NOTE_MAX = 2000;
export const REPLY_MAX = 4000;
export const MARKS_CAP = 1000;       // للمشارك كله
export const OPEN_CAP = 10;          // أسئلة تنتظر الرد معًا
export const ASK_BURST = 5;          // رسائل في عشر دقائق
export const ASK_WINDOW_MS = 10 * 60e3;
export const THREAD_CAP = 40;        // رسائل في السؤال الواحد
export const ANSWERED_DAYS = 60;     // «أجبت» عند الخبير
export const MARK_COLS = 'id, module_id, chapter_title, section_key, block_hash, quote, prefix, suffix, note, created_at, updated_at';
export const QUESTION_COLS = 'id, participant_id, parent_id, module_id, chapter_title, section_key, block_hash, quote, prefix, suffix, author_kind, author_ref, body, status, created_at, updated_at, seen_at';

/** الجدولان غير موجودين بعد (الترحيل لم يُطبَّق) */
export const notesMissing = threadsMissing;
export const bookQuestionRef = (id) => `book-question:${id}`;

const flat = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
/** نص صالح أو سبب الرفض */
export function cleanText(v, max, { min = 1 } = {}) {
  const s = String(v ?? '').replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (s.length < min) return { error: 'empty' };
  if (s.length > max) return { error: 'tooLong' };
  return { text: s };
}

/** موضع المقطع من الطلب، أو null إن نقص ما يُعرف به */
export function cleanAnchor(b) {
  const quote = flat(b?.quote);
  const hash = String(b?.hash || '');
  if (!quote || quote.length > QUOTE_MAX || !/^[0-9a-z]{1,32}$/.test(hash)) return null;
  // ما قبل المقطع يُقص من أوله وما بعده من آخره: الأقرب إليه هو ما يميّزه
  return { section_key: flat(b.section).slice(0, 300), block_hash: hash, quote, prefix: flat(b.prefix).slice(-64), suffix: flat(b.suffix).slice(0, 64) };
}

const anchorView = (r) => ({ section: r.section_key || '', hash: r.block_hash, quote: r.quote, prefix: r.prefix || '', suffix: r.suffix || '' });
export const markView = (r) => ({ id: r.id, chapter: r.module_id || null, chapter_title: r.chapter_title, ...anchorView(r), note: r.note || '', at: r.created_at, updated_at: r.updated_at });

const time = (v) => Date.parse(v || '') || 0;
/** حالة السؤال لصاحبه: new رد لم يقرأه، وanswered قرأه، وopen ينتظر، وclosed وصله الجواب */
export const askState = (root) => (root.status === 'answered' ? (time(root.seen_at) >= time(root.updated_at) ? 'answered' : 'new') : root.status);

/**
 * الأسئلة بسلاسلها. viewer: participant أو staff. nameOf(author_ref) اسم الخبير إن عُرف، ولا يخرج بريده
 * @param {any[]} rows @param {{ viewer?: 'participant'|'staff', nameOf?: (ref: string) => string|null }} [opts]
 */
export function questionsView(rows, { viewer = 'participant', nameOf = () => null } = {}) {
  const list = [...(rows || [])].sort((a, b) => time(a.created_at) - time(b.created_at));
  const msg = (r) => ({ id: r.id, at: r.created_at, staff: r.author_kind === 'staff', by: r.author_kind === 'staff' ? nameOf(r.author_ref) || '' : '', text: r.body });
  return list.filter((r) => !r.parent_id).map((r) => {
    const thread = [msg(r), ...list.filter((x) => x.parent_id === r.id).map(msg)];
    const last = thread[thread.length - 1];
    return {
      id: r.id, chapter: r.module_id || null, chapter_title: r.chapter_title, ...anchorView(r), thread, at: r.created_at,
      state: viewer === 'participant' ? askState(r) : r.status,
      // ما ينتظر الخبير يُحسب من آخر رسالة للمشارك، لا من أول سؤال أُجيب ثم أتبعه بمتابعة
      since: r.status === 'open' ? [...thread].reverse().find((m) => !m.staff)?.at || r.created_at : last.at,
    };
  });
}

/** سبب منع إرسال رسالة من المشارك، أو null. mine: رسائله بأوقاتها
 * @param {{ root?: any, mine?: any[], openCount?: number, now?: number }} [src] */
export function askBlock({ root = null, mine = [], openCount = 0, now = Date.now() } = {}) {
  if (root && root.status === 'closed') return 'closed';
  if (root && root.status === 'open') return 'waiting';
  if (!root && openCount >= OPEN_CAP) return 'tooManyOpen';
  if (mine.filter((x) => now - time(x.created_at) < ASK_WINDOW_MS).length >= ASK_BURST) return 'rate';
  return null;
}
export const blockText = (code) => T.error[code] || T.error.busy;
