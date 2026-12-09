// مفاتيح الأسهم لمجموعات role="radio" (نمط ARIA لمجموعة الاختيار): السهمان ينقلان الاختيار والتركيز معًا، وHome وEnd للطرفين،
// والمجموعة محطة Tab واحدة (tabindex متنقل). في RTL السهم الأيسر هو «التالي» لأن الترتيب المرئي يتبع اتجاه القراءة.
// لوحة الخبير (تصور لوحة الخبير، المرحلة 1، العلة 8): كانت المجموعات بلا مفاتيح أسهم.

/** موضع الاختيار بعد ضغطة مفتاح، أو null لمفتاح لا يخص المجموعة */
export function radioKeyIndex(key, i, n, rtl = true) {
  if (!(n > 0)) return null;
  const cur = i >= 0 && i < n ? i : 0;
  if (key === (rtl ? 'ArrowLeft' : 'ArrowRight') || key === 'ArrowDown') return (cur + 1) % n;
  if (key === (rtl ? 'ArrowRight' : 'ArrowLeft') || key === 'ArrowUp') return (cur - 1 + n) % n;
  if (key === 'Home') return 0;
  if (key === 'End') return n - 1;
  return null;
}

/** tabindex المتنقل: المختار وحده في ترتيب Tab، والأول إن لم يُختر شيء */
export const rovingTab = (values, current, v) => (v === current || (!values.includes(current) && v === values[0]) ? 0 : -1);

/**
 * معالج onKeyDown لأزرار المجموعة: يختار القيمة الجديدة وينقل التركيز إلى زرها.
 * @param {any[]} values قيم الأزرار بترتيبها في الصفحة
 * @param {any} current القيمة المختارة الآن
 * @param {(v: any) => void} set
 * @param {{ rtl?: boolean }} [opts] rtl: false لمجموعة اتجاهها ltr (نجوم التقييم)
 */
export function radioKeys(values, current, set, { rtl = true } = {}) {
  return (e) => {
    const n = radioKeyIndex(e.key, values.indexOf(current), values.length, rtl);
    if (n == null) return;
    e.preventDefault();
    set(values[n]);
    const group = e.currentTarget?.closest?.('[role="radiogroup"]');
    group?.querySelectorAll('[role="radio"]')[n]?.focus();
  };
}
