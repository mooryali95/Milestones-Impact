// قطع تبويبات الفريق الثلاثة: ورقتها، وجملة الحال، وصف العلامات (علامة لكل واحد)
import React from 'react';
import { useWide } from './ui.jsx';
import './cohort-team.css';

// فوق هذا العدد تصير العلامات شريطًا متصلًا بالنسبة نفسها، فلا تتلاصق حتى لا تُعدّ
export const MARKS_MAX = 60;
/** أجزاء السطر بفواصل: نصوص الحمل والنطاق المشتركة تفصل بنقطة وسطى */
export const joinAr = (xs) => [...new Set(xs.filter(Boolean))].join('، ').replaceAll(' · ', '، ');

/** علامة لكل واحد بلون فئته. parts: [{ n, tone }]، وsolid: شريط متصل */
export function Marks({ parts, solid = false, share = 1 }) {
  const list = parts.filter((p) => p.n > 0);
  return (
    <span className={`tm-marks${solid ? ' is-solid' : ''}`} style={{ '--share': share }} aria-hidden="true">
      {solid ? list.map((p) => <i key={p.tone} className={`is-${p.tone}`} style={{ flexGrow: p.n }} />)
        : list.flatMap((p) => Array.from({ length: p.n }, (_, i) => <i key={`${p.tone}${i}`} className={`is-${p.tone}`} />))}
    </span>
  );
}

/** جملة الحال وسطرها، وفعلها بجانبها */
export function Lead({ say, sub, late = false, children, ...rest }) {
  return (
    <div className="tm-lead" {...rest}>
      <div><h2 className={late ? 'is-late' : undefined}>{say}</h2>{sub && <p>{sub}</p>}</div>
      {children && <div className="tm-lead-a">{children}</div>}
    </div>
  );
}

// علامة لكل واحد وتحتها من يتولاه أو حاله. من ضاقت حصته أو كثرت الحصص: سطر لكل حصة بدل أعمدة لا يتسع لها الاسم
/** @param {{ lanes: { key: string, n: number, tone: string, name: string, note?: any }[], label: string }} x */
export function Lanes({ lanes, label, ...rest }) {
  const wide = useWide('(min-width: 821px)');
  const total = lanes.reduce((a, l) => a + l.n, 0);
  if (!total) return null;
  const top = Math.max(...lanes.map((l) => l.n));
  const rows = lanes.length > 1 && (lanes.length > (wide ? 4 : 3) || Math.min(...lanes.map((l) => l.n)) / total < (wide ? 0.16 : 0.24));
  return (
    <ol className={`tm-who${rows ? ' is-rows' : ''}`} aria-label={label} {...rest}>
      {lanes.map((l) => (
        <li key={l.key} className={`is-${l.tone}`} style={{ flexGrow: l.n }} data-n={l.n}>
          <Marks parts={[{ n: l.n, tone: l.tone }]} solid={total > MARKS_MAX} share={rows ? l.n / top : 1} />
          <p><b>{l.n}</b><span>{l.name}{l.note && <small>{l.note}</small>}</span></p>
        </li>
      ))}
    </ol>
  );
}

/** ورقة التبويب: التبويبات فوق العمود الرئيسي، والجانبي (إن وُجد) من أعلى الورقة وهو من لوحة التبويب نفسها */
export function Sheet({ tabs, tab, side, sideLabel, children }) {
  return (
    <div className={`stg-pg tm-pg dy${side ? ' has-side' : ''}`}>
      {tabs}
      <div role="tabpanel" id={`ct-panel-${tab}`} aria-labelledby={`ct-tab-${tab}`} className="tm-panel">
        <div className="stg-main">{children}</div>
        {side && <aside className="stg-side" aria-label={sideLabel}>{side}</aside>}
      </div>
    </div>
  );
}
