// «أسئلة من الكتاب» للخبير (/x/q/<السؤال>): كتاب مفتوح، الأسئلة في صفحة، والسؤال ومقطعه والرد في التي تقابلها
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import '../book-reader.css';
import '../book-notes.css';
import { BOOK_NOTES_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { PROOF_AR } from '../../../shared/ui/proof-reading.js';
import { xpCall } from '../api.js';
import { askConfirm } from '../ConfirmDialog.jsx';
import { blocksOf, findAnchor, wrap } from '../book-anchor.js';
import { draftOf, keepDraft } from '../book-notes.js';
import { useUnsavedGuard } from '../unsaved.js';
import { xpQuestionPath } from '../xp-route.js';
import { waitDays, readWithRetry, waitAgeAr } from '../xp-triage.js';
import { bookText } from './BookText.jsx';
import { NoteIcon, Quote } from './BookNotes.jsx';

const T = BOOK_NOTES_AR.xp;
const age = (iso) => waitAgeAr(waitDays(iso));

/** القسم كله كما يقرؤه صاحب السؤال، ومقطعه معلّم فيه */
function Place({ q }) {
  const [d, setD] = useState(null);
  const box = useRef(null);
  useEffect(() => { let on = true; readWithRetry(() => xpCall('xp.book-place', { id: q.id })).then((r) => { if (on) setD(r); }); return () => { on = false; }; }, [q.id]);
  const body = useMemo(() => (d?.success && d.md ? bookText(d.md) : null), [d]);
  useLayoutEffect(() => {
    if (!body || !box.current) return;
    const hit = findAnchor(blocksOf(box.current, body.keys), q);
    if (!hit) return;
    wrap(hit.block.el, hit.from, hit.to, 'bn bn-mark', q.id);
    box.current.scrollTop = Math.max(0, hit.block.el.offsetTop - box.current.offsetTop - 40);
  }, [body, q]);
  if (!d) return <p className="bn-who" role="status">{T.loading}</p>;
  if (!body) return <p className="bn-who" role="alert">{d.success ? T.noPlace : d.message}</p>;
  return <div ref={box} className="bn-pl bt-x bt" role="region" aria-label={T.whole} tabIndex={0} dangerouslySetInnerHTML={{ __html: body.html }} />;
}

function Question({ q, onAnswered, onDirty }) {
  const key = `answer:${q.id}`;
  const [text, setText] = useState(() => draftOf(key));
  const [write, setWrite] = useState(q.state === 'open' || !!text);
  const [place, setPlace] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const box = useRef(null);
  useEffect(() => { onDirty(!!text.trim()); return () => onDirty(false); }, [text, onDirty]);
  const put = (v) => { setText(v); keepDraft(key, v); };
  const send = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (text.trim().length < 3) { setError(BOOK_NOTES_AR.error.empty); return; }
    setBusy(true); setError('');
    const r = await xpCall('xp.book-answer', { id: q.id, text: text.trim() });
    setBusy(false);
    if (!r.success) { setError(r.message); return; }
    put(''); setWrite(false); onAnswered(r, q.id);
  };
  const invite = () => { setWrite(true); if (!text.includes(T.inviteText)) put([text.trim(), T.inviteText].filter(Boolean).join('\n')); setTimeout(() => box.current?.focus(), 0); };
  return (
    <>
      <h2>{q.participant.name}</h2>
      <p className="bn-from">{T.from(q.chapter_title)}</p>
      {place ? <Place q={q} /> : <Quote text={q.quote} />}
      <div className="bn-th">
        {q.thread.map((m, i) => <div key={m.id} className={m.staff ? 'he' : 'me'}><h4>{m.staff ? (m.mine ? T.you : T.other) : i ? T.followed : T.question}</h4><p>{m.text}</p></div>)}
      </div>
      <form onSubmit={send}>
        {write && q.state !== 'closed' && <textarea ref={box} className="bn-tx bn-re" rows={3} maxLength={4000} value={text} placeholder={T.replyPh} aria-label={T.replyPh} onChange={(e) => put(e.target.value)} />}
        {error && <p className="bn-er" role="alert">{error}</p>}
        <div className="bn-go">
          {q.state !== 'closed' && (write ? <button className="br-bt br-go" disabled={busy}>{busy ? 'لحظة…' : T.send}</button> : <button type="button" className="br-lk" onClick={() => { setWrite(true); setTimeout(() => box.current?.focus(), 0); }}>{T.more}</button>)}
          <button type="button" className="br-lk" aria-expanded={place} onClick={() => setPlace(!place)}>{place ? T.fold : T.whole}</button>
          {write && q.state !== 'closed' && <button type="button" className="br-lk" onClick={invite}>{T.invite}</button>}
        </div>
      </form>
      {q.state === 'closed' && <p className="bn-who">{T.closed}</p>}
    </>
  );
}

