// ════════════════════════════════════════════════════════════════
// «القائمة الكاملة»: كل ما ينتظر قرار الإدارة بأسمائه، وبابها من الرئيسية (‎#/leaders/waiting‎)
// ════════════════════════════════════════════════════════════════
// القائمة هي صندوق «ينتظرني» نفسه (Inbox.jsx) بكل أفعاله: التصفية، واعتماد ما لا يحتاج دليلًا معًا، والإعادة بملاحظة، والمراجعة،
// وما عند غيرك. العرض في الرابط (‎?view=late|stale|away‎) ومعه النوع (‎&kind=approval‎) والقسم الذي فُتحت من عدده (‎&tab=participants‎)،
// فتبقى مع التحديث والمشاركة والرجوع من بند.
import React, { useEffect, useState } from 'react';
import '../admin-home.css';
import { readQuery, useRoute, writeQuery } from '../route.js';
import Inbox from './Inbox.jsx';

export default function Waiting({ canWrite, contacts, contactsLate }) {
  useRoute();   // تغيّر الرابط والقسم مفتوح (الرجوع، سطر آخر من الرئيسية) يعيد القراءة
  const read = () => { const p = new URLSearchParams(readQuery()); return { view: p.get('view') || '', kind: p.get('kind') || '', tab: p.get('tab') || '' }; };
  const [at, setAt] = useState(read);
  const q = read();
  useEffect(() => { setAt(q); }, [q.view, q.kind, q.tab]); // eslint-disable-line
  const pick = (x) => { const v = { ...at, ...x }; setAt(v); writeQuery(new URLSearchParams(Object.entries(v).filter(([, y]) => y)).toString()); };
  return <Inbox contacts={contacts} contactsLate={contactsLate} canWrite={canWrite} view={at.view} kind={at.kind} section={at.tab} onSection={() => pick({ tab: '', kind: '', view: '' })} onView={(view) => pick({ view })} onKind={(kind) => pick({ kind })} />;
}
