// ════════════════════════════════════════════════════════════════
// مكتبة الخبير: صفحة في بوابته بقارئ مكتبة المشارك نفسه (المرحلة 4 من تصور الكتب، بدأها المالك 2026-12-29)
// ════════════════════════════════════════════════════════════════
// النصوص في xp-library.js، والقائمة والقارئ في Library.jsx. الموضع والعلامات وشكل النص على جهازه، ولا يُرسل من هذه الصفحة شيء.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useBookPrefs } from '../book-prefs.js';
import { useHistoryLayer } from '../history-layer.js';
import { expertLibrary, XP_GROUPS } from '../xp-library.js';
import { usePhone } from '../xp-sheet.js';
import { LibraryView } from './Library.jsx';

const WIDE = '(min-width: 1080px) and (min-height: 620px)';
const PHONE = '(max-width: 759px)';

// who: ملف الخبير. service: يخدم في الرحلة. book: له وصول إلى الكتاب الأم، وonBook يفتحه. onBack وbackLabel: طريق العودة إلى ما فُتحت منه
// title وsub: رأس الصفحة، ولعضو اللجنة بلا دور هي صفحته كلها فرأسها اسمه
export default function XpLibrary({ who, service = true, book = false, onBook, onBack = null, backLabel = '', title = 'المكتبة', sub = '' }) {
  const items = useMemo(() => expertLibrary({ service, book }), [service, book]);
  const spread = usePhone(WIDE), phone = usePhone(PHONE);
  const [prefs, keep] = useBookPrefs('expert', who.email || who.full_name);
  const [open, setOpen] = useState(null);
  // النص المفتوح طبقة في سجل المتصفح: زر الرجوع يعيد إلى قائمة المكتبة لا خارجها
  useHistoryLayer('lib', open?.id || null, (id) => setOpen((x) => (!id ? null : x?.id === id ? x : { id, section: prefs.lib?.id === id ? prefs.lib.section : '' })));
  // الرجوع من نص إلى القائمة يبدأ من أعلاها: البوابة تتولى موضع التمرير، فلا يعيده المتصفح
  const read = useRef(false);
  useEffect(() => { if (read.current && !open) { try { window.scrollTo(0, 0); } catch { /* بيئة بلا تمرير */ } } read.current = !!open; }, [!open]);
  const stamp = useMemo(() => `${who.full_name} · ${new Date().toLocaleDateString('en-CA')}`, [who.full_name]);
  const head = (
    <header className="book-hero br-hd">
      <h1>{title}</h1>
      {onBack ? <button type="button" className="br-lk" onClick={onBack}>{backLabel}</button> : sub && <p>{sub}</p>}
    </header>
  );
  return <LibraryView {...{ items, open, phone, spread, prefs, keep, stamp, head }} groups={XP_GROUPS} title={title === 'المكتبة' ? 'المحتويات' : 'المكتبة'} onOpen={setOpen} onScreen={onBook} />;
}
