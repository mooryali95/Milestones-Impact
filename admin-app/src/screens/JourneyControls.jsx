// تحكم الإدارة من تبويب «الرحلة» (ملف الرحلة الموحد، المرحلة 6): ما يقبل التحكم لهذا المشارك وحده في مكان واحد —
// تغيير الخبير، وإسناد البطاقة إلى الفريق، وتغيير محكّم اللجنة، وتمديد موعد بند يحمل موعده أو مرحلة جارية بنافذة. كل إجراء بسبب مكتوب (JC_REASON_MIN)
// يُحفظ في السجل، والأفعال القائمة نفسها (admin.expert-reassign، admin.card-action) أو أغلفتها المسجّلة (admin.due-extend،
// admin.journey-judge). فتح المرحلة واعتمادها والإعفاء منها والنقل تبقى في قائمة كل مرحلة و«نقل إلى مرحلة» كما هي
import React, { useEffect, useState } from 'react';
import { dateOnly, L } from '../leaders.js';
import { useUI } from '../ui.jsx';
import { EXPERT_ROLE_AR, JOURNEY_CONTROLS_AR as T, JOURNEY_DUE_EXT_AR as DX } from '../../../supabase/functions/leaders-api/labels.js';
import { unitPlural } from '../sprint-board.js';
import { dueExtendBlock, JC_REASON_MIN, riyadhDay } from '../../../supabase/functions/leaders-api/journey-controls.js';

// نموذج صغير واحد لكل إجراء: حقول خاصة به ثم السبب وزر الحفظ
function Act({ label, name = label, testid, ready = true, block = null, children, onSave }) {
  const { toast } = useUI();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!open) return <button type="button" className="btn-sm ghost" data-testid={testid} aria-label={name === label ? undefined : name} onClick={() => setOpen(true)}>{label}</button>;
  const ok = ready && !block && reason.trim().length >= JC_REASON_MIN;
  const save = async (e) => {
    e.preventDefault();
    if (!ok || busy) return;
    setBusy(true); setError('');
    const r = await onSave(reason.trim());
    setBusy(false);
    if (!r?.success) { setError(r?.message || 'تعذّر الحفظ'); return; }
    toast(T.done); setOpen(false); setReason('');
  };
  return (
    <form className="jc-form" onSubmit={save} data-testid={`${testid}-form`}>
      {children}
      <label className="la-muted small">{T.reasonLabel}
        <textarea rows={2} required minLength={JC_REASON_MIN} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} aria-label={`${name}: ${T.reasonLabel}`} />
      </label>
      {block && <p className="la-err small" role="alert">{block}</p>}
      {error && <p className="la-err small" role="alert">{error}</p>}
      <div className="la-row">
        <button className="btn-sm primary" disabled={!ok || busy}>{busy ? 'لحظة…' : label}</button>
        <button type="button" className="btn-sm ghost" onClick={() => { setOpen(false); setError(''); }}>إلغاء</button>
      </div>
    </form>
  );
}

// سبرنتات هذا المشارك: ما في رحلته، وما في برنامجه وليس فيها. «أضف» و«أنقص» لهذا المشارك وحده بسبب يُحفظ (admin.stage-override)،
// والخادم يرفض إنقاص ما بدأ أو فيه عمل ويقول سببه. لا يظهر إلا في برنامج بالسبرنتات
function Sprints({ pid, programId, journey, onDone }) {
  const mine = journey.filter((s) => s.sprint);
  const [rest, setRest] = useState([]);
  const has = mine.map((s) => s.key).join('|');
  useEffect(() => {
    if (!has || !programId) return undefined;
    let live = true;
    const got = new Set(has.split('|'));
    L('admin.sprint-board', { program_id: programId }).then((r) => live && setRest(r?.success ? r.stages.filter((s) => s.active !== false && s.rules?.sprint && !got.has(s.key)) : [])).catch(() => {});
    return () => { live = false; };
  }, [has, programId]);
  if (!mine.length) return null;
  const { unit } = mine[0].sprint;
  const set = (key, stage_action) => async (note) => { const r = await L('admin.stage-override', { participant_id: pid, stage_key: key, stage_action, note }); if (r.success) onDone(); return r; };
  return (
    <div data-testid="jc-sprints">
      <h4>ال{unitPlural(unit)} في رحلته: {mine.length}{rest.length ? ` من ${mine.length + rest.length}` : ''}</h4>
      <ul className="jc-list">
        {mine.map((s) => (
          <li key={s.key} data-testid="jc-sprint-in"><span><b>{s.sprint.n}. {s.title_ar}</b></span>
            {mine.length > 1 && <Act label="أنقص" name={`أنقص «${s.title_ar}» من رحلته`} testid="jc-sprint-off" onSave={set(s.key, 'exclude')} />}</li>
        ))}
        {rest.map((s) => (
          <li key={s.key} data-testid="jc-sprint-out"><span>{s.title_ar} <small className="la-muted">ليس في رحلته</small></span>
            <Act label="أضف" name={`أضف «${s.title_ar}» إلى رحلته`} testid="jc-sprint-on" onSave={set(s.key, 'include')} /></li>
        ))}
      </ul>
    </div>
  );
}

