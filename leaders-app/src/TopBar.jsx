// ترويسة واحدة لكل الأدوار (المرحلة 3 من تصور سهولة الاستخدام): الشعار، ثم اسم اللوحة، ثم ما يمرره صاحبها
// (التنقل والوارد وملفي)، ثم أفعال الحساب في آخرها دائمًا. الشاشة التي تملك أفعال حسابها (لوحة الخبير والجهة)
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
export default function TopBar({ logo, tag, items = null, end = null, style, children }) {
  const [el, setEl] = useState(undefined);
  return (
    <Slot.Provider value={el}>
      <header className="topbar" style={style}>
        <div className="topbar-in">
          {logo}
          {/* رمز العلامة الفرعية (المعيَّنات الثلاثة) قبل اسم اللوحة، زخرفيًا */}
          {tag && <span className="tag"><PmLeadersSymbol />{tag}</span>}
          {items}
          <span className="spacer" />
          <span className="topbar-end" ref={setEl}>{end}</span>
        </div>
      </header>
      {children}
    </Slot.Provider>
  );
}
