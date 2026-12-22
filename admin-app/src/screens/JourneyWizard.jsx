// ════════════════════════════════════════════════════════════════
// «ابنِ الرحلة آليًا» في تبويب «الرحلة» (مولد الرحلة)
// ════════════════════════════════════════════════════════════════
// أربعة أسئلة (البدء، المدة، النوع، عدد المشاركين) و«متقدم» بثلاثة (عدد أيام التدريب، أيام الأسبوع، النمط). generateJourney
// يقترح المراحل ونوافذها وأنماطها و«خطة أيام» بلا تواريخ؛ وتواريخ الأيام في المعاينة من مولد الأيام نفسه (admin.days-generate
// بـpreview)، فلا تختلف المعاينة عن المحفوظ. «أنشئ الرحلة» يكتب الخطة بكاتبها (admin.cohort-plan op=generate) ثم الأيام
// بكاتبها الوحيد (admin.days-generate) لكل مجموعة. وفي الدفعة الجارية «أعد توزيع ما لم يبدأ» يوزع الأيام المقبلة وحدها.
// وبرنامج السبرنتات: الأسئلة نفسها، والمعاينة جدول بكل سبرنت وتاريخيه ويومه، وأيام كل السبرنتات والمجموعات في طلب واحد كله أو لا
// شيء (scope: sprints). وقبل أن تكون للدفعة مجموعة يُعرض الجدول نفسه بالتواريخ التي سيقترحها (placeDays).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { L } from '../leaders.js';
import { Spinner, useEscape, useUI } from '../ui.jsx';
import { dateOnly } from '../dates.js';
import { impactAr } from '../cohort-journey.js';
import { unitCount } from '../sprint-board.js';
import {
  generateJourney, JOURNEY_PRESETS, JOURNEY_TYPE_AR, journeyRules, PARTICIPANTS_DEFAULT,
} from '../../../supabase/functions/leaders-api/journey-gen.js';
import { addDays } from '../../../supabase/functions/leaders-api/milestones.js';
import { countAr } from '../../../supabase/functions/leaders-api/labels.js';
import { dayOrder, placeDays } from '../../../supabase/functions/leaders-api/nadwa-days.js';

/** ملخص المولد كما يُقال: «6 محطات» لا «6 × محطة» */
export const genSummaryAr = (t) => String(t || '').replace(/^(\d+) × ([^،]+)/, (_, n, u) => unitCount(Number(n), u));

const WEEKDAYS_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const OP_AR = { create: 'جديد', update: 'يُنقل', keep: 'يبقى', cancel: 'يُلغى' };

const todayIso = () => new Date().toISOString().slice(0, 10);
/** الأحد القادم: الافتراضي لتاريخ البدء */
export const nextSunday = (from = todayIso()) => {
  const wd = new Date(`${from}T00:00:00Z`).getUTCDay();
  return addDays(from, wd === 0 ? 7 : 7 - wd);
};

/** طلب مولد الأيام من خطة الأيام: المدخلات وحدها، والتواريخ يحسبها الخادم */
export function daysBody(dayPlan, { cohortId, requirementId, groupId, redistribute = false }) {
  return {
    cohort_id: cohortId, requirement_id: requirementId, group_id: groupId, start: dayPlan.start, weekdays: dayPlan.weekdays,
    count: dayPlan.count, every_weeks: dayPlan.every_weeks, mode: dayPlan.mode, title: dayPlan.title, time: '09:00', minutes: 360,
    ...(redistribute ? { redistribute: true } : {}),
  };
}

