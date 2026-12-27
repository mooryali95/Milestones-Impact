// أيام المشارك التي تنتظر تسجيل الحضور، وطلب مراجعتها من فريق البرنامج (attendance-care.ts). لا يسجّل المشارك حضوره من هنا
import React, { useEffect, useState } from 'react';
import '../attendance-hold.css';
import { call } from '../api.js';
import { fmtDate } from '../journey-copy.js';
import { ASK_AR, askedAr, holdDays } from '../attendance-hold.js';

export default function AttendanceHold({ hold, asked: first, quiet = false, setToast }) {
  const [asked, setAsked] = useState(first || null);
  const [busy, setBusy] = useState('');
  useEffect(() => { setAsked(first || null); }, [first]);
  const send = async (kind) => {
    setBusy(kind);
    const r = await call('workshop.ask', { kind });
    setBusy('');
    if (!r.success) return setToast(r.message);
    return setAsked(r.attendance?.asked || null);
  };
  const days = holdDays(hold);
  const link = (kind, label) => <button type="button" className="att-hold-ask" disabled={!!busy} onClick={() => send(kind)}>{label}</button>;
  return (
    <section className="att-hold" data-testid="attendance-hold" aria-label="أيام تدريبك">
      {days.length > 0 && (
        <ul>
          {days.map((d) => (
            <li key={d.id} className={d.done ? 'done' : undefined}>
              <span><b>{d.title}</b>{d.at && <small>{fmtDate(d.at)}</small>}</span>
              <small>{d.state}</small>
            </li>
          ))}
        </ul>
      )}
      <div role="status">{asked && <p data-testid="attendance-asked">{askedAr(asked, fmtDate)}</p>}</div>
      {hold.kind !== 'unrecorded' ? !asked && link('attended', ASK_AR.other)
        : asked ? (asked.kind === 'missed' ? link('attended', ASK_AR.present) : link('missed', ASK_AR.missed))
          : <>
              <div className="stp-do"><button type="button" className={`btn ${quiet ? 'ghost' : 'gold'}`} disabled={!!busy} onClick={() => send('attended')}>{ASK_AR.present}</button></div>
              {link('missed', ASK_AR.missed)}
            </>}
    </section>
  );
}
