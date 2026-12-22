// ════════════════════════════════════════════════════════════════
// دفعات الجهة في بوابة المنسق (تصور لوحة الإدارة 2026-12-14، المرحلة 5)
// ════════════════════════════════════════════════════════════════
// تعرض ولا تحسب: كل رقم من coord.scorecard (scorecard.ts بالحساب نفسه في لوحة الإدارة، محصورًا في جهته على الخادم)، فلا يختلف رقم
// بين الشاشتين. التذكير الجماعي coord.remind-stuck القائم نفسه بالدفعة والسبب، بعد تأكيد، وبإيقاف الإدارة وحد الجهة اليومي.
import React, { useEffect, useMemo, useState } from 'react';
import { coordCall } from '../api.js';
import { restoreFocus, useKeepFocus } from '../keep-focus.js';
import { COORD_COHORTS_AR as T, fmtPct, SCORECARD_AR, STUCK_AR, STUCK_NEXT_AR, STUCK_OWNER_AR, STUCK_REASON_AR } from '../../../supabase/functions/leaders-api/labels.js';

const C = SCORECARD_AR.cols;
const Delta = ({ x }) => (x ? <><bdi dir="ltr">{SCORECARD_AR.points(x.delta)}</bdi> <small className="muted">{SCORECARD_AR.n(x.n)}</small></> : <span className="muted">{SCORECARD_AR.unmeasured}</span>);

function CohortCard({ r, onStuck }) {
  const cells = [
    ['stage', <>{r.stage_ar || '·'} <small className="muted">{SCORECARD_AR.n(r.members)}</small></>],
    ['completion', r.completion ? <bdi dir="ltr">{fmtPct(r.completion.pct)}</bdi> : <span className="muted">{SCORECARD_AR.noSnap}</span>],
    ['initiatives', SCORECARD_AR.initiatives(r.initiatives.submitted, r.initiatives.approved)],
    ['impact', <Delta x={r.impact} />],
    ['rater', <Delta x={r.rater} />],
    ['attendance', r.attendance ? <bdi dir="ltr">{fmtPct(r.attendance.pct)}</bdi> : <span className="muted">{SCORECARD_AR.none}</span>],
  ];
  return (
    <li className="cc-card" data-cohort={r.cohort_id} data-testid="cc-cohort">
      <div className="row between"><b>{r.name}</b>
        {r.stuck ? <button type="button" className="btn ghost sm" onClick={() => onStuck(r.cohort_id)}>{C.stuck} <span className="chip warn" data-testid="cc-stuck-n"><bdi>{r.stuck}</bdi></span></button>
          : <small className="muted">{C.stuck} <bdi data-testid="cc-stuck-n">0</bdi></small>}
      </div>
      <dl className="cc-cells">{cells.map(([k, v]) => (
        <div key={k} data-k={k}><dt title={SCORECARD_AR.defs[k]}>{C[k]}</dt><dd>{v}</dd></div>
      ))}</dl>
    </li>
  );
}

