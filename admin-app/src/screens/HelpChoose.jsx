// «ساعدني أختار»: أسئلة قصيرة تنتهي بتوصية واحدة بسببها وبديل، تملأ النموذج المفتوح ولا تحفظ شيئًا (قواعدها في journey-advice.js).
// inUse: هل ما زال النموذج على ما اختير؟ من غيّره بيده بعدها لا يُقال له «اخترت»
import React, { useId, useRef, useState } from 'react';
import { answered } from '../journey-advice.js';
import '../help-choose.css';

/** @param {{ questions: readonly any[], advise: (a: any) => { pick: any, alt: any, build?: string }, onUse: (x: any) => void, inUse: (x: any) => boolean }} props */
export default function HelpChoose({ questions, advise, onUse, inUse }) {
  const id = useId();
  const btn = useRef(/** @type {HTMLButtonElement | null} */ (null));
  const [open, setOpen] = useState(false);
  const [a, setA] = useState(/** @type {Record<string, string>} */ ({}));
  const [used, setUsed] = useState(/** @type {any} */ (null));
  const r = answered(questions, a) ? advise(a) : null;
  const use = (x) => { onUse(x); setUsed(x); setOpen(false); btn.current?.focus(); };
  return (
    <div className="hc" data-testid="help-choose">
      <button ref={btn} type="button" className="hc-open" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>ساعدني أختار</button>
      <span className="hc-used" role="status">{used && !open && inUse(used) ? `اخترت ${used.title}` : ''}</span>
      {/* Enter في السؤال لا يرسل النموذج الذي حوله */}
      <div id={id} className="hc-body" hidden={!open} onKeyDown={(e) => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement) e.preventDefault(); }}>
        {open && questions.map((q) => (
          <fieldset key={q.key} className="hc-q">
            <legend>{q.title}</legend>
            {q.options.map((o) => (
              <label key={o.key}><input type="radio" name={`${id}-${q.key}`} checked={a[q.key] === o.key} onChange={() => setA({ ...a, [q.key]: o.key })} />{o.title}</label>
            ))}
          </fieldset>
        ))}
        <div role="status" className="hc-out">
          {open && r && (
            <>
              {r.pick && <div className="hc-pick"><p><b>{r.pick.title}</b></p><p>{r.pick.why}</p><button type="button" className="btn-sm primary" onClick={() => use(r.pick)}>اختر هذا</button></div>}
              {r.alt && <div className="hc-alt"><p>البديل {r.alt.title}</p><p>{r.alt.why}</p><button type="button" className="hc-open" onClick={() => use(r.alt)}>اختر البديل</button></div>}
              {r.build && <p>{r.build}</p>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
