// ════════════════════════════════════════════════════════════════
// «كل الأقسام»: لوحة واحدة بكل ما في الإدارة، تُفتح بعرض الصفحة بجوار القائمة، وفوق المحتوى على الهاتف
// ════════════════════════════════════════════════════════════════
// المجموعات من navGroups نفسها والمنصات من PLATFORMS، فلا قائمة ثانية للأقسام. البحث بالاسم وبما كان القسم يُعرف به (TAB_WAS وTAB_KEYWORDS).
import React, { useEffect, useRef, useState } from 'react';
import { Icon } from './nav-icons.jsx';
import { nameScore, norm } from './search.js';
import { TAB_KEYWORDS, TAB_WAS } from './leaders-tabs.js';
import { useEscape } from './ui.jsx';
import { countAr } from '../../supabase/functions/leaders-api/labels.js';

/** before وafter: ما ليس في الأعمدة لأنه ظاهر بجوارها أو بابه من الرئيسية، فيُوجد بالبحث قبلها أو بعدها ولا يُكرَّر.
 *  columns: أعمدة من مجموعات { name, items: [{ key, label, lang, words, on, hidden, badge, open }] }. Tab والعودة بالتركيز من useModalFocus */
export default function AllSections({ id, columns, before = [], after = [], phone, onClose, label, foot }) {
  const [q, setQ] = useState('');
  const box = useRef(null);
  const field = useRef(null);
  // على الهاتف لا يُفتح لوح المفاتيح من نفسه: التركيز على اللوحة، والحقل بلمسته
  useEffect(() => { (phone ? box.current : field.current)?.focus({ preventScroll: true }); }, []); // eslint-disable-line
  const clear = () => { setQ(''); field.current?.focus(); };
  // Esc يمسح البحث أولًا، ثم يغلق اللوحة
  useEscape(() => (q ? clear() : onClose(true)));
  const n = norm(q).trim();
  const found = n ? [...before, ...columns.flat(), ...after].flatMap((g) => g.items.map((x) => ({ ...x, group: g.name })))
    .filter((x) => [x.label, x.group, ...(x.words || []), ...(TAB_WAS[x.key] || []), ...(TAB_KEYWORDS[x.key] || [])].some((t) => norm(t).includes(n)))
    .map((x) => ({ ...x, score: nameScore(n, x.label, TAB_WAS[x.key]) })).sort((a, b) => b.score - a.score) : null;
  const row = (x, group) => (
    <li key={x.key} className={x.on ? 'on' : undefined}>
      <button type="button" aria-current={x.on || undefined} title={x.hidden ? 'مخفي عن المستخدمين' : undefined} onClick={x.open}>
        <span lang={x.lang}>{x.label}</span>{group && <small>{group}</small>}
        {x.hidden && (group ? <small>مخفي عن المستخدمين</small> : <span className="sr-only">، مخفي عن المستخدمين</span>)}
      </button>
      {x.badge}
    </li>
  );
  return (
    <div className="als" id={id} role="dialog" aria-modal="true" aria-label={label} ref={box} tabIndex={-1}>
      <svg className="stg-fx" viewBox="0 0 1204 420" preserveAspectRatio="xMinYMin slice" aria-hidden="true"><path d="M-60 210 170 -60 520 -60 700 210 320 620zM170 -60 230 210 320 620 420 210 520 -60M345 -60 230 210M345 -60 420 210" /></svg>
      <div className="als-in">
        <div className="als-top">
          <label className="als-find"><Icon name="search" /><input ref={field} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="اسم القسم" aria-label="ابحث في الأقسام" autoComplete="off"
            onKeyDown={(e) => { if (e.key === 'Enter' && found?.length) { e.preventDefault(); found[0].open(); } }} /></label>
          <button type="button" className="als-x" onClick={() => onClose(true)}>إغلاق</button>
        </div>
        {found?.length > 0 && <p className="sr-only" role="status">{countAr(found.length, 'قسم واحد', 'قسمان', 'أقسام', 'قسمًا')}</p>}
        {found ? (found.length ? <ul className="als-found" role="list" aria-label="نتائج البحث">{found.map((x) => row(x, x.group))}</ul>
          : <p className="als-none" role="status">لا قسم بهذا الاسم. <button type="button" onClick={clear}>اعرض الأقسام كلها</button></p>)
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