/** طلب أيام السبرنتات كلها. windows للمعاينة وحدها: نوافذ خطة لم تُحفظ بعد، والحفظ يقرأ الخطة المحفوظة */
export function sprintDaysBody(g, cohortId, preview = false) {
  const { weekdays, mode, default_mode } = g.sprints;
  return {
    cohort_id: cohortId, scope: 'sprints', weekdays, ...(mode ? { mode } : {}), ...(default_mode ? { default_mode } : {}),
    ...(preview ? { preview: true, windows: Object.fromEntries(g.plan.stages.filter((s) => s.from && s.to).map((s) => [s.key, { from: s.from, to: s.to }])) } : {}),
  };
}
/** صفوف جدول السبرنتات: كل سبرنت ويوم الختام بتاريخيه وأيامه. days: أيام الخادم (المعاينة)، وبلا مجموعات تُوضع هنا بالدالة نفسها */
export function sprintRows(g, days = null, blocked = []) {
  const list = Array.isArray(g.dayPlan) ? g.dayPlan : [];
  const ahead = list.filter((x) => !g.sprints.not_before || !x.to || x.to >= g.sprints.not_before);
  const placed = days ? [] : placeDays(ahead, { weekdays: g.sprints.weekdays, notBefore: g.sprints.not_before, blocked });
  return g.sprints.rows.map((r) => {
    const dates = days
      ? days.filter((x) => x.stage_key === r.key && x.op !== 'cancel' && x.date).map((x) => ({ date: x.date, op: x.op, mode: x.mode, out: x.date < r.from || x.date > r.to }))
      : ahead.flatMap((x, i) => (x.stage_key === r.key ? placed[i].dates.map((date) => ({ date, op: 'create', mode: x.mode, out: false })) : []));
    // المجموعات غالبًا في التواريخ نفسها: كل تاريخ مرة، وما اختلف منها يظهر كله
    const seen = new Map();
    for (const x of dates) { const k = `${x.date}|${x.mode}`; if (!seen.has(k) || seen.get(k).op === 'create') seen.set(k, x); }
    return { ...r, some: !!list.find((x) => x.stage_key === r.key)?.for, workshop: list.some((x) => x.stage_key === r.key),
      past: !!g.sprints.not_before && !!r.to && r.to < g.sprints.not_before, dates: [...seen.values()].sort((a, b) => a.date.localeCompare(b.date)) };
  });
}
const weekdayAr = (d) => WEEKDAYS_AR[new Date(`${d}T00:00:00Z`).getUTCDay()];

