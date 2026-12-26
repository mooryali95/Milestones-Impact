// ════════════════════════════════════════════════════════════════
// «القائمة الكاملة»: كل ما ينتظر قرار الإدارة بأسمائه، وبابها من الرئيسية (‎#/leaders/waiting‎)
// ════════════════════════════════════════════════════════════════
// القائمة هي صندوق «ينتظرني» نفسه (Inbox.jsx) بكل أفعاله: التصفية، والدليل، واعتماد عدة متطلبات معًا، والإعادة بملاحظة،
// وما عند غيرك. العرض في الرابط (‎?view=late|stale|away‎) ومعه النوع (‎&kind=approval‎)، فيبقيان مع التحديث والرجوع من بند.
import React, { useEffect, useState } from 'react';
import '../admin-home.css';
import { readQuery, useRoute, writeQuery } from '../route.js';
import { BackHome } from '../BackHome.jsx';
import Inbox from './Inbox.jsx';

export default function Waiting({ canWrite, contacts, contactsLate }) {
  useRoute();   // تغيّر الرابط والقسم مفتوح (الرجوع، سطر آخر من الرئيسية) يعيد القراءة
  const read = () => { const p = new URLSearchParams(readQuery()); return { view: p.get('view') || '', kind: p.get('kind') || '' }; };
  const [at, setAt] = useState(read);
  const q = read();
  useEffect(() => { setAt(q); }, [q.view, q.kind]); // eslint-disable-line
  const pick = (x) => { const v = { ...at, ...x }; setAt(v); writeQuery(new URLSearchParams(Object.entries(v).filter(([, y]) => y)).toString()); };
  return <div className="wait"><BackHome /><Inbox contacts={contacts} contactsLate={contactsLate} canWrite={canWrite} view={at.view} kind={at.kind} onView={(view) => pick({ view })} onKind={(kind) => pick({ kind })} /></div>;
}
