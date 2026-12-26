// «ملاحظاتي»: كل ما ميّزه وكتبه وسأل عنه، كتابًا مفتوحًا: القائمة في صفحة، وما اختاره في الصفحة المقابلة
import React, { useEffect, useRef, useState } from 'react';
import { BOOK_NOTES_AR as T, DOC_EXPORT_FAILED_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { byChapter, findNotes, kindCounts } from '../book-notes.js';
import { downloadNotes } from '../notes-file.js';
import { NoteForm, NoteIcon, Quote, Thread } from './BookNotes.jsx';

export default function MyNotes({ api, chapters, name, picked, onPicked, onOpen, onBack, say }) {
  const [kind, setKind] = useState('all');
  const [q, setQ] = useState(null);
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState(false);
  const detail = useRef(null), list = useRef(null);
  const n = kindCounts(api.items);
  const shown = findNotes(api.items.filter((x) => kind === 'all' || x.kind === kind), q || '');
  const wide = typeof matchMedia !== 'function' || !matchMedia('(max-width: 759px)').matches;
  // الشاشة الواسعة لا تترك صفحة فارغة: أول رد جديد، وإلا الأحدث. فتحه هنا لا يعدّ الرد مقروءًا حتى يختاره
  const item = api.items.find((x) => x.id === picked) || null;
  const first = shown.find((x) => x.fresh) || shown[0];
  const open = item || (wide ? first : null);
  useEffect(() => { setEdit(false); if (item) { detail.current?.focus({ preventScroll: true }); if (!wide) window.scrollTo(0, 0); } }, [item?.id]);
  const file = async () => {
    setBusy(true);
    try { await downloadNotes(api.items, chapters, name); } catch (e) { console.warn('notes file:', e?.message || e); say(DOC_EXPORT_FAILED_AR); } finally { setBusy(false); }
  };
  const back = () => { onPicked(null); setTimeout(() => list.current?.querySelector('button')?.focus(), 0); };
  const chapter = open && chapters.find((c) => String(c.id) === String(open.chapter));
  const place = open && (chapter ? <button type="button" className={open.kind === 'mark' ? 'br-bt br-go' : 'br-lk'} onClick={() => onOpen(open)}>{T.openPlace}</button> : null);
  const fresh = !item && open?.state === 'new' ? { ...open, state: 'answered' } : open;   // لا يُعلَّم مقروءًا بمجرد عرضه
  return (
    <>
      <header className="book-hero br-hd bn-hd">
        <div><h1>{T.title}</h1><p>{T.intro}</p></div>
        <nav aria-label="أدوات ملاحظاتي">
          {q !== null ? <input className="br-q" type="search" autoFocus value={q} placeholder={T.findPh} aria-label={T.findPh} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') setQ(null); }} />
            : api.items.length > 3 && <button type="button" className="br-lk" onClick={() => setQ('')}>{T.find}</button>}
          {api.items.length > 0 && <button type="button" className="br-lk br-gold" disabled={busy} onClick={file}>{busy ? T.filing : T.file}</button>}
          <button type="button" className="br-lk" onClick={onBack}>→ {T.back}</button>
        </nav>
      </header>
      <div className={`br-bk br-home bn-bk${item ? ' on' : ''}`} data-testid="my-notes">
        <section className="bn-ls" ref={list} aria-label={T.title}>
          {!api.items.length ? <p className="bn-no"><b>{T.none}</b>{T.noneHint}</p> : (
            <>
              <div className="bn-fl" role="group" aria-label="النوع">
                {['all', 'ask', 'note', 'mark'].filter((k) => k === 'all' || n[k] > 0).map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{T.filter[k]} {n[k]}</button>)}
              </div>
              {!shown.length && <p className="bn-no" role="status">{T.noneFound}</p>}
              {byChapter(shown, chapters).map((g) => (
                <section key={g.key}>
                  <h2>{g.title}</h2>
                  <ul>{g.items.map((x) => (
                    <li key={x.id}><button type="button" className={`bn-rw${x.fresh ? ' new' : ''}`} aria-current={open?.id === x.id || undefined} onClick={() => onPicked(x.id)}>
                      <NoteIcon kind={x.kind} /><span><b>{x.kind === 'ask' ? x.text : x.quote}</b>{x.kind === 'ask' ? <small>{x.quote}</small> : x.text && <small>{x.text}</small>}</span><em>{T.state[x.state]}</em>
                    </button></li>
                  ))}</ul>
                </section>
              ))}
            </>
          )}
        </section>
        <section className="bn-dt" ref={detail} tabIndex={-1} aria-live="polite" style={{ outline: 0 }}>
          {open && (
            <>
              <button type="button" className="br-lk bn-back" onClick={back}>→ {T.title}</button>
              <h2>{chapter?.title || open.chapter_title}</h2>
              <Quote text={open.quote} />
              {!chapter && <p className="bn-who">{T.goneChapter}</p>}
              {open.kind === 'ask' && <Thread key={open.id} item={fresh} api={api} chapter={chapter}>{place}</Thread>}
              {open.kind === 'mark' && <div className="bn-go">{place}<button type="button" className="br-lk" onClick={async () => { const r = await api.remove(open.id); say(r?.success ? T.unmarked : r?.message || T.error.busy); if (r?.success) onPicked(null); }}>{T.unmark}</button></div>}
              {open.kind === 'note' && (edit
                ? <NoteForm key={open.id} item={open} spotKey={open.id} onSave={async (t) => { const r = await api.edit(open.id, t); if (r?.success) { say(T.saved); setEdit(false); } return r; }} onRemove={async () => { const r = await api.remove(open.id); if (r?.success) { say(T.removed); onPicked(null); } return r; }} />
                : <div className="bn-th"><div><h4>{T.noteTitle}</h4><p>{open.note}</p></div><div className="bn-go">{chapter && <button type="button" className="br-bt br-go" onClick={() => onOpen(open)}>{T.openPlace}</button>}<button type="button" className="br-lk" onClick={() => setEdit(true)}>{T.edit}</button></div><p className="bn-who">{T.notePrivate}</p></div>)}
            </>
          )}
        </section>
      </div>
    </>
  );
}
