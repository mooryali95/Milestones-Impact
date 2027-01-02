// ════════════════════════════════════════════════════════════════
// الفريق والمجموعات في دفعة: نقطة واحدة للمستشار والفريق وخبراء المجموعات
// ════════════════════════════════════════════════════════════════
// تصور ربط الخبراء والمجموعات بالجهة v1 (الخيار ج، المرحلة 1، باعتماد المالك 2026-11-11).
// الدفعة نقطة الربط: يُقرأ الفريق ويُكتب في مصادره القائمة (team.ts)، ولا يُكرَّر في نموذج «تحرير» الدفعة.
// الإضافة بحث في المعتمدين أو دعوة شخص جديد في خطوة واحدة، والحمل تنبيه لا منع.
// الشكل (اعتماد المالك 2026-12-27): جملة الحال، ثم كل مشارك خط تحت من يتولاه، ثم الفريق سطرًا لكل عضو، والجانبي لقرارَي الدفعة.
import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { L } from '../leaders.js';
import { session } from '../api.js';
import { PickList } from '../Daily.jsx';
import { Icon } from '../nav-icons.jsx';
import { joinAr, Lanes, Lead, Sheet } from '../team-parts.jsx';
import { Spinner, useEscape, useGuardedClose, useUI } from '../ui.jsx';
import { EXPERT_ROLE_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { canApproveDeputy, canChangeRole, coverLanes, deputyState, DEPUTY_STATE_AR, dutyLine, enableBlockedAr, expertsAr, hoursLine, journeyApproved, leadChangeAr, loadText, OVER_AR, peopleAr, periodAr, MIN_EVALUATIONS_MAX, minEvaluationsAr, policyChoice, policyExtras, policyNow, POLICY_OPTIONS, SEPARATION_OPTIONS, rankForAdd, reachText, roleAr, rolesAr, scopeText, statusChip, TEAM_ROLE_AR, teamGaps, teamNotice, teamSay, themAr } from '../team.js';
import { GroupsPanel } from './Groups.jsx';
import CohortPanel from './CohortPanel.jsx';
import EmailInput from '../../../shared/ui/EmailInput.jsx';

// لجنة التحكيم (التصور 2026-12-06، المرحلة الثانية): تبويب ثالث، وكل ما فيه خلف تفعيلها في الدفعة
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
    if (replaced || (asDeputy && r.success && !r.invited)) { toast(`أُضيف ${who} نائبًا بانتظار الاعتماد (يعتمده شخص آخر من الإدارة)${r.info ? `. ${r.info}` : ''}`); return onDone(); }
    toast(r.invited ? `أُرسلت الدعوة إلى ${inv.email.trim()}، وأُضيف ${who} إلى الفريق` : `أُضيف ${who} إلى الفريق${mail}.${r.over ? ` تنبيه: ${OVER_AR}` : ''}${r.info ? ` ${r.info}` : ''}`);
    onDone();
  };

  return (
    <div className="mid-ov" onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
      <form className="la-form mi-form dy-form ct-add tm-add" role="dialog" aria-modal="true" aria-label={`أضف إلى فريق «${d.cohort.name}»`} onSubmit={submit} noValidate>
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
              <small className="la-muted">{d.groups.length ? 'يصله تسليم أعضائها ويقيّمهم بدل مستشار الدفعة' : 'لا مجموعات في الدفعة بعد'}</small>
              {scope === 'group' && (
                <PickList label="المجموعة" value={groupId} onChange={setGroupId}>
                  {d.groups.map((g) => <option key={g.id} value={g.id}>{g.name} ({g.count})</option>)}
                </PickList>
              )}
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
        <p className="la-muted small">المدة: {periodAr(d.cohort)}. يسري التكليف مدة الدفعة. في الفريق الآن {d.rows.length} من {d.team_max}.</p>
        {picked?.load && <p className={`small ${picked.load.full ? 'ct-warn' : 'la-muted'}`} role={picked.load.full ? 'status' : undefined}>{picked.load.full ? `${OVER_AR}. ` : ''}{joinAr([loadText(picked.load)])}</p>}
        {err && <div className="la-err" role="alert">{err}</div>}
        <div className="la-row">
          <button className="btn-sm primary" type="submit" disabled={busy}>{busy ? 'لحظة…' : mode === 'invite' ? 'أضف وأرسل الدعوة' : 'أضف'}</button>
          <button className="btn-sm ghost" type="button" onClick={onCancel}>إلغاء</button>
        </div>
      </form>
    </div>
  );
}