function Advisor({ x, onDone }) {
  const [opts, setOpts] = useState(null);
  const [pick, setPick] = useState('');
  useEffect(() => { let live = true; L('admin.expert-reassign-options', { id: x.id }).then((r) => live && setOpts(r.success ? r.options : [])).catch(() => live && setOpts([])); return () => { live = false; }; }, [x.id]);
  return (
    <Act label={T.changeAdvisor} testid="jc-advisor" ready={!!pick} onSave={async (reason) => { const r = await L('admin.expert-reassign', { id: x.id, expert_id: pick, reason }); if (r.success) onDone(); return r; }}>
      <select className="filter-select" aria-label="الخبير" value={pick} onChange={(e) => setPick(e.target.value)}>
        <option value="">اختر خبيرًا</option>
        {(opts || []).map((o) => <option key={o.id} value={o.id} disabled={o.current && x.status === 'offered'}>{o.full_name}{o.outside ? ` · ${o.why}` : o.match != null ? ` · ${o.match}` : ''}{o.current ? ' · الحالي' : ''}</option>)}
      </select>
    </Act>
  );
}

function AssignJudge({ pid, cohortId, onDone }) {
  const [pool, setPool] = useState(null);
  const [pick, setPick] = useState('');
  const [cohort, setCohort] = useState(cohortId);
  const [allow, setAllow] = useState(false);
  useEffect(() => {
    let live = true;
    L('admin.panel-item', { participant_id: pid }).then((r) => { if (!live) return; setPool(r?.panel?.pool || []); if (r?.panel?.cohort_id) setCohort(r.panel.cohort_id); }).catch(() => live && setPool([]));
    return () => { live = false; };
  }, [pid]);
  const adv = !!(pool || []).find((e) => e.id === pick)?.advisor;
  if (!cohort) return null;
  // مرشد المبادرة لا يُسند إلا باختيار صريح (تجاوز panel.allow-advisor المسجّل)، لا تلقائيًا عند اختياره
  return (
    <Act label={T.assignJudge} testid="jc-judge-assign" ready={!!pick && (!adv || allow)}
      onSave={async (reason) => { const r = await L('admin.journey-judge', { participant_id: pid, op: 'assign', cohort_id: cohort, expert_id: pick, allow_advisor: adv && allow, reason }); if (r.success) onDone(); return r; }}>
      <select className="filter-select" aria-label="المحكّم" value={pick} onChange={(e) => { setPick(e.target.value); setAllow(false); }}>
        <option value="">اختر محكّمًا</option>
        {(pool || []).map((e) => <option key={e.id} value={e.id}>{e.full_name}{e.advisor ? ' · مرشده' : ''}</option>)}
      </select>
      {adv && <label className="la-muted small"><input type="checkbox" checked={allow} onChange={(e) => setAllow(e.target.checked)} data-testid="jc-allow-advisor" /> {T.allowAdvisor}</label>}
    </Act>
  );
}

