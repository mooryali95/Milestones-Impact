// ملاحظة الإعادة السابقة بجانب بطاقة أُعيد تسليمها (prevNoteOf في advisor.ts، اعتمده المالك 2026-12-13): في لوحة القرار وفي ملف المشارك.
// الملاحظة من الصف نفسه، فإعادة التسليم تكتب الإجابات والحالة وحدها. النسخة السابقة من الإجابات لا تُحفظ، فلا «ما تغيّر» بلا ترحيل،
// ويُقال ذلك في سطر صغير
import React from 'react';
import { XP_PREV_NOTE_AR } from '../../../supabase/functions/leaders-api/labels.js';

// الطابع الزمني بيومه في توقيت الرياض لا توقيت الجهاز (N12)
const day = (d) => (d ? new Date(d).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Riyadh' }) : '');

export default function PrevNote({ p }) {
  if (!p?.note) return null;
  return (
    <div className="xpp-prev small" role="note" data-testid="xp-prev-note">
      <b>{XP_PREV_NOTE_AR.title}</b>
      <p><span className="muted">{p.mine ? XP_PREV_NOTE_AR.mine(day(p.at)) : XP_PREV_NOTE_AR.other(day(p.at))}: </span>{p.note}</p>
      <p className="muted">{XP_PREV_NOTE_AR.noDiff}</p>
    </div>
  );
}
