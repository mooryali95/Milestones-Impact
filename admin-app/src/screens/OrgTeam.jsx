// ════════════════════════════════════════════════════════════════
// صفحة الجهة: «الفريق والمجموعات» ملخص لفرق دفعاتها
// ════════════════════════════════════════════════════════════════
// الجهة لا تحمل تكليفًا بنفسها: الدفعة نقطة الربط (التصور v1، الخيار ج). هنا سطر لكل دفعة من دفعاتها،
// ومنه يُفتح «الفريق والمجموعات» للدفعة نفسها، فالتحرير في مكان واحد.
import React, { useCallback, useEffect, useState } from 'react';
import { L } from '../leaders.js';
import { joinAr } from '../team-parts.jsx';
import { Empty, LoadError, Spinner, useUI } from '../ui.jsx';
import { cohortStateAr } from '../methodology.js';
import { coverageBadge, coverageNotes, expertsAr, ORG_DEFAULT_ADVISOR_AR, ORG_DEFAULT_ADVISOR_HELP_AR, ORG_DEFAULT_ADVISOR_NONE_AR, peopleAr, periodAr, roleAr, statusChip } from '../team.js';
import CohortTeam from './CohortTeam.jsx';
import { countAr } from '../../../supabase/functions/leaders-api/count-ar.js';

