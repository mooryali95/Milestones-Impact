// ════════════════════════════════════════════════════════════════
// أدوات المقطع في الكتاب: ميّز، واكتب ملاحظة، واسأل خبيرك (الكتاب التفاعلي، اعتماد المالك 2026-12-24)
// ════════════════════════════════════════════════════════════════
// في الكتاب المفتوح: الأدوات بجانب المقطع، والكتابة والرد في الصفحة المقابلة له. وعلى الهاتف: شريط أسفل الشاشة وورقة ترتفع منه.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import '../book-notes.css';
import { BOOK_NOTES_AR as T } from '../../../supabase/functions/leaders-api/labels.js';
import { askConfirm } from '../ConfirmDialog.jsx';
import { sameSpot } from '../book-anchor.js';
import { draftOf, keepDraft } from '../book-notes.js';
import { consultReady, openConsult } from '../consult.js';

const D = { mark: 'M4 20h16M7 16l9-11 3 2.5L10.5 17H7z', note: 'M6 4h12v10l-6 6H6zM18 14h-6v6', ask: 'M4 5h16v11H11l-4 4v-4H4z' };
export const NoteIcon = ({ kind }) => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true"><path d={D[kind]} /></svg>;

function Lines({ value, onChange, placeholder, label, max, focus }) {
  const ref = useRef(null);
  useEffect(() => { if (focus) ref.current?.focus({ preventScroll: true }); }, []);
  return <textarea ref={ref} className="bn-tx" rows={3} maxLength={max} value={value} placeholder={placeholder} aria-label={label} onChange={(e) => onChange(e.target.value)} />;
}
const useSend = () => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const send = async (fn, ok) => {
    if (busy) return;
    setBusy(true); setError('');
    const r = await fn().catch(() => null);
    if (live.current) setBusy(false);
    if (r?.success) ok?.(r); else if (live.current) setError(r?.message || T.error.busy);
  };
  return { busy, error, send, setError };
};
const Err = ({ text }) => (text ? <p className="bn-er" role="alert">{text}</p> : null);
export const Quote = ({ text }) => <blockquote className="bn-q">«{text}»</blockquote>;

/** ملاحظة على مقطع: جديدة، أو قائمة تُعدَّل وتُحذف */
export function NoteForm({ item = null, spotKey, focus = true, onSave, onRemove, onAsk, children }) {
  const key = `note:${item?.id || spotKey}`;
  const [text, setText] = useState(() => draftOf(key) || item?.note || '');
  const { busy, error, send, setError } = useSend();
  const put = (v) => { setText(v); keepDraft(key, v === (item?.note || '') ? '' : v); };
  const save = () => (text.trim() ? send(() => onSave(text.trim()), () => keepDraft(key, '')) : setError(T.error.empty));
  const drop = async () => { if (await askConfirm(T.removeAsk, { ok: T.remove, danger: true })) send(onRemove, () => keepDraft(key, '')); };
  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }}>
      <Lines value={text} onChange={put} placeholder={T.notePh} label={T.noteTitle} max={2000} focus={focus} />
      <Err text={error} />
      <div className="bn-go">
        <button className="br-bt br-go" disabled={busy}>{busy ? 'لحظة…' : T.save}</button>
        {children}
        {item && <button type="button" className="br-lk" disabled={busy} onClick={drop}>{T.remove}</button>}
        {onAsk && <button type="button" className="br-lk" onClick={onAsk}>{T.ask}</button>}
      </div>
      <p className="bn-who">{T.notePrivate}</p>
    </form>
  );
}

/** سؤال الخبير على مقطع. بلا خبير معيّن: يُقال، ويُحفظ له وحده */
export function AskForm({ spotKey, canAsk, onSend, onKeep }) {
  const key = `ask:${spotKey}`;
  const [text, setText] = useState(() => draftOf(key));
  const { busy, error, send, setError } = useSend();
  const put = (v) => { setText(v); keepDraft(key, v); };
  const go = (fn) => (text.trim().length > 2 ? send(() => fn(text.trim()), () => keepDraft(key, '')) : setError(T.error.empty));
  return (
    <form onSubmit={(e) => { e.preventDefault(); go(canAsk ? onSend : onKeep); }}>
      <Lines value={text} onChange={put} placeholder={T.askPh} label={T.askTitle} max={2000} focus />
      {!text && <p className="bn-st">{T.starters.map((s) => <button key={s} type="button" className="br-lk" onClick={() => put(s)}>{s}</button>)}</p>}
      <Err text={error} />
      <div className="bn-go">
        <button className="br-bt br-go" disabled={busy}>{busy ? 'لحظة…' : canAsk ? T.send : T.keep}</button>
        {canAsk && <button type="button" className="br-lk" disabled={busy} onClick={() => go(onKeep)}>{T.keep}</button>}
      </div>
      <p className="bn-who">{canAsk ? T.whoReads : T.error.noExpert}</p>
    </form>
  );
}

