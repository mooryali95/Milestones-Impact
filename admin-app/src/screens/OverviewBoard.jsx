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
import { HOME_AR } from '../BackHome.jsx';
import { Days, PickBox, PickList, SelDock } from '../Daily.jsx';
import { Stage, StagePage } from '../Stage.jsx';
import { stuckAr } from '../home.js';
import { useFollowMarks } from '../follow-up.js';
import { FollowMark, MarksFailed } from './FollowUp.jsx';
import { ActionError, LoadError, useUI } from '../ui.jsx';
import { usePhoneUi } from '../mobile-ui.js';
import { formatRoute, readQuery, writeQuery } from '../route.js';
import { reviewQuery } from '../review-flow.js';
import { REVIEW_TAB } from '../leaders-tabs.js';
import { SCORECARD_AR, STUCK_AR, STUCK_NEXT_AR, STUCK_OWNER_AR, STUCK_REASON_AR } from '../../../supabase/functions/leaders-api/labels.js';
import '../stage.css';
import '../daily.css';
import '../stuck.css';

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
const toHome = { label: HOME_AR, onClick: () => { window.location.hash = '#/leaders/overview'; } };
// الاسم الأول كما يُنادى به: «عبد الله» و«أبو بكر» كلمتان
const callName = (name) => (/^(?:عبد|أبو|ابو|أم|ام)\s+\S+/.exec(String(name || '').trim()) || String(name || '').trim().split(/\s+/))[0];
// يُسمّى الواحد والاثنان في الزر ما دام الاسمان قصيرين مختلفين، وإلا فالعدد
function remindLabel(people, many) {
  const names = people.map((s) => callName(s.name));
  const named = names.length < 3 && names.every(Boolean) && new Set(names).size === names.length && names.join('').length <= 24;
  return named ? STUCK_AR.remindNames(names) : many(people.length);
}

