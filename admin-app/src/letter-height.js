// ════════════════════════════════════════════════════════════════
// ارتفاع معاينة الرسالة
// ════════════════════════════════════════════════════════════════
// إطار المعاينة معزول كليًا (sandbox بلا same-origin ولا سكربتات)، فلا يُقاس ما بداخله. فيُقاس مخطط الرسالة خارجه:
// عناصر جديدة بنصها ومقاساتها وحدها، بلا روابط ولا صور ولا سمات ولا سكربتات، تُرسم مخفية وتُزال قبل أن ترسم الشاشة.
// والقوالب كلها أنماط مضمّنة بلا <style>. وإن اختلف خط الجهاز بقي التمرير داخل الإطار.
const TAGS = /^(TABLE|TBODY|THEAD|TR|TD|TH|DIV|P|H1|H2|H3|H4|UL|OL|LI|BLOCKQUOTE|SPAN|B|STRONG|EM|I|BDI|A|BR)$/;
const DROP = /^(SCRIPT|STYLE|TITLE|NOSCRIPT|TEMPLATE|IFRAME|OBJECT|EMBED|SVG)$/i;
const SIZES = ['display', 'width', 'max-width', 'height', 'max-height', 'overflow', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
  'border-top-width', 'border-top-style', 'border-right-width', 'border-right-style', 'border-bottom-width', 'border-bottom-style', 'border-left-width', 'border-left-style',
  'font-size', 'font-weight', 'line-height', 'letter-spacing', 'text-transform', 'white-space', 'word-break', 'overflow-wrap', 'vertical-align', 'direction'];
// خط اللوحة محمّل فيها لا داخل الإطار، فلو قيس به لاختلفت الأسطر
const PAGE_FONT = /["']?Noto Kufi Arabic["']?\s*,?\s*/g;
const SPARE = 16;

/** مخطط العنصر: نصه ومقاساته وحدها */
export function outline(el) {
  const out = document.createElement(TAGS.test(el.tagName) ? el.tagName : el.tagName === 'BODY' ? 'div' : 'span');
  for (const k of SIZES) { const v = el.style.getPropertyValue(k); if (v) out.style.setProperty(k, v); }
  const font = el.style.fontFamily.replace(PAGE_FONT, '');
  if (font) out.style.fontFamily = font;
  if (el.tagName === 'TABLE') for (const k of ['width', 'cellpadding', 'cellspacing']) if (/^\d+%?$/.test(el.getAttribute(k) || '')) out.setAttribute(k, el.getAttribute(k));
  for (const n of el.childNodes) {
    if (n.nodeType === 3) out.append(n.data);
    else if (n.nodeType === 1 && !DROP.test(n.tagName)) out.append(outline(n));
  }
  return out;
}

/** ارتفاع الرسالة بالبكسل على عرض معلوم، أو 0 حين لا يُقاس */
export function letterHeight(html, width) {
  if (!html || !(width > 0)) return 0;
  const { body } = new DOMParser().parseFromString(String(html), 'text/html');
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  // ظل معزول، فلا تمسه أنماط اللوحة
  host.style.cssText = `all:initial;position:fixed;top:0;left:0;width:${width}px;visibility:hidden;pointer-events:none;direction:${body.parentElement.dir === 'rtl' ? 'rtl' : 'ltr'}`;
  const sheet = outline(body);
  sheet.style.display = 'flow-root'; // هامش أول فقرة وآخرها من الطول
  host.attachShadow({ mode: 'closed' }).append(sheet);
  document.body.append(host);
  const h = sheet.offsetHeight;
  host.remove();
  return h ? Math.ceil(h) + SPARE : 0;
}
