// ════════════════════════════════════════════════════════════════
// صف نتائج الدفعة (في «التحليل العام»)، والمتوقفون وتذكيرهم (قسم «المتوقفون»)، وطابور الخبراء (في «الخبراء»)
// ════════════════════════════════════════════════════════════════
// تعرض ولا تحسب: كل رقم من admin.scorecard وadmin.expert-backlog (scorecard.js وexpert-counts.js على الخادم)، وكل خلية رابط إلى
// شاشة مصدرها. «لم يُقس بعد» بدل الصفر حين لا قياس. التذكير الجماعي admin.remind-stuck القائم نفسه، لما على المشارك وحده.
// كانت الثلاثة في رئيسية الإدارة، ونُقلت كاملة إلى بيوتها باعتماد المالك 2026-12-23. الرئيسية تعرض منها سطرًا يفتحها.
import { openFromList } from '../review-queue.js';
import { PERSON_QUEUE_AR } from '../../../supabase/functions/leaders-api/labels.js';
import React, { useEffect, useMemo, useState } from 'react';
import { L } from '../leaders.js';
import '../admin-home.css';
import { BackHome } from '../BackHome.jsx';
import { stuckAr } from '../home.js';
import { ActionError, LoadError, Spinner, useUI } from '../ui.jsx';
import { usePhoneUi } from '../mobile-ui.js';
import { formatRoute, readQuery, writeQuery } from '../route.js';
import { reviewQuery } from '../review-flow.js';
import { REVIEW_TAB } from '../leaders-tabs.js';
import { SCORECARD_AR, STUCK_AR, STUCK_NEXT_AR, STUCK_OWNER_AR, STUCK_REASON_AR } from '../../../supabase/functions/leaders-api/labels.js';

const enc = encodeURIComponent;
export const SCORECARD_HREF = {
  stage: (id) => `#/leaders/insight?cohort=${enc(id)}`,
  completion: (id) => `#/leaders/progress?cohort=${enc(id)}`,
  initiatives: (id) => `#/leaders/progress?cohort=${enc(id)}`,
  impact: () => '#/leaders/impact',
  attendance: (id) => `#/leaders/activities?cohort=${enc(id)}`,
};

export function useRead(action, n) {
  const [d, setD] = useState(null);
  useEffect(() => {
    let live = true;
    setD(null);
    L(action, {}).catch((e) => ({ success: false, message: e?.message })).then((r) => live && setD(r));
    return () => { live = false; };
  }, [action, n]);
  return d;
}

const Unmeasured = () => <span className="la-muted">{SCORECARD_AR.unmeasured}</span>;
// الإشارة والرقم معزولان، والمعدود بعدهما في سطر عربي
const Points = ({ d }) => { const [v, unit] = SCORECARD_AR.points(d).split(' '); return <><bdi dir="ltr">{v}</bdi> {unit}</>; };
const Delta = ({ x }) => (x ? <><Points d={x.delta} /> <small className="la-muted">{SCORECARD_AR.n(x.n)}</small></> : <Unmeasured />);
const Pct = ({ v }) => <bdi dir="ltr">{v}%</bdi>;

function Th({ k }) {
  const def = SCORECARD_AR.defs[k];
  return <th scope="col" title={def}>{SCORECARD_AR.cols[k]}{def && <span className="metric-info" aria-hidden="true"> ⓘ</span>}</th>;
}