/** السؤال وردوده، وما يفعله صاحبه بعد الرد */
export function Thread({ item, api, onAsk, chapter, children }) {
  const [more, setMore] = useState(false);
  const key = `follow:${item.id}`;
  const [text, setText] = useState(() => draftOf(key));
  const { busy, error, send, setError } = useSend();
  const answered = item.state === 'new' || item.state === 'answered';
  useEffect(() => { if (item.state === 'new') api.seen(item.id); }, [item.id]);
  const put = (v) => { setText(v); keepDraft(key, v); };
  const follow = () => (text.trim().length > 2 ? send(() => api.follow(item.id, text.trim()), () => { keepDraft(key, ''); setText(''); setMore(false); }) : setError(T.error.empty));
  const session = () => openConsult({ path: 'expert', context: { from: 'book', label: `الباب · ${item.chapter_title}`, prefill: `في باب «${item.chapter_title}»، عن «${item.quote.slice(0, 120)}»: `, guide: 'handbook', chapterId: chapter?.id || null, dimension: chapter?.dimension || '' } });
  return (
    <div className="bn-th">
      {item.thread.map((m, i) => (
        <div key={m.id} className={m.staff ? 'he' : 'me'}><h4>{m.staff ? T.byExpert(m.by) : i ? T.yourFollow : T.yourQuestion}</h4><p>{m.text}</p></div>
      ))}
      {more && (
        <form onSubmit={(e) => { e.preventDefault(); follow(); }}>
          <Lines value={text} onChange={put} placeholder={T.followPh} label={T.follow} max={2000} focus />
        </form>
      )}
      <Err text={error} />
      <div className="bn-go">
        {more ? <><button type="button" className="br-bt br-go" disabled={busy} onClick={follow}>{busy ? 'لحظة…' : T.sendFollow}</button><button type="button" className="br-lk" onClick={() => setMore(false)}>تراجع</button></>
          : answered && (
            <>
              <button type="button" className="br-bt br-go" disabled={busy} onClick={() => send(() => api.done(item.id))}>{T.gotIt}</button>
              <button type="button" className="br-lk" onClick={() => setMore(true)}>{T.follow}</button>
              {consultReady() && <button type="button" className="br-lk" onClick={session}>{T.session}</button>}
            </>
          )}
        {!more && children}
        {item.state === 'closed' && onAsk && <button type="button" className="br-lk" onClick={onAsk}>{T.askAgain}</button>}
      </div>
      {item.state === 'open' && <p className="bn-who">{T.whoReads}</p>}
    </div>
  );
}
export const threadTitle = (x) => (x.state === 'open' ? T.waitingTitle : x.state === 'closed' ? T.closedTitle : T.replied);

/** الأدوات بجانب المقطع في الكتاب المفتوح، وأسفل الشاشة في غيره */
export function PickMenu({ textRef, box, spread, pick, marked, focus, onMark, onNote, onAsk, onClose }) {
  const ref = useRef(null);
  const [at, setAt] = useState(null);
  useLayoutEffect(() => {
    if (!spread) { setAt({}); return; }
    const r = textRef.current?.rect(), b = box.current?.getBoundingClientRect(), m = ref.current;
    if (!r || !b || !m) return;
    const w = m.offsetWidth, h = m.offsetHeight, mid = (r.left + r.right) / 2 - b.left;
    const left = Math.min(Math.max(12, mid - w / 2), b.width - w - 12);
    const below = r.bottom - b.top + 14 + h < b.height - 8;
    setAt({ left, top: below ? r.bottom - b.top + 14 : r.top - b.top - h - 14, '--bn-tip': `${Math.min(w - 24, Math.max(24, mid - left))}px`, up: !below });
  }, [pick, spread, marked]);
  useEffect(() => { if (focus) ref.current?.querySelector('button')?.focus(); }, [focus, pick]);
  const key = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
    const d = { ArrowLeft: 1, ArrowRight: -1 }[e.key];
    if (!d) return;
    const l = [...ref.current.querySelectorAll('button')];
    e.preventDefault(); l[(l.indexOf(document.activeElement) + d + l.length) % l.length].focus();
  };
  const { up, ...style } = at || { visibility: 'hidden' };
  return (
    <div ref={ref} className={`bn-mn${spread ? '' : ' bn-bar'}${up ? ' up' : ''}`} style={style} role="toolbar" aria-label={T.menu} onKeyDown={key} data-testid="bn-menu">
      <button type="button" onClick={onMark}><NoteIcon kind="mark" />{marked ? T.unmark : T.mark}</button>
      <button type="button" onClick={onNote}><NoteIcon kind="note" />{spread ? T.note : T.noteShort}</button>
      <button type="button" className="go" onClick={onAsk}><NoteIcon kind="ask" />{T.ask}</button>
    </div>
  );
}

