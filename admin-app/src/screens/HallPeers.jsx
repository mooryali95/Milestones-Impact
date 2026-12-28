// طلبات الأقران في الدفعة كما تراها الإدارة: قراءة، والتأكيد من بوابة الخبير
import React, { useCallback, useEffect, useState } from 'react';
import { dateTime as when, L } from '../leaders.js';
import { LoadError } from '../ui.jsx';

export default function HallPeers({ cohortId }) {
  const [d, setD] = useState(null);
  const load = useCallback(() => { setD(null); return L('admin.peer', { cohort_id: cohortId }).then(setD); }, [cohortId]);
  useEffect(() => { load(); }, [load]);
  const items = d?.success && Array.isArray(d.items) ? d.items : null;
  return (
    <section aria-label="طلبات الأقران">
      <h2>طلبات الأقران{items?.length > 0 && <span className="hl-count"> {items.length}</span>}</h2>
      <p className="stg-m">يرفعها المشاركون لفرقهم، ويؤكّدها مستشار الدفعة من بوابته أو يصحّحها أو يخفيها. الإدارة تطّلع هنا.</p>
      {d && !items && <LoadError message={d.success ? 'لم تصل الطلبات.' : d.message} onRetry={load} />}
      {items?.length === 0 && <p className="stg-m hl-none">لا طلبات بعد.</p>}
      {items?.length > 0 && <ul className="hl-peers">{items.map((r) => (
        <li key={r.id}>
          <p><b>{r.author}</b>{r.target_team_ar && <> إلى {r.target_team_ar}</>}</p>
          <p>«{r.text}»</p>
          <small>{[r.status_ar, when(r.at)].filter(Boolean).join('، ')}</small>
          {r.answers?.length > 0 && <ul>{r.answers.map((a) => <li key={a.id}><b>{a.author}</b>: «{a.text}» <small>{a.status_ar}{a.expert_note ? `، ملاحظة الخبير: ${a.expert_note}` : ''}</small></li>)}</ul>}
        </li>
      ))}</ul>}
    </section>
  );
}
