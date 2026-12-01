// قائمة منبثقة تبقى داخل الشاشة (قرار المالك 2026-11-23: قائمة «⋯» خرجت عن حافة الهاتف).
// بعد الرسم: إن تجاوزت حافة النافذة تُزاح أفقيًا بقدر التجاوز وهامش 8px، ولا تتجاوز عرض الشاشة. منطق خالص للحساب
export const EDGE = 8;
/** الإزاحة الأفقية اللازمة لمستطيل { left, right } داخل نافذة بعرض vw (موجبة لليمين) */
export function shiftInto({ left, right }, vw, edge = EDGE) {
  if (right - left > vw - 2 * edge) return edge - left; // أعرض من الشاشة: يبدأ من الهامش، والعرض يقيده CSS
  if (left < edge) return edge - left;
  if (right > vw - edge) return vw - edge - right;
  return 0;
}
/**
 * الاتجاه الرأسي (قرار المالك 2026-11-30: قائمة صف في أسفل الجدول انفتحت خارج الشاشة): إن تجاوزت القائمة أسفل النافذة
 * تنقلب فوق زرها متى كان فوقه متسع أكبر، وإلا تبقى تحته بارتفاع أقصى يحفظها داخل الشاشة وتمرر داخلها.
 * rect مستطيل القائمة مفتوحة تحت زرها، وanchorTop أعلى الزر. يعيد { up, max } وmax ارتفاع أقصى أو null
 */
export function flipPlan({ top, bottom }, anchorTop, vh, edge = EDGE, gap = 4) {
  if (bottom <= vh - edge) return { up: false, max: null };
  const h = bottom - top;
  const above = anchorTop - gap - edge;
  const below = vh - edge - top;
  if (above >= h) return { up: true, max: null };
  if (above > below) return { up: true, max: Math.max(0, Math.floor(above)) };
  return { up: false, max: Math.max(0, Math.floor(below)) };
}
/** أعلى أقرب سلف يتمرر (جدول بتمرير أفقي)، أو null. overflow:hidden/clip لا يتمرر، فلا يُعد هنا؛ ولهذا القوائم في الطبقة الثابتة افتراضًا */
function clipTop(el, win) {
  for (let p = el.parentElement; p && p !== win.document?.body; p = p.parentElement) {
    const o = win.getComputedStyle?.(p);
    if (o && ['auto', 'scroll'].some((v) => o.overflowY === v || o.overflowX === v)) return p.getBoundingClientRect().top;
  }
  return null;
}
/** يطبّق الإزاحة الأفقية والانقلاب الرأسي على عنصر مرسوم. يُستدعى بعد فتح القائمة */
export function keepInView(el, win = globalThis.window, anchor = el?.parentElement) {
  if (!el || !win) return 0;
  el.style.transform = '';
  // طبقة ثابتة (MoreMenu layer) تحسب موضعها الرأسي بنفسها: إزاحة أفقية وحدها
  if (el.style.position === 'fixed') {
    const fx = shiftInto(el.getBoundingClientRect(), win.innerWidth);
    if (fx) el.style.transform = `translateX(${Math.round(fx)}px)`;
    return fx;
  }
  el.style.top = ''; el.style.bottom = ''; el.style.maxHeight = ''; el.style.overflowY = '';
  const rect = el.getBoundingClientRect();
  const dx = shiftInto(rect, win.innerWidth);
  if (dx) el.style.transform = `translateX(${Math.round(dx)}px)`;
  const a = anchor?.getBoundingClientRect?.();
  if (a && win.innerHeight) {
    let v = flipPlan(rect, a.top, win.innerHeight);
    // داخل إطار يقص: تنقلب فوق زرها إن اتسع لها الإطار، وإلا تبقى تحته بلا تقييد فيتمرر الإطار إليها (لا تُقص فوقه)
    const ct = clipTop(el, win);
    if (ct != null && (v.up || v.max != null)) v = a.top - 4 - Math.max(ct, 0) >= rect.bottom - rect.top ? { up: true, max: null } : { up: false, max: null };
    if (v.up) { el.style.top = 'auto'; el.style.bottom = 'calc(100% + 4px)'; }
    if (v.max != null) { el.style.maxHeight = `${v.max}px`; el.style.overflowY = 'auto'; }
  }
  return dx;
}
/**
 * موضع قائمة الطبقة الثابتة (position:fixed على body) من مستطيل زرها (قرار المالك 2026-12-01: قائمة «إجراءات» في بطاقة الجهة قصّها إطار البطاقة).
 * تحت الزر، وإن ضاق ما تحته (أقل من 240px) واتسع ما فوقه أكثر فوقه، بارتفاع أقصى لا يخرج عن الشاشة.
 * أفقيًا تُحاذى نهاية القائمة المنطقية نهاية الزر كما في رسمها داخل السلف (inset-inline-end:0): في RTL يسارها على يساره، وفي LTR يمينها على يمينه.
 */
export function anchorPlan(r, vw, vh, rtl = true, edge = EDGE, gap = 4) {
  const below = Math.max(0, Math.floor(vh - r.bottom - gap - edge));
  const above = Math.max(0, Math.floor(r.top - gap - edge));
  const v = below < 240 && above > below ? { bottom: vh - r.top + gap, max: above } : { top: r.bottom + gap, max: below };
  return rtl ? { ...v, left: Math.max(edge, r.left) } : { ...v, right: Math.max(edge, vw - r.right) };
}
