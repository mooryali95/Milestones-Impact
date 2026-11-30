// بطاقة أول فتح لشاشة (الكتاب، القاعة، المبادرة): ثلاث جمل وزر «فهمت»، تُغلق مرة واحدة بالمخزن المحلي
// (راحة عرض لا حالة رحلة، كبطاقة الترحيب). لا جولة فقاعات: بطاقة واحدة لكل شاشة.
// ظهورها بقرار واحد (tipVisible في guide.js): «مختصر» يخفيها، وتتقاعد بتقدم المشارك. وبعد إغلاقها أو تقاعدها
// يبقى محتواها نفسه في رابط مطوي «كيف تعمل هذه الصفحة؟»
import React, { useState } from 'react';
import Ico from './Ico.jsx';
import { firstOpenSeen } from './api.js';
import { readGuidancePref, tipVisible } from './guide.js';

export default function FirstOpen({ id, title, lines, icon = 'bulb', me = null }) {
  const store = firstOpenSeen(id);
  const [open, setOpen] = useState(() => !store.get());
  const list = <ol className="small">{lines.map((l) => <li key={l}>{l}</li>)}</ol>;
  if (!open || !tipVisible(id, me, readGuidancePref())) {
    return (
      <details className="first-open-fold small" data-first-open-fold={id}>
        <summary>كيف تعمل هذه الصفحة؟</summary>
        <b>{title}</b>
        {list}
      </details>
    );
  }
  return (
    <div className="banner mist first-open" role="note">
      <div className="grow">
        <b><span className="ico" aria-hidden="true"><Ico name={icon} /></span> {title}</b>
        {list}
      </div>
      <button type="button" className="btn ghost sm" onClick={() => { store.set(true); setOpen(false); }}>فهمت</button>
    </div>
  );
}
