import React, { createContext, useContext, useEffect, useRef } from 'react';

// عنوان القسم المعروض في h1 (PageHeader). ScreenHead لا يكرر عنوانًا يطابقه فلا يظهر الاسم مرتين ولا يتكرر في شجرة العناوين.
export const SectionTitle = createContext(null);

// السجل المفتوح داخل القسم (دفعة أو خبير أو جهة أو مشارك): مشهده يعلن اسمه (Stage.jsx)، فيسبق اسم القسم في عنوان المستند،
// ويصير اسمه عنوان الصفحة الأول والقسم الثاني، فلا تتشابه الألسنة المفتوحة ولا سجل الرجوع. القيمة دالة الإعلان، وnull خارج السجلات
export const RecordName = createContext(null);
export function useRecordName(name) {
  const set = useContext(RecordName);
  useEffect(() => {
    if (!set || !name) return undefined;
    set(name);
    return () => set(null);
  }, [set, name]);
  return !!set && !!name;
}

// ترويسة الصفحة الموحدة لكل شاشات لوحة الإدارة (المرحلة 4 من تصور 2026-11-26):
// عنوان h1 يستقبل التركيز عند الانتقال إلى الشاشة، ووصف خاص بها اختياري، ومنطقة إجراءات، وشارة حالة اختيارية.
// النطاق (مثل leaders.sunkvalue.com) لا يُكتب في الترويسة، بل في عنوان المستند.
export const APP_TITLE = 'لوحة الإدارة — Milestone Impact';

export function docTitle(title, domain) {
  const t = String(title || '').trim();
  const d = String(domain || '').trim();
  if (!t) return APP_TITLE;
  return `${t}${d ? ` (${d})` : ''} · ${APP_TITLE}`;
}

// أول ترويسة في الجلسة لا تسحب التركيز (تحميل الصفحة يبدأ من أعلاها طبيعيًا)، وما بعدها انتقال بين الشاشات فيستقبل h1 التركيز
// القرار يقوم على تغير موضع الصفحة لا على أول تركيب: إعادة تركيب الشاشة نفسها (تغير الصلاحية) لا تسحب التركيز
const here = () => (typeof location === 'undefined' ? '' : location.href);
let lastHref = here();
export function __resetPageHeaderFocus() { lastHref = here(); }

// mark: رمز علامة فرعية صغير قبل العنوان (زخرفي aria-hidden)، ولا يدخل عنوان المستند
// record: اسم السجل المفتوح في عنوان المستند. under: عنوان السجل هو الأول، فاسم القسم ثانٍ (بالمستوى وحده، فلا يضيع التركيز عليه)
export function PageHeader({ title, eyebrow, desc, actions, status, domain, mark, record, under = false }) {
  const h1 = useRef(null);
  useEffect(() => {
    const h = here();
    if (h !== lastHref) h1.current?.focus({ preventScroll: true });
    lastHref = h;
  }, []);
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const prev = document.title;
    document.title = docTitle(record ? `${record}، ${title}` : title, domain);
    return () => { document.title = prev; };
  }, [title, domain, record]);
  return (
    <header className="page-header">
      <div className="page-header-left">
        {eyebrow && <div className="page-eyebrow">{eyebrow}</div>}
        <h1 className="page-title" tabIndex={-1} ref={h1} aria-level={under ? 2 : undefined}>{mark}{title}</h1>
        {desc && <div className="page-title-ar" title={typeof desc === 'string' ? desc : undefined}>{desc}</div>}
      </div>
      {status && <span className="la-chip page-status">{status}</span>}
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}

// ترويسة الشاشة داخل القسم (المرحلة 18، الترويسة الموحدة للكتاب الأم وكتاب القائد والرحلة): بلا بطل داكن.
// h2 لأن h1 في PageHeader للقسم كله، وسطر وصف خاص بها اختياري، وسطر حالة (status) وإجراءات اختيارية.
export function ScreenHead({ title, desc, status, actions }) {
  const section = useContext(SectionTitle);
  const dup = section != null && title === section;
  return (
    <header className="screen-head">
      <div className="screen-head-main">
        {!dup && <h2 className="screen-head-title">{title}</h2>}
        {desc && <p className="screen-head-desc">{desc}</p>}
      </div>
      {actions && <div className="screen-head-acts">{actions}</div>}
      {status && <div className="screen-head-status">{status}</div>}
    </header>
  );
}