// ── سطر العضو: من هو، وما يحمله هنا، وساعاته. والتفصيل وبقية الأفعال خلف ⋯ ──
function Member({ r, d, canWrite, busy, onRole, onApprove, onRemove, onNoAdvisor }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const ready = d.cohort.roles_ready === true;
  const name = r.expert.full_name;
  const [st, tone] = statusChip(r.expert.status);
  const dep = deputyState(r);
  const pickable = canChangeRole(r, { canWrite, ready });
  const ap = dep ? canApproveDeputy(r, { me: session.load()?.user?.email || '', canWrite, ready }) : null;
  const hours = hoursLine(r.expert.load);
  // الدور يُقال مرة: قائمة لمن يغيّره، ونصًا لغيره. ومستشار الدفعة وخبير المجموعة يُسمَّيان بما يحملانه
  const what = r.advisor || r.groups.length ? joinAr([dep && TEAM_ROLE_AR.deputy, scopeText(r)]) : ready && r.display_role ? TEAM_ROLE_AR[r.display_role] : scopeText(r);
  return (
    <li className="tm-row">
      <div className="tm-who-is"><h3>{name}</h3><p>{joinAr([rolesAr(r.expert.roles)])}{r.expert.roles?.length > 0 && '، '}<span className={tone === 'ok' ? undefined : `is-${tone}`}>{st}</span></p></div>
      <div className="tm-what" data-testid="ct-role" data-role={r.display_role}>
        {pickable ? (
          <PickList label={`دور ${name} في الفريق`} value={r.display_role} disabled={busy} onChange={(v) => onRole(r, v)}>
            <option value="reviewer">{TEAM_ROLE_AR.reviewer}</option>
            <option value="deputy">{TEAM_ROLE_AR.deputy}</option>
          </PickList>
        ) : <b>{what}</b>}
        {/* النائب قد يحمل مجموعة أيضًا، والقائمة تقول دوره وحده */}
        {pickable && r.groups.length > 0 && <p>{joinAr([scopeText(r)])}</p>}
        {dep ? (
          <p className="tm-dep">{DEPUTY_STATE_AR[dep]}
            {dep === 'pending' && canWrite && ap.ok && <button type="button" className="stg-act" disabled={busy} onClick={() => onApprove(r, true)}>اعتمد النائب</button>}
            {dep === 'pending' && canWrite && !ap.ok && ap.why && <small>{ap.why}</small>}</p>
        ) : <p>{dutyLine(r.expert.load, d.cohort.status !== 'closed')}</p>}
      </div>
      <div className={`tm-hours${hours?.full ? ' is-full' : ''}`} title={hours?.full ? OVER_AR : undefined}>
        {hours?.of > 0 && <span className="tm-sq" aria-hidden="true">{Array.from({ length: hours.of }, (_, i) => <i key={i} className={i < hours.on ? 'on' : undefined} />)}</span>}
        <p>{hours?.text}</p>
      </div>
      <button type="button" className="tm-dots" aria-expanded={open} aria-controls={id} aria-label={canWrite ? `إجراءات ${name}` : `تفصيل ${name}`} onClick={() => setOpen((x) => !x)}><Icon name="dots" /></button>
      <div id={id} className="tm-more" hidden={!open}>
        <dl className="stg-dl">
          {r.expert.title && <div><dt>المسمى</dt><dd>{r.expert.title}</dd></div>}
          {ready && r.display_role
            ? <div><dt>صلاحيته هنا</dt><dd>{reachText(r)}{r.would_see ? `، وبعد تفعيل الاطلاع يطّلع على ${peopleAr(r.would_see)}` : ''}</dd></div>
            : (r.advisor || r.groups.length > 0) && journeyApproved(r.expert) && <div><dt>يخدم هنا</dt><dd>{peopleAr(r.serves_here)}</dd></div>}
          {dep && <div><dt>تكليفه</dt><dd>{dutyLine(r.expert.load, d.cohort.status !== 'closed')}</dd></div>}
          {hours?.full && <div><dt>سعته</dt><dd>التكليف ممكن، وهذا تنبيه فقط</dd></div>}
          <div><dt>مدة التكليف</dt><dd>{periodAr(d.cohort)}</dd></div>
        </dl>
        {canWrite && (
          <div className="stg-line-acts">
            {dep === 'approved' && <button type="button" className="stg-act" disabled={busy || !ap.ok} onClick={() => onApprove(r, false)}>اسحب الاعتماد</button>}
            {r.advisor && !d.cohort.is_default && <button type="button" className="stg-act" onClick={onNoAdvisor}>اترك الدفعة بلا مستشار</button>}
            <button type="button" className="stg-act quiet" onClick={() => onRemove(r)} aria-label={`إزالة ${name} من الفريق`}>إزالة من الفريق</button>
          </div>
        )}
      </div>
    </li>
  );
}

