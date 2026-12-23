// التواصل من ملف المشارك (المرحلة 3، H13/H11): ذكّره وراسله واقترح جلسة. النصوص والحدود من contact.js وحده،
// والخادم يحدّ ويسجل. «اقترح جلسة» نفسها خطوة ما بعد قبول طلب الخدمة في اللوحة
import React, { useState } from 'react';
import { xpCall } from '../api.js';
import { CONTACT_AR, MESSAGE_MAX, MESSAGE_MIN, NOTE_MAX } from '../../../supabase/functions/leaders-api/contact.js';
import { NUDGE_SKIP_AR } from '../../../supabase/functions/leaders-api/nudge.js';

/** موعد الحقل المحلي (datetime-local) إلى ISO؛ المتصفح يفسره بتوقيت الجهاز */
const localToIso = (v) => (v ? new Date(v).toISOString() : '');

export function SessionForm({ pid, requestId = null, onDone, autoFocus = false }) {
  const [v, setV] = useState({ when: '', link: '', note: '' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const send = async (e) => {
    e.preventDefault();
    if (!v.when && !v.link) { setMsg(CONTACT_AR.sessionNeed); return; }
    setBusy(true);
    const r = await xpCall('xp.contact-session', { participant_id: pid, request_id: requestId, starts_at: localToIso(v.when), link: v.link.trim(), note: v.note });
    setBusy(false);
    // الرد يقول ما حدث: سُجّلت الجلسة أو أُرسلت بالبريد وحده وما يفعله بعدها
    setMsg(r.message || (r.success ? CONTACT_AR.sent : ''));
    if (r.success) { setV({ when: '', link: '', note: '' }); onDone?.(r); }
  };
  return (
    <form className="stack" onSubmit={send} aria-label={CONTACT_AR.session} data-testid="xp-session-form">
      <label className="small">الموعد<input type="datetime-local" autoFocus={autoFocus} value={v.when} onChange={(e) => setV({ ...v, when: e.target.value })} /></label>
      <label className="small">رابط الجلسة، أو رابط الحجز بلا موعد<input type="url" className="ltr" placeholder="https://" value={v.link} onChange={(e) => setV({ ...v, link: e.target.value })} /></label>
      <textarea aria-label="ملاحظة للمشارك" rows={2} maxLength={NOTE_MAX} placeholder="ما تقترح أن تتناوله الجلسة (اختياري)" value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} />
      <p className="small muted">{CONTACT_AR.sessionHint}</p>
      <div className="row"><button className="btn sm" disabled={busy}>{busy ? 'لحظة…' : 'أرسل الاقتراح'}</button>{msg && <span className="small muted" role="status">{msg}</span>}</div>
    </form>
  );
}

function MessageForm({ pid }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const send = async (e) => {
    e.preventDefault();
    setBusy(true);
    const r = await xpCall('xp.contact-message', { participant_id: pid, text });
    setBusy(false);
    setMsg(r.message || (r.success ? CONTACT_AR.sent : ''));
    if (r.success) setText('');
  };
  return (
    <form className="stack" onSubmit={send} aria-label={CONTACT_AR.message}>
      <textarea aria-label="نص الرسالة" rows={4} required minLength={MESSAGE_MIN} maxLength={MESSAGE_MAX} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="row"><button className="btn sm" disabled={busy}>{busy ? 'لحظة…' : 'أرسل'}</button>{msg && <span className="small muted" role="status">{msg}</span>}</div>
    </form>
  );
}

export default function ContactActions({ pid }) {
  const [open, setOpen] = useState(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const remind = async () => {
    setBusy(true);
    const r = await xpCall('xp.contact-remind', { participant_id: pid });
    setBusy(false);
    if (!r.success) { setMsg(r.message); return; }
    const why = Object.keys(r.skipped || {})[0];
    setMsg(r.sent ? CONTACT_AR.sent : (NUDGE_SKIP_AR[why] || 'لم يُرسل تذكير الآن'));
  };
  const toggle = (k) => { setOpen(open === k ? null : k); setMsg(''); };
  return (
    <div className="stack" data-testid="xp-contact-actions">
      <div className="row wrap">
        <button type="button" className="btn ghost sm" disabled={busy} onClick={remind}>{busy ? 'لحظة…' : CONTACT_AR.remind}</button>
        <button type="button" className="btn ghost sm" aria-expanded={open === 'message'} onClick={() => toggle('message')}>{CONTACT_AR.message}</button>
        <button type="button" className="btn ghost sm" aria-expanded={open === 'session'} onClick={() => toggle('session')}>{CONTACT_AR.session}</button>
      </div>
      {msg && <p className="small muted" role="status">{msg}</p>}
      {open === 'message' && <MessageForm pid={pid} />}
      {open === 'session' && <SessionForm pid={pid} />}
    </div>
  );
}
