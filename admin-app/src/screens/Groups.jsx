// ════════════════════════════════════════════════════════════════
// المجموعات ونمط العمل في دفعة: تبويب في «الفريق والمجموعات» (CohortTeam.jsx)
// ════════════════════════════════════════════════════════════════
// المجموعات بأعضائها ومستوياتهم وخبيرها، وتوزيع آلي متنوع أو متقارب المستوى ثم نقل أي مشارك يدويًا.
// ونمط العمل لكل مرحلة (جماعي مع الدفعة، فردي، في مجموعات) في العمود الجانبي.
import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { L, LVL } from '../leaders.js';
import { Spinner, useUI } from '../ui.jsx';
import { PickList } from '../Daily.jsx';
import { Lead, Marks, MARKS_MAX, Sheet } from '../team-parts.jsx';
import { backHere, seedAudience } from '../broadcast-seed.js';
import { allowLeave } from '../leave-guard.js';
import { groupsSay, levelParts, peopleAr, themAr } from '../team.js';
import { overallLevel, WORK_MODE_AR, WORK_MODE_EFFECT_AR } from '../../../supabase/functions/leaders-api/logic.js';
import { countAr } from '../../../supabase/functions/leaders-api/labels.js';
import HowToRead from '../HowToRead.jsx';

// ترتيب التبديل بنقرة على المرحلة
const MODE_ORDER = ['shared', 'groups', 'individual'];
const TONE = { beginner: 't2', intermediate: 't1', advanced: 't0', none: 'none' };
const GONE_AR = 'خبير غير معتمد الآن';
const levelAr = (k) => LVL[k] || 'بلا قياس';
const levelOf = (m) => overallLevel(m.levels);

// نمط العمل للمقارنة: المحدد وحده وبترتيب ثابت، فاختيار «غير محدد» ثم الرجوع لا يُعدّ تعديلًا
export const modesKey = (m) => JSON.stringify(Object.keys(m || {}).filter((k) => m[k]).sort().map((k) => [k, m[k]]));