// كل مشارك خط، وتحت كل جماعة من يتولاها، وتوزيع من بلا مجموعة في مكانه
function Coverage({ d, onGroups }) {
  let k = 0;
  const lanes = coverLanes(d).map((l) => ({ ...l, tone: l.bare || `t${k++ % 3}`,
    note: l.bare && l.note && onGroups ? <>{l.note}، <button type="button" className="stg-act" onClick={onGroups}>{themAr('وزّع', d.coverage.ungrouped)}</button></> : l.note }));
  return <Lanes lanes={lanes} label="من يتابع المشاركين" data-testid="ct-coverage" />;
}

// ── من يعتمد قرار الشهادة (المرحلة 2ج): اختيار واحد يُحفظ فورًا، والتقييمات المرفوعة لا تتأثر ──
function ApprovalPolicy({ d, cohortId, canWrite, onSaved }) {
  const { toast, confirm } = useUI();
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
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
  const now = policyNow(ap);
  return (
    <section aria-labelledby="ct-policy" data-testid="ct-approval-policy">
      <h2 id="ct-policy">من يعتمد الشهادة</h2>
      <p className="tm-val">{now.value}</p>
      <p className={now.late ? 'stg-late' : 'stg-m'} role={now.late ? 'status' : undefined}>{now.from}</p>
      {canWrite && <button type="button" className="stg-act" aria-expanded={open} aria-controls="ct-policy-set" onClick={() => setOpen((x) => !x)}>{open ? 'أغلق الخيارات' : now.late ? 'اختر من يعتمد' : ap.policy ? 'غيّره' : 'غيّره لهذه الدفعة'}</button>}
      {canWrite && (
        <div id="ct-policy-set" hidden={!open}>
          <div className="tm-opts" role="radiogroup" aria-labelledby="ct-policy">
            {POLICY_OPTIONS.map(([k, t, hint]) => (
              <label key={k}><input type="radio" name="ct-policy" value={k} checked={cur === k} disabled={busy} onChange={() => pick(k)} /><span>{t}<small>{hint}</small></span></label>
            ))}
          </div>
          {cohortPolicy && (
            <>
              <h3 id="ct-separation">الفصل بين من قيّم ومن اعتمد</h3>
              <div className="tm-opts" role="radiogroup" aria-labelledby="ct-separation" data-testid="ct-separation">
                {SEPARATION_OPTIONS.map(([k, t, hint]) => (
                  <label key={k}><input type="radio" name="ct-separation" value={k} checked={extras.separation === k} disabled={busy}
                    onChange={() => k !== extras.separation && saveExtra({ separation: k }, `الفصل: ${t}`)} /><span>{t}<small>{hint}</small></span></label>
                ))}
              </div>
              <label className="tm-min" data-testid="ct-min-evaluations">
                <span>الحد الأدنى للتقييمات المستقلة<small>{minEvaluationsAr(extras.min_evaluations)}</small></span>
                <select value={extras.min_evaluations} disabled={busy}
                  onChange={(e) => saveExtra({ min_evaluations: Number(e.target.value) }, `الحد الأدنى للتقييمات: ${minEvaluationsAr(Number(e.target.value))}`)}>
                  {Array.from({ length: MIN_EVALUATIONS_MAX + 1 }, (_, n) => <option key={n} value={n}>{n === 0 ? 'بلا حد' : n}</option>)}
                </select>
              </label>
            </>
          )}
        </div>
      )}
    </section>
  );
}

// ── اطلاع الفريق على مبادرات الدفعة: مطفأ أو مفعّل، وسبب المنع مكان الفعل ──
function TeamSight({ c, canWrite, busy, onEnable }) {
  const no = enableBlockedAr(c);
  return (
    <section aria-labelledby="ct-sight" data-testid="ct-team-enable">
      <h2 id="ct-sight">اطلاع الفريق على المبادرات</h2>
      <p className="tm-val">{c.team_enabled ? 'مفعّل' : 'مطفأ'}</p>
      <p className="stg-m">{c.team_enabled ? 'يطّلع الفريق على مبادرات الدفعة، ويقرّر القائد والنائب المعتمد وحدهما.' : 'يرى كل خبير من يقرّر لهم وحدهم.'}</p>
      {no ? <p className="stg-m" data-testid="ct-enable-closed">{no}</p>
        : canWrite && <button type="button" className="stg-act" disabled={busy} aria-label={c.team_enabled ? 'إطفاء اطلاع فريق الدفعة' : 'تفعيل اطلاع فريق الدفعة'} onClick={() => onEnable(!c.team_enabled)}>{c.team_enabled ? 'أطفئه' : 'فعّله'}</button>}
    </section>
  );
}

