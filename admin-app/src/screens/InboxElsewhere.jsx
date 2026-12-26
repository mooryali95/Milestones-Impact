// ════════════════════════════════════════════════════════════════
// «عند غيرك»: بنود المراجعة التي عند المراجع أو المشرف العام الآن (سلّم الملكية، قرار المالك 2026-12-21)
// ════════════════════════════════════════════════════════════════
// قسم هادئ تحت «ينتظرني» في الشاشة نفسها: من عنده البند، ومنذ متى، ومتى يصل الإدارة. لا يدخل عددًا ولا عدّاد تبويب ولا
// تأخرًا (inbox-ladder.js على الخادم يقسم بـ ownerOf). والفتح هو فتح بنود «ينتظرني» نفسه، فتقرر الإدارة فيه متى شاءت.
import React, { useEffect, useRef, useState } from 'react';
import { INBOX_LADDER_AR as T, QUEUE_KIND_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { ageAr, INBOX_KINDS } from '../../../supabase/functions/leaders-api/inbox.js';
import { daysToAdmin, ELSEWHERE_MAX } from '../../../supabase/functions/leaders-api/inbox-ladder.js';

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
    <section ref={el} tabIndex={-1} className="inbox-away" aria-labelledby="inbox-away-h" data-testid="inbox-away">
      <h3 id="inbox-away-h">{T.title} <small className="la-muted">· {box.total}</small></h3>
      <p className="la-muted small">{T.hint} {['reviewer', 'supervisor'].filter((o) => box.by_owner?.[o]).map((o) => T.by[o](box.by_owner[o])).join('، ')}.</p>
      {all && kinds.length > 1 && (
        <div className="la-pills" role="group" aria-label={T.kinds}>
          {kinds.map((k) => <button key={k} type="button" className={`la-pill${picked === k ? ' on' : ''}`} aria-pressed={picked === k} onClick={() => setKind(picked === k ? '' : k)}>{QUEUE_KIND_AR[k] || INBOX_KINDS[k].label} <b>{counts[k]}</b></button>)}
        </div>
      )}
      <ul className="inbox-list">
        {shown.map((i) => (
          <li key={`${i.kind}-${i.id}`}>
            <button type="button" className="la-link" onClick={() => onOpen(i)}>{i.title || i.kind_ar}</button>
            <span className="la-chip" title={i.kind_ar || undefined}>{QUEUE_KIND_AR[i.kind] || INBOX_KINDS[i.kind]?.label || i.kind_ar}</span>
            <small className="la-muted">{[i.holder_ar, i.overdue ? T.overdue : '', T.reaches(daysToAdmin(i.reaches_at))].filter(Boolean).join(' · ')}</small>
            <small className="inbox-age">{ageAr(i.days)}</small>
          </li>
        ))}
      </ul>
      {!all && box.total > FIRST && <button type="button" className="btn-sm ghost" onClick={() => setAll(true)}>{T.showAll(box.total)}</button>}
      {all && total > shown.length && <p className="la-muted small">يُعرض أقرب {shown.length} وصولًا إلى الإدارة من {total}. اختر نوعًا لتضييق القائمة.</p>}
    </section>
  );
}