// ── صف نتائج الدفعة (المرحلة 2) ──
export const stuckHref = (id) => `#/leaders/stuck${id ? `?cohort=${enc(id)}` : ''}`;
function Scorecard({ rows }) {
  const C = SCORECARD_AR.cols;
  return (
    <section className="sc-board" aria-labelledby="sc-h">
      <h2 className="today-sec" id="sc-h">{SCORECARD_AR.title}</h2>
      <div className="table-wrap"><table className="data-table la-cards sc-table" aria-label={SCORECARD_AR.aria}>
        <thead><tr><th scope="col">{C.cohort}</th><Th k="stage" /><Th k="completion" /><Th k="initiatives" /><Th k="impact" /><Th k="rater" /><Th k="attendance" /><Th k="stuck" /></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.cohort_id} data-cohort={r.cohort_id}>
            <th scope="row" data-label={C.cohort}><b>{r.name}</b>{r.org && <><br /><small className="la-muted">{r.org}</small></>}</th>
            <td data-label={C.stage} data-k="stage"><a className="la-link" href={SCORECARD_HREF.stage(r.cohort_id)}>{r.stage_ar || '·'}</a> <small className="la-muted">{SCORECARD_AR.n(r.members)}</small></td>
            <td data-label={C.completion} data-k="completion"><a className="la-link" href={SCORECARD_HREF.completion(r.cohort_id)}>{r.completion ? <Pct v={r.completion.pct} /> : <span className="la-muted">{SCORECARD_AR.noSnap}</span>}</a></td>
            <td data-label={C.initiatives} data-k="initiatives"><a className="la-link" href={SCORECARD_HREF.initiatives(r.cohort_id)}>{SCORECARD_AR.initiatives(r.initiatives.submitted, r.initiatives.approved)}</a></td>
            <td data-label={C.impact} data-k="impact"><a className="la-link" href={SCORECARD_HREF.impact(r.cohort_id)}><Delta x={r.impact} /></a></td>
            <td data-label={C.rater} data-k="rater"><a className="la-link" href={SCORECARD_HREF.impact(r.cohort_id)}><Delta x={r.rater} /></a></td>
            <td data-label={C.attendance} data-k="attendance"><a className="la-link" href={SCORECARD_HREF.attendance(r.cohort_id)}>{r.attendance ? <Pct v={r.attendance.pct} /> : <span className="la-muted">{SCORECARD_AR.none}</span>}</a></td>
            <td data-label={C.stuck} data-k="stuck">{r.stuck
              ? <a className="la-link" href={stuckHref(r.cohort_id)}><span className="la-chip warn"><bdi>{r.stuck}</bdi></span></a>
              : <bdi>0</bdi>}</td>
          </tr>
        ))}</tbody>
      </table></div>
    </section>
  );
}

// حد الخادم للطلب الواحد (NUDGE_MAX في nudges.ts)، وما زاد يسقط بلا قول: يُرسل على دفعات
const REMIND_MAX = 50;
const approvalHref = (id) => `${formatRoute({ ctx: 'leaders', tab: REVIEW_TAB })}?${reviewQuery({ kind: 'approval', id })}`;

