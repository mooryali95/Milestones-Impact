// ════════════════════════════════════════════════════════════════
// رأس الصفحة في لوحة الإدارة: مشهد داكن بجملة واحدة أو رقم واحد، وفعل ذهبي واحد، وتبويبات بأعدادها
// ════════════════════════════════════════════════════════════════
// تصميم اعتمده المالك في 2026-12-24. العنوان المسموع h1 يبقى في PageHeader (التركيز وعنوان المستند) ويُخفى بصريًا
// (‎.stg-body في stage.css)، فاسم الصفحة هنا للعين وحدها.
import React, { useEffect, useId, useRef, useState } from 'react';
import { Icon } from './nav-icons.jsx';

const Facets = () => (
  <svg className="stg-fx" viewBox="0 0 1204 420" preserveAspectRatio="xMinYMin slice" aria-hidden="true">
    <path d="M-60 210 170 -60 520 -60 700 210 320 620zM-60 210H700M170 -60 230 210 320 620 420 210 520 -60M345 -60 230 210M345 -60 420 210" />
  </svg>
);

// روابط الرأس الهادئة: سطر على العريض، وعلى الهاتف خلف «المزيد» فلا تزاحم الجملة
function Links({ children }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const id = useId();
  useEffect(() => {
    if (!open) return undefined;
    const out = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') { setOpen(false); box.current?.querySelector('.stg-more')?.focus(); } };
    document.addEventListener('pointerdown', out);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', out); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <div className="stg-links" ref={box}>
      <button type="button" className="stg-more" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)} aria-label="المزيد"><Icon name="dots" /></button>
      <div id={id} className={`stg-links-in${open ? ' open' : ''}`}>{children}</div>
    </div>
  );
}

/** التبويبات: [{ key, label, n, off }]، والعدد بجوار الاسم. n غائب: بلا عدد */
export function StageTabs({ tabs, on, onTab, label }) {
  const row = useRef(null);
  // المختار يبقى ظاهرًا في صف يتمرر على الهاتف، بلا أن تتحرك الصفحة
  useEffect(() => {
    const el = row.current?.querySelector('[aria-pressed="true"]');
    if (el && row.current.scrollWidth > row.current.clientWidth) el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [on]);
  return (
    <div className="stg-tabs" role="group" aria-label={label} ref={row}>
      {tabs.map((t) => (
        <button key={t.key} type="button" aria-pressed={on === t.key} onClick={() => onTab(t.key)}>{t.label}{t.n != null && <b>{t.n}</b>}</button>
      ))}
    </div>
  );
}

/**
 * @param {{ title: string, back?: { label: string, onClick: () => void }, links?: any, num?: any, unit?: string, say?: any, sub?: any,
 *   act?: any, act2?: any, fig?: any, low?: boolean, plain?: boolean, tabs?: any[], on?: string, onTab?: Function, tabsLabel?: string, busy?: boolean }} p
 * num وunit: الرقم الكبير واسمه، وsay: جملة بدله. low: مشهد قصير فعله بجوار جملته. plain: بلا خطوط الأوجه
 */
export function Stage({ title, back, links, num, unit, say, sub, act, act2, fig, low, plain, tabs, on, onTab, tabsLabel, busy, id = 'stg-h', className = '' }) {
  return (
    <section className={`stg${low ? ' is-low' : ''}${tabs ? ' has-tabs' : ''}${className ? ` ${className}` : ''}`} aria-labelledby={id} aria-busy={busy || undefined}>
      {!plain && <Facets />}
      <div className="stg-in">
        <div className="stg-top">
          {back ? <button type="button" className="stg-back" onClick={back.onClick}><Icon name="back" />{back.label}</button> : <p className="stg-name" aria-hidden="true">{title}</p>}
          {links && <Links>{links}</Links>}
        </div>
        <div className={`stg-hero${fig ? ' has-fig' : ''}`}>
          <div className="stg-say">
            <div>
              {num != null ? <h2 id={id} className="stg-num"><bdi dir="ltr">{num}</bdi> <span>{unit}</span></h2> : <h2 id={id} className="stg-line" role={busy ? 'status' : undefined}>{say}</h2>}
              {sub && <p className="stg-sub">{sub}</p>}
            </div>
            {(act || act2) && <div className="stg-acts">{act}{act2}</div>}
          </div>
          {fig && <div className="stg-fig">{fig}</div>}
        </div>
        {tabs && <StageTabs tabs={tabs} on={on} onTab={onTab} label={tabsLabel || title} />}
      </div>
    </section>
  );
}

/** جسم الصفحة تحت المشهد: عمود رئيسي، وعمود رملي جانبي اختياري يمتد إلى حافة الشاشة. after: تكملة العمود الرئيسي التي تلي الجانبي على الهاتف */
export function StagePage({ side, sideLabel, after, className = '', children }) {
  return (
    <div className={`stg-pg${side ? ' has-side' : ''}${className ? ` ${className}` : ''}`}>
      <div className="stg-main">{children}</div>
      {side && <aside className="stg-side" aria-label={sideLabel}>{side}</aside>}
      {after && <div className="stg-after">{after}</div>}
    </div>
  );
}
