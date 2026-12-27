// ════════════════════════════════════════════════════════════════
// ارتفاع معاينة الرسالة تقديرًا من نص قالبها
// ════════════════════════════════════════════════════════════════
// إطار المعاينة معزول كليًا (sandbox بلا same-origin ولا سكربتات)، فلا يُقاس ما بداخله. والقوالب كلها جداول بأنماط مضمّنة،
// فيُجمع ارتفاعها من حشوها وأسطرها. يُقرأ النص بـDOMParser وثيقةً خاملة لا تدخل الصفحة. وإن قصر التقدير بقي التمرير داخل الإطار.
const px = (v) => parseFloat(v) || 0;
const BLOCK = /^(TABLE|TBODY|THEAD|TR|TD|TH|DIV|P|H1|H2|H3|H4|UL|OL|LI|BLOCKQUOTE)$/;
const CHAR = 0.56; // متوسط عرض الحرف من حجم الخط
const SPARE = 36; // فرق خطوط الأجهزة

function tall(el, width, font, line) {
  const s = el.style;
  if (s.display === 'none') return 0;
  const f = px(s.fontSize) || font;
  const l = px(s.lineHeight) ? px(s.lineHeight) / (/px$/.test(s.lineHeight) ? f : 1) : line;
  const inner = Math.max(40, Math.min(width, px(s.maxWidth) || width) - px(s.paddingLeft) - px(s.paddingRight));
  if (el.tagName === 'TR') {
    // الخلايا تقتسم العرض بطول نصها، وارتفاع الصف ارتفاع أطولها
    const cells = [...el.children], len = cells.map((c) => Math.max(4, c.textContent.trim().length)), all = len.reduce((a, b) => a + b, 0);
    return Math.max(0, ...cells.map((c, i) => tall(c, cells.length < 2 ? inner : inner * Math.min(0.75, Math.max(0.25, len[i] / all)), f, l)));
  }
  let h = px(s.paddingTop) + px(s.paddingBottom) + px(s.marginTop) + px(s.marginBottom);
  let chars = 0;
  const wrap = () => { h += Math.ceil((chars * f * CHAR) / inner) * f * l; chars = 0; };
  const walk = (n) => {
    if (n.nodeType === 3) chars += n.data.replace(/\s+/g, ' ').replace(/^ $/, '').length;
    if (n.nodeType !== 1) return;
    if (n.tagName === 'BR') wrap();
    else if (BLOCK.test(n.tagName) || n.style.display === 'inline-block') { wrap(); h += tall(n, inner, f, l); }
    else [...n.childNodes].forEach(walk);
  };
  [...el.childNodes].forEach(walk);
  wrap();
  return h;
}

/** ارتفاع الرسالة بالبكسل على عرض معلوم، مع زيادة قليلة */
export function letterHeight(html, width) {
  const { body } = new DOMParser().parseFromString(String(html || ''), 'text/html');
  return Math.round(tall(body, width, 16, 1.4)) + SPARE;
}
