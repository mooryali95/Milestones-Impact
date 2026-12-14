// ملاحظة الإعادة السابقة بجانب بطاقة أُعيد تسليمها (prevNoteOf في advisor.ts، اعتمده المالك 2026-12-13): في لوحة القرار وفي ملف المشارك.
// الملاحظة من الصف نفسه، فإعادة التسليم تكتب الإجابات والحالة وحدها. ومعها «ما تغيّر منذ الإعادة» (p.changes من cardChangesOf) حين
// حُفظت النسخة المعادة (20261214090000)، بمكوّن المقارنة نفسه في الوثيقة (FieldDiff). بلاها سطر «لا تُحفظ» كما كان
import React from 'react';
import { XP_PREV_NOTE_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { valueText } from '../../../supabase/functions/leaders-api/capstone-versions.js';
import FieldDiff from '../../../shared/ui/FieldDiff.jsx';

// الطابع الزمني بيومه في توقيت الرياض لا توقيت الجهاز (N12)
const day = (d) => (d ? new Date(d).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Riyadh' }) : '');

export default function PrevNote({ p }) {
  if (!p?.note) return null;
  const ch = p.changes;
  return (
    <div className="xpp-prev small" role="note" data-testid="xp-prev-note">
      <b>{XP_PREV_NOTE_AR.title}</b>
      <p><span className="muted">{p.mine ? XP_PREV_NOTE_AR.mine(day(p.at)) : XP_PREV_NOTE_AR.other(day(p.at))}: </span>{p.note}</p>
      {ch ? (
        <div className="stack" style={{ gap: 4 }} data-testid="xp-prev-changes" aria-label={XP_PREV_NOTE_AR.changes}>
          <b>{XP_PREV_NOTE_AR.changes}</b>
          {!ch.fields?.length ? <p className="muted">{XP_PREV_NOTE_AR.noChange}</p> : ch.fields.map((f) => (
            <div key={f.key}>
              <span className="muted">{f.label}</span>
              <FieldDiff before={valueText(f.before)} after={valueText(f.after)} />
            </div>
          ))}
        </div>
      ) : <p className="muted">{XP_PREV_NOTE_AR.noDiff}</p>}
    </div>
  );
}
