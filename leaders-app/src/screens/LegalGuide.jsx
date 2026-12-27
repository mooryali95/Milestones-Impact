// ما يعين على قراءة الوثائق القانونية (تصور «شكل يناسب كل صفحة»، المرحلة 4أ): «في هذه الصفحة» بعناوينها روابط، و«أعلى الصفحة».
// ملف مستقل عن Legal.jsx عمدًا: بصمة الموافقة (scripts/legal/policy-digest.mjs) تُحسب على ذلك الملف كله، فتغيير حرف فيه
// نسخة جديدة من السياسة. هذا يقرأ العناوين من الصفحة المعروضة ولا يمس نصها.
import React, { useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { LEGAL_PATH } from '../../../supabase/functions/leaders-api/labels.js';
import '../reading.css';

const slot = (tag) => Object.assign(document.createElement(tag), { className: 'lg-slot' });

export default function LegalGuide() {
  const [at, setAt] = useState(null);   // { top, end, heads }
  useEffect(() => {
    let made = null;
    const place = () => {
      const doc = document.querySelector('article.legal');
      if (!doc || made) return !!made;
      // سجل التغييرات عناوينه أرقام نسخ مرتبة من الأحدث، فلا قائمة لها
      const list = location.pathname.replace(/\/$/, '') === LEGAL_PATH.changes ? [] : [...doc.querySelectorAll('h2')];
      list.forEach((h, i) => { h.id = `s${i + 1}`; h.tabIndex = -1; });
      made = { top: slot('div'), end: slot('div'), heads: list.map((h) => ({ id: h.id, text: h.textContent })) };
      (doc.querySelector('h1 + p') || doc.querySelector('h1')).after(made.top);
      doc.append(made.end);
      setAt(made);
      return true;
    };
    // الوثيقة حزمة تُحمَّل وحدها، فقد تصل بعد هذا المكوّن
    if (place()) return () => { made.top.remove(); made.end.remove(); };
    const see = new MutationObserver(() => { if (place()) see.disconnect(); });
    see.observe(document.body, { childList: true, subtree: true });
    return () => { see.disconnect(); made?.top.remove(); made?.end.remove(); };
  }, []);
  // رابط إلى قسم بعينه من خارج الصفحة: يُهبط عليه بعد أن تأخذ القائمة مكانها فوقه
  useLayoutEffect(() => { if (at && location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView(); }, [at]);
  if (!at) return null;
  const top = (e) => { e.preventDefault(); history.replaceState(null, '', location.pathname); window.scrollTo({ top: 0 }); document.querySelector('nav[aria-label="الوثائق القانونية"] a')?.focus({ preventScroll: true }); };
  return (
    <>
      {at.heads.length > 1 && createPortal(
        <nav className="lg-in" aria-labelledby="lg-in-t"><b id="lg-in-t">في هذه الصفحة</b><ol>{at.heads.map((h) => <li key={h.id}><a href={`#${h.id}`}>{h.text}</a></li>)}</ol></nav>, at.top)}
      {createPortal(<a className="lg-up" href="#" onClick={top}>أعلى الصفحة</a>, at.end)}
    </>
  );
}