function Remind({ cohort, reason, count, scope, remind, onDone }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  // التركيز يتبع ما حلّ محل الزر: سؤال التأكيد، ثم النتيجة، أو زر التذكير بعد الإلغاء
  const [box, keep] = useKeepFocus([open, done, remind?.left]);
  useEffect(() => { setOpen(false); setDone(null); }, [cohort, reason]);
  if (!remind?.enabled) return <p className="small muted" data-testid="cc-remind-off">{T.off}</p>;
  const status = done && <p className="small" role="status" data-testid="cc-remind-done" ref={box} tabIndex={-1}>{done.success ? T.done(done.sent || 0, done.matched || 0) : done.message}</p>;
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

// يُحمَّل عند الفتح لا مع اللوحة: لوحة الجهة تفتح بطلب واحد (حارس leaders-audit-round2)
export default function CoordCohorts() {
  const [show, setShow] = useState(false);
  if (!show) return <section className="card cc" data-testid="coord-cohorts"><h3>{T.title}</h3><p className="small muted">{T.hint}</p><button type="button" className="btn sm" onClick={() => setShow(true)} data-testid="cc-open">{T.open}</button></section>;
  return <CohortsBody />;
}

function CohortsBody() {
  const [n, setN] = useState(0);
  const [d, setD] = useState(null);
  const [cohort, setCohort] = useState('');
  const [reason, setReason] = useState('');
  useEffect(() => { let live = true; coordCall('coord.scorecard').then((r) => live && setD(r)); return () => { live = false; }; }, [n]);
  // زر «اعرض دفعات جهتك» يختفي حين يُضغط: التركيز على عنوان البطاقة حين تصل
  const loaded = !!d;
  useEffect(() => { if (loaded) restoreFocus(document.getElementById('cc-h')); }, [loaded]);
  const stuck = d?.stuck || [];
  const shown = useMemo(() => stuck.filter((s) => (!cohort || s.cohort_id === cohort) && (!reason || s.reason === reason)), [stuck, cohort, reason]);
  if (!d) return <section className="card" aria-busy="true"><h3>{T.title}</h3><p className="small muted" role="status">{T.loading}</p></section>;
  if (!d.success) return <section className="card"><h3>{T.title}</h3><p className="alert err small" role="alert">{d.message || T.failed}</p><button type="button" className="btn ghost sm" onClick={() => setN((x) => x + 1)}>{T.retry}</button></section>;
  const rows = d.cohorts || [];
  // لا دفعات: تبقى البطاقة وتقول ذلك، فلا تختفي بعد ضغط زرها
  if (!rows.length && !stuck.length) return <section className="card cc" aria-labelledby="cc-h" data-testid="coord-cohorts"><h3 id="cc-h" tabIndex={-1}>{T.title}</h3><p className="small muted" data-testid="cc-empty">{SCORECARD_AR.empty}</p></section>;
  const reasons = Object.keys(STUCK_REASON_AR).filter((k) => stuck.some((s) => s.reason === k));
  // من الخادم قبل قص القائمة (remind_counts)، وإلا من القائمة المعروضة
  const remindable = Array.isArray(d.remind_counts)
    ? d.remind_counts.filter((x) => (!cohort || x.cohort_id === cohort) && (!reason || x.reason === reason)).reduce((a, x) => a + x.n, 0)
    : shown.filter((s) => s.remindable).length;
  const scope = [rows.find((r) => r.cohort_id === cohort)?.name, reason ? STUCK_REASON_AR[reason] : ''].filter(Boolean).join(' · ');
  const toStuck = (id) => {
    setCohort(id);
    requestAnimationFrame(() => { const el = document.getElementById('cc-stuck-h'); el?.scrollIntoView({ behavior: 'smooth', block: 'start' }); el?.focus({ preventScroll: true }); });
  };
  return (
    <section className="card cc" aria-labelledby="cc-h" data-testid="coord-cohorts">
      <h3 id="cc-h" tabIndex={-1}>{T.title}</h3>
      <p className="small muted">{T.hint}</p>
      {rows.length > 0 && <ul className="cc-list" aria-label={SCORECARD_AR.aria}>{rows.map((r) => <CohortCard key={r.cohort_id} r={r} onStuck={toStuck} />)}</ul>}
      {stuck.length > 0 && (
        <div className="cc-stuck">
          <h4 id="cc-stuck-h" tabIndex={-1}>{T.stuckTitle} <span className="chip warn" data-testid="cc-stuck-total"><bdi>{d.stuck_total ?? stuck.length}</bdi></span></h4>
          <div className="cc-bar">
            <label className="small">{STUCK_AR.cohort} <select className="input" value={cohort} onChange={(e) => setCohort(e.target.value)} data-testid="cc-cohort-pick">
              <option value="">{STUCK_AR.allCohorts}</option>{rows.map((r) => <option key={r.cohort_id} value={r.cohort_id}>{r.name}</option>)}</select></label>
            <label className="small">{STUCK_AR.stage} <select className="input" value={reason} onChange={(e) => setReason(e.target.value)} data-testid="cc-reason-pick">
              <option value="">{STUCK_AR.allStages}</option>{reasons.map((k) => <option key={k} value={k}>{STUCK_REASON_AR[k]}</option>)}</select></label>
          </div>
          <Remind cohort={cohort} reason={reason} count={remindable} scope={scope} remind={d.remind} onDone={() => setN((x) => x + 1)} />
          {shown.length ? <ul className="cc-people">{shown.map((s) => (
            <li key={s.participant_id} data-reason={s.reason} data-testid="cc-stuck-row">
              <div className="row between"><b>{s.name || '·'}</b><small className="muted">{STUCK_AR.days(s.days)}</small></div>
              <small className="muted">{[s.cohort, STUCK_REASON_AR[s.reason], `${STUCK_AR.cols.owner}: ${STUCK_OWNER_AR[s.owner]}`].join(' · ')}</small>
              <small>{STUCK_AR.cols.next}: {STUCK_NEXT_AR[s.reason]}</small>
            </li>
          ))}</ul> : <p className="small muted">{STUCK_AR.empty}</p>}
        </div>
      )}
    </section>
  );
}
