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
/** يطبّق الإزاحة الأفقية والانقلاب الرأسي على عنصر مرسوم. يُستدعى بعد فتح القائمة */
export function keepInView(el, win = globalThis.window, anchor = el?.parentElement) {
  if (!el || !win) return 0;
  el.style.transform = '';
  el.style.top = ''; el.style.bottom = ''; el.style.maxHeight = ''; el.style.overflowY = '';
  const rect = el.getBoundingClientRect();
  const dx = shiftInto(rect, win.innerWidth);
  if (dx) el.style.transform = `translateX(${Math.round(dx)}px)`;
  const a = anchor?.getBoundingClientRect?.();
  if (a && win.innerHeight) {
    const v = flipPlan(rect, a.top, win.innerHeight);
    if (v.up) { el.style.top = 'auto'; el.style.bottom = 'calc(100% + 4px)'; }
    if (v.max != null) { el.style.maxHeight = `${v.max}px`; el.style.overflowY = 'auto'; }
  }
  return dx;
}
