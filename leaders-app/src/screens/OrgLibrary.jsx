// ════════════════════════════════════════════════════════════════
// دليل منسق الجهة: يُفتح من لوحته بقارئ المكتبة نفسه (المرحلة 4 من تصور الكتب، بدأها المالك 2026-12-29)
// ════════════════════════════════════════════════════════════════
// له نص واحد، فيُفتح كتابه مباشرة بلا قائمة من بند واحد، و«→» يعيده إلى لوحته. الموضع والعلامات على جهازه، ولا يُرسل من هنا شيء.
import React, { useMemo, useState } from 'react';
import { useBookPrefs } from '../book-prefs.js';
import { ORG_GROUPS, orgGuide } from '../org-library.js';
import { usePhone } from '../xp-sheet.js';
import { LibraryView } from './Library.jsx';

const WIDE = '(min-width: 1080px) and (min-height: 620px)';

export default function OrgLibrary({ who, onBack, backLabel }) {
  const items = useMemo(() => [orgGuide()], []);
  const spread = usePhone(WIDE);
  const [prefs, keep] = useBookPrefs('org', who.email || who.full_name);
  const [open, setOpen] = useState({ id: items[0].id, section: prefs.lib?.id === items[0].id ? prefs.lib.section : '' });
  const stamp = useMemo(() => `${who.full_name || ''} · ${new Date().toLocaleDateString('en-CA')}`, [who.full_name]);
  return <LibraryView {...{ items, open, spread, prefs, keep, stamp, backLabel }} groups={ORG_GROUPS} find="ابحث في الدليل" onOpen={(o) => (o ? setOpen(o) : onBack())} />;
}
