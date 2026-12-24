// لوحة الكتاب الواحدة: البحث في الكتاب كله، والعلامات، وشكل النص. نافذة أصلية تحبس التركيز وتعيده وتُغلق بـEsc
import React, { useEffect, useRef, useState } from 'react';
import { call } from '../api.js';
import { FONTS, normalizeAr, SIZES, SPACINGS, THEMES } from '../../../shared/master-book/reader.js';

const TITLE = { find: 'ابحث في الكتاب', marks: 'علاماتي', text: 'شكل النص' };
export default function BookPanel({ kind, list, marks, prefs, onPrefs, onOpen, onClose }) {
  const ref = useRef(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) { if (d.showModal) d.showModal(); else d.setAttribute('open', ''); } }, []);
  return (
    <dialog ref={ref} className="br-pn" aria-labelledby="br-pn-t" onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <header><h2 id="br-pn-t">{TITLE[kind]}</h2><button type="button" className="br-lk br-ink" onClick={onClose}>أغلق</button></header>
      {kind === 'find' && <Find onOpen={onOpen} />}
      {kind === 'marks' && (
        <ul className="br-hits">
          {marks.map((m) => {
            const c = list.find((x) => x.id === m.id);
            return <li key={`${m.id}${m.section}`}><button type="button" onClick={() => onOpen(m.id, m.section)}><b>{m.section || c.title}</b>{m.section && <small>{c.title}</small>}</button></li>;
          })}
        </ul>
      )}
      {kind === 'text' && (
        <div className="br-aas">
          <Pick label="الحجم" name="size" value={prefs.size} onPick={(size) => onPrefs({ size })} items={SIZES.map((n, i) => [n, <span key={n} style={{ fontSize: `${n}px` }}>أ</span>, `الحجم ${i + 1} من ${SIZES.length}`])} />
          <Pick label="الورق" name="theme" value={prefs.theme} onPick={(theme) => onPrefs({ theme })} items={THEMES} />
          <Pick label="الأسطر" name="spacing" value={prefs.spacing} onPick={(spacing) => onPrefs({ spacing })} items={SPACINGS} />
          <Pick label="الخط" name="font" value={prefs.font} onPick={(font) => onPrefs({ font })} items={FONTS} />
        </div>
      )}
    </dialog>
  );
}

function Pick({ label, name, value, items, onPick }) {
  return (
    <fieldset>
      <legend>{label}</legend>
      <div>{items.map(([k, t, aria]) => <label key={k}><input type="radio" name={`br-${name}`} checked={value === k} aria-label={typeof aria === 'string' ? aria : undefined} onChange={() => onPick(k)} /><span>{t}</span></label>)}</div>
    </fieldset>
  );
}

function Find({ onOpen }) {
  const [q, setQ] = useState('');
  const [r, setR] = useState(null);
  useEffect(() => {
    if (normalizeAr(q).length < 2) { setR(null); return undefined; }
    let live = true;
    const t = setTimeout(async () => {
      const x = await call('handbook.search', { q });
      if (live) setR(x.success ? { q, hits: x.hits } : { q, error: x.message });
    }, 350);
    return () => { live = false; clearTimeout(t); };
  }, [q]);
  return (
    <>
      <input className="br-q" type="search" enterKeyHint="search" aria-label="كلمة أو عبارة" placeholder="كلمة أو عبارة من الكتاب" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      <p className="br-st" role="status">{r?.error || (r ? (r.hits.length ? '' : `لا نتيجة لعبارة «${r.q}». جرّب كلمة أقصر.`) : normalizeAr(q).length >= 2 ? 'نبحث في كتابك…' : '')}</p>
      <ul className="br-hits">
        {(r?.hits || []).map((h, i) => (
          <li key={i}><button type="button" onClick={() => onOpen(h.id, h.section)}>
            <b>{h.section || h.chapter}</b>{h.section && <small>{h.chapter}</small>}
            {h.snip && <span>{h.snip.before}<mark>{h.snip.match}</mark>{h.snip.after}</span>}
          </button></li>
        ))}
      </ul>
    </>
  );
}
