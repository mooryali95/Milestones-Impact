// ════════════════════════════════════════════════════════════════
// المكتبة في اللوحة: قائمة واحدة بكل ما يُقرأ في المنصة، بقارئ مكتبة المشارك نفسه (اعتمد المالك صورتها 2026-12-28)
// ════════════════════════════════════════════════════════════════
// النصوص وحالها في library-items.js. النص المفتوح في العنوان (‎#/leaders/library/<النص>‎) فالرابط والتحديث والرجوع تعمل، والموضع والعلامات
// على جهاز المدير. القراءة داخل إطار اللوحة بارتفاعه، والقائمة بارتفاع بنودها فلا تمرير داخل تمرير.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useBookPrefs } from '../../../leaders-app/src/book-prefs.js';
import { LibraryView } from '../../../leaders-app/src/screens/Library.jsx';
import { useBox } from '../../../shared/master-book/use-box.js';
import { adminLibrary, GROUPS } from '../library-items.js';
import '../../../shared/master-book/master-book.css';
import '../../../shared/master-book/open-book.css';
import '../library.css';

export default function LibraryScreen({ reader, textId = null, onOpen, onBook }) {
  const items = useMemo(() => adminLibrary(), []);
  const root = useRef(null);
  const { w, h } = useBox(root);
  const [prefs, keep] = useBookPrefs('admin-library', reader);
  // القسم المطلوب من البحث أو العلامات أو آخر موضع، والنص نفسه من العنوان
  const [spot, setSpot] = useState(null);
  // العودة إلى القائمة تنسيه، فالتقدم بزر المتصفح يفتح النص حيث وقف القارئ لا حيث فتحه أول مرة
  useEffect(() => { if (!textId) setSpot(null); }, [textId]);
  const text = items.find((t) => t.id === textId && !t.open);
  const open = text ? (spot?.id === text.id ? spot : { id: text.id, section: prefs.lib?.id === text.id ? prefs.lib.section : '', n: 0 }) : null;
  const go = (o) => { setSpot(o); if (o?.id !== textId) onOpen(o?.id || null); };
  const spread = w >= 940 && h >= 560;
  const phone = w > 0 && w < 760;
  const frame = { root, cls: `ob${text ? (spread ? ' ob-two' : ' ob-flow') : ''}${phone ? ' ob-phone' : ''}`, style: { '--ob-w': `${w || 1000}px` } };
  return (
    <div className={`mbs lbs${text ? '' : ' lbs-home'}`}>
      <div className="mbs-frame"><div className="mb-root place-admin" ref={root}>
        {w > 0 && <LibraryView {...{ items, open, phone, spread, prefs, keep, frame }} groups={GROUPS} title="المحتويات" first="المرجع الأول" onOpen={go} onScreen={onBook} />}
      </div></div>
    </div>
  );
}
