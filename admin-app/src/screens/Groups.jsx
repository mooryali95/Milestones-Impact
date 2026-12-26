// ════════════════════════════════════════════════════════════════
// المجموعات ونمط العمل في دفعة: تبويب في نافذة «الفريق والمجموعات» (CohortTeam.jsx)
// ════════════════════════════════════════════════════════════════
// نمط العمل لكل مرحلة (جماعي مع الدفعة، فردي، في مجموعات)، والمجموعات نفسها:
// توزيع آلي متنوع أو متقارب المستوى، ثم نقل أي مشارك يدويًا.
import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { L, LVL } from '../leaders.js';
import { Spinner, useUI } from '../ui.jsx';
import { overallLevel, WORK_MODE_AR, WORK_MODE_EFFECT_AR } from '../../../supabase/functions/leaders-api/logic.js';
import HowToRead from '../HowToRead.jsx';

// ترتيب التبديل بنقرة على شريحة المرحلة، ورمز كل نمط
const MODE_ORDER = ['shared', 'groups', 'individual'];
const MODE_ICON = { shared: '◎', groups: '⁂', individual: '●' };

// نمط العمل للمقارنة: المحدد وحده وبترتيب ثابت، فاختيار «غير محدد» ثم الرجوع لا يُعدّ تعديلًا
export const modesKey = (m) => JSON.stringify(Object.keys(m || {}).filter((k) => m[k]).sort().map((k) => [k, m[k]]));

