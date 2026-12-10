// ترويسة واحدة لكل الأدوار (المرحلة 3 من تصور سهولة الاستخدام)، بنسق «العلامة المؤيَّدة»: رمز العلامة الفرعية واسم اللوحة
// أولًا، ثم ما يمرره صاحبها (التنقل والوارد وملفي)، ثم أفعال الحساب، ثم فاصل رفيع وشعار المنظومة الأم صغيرًا في آخرها. الشاشة التي تملك أفعال حسابها (لوحة الخبير والجهة)
// ترسلها إلى آخر الترويسة بـ HeaderActions، فيجد كل دور «خروج» في الموضع نفسه.
import React, { createContext, useContext, useState } from 'react';
import { createPortal } from 'react-dom';
import { PmLeadersSymbol } from './BrandMark.jsx';

const Slot = createContext(null);

export function HeaderActions({ children }) {
  const el = useContext(Slot);
  // خارج الترويسة (اختبار وحدة أو صفحة بلا TopBar) تُعرض الأفعال في مكانها فلا يضيع «خروج»
  if (el === null) return children;
  return el ? createPortal(children, el) : null;
}

// children: ما بعد الترويسة مما قد يرسل أفعالًا إليها، ويُمرَّر في slot ما يُعرض داخلها قبل الفاصل
// tag: اسم اللوحة بجوار رمز العلامة الفرعية؛ tagHref/onTagClick تجعله رابط «بيت» اللوحة (tagLabel اسمه المقروء)
// logo: ما يلي الاسم في البداية (شعار الجهة مثلًا). master: شعار المنظومة الأم في آخر الترويسة بعد فاصل رفيع
export default function TopBar({ logo = null, tag, tagHref, onTagClick, tagLabel, items = null, end = null, master = null, style, children }) {
  const [el, setEl] = useState(undefined);
  return (
    <Slot.Provider value={el}>
      <header className="topbar" style={style}>
        <div className="topbar-in">
          {/* رمز العلامة الفرعية (المعيَّنات الثلاثة) قبل اسم اللوحة، زخرفيًا. على الهاتف والتابلت يبقى الرمز ويُطوى الاسم */}
          {tag && (tagHref
            ? <a className="tag topbar-home" href={tagHref} onClick={onTagClick} aria-label={tagLabel || tag}><PmLeadersSymbol /><span className="tag-text">{tag}</span></a>
            : <span className="tag"><PmLeadersSymbol /><span className="tag-text">{tag}</span></span>)}
          {logo}
          {items}
          <span className="spacer" />
          <span className="topbar-end" ref={setEl}>{end}</span>
          {master && <span className="topbar-master"><span className="topbar-sep" aria-hidden="true" />{master}</span>}
        </div>
      </header>
      {children}
    </Slot.Provider>
  );
}
