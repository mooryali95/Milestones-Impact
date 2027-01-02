// ════════════════════════════════════════════════════════════════
// «دفعة جديدة»: نافذة واحدة بكل ما يلزم الإنشاء، وجملة تقول ما سيحدث، ثم ملف الدفعة وفيه الفريق والجدول والرابط
// ════════════════════════════════════════════════════════════════
// كانت أربع خطوات، وكل خطوة حقل أو حقلان (المرحلة الثانية، اعتماد المالك 2027-01-02).
// يحفظ بالإجراء نفسه الذي يحفظ به نموذج الدفعة الكامل (admin.cohort-save)، فلا مدخل ثانٍ ولا قاعدة ثانية.
// ما لا يحتاجه الإنشاء (صيغ الأنشطة والبنود المخفية والإشراف) يبقى في «تحرير الدفعة» من ملفها.
import React, { useEffect, useRef, useState } from 'react';
import { cohortFields, contractLine, itemsAr } from '../methodology.js';
import { CohortField } from './CohortEditor.jsx';
import { ActionError, useEscape, useGuardedClose, useUI } from '../ui.jsx';
import { saveCohort } from '../cohort-guard.js';
import { wizardBody, wizardEffect, wizardErrors, wizardNotes } from '../cohort-hub.js';
import { COHORT_QUESTIONS, leftAfterCreate, programAdvice } from '../journey-advice.js';
import HelpChoose from './HelpChoose.jsx';
import { newCohortAdvisorAr } from '../team.js';
import { orgProgram, orgProgramLine } from '../../../supabase/functions/leaders-api/logic.js';
import '../cohort-editor.css';
import { VERSION_FLOW_AR } from '../../../supabase/functions/leaders-api/labels.js';

const defaultName = (v, orgs) => {
  const o = orgs.find((x) => x.id === v.organization_id);
  return v.kind === 'org' && o ? `دفعة ${o.name}` : '';
};
const KINDS = [['org', 'لجهة', 'يدخلها تلقائيًا من يسجّل برابط الجهة.'], ['individuals', 'لأفراد', 'بلا رابط، وتلحق بها المشاركين بنفسك.']];

// كل دفعة تُثبَّت على أحدث نسخة من برنامجها (ترحيل 20261116110000)، فلا خيار هنا: سطر يقول على أي نسخة ولماذا.
// والبرنامج بلا متطلبات سببه تحت حقله (wizardErrors)
const versionLine = (p) => (!p.requirements ? '' : p.versions?.length
  ? `النسخة ${p.versions[0].number}${p.versions[0].label && p.versions[0].label !== `النسخة ${p.versions[0].number}` ? `، ${p.versions[0].label}` : ''}، وهي أحدث نسخة منشورة.`
  : 'النسخة 1، وتُحفظ من حال البرنامج الآن عند الإنشاء.');