export default function BookQuestions({ id, onBack, backLabel }) {
  const [d, setD] = useState(null);
  const [at, setAt] = useState(id);
  const [tab, setTab] = useState(null);       // null: لسان السؤال المفتوح
  const [sent, setSent] = useState(false);
  const [dirty, setDirty] = useState(false);
  const page = useRef(null);
  useUnsavedGuard(dirty);
  const load = () => { setD(null); readWithRetry(() => xpCall('xp.book-questions')).then(setD); };
  useEffect(load, []);
  const waiting = d?.waiting || [], answered = d?.answered || [];
  const q = [...waiting, ...answered].find((x) => x.id === at) || null;
  const now = tab || (q && q.state !== 'open' ? 'answered' : 'waiting');
  const list = now === 'waiting' ? waiting : answered;
  // المسودة تبقى في مكانها عند الانتقال بين الأسئلة، والخروج من الصفحة وحده يُسأل عنه
  const pick = (x) => { setSent(false); setTab(now); setAt(x); try { history.replaceState(history.state, '', (x ? xpQuestionPath(x) : location.pathname) + location.search); } catch { /* عنوان بلا تغيير */ } if (x) setTimeout(() => page.current?.focus({ preventScroll: true }), 0); };
  const back = async () => { if (!dirty || await askConfirm(T.leave, { ok: T.leaveOk, cancel: T.stay, danger: true })) onBack(); };
  return (
    <div className="page book br" data-testid="xp-question-page">
      <header className="br-hd bn-hd">
        <div><h1>{T.title}</h1>{d?.success && <p>{waiting.length ? T.lead(waiting.length, age(waiting[0].since)) : T.none}</p>}</div>
        <nav aria-label={T.title}><button type="button" className="br-lk" onClick={back}>{backLabel}</button></nav>
      </header>
      <div className={`br-bk br-home bn-bk${at && (q || !d) ? ' on' : ''}`} aria-busy={!d}>
        <section className="bn-ls" aria-label={T.title}>
          {d && !d.success && <p className="bn-no" role="alert">{d.message} <button type="button" className="br-lk br-ink" onClick={load}>{PROOF_AR.retry}</button></p>}
          {d?.success && (
            <>
              <div className="bn-fl" role="group" aria-label={T.title}>
                {[['waiting', waiting], ['answered', answered]].map(([k, l]) => <button key={k} type="button" aria-pressed={now === k} onClick={() => setTab(k)}>{T[k]} {l.length}</button>)}
              </div>
              {!list.length && <p className="bn-no"><b>{now === 'waiting' ? T.none : T.noneAnswered}</b></p>}
              <ul>{list.map((x) => (
                <li key={x.id}><button type="button" className={`bn-rw${x.state === 'open' && waitDays(x.since) > 1 ? ' new' : ''}`} aria-current={at === x.id || undefined} onClick={() => pick(x.id)}>
                  <NoteIcon kind="ask" /><span><b>{x.thread.filter((m) => !m.staff).pop()?.text}</b><small>{x.participant.name}، {T.from(x.chapter_title)}</small></span><em>{age(x.since)}</em>
                </button></li>
              ))}</ul>
            </>
          )}
        </section>
        <section className="bn-dt" ref={page} tabIndex={-1} style={{ outline: 0 }}>
          <button type="button" className="br-lk bn-back" onClick={() => pick(null)}>→ {T.title}</button>
          {sent && <p className="bn-ok" role="status">{T.sent}</p>}
          {q ? <Question key={`${q.id}:${q.thread.length}`} q={q} onDirty={setDirty} onAnswered={(r) => { setD(r); setSent(true); setTab('waiting'); }} />
            : d?.success && <p className="bn-no">{at ? BOOK_NOTES_AR.error.notFound : waiting.length ? T.pick : ''}</p>}
        </section>
      </div>
    </div>
  );
}