// ── تبويب «الفريق» ──
function TeamTab({ cohortId, canWrite, onChanged, initialAdding = null, tabs, onGroups }) {
  const { toast, confirm, prompt } = useUI();
  const [roleBusy, setRoleBusy] = useState(false);
  const [d, setD] = useState(null);
  const [adding, setAdding] = useState(canWrite ? initialAdding : null);
  // قراءتان متتاليتان بعد حفظين: الأخيرة طلبًا هي المعتمدة ولو سبقتها الأخرى وصولًا
  const seq = useRef(0);
  const load = useCallback(async () => {
    const mine = ++seq.current;
    const r = await L('admin.cohort-team', { cohort_id: cohortId });
    if (mine === seq.current) setD(r);
  }, [cohortId]);
  useEffect(() => { load(); }, [load]);
  if (!d) return <Sheet tabs={tabs} tab="team"><Spinner /></Sheet>;
  if (!d.success) return <Sheet tabs={tabs} tab="team"><p className="tm-err" role="alert">{d.message || 'تعذّرت قراءة الفريق'} <button type="button" className="stg-act" onClick={load}>حاول مرة أخرى</button></p></Sheet>;
  const advisor = d.rows.find((r) => r.advisor);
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

  const c = d.cohort;
  const say = teamSay(d);
  const gaps = c.is_default ? [] : teamGaps(d.coverage);
  const can = canWrite && !c.is_default;
  // الذهبي لما ينقص حقًا: لا مستشار، أو مستشار لا يتولى أحدًا وفي الدفعة من بقي بلا مستشار
  const short = !advisor || (coverLanes(d).some((l) => l.bare) && !advisor.serves_here);
  const side = !c.is_default && (c.approval?.ready || ('team_enabled' in c && c.roles_ready !== false)) && (
    <>
      <ApprovalPolicy d={d} cohortId={cohortId} canWrite={canWrite} onSaved={() => { onChanged(); load(); }} />
      {'team_enabled' in c && c.roles_ready !== false && <TeamSight c={c} canWrite={canWrite} busy={roleBusy} onEnable={enable} />}
    </>
  );
  return (
    <Sheet tabs={tabs} tab="team" side={side} sideLabel="قرارات الفريق">
      <Lead {...say}>{can && <button type="button" className={short && c.status !== 'closed' ? 'stg-go' : 'stg-act'} onClick={() => setAdding({ scope: 'advisor' })}>{advisor ? 'غيّر المستشار' : 'عيّن مستشارًا'}</button>}</Lead>
      {teamNotice(c) && <p className="stg-m" role="status" data-testid="ct-team-notice">{teamNotice(c)}</p>}
      <Coverage d={d} onGroups={can && onGroups} />
      {gaps.length > 0 && <div role="status"><ul className="tm-notes">{gaps.map((g) => <li key={g.key}><span>{g.text}</span>{can && <button type="button" className="stg-act" onClick={onGroups}>{g.act}</button>}</li>)}</ul></div>}
      {(!c.is_default || d.rows.length > 0) && <section className="stg-sec" aria-labelledby="ct-team">
        <div className="stg-h"><h2 id="ct-team">الفريق <b className="tm-c">{d.rows.length >= d.team_max - 5 ? `${d.rows.length} من ${d.team_max}` : d.rows.length || ''}</b></h2>
          {can && <button type="button" className="stg-act" onClick={() => setAdding({ scope: 'cohort' })}>أضف إلى الفريق</button>}</div>
        {!d.rows.length ? <p className="stg-m">لا فريق لهذه الدفعة بعد.{can && ' أضف خبراءها هنا، أو ادعُ شخصًا جديدًا ببريده.'} يُعرض الفريق على مشاركي الدفعة أولًا حين يطلبون خبيرًا.</p> : (
          <ul className="tm-rows">{d.rows.map((r) => <Member key={r.expert_id} r={r} d={d} canWrite={canWrite} busy={roleBusy} onRole={setRole} onApprove={approveDeputy} onRemove={remove} onNoAdvisor={noAdvisor} />)}</ul>
        )}
      </section>}
      {adding && <AddMember d={d} preset={adding} onDone={done} onCancel={() => setAdding(null)} />}
    </Sheet>
  );
}