// ── قائمة التعثر والتذكير الجماعي (المرحلة 3) ──
function StuckList({ rows, total, cohorts, cohort, reason, onFilter, canWrite, onPerson }) {
  const ui = useUI();
  const phone = usePhoneUi();
  const [picked, setPicked] = useState(() => new Set());
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  // التذكير الذي لم يُرسل وسببه: يبقى مع التحديد حتى ينجح أو يتغير المختار
  const [fail, setFail] = useState(null);
  const writer = canWrite !== false;
  const shownRows = useMemo(() => rows.filter((s) => (!cohort || s.cohort_id === cohort) && (!reason || s.reason === reason)), [rows, cohort, reason]);
  const cap = phone ? 10 : 25;
  const shown = all ? shownRows : shownRows.slice(0, cap);
  const reasons = Object.keys(STUCK_REASON_AR).filter((k) => k === reason || rows.some((s) => s.reason === k));
  useEffect(() => { setFail(null); }, [cohort, reason]);
  const toggle = (id) => { setFail(null); setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; }); };
  const send = async (body, label, again = null) => {
    if (!again && !(await ui.confirm(`${label}؟`, { lines: [STUCK_AR.onlyParticipant], ok: 'ذكّرهم' }))) return;
    setBusy(true); setNote('');
    if (!again) setFail(null);
    try {
      const ids = body.participant_ids;
      // إعادة المحاولة تكمل ما قبلها: العدد الأخير لكل من ذُكّر
      let sent = again?.sent || 0, skipped = again?.skipped || 0;
      for (let i = 0; i === 0 || i < (ids?.length || 0); i += REMIND_MAX) {
        const part = ids ? { participant_ids: ids.slice(i, i + REMIND_MAX) } : body;
        const r = await L('admin.remind-stuck', part).catch((e) => ({ success: false, message: e?.message }));
        if (!r?.success) {
          // ما وصل يخرج من التحديد، وما لم يصل يبقى للمحاولة التالية
          const left = ids ? { participant_ids: ids.slice(i) } : body;
          if (ids && i) { setPicked(new Set(left.participant_ids)); setNote(STUCK_AR.sent(sent, skipped)); }
          setFail({ message: r?.message || 'تعذّر الاتصال بالخادم', body: left, label, sent, skipped });
          return;
        }
        sent += r.sent || 0;
        skipped += Object.values(r.skipped || {}).reduce((a, x) => a + x, 0);
      }
      setNote(STUCK_AR.sent(sent, skipped)); setFail(null);
      setPicked(new Set());
    } finally { setBusy(false); }
  };
  const ids = [...picked].filter((id) => shownRows.some((s) => s.participant_id === id && s.remindable));
  const can = shownRows.filter((s) => s.remindable);
  const allPicked = can.length > 0 && ids.length === can.length;
  // تحديد الكل يعرض الكل: لا يُذكَّر من لم يُرَ اسمه
  const pickAll = () => { setFail(null); if (!allPicked) setAll(true); setPicked(allPicked ? new Set() : new Set(can.map((s) => s.participant_id))); };
  const reasonRemindable = reason && rows.some((s) => s.reason === reason && s.remindable);
  return (
    <section className="sc-stuck" id="stuck-list" tabIndex={-1} aria-labelledby="stuck-h">
      <h2 className="today-sec" id="stuck-h">{stuckAr(total)}</h2>
      <div className="sc-stuck-bar">
        <label>{STUCK_AR.cohort} <select value={cohort} onChange={(e) => onFilter({ cohort: e.target.value })}><option value="">{STUCK_AR.allCohorts}</option>{cohorts.map((c) => <option key={c.cohort_id} value={c.cohort_id}>{c.name}</option>)}</select></label>
        <label>{STUCK_AR.stage} <select value={reason} onChange={(e) => onFilter({ reason: e.target.value })}><option value="">{STUCK_AR.allStages}</option>{reasons.map((k) => <option key={k} value={k}>{STUCK_REASON_AR[k]}</option>)}</select></label>
        {writer && reasonRemindable && <button type="button" className="btn-sm ghost" disabled={busy} onClick={() => send({ reason, ...(cohort ? { cohort_id: cohort } : {}) }, STUCK_AR.remindStage)}>{STUCK_AR.remindStage}</button>}
      </div>
      {note && <p className="la-muted" role="status">{note}</p>}
      <ActionError lead={STUCK_AR.sendFailed} message={fail?.message} busy={busy} onRetry={() => send(fail.body, fail.label, fail)} />
      {writer && can.length > 0 && (
        <div className="la-row inbox-req">
          <label className="la-check"><input type="checkbox" checked={allPicked} onChange={pickAll} /> <span>{STUCK_AR.pickAll(can.length)}</span></label>
          {ids.length > 0 && <button type="button" className="btn-sm primary" disabled={busy} onClick={() => send({ participant_ids: ids }, STUCK_AR.remind(ids.length))}>{STUCK_AR.remind(ids.length)}</button>}
        </div>
      )}
      {shownRows.length ? (
        <div className="table-wrap"><table className="data-table la-cards sc-stuck-table">
          <thead><tr>{writer && <th scope="col"><span className="sr-only">{STUCK_AR.pickAll(can.length)}</span></th>}<th scope="col">{STUCK_AR.cols.who}</th><th scope="col">{STUCK_AR.cols.cohort}</th><th scope="col">{STUCK_AR.cols.reason}</th><th scope="col">{STUCK_AR.cols.since}</th><th scope="col">{STUCK_AR.cols.owner}</th><th scope="col">{STUCK_AR.cols.next}</th></tr></thead>
          <tbody>{shown.map((s) => (
            <tr key={s.participant_id} data-reason={s.reason}>
              {writer && <td data-k="pick" data-label="">{s.remindable ? <label className="inbox-pick"><input type="checkbox" aria-label={STUCK_AR.pick(s.name)} checked={picked.has(s.participant_id)} onChange={() => toggle(s.participant_id)} /></label> : <small>{STUCK_AR.heldBy[s.owner]}</small>}</td>}
              <td data-k="who" data-label={STUCK_AR.cols.who}>{onPerson ? <button type="button" className="link" onClick={() => { openFromList(s.participant_id, { ids: shown.map((x) => x.participant_id), label: PERSON_QUEUE_AR.stuck(cohorts.find((c) => c.cohort_id === cohort)?.name) }); onPerson(s.participant_id); }}>{s.name || '·'}</button> : s.name || '·'}</td>
              <td data-k="cohort" data-label={STUCK_AR.cols.cohort}>{s.cohort}</td>
              <td data-k="reason" data-label={STUCK_AR.cols.reason}>{STUCK_REASON_AR[s.reason]}</td>
              <td data-k="since" data-label={STUCK_AR.cols.since}>{STUCK_AR.days(s.days)}</td>
              <td data-k="owner" data-label={STUCK_AR.cols.owner}>{STUCK_OWNER_AR[s.owner]}</td>
              <td data-k="next" data-label={STUCK_AR.cols.next}>{s.reason === 'approval' ? <a className="la-link" href={approvalHref(s.participant_id)}>{STUCK_AR.reviewApproval}</a> : STUCK_NEXT_AR[s.reason]}</td>
            </tr>
          ))}</tbody>
        </table></div>
      ) : <p className="la-muted">{STUCK_AR.emptyFor(cohort, reason)} <button type="button" className="la-link" onClick={() => onFilter({ cohort: '', reason: '' })}>{STUCK_AR.showAll}</button></p>}
      {!all && shownRows.length > shown.length && <button type="button" className="btn-sm ghost" onClick={() => setAll(true)}>{STUCK_AR.more(shownRows.length - shown.length)}</button>}
    </section>
  );
}

