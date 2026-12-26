// قرار طلب تعديل البطاقة المعتمدة في ملف المشارك (طلبات إعادة الفتح، المرحلة ب): لمن يحكم المبادرة، والخادم يحسم بالبوابة نفسها
import React, { useEffect, useState } from 'react';
import { xpCall } from '../api.js';
import { CARD_REOPEN_AR } from '../../../supabase/functions/leaders-api/card-reopen.js';
import { dateAr } from '../../../supabase/functions/leaders-api/capstone.js';

export default function CardReopenReview({ pid, onDone }) {
  const [d, setD] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState(null);
  useEffect(() => {
    let on = true;
    xpCall('xp.card-reopen-view', { participant_id: pid }).then((r) => { if (on && r?.success) setD(r); }, () => null);
    return () => { on = false; };
  }, [pid]);
  const req = d?.request?.status === 'pending' ? d.request : null;
  if (!req) return msg ? <p className="alert ok small" role="status">{msg.text}</p> : null;
  const act = async (decision) => {
    if (decision === 'reject' && !note.trim()) return setMsg({ text: CARD_REOPEN_AR.reject_note, err: true });
    setBusy(decision); setMsg(null);
    const r = await xpCall('xp.card-reopen', { participant_id: pid, decision, note }).catch((e) => ({ success: false, message: e.message }));
    setBusy('');
    if (!r?.success) return setMsg({ text: r?.message || CARD_REOPEN_AR.busy, err: true });
    setD(null); setMsg({ text: r.message, err: false });
    onDone?.();
  };
  return (
    <section className="card stack" aria-label={CARD_REOPEN_AR.overview} data-need-at="reopen" data-testid="card-reopen-review">
      <b>{CARD_REOPEN_AR.overview}</b>
      <p className="small muted">منذ {dateAr(req.created_at)}</p>
      <p className="small">{req.reason}</p>
      <p className="small muted">الفتح يعيد البطاقة إلى المشارك ليعدّلها ثم يرسلها لاعتمادك من جديد، ونسختها المعتمدة محفوظة. الإبقاء يتركها معتمدة كما هي بسبب يصله.</p>
      <label className="small" htmlFor={`reopen-note-${pid}`}>ملاحظة للمشارك (إلزامية عند الإبقاء)</label>
      <textarea id={`reopen-note-${pid}`} className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      {msg?.err && <p className="alert err small" role="alert">{msg.text}</p>}
      <div className="row">
        <button type="button" className="btn sm" disabled={!!busy} onClick={() => act('approve')}>{busy === 'approve' ? 'لحظة…' : 'افتح البطاقة للتعديل'}</button>
        <button type="button" className="btn ghost sm" disabled={!!busy} onClick={() => act('reject')}>{busy === 'reject' ? 'لحظة…' : 'أبقِها معتمدة'}</button>
      </div>
    </section>
  );
}
