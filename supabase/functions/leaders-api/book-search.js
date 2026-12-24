// ════════════════════════════════════════════════════════════════
// البحث في الكتاب بالتطبيع العربي: منطق خالص لقارئ الكتاب الأم (shared/master-book/reader.js) ولكتاب المشارك (handbook.search)
// ════════════════════════════════════════════════════════════════
// على نهج مرشِّح التطبيع العربي في Lucene: تُحذف الحركات والتطويل، وتُوحَّد صور الألف (أ إ آ ٱ) إلى ا، والألف المقصورة
// إلى ي، والتاء المربوطة إلى ه. والأرقام الهندية إلى العربية الغربية، واللاتيني بحروف صغيرة. الهمزة على الواو والياء
// لا تُوحَّد لأن «سؤال» و«سوال» ليستا صيغتين شائعتين للكلمة نفسها كما «مدرسة» و«مدرسه»
const MARKS_RE = /[ؐ-ًؚ-ٰٟۖ-ۜ۟-۪ۨ-ۭـ]/;
const FOLD = { 'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ٱ': 'ا', 'ى': 'ي', 'ة': 'ه' };
function foldChar(ch) {
  if (MARKS_RE.test(ch)) return '';
  if (FOLD[ch]) return FOLD[ch];
  const code = ch.charCodeAt(0);
  if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
  if (code >= 0x06F0 && code <= 0x06F9) return String(code - 0x06F0);
  return ch.toLowerCase();
}
// يعيد النص المطبّع ومعه لكل حرف فيه موضعه في الأصل، فتُقص المقتطفات من النص كما كُتب
export function foldMap(text) {
  const src = String(text || '');
  let out = '';
  const at = [];
  let space = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (/\s/.test(ch)) { if (!space && out) { out += ' '; at.push(i); } space = true; continue; }
    const f = foldChar(ch);
    if (!f) continue;
    space = false;
    for (const x of f) { out += x; at.push(i); }
  }
  if (out.endsWith(' ')) { out = out.slice(0, -1); at.pop(); }
  return { text: out, at };
}
export const normalizeAr = (s) => foldMap(s).text;

// المتن نصًا مقروءًا بلا رموز التنسيق، ليُبحث فيه ويُقتطف منه
export function plainMd(md) {
  return String(md || '')
    .split('\n')
    .filter((l) => !/^\s*:::/.test(l) && !/^\s*\|?\s*:?-{3,}/.test(l))
    .map((l) => l.replace(/^\s*(#{1,6}|>|[-*•◆]|\d+[.)])\s+/, '').replace(/\*\*|__|`/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\|/g, ' '))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// موضع أول تطابق في النص الأصلي، أو null. السؤال أقصر من حرفين بعد التطبيع لا يُبحث به
export function findAr(text, query) {
  const q = normalizeAr(query);
  if (q.length < 2) return null;
  const m = foldMap(text);
  const k = m.text.indexOf(q);
  if (k < 0) return null;
  // حركات آخر حرف مطابق جزء منه، فلا يُقص المقتطف قبلها
  const src = String(text || '');
  let end = m.at[k + q.length - 1] + 1;
  while (end < src.length && MARKS_RE.test(src[end])) end++;
  return { start: m.at[k], end };
}
// مقتطف حول التطابق بثلاثة أجزاء: قبله، والمطابق كما كُتب، وبعده
export function snippet(text, hit, room = 48) {
  const s = String(text || '');
  const from = Math.max(0, hit.start - room);
  const to = Math.min(s.length, hit.end + room);
  return { before: `${from > 0 ? '…' : ''}${s.slice(from, hit.start)}`, match: s.slice(hit.start, hit.end), after: `${s.slice(hit.end, to)}${to < s.length ? '…' : ''}` };
}
// البحث في أبواب بأقسامها: sectionsOf(c) تعيد [{ key, title, md }]. العنوان يتقدم المتن، والنتائج حتى limit
export function searchBook(chapters, query, sectionsOf, limit = 40) {
  if (normalizeAr(query).length < 2) return [];
  const out = [];
  for (const c of chapters || []) {
    for (const s of sectionsOf(c)) {
      const title = s.title ? s.key : '';
      const body = plainMd(s.md);
      // مدخل الباب بلا عنوان قسم: يُطابَق عنوان الباب نفسه
      const inTitle = !!(findAr(title, query) || (!s.title && findAr(c.title, query)));
      const inBody = findAr(body, query);
      if (!inTitle && !inBody) continue;
      out.push({ c, s, title: inTitle, snip: inBody ? snippet(body, inBody) : null });
      if (out.length >= limit) return out;
    }
  }
  return out;
}
