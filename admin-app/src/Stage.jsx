// ════════════════════════════════════════════════════════════════
// رأس الصفحة في لوحة الإدارة: مشهد داكن بجملة واحدة أو رقم واحد، وفعل ذهبي واحد، وتبويبات بأعدادها
// ════════════════════════════════════════════════════════════════
// تصميم اعتمده المالك في 2026-12-24. العنوان المسموع h1 يبقى في PageHeader (التركيز وعنوان المستند) ويُخفى بصريًا
// (‎.stg-body في stage.css)، فاسم الصفحة هنا للعين وحدها. وفي ملف سجل مفتوح جملته اسم السجل، فهي العنوان الأول (useRecordName).
import React, { useEffect, useId, useRef, useState } from 'react';
import { Icon } from './nav-icons.jsx';
import { useRecordName } from './PageHeader.jsx';

const Facets = () => (
  <svg className="stg-fx" viewBox="0 0 1204 420" preserveAspectRatio="xMinYMin slice" aria-hidden="true">
    <path d="M-60 210 170 -60 520 -60 700 210 320 620zM-60 210H700M170 -60 230 210 320 620 420 210 520 -60M345 -60 230 210M345 -60 420 210" />
  </svg>
);

// روابط الرأس الهادئة: سطر على العريض، وعلى الهاتف خلف «المزيد» فلا تزاحم الجملة
// closeOnPick: روابطها تغيّر ما تحتها لا تفتح نافذة، فتُغلق القائمة بعد الاختيار ليُرى أثره
function Links({ children, closeOnPick = false }) {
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
  const pick = (e) => {
    if (!open || !closeOnPick || !e.target.closest('button, a')) return;
    setOpen(false);
    box.current?.querySelector('.stg-more')?.focus();
  };
  return (
    <div className="stg-links" ref={box}>
      <button type="button" className="stg-more" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)} aria-label="المزيد"><Icon name="dots" /></button>
      <div id={id} className={`stg-links-in${open ? ' open' : ''}`} onClick={pick}>{children}</div>
    </div>
  );
}

/** التبويبات: [{ key, label, n, off }]، والعدد بجوار الاسم. n غائب: بلا عدد */
// aria: بادئة معرّفات اللوحات، فيصير الصف تبويبات ARIA (tablist بأسهمه) لصفحة تبدّل لوحة واحدة. وبدونها أزرار تصفية
// فراغ حول التبويب المختار على الهاتف (‎--s-pad‎ في stage.css)
const TAB_EDGE = 22;

