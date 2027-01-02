// ════════════════════════════════════════════════════════════════
// شريط القرار: أزرار لوحة القرار في موضعها تحت النموذج، أو في الشريط الثابت أسفل الطابور حين تُفتح اللوحة داخله
// ════════════════════════════════════════════════════════════════
// اللوحة واحدة في صفحتها وفي الطابور (Review.jsx)، فأزرارها وشروطها وتأكيدها كما هي، ويتغير موضعها وحده.
import React, { createContext, useCallback, useContext, useRef } from 'react';
import { createPortal } from 'react-dom';

// بلا طابور: undefined. في الطابور: عنصر الشريط، وnull حتى يُرسم
const Bar = createContext(undefined);
export const DecisionBar = Bar.Provider;
export const useInQueue = () => useContext(Bar) !== undefined;

/** أزرار القرار وما يقال بجوارها @param {{ className?: string, children: any }} p */
export function Acts({ className, children }) {
  const slot = useContext(Bar);
  if (slot === undefined) return <div className={className}>{children}</div>;
  return slot ? createPortal(children, slot) : null;
}

/** شريط ثابت في الأسفل: ارتفاعه كما هو فعلًا (يلتف ويحمل السبب)، فلا تغطيه رسالة ولا يغطي آخر الصفحة */
export function useDockHeight() {
  const ro = useRef(null);
  return useCallback((el) => {
    const root = document.documentElement;
    ro.current?.disconnect(); ro.current = null;
    if (!el || typeof ResizeObserver === 'undefined') { root.style.removeProperty('--dock-h'); return; }
    ro.current = new ResizeObserver(() => root.style.setProperty('--dock-h', `${Math.ceil(el.getBoundingClientRect().height)}px`));
    ro.current.observe(el);
  }, []);
}
