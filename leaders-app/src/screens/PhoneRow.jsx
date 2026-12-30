// ما يُطوى في «صندوقك» على الهاتف وحده: شجرة واحدة للهاتف والحاسوب، فتدوير الجهاز لا يعيد تركيب قسم ولا يضيع ما كُتب فيه.
// الأنماط في xp-stage.css (.xi-row)، والسطر نفسه من step.jsx
import React, { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Row } from '../step.jsx';
import { usePhone } from '../xp-sheet.js';

/** سطر بقيمته يُفتح في مكانه على الهاتف، وعلى الحاسوب القسم كما هو بلا سطر ولا طي.
 *  titleId: معرّف العنوان الذي يسمي القسم، يحمله السطر على الهاتف ويحمله عنوان القسم على الحاسوب. open: يفتحه ابتداءً حتى يختار المستخدم */
export function PhoneRow({ id, title, titleId, value = null, open = false, children, ...rest }) {
  const phone = usePhone();
  const [picked, setPicked] = useState(null);
  const shown = !phone || (picked ?? !!open);
  // ما فتحه المستخدم أو أغلقه بيده (أو فتحه jumpTo): ما خالف المطلوب وحده، فلا يُحسب التبدل من تدوير الجهاز اختيارًا
  const onToggle = (e) => { if (e.target === e.currentTarget && phone && e.currentTarget.open !== shown) setPicked(e.currentTarget.open); };
  return <Row id={id} className="stp-row xi-row" title={<span id={phone ? titleId : undefined}>{title}</span>} value={value} open={shown} onToggle={onToggle} {...rest}>{children}</Row>;
}

/** سطر الهاتف حيث لا قسم يقابله على الحاسوب */
export const PlainRow = (p) => <Row className="stp-row xi-row" {...p} />;

/** قسم يُعرض في موضع آخر من الصفحة (to) بلا إعادة تركيبه: صندوقه عنصر واحد يُنقل، فيبقى ما فُتح وكُتب. بلا to فهو في مكانه */
export function Moved({ to = null, children }) {
  const here = useRef(null);
  const [box] = useState(() => { const el = document.createElement('div'); el.className = 'xi-moved'; return el; });
  useLayoutEffect(() => { (to || here.current)?.append(box); }, [to, box]);
  return <><div className="xi-moved" ref={here} />{createPortal(children, box)}</>;
}