export function StageTabs({ tabs, on, onTab, label, aria }) {
  const row = useRef(null);
  const keys = (e) => {
    // من التبويب الذي عليه التركيز، لا من المختار: الرابط قد يغيّر المختار بعد لحظة
    const i = [...row.current.children].indexOf(e.target.closest('button'));
    const to = { ArrowLeft: i + 1, ArrowRight: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (to == null) return;
    e.preventDefault();
    const k = tabs[(to + tabs.length) % tabs.length].key;
    onTab(k);
    document.getElementById(`${aria}-tab-${k}`)?.focus();
  };
  // المختار يبقى ظاهرًا في صف يتمرر على الهاتف، بلا أن تتحرك الصفحة
  useEffect(() => {
    const el = row.current?.querySelector('[aria-pressed="true"], [aria-selected="true"]');
    if (!el || row.current.scrollWidth <= row.current.clientWidth) return;
    // يتحرك الصف وحده: scrollIntoView كان ينزل بالصفحة نفسها على الهاتف حين يكون الصف تحت الشاشة
    const r = row.current.getBoundingClientRect(), t = el.getBoundingClientRect();
    // يبقى بعده فراغ، فلا يلتصق بحافة الشاشة كأنه مقصوص. والأعداد تصل بعد الرسم فتوسّع التبويب، فيُقاس معها من جديد
    if (t.left < r.left + TAB_EDGE) row.current.scrollLeft += t.left - r.left - TAB_EDGE; else if (t.right > r.right - TAB_EDGE) row.current.scrollLeft += t.right - r.right + TAB_EDGE;
  }, [on, tabs.map((t) => t.n ?? '').join()]);
  if (aria) {
    return (
      <div className="stg-tabs" role="tablist" aria-label={label} ref={row} onKeyDown={keys}>
        {tabs.map((t) => (
          <button key={t.key} id={`${aria}-tab-${t.key}`} type="button" role="tab" aria-selected={on === t.key} aria-controls={on === t.key ? `${aria}-panel-${t.key}` : undefined}
            tabIndex={on === t.key ? 0 : -1} onClick={() => onTab(t.key)}>{t.label}{t.n != null && ' '}{t.n != null && <b aria-label={t.hint}>{t.n}</b>}</button>
        ))}
      </div>
    );
  }
  return (
    <div className="stg-tabs" role="group" aria-label={label} ref={row}>
      {tabs.map((t) => (
        <button key={t.key} type="button" aria-pressed={on === t.key} onClick={() => onTab(t.key)}>{t.label}{t.n != null && ' '}{t.n != null && <b>{t.n}</b>}</button>
      ))}
    </div>
  );
}

/**
 * @param {{ title: string, back?: { label: string, onClick: () => void }, links?: any, linksClose?: boolean, num?: any, unit?: string, say?: any, sub?: any,
 *   nav?: any, more?: any, aria?: string, act?: any, act2?: any, fig?: any, low?: boolean, brief?: boolean, plain?: boolean, tabs?: any[], on?: string, onTab?: Function, tabsLabel?: string, busy?: boolean }} p
 * nav: ما يحل محل زر الرجوع (تنقل في طابور)، وmore: سطر تحت الوصف، وaria: بادئة معرّفات اللوحات (StageTabs).
 * headRef: مرجع العنوان لمن ينقل التركيز إليه (التنقل بين السجلات).
 * brief: على الهاتف رأس قصير (الاسم والحال والفعل رابطًا) لتبويب غير الأول، فيظهر محتوى التبويب في الشاشة نفسها.
 * num وunit: الرقم الكبير واسمه، وsay: جملة بدله. low: مشهد قصير فعله بجوار جملته. plain: بلا خطوط الأوجه
 */
export function Stage({ title, back, nav, more, aria, links, linksClose, num, unit, say, sub, act, act2, fig, low, brief, plain, tabs, on, onTab, tabsLabel, busy, headRef, id = 'stg-h', className = '' }) {
  // اسم السجل: جملة مشهد له رجوع، بعد وصول بياناته. والرقم أو عنصر مركب ليس اسمًا
  const level = useRecordName((back || nav) && !busy && num == null && typeof say === 'string' ? say : null) ? 1 : undefined;
  return (
    <section className={`stg${low ? ' is-low' : ''}${brief ? ' is-brief' : ''}${tabs ? ' has-tabs' : ''}${className ? ` ${className}` : ''}`} aria-labelledby={id} aria-busy={busy || undefined}>
      {!plain && <Facets />}
      <div className="stg-in">
        <div className="stg-top">
          {nav || (back ? <button type="button" className="stg-back" onClick={back.onClick}><Icon name="back" />{back.label}</button> : <p className="stg-name" aria-hidden="true">{title}</p>)}
          {links && <Links closeOnPick={linksClose}>{links}</Links>}
        </div>
        <div className={`stg-hero${fig ? ' has-fig' : ''}`}>
          <div className="stg-say">
            <div>
              {num != null ? <h2 id={id} className="stg-num"><bdi dir="ltr">{num}</bdi> <span>{unit}</span></h2> : <h2 id={id} ref={headRef} aria-level={level} tabIndex={headRef ? -1 : undefined} className="stg-line" role={busy ? 'status' : undefined}>{say}</h2>}
              {sub && <p className="stg-sub">{sub}</p>}
              {more}
            </div>
            {(act || act2) && <div className="stg-acts">{act}{act2}</div>}
          </div>
          {fig && <div className="stg-fig">{fig}</div>}
        </div>
        {tabs && <StageTabs tabs={tabs} on={on} onTab={onTab} label={tabsLabel || title} aria={aria} />}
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