// المجموعات تبويبًا في ملف الدفعة: لا نافذة تُغلق حين تتعذر أول قراءة، فيُقال ذلك مع زر الإعادة بدل مؤشر تحميل لا ينتهي.
// وبعد أن قُرئت (saved) يكفي التنبيه وتبقى المجموعات ظاهرة
function InlineGroups({ onChanged, tabs, ...p }) {
  const [failed, setFailed] = useState(false);
  const saved = useRef(false);
  if (failed) return <Sheet tabs={tabs} tab="groups"><p className="tm-err" role="alert">تعذّرت قراءة المجموعات <button type="button" className="stg-act" onClick={() => setFailed(false)}>أعد المحاولة</button></p></Sheet>;
  return <GroupsPanel {...p} inPage tabs={tabs} onChanged={() => { saved.current = true; onChanged(); }} onFail={() => { if (!saved.current) setFailed(true); }} />;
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
    setDirty(false); refocus.current = true; setTabNow(k);
  };
  // ورقة كل تبويب تحمل شريط التبويبات فيُبنى معها: التركيز يعود إلى التبويب المختار بعد التبديل
  const refocus = useRef(false);
  const tabs = useRef([]);
  useEffect(() => { if (refocus.current) { refocus.current = false; tabs.current[TABS.findIndex(([k]) => k === tab)]?.focus(); } }, [tab]);
  const changed = useRef(false);
  const told = useRef(onChange);
  told.current = onChange;
  const onChanged = useCallback(() => { changed.current = true; told.current?.(); }, []);
  // نمط عمل لم يُحفظ في تبويب المجموعات: Esc والنقر خارجها و«إغلاق» يسألون قبله
  const close = useGuardedClose(dirty, () => onClose(changed.current), { back: !inline });
  useEscape(close, !inline);
  const keyNav = (e, i) => {
    // الأسهم بين التبويبات (اتجاه من اليمين لليسار: السهم الأيسر للتالي)
    const step = e.key === 'ArrowLeft' ? 1 : e.key === 'ArrowRight' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    setTab(TABS[(i + step + TABS.length) % TABS.length][0]);
  };
  const list = (
    <div className="tm-tabs" role="tablist" aria-label="أقسام الدفعة">
      {TABS.map(([k, t], i) => (
        <button key={k} ref={(el) => { tabs.current[i] = el; }} type="button" role="tab" id={`ct-tab-${k}`} aria-selected={tab === k} aria-controls={`ct-panel-${k}`}
          tabIndex={tab === k ? 0 : -1} onClick={() => setTab(k)} onKeyDown={(e) => keyNav(e, i)}>{t}</button>
      ))}
    </div>
  );
  // رأس الدفعة المفتوحة يحمل فعله الذهبي في هذا التبويب (CohortPage)، فلا ذهبي ثانيًا تحته
  const quiet = inline && !!cohort.is_default;
  const body = tab === 'team'
    ? <TeamTab cohortId={cohort.id} canWrite={canWrite} onChanged={onChanged} initialAdding={initialAdding} tabs={list} onGroups={() => setTab('groups')} />
    : tab === 'panel' ? <CohortPanel cohort={cohort} quiet={quiet} canWrite={canWrite} onChanged={onChanged} tabs={list} />
    : inline ? <InlineGroups cohort={cohort} quiet={quiet} canWrite={canWrite} onDirty={setDirty} onChanged={onChanged} tabs={list} />
    : <GroupsPanel cohort={cohort} canWrite={canWrite} onDirty={setDirty} onChanged={onChanged} onFail={() => onClose(changed.current)} tabs={list} />;
  if (inline) return <div data-testid="cohort-team">{body}</div>;
  return (
    <div className="mid-ov dy-ov" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="tm-dlg" role="dialog" aria-modal="true" aria-label={`الفريق والمجموعات: ${cohort.name}`}>
        <header><div><h2>{cohort.name}</h2><p>الفريق والمجموعات، {periodAr(cohort)}</p></div>
          <button type="button" className="tm-x" aria-label="إغلاق" onClick={close}>✕</button></header>
        {body}
        <footer><button type="button" className="stg-act" onClick={close}>إغلاق</button></footer>
      </div>
    </div>
  );
}
