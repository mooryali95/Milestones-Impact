// طلب تعديل البطاقة المعتمدة من شاشة المبادرة (طلبات إعادة الفتح، المرحلة ب): سطر مطوي حين يجوز الطلب، وحالة الطلب حين يُرسل.
// الخادم يحسم الجواز (card.reopen-get)، فلا يظهر شيء قبل ترحيله ولا بعد تقديم الوثيقة
import React, { useEffect, useState } from 'react';
import { call } from '../api.js';
import { CARD_REOPEN_AR, CARD_REOPEN_REASON_MAX } from '../../../supabase/functions/leaders-api/card-reopen.js';
import { dateAr } from '../../../supabase/functions/leaders-api/capstone.js';

const STATUS_AR = { pending: 'بانتظار القرار', approved: 'فُتحت البطاقة للتعديل', rejected: 'أُبقيت البطاقة معتمدة', cancelled: 'سُحب الطلب' };

export default function CardReopenRequest({ onChanged }) {
  const [d, setD] = useState(null);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const load = () => call('card.reopen-get').then((r) => { if (r?.success) setD(r); }, () => null);
  useEffect(() => { load(); }, []);
  if (!d?.available) return null;
  const req = d.request;
  const pending = req?.status === 'pending';
  // آخر قرار يُعرض حتى يطلب من جديد، والطلب المسحوب لا يُعرض
  const shown = req && req.status !== 'cancelled' && (pending || req.status === 'rejected') ? req : null;
  if (!d.can_request && !shown) return null;
  const send = async () => {
    if (!reason.trim()) return setMsg({ text: CARD_REOPEN_AR.reason, err: true });
    setBusy(true); setMsg(null);
    const r = await call('card.reopen-request', { reason }).catch((e) => ({ success: false, message: e.message }));
    setBusy(false);
    if (!r?.success) return setMsg({ text: r?.message || CARD_REOPEN_AR.busy, err: true });
    setD({ ...d, ...r }); setOpen(false); setReason(''); setMsg({ text: r.message, err: false });
  };
  const cancel = async () => {
    setBusy(true); setMsg(null);
    const r = await call('card.reopen-cancel').catch((e) => ({ success: false, message: e.message }));
    setBusy(false);
    if (!r?.success) return setMsg({ text: r?.message || CARD_REOPEN_AR.busy, err: true });
    setD(r); setMsg({ text: r.message, err: false });
    onChanged?.();
  };
  return (
    <section className="card stack" aria-label="تعديل البطاقة المعتمدة" data-testid="card-reopen-request">
      {shown && (
        <div className="stack" style={{ gap: 4 }}>
          <b>طلب تعديل البطاقة: {STATUS_AR[shown.status]}</b>
          <p className="small muted">أرسلته في {dateAr(shown.created_at)}</p>
          {shown.decision_note && <p className="small">{shown.decision_note}</p>}
          {pending && <div className="row"><button type="button" className="btn ghost sm" disabled={busy} onClick={cancel}>اسحب الطلب</button></div>}
        </div>
      )}
      {d.can_request && !open && (
        <p className="small">بطاقتك معتمدة. إن احتجت تعديلها قبل تقديم الوثيقة <button type="button" className="link" onClick={() => setOpen(true)}>اطلب فتحها للتعديل</button>، ويقرّر في طلبك من يحكم مبادرتك.</p>
      )}
      {d.can_request && open && (
        <div className="stack" style={{ gap: 6 }}>
          <label className="small" htmlFor="card-reopen-reason">لماذا تحتاج تعديل البطاقة؟</label>
          <textarea id="card-reopen-reason" className="input" rows={3} maxLength={CARD_REOPEN_REASON_MAX} value={reason} onChange={(e) => setReason(e.target.value)} />
          <p className="small muted">تبقى البطاقة معتمدة حتى القرار. إن فُتحت تعدّلها وترسلها للاعتماد من جديد، ونسختها المعتمدة محفوظة.</p>
          <div className="row">
            <button type="button" className="btn sm" disabled={busy} onClick={send}>{busy ? 'لحظة…' : 'أرسل الطلب'}</button>
            <button type="button" className="btn ghost sm" disabled={busy} onClick={() => { setOpen(false); setMsg(null); }}>إلغاء</button>
          </div>
        </div>
      )}
      {msg && <p className={`alert ${msg.err ? 'err' : 'ok'} small`} role={msg.err ? 'alert' : 'status'}>{msg.text}</p>}
    </section>
  );
}