// سطر المجموعة: عددها واسمها، وعلامة لكل عضو بلون مستواه، وخبيرها، والأعضاء وتسميتها وحذفها خلف زرها
function GroupRow({ g, ms, d, solid, share, ro, busy, onExpert, onMove, onNotify, onRename, onRemove }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const parts = levelParts(ms, levelOf);
  const expert = (d.experts || []).find((x) => x.id === g.advisor_expert_id);
  // معيَّن لم يعد في قائمة المعتمدين: يُقال ذلك بدل أن تعرض القائمة «مستشار الدفعة» كأن لا أحد معيَّن
  const gone = !!g.advisor_expert_id && !expert;
  return (
    <li className={`tm-group${g.id ? '' : ' is-none'}`}>
      <b className="tm-n">{ms.length}</b>
      <div className="tm-who-is"><h3>{g.name}</h3>
        <p>{ms.length ? parts.map((p, i) => <React.Fragment key={p.level || 'none'}>{i > 0 && '، '}<span className="tm-one">{levelAr(p.level)} {p.n}</span></React.Fragment>) : 'بلا أعضاء بعد'}</p></div>
      <Marks solid={solid} share={share} parts={parts.map((p) => ({ n: p.n, tone: TONE[p.level || 'none'] }))} />
      {/* خبير المجموعة: يظهر حين يقول الخادم إنه جاهز. بلا اختيار يبقى أعضاؤها مع مستشار الدفعة */}
      {g.id && d.group_advisor_ready ? (
        <div className="tm-gx"><small>خبير المجموعة</small>
          {ro ? <span>{expert?.full_name || (gone ? GONE_AR : 'مستشار الدفعة')}</span> : (
            <PickList label={`خبير ${g.name}`} value={g.advisor_expert_id || ''} disabled={busy} onChange={(v) => onExpert(g, v)}>
              <option value="">مستشار الدفعة</option>
              {gone && <option value={g.advisor_expert_id}>{GONE_AR}</option>}
              {[['من فريق الدفعة', true], ['من بقية الخبراء', false]].map(([t, team]) => {
                const xs = (d.experts || []).filter((x) => !!x.team === team);
                return xs.length > 0 && <optgroup key={t} label={t}>{xs.map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}</optgroup>;
              })}
            </PickList>
          )}</div>
      ) : <span className="tm-gx" />}
      <button type="button" className="stg-act" aria-expanded={open} aria-controls={id} aria-label={ro ? `أعضاء ${g.name}` : g.id ? `عدّل ${g.name}` : 'انقل من بلا مجموعة يدويًا'} onClick={() => setOpen((x) => !x)}>{open ? 'أغلق' : ro ? 'الأعضاء' : g.id ? 'عدّل' : themAr('انقل', ms.length)}</button>
      <div id={id} className="tm-more" hidden={!open}>
        {ms.length > 0 && (
          <ul className="tm-mem">{ms.map((m) => (
            <li key={m.id}><span>{m.name}<small>{levelAr(levelOf(m))}</small></span>
              {!ro && d.groups.length > 0 && (
                <PickList label={`مجموعة ${m.name}`} value={m.group_id || ''} disabled={busy} onChange={(v) => onMove(m, v)}>
                  <option value="">بلا مجموعة</option>
                  {d.groups.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </PickList>
              )}</li>
          ))}</ul>
        )}
        {g.id && !ro && <div className="stg-line-acts">{ms.length > 0 && <button type="button" className="stg-act" aria-label={`أرسل تنبيهًا إلى ${g.name}`} onClick={() => onNotify(g, ms.length)}>أرسل تنبيهًا</button>}<button type="button" className="stg-act" onClick={() => onRename(g)}>غيّر الاسم</button><button type="button" className="stg-act quiet" onClick={() => onRemove(g)}>احذف المجموعة</button></div>}
      </div>
    </li>
  );
}

// onDirty(تغيّر نمط العمل ولم يُحفظ؟): النافذة الأم تسأل قبل الإغلاق. onChanged: حُفظ شيء، فتُحدَّث قائمة الدفعات بعد الإغلاق
export function GroupsPanel({ cohort, canWrite = true, onDirty, onChanged, onFail, tabs, quiet = false, inPage = false }) {
  const { toast, prompt, confirm } = useUI();
  const [d, setD] = useState(null);
  const [modes, setModes] = useState({});
  const [savedModes, setSavedModes] = useState(modesKey({}));
  const [busy, setBusy] = useState(false);
  const [count, setCount] = useState('');   // عدد المجموعات للتوزيع الآلي؛ فارغ = نحو ستة في المجموعة
  // نقل عضو أو تعيين خبير يعيد القراءة: نمط عمل عُدّل ولم يُحفظ يبقى كما هو، والأخيرة طلبًا هي المعتمدة
  const seq = useRef(0);
  const read = useRef(null);
  const load = useCallback(async () => {
    const mine = ++seq.current;
    const r = await L('admin.cohort-groups', { cohort_id: cohort.id });
    if (!r.success) { toast(r.message, 'error'); onFail?.(); return; }
    if (mine !== seq.current) return;
    const before = read.current;
    read.current = modesKey(r.cohort.stage_modes);
    setD(r); setSavedModes(read.current);
    setModes((cur) => (before === null || modesKey(cur) === before ? r.cohort.stage_modes || {} : cur));
    setCount((c) => c || String(Math.max(1, Math.round(r.members.length / 6))));
  }, [cohort.id]); // toast وonFail من الأب تتغير كل عرض
  useEffect(() => { load(); }, [load]);
  const dirty = !!d && modesKey(modes) !== savedModes;
  // يُبلَّغ الأب قبل الحدث التالي (useLayoutEffect لا useEffect): كان Esc الضاغط بعد التغيير مباشرة يسبق البلاغ،
  // فتُغلق النافذة دون سؤال «لديك تعديلات لم تُحفظ». onDirty من الأب تتغير كل عرض
  useLayoutEffect(() => { onDirty?.(dirty); }, [dirty]);
  const ro = !canWrite;

  const run = async (action, body, ok) => {
    setBusy(true);
    const r = await L(action, { cohort_id: cohort.id, ...body });
    setBusy(false);
    if (!r.success) return toast(r.message, 'error');
    if (ok) toast(ok);
    onChanged?.();
    load();
  };
  const saveModes = async () => {
    setBusy(true);
    const r = await L('admin.cohort-save', { id: cohort.id, stage_modes: modes });
    setBusy(false);
    if (r.success) { read.current = modesKey(modes); setSavedModes(read.current); onChanged?.(); }
    toast(r.success ? 'حُفظ نمط العمل' : r.message, !r.success && 'error');
  };
  const auto = async (by) => {
    const n = Math.min(d.members.length, Math.max(1, Math.round(Number(count)) || 1));
    const adv = d.groups.some((g) => g.advisor_expert_id) ? ' وخبراء المجموعات المعيّنون يُمسحون معها.' : '';
    if (d.groups.length && !(await confirm(`يستبدل التوزيع الآلي المجموعات الحالية وأعضاءها بـ${countAr(n, 'مجموعة واحدة', 'مجموعتين', 'مجموعات', 'مجموعة')}.${adv} متابعة؟`, { danger: true, ok: 'أعد التوزيع' }))) return;
    run('admin.cohort-groups-auto', { count: n, by }, 'وُزِّع المشاركون؛ انقل من تشاء يدويًا');
  };
  const add = async () => {
    const name = await prompt('اسم المجموعة', `المجموعة ${(d.groups.length || 0) + 1}`);
    if (name) run('admin.cohort-group-save', { name }, 'أُضيفت المجموعة');
  };
  // إلى نموذج «البريد» ومستلموه أهل المجموعة. نمط عمل لم يُحفظ يُسأل عنه هنا مرة واحدة، في الصفحة وفي النافذة
  const notify = async (g, n) => {
    if (dirty && !(await confirm('لديك تعديلات لم تُحفظ في نمط العمل. المتابعة دون حفظ؟', { danger: true, ok: 'متابعة دون حفظ' }))) return;
    const to = seedAudience({ kind: 'group', id: g.id, label: cohort.name ? `${g.name}، ${cohort.name}` : g.name, note: `${peopleAr(n)} في المجموعة الآن.` }, backHere(cohort.name && window.location.hash.includes(cohort.id) ? cohort.name : 'حيث كنت'));
    // في الصفحة يسأل حارسها عن هذا التعديل نفسه، وقد أُجيب. وفي النافذة يبقى للصفحة تحتها سؤالها عن تعديلها هي
    if (dirty && inPage) allowLeave();
    window.location.hash = to;
  };
  const rename = async (g) => {
    const name = await prompt('اسم المجموعة', g.name);
    if (name) run('admin.cohort-group-save', { id: g.id, name }, 'تغيّر اسم المجموعة');
  };
  const remove = async (g) => {
    if (await confirm(`حذف «${g.name}»؟ يبقى أعضاؤها في الدفعة بلا مجموعة.`, { danger: true, ok: 'احذفها' })) run('admin.cohort-group-save', { id: g.id, delete: true }, 'حُذفت المجموعة');
  };

  if (!d) return <Sheet tabs={tabs} tab="groups"><Spinner /></Sheet>;
  const unassigned = d.members.filter((m) => !m.group_id);
  // النمط الفعلي: المحدد، وإلا الافتراضي من نوع المرحلة (defaultWorkMode في الخادم، مصدر واحد)
  const modeOf = (st) => (WORK_MODE_AR[modes[st.key]] ? modes[st.key] : (st.default_mode || 'individual'));
  const usesGroups = d.stages.some((st) => modeOf(st) === 'groups') || (d.cohort?.project_mode || cohort.project_mode) === 'group';
  // النقرة تنقل للنمط التالي؛ ما يساوي الافتراضي لا يُحفظ صريحًا
  const cycle = (st) => {
    const next = MODE_ORDER[(MODE_ORDER.indexOf(modeOf(st)) + 1) % MODE_ORDER.length];
    const m = { ...modes };
    if (next === st.default_mode) delete m[st.key]; else m[st.key] = next;
    setModes(m);
  };
  const noExpert = d.groups.filter((g) => !g.advisor_expert_id);
  // وزّعهم: من بلا مجموعة إلى أصغر المجموعات تباعًا، بلا مساس بالموزَّعين
  const spread = async () => {
    const size = new Map(d.groups.map((g) => [g.id, d.members.filter((m) => m.group_id === g.id).length]));
    setBusy(true);
    for (const m of unassigned) {
      const g = [...size.entries()].sort((a, b) => a[1] - b[1])[0];
      const r = await L('admin.cohort-group-assign', { cohort_id: cohort.id, participant_id: m.id, group_id: g[0] });
      if (!r.success) { setBusy(false); toast(r.message, 'error'); onChanged?.(); load(); return; }
      size.set(g[0], g[1] + 1);
    }
    setBusy(false);
    toast('وُزِّع من كانوا بلا مجموعة');
    onChanged?.();
    load();
  };

  const has = d.groups.length > 0;
  const loose = has && unassigned.length > 0;
  const rows = [...d.groups, { id: null, name: 'بلا مجموعة' }].map((g) => ({ g, ms: d.members.filter((m) => (m.group_id || null) === g.id) })).filter((x) => x.g.id || (has && x.ms.length));
  const top = Math.max(1, ...rows.map((x) => x.ms.length));
  const seen = levelParts(d.members, levelOf);
  // ذهبي واحد: حفظ ما تغيّر، وإلا توزيع من ينتظر
  const gold = (on) => (on && !dirty && !quiet ? 'stg-go' : 'stg-act');
  const per = Number(count) > 0 ? Math.ceil(d.members.length / Math.min(d.members.length || 1, Math.max(1, Math.round(Number(count))))) : 0;
  const side = d.stages.length > 0 && (
    <section data-testid="work-modes" aria-labelledby="ct-modes">
      <h2 id="ct-modes">نمط العمل في كل مرحلة</h2>
      {!ro && <p className="stg-m">اضغط النمط لتبديله. ما لم يُحدَّد يتبع نوع المرحلة.</p>}
      <ul className="tm-modes">{d.stages.map((st) => {
        const m = modeOf(st);
        return (
          <li key={st.key}>
            <button type="button" className={modes[st.key] ? 'set' : undefined} data-testid={`mode-${st.key}`} data-mode={m} disabled={ro || busy}
              aria-label={`نمط العمل في ${st.title_ar}: ${WORK_MODE_AR[m]}${modes[st.key] ? '، محدد يدويًا' : ''}`} onClick={() => cycle(st)}>
              <span>{st.title_ar}</span><b>{WORK_MODE_AR[m]}{modes[st.key] && <small>محدد يدويًا</small>}</b>
            </button>
          </li>
        );
      })}</ul>
      <HowToRead id="work-modes"><ul className="la-mode-legend">{MODE_ORDER.map((k) => <li key={k}><b>{WORK_MODE_AR[k]}</b>: {WORK_MODE_EFFECT_AR[k]}</li>)}</ul></HowToRead>
      {!ro && (
        <div className="stg-line-acts tm-save">
          <button type="button" className={dirty && !quiet ? 'stg-go' : 'stg-act'} disabled={busy || !dirty} onClick={saveModes}>حفظ نمط العمل</button>
          {Object.keys(modes).some((k) => modes[k]) && <button type="button" className="stg-act quiet" disabled={busy} onClick={() => setModes({})}>إعادة للافتراضي</button>}
        </div>
      )}
    </section>
  );

  return (
    <Sheet tabs={tabs} tab="groups" side={side} sideLabel="نمط العمل">
      <Lead {...groupsSay(d, usesGroups)} data-testid={loose ? 'groups-unassigned' : undefined}>
        {loose && !ro && <button type="button" className={gold(true)} disabled={busy} onClick={spread}>{themAr('وزّع', unassigned.length)}</button>}
      </Lead>
      {has && (
        <section className="stg-sec" aria-labelledby="ct-groups">
          <div className="stg-h"><h2 id="ct-groups">المجموعات <b className="tm-c">{d.groups.length}</b></h2>
            {!ro && <button type="button" className="stg-act" disabled={busy} onClick={add}>أضف مجموعة</button>}</div>
          {noExpert.length > 0 && <p className="tm-warn" data-testid="groups-no-expert">{noExpert.length === d.groups.length ? 'لم يُعيَّن خبير لأي مجموعة' : `بلا خبير: ${noExpert.map((g) => g.name).join('، ')}`}، فيتابع أعضاءها مستشار الدفعة.</p>}
          {seen.length > 0 && <ul className="tm-key" aria-label="ألوان المستويات">{seen.map((p) => <li key={p.level || 'none'} className={`is-${TONE[p.level || 'none']}`}>{levelAr(p.level)}</li>)}</ul>}
          <ul className="tm-groups">{rows.map(({ g, ms }) => (
            <GroupRow key={g.id || 'none'} g={g} ms={ms} d={d} ro={ro} busy={busy} solid={top > MARKS_MAX / 2} share={ms.length / top}
              onExpert={(x, v) => run('admin.cohort-group-save', { id: x.id, advisor_expert_id: v || null }, v ? 'عُيّن خبير المجموعة' : 'عاد أعضاؤها لمستشار الدفعة')}
              onMove={(m, v) => run('admin.cohort-group-assign', { participant_id: m.id, group_id: v || null })} onNotify={notify} onRename={rename} onRemove={remove} />
          ))}</ul>
        </section>
      )}
      {!ro && d.members.length > 0 && (
        <section className="stg-sec" aria-labelledby="ct-auto">
          <h2 id="ct-auto">{has ? 'أعد التوزيع آليًا' : 'وزّع المشاركين آليًا'}</h2>
          <p className="stg-m">{has ? 'يستبدل المجموعات الحالية وأعضاءها، وتبقى تنقل من تشاء بعده.' : `${peopleAr(d.members.length)}، وتبقى تنقل من تشاء بعد التوزيع.`}</p>
          <div className="tm-auto">
            <label><span>عدد المجموعات</span><input type="number" inputMode="numeric" min="1" max={Math.max(1, d.members.length)} value={count} onChange={(e) => setCount(e.target.value)} aria-label="عدد المجموعات" /></label>
            <p className="stg-m" aria-live="polite">{per > 0 ? `نحو ${per} في المجموعة` : 'اكتب عددًا من واحد فأكثر'}</p>
            <div className="stg-line-acts">
              <button type="button" className={gold(!has && usesGroups)} disabled={busy || !per} onClick={() => auto('mixed')}>توزيع متنوع المستويات</button>
              <button type="button" className="stg-act" disabled={busy || !per} onClick={() => auto('level')}>توزيع متقارب المستوى</button>
              {!has && <button type="button" className="stg-act" disabled={busy} onClick={add}>أضف مجموعة يدويًا</button>}
            </div>
          </div>
        </section>
      )}
    </Sheet>
  );
}
