// ════════════════════════════════════════════════════════════════
// «ابنِ الرحلة آليًا» في تبويب «الرحلة» (مولد الرحلة)
// ════════════════════════════════════════════════════════════════
// أربعة أسئلة (البدء، المدة، النوع، عدد المشاركين) و«متقدم» بثلاثة (عدد أيام التدريب، أيام الأسبوع، النمط). generateJourney
// يقترح المراحل ونوافذها وأنماطها و«خطة أيام» بلا تواريخ؛ وتواريخ الأيام في المعاينة من مولد الأيام نفسه (admin.days-generate
// بـpreview)، فلا تختلف المعاينة عن المحفوظ. «أنشئ الرحلة» يكتب الخطة بكاتبها (admin.cohort-plan op=generate) ثم الأيام
// بكاتبها الوحيد (admin.days-generate) لكل مجموعة. وفي الدفعة الجارية «أعد توزيع ما لم يبدأ» يوزع الأيام المقبلة وحدها.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { L } from '../leaders.js';
import { Spinner, useEscape } from '../ui.jsx';
import { dateOnly } from '../dates.js';
import { impactAr } from '../cohort-journey.js';
import {
  generateJourney, JOURNEY_PRESETS, JOURNEY_TYPE_AR, journeyRules, PARTICIPANTS_DEFAULT,
} from '../../../supabase/functions/leaders-api/journey-gen.js';
import { addDays } from '../../../supabase/functions/leaders-api/milestones.js';
import { dayOrder } from '../../../supabase/functions/leaders-api/nadwa-days.js';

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

const riyadhDay = (iso) => (iso ? new Date(Date.parse(iso) + 3 * 36e5).toISOString().slice(0, 10) : '');

export default function JourneyWizard({ def, cohort, onClose, onSaved }) {
  // لا يُغلق أثناء الحفظ: كتابة الأيام لكل مجموعة متتابعة، وإغلاقها في منتصفها يضيّع نتيجتها أو خطأها
  const busyRef = useRef(false);
  const close = () => { if (!busyRef.current) onClose(); };
  useEscape(close);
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
  const g = useMemo(() => generateJourney(inputs, { stages, requirements: def?.requirements || [], cohort, today }), [inputs, stages, def, cohort, today]);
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
  const dayPlan = g.ok ? g.dayPlan : null;
  const bodyFor = (groupId, redistribute = started) => daysBody(dayPlan, { cohortId: cohort.id, requirementId: target.requirementId, groupId, redistribute });

  // أثر الخطة على الأعضاء، وتواريخ الأيام من مولد الأيام (معاينة لأول مجموعة)، بعد سكون المدخلات
  useEffect(() => {
    if (!g.ok) { setImpact(null); setDaysPv(null); return undefined; }
    let live = true;
    setImpact({ loading: true });
    setDaysPv(dayPlan && target ? { loading: true } : null);
    const t = setTimeout(() => {
      L('admin.cohort-plan', { cohort_id: cohort.id, op: 'generate', inputs }).then((r) => { if (live) setImpact(r); });
      if (dayPlan && target) L('admin.days-generate', { ...bodyFor(target.groups[0].id), preview: true }).then((r) => { if (live) setDaysPv(r || { success: false }); });
    }, 600);
    return () => { live = false; clearTimeout(t); };
  }, [g.ok, inputs, cohort.id, JSON.stringify(dayPlan), target?.requirementId, target?.groups?.length]);

  // الأيام لكل مجموعة بكاتبها الوحيد. يعيد عدد المجموعات التي حُفظت، ويقف عند أول رفض برسالته
  const writeDays = async (redistribute) => {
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
      <div className="la-form mi-form cj-gen" role="dialog" aria-modal="true" aria-labelledby="cj-gen-h" data-testid="cj-gen">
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
                {type !== 'self' && <label>أيام التدريب <input type="number" min="1" max="12" placeholder={String(base.training)} value={adv.trainingDays ?? ''} onChange={(e) => setA('trainingDays', e.target.value ? Number(e.target.value) : undefined)} data-testid="gen-training" /></label>}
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
                <p className="cj-gen-summary" data-testid="gen-summary"><b>{g.summary}</b></p>
                <p className="la-muted">من {dateOnly(g.start)} إلى {dateOnly(g.end)}</p>
                {g.warnings.map((w) => <p key={`${w.code}${w.stage || ''}`} className="cj-alert" role="note"><span aria-hidden="true">!</span>{w.msg}</p>)}
                <h4 className="cj-gen-sub">الأيام{target && target.groups.length > 1 ? ` (لكل مجموعة من ${target.groups.length})` : ''}</h4>
                {!dayPlan ? <p className="la-muted">بلا أيام تدريب.</p>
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
