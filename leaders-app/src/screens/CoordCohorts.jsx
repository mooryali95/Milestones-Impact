// ════════════════════════════════════════════════════════════════
// دفعات الجهة في بوابتها: من توقف ولماذا بتذكير واحد («اليوم»)، ونتائج كل دفعة («الأثر والتقارير»)
// ════════════════════════════════════════════════════════════════
// تعرض ولا تحسب: كل رقم من coord.scorecard (scorecard.ts بالحساب نفسه في لوحة الإدارة، محصورًا في جهته على الخادم)، ويصل مع فتح
// اللوحة. و«متوقفون» في المؤشر والقائمة وبطاقات الدفعات من عدّ واحد (stuckTotal في coord.js). التذكير الجماعي coord.remind-stuck
// القائم نفسه بالدفعة والسبب، بعد تأكيد، وبإيقاف الإدارة وحد الجهة اليومي.
import React, { useEffect, useState } from 'react';
import { coordCall } from '../api.js';
import { stuckTotal } from '../coord.js';
import { useKeepFocus } from '../keep-focus.js';
import { COORD_COHORTS_AR as T, fmtPct, ORG_STUCK_NEXT_AR, ORG_STUCK_REASON_AR, ORG_VIEW_AR as V, SCORECARD_AR, STUCK_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { STUCK_REASONS } from '../../../supabase/functions/leaders-api/scorecard.js';

const C = SCORECARD_AR.cols;
const ownerOf = (reason) => STUCK_REASONS[reason]?.owner || 'participant';
const SHOWN = 5;
// متوسط لم يبلغ من قيسوا فيه الحد الأدنى يصل بعددهم وحده (min)
const Delta = ({ x }) => (!x ? <span className="muted">{SCORECARD_AR.unmeasured}</span>
  : x.min ? <span className="muted">{T.suppressed(x.min)}</span>
    : <><bdi dir="ltr">{x.delta > 0 ? '+' : ''}{x.delta}</bdi> {T.pointUnit(x.delta)} <small className="muted">{T.measured(x.n)}</small></>);

function CohortCard({ r, stuck, onStuck }) {
  const cells = [
    ['stage', r.stage_ar || '·'],
    ['completion', r.completion ? <bdi dir="ltr">{fmtPct(r.completion.pct)}</bdi> : <span className="muted">{SCORECARD_AR.noSnap}</span>],
    ...(r.initiatives ? [['initiatives', T.initiatives(r.initiatives.submitted, r.initiatives.approved)]] : []),
    ['impact', <Delta x={r.impact} />],
    ['rater', <Delta x={r.rater} />],
    ['attendance', r.attendance ? <bdi dir="ltr">{fmtPct(r.attendance.pct)}</bdi> : <span className="muted">{SCORECARD_AR.none}</span>],
  ];
  return (
    <li className="cc-card" data-cohort={r.cohort_id} data-testid="cc-cohort">
      <div className="row between"><span><b>{r.name}</b> <small className="muted">{T.members(r.members)}</small></span>
        {stuck ? <button type="button" className="btn ghost sm" onClick={() => onStuck(r.cohort_id)}>{T.stuck} <span className="chip warn" data-testid="cc-stuck-n"><bdi>{stuck}</bdi></span></button>
          : <small className="muted">{T.stuck} <bdi data-testid="cc-stuck-n">0</bdi></small>}
      </div>
      <dl className="cc-cells">{cells.map(([k, v]) => (
        <div key={k} data-k={k}><dt>{C[k]}</dt><dd>{v}</dd></div>
      ))}</dl>
    </li>
  );
}

// تذكير واحد في الصفحة: بدفعة الصفحة والسبب المختار، والنتيجة في مكانه. بمفتاح الدفعة والسبب، فلا تظهر نتيجة نطاق تحت غيره
// empty: لم يبق متوقف بعد التذكير، فتبقى نتيجته وحدها ولا تختفي مع تحديث القائمة
function Remind({ cohort, reason, count, scope, remind, empty, onDone }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  // التركيز يتبع ما حلّ محل الزر: سؤال التأكيد، ثم النتيجة، أو زر التذكير بعد الإلغاء
  const [box, keep] = useKeepFocus([open, done, remind?.left]);
  const status = done && <p className="small" role="status" data-testid="cc-remind-done" ref={box} tabIndex={-1}>{done.success ? T.done(done.sent || 0, done.matched || 0) : done.message}</p>;
  if (empty) return status ? <div className="cc-remind">{status}</div> : null;
  if (!remind?.enabled) return <>{status}<p className="small muted" data-testid="cc-remind-off">{T.off}</p></>;
  if (!remind.left) return <div className="cc-remind">{status}<p className="small muted" data-testid="cc-remind-limit">{T.noLeft}</p></div>;
  const send = async () => {
    keep(); setBusy(true);
    const r = await coordCall('coord.remind-stuck', { ...(cohort ? { cohort_id: cohort } : {}), ...(reason ? { reason } : {}) });
    setBusy(false); setOpen(false); setDone(r);
    if (r?.success) onDone?.();
  };
  return (
    <div className="cc-remind">
      {status}
      {!open ? (
        <button type="button" className="btn sm" disabled={!count} aria-describedby="cc-remind-hint" ref={done ? undefined : box} onClick={() => { keep(); setDone(null); setOpen(true); }} data-testid="cc-remind">{T.remind}</button>
      ) : (
        <div className="op-nudge" role="group" aria-label={T.remind} data-testid="cc-confirm" ref={box} tabIndex={-1}>
          <p className="small">{T.confirm(Math.min(count, remind.left), scope)}</p>
          <p className="small muted">{T.left(remind.left)}</p>
          <div className="row">
            <button type="button" className="btn sm" disabled={busy} onClick={send} data-testid="cc-send">{busy ? T.sending : T.send(Math.min(count, remind.left))}</button>
            <button type="button" className="link small" onClick={() => { keep(); setOpen(false); }}>{T.cancel}</button>
          </div>
        </div>
      )}
      <p id="cc-remind-hint" className="small muted">{count ? T.remindHint : T.nobody}</p>
    </div>
  );
}

const Failed = ({ title, sc, onRetry }) => (
  <section className="card cc"><h2 className="op-h">{title}</h2><p className="alert err small" role="alert">{sc.message || T.failed}</p><button type="button" className="btn ghost sm" onClick={onRetry}>{T.retry}</button></section>
);
const Loading = ({ title }) => <section className="card cc" aria-busy="true"><h2 className="op-h">{title}</h2><p className="small muted" role="status">{T.loading}</p></section>;

/** نتائج دفعات الجهة: دفعة الصفحة وحدها أو كلها، ومعاني الأرقام ظاهرة تحتها لا في تلميح المؤشر
 *  @param {{ sc: any, cohort?: string|null, onStuck: (cohort: string) => void, onRetry?: () => void }} p */
export default function CohortResults({ sc, cohort = null, onStuck, onRetry }) {
  if (!sc) return <Loading title={T.title} />;
  if (!sc.success) return <Failed title={T.title} sc={sc} onRetry={onRetry} />;
  const rows = (sc.cohorts || []).filter((r) => !cohort || r.cohort_id === cohort);
  return (
    <section className="card cc" aria-labelledby="cc-h" data-testid="coord-cohorts">
      <h2 id="cc-h" className="op-h" tabIndex={-1}>{T.title}</h2>
      {!rows.length ? <p className="small muted" data-testid="cc-empty">{T.empty}</p> : <>
        <p className="small muted">{T.hint}</p>
        <ul className="cc-list" aria-label={SCORECARD_AR.aria}>{rows.map((r) => <CohortCard key={r.cohort_id} r={r} stuck={stuckTotal(sc, { cohort: r.cohort_id })} onStuck={onStuck} />)}</ul>
        <details className="cc-defs" data-testid="cc-defs"><summary className="small">{T.defsTitle}</summary>
          <dl className="small">{['stage', 'completion', 'initiatives', 'impact', 'rater', 'attendance'].map((k) => <div key={k}><dt>{C[k]}</dt><dd>{SCORECARD_AR.defs[k]}</dd></div>)}
            <div><dt>{T.stuck}</dt><dd>{T.stuckDef}</dd></div></dl>
        </details>
      </>}
    </section>
  );
}

function StuckGroup({ owner, rows, total, showCohort, onPerson }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, SHOWN);
  return (
    <div className="cc-group" data-owner={owner} data-testid="cc-group">
      <h3>{V.groups[owner]} <span className="muted" data-testid="cc-group-n"><bdi>{total}</bdi></span></h3>
      <ul className="cc-people">{shown.map((s) => (
        <li key={s.participant_id} data-reason={s.reason} data-testid="cc-stuck-row">
          <div className="cc-who">{onPerson ? <button type="button" className="link op-person" data-person={s.participant_id} onClick={() => onPerson(s.participant_id)}><b>{s.name || '·'}</b></button> : <b>{s.name || '·'}</b>}
            {showCohort && s.cohort && <small className="muted">{s.cohort}</small>}</div>
          <div className="cc-why"><span>{ORG_STUCK_REASON_AR[s.reason]}{V.since(s.days) && <small className="muted"> {V.since(s.days)}</small>}</span>
            <small className="muted">{V.next}: {ORG_STUCK_NEXT_AR[s.reason]}</small></div>
        </li>
      ))}</ul>
      {!all && rows.length > SHOWN && <button type="button" className="btn ghost sm" onClick={() => setAll(true)} data-testid="cc-more">{V.more(rows.length - SHOWN)}</button>}
      {total > rows.length && (all || rows.length <= SHOWN) && <p className="small muted">{V.capped(rows.length, total)}</p>}
    </div>
  );
}

