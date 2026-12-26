// ════════════════════════════════════════════════════════════════
// الفريق والمجموعات في دفعة: نقطة واحدة للمستشار والفريق وخبراء المجموعات
// ════════════════════════════════════════════════════════════════
// تصور ربط الخبراء والمجموعات بالجهة v1 (الخيار ج، المرحلة 1، باعتماد المالك 2026-11-11).
// الدفعة نقطة الربط: يُقرأ الفريق ويُكتب في مصادره القائمة (team.ts)، ولا يُكرَّر في نموذج «تحرير» الدفعة.
// الإضافة بحث في المعتمدين أو دعوة شخص جديد في خطوة واحدة، والحمل تنبيه لا منع.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { L } from '../leaders.js';
import { session } from '../api.js';
import { PickBox, PickList } from '../Daily.jsx';
import { Empty, Spinner, useEscape, useGuardedClose, useUI } from '../ui.jsx';
import { EXPERT_ROLE_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { canApproveDeputy, canChangeRole, coverageBadge, coverageNotes, deputyState, enableBlockedAr, journeyApproved, leadChangeAr, loadText, OVER_AR, expertsAr, peopleAr, periodAr, MIN_EVALUATIONS_MAX, minEvaluationsAr, policyChoice, policyExtras, policyStatusAr, POLICY_OPTIONS, SEPARATION_OPTIONS, rankForAdd, reachText, roleAr, rolesAr, scopeText, statusChip, TEAM_ROLE_AR, teamNotice, teamRoleText, teamRoleTone } from '../team.js';
import { GroupsPanel } from './Groups.jsx';
import CohortPanel from './CohortPanel.jsx';
import EmailInput from '../../../shared/ui/EmailInput.jsx';

// لجنة التحكيم (التصور 2026-12-06، المرحلة الثانية): تبويب ثالث، وكل ما فيه خلف تفعيلها في الدفعة
// أجزاء السطر بفواصل: نص الحمل في team.js يفصل بنقطة وسطى
const joinAr = (xs) => [...new Set(xs.filter(Boolean))].join('، ').replaceAll(' · ', '، ');
const TABS = [['team', 'الفريق'], ['groups', 'المجموعات ونمط العمل'], ['panel', 'لجنة التحكيم']];

// نص تأكيد استبدال النائب: من الواجهة لا من رسالة الخادم (التي تطلب خفضه أولًا وتناقض زر الاستبدال)
function deputyReplaceAr(rows, current) {
  const cur = rows.find((x) => x.expert_id === current?.expert_id);
  return `للدفعة نائب قائم${cur ? `: ${cur.expert.full_name}` : ''}. يعود عضو اطلاع${current?.approved ? ' ويسقط اعتماده' : ''}.`;
}

// ── نافذة «أضف إلى الفريق» ──
function AddMember({ d, preset, onDone, onCancel }) {
  const { toast, confirm } = useUI();
  const [mode, setMode] = useState('pick');
  const [q, setQ] = useState('');
  const [pick, setPick] = useState('');
  const [role, setRole] = useState(preset?.scope === 'advisor' ? 'advisor' : '');
  const [scope, setScope] = useState(preset?.scope || 'cohort');
  const [groupId, setGroupId] = useState(preset?.group_id || d.groups[0]?.id || '');
  const [inv, setInv] = useState({ full_name: '', email: '', title: '' });
  // دور الفريق (المرحلة 1): عضو اطلاع أو نائب، مع نطاق الفريق وحده وبعد الترحيل. المدعو الجديد عضو اطلاع
  const [teamRole, setTeamRole] = useState('reviewer');
  const rolesReady = d.cohort.roles_ready === true;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEscape(onCancel);
  const list = rankForAdd(d.experts, { q, role });
  const picked = d.experts.find((e) => e.id === pick) || null;
  const roles = mode === 'invite' ? Object.keys(EXPERT_ROLE_AR) : picked?.roles || [];
  useEffect(() => { if (role && roles.length && !roles.includes(role) && mode === 'pick' && picked) setRole(''); }, [pick]); // الدور من أدوار المختار
  useEffect(() => { if (mode === 'invite') setScope('cohort'); }, [mode]);
  const advisor = d.rows.find((r) => r.advisor);

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    if (mode === 'pick' && !picked) return setErr('اختر الخبير من القائمة، أو ادعُ شخصًا جديدًا');
    if (!role) return setErr('اختر دوره في هذه الدفعة');
    if (scope === 'group' && !groupId) return setErr('اختر المجموعة');
    if (scope === 'advisor' && advisor && advisor.expert_id !== picked?.id
      && !(await confirm(leadChangeAr(advisor.expert.full_name, picked.full_name, d.cohort.deputy), { ok: 'غيّر المستشار' }))) return;
    setBusy(true);
    const asDeputy = scope === 'cohort' && rolesReady && mode === 'pick' && teamRole === 'deputy';
    const body = { cohort_id: d.cohort.id, role, scope, ...(scope === 'group' ? { group_id: groupId } : {}), ...(asDeputy ? { team_role: 'deputy' } : {}),
      ...(mode === 'invite' ? { invite: { full_name: inv.full_name.trim(), email: inv.email.trim(), title: inv.title.trim() || undefined } } : { expert_id: picked.id }) };
    let r = await L('admin.team-add', body);
    // للدفعة نائب قائم: سؤال واحد «اجعله نائبًا بدل الحالي»، ثم طلب واحد بـreplace_current (الخادم يستبدل ذريًا)
    let replaced = false;
    if (!r.success && r.code === 'deputy_exists' && asDeputy) {
      setBusy(false);
      if (!(await confirm(deputyReplaceAr(d.rows, r.current), { ok: 'اجعله نائبًا بدل الحالي' }))) return;
      setBusy(true);
      r = await L('admin.team-add', { ...body, replace_current: true });
      replaced = r.success;
    }
    setBusy(false);
    if (!r.success) return setErr(r.message);
    const who = mode === 'invite' ? inv.full_name.trim() : picked.full_name;
    // الإعلام بالبريد: أُرسل، أو تعذّر (يبقى التكليف محفوظًا)، أو لا تكليف جديد فلا بريد
    const mail = r.notified === true ? ' وأُبلغ بالبريد' : r.notified === false ? '، وتعذّر إبلاغه بالبريد فأبلغه بنفسك' : '';
    if (replaced || (asDeputy && r.success && !r.invited)) { toast(`أُضيف ${who} نائبًا بانتظار الاعتماد (يعتمده مدير غير الذي أسنده)${r.info ? `. ${r.info}` : ''}`); return onDone(); }
    toast(r.invited ? `أُرسلت الدعوة إلى ${inv.email.trim()}، وأُضيف ${who} إلى الفريق` : `أُضيف ${who} إلى الفريق${mail}.${r.over ? ` تنبيه: ${OVER_AR}` : ''}${r.info ? ` ${r.info}` : ''}`);
    onDone();
  };

  return (
    <div className="mid-ov" onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
      <form className="la-form mi-form dy-form ct-add" role="dialog" aria-modal="true" aria-label={`أضف إلى فريق «${d.cohort.name}»`} onSubmit={submit} noValidate>
        <h3>أضف إلى فريق «{d.cohort.name}»</h3>
        <div className="la-subtabs" role="group" aria-label="من تضيف">
          <button type="button" aria-pressed={mode === 'pick'} className={mode === 'pick' ? 'on' : ''} onClick={() => setMode('pick')}>خبير من الشبكة</button>
          <button type="button" aria-pressed={mode === 'invite'} className={mode === 'invite' ? 'on' : ''} onClick={() => setMode('invite')}>ادعُ شخصًا جديدًا</button>
        </div>
        {mode === 'pick' ? (
          <fieldset className="ct-fs">
            <legend>الخبير</legend>
            <input type="search" placeholder="ابحث بالاسم أو المسمى" aria-label="ابحث في الخبراء المعتمدين" value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="ct-pick" role="radiogroup" aria-label="الخبراء المعتمدون">
              {!list.length && <p className="la-muted">لا خبير معتمد بهذا الاسم. ادعُ شخصًا جديدًا ببريده.</p>}
              {list.slice(0, 30).map((x) => (
                <label key={x.id} className={`ct-opt${pick === x.id ? ' on' : ''}`}>
                  <input type="radio" name="ct-expert" value={x.id} checked={pick === x.id} onChange={() => setPick(x.id)} />
                  <span><b>{x.full_name}</b>{x.in_team && <small className="la-chip">في الفريق</small>}{x.load?.full && <small className="la-chip warn">بلغ سعته</small>}
                    <small className="la-muted">{joinAr([x.title, rolesAr(x.roles)])}</small>
                    <small className="la-muted">{joinAr([loadText(x.load)])}</small></span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          <fieldset className="ct-fs">
            <legend>الشخص الجديد</legend>
            <p className="la-muted small">يُنشأ ملفه مدعوًا، وتصله دعوة واحدة يستكمل بها ملفه. يدخل الفريق الآن، ويُعيَّن مستشارًا أو خبير مجموعة بعد اعتماد ملفه.</p>
            <div className="of-grid">
              <label className="of-field"><span className="of-label">الاسم الكامل *</span><input value={inv.full_name} onChange={(e) => setInv({ ...inv, full_name: e.target.value })} maxLength={120} autoComplete="off" /></label>
              <label className="of-field"><span className="of-label">البريد *</span><EmailInput type="email" dir="ltr" value={inv.email} onChange={(e) => setInv({ ...inv, email: e.target.value })} autoComplete="off" /></label>
              <label className="of-field"><span className="of-label">المسمى</span><input value={inv.title} onChange={(e) => setInv({ ...inv, title: e.target.value })} maxLength={160} /></label>
            </div>
          </fieldset>
        )}
        <fieldset className="ct-fs">
          <legend>دوره في هذه الدفعة</legend>
          {mode === 'pick' && !picked ? <p className="la-muted small">اختر الخبير أولًا لتظهر أدوار ملفه.</p> : (
            <div className="ct-radios">{roles.map((k) => (
              <label key={k}><input type="radio" name="ct-role" value={k} checked={role === k} onChange={() => setRole(k)} /><span>{roleAr(k)} <small className="la-muted">{EXPERT_ROLE_AR[k][1]}</small></span></label>
            ))}</div>
          )}
          {mode === 'invite' && <small className="la-muted">يصير هذا الدور أول أدوار ملفه.</small>}
        </fieldset>
        <fieldset className="ct-fs">
          <legend>النطاق</legend>
          <div className="ct-radios">
            <label><input type="radio" name="ct-scope" checked={scope === 'cohort'} onChange={() => setScope('cohort')} /><span>عضو في فريق الدفعة <small className="la-muted">يُعرض على مشاركيها أولًا حين يطلبون خبيرًا</small></span></label>
            <div className="ct-radio-row">
              <label><input type="radio" name="ct-scope" checked={scope === 'group'} disabled={mode === 'invite' || !d.groups.length} onChange={() => setScope('group')} /><span>خبير مجموعة</span></label>
              <select aria-label="المجموعة" value={groupId} disabled={scope !== 'group'} onChange={(e) => setGroupId(e.target.value)}>
                {d.groups.map((g) => <option key={g.id} value={g.id}>{g.name} ({g.count})</option>)}
              </select>
              <small className="la-muted">{d.groups.length ? 'يصله تسليم أعضائها ويقيّمهم بدل مستشار الدفعة' : 'لا مجموعات في الدفعة بعد'}</small>
            </div>
            <label><input type="radio" name="ct-scope" checked={scope === 'advisor'} disabled={mode === 'invite'} onChange={() => setScope('advisor')} /><span>مستشار الدفعة <small className="la-muted">يصله كل تسليم في الدفعة إلا أعضاء المجموعات التي لها خبير</small></span></label>
          </div>
        </fieldset>
        {scope === 'cohort' && rolesReady && mode === 'pick' && (
          <fieldset className="ct-fs" data-testid="ct-team-role">
            <legend>الدور في الفريق</legend>
            <div className="ct-radios">
              <label><input type="radio" name="ct-team-role" checked={teamRole === 'reviewer'} onChange={() => setTeamRole('reviewer')} /><span>{TEAM_ROLE_AR.reviewer} <small className="la-muted">يطّلع على مبادرات الدفعة حين يُفعَّل اطلاع الفريق، ولا يقرّر</small></span></label>
              <label><input type="radio" name="ct-team-role" checked={teamRole === 'deputy'} onChange={() => setTeamRole('deputy')} /><span>{TEAM_ROLE_AR.deputy} <small className="la-muted">يقرّر حيث يقرّر مستشار الدفعة، بعد اعتماد دوره من مدير آخر</small></span></label>
            </div>
          </fieldset>
        )}
        <p className="la-muted small">المدة: {periodAr(d.cohort)}. يسري التكليف مدة الدفعة.</p>
        {picked?.load && <p className={`small ${picked.load.full ? 'ct-warn' : 'la-muted'}`} role={picked.load.full ? 'status' : undefined}>{picked.load.full ? `${OVER_AR}. ` : ''}{joinAr([loadText(picked.load)])}</p>}
        {err && <div className="la-err" role="alert">{err}</div>}
        <div className="la-row">
          <button className="btn-sm primary" type="submit" disabled={busy}>{busy ? 'لحظة…' : mode === 'invite' ? 'ادعُ وأضف' : 'أضف'}</button>
          <button className="btn-sm ghost" type="button" onClick={onCancel}>إلغاء</button>
        </div>
      </form>
    </div>
  );
}

// ── دور العضو في الفريق (المرحلة 1): الشارة، ومن يقرّر لهم ويطّلع عليهم، ومنتقي الدور واعتماد النائب للمحرر ──
function TeamRole({ r, d, canWrite, busy, onRole, onApprove }) {
  const ready = d.cohort.roles_ready === true;
  const st = deputyState(r);
  const pickable = canChangeRole(r, { canWrite, ready });
  const ap = st ? canApproveDeputy(r, { me: session.load()?.user?.email || '', canWrite, ready }) : null;
  return (
    <div className="ct-role" data-testid="ct-role" data-role={r.display_role}>
      {/* الدور يُقال مرة: في المنتقي لمن يغيّره، ونصًا لغيره. وحالة اعتماد النائب نص دائمًا */}
      {(!pickable || st) && <span className={`la-chip ${teamRoleTone(r)}`}>{teamRoleText(r)}</span>}
      {pickable && (
        <PickList label={`دور ${r.expert.full_name} في الفريق`} value={r.display_role} disabled={busy} onChange={(v) => onRole(r, v)}>
          <option value="reviewer">{TEAM_ROLE_AR.reviewer}</option>
          <option value="deputy">{TEAM_ROLE_AR.deputy}</option>
        </PickList>
      )}
      <span className="dy-s">{reachText(r)}{r.would_see ? `، وبعد التفعيل يطّلع على ${peopleAr(r.would_see)}` : ''}</span>
      {st && canWrite && (
        <button type="button" className={`dy-txt${st === 'approved' ? '' : ' is-do'}`} disabled={busy || !ap.ok} title={ap.why || undefined} onClick={() => onApprove(r, st !== 'approved')}>
          {st === 'approved' ? 'اسحب الاعتماد' : 'اعتمد النائب'}</button>
      )}
      {st && canWrite && !ap.ok && ap.why && <span className="dy-s">{ap.why}</span>}
    </div>
  );
}

// ── من يعتمد قرار الشهادة (المرحلة 2ج): اختيار واحد يُحفظ فورًا، والتقييمات المرفوعة لا تتأثر ──
function ApprovalPolicy({ d, cohortId, canWrite, onSaved }) {
  const { toast, confirm } = useUI();
  const [busy, setBusy] = useState(false);
  const ap = d.cohort.approval;
  if (!ap?.ready || d.cohort.is_default) return null;
  const cur = ap.pending ? '' : policyChoice(ap);
  const pick = async (k) => {
    if (k === cur) return;
    const o = POLICY_OPTIONS.find(([x]) => x === k);
    if (!(await confirm(`من يعتمد قرار الشهادة في «${d.cohort.name}»: ${o[1]}. يسري على التقييمات التي تُرفع بعد الحفظ، ولا يغيّر تقييمًا مرفوعًا. حفظ؟`, { ok: 'احفظ' }))) return;
    setBusy(true);
    const x = await L('admin.cohort-approval-policy', { cohort_id: cohortId, signers: k, ...extras });
    setBusy(false);
    toast(x.success ? 'حُفظ من يعتمد قرار الشهادة' : x.message, !x.success && 'error');
    if (x.success) onSaved();
  };
  // المرحلة 2د: الفصل والحد الأدنى يُحفظان مع القاعدة المختارة نفسها، ويسريان على ما يُرفع بعد الحفظ
  const extras = policyExtras(ap);
  const saveExtra = async (patch, what) => {
    if (!(await confirm(`${what} في «${d.cohort.name}». يسري على التقييمات التي تُرفع بعد الحفظ، ولا يغيّر تقييمًا مرفوعًا. حفظ؟`, { ok: 'احفظ' }))) return;
    setBusy(true);
    const x = await L('admin.cohort-approval-policy', { cohort_id: cohortId, signers: cur, ...extras, ...patch });
    setBusy(false);
    toast(x.success ? 'حُفظت سياسة الاعتماد' : x.message, !x.success && 'error');
    if (x.success) onSaved();
  };
  const cohortPolicy = !!ap.policy && cur !== 'program';
  return (
    <section className="stack ct-sec" aria-labelledby="ct-policy" data-testid="ct-approval-policy">
      <h4 id="ct-policy">من يعتمد قرار الشهادة</h4>
      <small className={ap.pending ? 'ct-warn' : 'la-muted'} role={ap.pending ? 'status' : undefined}>{policyStatusAr(ap)}</small>
      <div className="ct-radios" role="radiogroup" aria-labelledby="ct-policy">
        {POLICY_OPTIONS.map(([k, t, hint]) => (
          <label key={k}><input type="radio" name="ct-policy" value={k} checked={cur === k} disabled={!canWrite || busy} onChange={() => pick(k)} /><span>{t} <small className="la-muted">{hint}</small></span></label>
        ))}
      </div>
      {cohortPolicy && (
        <>
          <h5 id="ct-separation">الفصل بين من قيّم ومن اعتمد</h5>
          <div className="ct-radios" role="radiogroup" aria-labelledby="ct-separation" data-testid="ct-separation">
            {SEPARATION_OPTIONS.map(([k, t, hint]) => (
              <label key={k}><input type="radio" name="ct-separation" value={k} checked={extras.separation === k} disabled={!canWrite || busy}
                onChange={() => k !== extras.separation && saveExtra({ separation: k }, `الفصل: ${t}`)} /><span>{t} <small className="la-muted">{hint}</small></span></label>
            ))}
          </div>
          <label className="stack" data-testid="ct-min-evaluations">
            <span>الحد الأدنى للتقييمات المستقلة <small className="la-muted">{minEvaluationsAr(extras.min_evaluations)}</small></span>
            <select value={extras.min_evaluations} disabled={!canWrite || busy}
              onChange={(e) => saveExtra({ min_evaluations: Number(e.target.value) }, `الحد الأدنى للتقييمات: ${minEvaluationsAr(Number(e.target.value))}`)}>
              {Array.from({ length: MIN_EVALUATIONS_MAX + 1 }, (_, n) => <option key={n} value={n}>{n === 0 ? 'بلا حد' : n}</option>)}
            </select>
          </label>
        </>
      )}
    </section>
  );
}

// ── تبويب «الفريق» ──
function TeamTab({ cohortId, canWrite, onChanged, initialAdding = null }) {
  const { toast, confirm, prompt } = useUI();
  const [roleBusy, setRoleBusy] = useState(false);
  const [d, setD] = useState(null);
  const [adding, setAdding] = useState(canWrite ? initialAdding : null);
  const load = useCallback(async () => setD(await L('admin.cohort-team', { cohort_id: cohortId })), [cohortId]);
  useEffect(() => { load(); }, [load]);
  if (!d) return <Spinner />;
  if (!d.success) return <div className="la-err" role="alert">{d.message} <button className="stg-act" onClick={load}>حاول مرة أخرى</button></div>;
  const advisor = d.rows.find((r) => r.advisor);
  const notes = coverageNotes(d.coverage);
  const badge = coverageBadge(d.coverage);
  const done = () => { setAdding(null); onChanged(); load(); };
  const remove = async (r) => {
    const also = [r.advisor && 'مستشار الدفعة', r.groups.length && `خبيرًا لـ${r.groups.map((g) => g.name).join('، ')}`].filter(Boolean);
    // سؤال واحد: المعاينة من الخادم أولًا (كم يفقد مستشاره وإلى أين ينتقل)، ثم تأكيد واحد بالعدد
    const pv = also.length ? await L('admin.team-remove', { cohort_id: cohortId, expert_id: r.expert_id, preview: true }) : { success: true, moving: 0 };
    if (!pv.success) { toast(pv.message, 'error'); return; }
    const where = pv.moving ? ` ${pv.warning}.` : also.length ? ' ويتبع المشاركون المستوى الأعم.' : '';
    const dep = deputyState(r) === 'approved' ? ' هو نائب قائد الفريق المعتمد، ويسقط بإزالته من يقرّر معه.' : '';
    if (!(await confirm(`إزالة ${r.expert.full_name} من فريق الدفعة؟${also.length ? ` يُزال معه بصفته ${also.join(' و')}.` : ''}${where}${dep}`, { danger: true, ok: pv.moving ? 'أزل وانقلهم' : 'إزالة' }))) return;
    const x = await L('admin.team-remove', { cohort_id: cohortId, expert_id: r.expert_id, confirm: true });
    // confirm:true يشمل تأكيد إزالة النائب المعتمد (confirm_deputy)، والسؤال أعلاه يذكره
    toast(x.success ? `أُزيل ${r.expert.full_name} من الفريق` : x.message, !x.success && 'error');
    if (x.success) { onChanged(); load(); }
  };
  // ── أدوار الفريق (المرحلة 1): الخادم هو المرجع، وكل فعل يعيد قراءة الفريق ──
  const after = (x, ok) => { setRoleBusy(false); toast(x.success ? (x.info ? `${ok}. ${x.info}` : ok) : x.message, !x.success && 'error'); if (x.success) { onChanged(); load(); } };
  const enable = async (on) => {
    // الإطفاء يوقف قرار النائب المعتمد (القرار للنائب يشترط التفعيل): تنبيه قبله
    if (!on && d.cohort.deputy?.approved && !(await confirm('إطفاء اطلاع الفريق يوقف قرار النائب المعتمد حتى يُعاد التفعيل. إطفاء؟', { ok: 'أطفئ' }))) return;
    setRoleBusy(true);
    let x = await L('admin.cohort-team-enable', { cohort_id: cohortId, enabled: on });
    // التفعيل بتأكيد صريح بعد معاينة حجمه (قرار المالك 1.1): كم خبيرًا يكسب الاطلاع، وعلى كم مشاركًا
    if (x.success && x.needs_confirm) {
      setRoleBusy(false);
      if (!(await confirm(`يطّلع ${expertsAr(x.gaining)} من الفريق على مبادرات ${peopleAr(x.participants)} في الدفعة، ولا يقرّر إلا القائد والنائب المعتمد. تفعيل؟`, { ok: 'فعّل' }))) return;
      setRoleBusy(true);
      x = await L('admin.cohort-team-enable', { cohort_id: cohortId, enabled: true, confirm: true });
    }
    after(x, on ? 'فُعّل اطلاع الفريق' : 'أُطفئ اطلاع الفريق');
  };
  const setRole = async (r, to) => {
    // خفض النائب المعتمد يُسقط اعتماده وقراره، كالإزالة: تأكيد صريح قبله
    if (to === 'reviewer' && deputyState(r) === 'approved'
      && !(await confirm(`سحب دور النائب المعتمد من ${r.expert.full_name} يُسقط اعتماده، فلا يقرّر بعدها. متابعة؟`, { danger: true, ok: 'اجعله عضو اطلاع' }))) return;
    setRoleBusy(true);
    let x = await L('admin.team-set-role', { cohort_id: cohortId, expert_id: r.expert_id, team_role: to });
    if (!x.success && x.code === 'deputy_exists') {
      setRoleBusy(false);
      if (!(await confirm(deputyReplaceAr(d.rows, x.current), { ok: 'اجعله نائبًا بدل الحالي' }))) return;
      setRoleBusy(true);
      x = await L('admin.team-set-role', { cohort_id: cohortId, expert_id: r.expert_id, team_role: to, replace_current: true });
    }
    after(x, to === 'deputy' ? `صار ${r.expert.full_name} نائبًا بانتظار الاعتماد` : `صار ${r.expert.full_name} ${TEAM_ROLE_AR.reviewer}`);
  };
  const approveDeputy = async (r, on) => {
    const reason = await prompt(on ? `اعتماد ${r.expert.full_name} نائبًا لقائد الفريق: يقرّر حيث يقرّر مستشار الدفعة. السبب (اختياري):` : `سحب اعتماد ${r.expert.full_name} نائبًا. السبب (اختياري):`, '', { ok: on ? 'اعتمد' : 'اسحب الاعتماد', danger: !on });
    if (reason === null) return;
    setRoleBusy(true);
    const x = await L('admin.team-deputy-approve', { cohort_id: cohortId, expert_id: r.expert_id, approve: on, ...(String(reason).trim() ? { reason: String(reason).trim().slice(0, 300) } : {}) });
    after(x, on ? 'اعتُمد النائب' : 'سُحب اعتماد النائب');
  };
  const noAdvisor = async () => {
    const pv = await L('admin.team-remove', { cohort_id: cohortId, expert_id: advisor.expert_id, preview: true, advisor_only: true });
    if (!pv.success) { toast(pv.message, 'error'); return; }
    if (!(await confirm(`ترك الدفعة بلا مستشار؟ ${pv.moving ? `${pv.warning}.` : 'لا يتغير مستشار أحد من مشاركيها.'} يبقى ${advisor.expert.full_name} في الفريق.`, { danger: true, ok: 'اتركها بلا مستشار' }))) return;
    const x = await L('admin.cohort-save', { id: cohortId, advisor_expert_id: null, confirm_clear: true });
    toast(x.success ? 'الدفعة بلا مستشار الآن' : x.message, !x.success && 'error');
    if (x.success) { onChanged(); load(); }
  };

  return (
    <>
    <div className="dy ct-team">
      {d.cohort.is_default ? <p className="la-muted">الدفعة المفتوحة بلا فريق خاص: يُرشَّح لمشاركيها من الشبكة كلها.</p> : null}
      {teamNotice(d.cohort) && <p className="la-muted small" role="status" data-testid="ct-team-notice">{teamNotice(d.cohort)}</p>}
      {'team_enabled' in d.cohort && !d.cohort.is_default && d.cohort.roles_ready !== false && (
        <div className="ct-enable" data-testid="ct-team-enable">
          <PickBox checked={!!d.cohort.team_enabled} disabled={!canWrite || roleBusy || !!enableBlockedAr(d.cohort)} onChange={(e) => enable(e.target.checked)}>تفعيل اطلاع فريق الدفعة</PickBox>
          {enableBlockedAr(d.cohort) && <p className="dy-s" data-testid="ct-enable-closed">{enableBlockedAr(d.cohort)}</p>}
          <p className="dy-s">{d.cohort.team_enabled ? 'أعضاء الفريق يطّلعون على مبادرات مشاركي الدفعة، والقرار للقائد والنائب المعتمد وحدهما.' : 'مطفأ: يرى كل خبير من يقرّر لهم وحدهم. التفعيل يُطلع الفريق على مبادرات الدفعة.'}</p>
        </div>
      )}
      {badge && <div className="ct-cover" data-coverage={badge.tone}>
        <span className={`la-chip ${badge.tone}`}>{badge.text}</span>
        {d.fallback?.full_name && badge.tone === 'warn' && <span className="dy-s">المشرف الافتراضي: {d.fallback.full_name}</span>}
      </div>}
      {notes.length > 0 && <div role="status"><ul className="ct-notes">{notes.map((n) => <li key={n} className={n.includes('بلا أحد') ? 'is-late' : undefined}>{n}</li>)}</ul></div>}
      <section className="stack ct-sec" aria-labelledby="ct-adv">
        <div className="la-row between"><h4 id="ct-adv">مستشار الدفعة</h4>
          {canWrite && !d.cohort.is_default && <span className="dy-a">
            <button type="button" className="dy-txt is-do" onClick={() => setAdding({ scope: 'advisor' })}>{advisor ? 'غيّر المستشار' : 'عيّن مستشارًا'}</button>
            {advisor && <button type="button" className="dy-txt" onClick={noAdvisor}>بلا مستشار</button>}</span>}</div>
        {advisor ? (
          // حمله وحالته في سطره من الفريق أسفل، فلا تُقال هنا إلا حالة غير المعتمد
          <div className="ct-adv">
            <p className="dy-n">{advisor.expert.full_name}</p>
            <p className="dy-s">{joinAr([advisor.expert.title, `يخدم هنا ${peopleAr(advisor.serves_here)}`])}{advisor.expert.status !== 'active' && <>، <span className={`ct-${statusChip(advisor.expert.status)[1]}`}>{statusChip(advisor.expert.status)[0]}</span></>}</p>
          </div>
        ) : <p className="la-muted">بلا مستشار: يتولى المشرف الافتراضي من ليس لمجموعته خبير.</p>}
      </section>
      <ApprovalPolicy d={d} cohortId={cohortId} canWrite={canWrite} onSaved={() => { onChanged(); load(); }} />
      <section className="stack ct-sec" aria-labelledby="ct-team">
        <div className="la-row between"><h4 id="ct-team">الفريق <small className="la-muted">{d.rows.length} من {d.team_max}</small></h4>
          {canWrite && !d.cohort.is_default && <button type="button" className="dy-gold" onClick={() => setAdding({ scope: 'cohort' })}>أضف إلى الفريق</button>}</div>
        <p className="dy-s">المدة: {periodAr(d.cohort)}. الأدوار من ملف كل خبير، والحمل تنبيه لا يمنع التكليف.</p>
        {!d.rows.length ? <Empty compact title="لا فريق لهذه الدفعة بعد" hint="أضف مستشارها وخبراءها هنا، أو ادعُ شخصًا جديدًا ببريده. يُعرض الفريق على مشاركي الدفعة أولًا حين يطلبون خبيرًا." /> : (
          <ul className="dy-list ct-list">{d.rows.map((r) => {
            const [st, tone] = statusChip(r.expert.status);
            return (
              <li key={r.expert_id} className="ct-row">
                <div className="ct-who"><p className="dy-n">{r.expert.full_name}</p><p className="dy-s">{r.expert.title || ''}</p></div>
                <div className="ct-what"><p>{scopeText(r)}</p><p className="dy-s">{rolesAr(r.expert.roles)}</p></div>
                <div className="ct-load"><p><span className={`ct-${tone}`}>{st}</span>{r.expert.load?.full && <>، <span className="ct-warn" title={OVER_AR}>بلغ سعته</span></>}</p>
                  <p className="dy-s">{joinAr([(r.advisor || r.groups.length) && journeyApproved(r.expert) ? `يخدم هنا ${peopleAr(r.serves_here)}` : null, loadText(r.expert.load)])}</p></div>
                {canWrite && <button type="button" className="dy-txt ct-off" onClick={() => remove(r)} aria-label={`إزالة ${r.expert.full_name} من الفريق`}>إزالة</button>}
                {d.cohort.roles_ready && r.display_role && <TeamRole r={r} d={d} canWrite={canWrite} busy={roleBusy} onRole={setRole} onApprove={approveDeputy} />}
              </li>
            );
          })}</ul>
        )}
      </section>
    </div>
      {adding && <AddMember d={d} preset={adding} onDone={done} onCancel={() => setAdding(null)} />}
    </>
  );
}

// المجموعات تبويبًا في ملف الدفعة: لا نافذة تُغلق حين تتعذر أول قراءة، فيُقال ذلك مع زر الإعادة بدل مؤشر تحميل لا ينتهي.
// وبعد أن قُرئت (saved) يكفي التنبيه وتبقى المجموعات ظاهرة
function InlineGroups({ onChanged, ...p }) {
  const [failed, setFailed] = useState(false);
  const saved = useRef(false);
  if (failed) return <p className="la-err" role="alert">تعذّرت قراءة المجموعات <button type="button" className="stg-act" onClick={() => setFailed(false)}>أعد المحاولة</button></p>;
  return <GroupsPanel {...p} onChanged={() => { saved.current = true; onChanged(); }} onFail={() => { if (!saved.current) setFailed(true); }} />;
}

// initialAdding: يُفتح منتقي المستشار مباشرة (زر «عيّن مستشارًا» في صفحة الجهة)
// inline: محتواها نفسه تبويبًا في ملف الدفعة بلا نافذة ولا Esc؛ يُبلَّغ الملف بكل حفظ (onChange) وبنمط عمل لم يُحفظ (onDirty) فيسأل قبل المغادرة
export default function CohortTeam({ cohort, canWrite = true, initialTab = 'team', initialAdding = null, inline = false, onChange, onDirty, onClose = () => {} }) {
  const { confirm } = useUI();
  const [tab, setTabNow] = useState(initialTab);
  const [dirty, setDirtyNow] = useState(false);
  const setDirty = (x) => { setDirtyNow(x); onDirty?.(x); };
  // مغادرة تبويب المجموعات تُسقط نمط عمل لم يُحفظ، فتسأل قبلها كالإغلاق
  const setTab = async (k) => {
    if (k === tab) return;
    if (tab === 'groups' && dirty && !(await confirm('لديك تعديلات لم تُحفظ في نمط العمل. المتابعة دون حفظ؟', { danger: true, ok: 'متابعة دون حفظ' }))) return;
    setDirty(false); setTabNow(k);
  };
  const changed = useRef(false);
  const told = useRef(onChange);
  told.current = onChange;
  const onChanged = useCallback(() => { changed.current = true; told.current?.(); }, []);
  // نمط عمل لم يُحفظ في تبويب المجموعات: Esc والنقر خارجها و«إغلاق» يسألون قبله
  const close = useGuardedClose(dirty, () => onClose(changed.current), { back: !inline });
  useEscape(close, !inline);
  const tabs = useRef([]);
  const keyNav = (e, i) => {
    // الأسهم بين التبويبات (اتجاه من اليمين لليسار: السهم الأيسر للتالي)
    const step = e.key === 'ArrowLeft' ? 1 : e.key === 'ArrowRight' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const n = (i + step + TABS.length) % TABS.length;
    setTab(TABS[n][0]); tabs.current[n]?.focus();
  };
  const body = (
    <>
      <div className="la-subtabs" role="tablist" aria-label="أقسام الدفعة">
        {TABS.map(([k, t], i) => (
          <button key={k} ref={(el) => { tabs.current[i] = el; }} type="button" role="tab" id={`ct-tab-${k}`} aria-selected={tab === k} aria-controls={`ct-panel-${k}`}
            tabIndex={tab === k ? 0 : -1} className={tab === k ? 'on' : ''} onClick={() => setTab(k)} onKeyDown={(e) => keyNav(e, i)}>{t}</button>
        ))}
      </div>
      <div role="tabpanel" id={`ct-panel-${tab}`} aria-labelledby={`ct-tab-${tab}`} className="stack">
        {tab === 'team'
          ? <TeamTab cohortId={cohort.id} canWrite={canWrite} onChanged={onChanged} initialAdding={initialAdding} />
          : tab === 'panel' ? <CohortPanel cohort={cohort} canWrite={canWrite} onChanged={onChanged} />
          : inline ? <InlineGroups cohort={cohort} canWrite={canWrite} onDirty={setDirty} onChanged={onChanged} />
          : <GroupsPanel cohort={cohort} canWrite={canWrite} onDirty={setDirty} onChanged={onChanged} onFail={() => onClose(changed.current)} />}
      </div>
    </>
  );
  if (inline) return <div className="ct ct-inline" data-testid="cohort-team">{body}</div>;
  return (
    <div className="mid-ov" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="la-form mi-form wide dy-form ct" role="dialog" aria-modal="true" aria-label={`الفريق والمجموعات: ${cohort.name}`}>
        <div className="la-row between"><h3>الفريق والمجموعات: «{cohort.name}»</h3>
          <button type="button" className="modal-close" aria-label="إغلاق" onClick={close}>✕</button></div>
        {body}
        <div className="la-row"><button className="btn-sm ghost" onClick={close}>إغلاق</button></div>
      </div>
    </div>
  );
}
