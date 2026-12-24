// أسئلة المشاركين من مقاطع الكتاب في «صندوقك» (xp.questions): سؤال ينتظر ردًا فيُعدّ في الصندوق كطلبات الأقران، والقراءة
// والرد في صفحتها (/x/q/<السؤال>، BookQuestions.jsx). بلا جدولها في الخادم (ready=false) لا يظهر شيء
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BOOK_NOTES_AR } from '../../supabase/functions/leaders-api/labels.js';
import { PROOF_AR } from '../../shared/ui/proof-reading.js';
import { xpCall } from './api.js';
import { inCohort } from '../../supabase/functions/leaders-api/person-scope.js';
import { waitDays, readWithRetry, transientFail, waitAgeAr } from './xp-triage.js';

const T = BOOK_NOTES_AR.xp;
const SHOWN = 3;
/** ما ينتظر الرد وحده، بلا حساب الاختبار: ما يُعدّ في الصندوق */
export const bookWaiting = (d) => (d?.success ? d.waiting || [] : []).filter((x) => !x.participant?.is_test);

export default function BookInbox({ initial, rev = 0, cohort = '', onOpen, onCount = null, onFail = null }) {
  const [d, setD] = useState(initial ?? null);
  const given = useRef(!!initial);
  const load = useCallback(() => readWithRetry(() => xpCall('xp.questions')).then(setD), []);
  useEffect(() => { if (given.current && !rev) given.current = false; else load(); }, [rev, load]);
  const bad = transientFail(d);
  useEffect(() => { if (d) { onCount?.(bookWaiting(d)); onFail?.(!!bad); } }, [d]);
  const items = (d?.success ? d.waiting || [] : []).filter((x) => inCohort(x, cohort));
  if (!items.length && !bad) return null;
  return (
    <section className="card stack" aria-labelledby="xp-bookq" data-testid="xp-bookq">
      <h2 className="as-h3" id="xp-bookq">{T.title}{items.length > 0 && <small className="muted"> · <bdi>{items.length}</bdi></small>}</h2>
      {bad ? <p className="small muted" role="alert">{T.loadFailed} <button type="button" className="link small" onClick={load}>{PROOF_AR.retry}</button></p> : <>
        {items.slice(0, SHOWN).map((x) => (
          <div key={x.id} className="xpp-torate" data-inbox-key={`book::${x.id}`}>
            <div className="row between">
              <span><b>{x.thread[x.thread.length - 1]?.text}</b> <small className="muted">{[x.participant.name, T.from(x.chapter_title), waitAgeAr(waitDays(x.since))].filter(Boolean).join(' · ')}</small></span>
              <button type="button" className="btn ghost sm" aria-label={`${T.open}: ${x.participant.name}`} onClick={() => onOpen(x.id)}>{T.open}</button>
            </div>
          </div>
        ))}
        {items.length > SHOWN && <button type="button" className="link" onClick={() => onOpen(items[0].id)}>{T.all(items.length)}</button>}
      </>}
    </section>
  );
}