/** «من توقف ولماذا»: القائمة الواحدة بدفعة الصفحة، مجموعة بمن عليه الخطوة، ومعها التذكير الواحد
 *  @param {{ sc: any, cohort?: string|null, cohortName?: string, showCohort?: boolean, canRemind?: boolean, onPerson?: ((id: string) => void)|null, onReminded?: () => void, onRetry?: () => void }} p */
export function OrgStuck({ sc, cohort = null, cohortName = '', showCohort = false, onPerson = null, onReminded, onRetry }) {
  const [reason, setReason] = useState('');
  useEffect(() => { setReason(''); }, [cohort]);
  if (!sc) return <Loading title={V.stuckTitle} />;
  if (!sc.success) return <Failed title={V.stuckTitle} sc={sc} onRetry={onRetry} />;
  const total = stuckTotal(sc, { cohort });
  const count = (k) => stuckTotal(sc, { cohort, reason: k });
  const reasons = Object.keys(ORG_STUCK_REASON_AR).filter((k) => count(k) > 0);
  const at = reasons.includes(reason) ? reason : '';
  const rows = (sc.stuck || []).filter((s) => (!cohort || s.cohort_id === cohort) && (!at || s.reason === at));
  const remindable = (sc.remind_counts || []).filter((x) => (!cohort || x.cohort_id === cohort) && (!at || x.reason === at)).reduce((a, x) => a + x.n, 0);
  const scope = [cohortName, at ? ORG_STUCK_REASON_AR[at] : ''].filter(Boolean).join(' · ');
  const groups = ['participant', 'admin', 'expert'].map((o) => ({ owner: o, rows: rows.filter((s) => ownerOf(s.reason) === o),
    total: (at ? [at] : reasons).filter((k) => ownerOf(k) === o).reduce((a, k) => a + count(k), 0) })).filter((g) => g.total);
  return (
    <section className="card cc" aria-labelledby="op-stuck-h" data-testid="org-stuck">
      <h2 id="op-stuck-h" className="op-h" tabIndex={-1}>{V.stuckTitle} {total > 0 && <span className="chip warn" data-testid="cc-stuck-total"><bdi>{total}</bdi></span>}</h2>
      {!total ? <p className="small muted" data-testid="cc-none">{V.noneStuck}</p> : <>
        <p className="small muted">{V.stuckHint}</p>
        <div className="cc-bar">
          {reasons.length > 1 && <label className="small">{V.reason} <select className="input" value={at} onChange={(e) => setReason(e.target.value)} data-testid="cc-reason-pick">
            <option value="">{STUCK_AR.allStages} ({total})</option>{reasons.map((k) => <option key={k} value={k}>{ORG_STUCK_REASON_AR[k]} ({count(k)})</option>)}</select></label>}
        </div>
      </>}
      {/* المفتاح ما اختاره المستخدم لا السبب بعد التحديث، فلا تضيع النتيجة إن خلا السبب المختار */}
      <Remind key={`${cohort || ''}|${reason}`} cohort={cohort} reason={at} count={remindable} scope={scope} remind={sc.remind} empty={!total} onDone={onReminded} />
      {total > 0 && groups.map((g) => <StuckGroup key={`${g.owner}|${at}|${cohort || ''}`} {...g} showCohort={showCohort && !cohort} onPerson={onPerson} />)}
    </section>
  );
}