const LINK_AR = 'الفريق يُربط بالجهة عبر دفعاتها: لكل دفعة مستشارها وفريقها ومجموعاتها. يرى مسؤول الجهة أسماء الفريق وأدواره بلا وسائل تواصل إن مُنح «فريق البرنامج».';
// «المستشار الافتراضي للجهة» (الخيار أ، 2026-12-12): معاينة ما سيتغير في دفعاتها غير المغلقة ثم التأكيد. يُكتب على الدفعات
// التي ليس لها مستشار وحدها، ولا يُستبدل مستشار قائم، وتأخذه دفعاتها الجديدة عند إنشائها. التفريغ يمسح الافتراضي وحده
function OrgAssign({ orgId, d, onDone }) {
  const { toast } = useUI();
  const cur = d.default_advisor?.id || '';
  const [id, setId] = useState(cur);
  const [plan, setPlan] = useState(null);
  const [busy, setBusy] = useState(false);
  const body = { organization_id: orgId, expert_id: id || null };
  const preview = async () => {
    setBusy(true);
    const r = await L('admin.org-assign', { ...body, preview: true });
    setBusy(false);
    if (!r.success) { toast(r.message, 'error'); return; }
    setPlan(r);
  };
  const apply = async () => {
    setBusy(true);
    const r = await L('admin.org-assign', { ...body, confirm: true });
    setBusy(false);
    if (!r.success) { toast(r.message, 'error'); return; }
    toast([r.cleared ? 'أُزيل المستشار الافتراضي للجهة' : 'حُفظ المستشار الافتراضي للجهة',
      r.changed ? `وكُتب على ${countAr(r.changed, 'دفعة واحدة', 'دفعتين', 'دفعات', 'دفعة')} بلا مستشار` : '', r.info].filter(Boolean).join('. '));
    setPlan(null); onDone();
  };
  const changeAr = { set: 'تأخذه (ليس لها مستشار)', keep: 'تبقى على مستشارها' };
  return (
    <div className="ot-assign stack" data-org-assign>
      <div className="la-row">
        <label><span className="of-label">{ORG_DEFAULT_ADVISOR_AR}</span>{' '}
          <select value={id} onChange={(e) => { setId(e.target.value); setPlan(null); }} aria-label={ORG_DEFAULT_ADVISOR_AR}>
            <option value="">{ORG_DEFAULT_ADVISOR_NONE_AR}</option>
            {cur && !(d.experts || []).some((e) => e.id === cur) && <option value={cur}>{d.default_advisor.full_name} (لا يخدم في الرحلة الآن)</option>}
            {(d.experts || []).map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
          </select></label>
        <button className="stg-act" disabled={busy || id === cur} onClick={preview}>اعرض ما سيتغير</button>
      </div>
      {/* القائمة خبراء الرحلة المعتمدون، والمشرف العام منهم (م4): تعيينه مستشارًا مسموح ويُقال بسطر إعلامي */}
      {!(d.experts || []).length && <small className="stg-late" role="status">لا خبير معتمد في الرحلة يحمل دور «مستشار». اعتمد خبيرًا وأضف الدور إلى ملفه من «الخبراء» أولًا.</small>}
      <p className="stg-m">يُكتب على الدفعات التي بلا مستشار، ولا يبدّل مستشارًا عيّنته. الحالي: {d.default_advisor ? d.default_advisor.full_name : ORG_DEFAULT_ADVISOR_NONE_AR}.</p>
      <details className="tm-how"><summary>كيف يعمل؟</summary>
        <p>{ORG_DEFAULT_ADVISOR_HELP_AR}</p>
        {d.fallback?.full_name && <p>المشرف العام ({d.fallback.full_name}) يغطي من بلا مستشار تلقائيًا، ويصح اختياره مستشارًا افتراضيًا للجهة أيضًا.</p>}
        <p>{LINK_AR}</p>
      </details>
      {plan && (
        <>
          <ul className="tm-plan-notes">
            {plan.plan.map((x) => <li key={x.id}>{x.name}: {changeAr[x.change]}{x.change === 'keep' && x.current?.full_name ? ` (${x.current.full_name})` : ''}</li>)}
            {plan.default_change && <li>{plan.expert ? `المستشار الافتراضي للجهة يصير ${plan.expert.full_name}، وتأخذه دفعاتها الجديدة` : 'يُزال المستشار الافتراضي للجهة، ولا يتغير مستشارو دفعاتها'}</li>}
          </ul>
          <div className="la-row"><button className="stg-act" disabled={busy} onClick={apply}>{busy ? 'لحظة…' : 'تأكيد'}</button>
            <button className="stg-act quiet" onClick={() => setPlan(null)}>إلغاء</button></div>
        </>
      )}
    </div>
  );
}

export default function OrgTeam({ orgId, canWrite }) {
  const [d, setD] = useState(null);
  const [open, setOpen] = useState(null);
  const load = useCallback(async () => setD(await L('admin.org-team', { organization_id: orgId })), [orgId]);
  useEffect(() => { load(); }, [load]);
  const head = <h2 id="ot-h">الفريق والمجموعات</h2>;
  if (!d) return <section className="ot" aria-labelledby="ot-h">{head}<Spinner /></section>;
  if (!d.success) return <section className="ot" aria-labelledby="ot-h">{head}<LoadError message={d.message} onRetry={load} /></section>;
  // الجارية والمفتوحة أولًا، والمغلقة مطوية بعدها
  const all = d.cohorts || [];
  const live = all.filter((c) => c.status !== 'closed');
  const closed = all.filter((c) => c.status === 'closed');
  const card = (c) => {
    const notes = coverageNotes(c.coverage);
    const badge = c.status !== 'closed' ? coverageBadge(c.coverage) : null;
    const roles = Object.entries(c.roles || {}).map(([k, n]) => `${roleAr(k)} ${n}`).join('، ');
    const approved = !c.advisor || c.advisor.status === 'active';
    return (
      <div key={c.id} className="ot-cohort">
        <div className="stg-h"><h3>{c.name}</h3><small className="stg-m">{joinAr([cohortStateAr(c), peopleAr(c.coverage.members), periodAr(c)])}</small></div>
        <dl className="stg-dl ot-dl">
          <div><dt>مستشار الدفعة</dt>
          <dd>{c.advisor ? <>{c.advisor.full_name}{!approved && <>، <span className={`is-${statusChip(c.advisor.status)[1]}`}>{statusChip(c.advisor.status)[0]}</span></>}</> : <span className="stg-m">بلا مستشار</span>}</dd></div>
          <div><dt>الفريق</dt>
          <dd>{c.team ? `${expertsAr(c.team)}${roles ? ` (${roles})` : ''}${c.not_approved ? `، منهم ${c.not_approved} لم يُعتمد بعد` : ''}` : <span className="stg-m">لا فريق بعد</span>}</dd></div>
          <div><dt>المجموعات</dt>
          <dd>{c.coverage.groups ? c.coverage.groups : <span className="stg-m">لا مجموعات</span>}</dd></div>
        </dl>
        {/* الناقص يُقال مرة واحدة هنا، ومن بقي بلا أحد بلون التنبيه. والشارة لمن اكتملت تغطيتها */}
        {notes.length > 0 && <ul className="tm-notes">{notes.map((n) => <li key={n} className={n.includes('بلا أحد') ? 'stg-late' : undefined}>{n}</li>)}</ul>}
        {badge && (badge.tone === 'ok' || !notes.length) && <p className={badge.tone === 'ok' ? 'stg-m' : 'tm-warn'} data-coverage={badge.tone}>{badge.text}</p>}
        {/* زر واحد: الدفعة بلا مستشار يفتح فريقها ومنتقي المستشار مفتوح، وغيرها يفتح الفريق */}
        <div className="la-row">{canWrite && badge && badge.tone !== 'ok' && !c.advisor
          ? <button className="stg-act" onClick={() => setOpen({ cohort: c, adding: { scope: 'advisor' } })}>عيّن مستشارًا</button>
          : <button className="stg-act" onClick={() => setOpen({ cohort: c, adding: null })}>افتح فريق الدفعة</button>}</div>
      </div>
    );
  };
  return (
    <section className="ot" aria-labelledby="ot-h">
      {head}
      {canWrite ? <OrgAssign orgId={orgId} d={d} onDone={load} /> : <p className="stg-m">{LINK_AR}</p>}
      {!all.length ? (
        <Empty compact title="لا دفعة للجهة بعد" hint="مشاركو الجهة في الدفعة المفتوحة الآن. أنشئ دفعتها من «البرامج والدفعات» ثم كوّن فريقها هنا." />
      ) : (
        <>
          {live.map(card)}
          {closed.length > 0 && <details className="ot-closed"><summary>الدفعات المغلقة ({closed.length})</summary>{closed.map(card)}</details>}
        </>
      )}
      {open && <CohortTeam cohort={open.cohort} initialAdding={open.adding} canWrite={canWrite} onClose={(changed) => { setOpen(null); if (changed) load(); }} />}
    </section>
  );
}
