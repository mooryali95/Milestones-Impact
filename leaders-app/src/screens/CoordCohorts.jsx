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
import { Row } from '../step.jsx';
import { COORD_COHORTS_AR as T, fmtPct, ORG_STUCK_NEXT_AR, ORG_STUCK_REASON_AR, SCORECARD_AR, STUCK_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { ORG_VIEW_AR as V } from '../../../supabase/functions/leaders-api/org-view-text.js';
import { NUDGE_SKIP_AR } from '../../../supabase/functions/leaders-api/nudge.js';
import { STUCK_REASONS } from '../../../supabase/functions/leaders-api/scorecard.js';

const C = SCORECARD_AR.cols;
const ownerOf = (reason) => STUCK_REASONS[reason]?.owner || 'participant';
const SHOWN = 5;
// متوسط لم يبلغ من قيسوا فيه الحد الأدنى يصل بعددهم وحده (min)
const Delta = ({ x }) => (!x ? <span className="muted">{SCORECARD_AR.unmeasured}</span>
  : x.min ? <span className="muted">{T.suppressed(x.min)}</span>
    : <><bdi dir="ltr">{x.delta > 0 ? '+' : ''}{x.delta}</bdi> {T.pointUnit(x.delta)} <small className="muted">{T.measured(x.n)}</small></>);

const HEAD = ['stage', 'completion', 'initiatives', 'impact', 'rater', 'attendance'];
function CohortRow({ r, cols, stuck, onStuck }) {
  const cells = {
    stage: r.stage_ar || '·',
    completion: r.completion ? <bdi dir="ltr">{fmtPct(r.completion.pct)}</bdi> : <span className="muted">{r.in_map ? SCORECARD_AR.inMap : SCORECARD_AR.noSnap}</span>,
    initiatives: r.initiatives ? T.initiatives(r.initiatives.submitted, r.initiatives.approved) : '·',
    impact: <Delta x={r.impact} />,
    rater: <Delta x={r.rater} />,
    attendance: r.attendance ? <bdi dir="ltr">{fmtPct(r.attendance.pct)}</bdi> : <span className="muted">{SCORECARD_AR.none}</span>,
  };
  return (
    <tr data-cohort={r.cohort_id} data-testid="cc-cohort">
      <th scope="row"><b>{r.name}</b><small className="muted">{T.members(r.members)}</small></th>
      {cols.map((k) => <td key={k} data-k={k} data-label={C[k]}><span>{cells[k]}</span></td>)}
      <td data-label={T.stuck}>{stuck ? <button type="button" className="link cc-to" aria-label={`${T.stuck} ${stuck}`} onClick={() => onStuck(r.cohort_id)}><bdi className="op-bad" data-testid="cc-stuck-n">{stuck}</bdi></button> : <bdi data-testid="cc-stuck-n">0</bdi>}</td>
    </tr>
  );
}

// تذكير واحد في الصفحة: بدفعة الصفحة والسبب المختار، والنتيجة في مكانه. بمفتاح الدفعة والسبب، فلا تظهر نتيجة نطاق تحت غيره
// empty: لم يبق متوقف بعد التذكير، فتبقى نتيجته وحدها ولا تختفي مع تحديث القائمة
function Remind({ cohort, reason, count, scope, remind, empty, narrow, onDone }) {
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
      {!open ? (count > 0 || !narrow) && (
        <button type="button" className="btn sm" disabled={!count} aria-describedby="cc-remind-hint" ref={done ? undefined : box} onClick={() => { keep(); setDone(null); setOpen(true); }} data-testid="cc-remind">{T.remind(Math.min(count, remind.left))}</button>
      ) : (
        <div className="op-nudge" role="group" aria-label={T.remind(0)} data-testid="cc-confirm" ref={box} tabIndex={-1}>
          <p className="small">{T.confirm(Math.min(count, remind.left), scope)}</p>
          <p className="small muted">{T.left(remind.left)}</p>
          <div className="row">
            <button type="button" className="btn sm" disabled={busy} onClick={send} data-testid="cc-send">{busy ? T.sending : T.send(Math.min(count, remind.left))}</button>
            <button type="button" className="link small" onClick={() => { keep(); setOpen(false); }}>{T.cancel}</button>
          </div>
        </div>
      )}
      <p id="cc-remind-hint" className="small muted">{count ? T.remindHint(Math.min(count, remind.left)) : T.nobody}</p>
    </div>
  );
}

/** تذكير متوقف واحد: من عليه الخطوة وحده، بالمحرك نفسه وحد الجهة اليومي (coord.remind-one). خطوتان، فالبريد لا يُسترد.
 *  ومن خطوته على الإدارة أو الخبير يُقال عند من هي */
