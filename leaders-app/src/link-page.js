// صفحات الروابط والطلب المفتوح (تأكيد الأثر، وتأييد الراعي، وعرض الخدمة، وانضمام الخبير) على الهاتف: بلا بطاقات، والقرار ثابت أسفل الشاشة.
// الشكل نفسه الذي في «خطوة واحدة» (step.jsx)، وما يخص هذه الصفحات في link-pages.css. الحاسوب كما هو.
import './calm.css';
import './link-pages.css';
import { usePhone } from './xp-sheet.js';

/** [على الهاتف؟، صنف الصفحة]: page('page narrow') يضيف شكل الهاتف حين يلزم */
export function useLinkPage() {
  const phone = usePhone();
  return [phone, (cls) => (phone ? `${cls} stp lp` : cls)];
}