function Due({ d, pid, onDone }) {
  const [to, setTo] = useState('');
  const block = to ? dueExtendBlock(d.due_date, to, 'x'.repeat(JC_REASON_MIN)) : null;
  return (
    <li data-testid="jc-due" data-kind={d.kind}>
      <span><b>{d.kind === 'stage' ? `${DX.kind.stage}: ${d.title || d.id}` : T.kind[d.kind] || DX.kind[d.kind] || d.kind}</b>{d.expert ? ` · ${d.expert}` : ''} <small className="la-muted">{d.due_date ? (d.extended ? DX.extended(riyadhDay(d.due_date)) : T.dueOn(riyadhDay(d.due_date))) : ''}</small></span>
      <Act label={d.kind === 'stage' ? DX.extendStage : T.extend} testid="jc-extend" ready={!!to} block={block}
        onSave={async (reason) => { const r = await L('admin.due-extend', { participant_id: pid, kind: d.kind, id: d.id, due_date: to, reason }); if (r.success) onDone(); return r; }}>
        <label className="la-muted small">{T.newDate}<input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label={T.newDate} /></label>
      </Act>
    </li>
  );
}

export default function JourneyControls({ pid, onDone, journey = [], programId = null }) {
  const [c, setC] = useState(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    L('admin.journey-controls', { participant_id: pid }).then((r) => live && setC(r?.success ? r : null)).catch(() => live && setC(null));
    return () => { live = false; };
  }, [pid, tick]);
  if (!c) return null;
  const done = () => { setTick((t) => t + 1); onDone?.(); };
  const cohortId = c.panel_cohort || c.judges[0]?.cohort_id || null;
  const any = c.advisors.length || c.card || c.judges.length || c.dues.length || cohortId || journey.some((s) => s.sprint);
  return (
    <section className="la-card jc" aria-labelledby="jc-h" data-testid="journey-controls">
      <h3 id="jc-h">{T.title}</h3>
      <p className="la-muted small">{any ? T.hint : T.empty}</p>
      <Sprints pid={pid} programId={programId} journey={journey} onDone={done} />
      {c.advisors.length > 0 && <>
        <h4>{T.advisors}</h4>
        <ul className="jc-list">{c.advisors.map((x) => (
          <li key={x.id} data-testid="jc-advisor-row">
            <span><b>{EXPERT_ROLE_AR[x.role] || x.role}</b> · {x.expert || T.noExpert} <small className="la-muted">{T.status[x.status] || x.status}</small></span>
            {x.changeable ? <Advisor x={x} onDone={done} /> : <small className="la-muted">{T.advisorAccepted}</small>}
          </li>
        ))}</ul>
      </>}
      {c.card && <>
        <h4>{T.card}</h4>
        <ul className="jc-list"><li>
          <span className="la-muted small">{c.card.submitted_at ? `سُلّمت ${dateOnly(c.card.submitted_at)}` : ''}</span>
          <Act label={T.cardReassign} testid="jc-card" block={c.card.block}
            onSave={async (reason) => { const r = await L('admin.card-action', { id: c.card.id, card_action: 'reassign', reason }); if (r.success) done(); return r; }} />
        </li></ul>
      </>}
      {(c.judges.length > 0 || cohortId) && <>
        <h4>{T.judges}</h4>
        {c.judges.length > 0 && <ul className="jc-list">{c.judges.map((j) => (
          <li key={j.id} data-testid="jc-judge-row">
            <span>{j.expert || T.noExpert}</span>
            <Act label={T.releaseJudge} testid="jc-judge-release"
              onSave={async (reason) => { const r = await L('admin.journey-judge', { participant_id: pid, op: 'release', id: j.id, reason }); if (r.success) done(); return r; }} />
          </li>
        ))}</ul>}
        <AssignJudge pid={pid} cohortId={cohortId} onDone={done} />
      </>}
      {c.dues.length > 0 && <>
        <h4>{T.dues}</h4>
        <ul className="jc-list">{c.dues.map((d) => <Due key={`${d.kind}-${d.id}`} d={d} pid={pid} onDone={done} />)}</ul>
      </>}
    </section>
  );
}
