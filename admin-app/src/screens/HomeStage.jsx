// أعلى رئيسية الإدارة: مشهد داكن بعدد ما ينتظر وفعل بارز واحد، ثم سطر لكل نوع يفتح طابوره في شاشة المراجعة.
// كل عدد من رد admin.inbox نفسه (home.js وtoday.js)، فلا يختلف عن عدّادات الأقسام ولا عن القائمة الكاملة.
import React, { useState } from 'react';
import glass from '../../../leaders-app/src/assets/gem-glass.webp';
import gold from '../../../leaders-app/src/assets/gem-gold.webp';
import { INBOX_LADDER_AR, PERSON_QUEUE_AR, QUEUE_KIND_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { ageAr, INBOX_KINDS } from '../../../supabase/functions/leaders-api/inbox.js';
import { dayFull } from '../dates.js';
import { bulkLabelAr, doneShare, firstOf, kindLateAr, kindRows, kindSub, lateAr, seenPeak, useReadyApprovals, verbAr, waitingAr } from '../home.js';
import { REVIEW_TAB } from '../leaders-tabs.js';
import { refreshPending } from '../pending.js';
import { openFromList } from '../review-queue.js';
import { reviewQuery } from '../review-flow.js';
import { formatRoute } from '../route.js';
import { Stage } from '../Stage.jsx';
import { greetingAr } from '../today.js';
import BulkApprove from './BulkApprove.jsx';

export const WAITING = '#/leaders/waiting';
const reviewHref = (q) => `${formatRoute({ ctx: 'leaders', tab: REVIEW_TAB })}?${q}`;

export function HomeStage({ d, nums, name, canWrite, onRetry }) {
  const n = nums.waiting?.n ?? null;
  const plus = nums.partial ? '+' : '';
  const first = firstOf(d?.success ? d.items : []);
  const failed = !!d && !d.success;
  // الذهب يصعد من قاعدة الماسة مع كل قرار، وتكتسي كلها حين لا يبقى شيء. ما لم يُقرأ كله لا يُقال فيه «اكتمل»
  const share = n == null || (n === 0 && plus) ? 0 : doneShare(n, seenPeak(n));
  // «30 قرارًا ينتظرك»: الرقم وحده كبير، وما لا رقم فيه («قرار واحد ينتظرك») جملة
  const head = n > 0 ? waitingAr(n, plus) : '';
  const [, num, unit] = head.match(/^(\d+\+?) (.+)$/) || [];
  const say = failed ? 'تعذّرت قراءة ما ينتظرك' : n == null ? 'نقرأ ما ينتظرك' : n === 0 ? (plus ? 'لا شيء فيما قرأناه' : 'لا شيء ينتظرك') : head;
  const sub = failed ? d.message
    : n > 0 ? (nums.late > 0 ? <><a href={`${WAITING}?view=late`}>{lateAr(nums.late, plus ? 0 : n)}</a>{first?.days != null && `، ${n === 1 ? '' : 'وأقدمها '}${ageAr(first.days)}`}</> : first?.days != null && `${n === 1 ? 'وصل' : 'أقدمها'} ${ageAr(first.days)}`)
      : n === 0 ? (plus ? 'بعض الأنواع لم يُقرأ، فقد يكون فيها ما ينتظر.' : 'كل القرارات محسومة.') : '';
  return (
    <Stage id="home-n" className="home-stage" plain busy={n == null && !failed} num={num} unit={unit} say={say} sub={sub}
      title={<span className="home-hi">{greetingAr()}{name ? `، ${name}` : ''}<span>{dayFull()}</span>{canWrite === false && <span>عرض فقط</span>}</span>}
      act={failed ? <button type="button" className="stg-go home-gold" onClick={onRetry}>حاول مرة أخرى</button>
        : first && <a className="stg-go home-gold" href={reviewHref(reviewQuery(first))}>{canWrite === false ? 'اعرض الأقدم' : n === 1 ? 'ابدأ به' : 'ابدأ بالأقدم'}</a>}
      act2={n > 0 && <a className="stg-go2" href={WAITING}>القائمة الكاملة</a>}
      fig={<div className="home-gem" aria-hidden="true"><img src={glass} alt="" width="640" height="640" /><img src={gold} alt="" width="640" height="640" style={{ clipPath: `inset(${Math.round(88 - share * 76)}% 0 0)` }} /></div>} />
  );
}

const FIRST = 7;
export function HomeQueue({ d, canWrite, onPerson }) {
  const [all, setAll] = useState(false);
  const [bulk, setBulk] = useState(null);
  const [ids, ready] = useReadyApprovals(d, canWrite);
  const label = bulkLabelAr(ready, ids);
  if (d && !d.success) return null;
  const rows = kindRows(d), away = d?.elsewhere;
  const names = (ks) => ks.map((k) => QUEUE_KIND_AR[k] || INBOX_KINDS[k]?.label || k).join('، ');
  // لا قرار: المشهد قاله، فلا قائمة فارغة تحته
  if (d && !rows.length && !away?.total && !d.skipped?.length) return null;
  return (
    <section className="home-queue" aria-labelledby="home-q" aria-busy={!d || undefined}>
      <h2 id="home-q" className="sr-only">ما ينتظرك</h2>
      {!d ? <ul aria-hidden="true" className="stg-rows">{[0, 1, 2].map((i) => <li key={i}><span className="sk" /></li>)}</ul> : (
        <ul role="list" className="stg-rows">
          {(all ? rows : rows.slice(0, FIRST)).map((r) => (
            <li key={r.kind} data-kind={r.kind}>
              <b className="stg-v"><bdi dir="ltr">{r.n}{r.plus ? '+' : ''}</bdi></b>
              <div className="stg-n">
                <a className="home-row" href={reviewHref(`kind=${r.kind}`)}>{r.label}</a>
                <small>{kindSub(r)}</small>
                {r.kind === 'approval' && label && <button type="button" className="stg-act" onClick={() => setBulk(ids)}>{label}</button>}
              </div>
              <span className="stg-late">{r.late > 0 && kindLateAr(r)}</span>
              <span className="stg-verb" aria-hidden="true">{verbAr(r.kind, canWrite)}</span>
            </li>
          ))}
        </ul>
      )}
      {d && (away?.total > 0 || (!all && rows.length > FIRST)) && <p className="stg-line-acts">
        {!all && rows.length > FIRST && <button type="button" className="stg-act" onClick={() => setAll(true)}>{rows.length - FIRST === 1 ? 'ونوع آخر' : `و${rows.length - FIRST} أنواع أخرى`}</button>}
        {away?.total > 0 && <a className="stg-act quiet" href={`${WAITING}?view=away`}>{['reviewer', 'supervisor'].filter((o) => away.by_owner?.[o]).map((o) => INBOX_LADDER_AR.by[o](away.by_owner[o])).join('، ') || `${INBOX_LADDER_AR.title} ${away.total}`}</a>}
      </p>}
      {d?.capped?.length > 0 && <p className="stg-note">{INBOX_LADDER_AR.capped(d.capped.map((k) => QUEUE_KIND_AR[k] || k))}</p>}
      {d?.skipped?.length > 0 && <p className="stg-note">تعذّرت قراءة: {names(d.skipped)}.</p>}
      {bulk && <BulkApprove ids={bulk} onPerson={(id) => { openFromList(id, { ids: bulk, label: PERSON_QUEUE_AR.pending }); onPerson(id); }} onClose={(changed) => { setBulk(null); if (changed) refreshPending(); }} />}
    </section>
  );
}
