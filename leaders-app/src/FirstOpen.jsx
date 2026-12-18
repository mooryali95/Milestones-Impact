// بطاقة أول فتح لشاشة (الكتاب، القاعة، المبادرة): ثلاث جمل وزر «فهمت»، تُغلق مرة واحدة بالمخزن المحلي
// (راحة عرض لا حالة رحلة، كبطاقة الترحيب). لا جولة فقاعات: بطاقة واحدة لكل شاشة.
// ظهورها بقرار واحد (tipVisible في guide.js): «مختصر» يخفيها، وتتقاعد بتقدم المشارك. وبعد إغلاقها أو تقاعدها
// يبقى محتواها نفسه في رابط مطوي «كيف تعمل هذه الصفحة؟»
// guide (اختياري، { href, label }): رابط دليل PDF للصفحة، سطر واحد ظاهر في الحالتين: داخل البطاقة المفتوحة، وبجوار سطر الطي
// فيراه المشارك بلا فتح الطي. يفتح في تبويب جديد فلا يخرج المشارك من صفحته. بلا guide تُعرض الشاشة كما كانت حرفيًا (الكتاب والقاعة).
import React, { useState } from 'react';
import Ico from './Ico.jsx';
import { firstOpenSeen } from './api.js';
import { readGuidancePref, tipVisible } from './guide.js';
import { CAPSTONE_HELP_TITLE } from './labels.js';

// children (اختياري): شروح أخرى للصفحة تُضم إلى الطي الواحد نفسه بدل طيات منفصلة (صفحة الوثيقة على الهاتف)
export default function FirstOpen({ id, title, lines, icon = 'bulb', me = null, guide = null, children = null }) {
  const store = firstOpenSeen(id);
  const [open, setOpen] = useState(() => !store.get());
  const list = <ol className="small">{lines.map((l) => <li key={l}>{l}</li>)}</ol>;
  const link = guide?.href ? (
    <a className="link small first-open-guide" href={guide.href} target="_blank" rel="noopener" data-first-open-guide={id}>
      <span className="ico" aria-hidden="true"><Ico name="doc" /></span> {guide.label} <span className="chip">PDF</span>
      {/* التبويب الجديد يُعلَن لقارئ الشاشة، فلا ينتقل تركيزه إلى ملف PDF بلا تنبيه وهو لا يدري أن صفحته ما زالت مفتوحة خلفه */}
      <span className="sr-only"> (يفتح في تبويب جديد)</span>
    </a>
  ) : null;
  if (!open || !tipVisible(id, me, readGuidancePref())) {
    const fold = (
      <details className="first-open-fold small" data-first-open-fold={id}>
        <summary>{CAPSTONE_HELP_TITLE}</summary>
        <b>{title}</b>
        {list}
        {children}
      </details>
    );
    // الرابط شقيق للطي لا داخله: ما بداخل details يختفي وهو مغلق، ورابط داخل summary يربك قارئ الشاشة
    return link ? <div className="first-open-row">{fold}{link}</div> : fold;
  }
  const banner = (
    <div className="banner mist first-open" role="note">
      <div className="grow">
        <b><span className="ico" aria-hidden="true"><Ico name={icon} /></span> {title}</b>
        {list}
        {link}
      </div>
      <button type="button" className="btn ghost sm" onClick={() => { store.set(true); setOpen(false); }}>فهمت</button>
    </div>
  );
  if (!children) return banner;
  return <>{banner}<details className="first-open-fold small" data-first-open-fold={id}><summary>{CAPSTONE_HELP_TITLE}</summary>{children}</details></>;
}