function SprintTable({ g, days, blocked }) {
  const rows = sprintRows(g, days, blocked);
  // السنة مكتوبة فوق الجدول في «من … إلى …»، فلا تتكرر في كل خانة إلا حين تمتد الرحلة على سنتين
  const oneYear = new Set(rows.flatMap((r) => [r.from, r.to]).filter(Boolean).map((v) => String(v).slice(0, 4))).size === 1;
  const day = (v) => (oneYear ? dateOnly(v).replace(/\s*[\d٠-٩]{4}$/, '') : dateOnly(v));
  return (
    <div className="table-wrap">
      <table className="data-table" data-testid="gen-sprints">
        <caption className="sr-only">الرحلة المقترحة: تاريخا كل {g.sprints.unit} ويوم حضوره</caption>
        <thead><tr><th scope="col">{g.sprints.unit}</th><th scope="col">من</th><th scope="col">إلى</th><th scope="col">يوم الحضور</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} data-stage={r.key}>
              <th scope="row">{r.title}{r.some && <small className="la-muted"> · لبعض المسارات</small>}</th>
              <td>{day(r.from)}</td><td>{day(r.to)}</td>
              <td>
                {r.dates.map((x) => (
                  <div key={`${x.date}${x.mode}`} className={x.out ? 'cj-warn' : undefined}>
                    {weekdayAr(x.date)} {day(x.date)} · {x.mode === 'online' ? 'أونلاين' : 'حضوري'}{x.op !== 'create' ? ` · ${OP_AR[x.op]}` : ''}{x.out ? ' · خارج التاريخين' : ''}
                  </div>
                ))}
                {!r.dates.length && <span className="la-muted">{!r.workshop ? 'بلا يوم حضور' : r.past ? 'مضى' : 'لا يتسع ليومه'}</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const riyadhDay = (iso) => (iso ? new Date(Date.parse(iso) + 3 * 36e5).toISOString().slice(0, 10) : '');

export default function JourneyWizard({ def, cohort, onClose, onSaved }) {
  // لا يُغلق أثناء الحفظ: كتابة الأيام لكل مجموعة متتابعة، وإغلاقها في منتصفها يضيّع نتيجتها أو خطأها
  const busyRef = useRef(false);
  const close = () => { if (!busyRef.current) onClose(); };
  useEscape(close);
  const { prompt } = useUI();
  // آخر نسخة محفوظة للدفعة: حفظ الخطة من «أعد توزيع ما لم يبدأ» يغيرها، فلا يُرفض حفظ تالٍ بنسخة قديمة
  const baseAt = useRef(cohort?.updated_at || null);
  const today = todayIso();
  const started = !!(cohort?.starts_on && String(cohort.starts_on).slice(0, 10) <= today);
  const tpl = cohort?.identity?.template?.inputs || null;
  const [start, setStart] = useState(() => (started ? String(cohort.starts_on).slice(0, 10) : tpl?.start || (cohort?.starts_on && String(cohort.starts_on).slice(0, 10) > today ? String(cohort.starts_on).slice(0, 10) : nextSunday(today))));
  const [days, setDays] = useState(() => tpl?.days || 90);
  const [endMode, setEndMode] = useState(false);
  const [end, setEnd] = useState('');
  const [type, setType] = useState(() => tpl?.type || 'org');
  const [participants, setParticipants] = useState(PARTICIPANTS_DEFAULT);
  const [adv, setAdv] = useState(() => {
    const a = tpl?.advanced || {};
    return Object.fromEntries(Object.entries(a).filter(([k]) => ['trainingDays', 'weekdays', 'mode'].includes(k)));
  });
  const [showAdv, setShowAdv] = useState(false);
  const [busy, setBusyState] = useState(false);
  const setBusy = (v) => { busyRef.current = v; setBusyState(v); };
  const [err, setErr] = useState('');
  const [done, setDone] = useState('');
  const [impact, setImpact] = useState(null);
  const [grid, setGrid] = useState(null);
  const [daysPv, setDaysPv] = useState(null);

  const inputs = useMemo(() => ({ start, type, participants: Number(participants) || PARTICIPANTS_DEFAULT, advanced: adv, ...(endMode && end ? { end } : { days: Number(days) || 90 }) }),
    [start, type, participants, adv, endMode, end, days]);
  const stages = useMemo(() => [...(def?.stages || [])].filter((s) => s.active !== false).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)), [def]);
  const blocked = def?.blocked || null;
  const g = useMemo(() => generateJourney(inputs, { stages, requirements: def?.requirements || [], cohort, today, blocked }), [inputs, stages, def, cohort, today, blocked]);
  const base = useMemo(() => journeyRules(g.ok ? g.days : Number(days) || 90), [g, days]);
  const pickType = (k) => {
    setType(k);
    setAdv((a) => { const n = { ...a }; if (k === 'self') { delete n.trainingDays; delete n.mode; } return n; });
  };
  const setA = (k, v) => setAdv((a) => { const n = { ...a }; if (v === undefined || v === '' || v === null || (Array.isArray(v) && !v.length)) delete n[k]; else n[k] = v; return n; });

  // المجموعات ونشاط الحضور من شبكة الأيام: الأيام تُكتب لكل مجموعة في أول نشاط حضور
  useEffect(() => {
    let live = true;
    L('admin.days-grid', { cohort_id: cohort.id }).then((r) => { if (live) setGrid(r || { success: false }); });
    return () => { live = false; };
  }, [cohort.id]);
  const target = grid?.success && grid.ready && grid.requirement_id && grid.groups?.length ? { requirementId: grid.requirement_id, groups: grid.groups } : null;
  // برنامج السبرنتات: خطة الأيام قائمة، وطلبها واحد لكل المجموعات
  const sprints = g.ok && g.sprints ? g.sprints : null;
  const sprintGroups = sprints && Array.isArray(g.dayPlan) && g.dayPlan.length && grid?.success && grid.ready ? grid.groups?.length || 0 : 0;
  const dayPlan = g.ok && !sprints ? g.dayPlan : null;
  const bodyFor = (groupId, redistribute = started) => daysBody(dayPlan, { cohortId: cohort.id, requirementId: target.requirementId, groupId, redistribute });

  // أثر الخطة على الأعضاء، وتواريخ الأيام من مولد الأيام (معاينة لأول مجموعة)، بعد سكون المدخلات
  useEffect(() => {
    if (!g.ok) { setImpact(null); setDaysPv(null); return undefined; }
    let live = true;
    setImpact({ loading: true });
    setDaysPv((dayPlan && target) || sprintGroups ? { loading: true } : null);
    const t = setTimeout(() => {
      L('admin.cohort-plan', { cohort_id: cohort.id, op: 'generate', inputs }).then((r) => { if (live) setImpact(r); });
      if (sprintGroups) L('admin.days-generate', sprintDaysBody(g, cohort.id, true)).then((r) => { if (live) setDaysPv(r || { success: false }); });
      if (dayPlan && target) L('admin.days-generate', { ...bodyFor(target.groups[0].id), preview: true }).then((r) => { if (live) setDaysPv(r || { success: false }); });
    }, 600);
    return () => { live = false; clearTimeout(t); };
  }, [g.ok, inputs, cohort.id, JSON.stringify(g.ok ? g.dayPlan : null), target?.requirementId, target?.groups?.length, sprintGroups]);

  // الأيام لكل مجموعة بكاتبها الوحيد. يعيد عدد المجموعات التي حُفظت، ويقف عند أول رفض برسالته
  const writeSprintDays = async () => {
    const send = (extra = {}) => L('admin.days-generate', { ...sprintDaysBody(g, cohort.id), ...extra });
    let r = await send();
    if (r?.code === 'day_conflict') {
      // المدرب أو المكان نفسه في الوقت نفسه: السبب يُحفظ في السجل، وبلا سبب لا تُكتب الأيام
      const why = await prompt('يتعارض موعد مع جلسة أخرى أو أيام محجوبة. اكتب سببًا للمضي من 3 أحرف فأكثر، يُحفظ في السجل', '');
      if (why && why.trim().length >= 3) r = await send({ override_reason: why.trim() });
    }
    return r?.success ? { ok: true, n: sprintGroups } : { ok: false, n: 0, msg: `الرحلة: ${r?.message || 'تعذّر حفظ الأيام'}` };
  };
  const writeDays = async (redistribute) => {
    if (sprints) return sprintGroups ? writeSprintDays() : { ok: true, n: 0 };
    if (!dayPlan || !target) return { ok: true, n: 0 };
    let n = 0;
    for (const grp of target.groups) {
      const r = await L('admin.days-generate', bodyFor(grp.id, redistribute));
      if (!r?.success) return { ok: false, n, msg: `${grp.name}: ${r?.message || 'تعذّر حفظ الأيام'}` };
      n += 1;
    }
    return { ok: true, n };
  };
  // الخطة أولًا بكاتبها، فتبقى الأيام المكتوبة بعدها مطابقة للخطة المحفوظة
  const savePlan = async () => {
    const r = await L('admin.cohort-plan', { cohort_id: cohort.id, op: 'generate', save: true, inputs, ...(baseAt.current ? { base_updated_at: baseAt.current } : {}) });
    if (r?.success && r.cohort?.updated_at) baseAt.current = r.cohort.updated_at;
    return r || { success: false };
  };
  const create = async () => {
    setBusy(true); setErr('');
    const r = await savePlan();
    if (!r.success) { setBusy(false); setErr(r.message || 'تعذّر إنشاء الرحلة'); return; }
    const d = await writeDays(started);
    setBusy(false);
    if (!d.ok) { setErr(`حُفظت خطة الرحلة، ولم تُحفظ أيام ${d.msg}. أعد المحاولة من شبكة الأيام.`); return; }
    onSaved({ ...r, days_groups: d.n });
  };
  // دفعة بلا مجموعة: تُضاف واحدة من هنا فتُنشأ أيام الحضور مع الخطة نفسها، بلا خروج وعودة
  const addGroup = async () => {
    setBusy(true); setErr('');
    const r = await L('admin.cohort-group-save', { cohort_id: cohort.id, name: 'المجموعة 1' });
    if (r?.success) setGrid(await L('admin.days-grid', { cohort_id: cohort.id }) || { success: false });
    setBusy(false);
    if (!r?.success) setErr(r?.message || 'تعذّرت إضافة المجموعة');
  };
  const redistribute = async () => {
    setBusy(true); setErr(''); setDone('');
    const r = await savePlan();
    if (!r.success) { setBusy(false); setErr(r.message || 'تعذّر حفظ خطة الرحلة'); return; }
    const d = await writeDays(true);
    setBusy(false);
    if (!d.ok) { setErr(`حُفظت خطة الرحلة، ولم تُحفظ أيام ${d.msg}. أعد المحاولة من شبكة الأيام.`); return; }
    setDone(`أُعيد توزيع ما لم يبدأ في ${d.n === 1 ? 'مجموعة واحدة' : `${d.n} مجموعات`}.`);
  };
  const lines = impact?.success && impact.impact ? impactAr(impact.impact).filter((x) => x.kind !== 'change') : [];
  const wd = adv.weekdays || [];
  const pvDays = daysPv?.success ? (daysPv.plan || []).filter((x) => x.op !== 'cancel').sort((a, b) => dayOrder(a.key) - dayOrder(b.key)) : [];

  return (
    <div className="mid-ov" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className={`la-form mi-form cj-gen${sprints ? ' sp' : ''}`} role="dialog" aria-modal="true" aria-labelledby="cj-gen-h" data-testid="cj-gen">
        <h3 id="cj-gen-h">ابنِ الرحلة آليًا</h3>
        <p className="la-muted">مقترح يُبنى من المدة والنوع، وكل ما فيه يُعدَّل بعد الإنشاء من هذا التبويب. لا يُحفظ شيء قبل «أنشئ الرحلة».</p>
        <div className="cj-gen-grid">
          <div className="cj-gen-q">
            <label>تاريخ البدء
              <input type="date" value={start} disabled={started} onChange={(e) => setStart(e.target.value)} data-testid="gen-start" aria-describedby={started ? 'gen-start-hint' : undefined} />
              {started && <small id="gen-start-hint">الدفعة بدأت، فيُعاد توزيع ما لم يبدأ وحده.</small>}
            </label>
            <fieldset><legend>المدة</legend>
              <div className="la-row">
                {JOURNEY_PRESETS.map((p) => (
                  <button key={p.days} type="button" className={`btn-sm ${!endMode && Number(days) === p.days ? 'primary' : 'ghost'}`} aria-pressed={!endMode && Number(days) === p.days}
                    onClick={() => { setEndMode(false); setDays(p.days); }}>{p.label}</button>
                ))}
                <button type="button" className={`btn-sm ${endMode ? 'primary' : 'ghost'}`} aria-pressed={endMode} onClick={() => setEndMode(true)}>تاريخ نهاية</button>
              </div>
              {endMode ? <input type="date" aria-label="تاريخ النهاية" value={end} min={start} onChange={(e) => setEnd(e.target.value)} data-testid="gen-end" />
                : <label className="cj-gen-inline">أو عدد الأيام <input type="number" min="7" max="365" value={days} onChange={(e) => setDays(e.target.value)} data-testid="gen-days" /></label>}
            </fieldset>
            <fieldset><legend>النوع</legend>
              <div className="la-row">
                {Object.entries(JOURNEY_TYPE_AR).map(([k, v]) => (
                  <button key={k} type="button" className={`btn-sm ${type === k ? 'primary' : 'ghost'}`} aria-pressed={type === k} onClick={() => pickType(k)} data-testid={`gen-type-${k}`}>{v}</button>
                ))}
              </div>
            </fieldset>
            <label>عدد المشاركين
              <input type="number" min="1" value={participants} onChange={(e) => setParticipants(e.target.value)} data-testid="gen-participants" aria-describedby="gen-participants-hint" />
              <small id="gen-participants-hint">للحساب وحده، ولا يُحفظ.</small>
            </label>
            <button type="button" className="la-link" aria-expanded={showAdv} aria-controls="gen-adv" onClick={() => setShowAdv((x) => !x)}>متقدم</button>
            {showAdv && (
              <div className="cj-gen-adv" id="gen-adv" data-testid="gen-adv">
                {type !== 'self' && !sprints && <label>أيام التدريب <input type="number" min="1" max="12" placeholder={String(base.training)} value={adv.trainingDays ?? ''} onChange={(e) => setA('trainingDays', e.target.value ? Number(e.target.value) : undefined)} data-testid="gen-training" /></label>}
                <fieldset><legend>أيام الأسبوع</legend>
                  <div className="la-row">{WEEKDAYS_AR.map((n, i) => (
                    <label key={n} className="cj-gen-chk"><input type="checkbox" checked={wd.includes(i)} onChange={(e) => setA('weekdays', e.target.checked ? [...wd, i].sort() : wd.filter((x) => x !== i))} />{n}</label>
                  ))}</div>
                </fieldset>
                {type !== 'self' && (
                  <label>النمط
                    <select value={adv.mode || ''} onChange={(e) => setA('mode', e.target.value || undefined)}>
                      <option value="">حسب النوع</option><option value="in_person">حضوري</option><option value="online">أونلاين</option>
                    </select>
                  </label>
                )}
              </div>
            )}
          </div>
          <div className="cj-gen-preview" aria-live="polite">
            {!g.ok ? <p className="la-err" role="alert" data-testid="gen-error">{g.error.msg}</p> : (
              <>
                <p className="cj-gen-summary" data-testid="gen-summary"><b>{genSummaryAr(g.summary)}</b></p>
                <p className="la-muted">من {dateOnly(g.start)} إلى {dateOnly(g.end)}</p>
                {g.warnings.map((w) => <p key={`${w.code}${w.stage || ''}`} className="cj-alert" role="note"><span aria-hidden="true">!</span>{w.msg}</p>)}
                {sprints && (
                  <>
                    {(!grid || daysPv?.loading) && <Spinner />}
                    {daysPv && !daysPv.loading && !daysPv.success && <p className="la-err" role="alert">{daysPv.message || 'تعذّرت معاينة الأيام'}</p>}
                    <SprintTable g={g} days={daysPv?.success ? daysPv.days : null} blocked={blocked || []} />
                    {daysPv?.success && <p className="la-muted" data-testid="gen-days-summary">{daysPv.summary}{sprintGroups > 1 ? `، لكل المجموعات (${sprintGroups})` : ''}</p>}
                    {daysPv?.success && daysPv.conflicts?.length > 0 && <p className="cj-alert" role="note"><span aria-hidden="true">!</span>{countAr(daysPv.conflicts.length, 'موعد واحد يتعارض', 'موعدان يتعارضان', 'مواعيد تتعارض', 'موعدًا تتعارض')} مع جلسة للمدرب نفسه أو في المكان نفسه أو مع أيام محجوبة. تُسأل عن السبب عند الإنشاء.</p>}
                    {grid && !sprintGroups && (grid.success && grid.ready !== false && g.dayPlan.length > 0 ? (
                      <div className="cj-gen-group" role="note" data-testid="gen-days-none">
                        <span>أيام الحضور تُنشأ لمجموعة، ولا مجموعة في الدفعة بعد.</span>
                        <button type="button" className="btn-sm ghost" disabled={busy} onClick={addGroup} data-testid="gen-add-group">أضف مجموعة وأنشئ أيامها</button>
                      </div>
                    ) : <p className="la-muted" role="note" data-testid="gen-days-none">{grid.ready === false ? grid.message : !g.dayPlan.length ? 'لا نشاط حضور في هذا البرنامج، فتُحفظ الخطة وحدها.' : grid.message || 'تعذّرت قراءة المجموعات، فتُحفظ الخطة وحدها.'}</p>)}
                  </>
                )}
                {!sprints && <h4 className="cj-gen-sub">الأيام{target && target.groups.length > 1 ? ` (لكل مجموعة من ${target.groups.length})` : ''}</h4>}
                {sprints ? null : !dayPlan ? <p className="la-muted">بلا أيام تدريب.</p>
                  : !grid ? <Spinner />
                  : !target ? <p className="la-muted" role="note" data-testid="gen-days-none">{grid?.ready === false ? grid.message : 'لا مجموعة أو نشاط حضور في هذه الدفعة بعد، فتُحفظ الخطة وحدها. أضف مجموعة ثم ولّد الأيام من شبكة الأيام.'}</p>
                  : daysPv?.loading ? <Spinner />
                  : !daysPv?.success ? <p className="la-err" role="alert">{daysPv?.message || 'تعذّرت معاينة الأيام'}</p>
                  : (
                    <>
                      <p className="la-muted" data-testid="gen-days-summary">{daysPv.summary}</p>
                      <ol className="cj-gen-tl" data-testid="gen-timeline">
                        {pvDays.map((x) => (
                          <li key={x.key} className={`k-${x.op}`}><small>{dateOnly(riyadhDay(x.starts_at))}</small> {x.key}{x.op !== 'create' ? ` · ${OP_AR[x.op]}` : ''} · {dayPlan.mode === 'online' ? 'أونلاين' : 'حضوري'}</li>
                        ))}
                      </ol>
                    </>
                  )}
                <details><summary>مدد المراحل</summary>
                  <ul>{(g.plan.stages || []).map((s) => <li key={s.key}>{stages.find((x) => x.key === s.key)?.title_ar || s.key}: {s.off ? 'مطفأة' : `${s.days} يومًا`}</li>)}</ul>
                </details>
                {impact?.loading ? <Spinner /> : lines.length > 0 && <ul className="cj-gen-impact">{lines.map((x) => <li key={x.key}>{x.text}</li>)}</ul>}
              </>
            )}
          </div>
        </div>
        {err && <p className="la-err" role="alert">{err}</p>}
        {done && <p className="la-ok" role="status" data-testid="gen-done">{done}</p>}
        <div className="la-row">
          <button type="button" className="btn-sm primary" disabled={!g.ok || busy || !grid} onClick={create} data-testid="gen-create">{busy ? 'ينشئ…' : 'أنشئ الرحلة'}</button>
          {started && target && dayPlan && <button type="button" className="btn-sm ghost" disabled={!g.ok || busy} onClick={redistribute} data-testid="gen-redistribute">أعد توزيع ما لم يبدأ</button>}
          <button type="button" className="btn-sm ghost" disabled={busy} onClick={close}>إلغاء</button>
        </div>
      </div>
    </div>
  );
}
