// ════════════════════════════════════════════════════════════════
// سلسلة ملاحظات الفصل (صفحة المبادرة، المرحلة 7، قرار المالك 2026-12-15): ملاحظة الفريق جذر مفتوح أو «تمت»، وتحته ردود الفريق والمشارك.
// دوال نقية بلا قاعدة. feedback_ar يبقى آخر رسالة من الفريق (يُكتب من reviewSubmissionBy كما كان)، فقبل الترحيل تُقرأ السلسلة منه وحده.
// الخصوصية: بريد الفريق (author_ref) لا يخرج لأي قارئ؛ المشارك يرى الصفة وحدها، والفريق يرى الصفة والاسم للخبير و«أنت».
// ════════════════════════════════════════════════════════════════
import { CHAPTER_THREAD_AR, doerAr } from './labels.js';

export const CHAPTER_NOTES_TABLE = 'chapter_notes';
// رد المشارك حتى 2000 حرف، ورسالة الفريق بسقف ملاحظة النموذج نفسه (feedback_ar حتى 4000 في reviewSubmissionBy) فلا تُقص
export const CHAPTER_NOTE_MAX = 2000;
export const CHAPTER_STAFF_MAX = 4000;
// حد ردود المشارك: 5 في 10 دقائق، و50 على الملاحظة الواحدة
export const REPLY_BURST = 5;
export const REPLY_WINDOW_MS = 10 * 60 * 1000;
export const REPLY_CAP = 50;
export const CHAPTER_NOTE_COLS = 'id, submission_id, parent_id, author_kind, author_ref, author_as, body, status, created_at, resolved_at';

/** الجدول غير موجود بعد (الترحيل لم يُطبَّق) */
export const threadsMissing = (e) => !!e && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|schema cache/i.test(String(e.message || '')));

/** نص رسالة صالح أو رمز سبب الرفض */
export function cleanBody(v, max = CHAPTER_NOTE_MAX) {
  const s = String(v ?? '').replace(/\r\n/g, '\n').trim();
  if (!s) return { error: 'empty' };
  if (s.length > max) return { error: 'tooLong' };
  return { body: s };
}

const low = (s) => String(s || '').trim().toLowerCase();

/** وسم كاتب الرسالة للقارئ، بلا بريد */
export function authorView(row, { viewer, people, me } = {}) {
  if (row.author_kind === 'participant') return { kind: 'participant', label: viewer === 'participant' ? CHAPTER_THREAD_AR.you : CHAPTER_THREAD_AR.participant, mine: viewer === 'participant' };
  const kind = row.author_as === 'admin' ? 'admin' : 'expert';
  if (viewer === 'participant') return { kind, label: doerAr(kind === 'admin' ? 'admin' : 'advisor'), mine: false };
  const p = row.author_ref ? people?.get?.(low(row.author_ref)) : null;
  const mine = !!me && !!row.author_ref && low(row.author_ref) === low(me);
  return { kind, name: kind === 'expert' ? p?.name || null : null, label: kind === 'admin' ? doerAr('admin') : p?.name || doerAr('advisor'), mine };
}

/**
 * سلاسل كل تسليم: الجذور بالأقدم أولًا، وتحت كل جذر ردوده بالوقت.
 * @returns {Map<string, Array<{ id, status, at, resolved_at, by, body, awaiting: boolean, replies: Array<{ id, at, by, body }> }>>}
 */
export function threadsView(rows, opts = {}) {
  const list = [...(rows || [])].sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')));
  const roots = new Map();
  const out = new Map();
  for (const r of list) {
    if (r.parent_id) continue;
    const t = { id: r.id, status: r.status === 'resolved' ? 'resolved' : 'open', at: r.created_at || null, resolved_at: r.resolved_at || null, by: authorView(r, opts), body: r.body, replies: [], awaiting: false, last_kind: r.author_kind };
    roots.set(r.id, t);
    const k = String(r.submission_id);
    if (!out.has(k)) out.set(k, []);
    out.get(k).push(t);
  }
  for (const r of list) {
    if (!r.parent_id) continue;
    const t = roots.get(r.parent_id);
    if (t) { t.replies.push({ id: r.id, at: r.created_at || null, by: authorView(r, opts), body: r.body }); t.last_kind = r.author_kind; }
  }
  // ينتظر رد الفريق: آخر رسالة في ملاحظة مفتوحة من المشارك
  for (const t of roots.values()) { t.awaiting = t.status === 'open' && t.last_kind === 'participant'; t.last_kind = undefined; delete t.last_kind; }
  return out;
}

