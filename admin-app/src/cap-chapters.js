// ════════════════════════════════════════════════════════════════
// فصول المبادرة عند المدير: حال كل فصل وترتيب ما يحتاجه أولًا، وجملة العدد (التصميم المعتمد 2026-12-26)
// ════════════════════════════════════════════════════════════════
// دوال نقية يقرؤها ExpertSpine ويختبرها vitest. القراءة والملاحظة والمطلوب من مصادرها الواحدة (spine.js وchapter-state.js).
import { countAr } from '../../supabase/functions/leaders-api/labels.js';
import { changedSinceRead } from '../../supabase/content/initiative-guide/v1/spine.js';
import { hasOpenNote, isRequiredChapter } from '../../supabase/functions/leaders-api/chapter-state.js';
import { isSubmitted, noteWho } from './chapter-reader.js';

const thread = (x) => (Array.isArray(x?.thread) ? x.thread : []);
export const hasThread = (x) => thread(x).length > 0;
// قبل الترحيل (threads_ready=false) الملاحظة الواحدة بكاتبها من السجل (note_by)، بلا «تمت»
export const threaded = (x) => !!x?.threads_ready && hasThread(x);
export const openThread = (x) => (threaded(x) ? thread(x).find((t) => t.id && t.status === 'open') || null : null);

/** قطعة الفصل في الشريط، وترتيبه في «ما يحتاجك أولًا» (الأصغر أولًا). seg فارغة: اختياري أو ختامي لم يصل، فلا يُنتظر
 * @param {any} x @param {boolean} [flagged] فحص اتساق لم ينجح في هذا الفصل
 * @returns {{ kind: 'reply'|'note'|'gap'|'check'|'changed'|'unread'|'read'|'off', seg: 'note'|'gap'|'unread'|'read'|null, rank: number }} */
export function chapterNeed(x, flagged = false) {
  const sent = isSubmitted(x);
  const fresh = changedSinceRead(x);
  const note = sent && !fresh && (threaded(x) ? !!openThread(x) : hasOpenNote(x));
  const gap = isRequiredChapter(x) && (!sent || (!x.complete && ((Number(x.missing) || 0) > 0 || !!x.missing_fields?.length)));
  const seg = note ? 'note' : gap ? 'gap' : sent ? (fresh ? 'unread' : 'read') : null;
  const kind = thread(x).some((t) => t.awaiting && t.status === 'open') ? 'reply' : note ? 'note' : gap ? 'gap' : flagged ? 'check'
    : seg === 'unread' ? (x.reviewed_at ? 'changed' : 'unread') : seg === 'read' ? 'read' : 'off';
  return { kind, seg, rank: { reply: 0, note: 0, gap: 1, check: 2, changed: 3, unread: 4, read: 5, off: 6 }[kind] };
}

/** يحتاج المدير أولًا، ثم المقروء، وكل مجموعة بترتيب الوثيقة @param {any[]} order @param {(x: any) => { rank: number }} needOf */
export const byNeed = (order, needOf) => (order || []).map((x, i) => ({ x, i, r: needOf(x).rank })).sort((a, b) => a.r - b.r || a.i - b.i).map((o) => o.x);

/** الأعداد: ما يُنتظر من فصول، وما وصل منها، وما قُرئ (ومنه ما فيه ملاحظة قائمة)، وما لم يُقرأ، والناقص */
export function chapterCounts(order, needOf = chapterNeed) {
  const c = { total: 0, sent: 0, read: 0, note: 0, unread: 0, gap: 0, mine: true };
  for (const x of order || []) {
    const { seg } = needOf(x);
    if (!seg) continue;
    c.total += 1;
    if (isSubmitted(x)) { c.sent += 1; if (!changedSinceRead(x)) c.read += 1; }
    if (seg !== 'read') c[seg] += 1;
    if (seg === 'note' && !(threaded(x) ? openThread(x)?.by?.mine : x.note_by?.mine)) c.mine = false;
  }
  return c;
}

/** «17 من 18 فصلًا وصلت، قرأت منها 6» بالعدد والمعدود الصحيحين */
export function chaptersLineAr({ total, sent, read }) {
  const one = 'فصل واحد', two = 'فصلان';
  const all = countAr(total, one, two, 'فصول', 'فصلًا');
  if (!total) return 'لا فصول في هذه الوثيقة بعد';
  if (!sent) return total === 1 ? 'لم يصل الفصل بعد' : `لم يصل بعد أي فصل من ${total === 2 ? 'فصلين' : all}`;
  if (sent === 1) return `وصل ${total === 1 ? 'الفصل' : `${one} من ${total === 2 ? 'فصلين' : total}`}، ${read ? 'وقرأته' : 'ولم تقرأه بعد'}`;
  const head = sent === 2 ? `وصل ${total === 2 ? 'الفصلان' : `${two} من ${total}`}` : `${sent} من ${all} وصلت`;
  if (!read) return `${head}، ولم تقرأ ${sent === 2 ? 'منهما' : 'منها'} شيئًا بعد`;
  if (read === sent) return `${head}، ${sent === 2 ? 'وقرأتهما' : 'وقرأتها كلها'}`;
  return `${head}، ${sent === 2 ? 'قرأت أحدهما' : `قرأت منها ${read === 1 ? 'واحدًا' : read === 2 ? 'اثنين' : read}`}`;
}

/** مفتاح الشريط بأعداده، والصفر لا يُذكر. الملاحظة على فصل مقروء، فهي من المقروء لا زيادة عليه */
export const stripKeyAr = (c) => [
  ['read', 'قرأته', c.read], ['note', `${c.read ? 'منها ' : ''}${c.mine ? 'بملاحظتك' : 'بملاحظة'}`, c.note], ['unread', 'لم تقرأه', c.unread], ['gap', 'ناقص', c.gap],
].filter(([, , n]) => n > 0);

/** الملاحظة القائمة في سطر الفصل: من كتبها ومتى ونصها. null إن لم تكن */
export function noteOf(x) {
  const t = openThread(x);
  if (t) return { who: t.by?.mine ? 'ملاحظتك' : t.by?.label ? `ملاحظة ${t.by.label}` : noteWho(null), at: t.at || null, text: t.body || '' };
  return x?.note && !threaded(x) ? { who: noteWho(x.note_by), at: x.note_by?.at || null, text: String(x.note) } : null;
}

export const CAP_CHAPTERS_AR = Object.freeze({
  changed: 'تغيّر منذ قراءتك', changedNote: (who) => `تغيّر بعد ${who}`, unread: 'لم تقرأه بعد', read: 'قرأته',
  optional: 'اختياري', closing: 'يُكتب بعد التنفيذ',
  missing: 'ينقصه ', missingN: (n) => countAr(n, 'حقل واحد', 'حقلان', 'حقول', 'حقلًا'),
  byDoc: 'رتّبها كالوثيقة', byNeed: 'ما يحتاجك أولًا',
  write: 'اكتب ملاحظة', more: 'أكمل القراءة', notes: 'الملاحظات',
  legend: Object.freeze([['بملاحظتك', 'ملاحظة قائمة، ولم يتغيّر الفصل بعدها'], ['لم تقرأه', 'وصل ولم يُقرأ، أو تغيّر بعد قراءتك'], ['ناقص', 'لم يُرسل، أو فيه حقل مطلوب لم يُكتب']]),
});
