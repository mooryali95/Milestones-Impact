// طبقات الهاتف السفلية للمشارك (تدقيق 2026-12-18): شريط لاصق أساسي واحد لكل شاشة، والاستشارة داخله لا حبة عائمة فوقه.
// القاعدة نفسها في styles.css (كتلة الهاتف)، وهنا صيغتها القابلة للاختبار وخطاف ضيق الشاشة لما لا يُقال بـCSS.
import { useEffect, useState } from 'react';

export const PHONE_QUERY = '(max-width: 759px)';

/**
 * أي مدخل للاستشارة يظهر في الشاشة: «bar» داخل الشريط اللاصق، أو «fab» الحبة العائمة، أو «none».
 * @param {{ phone: boolean, nextBar?: boolean, spTop?: boolean, consult?: boolean }} s
 */
export function consultEntry({ phone, nextBar = false, spTop = false, consult = true }) {
  if (!consult) return 'none';
  if (!phone) return 'fab';
  return nextBar || spTop ? 'bar' : 'fab';
}

/** مقدار ما يُترك أسفل الصفحة للتمرير (scroll-padding-bottom): شريط التنقل ثم الشريط اللاصق إن كان، بلا حبة حين يختفي */
export function bottomRoom({ tabbar = 0, bar = 0, fab = 0, gap = 16 }) {
  return tabbar + bar + (bar ? 0 : fab) + gap;
}

export function usePhone() {
  const get = () => { try { return typeof matchMedia === 'function' && matchMedia(PHONE_QUERY).matches; } catch { return false; } };
  const [phone, setPhone] = useState(get);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return undefined;
    const m = matchMedia(PHONE_QUERY);
    const on = () => setPhone(m.matches);
    m.addEventListener?.('change', on);
    return () => m.removeEventListener?.('change', on);
  }, []);
  return phone;
}
