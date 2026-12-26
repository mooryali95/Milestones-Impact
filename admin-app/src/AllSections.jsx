// ════════════════════════════════════════════════════════════════
// «كل الأقسام»: لوحة واحدة بكل ما في الإدارة، تُفتح بعرض الصفحة بجوار القائمة، وفوق المحتوى على الهاتف
// ════════════════════════════════════════════════════════════════
// المجموعات من navGroups نفسها والمنصات من PLATFORMS، فلا قائمة ثانية للأقسام. البحث بالاسم وبما كان القسم يُعرف به (TAB_KEYWORDS).
import React, { useEffect, useRef, useState } from 'react';
import { Icon } from './nav-icons.jsx';
import { norm } from './search.js';
import { TAB_KEYWORDS } from './leaders-tabs.js';

const FOCUSABLE = 'input, button:not(:disabled), a[href]';

/** extra: ما يظهر بجوار اللوحة أصلًا (عمود العمل اليومي، أو الشريط السفلي)، فيُوجد بالبحث ولا يُكرَّر. columns: أعمدة من مجموعات { name, items: [{ key, label, lang, on, hidden, badge, open }] } */
export default function AllSections({ columns, extra = [], phone, onClose, label, foot }) {
  const [q, setQ] = useState('');
  const box = useRef(null);
  const field = useRef(null);
  // على الهاتف لا يُفتح لوح المفاتيح من نفسه: التركيز على اللوحة، والحقل بلمسته
  useEffect(() => { (phone ? box.current : field.current)?.focus({ preventScroll: true }); }, []); // eslint-disable-line
  const keys = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (q) { setQ(''); field.current?.focus(); } else onClose(true); return; }
    if (e.key !== 'Tab') return;
    const all = [...box.current.querySelectorAll(FOCUSABLE)].filter((x) => x.checkVisibility?.() ?? true);
    const edge = e.shiftKey ? all[0] : all[all.length - 1];
    if (document.activeElement === edge || (e.shiftKey && document.activeElement === box.current)) { e.preventDefault(); (e.shiftKey ? all[all.length - 1] : all[0])?.focus(); }
  };
  const n = norm(q).trim();
  const found = n ? [...extra, ...columns.flat()].flatMap((g) => g.items.map((x) => ({ ...x, group: g.name })))
    .filter((x) => [x.label, x.group, ...(TAB_KEYWORDS[x.key] || [])].some((t) => norm(t).includes(n)))
    .sort((a, b) => Number(!norm(a.label).includes(n)) - Number(!norm(b.label).includes(n))) : null;
  const row = (x, group) => (
    <li key={x.key} className={x.on ? 'on' : undefined}>
      <button type="button" aria-current={x.on ? 'page' : undefined} onClick={x.open}>
        <span lang={x.lang}>{x.label}</span>{group && <small>{group}</small>}
        {x.hidden && group && <small>مخفي عن المستخدمين</small>}
      </button>
      {x.badge}
    </li>
  );
  return (
    <div className="als" role="dialog" aria-modal="true" aria-label={label} ref={box} tabIndex={-1} onKeyDown={keys}>
      <svg className="stg-fx" viewBox="0 0 1204 420" preserveAspectRatio="xMinYMin slice" aria-hidden="true"><path d="M-60 210 170 -60 520 -60 700 210 320 620zM170 -60 230 210 320 620 420 210 520 -60M345 -60 230 210M345 -60 420 210" /></svg>
      <div className="als-in">
        <div className="als-top">
          <label className="als-find"><Icon name="search" /><input ref={field} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="اسم القسم" aria-label="ابحث في الأقسام" autoComplete="off"
            onKeyDown={(e) => { if (e.key === 'Enter' && found?.length) { e.preventDefault(); found[0].open(); } }} /></label>
          {!phone && <button type="button" className="als-x" onClick={() => onClose(true)}>إغلاق</button>}
        </div>
        {found ? (found.length ? <ul className="als-found" role="list" aria-label="نتائج البحث">{found.map((x) => row(x, x.group))}</ul>
          : <p className="als-none" role="status">لا قسم بهذا الاسم. <button type="button" onClick={() => { setQ(''); field.current?.focus(); }}>اعرض الأقسام كلها</button></p>)
          : <div className="als-cols">{columns.map((c, i) => (
            <div key={i}>{c.filter((g) => g.items.length).map((g) => (
              <section key={g.name} aria-label={g.name}><h2>{g.name}</h2><ul role="list">{g.items.map((x) => row(x))}</ul></section>
            ))}</div>
          ))}</div>}
        {foot}
      </div>
    </div>
  );
}