// onDirty(تغيّر نمط العمل ولم يُحفظ؟): النافذة الأم تسأل قبل الإغلاق. onChanged: حُفظ شيء، فتُحدَّث قائمة الدفعات بعد الإغلاق
export function GroupsPanel({ cohort, canWrite = true, onDirty, onChanged, onFail }) {
  const { toast, prompt, confirm } = useUI();
  const [d, setD] = useState(null);
  const [modes, setModes] = useState({});
  const [savedModes, setSavedModes] = useState(modesKey({}));
  const [busy, setBusy] = useState(false);
  const [count, setCount] = useState('');   // عدد المجموعات للتوزيع الآلي؛ فارغ = نحو ستة في المجموعة
  const load = useCallback(async () => {
    const r = await L('admin.cohort-groups', { cohort_id: cohort.id });
    if (!r.success) { toast(r.message, 'error'); onFail?.(); return; }
    setD(r); setModes(r.cohort.stage_modes || {}); setSavedModes(modesKey(r.cohort.stage_modes));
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
    if (r.success) { setSavedModes(modesKey(modes)); onChanged?.(); }
    toast(r.success ? 'حُفظ نمط العمل' : r.message, !r.success && 'error');
  };
  const auto = async (by) => {
    const n = Math.min(d.members.length, Math.max(1, Math.round(Number(count)) || 1));
    const adv = d.groups.some((g) => g.advisor_expert_id) ? ' وخبراء المجموعات المعيّنون يُمسحون معها.' : '';
    if (d.groups.length && !(await confirm(`يستبدل التوزيع الآلي المجموعات الحالية وأعضاءها بـ${n} مجموعات.${adv} متابعة؟`, { danger: true, ok: 'أعد التوزيع' }))) return;
    run('admin.cohort-groups-auto', { count: n, by }, 'وُزِّع المشاركون؛ انقل من تشاء يدويًا');
  };
  const add = async () => {
    const name = await prompt('اسم المجموعة', `المجموعة ${(d.groups.length || 0) + 1}`);
    if (name) run('admin.cohort-group-save', { name }, 'أُضيفت المجموعة');
  };
  const rename = async (g) => {
    const name = await prompt('اسم المجموعة', g.name);
    if (name) run('admin.cohort-group-save', { id: g.id, name }, 'تم');
  };
  const remove = async (g) => {
    if (await confirm(`حذف «${g.name}»؟ يبقى أعضاؤها في الدفعة بلا مجموعة.`, { danger: true, ok: 'احذفها' })) run('admin.cohort-group-save', { id: g.id, delete: true }, 'حُذفت');
  };

  if (!d) return <Spinner />;
  const lvl = (m) => LVL[overallLevel(m.levels)] || 'بلا قياس';
  // توازن المستويات في المجموعة بنظرة: «تأسيسي 2 · متوسط 3 · احترافي 1»
  const balance = (ms) => { const n = {}; ms.forEach((m) => { const k = lvl(m); n[k] = (n[k] || 0) + 1; }); return Object.entries(n).map(([k, v]) => `${k} ${v}`).join(' · '); };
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

  return (
    <>
      <section className="stack">
        <div className="la-row between">
          <h4>المجموعات <small className="la-muted">· {d.members.length} مشارك{unassigned.length ? ` · ${unassigned.length} بلا مجموعة` : ''}</small></h4>
          {!ro && <div className="la-row">
            <label className="la-row"><span className="la-muted">عدد المجموعات</span>
              <input type="number" inputMode="numeric" min="1" max={Math.max(1, d.members.length)} value={count} onChange={(e) => setCount(e.target.value)} aria-label="عدد المجموعات" style={{ width: 72 }} /></label>
            <small className="la-muted">{Number(count) > 0 ? `نحو ${Math.ceil(d.members.length / Math.min(d.members.length || 1, Math.round(Number(count))))} في المجموعة` : ''}</small>
            <button className="la-link" disabled={busy || !d.members.length} onClick={() => auto('mixed')}>توزيع متنوع المستويات</button>
            <button className="la-link" disabled={busy || !d.members.length} onClick={() => auto('level')}>توزيع متقارب المستوى</button>
            <button className="btn-sm ghost" disabled={busy} onClick={add}>+ مجموعة</button>
          </div>}
        </div>
        {d.groups.length > 0 && noExpert.length > 0 && <p className="la-warn" data-testid="groups-no-expert">{noExpert.length === d.groups.length ? 'لم يُعيَّن خبير لأي مجموعة' : `بلا خبير: ${noExpert.map((g) => g.name).join('، ')}`}، فيتابع أعضاءها مستشار الدفعة.</p>}
        {d.groups.length > 0 && unassigned.length > 0 && !ro && <p className="la-row" data-testid="groups-unassigned"><span>{unassigned.length} بلا مجموعة.</span><button className="btn-sm ghost" disabled={busy} onClick={spread}>وزّعهم</button></p>}
        {!usesGroups && <p className="la-muted">لا مرحلة في هذه الدفعة بنمط «في مجموعات» ولا مشروع جماعي؛ المجموعات اختيارية هنا.</p>}
        <div className="la-groups">
          {[...d.groups, { id: null, name: 'بلا مجموعة' }].map((g) => {
            const ms = d.members.filter((m) => (m.group_id || null) === g.id);
            if (!g.id && !ms.length) return null;
            return (
              <div key={g.id || 'none'} className={`la-card la-group${g.id ? '' : ' off'}`}>
                <div className="la-row between"><b>{g.name} <small className="la-muted">({ms.length})</small></b>
                  {g.id && !ro && <span className="la-row"><button className="la-link" onClick={() => rename(g)}>تسمية</button><button className="la-link" onClick={() => remove(g)}>حذف</button></span>}</div>
                {ms.length > 0 && <small className="la-muted">{balance(ms)}</small>}
                {/* خبير المجموعة: يظهر حين يقول الخادم إنه جاهز. بلا اختيار يبقى أعضاؤها مع مستشار الدفعة */}
                {g.id && d.group_advisor_ready && (
                  <label className="la-group-adv"><span className="la-muted">خبير المجموعة</span>
                    <select aria-label={`خبير ${g.name}`} value={g.advisor_expert_id || ''} disabled={busy || ro}
                      onChange={(e) => run('admin.cohort-group-save', { id: g.id, advisor_expert_id: e.target.value || null }, e.target.value ? 'عُيّن خبير المجموعة' : 'عاد أعضاؤها لمستشار الدفعة')}>
                      <option value="">مستشار الدفعة</option>
                      {(d.experts || []).map((x) => <option key={x.id} value={x.id}>{x.full_name}{x.team ? ' · من فريق الدفعة' : ''}</option>)}
                    </select></label>
                )}
                <ul className="la-reqs">{ms.map((m) => (
                  <li key={m.id}><span>{m.name} <small className="la-muted">{lvl(m)}</small></span>
                    <select aria-label={`مجموعة ${m.name}`} value={m.group_id || ''} disabled={busy || ro} onChange={(e) => run('admin.cohort-group-assign', { participant_id: m.id, group_id: e.target.value || null })}>
                      <option value="">بلا مجموعة</option>
                      {d.groups.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                    </select></li>
                ))}</ul>
              </div>
            );
          })}
        </div>
      </section>

      <section className="stack" data-testid="work-modes">
        <div className="la-row between">
          <h4>نمط العمل في كل مرحلة</h4>
          {!ro && Object.keys(modes).some((k) => modes[k]) && <button className="la-link" disabled={busy} onClick={() => setModes({})}>إعادة للافتراضي</button>}
        </div>
        <div className="la-row wrap la-mode-chips">{d.stages.map((st) => {
          const m = modeOf(st);
          return (
            <button key={st.key} type="button" className={`la-chip la-mode-chip ${m}${modes[st.key] ? ' set' : ''}`} data-testid={`mode-${st.key}`} data-mode={m} disabled={ro || busy}
              aria-label={`نمط العمل في ${st.title_ar}: ${WORK_MODE_AR[m]}`} title={modes[st.key] ? 'محدد يدويًا' : 'الافتراضي من نوع المرحلة'} onClick={() => cycle(st)}>
              <span aria-hidden="true">{MODE_ICON[m]}</span> {st.title_ar} <small>{WORK_MODE_AR[m]}</small>
            </button>
          );
        })}</div>
        <HowToRead id="work-modes"><ul className="la-muted la-mode-legend">{MODE_ORDER.map((k) => <li key={k}><span aria-hidden="true">{MODE_ICON[k]}</span> <b>{WORK_MODE_AR[k]}</b>: {WORK_MODE_EFFECT_AR[k]}</li>)}</ul></HowToRead>
        {!ro && <div><button className="btn-sm primary" disabled={busy || !dirty} onClick={saveModes}>حفظ نمط العمل</button></div>}
      </section>
    </>
  );
}
