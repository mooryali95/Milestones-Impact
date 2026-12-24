// ════════════════════════════════════════════════════════════════
// موضع المقطع في الباب (الكتاب التفاعلي، اعتماد المالك 2026-12-24)
// ════════════════════════════════════════════════════════════════
// الموضع نص لا رقم صفحة: مفتاح القسم، وبصمة الفقرة، ونص المقطع وما قبله وبعده. يُبحث عنه بالفقرة نفسها في قسمها، ثم بالفقرة
// حيث انتقلت، ثم بنص المقطع. فيبقى بعد تغيير الخط وبعد تعديل الباب، وما لم يوجد يبقى في «ملاحظاتي» بنصه.
// والرسم وسوم span حول النص نفسه، فلا يتغير سطر ولا صفحة. والاختيار بالكلمة من مواضعها لا بتحديد المتصفح، فيبقى النسخ ممنوعًا.
export const QUOTE_MAX = 600;
const EDGE = 48;
// ما يُختار وحدة واحدة: الأبعد أولًا (بند القائمة لا الفقرة التي فيه)
const BLOCKS = 'li, tr, .node, .lvl, .cnode, .ly, .t, .q, .f-stat > div, figcaption, .pull, h4, p';
const SKIP = '.dot, .n, .arw, .ar, svg, .bn-i';
const BREAK = 'p, td, th, li, div, .node b, .lvl b, .lvl span, .cnode b, .f-stat b, .ly b, .ly span, .t b, .q b';

/** بصمة نص الفقرة (cyrb53): تكفي لتمييز فقرات باب، ولا تُستعمل في أمان */
export function hashOf(text) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** نص الفقرة بمسافات مفردة، ومعه موضع كل حرف منه في عقد الصفحة */
export function textMap(el) {
  const w = el.ownerDocument.createTreeWalker(el, 4);
  const at = [];
  let text = '', from = null;
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (n.parentElement.closest(SKIP)) continue;
    const home = n.parentElement.closest(BREAK);
    if (from && home !== from && text && !text.endsWith(' ')) { text += ' '; at.push(null); }
    from = home;
    for (let i = 0; i < n.data.length; i++) {
      const sp = /\s/.test(n.data[i]);
      if (sp && (!text || text.endsWith(' '))) continue;
      text += sp ? ' ' : n.data[i];
      at.push([n, i]);
    }
  }
  const end = text.trimEnd().length;
  return { text: text.slice(0, end), at: at.slice(0, end) };
}

/** فقرات الباب بترتيبها، ولكل منها قسمها (keys بترتيب العناوين) */
export function blocksOf(root, keys = []) {
  const out = [];
  let h = -1;
  for (const el of root.querySelectorAll(`:scope > h3, ${BLOCKS}`)) {
    if (el.tagName === 'H3') { h += 1; continue; }
    if (el.parentElement.closest(BLOCKS) && root.contains(el.parentElement.closest(BLOCKS))) continue;
    const { text } = textMap(el);
    if (text) out.push({ el, text, section: h >= 0 ? keys[h] || '' : '', hash: hashOf(text) });
  }
  return out;
}
/** الفقرة التي تحت عنصر الصفحة */
export const blockAt = (blocks, node) => blocks.find((b) => b.el === node || b.el.contains(node)) || null;

/** حدود الكلمات في النص */
export function wordsOf(text) {
  const out = [];
  for (const m of text.matchAll(/\S+/g)) out.push([m.index, m.index + m[0].length]);
  return out;
}

/** موضع مقطع من فقرته، من الكلمة from إلى to (وبلا حدود: الفقرة كلها)، بحد أقصى ينتهي عند كلمة */
export function anchorOf(block, from = 0, to = block.text.length) {
  let end = to;
  if (end - from > QUOTE_MAX) { const cut = block.text.lastIndexOf(' ', from + QUOTE_MAX); end = cut > from ? cut : from + QUOTE_MAX; }
  return { section: block.section, hash: block.hash, quote: block.text.slice(from, end), prefix: block.text.slice(Math.max(0, from - EDGE), from).trim(), suffix: block.text.slice(end, end + EDGE).trim() };
}

// النص المكرر في الفقرة يُميَّز بما قبله وبعده
function spotIn(text, a) {
  let best = -1, score = -1;
  for (let i = text.indexOf(a.quote); i >= 0; i = text.indexOf(a.quote, i + 1)) {
    const s = (a.prefix && text.slice(0, i).trimEnd().endsWith(a.prefix) ? 2 : 0) + (a.suffix && text.slice(i + a.quote.length).trimStart().startsWith(a.suffix) ? 1 : 0);
    if (s > score) { best = i; score = s; }
  }
  return best;
}
/** أين المقطع الآن؟ @returns {{ block: any, from: number, to: number } | null} */
export function findAnchor(blocks, a) {
  const tries = [
    (b) => b.hash === a.hash && b.section === a.section, (b) => b.hash === a.hash,
    // المقطع القصير يتكرر في غير موضعه، فلا يُلحق بفقرة لم تعد هي
    ...(a.quote.length >= 12 ? [(b) => b.section === a.section, () => true] : []),
  ];
  for (const ok of tries) for (const block of blocks) {
    if (!ok(block)) continue;
    const from = spotIn(block.text, a);
    if (from >= 0) return { block, from, to: from + a.quote.length };
  }
  return null;
}
export const sameSpot = (a, b) => !!a && !!b && a.hash === b.hash && a.section === b.section && a.quote === b.quote && a.prefix === b.prefix;

/** يلفّ المقطع بوسم لا يغيّر سطرًا. @returns {HTMLElement[]} */
export function wrap(el, from, to, cls, id) {
  const { at } = textMap(el);
  const runs = [];
  for (let i = from; i < to; i++) {
    if (!at[i]) continue;
    const [n, o] = at[i], last = runs[runs.length - 1];
    if (last?.n === n) last.b = o + 1; else runs.push({ n, a: o, b: o + 1 });
  }
  return runs.map(({ n, a, b }) => {
    const r = el.ownerDocument.createRange();
    r.setStart(n, a); r.setEnd(n, b);
    const s = el.ownerDocument.createElement('span');
    s.className = cls;
    if (id) s.dataset.bn = id;
    r.surroundContents(s);
    return s;
  });
}
/** يزيل الوسوم ويعيد النص كما كان */
export function unwrap(root, sel) {
  for (const s of [...root.querySelectorAll(sel)]) {
    const p = s.parentNode;
    if (s.classList.contains('bn-i')) { s.remove(); continue; }
    s.replaceWith(...s.childNodes);
    p.normalize();
  }
}

/** مواضع كلمات الفقرة على الشاشة، لاختيار جزء منها بالسحب */
export function wordRects(el) {
  const { text, at } = textMap(el);
  return wordsOf(text).map(([a, b]) => {
    const r = el.ownerDocument.createRange();
    const s = at[a], e = at[b - 1];
    r.setStart(s[0], s[1]); r.setEnd(e[0], e[1] + 1);
    return { a, b, rects: [...r.getClientRects()] };
  });
}
/** أقرب كلمة إلى نقطة: سطرها أولًا ثم بُعدها الأفقي */
export function wordAt(words, x, y) {
  let best = 0, score = Infinity;
  words.forEach((w, i) => w.rects.forEach((r) => {
    const s = Math.max(r.top - y, y - r.bottom, 0) * 1000 + Math.max(r.left - x, x - r.right, 0);
    if (s < score) { score = s; best = i; }
  }));
  return best;
}
