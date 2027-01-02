// ════════════════════════════════════════════════════════════════
// قطع صفحات العمل اليومي: سطر البند بأيامه، وقائمة اختيار نصية، وشريط المحددين، ونافذة بلا صناديق
// ════════════════════════════════════════════════════════════════
// تصميم اعتمده المالك في 2026-12-26 (المرحلة الخامسة): القائمة الكاملة، والمتوقفون، والمشاركون، ومشاركو الدفعة، والاعتماد
// الجماعي. فعل ذهبي واحد في الشاشة: حين يظهر شريط المحددين يصير الذهبي فيه، ويختفي ذهبي المشهد (daily.css).
import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useEscape } from './ui.jsx';
import { unitAr } from '../../supabase/functions/leaders-api/count-ar.js';

/** كم مضى: «اليوم» و«يوم» و«يومان» كلمة، ومن الثلاثة رقم كبير ووحدته */
export function Days({ n }) {
  if (n == null) return <p className="dy-d" />;
  if (n < 3) return <p className="dy-d is-word">{['اليوم', 'يوم', 'يومان'][Math.max(0, n)]}</p>;
  return <p className="dy-d"><bdi>{n}</bdi> <small>{unitAr(n, 'أيام', 'يومًا')}</small></p>;
}

const pickedAr = (n) => (n === 1 ? 'محدد' : n === 2 ? 'محددان' : unitAr(n, 'محددين', 'محددًا'));

/** قائمة اختيار بشكل نص وسهم، بلا حقل. label: اسمها المسموع */
export function PickList({ label, value, onChange, className = '', children, ...rest }) {
  return (
    <span className={`dy-sel${value ? ' on' : ''}${className ? ` ${className}` : ''}`}>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} {...rest}>{children}</select>
    </span>
  );
}

/** مربع تحديد باسمه الظاهر */
export function PickBox({ checked, onChange, children, some = false, ...rest }) {
  const el = useRef(null);
  useEffect(() => { if (el.current) el.current.indeterminate = some && !checked; }, [some, checked]);
  return <label className="dy-pick"><input ref={el} type="checkbox" checked={checked} onChange={onChange} {...rest} />{children && <span>{children}</span>}</label>;
}

/**
 * شريط المحددين الداكن أسفل الشاشة.
 * n: عددهم. note: سطر يلي العدد. act: الفعل الذهبي (‎.stg-go‎)، وchildren: أفعال نصية ظاهرة،
 * وmore: بقية الأفعال [{ key, label, title, onClick, disabled }] خلف «إجراءات أخرى».
 */
export function SelDock({ n, unit, note, act, children, more = [], onClear, label = 'أفعال المحددين', testid }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const dock = useRef(null);
  const id = useId();
  const items = more.filter(Boolean);
  // ارتفاعه كما هو فعلًا (يلتف في الشاشة الضيقة)، فلا يغطي آخر الصفحة ولا رسالته
  useLayoutEffect(() => {
    const el = dock.current, root = document.documentElement;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => root.style.setProperty('--dock-h', `${Math.ceil(el.getBoundingClientRect().height)}px`));
    ro.observe(el);
    return () => { ro.disconnect(); root.style.removeProperty('--dock-h'); };
  }, []);
  useEffect(() => {
    if (!open) return undefined;
    const out = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', out);
    return () => document.removeEventListener('pointerdown', out);
  }, [open]);
  useEscape(() => { setOpen(false); box.current?.querySelector('[aria-expanded]')?.focus(); }, open);
  // الأسهم تمشي على البنود وتدور، والسهم من الزر يفتح القائمة على أولها
  const arrows = (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    if (!open) { flushSync(() => setOpen(true)); }
    const all = [...box.current.querySelectorAll('.dy-menu button:not(:disabled)')], i = all.indexOf(document.activeElement);
    all[i < 0 ? (step > 0 ? 0 : all.length - 1) : (i + step + all.length) % all.length]?.focus();
  };
  return (
    <div className="dy-dock" ref={dock} role="region" aria-label={label} data-testid={testid}>
      <span className="dy-dock-n" role="status"><b>{n}</b> {unit || pickedAr(n)}{note && <small> {note}</small>}</span>
      {act}
      {children}
      {items.length > 0 && (
        <span className="dy-dock-more" ref={box} onKeyDown={arrows}>
          <button type="button" className="dy-more-btn" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>إجراءات أخرى</button>
          <span id={id} className="dy-menu" hidden={!open}>
            {/* التركيز يعود إلى «إجراءات أخرى» قبل النافذة، فتعيده إليه حين تُغلق */}
            {items.map((x) => <button key={x.key || x.label} type="button" title={x.title} disabled={x.disabled} onClick={() => { box.current?.querySelector('[aria-expanded]')?.focus(); setOpen(false); x.onClick(); }}>{x.label}</button>)}
          </span>
        </span>
      )}
      {onClear && <button type="button" className="dy-clear" onClick={onClear}>إلغاء التحديد</button>}
    </div>
  );
}

/**
 * نافذة بورقة واحدة: عنوان يقول ما سيحدث، ومحتوى يتمرر وحده، وتذييل ثابت فيه الفعل الذهبي.
 * foot: أزرار التذييل (‎.dy-gold‎ للفعل، و‎.dy-txt‎ للبقية، و‎.dy-end‎ لما يُدفع إلى آخر السطر). busy: لا تُغلق أثناء التنفيذ
 */
export function Dlg({ title, sub, foot, onClose, busy = false, wide = false, className = '', testid, children, ...rest }) {
  const id = useId();
  useEscape(() => { if (!busy) onClose(); });
  return (
    <div className="mid-ov dy-ov" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className={`dy-dlg${wide ? ' is-wide' : ''}${className ? ` ${className}` : ''}`} role="dialog" aria-modal="true" aria-labelledby={id} data-testid={testid} {...rest}>
        <div className="dy-dlg-in">
          <h2 id={id}>{title}</h2>
          {sub && <p className="dy-s">{sub}</p>}
          {children}
        </div>
        {foot && <footer>{foot}</footer>}
      </div>
    </div>
  );
}
