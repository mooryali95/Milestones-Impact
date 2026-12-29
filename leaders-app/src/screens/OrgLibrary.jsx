// ════════════════════════════════════════════════════════════════
// دليل مسؤول الجهة: يُفتح من لوحته بقارئ المكتبة نفسه (المرحلة 4 من تصور الكتب، بدأها المالك 2026-12-29)
// ════════════════════════════════════════════════════════════════
// له نص واحد، فيُفتح كتابه مباشرة بلا قائمة من بند واحد، و«→» يعيده إلى لوحته. الموضع والعلامات على جهازه، ولا يُرسل من هنا شيء.
// على الحاسوب يأخذ شريط اللوحة الجانبي من عرض الشاشة، فالكتاب في إطار يُقاس عرضه هو (ككتاب الإدارة)، وعلى الهاتف صفحة كاملة.
import React, { useMemo, useRef, useState } from 'react';
import { useBox } from '../../../shared/master-book/use-box.js';
import { useBookPrefs } from '../book-prefs.js';
import { ORG_GROUPS, orgGuide } from '../org-library.js';
import { usePhone } from '../xp-sheet.js';
import { LibraryView } from './Library.jsx';
import '../../../shared/master-book/open-book.css';

// شرط الشريط الجانبي نفسه (org-view.css)
const RAIL = '(min-width: 1024px)';

export default function OrgLibrary({ who, onBack, backLabel }) {
  const items = useMemo(() => [orgGuide()], []);
  const rail = usePhone(RAIL);
  const root = useRef(null);
  const { w, h } = useBox(root);
  const [prefs, keep] = useBookPrefs('org', who.email || who.full_name);
  const [open, setOpen] = useState({ id: items[0].id, section: prefs.lib?.id === items[0].id ? prefs.lib.section : '' });
  const stamp = useMemo(() => `${who.full_name || ''} · ${new Date().toLocaleDateString('en-CA')}`, [who.full_name]);
  const spread = rail && w >= 940 && h >= 560;
  const frame = rail ? { root, cls: `ob ${spread ? 'ob-two' : 'ob-flow'}`, style: { '--ob-w': `${w || 1000}px` } } : null;
  return (
    <div className={rail ? 'og-lib' : undefined} ref={root}>
      {(!rail || w > 0) && <LibraryView key={rail ? 'frame' : 'page'} {...{ items, open, spread, prefs, keep, stamp, backLabel, frame }} groups={ORG_GROUPS} find="ابحث في الدليل" onOpen={(o) => (o ? setOpen(o) : onBack())} />}
    </div>
  );
}