export function RemindOne({ s, name, remind, onDone }) {
  const [step, setStep] = useState('');
  const [msg, setMsg] = useState('');
  const [box, keep] = useKeepFocus([step, msg]);
  const owner = ownerOf(s.reason);
  if (owner !== 'participant') return <span className="cc-own small muted">{V.waitsOn[owner]}</span>;
  if (msg) return <span className="cc-own small" role="status" ref={box} tabIndex={-1} data-testid="cc-one-done">{msg}</span>;
  if (!s.remindable || !remind?.enabled || !remind.left) return null;
  const send = async () => {
    keep(); setStep('busy');
    const r = await coordCall('coord.remind-one', { participant_id: s.participant_id });
    setStep(''); setMsg(!r?.success ? r?.message || T.failed : r.sent ? V.one.done : r.skipped?.team ? NUDGE_SKIP_AR.team : V.one.skipped);
    if (r?.success && r.sent) onDone?.();
  };
  return step ? <button type="button" className="cc-one is-sure" ref={box} disabled={step === 'busy'} onClick={send} onBlur={() => setStep((x) => (x === 'busy' ? x : ''))} aria-label={V.one.sureAria(name)} data-testid="cc-one-send">{step === 'busy' ? V.one.busy : V.one.sure}</button>
    : <button type="button" className="cc-one" onClick={() => { keep(); setStep('sure'); }} aria-label={V.one.aria(name)} data-testid="cc-one">{V.one.ask}</button>;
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
  // مفتاح الرؤية يحجب المبادرات عن الجهة، فلا عمود لها
  const cols = HEAD.filter((k) => k !== 'initiatives' || rows.some((r) => r.initiatives));
  return (
    <section className="card cc" aria-labelledby="cc-h" data-testid="coord-cohorts">
      <h2 id="cc-h" className="op-h" tabIndex={-1}>{T.title}</h2>
      {!rows.length ? <p className="small muted" data-testid="cc-empty">{T.empty}</p> : <>
        <p className="small muted">{T.hint}</p>
        <table className="cc-t"><caption className="sr-only">{SCORECARD_AR.aria}</caption>
          <thead><tr><th scope="col">{V.imp.cohort}</th>{cols.map((k) => <th key={k} scope="col">{C[k]}</th>)}<th scope="col">{T.stuck}</th></tr></thead>
          <tbody>{rows.map((r) => <CohortRow key={r.cohort_id} r={r} cols={cols} stuck={stuckTotal(sc, { cohort: r.cohort_id })} onStuck={onStuck} />)}</tbody></table>
        <details className="cc-defs" data-testid="cc-defs"><summary className="small">{T.defsTitle}</summary>
          <dl className="small">{['stage', 'completion', 'initiatives', 'impact', 'rater', 'attendance'].map((k) => <div key={k}><dt>{C[k]}</dt><dd>{SCORECARD_AR.defs[k]}</dd></div>)}
            <div><dt>{T.stuck}</dt><dd>{T.stuckDef}</dd></div></dl>
        </details>
      </>}
    </section>
  );
}

// narrow: الدفعة والسبب سطر واحد تحت الاسم. ومن خطوتهم على غيرهم داخل سطر يُفتح، فقول «يظهر أقدم …» يُكتب خارجه
function StuckGroup({ owner, rows, total, showCohort, onPerson, remind, onReminded, narrow = false }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, SHOWN);
  return (
    <div className="cc-group" data-owner={owner} data-testid="cc-group">
      <h3>{V.groups[owner]} <span className="muted" data-testid="cc-group-n"><bdi>{total}</bdi></span></h3>
      <ul className="cc-people">{shown.map((s) => (
        <li key={s.participant_id} data-reason={s.reason} data-testid="cc-stuck-row">
          <div className="cc-who">{onPerson ? <button type="button" className="link op-person" data-person={s.participant_id} onClick={() => onPerson(s.participant_id)}><b>{s.name || '·'}</b></button> : <b>{s.name || '·'}</b>}
            {!narrow && showCohort && s.cohort && <small className="muted">{s.cohort}</small>}</div>
          <div className="cc-why"><span>{narrow && showCohort && s.cohort ? `${s.cohort}، ` : ''}{ORG_STUCK_REASON_AR[s.reason]}{V.since(s.days) && <small className="op-bad"> {V.since(s.days)}</small>}</span>
            <small className="muted cc-next">{V.next}: {ORG_STUCK_NEXT_AR[s.reason]}</small></div>
          {/* وفي السطر المطوي عنوان المجموعة يقول عند من هي، فلا يُعاد على كل اسم */}
          {!(narrow && owner !== 'participant') && <RemindOne s={s} name={s.name || ''} remind={remind} onDone={onReminded} />}
        </li>
      ))}</ul>
      {!all && rows.length > SHOWN && <button type="button" className="btn ghost sm" onClick={() => setAll(true)} data-testid="cc-more">{V.more(rows.length - SHOWN)}</button>}
      {!(narrow && owner !== 'participant') && total > rows.length && (all || rows.length <= SHOWN) && <p className="small muted">{V.capped(rows.length, total)}</p>}
    </div>
  );
}