function StuckList({ rows, total, cohorts, cohort, owner, reason, onFilter, canWrite, onPerson }) {
  const ui = useUI();
  const phone = usePhoneUi();
  const [picked, setPicked] = useState(() => new Set());
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  // at: من أين أُرسل (المشهد، أو شريط المحددين، أو سطر مشارك)، فتظهر النتيجة أو سبب التعذّر بجواره
  const [note, setNote] = useState(null);
  // التذكير الذي لم يُرسل وسببه: يبقى مع التحديد حتى ينجح أو يتغير المختار
  const [fail, setFail] = useState(null);
  const writer = canWrite !== false;
  const marks = useFollowMarks();
  const inCohort = useMemo(() => rows.filter((s) => !cohort || s.cohort_id === cohort), [rows, cohort]);
  const inOwner = useMemo(() => inCohort.filter((s) => !owner || s.owner === owner), [inCohort, owner]);
  const shownRows = useMemo(() => inOwner.filter((s) => !reason || s.reason === reason), [inOwner, reason]);
  const cap = phone ? 10 : 25;
  const shown = all ? shownRows : shownRows.slice(0, cap);
  const ofOwner = (k) => inCohort.filter((s) => s.owner === k).length;
  const ofReason = (k) => inOwner.filter((s) => s.reason === k).length;
  const reasons = Object.keys(STUCK_REASON_AR).filter((k) => k === reason || ofReason(k));
  const owners = Object.keys(STUCK_OWNER_AR).filter((k) => k === owner || ofOwner(k));
  // العدد الكامل من الخادم، وقائمته أقدم الحالات وحدها حين تزيد على حده
  // والدفعة المختارة عددها الكامل من صفها هي لا من الأسطر الواصلة
  const people = cohort ? Math.max(inCohort.length, cohorts?.find((c) => c.cohort_id === cohort)?.stuck || 0) : total;
  const partial = people > inCohort.length;
  useEffect(() => { setFail(null); }, [cohort, owner, reason]);
  const toggle = (id) => { setFail(null); setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; }); };
  // at مشارك واحد: نتيجته جملة لا عدد
  const said = (at, sent, skipped) => setNote({ at, text: ['stage', 'dock'].includes(at) ? STUCK_AR.sent(sent, skipped) : sent ? STUCK_AR.sentOne : STUCK_AR.skippedOne });
  const send = async (at, body, label, again = null) => {
    if (!again && !(await ui.confirm(`${label}؟`, { lines: [STUCK_AR.onlyParticipant], ok: ['', STUCK_AR.remindOne, 'ذكّرهما'][body.participant_ids?.length] || 'ذكّرهم' }))) return;
    setBusy(true); setNote(null);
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
          if (ids && i) { setPicked(new Set(left.participant_ids)); said(at, sent, skipped); }
          setFail({ at, message: r?.message || 'تعذّر الاتصال بالخادم', body: left, label, sent, skipped });
          return;
        }
        sent += r.sent || 0;
        skipped += Object.values(r.skipped || {}).reduce((a, x) => a + x, 0);
      }
      said(at, sent, skipped); setFail(null);
      // تذكير واحد من سطره لا يمحو تحديد غيره
      setPicked((p) => (ids ? new Set([...p].filter((id) => !ids.includes(id))) : new Set()));
    } finally { setBusy(false); }
  };
  const can = shownRows.filter((s) => s.remindable);
  const chosen = can.filter((s) => picked.has(s.participant_id));
  const allPicked = can.length > 0 && chosen.length === can.length;
  const idsOf = (list) => list.map((s) => s.participant_id);
  // تحديد الكل يعرض الكل: لا يُذكَّر من لم يُرَ اسمه
  const pickAll = () => { setFail(null); if (!allPicked) setAll(true); setPicked(allPicked ? new Set() : new Set(idsOf(can))); };
  const remindShown = () => { setAll(true); send('stage', { participant_ids: idsOf(can) }, remindLabel(can, STUCK_AR.remindAll)); };
  // السبب المختار يُذكَّر أصحابه كلهم بقرار الخادم، ومنهم من زاد على حد القائمة
  const act = !writer || !can.length ? null : reason
    ? <button type="button" className="stg-go" disabled={busy} onClick={() => send('stage', { reason, ...(cohort ? { cohort_id: cohort } : {}) }, STUCK_AR.remindStage)}>{STUCK_AR.remindStage}</button>
    : <button type="button" className="stg-go" disabled={busy} onClick={remindShown}>{remindLabel(can, STUCK_AR.remindAll)}</button>;
  // سبب لا يخص التبويب الجديد يُرفع، فلا يفتح التبويب فارغًا
  const pickOwner = (k) => onFilter({ owner: k, ...(k && reason && !inCohort.some((s) => s.reason === reason && s.owner === k) ? { reason: '' } : {}) });
  const open = (id) => { openFromList(id, { ids: idsOf(shown), label: PERSON_QUEUE_AR.stuck(cohorts.find((c) => c.cohort_id === cohort)?.name) }); onPerson(id); };
  // موضع النتيجة: بجوار ما أُرسل منه، وإن غاب سطره بعد التصفية ففوق القائمة
  const spot = (at) => (at === 'dock' || shown.some((s) => s.participant_id === at) ? at : 'stage');
  const told = (at, cls) => {
    const n = note && spot(note.at) === at ? note : null, f = fail && spot(fail.at) === at ? fail : null;
    return (n || f) && <div className={cls}>{n && <p role="status">{n.text}</p>}<ActionError lead={STUCK_AR.sendFailed} message={f?.message} busy={busy} onRetry={() => send(f.at, f.body, f.label, f)} /></div>;
  };
  const tabs = owners.length > 1 || owner
    ? [{ key: '', label: STUCK_AR.allOwners, n: people }, ...owners.map((k) => ({ key: k, label: STUCK_AR.heldBy[k] || STUCK_AR.onThem, n: ofOwner(k) }))] : undefined;
  return (
    <>
      <Stage low title={STUCK_AR.title} back={toHome} say={people ? stuckAr(people) : STUCK_AR.emptyFor(cohort, '').replace(/\.$/, '')}
        sub={partial ? null : STUCK_AR.turn(ofOwner('participant'), inCohort.length - ofOwner('participant'))} act={act} tabs={tabs} on={owner} onTab={pickOwner} tabsLabel={STUCK_AR.tabs} />
      <StagePage>
        <section className="dy stk" id="stuck-list" tabIndex={-1} aria-label={STUCK_AR.title}>
          <div className="dy-bar stk-bar">
            {writer && can.length > 0 && <PickBox checked={allPicked} some={chosen.length > 0} onChange={pickAll}>{STUCK_AR.pickAll(can.length)}</PickBox>}
            <PickList className="dy-end" label={STUCK_AR.cohort} value={cohort} onChange={(v) => onFilter({ cohort: v })}><option value="">{STUCK_AR.allCohorts}</option>{cohorts.map((c) => <option key={c.cohort_id} value={c.cohort_id}>{c.name}</option>)}</PickList>
            <PickList label={STUCK_AR.stage} value={reason} onChange={(v) => onFilter({ reason: v })}><option value="">{STUCK_AR.allStages}</option>{reasons.map((k) => <option key={k} value={k}>{STUCK_REASON_AR[k]} ({ofReason(k)})</option>)}</PickList>
          </div>
          {told('stage', 'stk-said')}
          <MarksFailed marks={marks} />
          {shownRows.length ? (
            <ul className={`dy-list stk-list${writer ? '' : ' is-read'}`}>
              {shown.map((s) => (
                <li key={s.participant_id} data-reason={s.reason}>
                  {writer && <div className="stk-pick" data-k="pick">{s.remindable
                    ? <PickBox aria-label={STUCK_AR.pick(s.name)} checked={picked.has(s.participant_id)} onChange={() => toggle(s.participant_id)} />
                    : s.reason === 'approval' && <span className="sr-only">{STUCK_AR.heldBy[s.owner]}</span>}</div>}
                  <div className="stk-days" data-k="since">{s.days == null ? <p className="dy-s">{STUCK_AR.days(null)}</p> : <Days n={s.days} />}</div>
                  <div className="stk-who" data-k="who">
                    <p className="dy-n">{onPerson ? <button type="button" onClick={() => open(s.participant_id)}>{s.name || '·'}</button> : s.name || '·'}</p>
                    <p className="dy-s">{s.cohort}</p>
                  </div>
                  <div className="stk-why" data-k="reason">
                    <p className="dy-w">{STUCK_REASON_AR[s.reason]}</p>
                    <p className="dy-s">{STUCK_AR.next(STUCK_NEXT_AR[s.reason])}</p>
                    <FollowMark list={marks.people[s.participant_id]} />
                  </div>
                  <div className="dy-a" data-k="act">
                    {s.reason === 'approval' ? <a className="stg-act" href={approvalHref(s.participant_id)} aria-label={STUCK_AR.reviewOf(s.name)}>{STUCK_AR.review}</a>
                      : !s.remindable ? <span className="dy-s">{STUCK_AR.heldBy[s.owner]}</span>
                        : writer && <button type="button" className="stg-act" disabled={busy} aria-label={STUCK_AR.remindNames([s.name])} onClick={() => send(s.participant_id, { participant_ids: [s.participant_id] }, STUCK_AR.remindNames([s.name]))}>{STUCK_AR.remindOne}</button>}
                  </div>
                  {told(s.participant_id, 'stk-said')}
                </li>
              ))}
            </ul>
          ) : <p className="stk-none">{people > 0 && !(partial && !inCohort.length) && <span>{owner ? STUCK_AR.emptyOwner : STUCK_AR.emptyFor(cohort, reason)}</span>} <button type="button" className="stg-act" onClick={() => onFilter({ cohort: '', owner: '', reason: '' })}>{STUCK_AR.showAll}</button></p>}
          {!all && shownRows.length > shown.length && <button type="button" className="stg-act stk-more" onClick={() => setAll(true)}>{STUCK_AR.more(shownRows.length - shown.length)}</button>}
          {partial && shown.length === shownRows.length && <p className="dy-s stk-more">{STUCK_AR.partial(rows.length)}</p>}
          {told('dock', 'stk-said is-dock')}
        </section>
      </StagePage>
      {chosen.length > 0 && (
        <SelDock n={chosen.length} onClear={() => { setFail(null); setPicked(new Set()); }}
          act={<button type="button" className="stg-go" disabled={busy} onClick={() => send('dock', { participant_ids: idsOf(chosen) }, remindLabel(chosen, STUCK_AR.remind))}>{remindLabel(chosen, STUCK_AR.remind)}</button>} />
      )}
    </>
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

/** قسم «المتوقفون»: القائمة كاملة بتصفيتها وتذكيرها. ‎?cohort=‎ و‎?owner=‎ و‎?reason=‎ في الرابط تفتحها مصفّاة، وتبقى مع التحديث والرجوع */
export default function StuckScreen({ canWrite, onPerson }) {
  const [n, setN] = useState(0);
  const d = useRead('admin.scorecard', n);
  const [at, setAt] = useState(() => {
    const q = new URLSearchParams(readQuery()), known = (k, map) => (Object.hasOwn(map, q.get(k) || '') ? q.get(k) : '');
    return { cohort: q.get('cohort') || '', owner: known('owner', STUCK_OWNER_AR), reason: known('reason', STUCK_REASON_AR) };
  });
  const stage = (say, busy) => <Stage low title={STUCK_AR.title} back={toHome} say={say} busy={busy} />;
  if (!d) return stage(STUCK_AR.loading, true);
  if (!d.success) return <>{stage(STUCK_AR.title)}<StagePage><LoadError message={d.message || SCORECARD_AR.failed} onRetry={() => setN((x) => x + 1)} /></StagePage></>;
  const rows = d.stuck || [];
  if (!rows.length) return stage(STUCK_AR.empty);
  const pick = (x) => { const v = { ...at, ...x }; setAt(v); writeQuery(new URLSearchParams(Object.entries(v).filter(([, y]) => y)).toString()); };
  return <StuckList rows={rows} total={d.stuck_total ?? rows.length} cohorts={d.cohorts || []} {...at} onFilter={pick} canWrite={canWrite} onPerson={onPerson} />;
}
