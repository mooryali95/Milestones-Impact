// دليل لوحة السبرنتات على الشاشة: السطر بجوار القرار، وقرارات كل سبرنت فوق اللوحة، والجولة. النصوص كلها من sprint-guide.js
import React, { useEffect, useRef } from 'react';
import '../sprint-guide.css';

/** القرار ومعه سطره حين يُفتح الشرح، والقرار وحده حين يُطوى */
export const Beside = ({ line, children }) => (line ? <div className="sg-cell">{children}<p className="sg-line">{line}</p></div> : children);

export const EachSprint = ({ unit, lines }) => (
  <section className="sg-each" aria-label={`قرارات كل ${unit} والنشر`} data-testid="sg-each">
    <dl>{lines.map((x) => <div key={x.key}><dt>{x.title}</dt><dd>{x.text}</dd></div>)}</dl>
  </section>
);

/** خطوة من الجولة في مجرى الصفحة تحت ما تشير إليه، بلا طبقة تحجب اللوحة. auto: ظهرت وحدها، فلا تأخذ التركيز */
export function Tour({ steps, i, auto, onStep, onClose }) {
  const at = steps[i].at;
  const ref = useRef(/** @type {HTMLHeadingElement | null} */ (null));
  useEffect(() => {
    if (auto && i === 0) return;
    ref.current?.focus({ preventScroll: true });
    ref.current?.closest('.sg-tour')?.scrollIntoView?.({ block: at === 'board' ? 'start' : 'nearest' });
  }, [i, at, auto]);
  const s = steps[i];
  const last = i === steps.length - 1;
  return (
    <section className="sg-tour" aria-labelledby="sg-tour-h" data-testid="sb-tour" onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); onClose(); } }}>
      <h3 id="sg-tour-h" ref={ref} tabIndex={-1}>{s.title} <small>{i + 1} من {steps.length}</small></h3>
      <p>{s.text}</p>
      <div className="sg-acts">
        <button type="button" className="btn-sm primary" onClick={() => (last ? onClose() : onStep(i + 1))}>{last ? 'ابدأ البناء' : 'التالي'}</button>
        {i > 0 && <button type="button" className="sg-link" onClick={() => onStep(i - 1)}>السابق</button>}
        {!last && <button type="button" className="sg-link" onClick={onClose}>أغلق الجولة</button>}
      </div>
    </section>
  );
}
