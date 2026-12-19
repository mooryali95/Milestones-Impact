// سلسلة ملاحظات الفصل للمشارك (صفحة المبادرة، المرحلة 7، قرار المالك 2026-12-15): ملاحظات الفريق على فصله بصفة كاتبها وحدها،
// وحالتها (مفتوحة أو تمت)، وردوده، ومربع رد على المفتوحة وحدها. قبل الترحيل (ready=false) الملاحظة الواحدة بلا رد.
import React, { useState } from 'react';
import { call, xpCall } from './api.js';
import { CHAPTER_THREAD_AR, DOC_TERMS_AR } from '../../supabase/functions/leaders-api/labels.js';
import { fmtDate } from './labels.js';

const when = (v) => { try { return fmtDate(v); } catch { return ''; } };

export default function ChapterThread({ thread, ready, locked = false, title = '', onSent = () => {} }) {
  const [open, setOpen] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!Array.isArray(thread) || !thread.length) return null;
  const send = async (t) => {
    const body = text.trim();
    if (!body) { setErr(CHAPTER_THREAD_AR.empty); return; }
    setBusy(true); setErr('');
    const r = await call('capstone.chapter-reply', { note_id: t.id, body });
    setBusy(false);
    if (!r?.success) { setErr(r?.message || CHAPTER_THREAD_AR.unavailable); return; }
    setText(''); setOpen(null); onSent();
  };
  return (
    <div className="card ch-note ch-thread" role="note" data-expert-note data-testid="participant-thread">
      <b>{ready ? CHAPTER_THREAD_AR.title : DOC_TERMS_AR.advisorNote}</b>
      <ol className="ch-thread-list" aria-label={`${CHAPTER_THREAD_AR.title}${title ? `: ${title}` : ''}`}>
        {thread.map((t, i) => (
          <li key={t.id || i} data-testid="participant-thread-root" data-status={t.status}>
            <p style={{ whiteSpace: 'pre-wrap' }}><b>{t.by?.label}{t.at ? ` · ${when(t.at)}` : ''}:</b> {t.body}</p>
            {ready && t.id && <span className={`chip ${t.status === 'open' ? 'warn' : 'ok'}`} data-testid="participant-thread-status">{CHAPTER_THREAD_AR[t.status]}</span>}
            {t.replies?.length > 0 && (
              <ul className="ch-thread-replies">
                {t.replies.map((r) => <li key={r.id} data-kind={r.by?.kind}><small style={{ whiteSpace: 'pre-wrap' }}><b>{r.by?.label}{r.at ? ` · ${when(r.at)}` : ''}:</b> {r.body}</small></li>)}
              </ul>
            )}
            {ready && t.id && t.status === 'open' && !locked && (open === t.id ? (
              <div className="ch-thread-reply">
                <textarea rows={3} maxLength={2000} value={text} placeholder={CHAPTER_THREAD_AR.replyPlaceholder} aria-label={CHAPTER_THREAD_AR.replyPlaceholder} onChange={(e) => setText(e.target.value)} data-testid="participant-reply-text" />
                {err && <small className="alert bad small" role="alert">{err}</small>}
                <div className="row">
                  <button type="button" className="btn small" disabled={busy || !text.trim()} aria-busy={busy || undefined} onClick={() => send(t)} data-testid="participant-reply-send">{busy ? CHAPTER_THREAD_AR.sending : CHAPTER_THREAD_AR.send}</button>
                  <button type="button" className="link small" onClick={() => { setOpen(null); setErr(''); }}>{CHAPTER_THREAD_AR.cancel}</button>
                </div>
              </div>
            ) : <button type="button" className="link small" onClick={() => { setOpen(t.id); setText(''); setErr(''); }} data-testid="participant-reply">{CHAPTER_THREAD_AR.reply}</button>)}
          </li>
        ))}
      </ol>
    </div>
  );
}

// السلسلة نفسها عند المستشار في تسليم الفصل (xp.review-item): الكاتب باسمه أو «أنت»، ورد المشارك، و«تمت» أو «أعد فتحها»
// (xp.chapter-note-state بحراس review). رسالة المستشار نفسها تمر بمربع الملاحظة القائم (xp.review)
export function StaffThread({ thread, ready, onChanged = () => {} }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!Array.isArray(thread) || !thread.length) return null;
  const setState = async (t) => {
    setBusy(true); setErr('');
    const r = await xpCall('xp.chapter-note-state', { note_id: t.id, state: t.status === 'open' ? 'resolved' : 'open' });
    setBusy(false);
    if (!r?.success) { setErr(r?.message || CHAPTER_THREAD_AR.unavailable); return; }
    onChanged();
  };
  const who = (by) => (by?.mine ? CHAPTER_THREAD_AR.you : by?.label) || '';
  return (
    <div className="card ch-note ch-thread" role="note" data-testid="xp-thread">
      <b>{CHAPTER_THREAD_AR.title}</b>
      <ol className="ch-thread-list">
        {thread.map((t, i) => (
          <li key={t.id || i} data-testid="xp-thread-root" data-status={t.status}>
            <p style={{ whiteSpace: 'pre-wrap' }}><b>{who(t.by)}{t.at ? ` · ${when(t.at)}` : ''}:</b> {t.body}</p>
            {ready && t.id && <span className={`chip ${t.status === 'open' ? 'warn' : 'ok'}`}>{CHAPTER_THREAD_AR[t.status]}</span>}
            {t.awaiting && <span className="chip warn" data-testid="xp-thread-awaiting">{CHAPTER_THREAD_AR.awaiting}</span>}
            {t.replies?.length > 0 && (
              <ul className="ch-thread-replies">
                {t.replies.map((r) => <li key={r.id} data-kind={r.by?.kind}><small style={{ whiteSpace: 'pre-wrap' }}><b>{who(r.by)}{r.at ? ` · ${when(r.at)}` : ''}:</b> {r.body}</small></li>)}
              </ul>
            )}
            {ready && t.id && <button type="button" className="link small" disabled={busy} onClick={() => setState(t)} data-testid="xp-thread-state">{t.status === 'open' ? CHAPTER_THREAD_AR.resolve : CHAPTER_THREAD_AR.reopen}</button>}
          </li>
        ))}
      </ol>
      {err && <small className="alert bad small" role="alert">{err}</small>}
    </div>
  );
}
