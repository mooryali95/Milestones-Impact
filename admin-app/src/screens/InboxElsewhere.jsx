// ════════════════════════════════════════════════════════════════
// «عند غيرك»: بنود المراجعة التي عند المراجع أو المشرف العام الآن (سلّم الملكية، قرار المالك 2026-12-21)
// ════════════════════════════════════════════════════════════════
// قسم هادئ في العمود الجانبي لـ«القائمة الكاملة»: من عنده البند، ومنذ متى، ومتى يصل الإدارة. لا يدخل عددًا ولا عدّاد تبويب ولا
// تأخرًا (inbox-ladder.js على الخادم يقسم بـ ownerOf). والفتح هو فتح بنود «ينتظرني» نفسه، فتقرر الإدارة فيه متى شاءت.
import React, { useEffect, useRef, useState } from 'react';
import { INBOX_LADDER_AR as T, QUEUE_KIND_AR, rowKindAr } from '../../../supabase/functions/leaders-api/labels.js';
import { ageAr, INBOX_KINDS } from '../../../supabase/functions/leaders-api/inbox.js';
import { daysToAdmin, ELSEWHERE_MAX } from '../../../supabase/functions/leaders-api/inbox-ladder.js';
import { PickList } from '../Daily.jsx';

const FIRST = 5;

export default function InboxElsewhere({ box, onOpen, open = false }) {
  // الرابط ‎?view=away‎ (سطر «عند غيرك» في الرئيسية) يصل إلى القسم مباشرة
  const el = useRef(null);
  useEffect(() => { if (open) { el.current?.scrollIntoView?.({ block: 'start' }); el.current?.focus?.({ preventScroll: true }); } }, [open]);
  const [all, setAll] = useState(false);
  const [kind, setKind] = useState('');
  if (!box?.total) return null;
  const items = box.items || [], counts = box.counts || {};
  const kinds = Object.keys(INBOX_KINDS).filter((k) => counts[k] > 0);
  const picked = counts[kind] > 0 ? kind : '';
  const match = picked ? items.filter((i) => i.kind === picked) : items;
  const total = picked ? counts[picked] : box.total;
  const shown = match.slice(0, all ? ELSEWHERE_MAX : FIRST);
  return (
    <section ref={el} tabIndex={-1} className="wt-away" aria-labelledby="inbox-away-h" data-testid="inbox-away">
      <h2 id="inbox-away-h" className="dy-h">{T.title} <b>{box.total}</b></h2>
      {/* من عندهم البنود وكم عند كل منهم: يُقال حين لا تظهر البنود كلها بأصحابها */}
      {box.total > FIRST && <p className="dy-s">{['reviewer', 'supervisor'].filter((o) => box.by_owner?.[o]).map((o) => T.by[o](box.by_owner[o])).join('، ')}</p>}
      {all && kinds.length > 1 && (
        <PickList label={T.kinds} value={picked} onChange={setKind}>
          <option value="">كل الأنواع</option>
          {kinds.map((k) => <option key={k} value={k}>{QUEUE_KIND_AR[k] || INBOX_KINDS[k].label} ({counts[k]})</option>)}
        </PickList>
      )}
      <ul className="dy-list">
        {shown.map((i) => (
          <li key={`${i.kind}-${i.id}`}>
            <button type="button" className="wt-open" onClick={() => onOpen(i)}>{i.title || i.kind_ar}</button>
            <p className="dy-s">{[rowKindAr(i.kind), ageAr(i.days)].filter(Boolean).join('، ')}</p>
            <p className="dy-s">{[i.holder_ar, i.overdue ? T.overdue : '', T.reaches(daysToAdmin(i.reaches_at))].filter(Boolean).join('، ')}</p>
          </li>
        ))}
      </ul>
      {!all && box.total > FIRST && <button type="button" className="stg-act" onClick={() => setAll(true)}>{T.showAll(box.total)}</button>}
      {all && total > shown.length && <p className="stg-note">يُعرض أقرب {shown.length} وصولًا إلى الإدارة من {total}. اختر نوعًا لتضييق القائمة.</p>}
      <p className="stg-note">{T.hint}</p>
    </section>
  );
}
