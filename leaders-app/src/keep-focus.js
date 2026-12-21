// التركيز بعد إجراء يستبدل زره أو يعطّله (سد فجوة لوحة المفاتيح وقارئ الشاشة في بوابة الجهة): كان يسقط إلى الصفحة فيضيع الموضع.
// arm() عند بدء الإجراء، وحين يتغير ما يُراقَب (deps) يُنقل التركيز إلى ref إن كان قد سقط فعلًا. من نقل تركيزه بنفسه لا يُسحب منه
import { useEffect, useRef } from 'react';

export const focusLost = () => { const a = document.activeElement; return !a || a === document.body || !a.isConnected || !!a.disabled; };
/** يعيد التركيز إلى عنصر إن سقط، ويقول هل فعل @param {HTMLElement | null | undefined} el */
export function restoreFocus(el) {
  if (!el?.isConnected || !focusLost()) return false;
  el.focus({ preventScroll: true });
  return document.activeElement === el;
}
/** @param {unknown[]} deps @returns {[React.MutableRefObject<any>, () => void]} */
export function useKeepFocus(deps) {
  const ref = useRef(null);
  const armed = useRef(false);
  useEffect(() => { if (armed.current && ref.current && restoreFocus(ref.current)) armed.current = false; }, deps);
  return [ref, () => { armed.current = true; }];
}