/** نتائج الدفعات في «التحليل العام». بلا دفعات: لا شيء */
export function CohortBoard() {
  const [n, setN] = useState(0);
  const d = useRead('admin.scorecard', n);
  if (!d) return null;
  if (!d.success) return <LoadError message={d.message || SCORECARD_AR.failed} onRetry={() => setN((x) => x + 1)} />;
  return d.cohorts?.length ? <Scorecard rows={d.cohorts} /> : null;
}

/** قسم «المتوقفون»: القائمة كاملة بتصفيتها وتذكيرها. ‎?cohort=‎ و‎?reason=‎ في الرابط يفتحانها مصفّاة، ويبقيان مع التحديث والرجوع */
export default function StuckScreen({ canWrite, onPerson }) {
  const [n, setN] = useState(0);
  const d = useRead('admin.scorecard', n);
  const [at, setAt] = useState(() => { const q = new URLSearchParams(readQuery()), r = q.get('reason') || ''; return { cohort: q.get('cohort') || '', reason: Object.hasOwn(STUCK_REASON_AR, r) ? r : '' }; });
  const page = (body) => <div className="wait"><BackHome />{body}</div>;
  if (!d) return page(<Spinner />);
  if (!d.success) return page(<LoadError message={d.message || SCORECARD_AR.failed} onRetry={() => setN((x) => x + 1)} />);
  const rows = d.stuck || [];
  if (!rows.length) return page(<p>{STUCK_AR.empty}</p>);
  const pick = (x) => { const v = { ...at, ...x }; setAt(v); writeQuery(new URLSearchParams(Object.entries(v).filter(([, y]) => y)).toString()); };
  return page(<StuckList rows={rows} total={d.stuck_total ?? rows.length} cohorts={d.cohorts || []} cohort={at.cohort} reason={at.reason} onFilter={pick} canWrite={canWrite} onPerson={onPerson} />);
}