/** «من توقف ولماذا»: القائمة الواحدة بدفعة الصفحة، مجموعة بمن عليه الخطوة، ومعها التذكير الواحد
 *  narrow: ترتيب الهاتف، من عليهم الخطوة ثم التذكير ثم ما يُطوى. calm: لا طلب ولا متوقف في الجهة كلها، فجملة واحدة
 *  @param {{ sc: any, cohort?: string|null, cohortName?: string, showCohort?: boolean, narrow?: boolean, calm?: boolean, canRemind?: boolean, onPerson?: ((id: string) => void)|null, onReminded?: () => void, onRetry?: () => void }} p */
export function OrgStuck({ sc, cohort = null, cohortName = '', showCohort = false, narrow = false, calm = false, onPerson = null, onReminded, onRetry }) {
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
  // «ذكّر سببًا واحدًا» وعد بتذكير: لا يُقال إلا وفي الدفعة من يُذكَّر ومن تذكير اليوم بقية
  const canPick = !!sc.remind?.enabled && sc.remind.left > 0 && (sc.remind_counts || []).some((x) => (!cohort || x.cohort_id === cohort) && x.n > 0);
  const scope = [cohortName, at ? ORG_STUCK_REASON_AR[at] : ''].filter(Boolean).join(' · ');
  const groups = ['participant', 'admin', 'expert'].map((o) => ({ owner: o, rows: rows.filter((s) => ownerOf(s.reason) === o),
    total: (at ? [at] : reasons).filter((k) => ownerOf(k) === o).reduce((a, k) => a + count(k), 0) })).filter((g) => g.total);
  const group = (g) => <StuckGroup key={`${g.owner}|${at}|${cohort || ''}`} {...g} narrow={narrow} showCohort={showCohort && !cohort} onPerson={onPerson} remind={sc.remind} onReminded={onReminded} />;
  const others = groups.filter((g) => g.owner !== 'participant');
  const missing = others.some((g) => g.total > g.rows.length);
  const sum = (k) => others.reduce((a, g) => a + (k === 'rows' ? g.rows.length : g.total), 0);
  const pick = reasons.length > 1 && <label className="small"><span className="sr-only">{V.reason}</span> <select className="input" value={at} onChange={(e) => setReason(e.target.value)} data-testid="cc-reason-pick">
    <option value="">{STUCK_AR.allStages} ({total})</option>{reasons.map((k) => <option key={k} value={k}>{ORG_STUCK_REASON_AR[k]} ({count(k)})</option>)}</select></label>;
  return (
    <section className="card cc" aria-labelledby="op-stuck-h" data-testid="org-stuck">
      {calm && !total ? <h2 id="op-stuck-h" className="op-h op-calm" tabIndex={-1} data-testid="org-calm">{V.calm}</h2> : <>
      <h2 id="op-stuck-h" className="op-h" tabIndex={-1}>{V.stuckTitle} {total > 0 && <span className="chip warn" data-testid="cc-stuck-total"><bdi>{total}</bdi></span>}</h2>
      {!total ? <p className="small muted" data-testid="cc-none">{V.noneStuck}</p> : <>
        <p className="small muted cc-hint">{V.stuckHint}</p>
        {!narrow && <div className="cc-bar">{pick}</div>}
      </>}
      </>}
      {total > 0 && groups.filter((g) => !narrow || g.owner === 'participant').map(group)}
      {/* المفتاح ما اختاره المستخدم لا السبب بعد التحديث، فلا تضيع النتيجة إن خلا السبب المختار */}
      <Remind key={`${cohort || ''}|${reason}`} cohort={cohort} reason={at} count={remindable} scope={scope} remind={sc.remind} empty={!total} narrow={narrow} onDone={onReminded} />
      {narrow && total > 0 && (
        <div className="stp ov-lines">
          {others.length > 0 && <Row key="others" id="others" h={3} title={V.others} value={others.map((g) => `${V.othersOf[g.owner]} ${g.total}`).join('، ')} open={others.length === groups.length} data-testid="cc-others">{others.map(group)}</Row>}
          {missing && <p className="small muted" data-testid="cc-others-capped">{V.others}: {V.capped(sum('rows'), sum('total'))}</p>}
          {pick && <Row key="reason" id="reason" h={3} title={canPick ? V.oneReason : V.reason} value={at ? ORG_STUCK_REASON_AR[at] : STUCK_AR.allStages} data-testid="cc-reason">{pick}</Row>}
        </div>
      )}
    </section>
  );
}