/** ورقة الكتابة والرد: الصفحة المقابلة للمقطع، أو ورقة سفلية */
export function NoteSheet({ side, spread, paper, title, quote, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) { if (!d.show) d.setAttribute('open', ''); else if (spread) d.show(); else d.showModal(); }
    if (!d?.contains(document.activeElement) || document.activeElement?.tagName !== 'TEXTAREA') (d?.querySelector('textarea') || d?.querySelector('h3'))?.focus({ preventScroll: true });
  }, []);
  return (
    <dialog ref={ref} className={`bn-sh${spread ? ` two ${side}` : ''}`} data-paper={paper} aria-labelledby="bn-sh-t" onClose={onClose} data-testid="bn-sheet"
      onKeyDown={(e) => { if (e.key === 'Escape' && spread) { e.stopPropagation(); onClose(); } }} onClick={(e) => { if (!spread && e.target === ref.current) onClose(); }}>
      <div className="bn-in">
        <header><h3 id="bn-sh-t" tabIndex={-1}>{title}</h3><button type="button" className="br-lk" onClick={onClose}>{T.close}</button></header>
        <Quote text={quote} />
        {children}
      </div>
    </dialog>
  );
}

/** كل ما يخص المقطع المختار في الباب المفتوح. pick: { a, dragging, focus }، وopen: { kind, id?, a } */
export default function ChapterNotes({ api, chapter, textRef, box, spread, paper, pick, open, setPick, setOpen, say }) {
  const here = (api.items || []).filter((x) => String(x.chapter) === String(chapter.id));
  const item = open?.id ? here.find((x) => x.id === open.id) : null;
  const a = item || open?.a || pick?.a;
  const [side, setSide] = useState('l');
  useLayoutEffect(() => {
    if (!open || !spread) return;
    const r = textRef.current?.rect(open.id) || textRef.current?.rect(), b = box.current?.getBoundingClientRect();
    if (r && b) setSide((r.left + r.right) / 2 > b.left + b.width / 2 ? 'l' : 'r');
  }, [open?.id, open?.kind, spread]);
  const close = () => { setOpen(null); setPick(null); };
  // ما اختير وعليه تمييز أو ملاحظة من قبل
  const mine = pick && here.find((x) => x.kind !== 'ask' && sameSpot(x, pick.a));
  const spotKey = a ? `${chapter.id}:${a.hash}:${a.prefix}:${a.quote.length}` : '';
  const toggle = async () => {
    const r = mine ? await api.remove(mine.id) : await api.mark(chapter.id, pick.a);
    say(r?.success ? (mine ? T.unmarked : T.marked) : r?.message || T.error.busy);
    if (r?.success) setPick(null);
  };
  const saved = (text, fn) => async () => { const r = await fn(); if (r?.success) { say(text); close(); } return r; };
  if (!open) {
    if (!pick || pick.dragging) return null;
    return <PickMenu textRef={textRef} box={box} spread={spread} pick={pick.a} marked={!!mine} focus={pick.focus} onClose={() => setPick(null)}
      onMark={toggle} onNote={() => setOpen({ kind: 'note', a: pick.a, id: mine?.id })} onAsk={() => setOpen({ kind: 'ask', a: pick.a })} />;
  }
  if (!a || (open.id && !item)) return null;
  const again = () => setOpen({ kind: 'ask', a: item });
  const thread = open.kind === 'ask' && item?.kind === 'ask';
  return (
    <NoteSheet key={`${open.kind}:${open.id || ''}`} side={side} spread={spread} paper={paper} quote={a.quote} onClose={close} title={thread ? threadTitle(item) : open.kind === 'ask' ? T.askTitle : T.noteTitle}>
      {thread ? <Thread key={item.id} item={item} api={api} chapter={chapter} onAsk={again} />
        : open.kind === 'ask' ? <AskForm spotKey={spotKey} canAsk={api.canAsk} onSend={(t) => saved(T.sent, () => api.ask(chapter.id, a, t))()} onKeep={(t) => saved(T.saved, () => api.mark(chapter.id, a, t))()} />
          : <NoteForm item={item} spotKey={spotKey} onSave={(t) => saved(T.saved, () => (item ? api.edit(item.id, t) : api.mark(chapter.id, a, t)))()} onRemove={saved(T.removed, () => api.remove(item.id))} onAsk={item ? again : null} />}
    </NoteSheet>
  );
}
