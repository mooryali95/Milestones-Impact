// ════════════════════════════════════════════════════════════════
// تأكيد المدير لاتفاق التعلم: /agree?t=<الرمز> (agreement-confirm.ts)
// ════════════════════════════════════════════════════════════════
// صفحة مفتوحة بلا حساب: ملخص الاتفاق وحده (السلوكان، ودعم المدير، وموعد المراجعة) وزر واحد. اختياري للمشارك ولا يوقف رحلته.
import React, { useEffect, useState } from 'react';
import { call } from '../api.js';
import { linkToken } from '../link-token.js';

export default function Agree() {
  const [t] = useState(() => linkToken());
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => { call('agreement.get', { t }).then(setData); }, [t]);

  if (!data) return <div className="center-load"><div className="spinner" /></div>;
  if (!data.success) return <div className="page narrow"><div className="card stack"><h1 className="as-h2">الرابط غير متاح</h1><div className="alert err" role="alert">{data.message}</div></div></div>;
  if (done || data.done) {
    return (
      <div className="page narrow">
        <div className="card milestone-card stack" data-testid="agree-done">
          <div className="badge"><span>✓</span></div>
          <h1 className="as-h2">شكرًا لك</h1>
          <p className="muted">سُجّل تأكيدك لدعم هذا الاتفاق.</p>
        </div>
      </div>
    );
  }
  const confirm = async () => {
    setBusy(true); setError('');
    const r = await call('agreement.confirm', { t });
    setBusy(false);
    if (r.success) setDone(true); else setError(r.message);
  };
  const s = data.summary || {};
  return (
    <div className="page narrow stack">
      <div className="card stack">
        <p className="eyebrow">اتفاق التعلم</p>
        <h1 style={{ fontSize: 'var(--fs-h3)' }}>{data.manager ? `أهلًا ${data.manager}، ` : ''}اتفاق {data.leader || 'القائد'} معك</h1>
        <div className="stack">
          <b>السلوكان اللذان سيطبقهما</b><p style={{ whiteSpace: 'pre-line' }}>{s.behaviors}</p>
          {s.manager && <><b>ما تقدمه له</b><p style={{ whiteSpace: 'pre-line' }}>{s.manager}</p></>}
          {s.review && <><b>موعد المراجعة</b><p>{s.review}</p></>}
        </div>
        {error && <div className="alert err" role="alert">{error}</div>}
        <div className="row"><button type="button" className="btn gold" disabled={busy} onClick={confirm} data-testid="agree-confirm">أوافق على دعم هذا الاتفاق</button></div>
      </div>
    </div>
  );
}
