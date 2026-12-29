// أعلى رئيسية الإدارة: مشهد داكن بعدد ما ينتظر وفعل بارز واحد، ثم سطر لكل نوع يفتح طابوره في شاشة المراجعة.
// كل عدد من رد admin.inbox نفسه (home.js وtoday.js)، فلا يختلف عن عدّادات الأقسام ولا عن القائمة الكاملة.
import React, { useState } from 'react';
import glass from '../../../leaders-app/src/assets/gem-glass.webp';
import gold from '../../../leaders-app/src/assets/gem-gold.webp';
import { INBOX_LADDER_AR, PERSON_QUEUE_AR, QUEUE_KIND_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { INBOX_KINDS } from '../../../supabase/functions/leaders-api/inbox.js';
import { dayFull } from '../dates.js';
import { bulkLabelAr, doneShare, firstOf, headAr, headSub, kindLateAr, kindRows, kindSub, moreKindsAr, seenPeak, useReadyApprovals, verbAr } from '../home.js';
import { REVIEW_TAB } from '../leaders-tabs.js';
import { refreshPending } from '../pending.js';
import { openFromList } from '../review-queue.js';
import { reviewQuery } from '../review-flow.js';
import { formatRoute } from '../route.js';
import { Stage } from '../Stage.jsx';
import { greetingAr } from '../today.js';
import BulkApprove from './BulkApprove.jsx';

export const WAITING = '#/leaders/waiting';
// قرار موضعه صفحة المبادرة (INBOX_KINDS.at) ولا ثاني له من نوعه: يُفتح عنده مباشرة، والأكثر يمر على شاشة المراجعة بالترتيب
const directHref = (items, kind) => { const of = items.filter((i) => i.kind === kind); const to = of.length === 1 && INBOX_KINDS[kind]?.at ? of[0].to : null; return to?.id ? `${formatRoute({ ctx: 'leaders', tab: to.tab, id: to.id })}?${INBOX_KINDS[kind].at}` : null; };
const reviewHref = (q) => `${formatRoute({ ctx: 'leaders', tab: REVIEW_TAB })}?${q}`;

export function HomeStage({ d, nums, name, canWrite, onRetry }) {
  const n = nums.waiting?.n ?? null;
  const plus = nums.partial ? '+' : '';
  const first = firstOf(d?.success ? d.items : []);
  const failed = !!d && !d.success;
  // الذهب يصعد من قاعدة الماسة مع كل قرار، وتكتسي كلها حين لا يبقى شيء. ما لم يُقرأ كله لا يُقال فيه «اكتمل»
  const share = n == null || (n === 0 && plus) ? 0 : doneShare(n, seenPeak(n));
  // «30 قرارًا ينتظرك»: الرقم وحده كبير، وما لا رقم فيه («قرار واحد ينتظرك») جملة
  const head = n > 0 ? headAr(n, plus) : '';
  const [, num, unit] = head.match(/^(\d+\+?) (.+)$/) || [];
  const say = failed ? 'تعذّرت قراءة ما ينتظرك' : n == null ? 'نقرأ ما ينتظرك' : headAr(n, plus);
  const x = n == null ? {} : headSub(n, nums.late, first, plus);
  const sub = failed ? d.message : x.late ? <><a href={`${WAITING}?view=late`}>{x.late}</a>{x.rest}</> : x.rest;
  return (
    <Stage id="home-n" className="home-stage" plain busy={n == null && !failed} num={num} unit={unit} say={say} sub={sub}
      title={<span className="home-hi">{greetingAr()}{name ? `، ${name}` : ''}<span>{dayFull()}</span>{canWrite === false && <span>عرض فقط</span>}</span>}
      act={failed ? <button type="button" className="stg-go home-gold" onClick={onRetry}>حاول مرة أخرى</button>
        : first && <a className="stg-go home-gold" href={(n === 1 && directHref(d.items, first.kind)) || reviewHref(reviewQuery(first))}>{canWrite === false ? 'اعرض الأقدم' : n === 1 ? 'ابدأ به' : 'ابدأ بالأقدم'}</a>}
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
                <a className="home-row" href={(!r.plus && directHref(d.items, r.kind)) || reviewHref(`kind=${r.kind}`)}>{r.label}</a>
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
        {!all && rows.length > FIRST && <button type="button" className="stg-act" onClick={() => setAll(true)}>{moreKindsAr(rows.slice(FIRST))}</button>}
        {away?.total > 0 && <a className="stg-act quiet" href={`${WAITING}?view=away`}>{['reviewer', 'supervisor'].filter((o) => away.by_owner?.[o]).map((o) => INBOX_LADDER_AR.by[o](away.by_owner[o])).join('، ') || `${INBOX_LADDER_AR.title} ${away.total}`}</a>}
      </p>}
      {d?.capped?.length > 0 && <p className="stg-note">{INBOX_LADDER_AR.capped(d.capped.map((k) => QUEUE_KIND_AR[k] || k))}</p>}
      {d?.skipped?.length > 0 && <p className="stg-note">تعذّرت قراءة: {names(d.skipped)}.</p>}
      {bulk && <BulkApprove ids={bulk} onPerson={(id) => { openFromList(id, { ids: bulk, label: PERSON_QUEUE_AR.pending }); onPerson(id); }} onClose={(changed) => { setBulk(null); if (changed) refreshPending(); }} />}
    </section>
  );
}
