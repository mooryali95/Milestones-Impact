// ════════════════════════════════════════════════════════════════
// «برعاية جهتك»: يعرف المشارك المرعي قيمة ما يحصل عليه ومن يقدّمه
// ════════════════════════════════════════════════════════════════
// المصدر me.access.sponsor (payments.access في الخادم). سطر واحد: السعر مشطوب بجانب «مغطاة».
import React from 'react';
import { moneyAr } from './money.js';

export default function SponsorNote({ access }) {
  const s = access?.sponsor;
  if (!s) return null;
  return (
    <p className="sponsor-note" role="note">
      برعاية <b>{s.name}</b>. {s.value_cents
        ? <>قيمة رحلتك <s dir="ltr">{moneyAr(s.value_cents, access.prices?.currency)}</s> مغطاة بالكامل من جهتك.</>
        : 'رحلتك مغطاة بالكامل من جهتك: القياس المبدئي وإكمال البرنامج.'}
    </p>
  );
}
