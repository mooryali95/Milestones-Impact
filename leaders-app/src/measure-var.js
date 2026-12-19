// مصدر واحد لارتفاع شريط ثابت (تدقيق الهاتف، الجولة 2): --next-bar-h كان 76px ثابتًا والشريط المرسوم 90px، فقصرت حشوة التمرير
// وموضع الحبة 14px. الشريط يكتب ارتفاعه الفعلي في المتغير نفسه على الجذر، وبغيابه تعود القيمة الاحتياطية في styles.css
import { useCallback, useRef } from 'react';

export function writeVar(root, name, px) {
  if (!root?.style) return;
  if (px > 0) root.style.setProperty(name, `${Math.round(px)}px`);
  else root.style.removeProperty(name);
}

export function useMeasuredVar(name) {
  const ro = useRef(null);
  return useCallback((el) => {
    const root = typeof document !== 'undefined' ? document.documentElement : null;
    ro.current?.disconnect();
    ro.current = null;
    if (!el) { writeVar(root, name, 0); return; }
    const put = () => writeVar(root, name, el.getBoundingClientRect().height);
    put();
    if (typeof ResizeObserver === 'function') { ro.current = new ResizeObserver(put); ro.current.observe(el); }
  }, [name]);
}
