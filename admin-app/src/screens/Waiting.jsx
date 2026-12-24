// ════════════════════════════════════════════════════════════════
// «القائمة الكاملة»: كل ما ينتظر قرار الإدارة بأسمائه، وبابها من الرئيسية (‎#/leaders/waiting‎)
// ════════════════════════════════════════════════════════════════
// القائمة هي صندوق «ينتظرني» نفسه (Inbox.jsx) بكل أفعاله: التصفية، والدليل، واعتماد عدة متطلبات معًا، والإعادة بملاحظة،
// وما عند غيرك. العرض في الرابط (‎?view=late|stale|away‎) فيبقى مع التحديث والرجوع.
import React, { useEffect, useState } from 'react';
import '../admin-home.css';
import { readQuery, useRoute, writeQuery } from '../route.js';
import { BackHome } from '../BackHome.jsx';
import Inbox from './Inbox.jsx';

export default function Waiting({ canWrite, contacts, contactsLate }) {
  useRoute();   // تغيّر الرابط والقسم مفتوح (الرجوع، سطر آخر من الرئيسية) يعيد القراءة
  const [view, setView] = useState(() => new URLSearchParams(readQuery()).get('view') || '');
  const q = new URLSearchParams(readQuery()).get('view') || '';
  useEffect(() => { setView(q); }, [q]);
  const pick = (v) => { setView(v); writeQuery(v ? `view=${v}` : ''); };
  return <div className="wait"><BackHome /><Inbox contacts={contacts} contactsLate={contactsLate} canWrite={canWrite} view={view} onView={pick} /></div>;
}
