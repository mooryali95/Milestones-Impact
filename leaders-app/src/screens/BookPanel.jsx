// لوحة الكتاب الواحدة: البحث في الكتاب كله، والعلامات، وشكل النص، وأقسام الباب المفتوح مع أدواته (here). نافذة أصلية تحبس التركيز وتعيده وتُغلق بـEsc
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { call } from '../api.js';
import { sectionLabel } from './BookText.jsx';
import { FONTS, normalizeAr, SIZES, SPACINGS, THEMES } from '../../../shared/master-book/reader.js';

const TITLE = { marks: 'علاماتي', text: 'شكل النص' };
// الكتاب يبحث فيه الخادم، والمكتبة (Library.jsx) تبحث في نصوصها المفتوحة أمامه
const BOOK = { find: 'ابحث في الكتاب', hint: 'كلمة أو عبارة من الكتاب', busy: 'نبحث في كتابك…', one: 'هذا الباب', search: (q) => call('handbook.search', { q }) };
export default function BookPanel({ kind, list, marks, prefs, onPrefs, onOpen, onClose, here = null, place = BOOK }) {
  const ref = useRef(null);
  // الإغلاق بـclose قبل أن تُزال النافذة: به وحده يعيد المتصفح التركيز إلى الزر الذي فتحها
  useLayoutEffect(() => {
    const d = ref.current;
    if (!d.open) { if (d.showModal) d.showModal(); else d.setAttribute('open', ''); }
    return () => { if (d.open) d.close?.(); };
  }, []);
  return (
    <dialog ref={ref} className="br-pn" aria-labelledby="br-pn-t" onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <header><h2 id="br-pn-t">{kind !== 'here' ? TITLE[kind] || place.find : here?.heads.length ? `القسم ${here.at + 1} من ${here.heads.length}` : place.one}</h2><button type="button" className="br-lk br-ink" onClick={onClose}>أغلق</button></header>
      {kind === 'here' && here && (
        <>
          <ol className="br-secs">
            {here.heads.map((k, i) => <li key={k}><button type="button" aria-current={i === here.at ? 'true' : undefined} onClick={() => onOpen(here.id, k)}>{sectionLabel(k)}</button></li>)}
          </ol>
          <div className="br-acts">
            <button type="button" className="br-lk br-ink" onClick={here.onFind}>{place.find}</button>
            <button type="button" className="br-lk br-ink" onClick={here.onMark}>{here.marked ? 'أزل العلامة' : 'ضع علامة هنا'}</button>
            {here.onNotes && <button type="button" className="br-lk br-ink" onClick={here.onNotes}>ملاحظاتي</button>}
          </div>
        </>
      )}
      {kind === 'find' && <Find place={place} onOpen={onOpen} />}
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

function Find({ place, onOpen }) {
  const [q, setQ] = useState('');
  const [r, setR] = useState(null);
  useEffect(() => {
    if (normalizeAr(q).length < 2) { setR(null); return undefined; }
    let live = true;
    const t = setTimeout(async () => {
      const x = await place.search(q);
      if (live) setR(x.success ? { q, hits: x.hits } : { q, error: x.message });
    }, 350);
    return () => { live = false; clearTimeout(t); };
  }, [q]);
  return (
    <>
      <input className="br-q" type="search" enterKeyHint="search" aria-label="كلمة أو عبارة" placeholder={place.hint} value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      <p className="br-st" role="status">{r?.error || (r ? (r.hits.length ? '' : `لا نتيجة لعبارة «${r.q}». جرّب كلمة أقصر.`) : normalizeAr(q).length >= 2 ? place.busy : '')}</p>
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