/** قبل الترحيل أو بلا صف: الملاحظة الواحدة (feedback_ar) جذرًا للعرض وحده، بلا رد ولا حالة تُكتب (synthetic)
 * @param {string|null} [as] */
export function fallbackThread(sub, as = null) {
  if (!sub?.feedback_ar) return [];
  return [{ id: null, synthetic: true, status: 'open', awaiting: false, at: sub.reviewed_at || null, resolved_at: null, by: { kind: as === 'admin' ? 'admin' : 'expert', label: doerAr(as === 'admin' ? 'admin' : 'advisor'), mine: false }, body: sub.feedback_ar, replies: [] }];
}

/**
 * توفيق السلسلة مع feedback_ar (المصدر القائم): ملاحظة كُتبت بلا صف (تعذّرت كتابته، أو كتبها مسار آخر كالمراجعة الجماعية أو محرر كتاب القائد)
 * تُلحق جذرًا للعرض وحده (synthetic، لا رد عليه)، فلا يُرى غير ما في feedback_ar على أنه آخر ملاحظة.
 * rows: صفوف التسليم الخام (author_kind، body، created_at)
 * @param {string|null} [as]
 */
export function reconcile(thread, rows, sub, as = null) {
  const note = String(sub?.feedback_ar || '').trim();
  if (!note) return thread;
  const staff = [...(rows || [])].filter((r) => r.author_kind === 'staff').sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))[0];
  if (staff && String(staff.body || '').trim() === note) return thread;
  return [...thread, ...fallbackThread(sub, as)];
}

/** حذف الملاحظة (feedback_ar فارغ): ما لا رد للمشارك عليه لا يُعرض، وما رد عليه يبقى (حذفه يُغلقها «تمت» في الخادم) */
export const visibleThread = (thread, sub) => (String(sub?.feedback_ar || '').trim() ? thread : (thread || []).filter((t) => t.replies?.some((r) => r.by?.kind === 'participant')));

/** حد ردود المشارك على ملاحظة: mine صفوفه تحت الجذر (created_at). سبب الرفض أو null */
export function replyRate(mine, now = Date.now()) {
  const list = mine || [];
  if (list.length >= REPLY_CAP) return 'rateLimited';
  if (list.filter((r) => now - Date.parse(r.created_at || 0) < REPLY_WINDOW_MS).length >= REPLY_BURST) return 'rateLimited';
  return null;
}

/** هل يرد المشارك على هذا الجذر؟ سبب الرفض (مفتاح في CHAPTER_THREAD_AR) أو null */
export function replyBlock(root, participantId, docStatus, locked = []) {
  if (!root || root.parent_id || String(root.participant_id) !== String(participantId)) return 'notFound';
  if (root.status !== 'open') return 'closed';
  if (locked.includes(docStatus)) return 'locked';
  return null;
}

/** الجذر المفتوح الأحدث لتسليم: رسالة الفريق التالية رد عليه، وإلا جذر جديد */
/** آخر رسالة من الفريق في الجذر المفتوح الأحدث (لمنع تكرار الرسالة نفسها)، لا في ملاحظة تمت */
export function lastOpenStaff(rows) {
  const root = openRootOf(rows);
  if (!root) return null;
  return [...(rows || [])].filter((r) => r.author_kind === 'staff' && (r.id === root.id || r.parent_id === root.id))
    .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))[0] || null;
}

export function openRootOf(rows) {
  return [...(rows || [])].filter((r) => !r.parent_id && r.status === 'open').sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))[0] || null;
}