/** @param {{ preset?: any, data: any, onClose: (created?: any) => void }} props */
export default function CohortWizard({ preset = {}, data, onClose }) {
  const { toast, confirm } = useUI();
  const orgs = data.organizations || [];
  const programs = (data.programs || []).filter((p) => !p.archived_at);
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState(0);   // ضُغط «أنشئ الدفعة» وفي النافذة ناقص: يبقى سببه تحت حقله حتى يُصحَّح
  const [failed, setFailed] = useState('');
  const box = useRef(null);
  const fallback = programs.find((p) => p.is_default)?.id || programs[0]?.id || '';
  // برنامج الجهة (P4): دفعة جهة جديدة تُقترح على برنامج دفعتها الحالية، وإلا آخر دفعة لها، والمؤرشف لا يُقترح.
  // البرنامج القادم من «أنشئ له دفعة» أو ما اختاره المدير بنفسه لا يُستبدل
  const suggest = (o) => orgProgram(data.cohorts || [], data.programs || [], o || null);
  const [v, setV] = useState(() => {
    const init = {
      kind: 'org', organization_id: preset.organization_id || '',
      program_id: preset.program_id || suggest(preset.organization_id)?.program_id || fallback,
      status: 'open', starts_on: '', ends_on: '', capacity: '', name: '',
    };
    return { ...init, name: defaultName(init, orgs) };
  });
  const [start] = useState(v);
  const [named, setNamed] = useState(false);   // كتب المدير الاسم بنفسه: لا يُستبدل باسم الجهة
  const [picked, setPicked] = useState(!!preset.program_id);   // اختار المدير البرنامج بنفسه: لا يُستبدل ببرنامج الجهة
  const set = (patch) => setV((cur) => {
    const next = { ...cur, ...patch };
    if (!named && ('organization_id' in patch || 'kind' in patch)) next.name = defaultName(next, orgs) || cur.name;
    if (!picked && !('program_id' in patch) && ('organization_id' in patch || 'kind' in patch)) {
      next.program_id = (next.kind === 'org' && suggest(next.organization_id)?.program_id) || fallback;
    }
    return next;
  });
  const orgProg = v.kind === 'org' ? suggest(v.organization_id) : null;
  // الحقول من تعريفها الواحد (cohortFields)، و«المقاعد» لدفعة الأفراد وحدها كما في المحرر
  const view = { ...v, organization_id: v.kind === 'org' ? v.organization_id : '' };
  const F = Object.fromEntries(cohortFields({ orgs, programs, isNew: true }).filter((f) => f.section === 'basics').map((f) => [f.name, f]));
  const close = useGuardedClose(JSON.stringify(v) !== JSON.stringify(start), () => onClose());
  useEscape(close, true);

  const found = wizardErrors(v, programs);
  const errs = asked ? found : {};
  useEffect(() => { if (asked) box.current?.querySelector('[aria-invalid="true"]')?.focus(); }, [asked]);
  const notes = wizardNotes({ v, cohorts: data.cohorts || [], orgs });
  const prog = programs.find((p) => p.id === v.program_id);
  const org = v.kind === 'org' ? orgs.find((o) => o.id === v.organization_id) : null;
  const effect = wizardEffect({ v, cohorts: data.cohorts || [], orgs, programs });
  const advisor = org && newCohortAdvisorAr(org);
  const left = effect ? leftAfterCreate({ v, cohorts: data.cohorts || [], orgs, programs }) : [];
  // برنامج بلا متطلبات يُقال فور اختياره، فلا ينتظر الضغط
  const progErr = errs.program_id || (prog && found.program_id) || '';

  const create = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (Object.keys(found).length) { setAsked((n) => n + 1); return; }
    setBusy(true); setFailed('');
    const r = await saveCohort(wizardBody(v), confirm);
    setBusy(false);
    if (!r.success) { setFailed(r.message || 'لم تُنشأ الدفعة، حاول مرة أخرى'); return; }
    toast('أُنشئت الدفعة. أكمل فريقها وجدولها من ملفها.');
    onClose(r.cohort);
  };
  const bad = (k, err) => (err ? { 'aria-invalid': true, 'aria-describedby': `wiz-${k}-err` } : {});

  return (
    <div className="mid-ov" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <form ref={box} className="la-form mi-form dy-form cohort-wizard" role="dialog" aria-modal="true" aria-label="دفعة جديدة" onSubmit={create} noValidate>
        <h3>دفعة جديدة</h3>

        <fieldset className="wiz-kind">
          <legend className="sr-only">لمن هذه الدفعة؟</legend>
          {KINDS.map(([k, l, why]) => (
            <label key={k} className="wiz-choice"><input type="radio" name="kind" checked={v.kind === k} onChange={() => set({ kind: k })} />
              <span><b>{l}</b><small>{why}</small></span></label>
          ))}
        </fieldset>

        {v.kind === 'individuals' && <p className="wiz-open">من يسجّل بلا جهة يدخل «الدفعة المفتوحة» العامة تلقائيًا، فلا تحتاج دفعة لهم.</p>}

        <div className="wiz-grid">
          {v.kind === 'org' && (
            <label className="wiz-field"><span>الجهة</span>
              <select aria-label="الجهة" value={v.organization_id} {...bad('org', errs.organization_id)} onChange={(e) => set({ organization_id: e.target.value })} autoFocus={!v.organization_id}>
                <option value="">اختر الجهة…</option>
                {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}{o.status && o.status !== 'active' ? ' (غير فعّالة)' : ''}</option>)}
              </select>
              {errs.organization_id ? <small className="ce-err" id="wiz-org-err" role="alert">{errs.organization_id}</small>
                : org && <small className="wiz-contract">{contractLine(org)} يُعدَّل من ملف الجهة.</small>}
            </label>
          )}
          <div className="wiz-field">
            <label htmlFor="wiz-program">البرنامج</label>
            <select id="wiz-program" value={v.program_id} {...bad('program', progErr)} onChange={(e) => { setPicked(true); set({ program_id: e.target.value }); }}>
              {programs.map((p) => <option key={p.id} value={p.id}>{p.name} ({itemsAr(p.requirements || 0)})</option>)}
            </select>
            {progErr ? <small className="ce-err" id="wiz-program-err" role="alert">{progErr}</small>
              : prog && <small className="wiz-version">{versionLine(prog)}</small>}
            {orgProg && (orgProg.program_id === v.program_id
              ? <small className="wiz-source" role="note">{orgProgramLine(orgProg)}</small>
              : <small className="wiz-source warn" role="note">برنامج الجهة «{orgProg.program_name}» ({orgProg.via === 'current' ? 'من دفعتها الحالية' : 'من آخر دفعة لها'}). اخترت برنامجًا آخر: من له تقدم من أعضائها يُسأل عنه قبل الإنشاء، لأن تقدمه مربوط ببرنامجه.{' '}
                  <button type="button" className="la-link" onClick={() => { setPicked(false); set({ program_id: orgProg.program_id }); }}>ارجع إلى برنامج الجهة</button></small>)}
            <HelpChoose questions={COHORT_QUESTIONS} advise={(a) => programAdvice(a, programs)} onUse={(x) => { setPicked(true); set({ program_id: x.program_id }); }} inUse={(x) => x.program_id === v.program_id} />
          </div>
          {/* الحقول نفسها التي في محرر الدفعة (cohortFields وCohortField)، فلا يختلف حقل بين الإنشاء والتحرير */}
          <CohortField f={F.name} v={view} set={(p) => { setNamed(true); set(p); }} error={errs.name} className={`wiz-field${v.kind === 'org' ? ' wide' : ''}`} />
          <CohortField f={F.starts_on} v={view} set={set} className="wiz-field" />
          <CohortField f={F.ends_on} v={view} set={set} error={errs.ends_on} className="wiz-field" />
          <CohortField f={F.status} v={view} set={set} className="wiz-field" />
          {/* المقاعد مصدرها واحد (P3): دفعة الجهة تأخذها من عقد الجهة فلا تُسأل هنا، ودفعة الأفراد حقلها هو المصدر */}
          {F.capacity.show(view) && <CohortField f={F.capacity} v={view} set={set} className="wiz-field" />}
          {!v.starts_on && !v.ends_on && <small className="wiz-dates wide">المواعيد اختيارية الآن، وبها يُوزَّع جدول المراحل تلقائيًا في ملف الدفعة.</small>}
        </div>

        {effect && (
          <section className="wiz-effect" aria-live="polite" data-testid="wiz-effect">
            <h4>ما سيحدث</h4>
            <p>{effect}</p>
            {advisor && <p data-wiz-advisor>{advisor}</p>}
            {notes.length > 0 && <ul className="wiz-notes">{notes.map((n) => <li key={n}>{n}</li>)}</ul>}
            {left.length > 0 && (
              <details className="wiz-left" data-testid="wiz-left">
                <summary>يبقى بعد الإنشاء: {left.map((x) => x.title).join('، ')}</summary>
                <ul>{left.map((x) => <li key={x.key}>{x.title}<small>{x.detail}</small></li>)}</ul>
                <p className="wiz-flow">{VERSION_FLOW_AR.cohort}</p>
              </details>
            )}
          </section>
        )}

        <ActionError lead="" message={failed} />
        <div className="la-row">
          <button className="btn-sm primary" type="submit" disabled={busy}>{busy ? 'تُنشأ…' : 'أنشئ الدفعة'}</button>
          <button className="btn-sm ghost" type="button" onClick={close}>إلغاء</button>
        </div>
      </form>
    </div>
  );
}
