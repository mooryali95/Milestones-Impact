// ════════════════════════════════════════════════════════════════
// صفحة الجهة: «رموز الرعاية» يولّدها المدير لكل جهة (sponsor-codes.ts)
// ════════════════════════════════════════════════════════════════
// المشارك يكتب الرمز في شاشة الرسوم «رشّحتك جهة؟» كرمز رابط الجهة. لكل رمز عدد مستخدمين وتاريخ انتهاء اختياريان،
// وإيقافه أو إيقاف الجهة يوقفه فورًا. المقاعد يحكمها حد الجهة نفسه لا الرمز.
// الدفعة هي الوحدة الوحيدة (ترحيل 20261128160000): رابط الجهة والرمز بلا دفعة يُلحقان بدفعة استقبال الجهة (تُنشأ عند أول انضمام)،
// والرمز بدفعة يُلحق بها. ومن امتلأت دفعته أو أُغلقت يبقى في المنصة العامة ويظهر في «قائمة الانتظار» هنا (admin.org-intake).
import React, { useCallback, useEffect, useState } from 'react';
import { APP_URL, date, inviteUrl, L } from '../leaders.js';
import { Empty, LoadError, Spinner, useCopy, useUI } from '../ui.jsx';
import { CODE_STATE_AR, participantMessage, usageAr } from '../../../supabase/functions/leaders-api/sponsor-codes.js';

const CHIP = { active: 'ok', stopped: '', expired: 'warn', exhausted: 'warn' };
const BLANK = { code: '', max_uses: '', expires_at: '', note: '', cohort_id: '' };

export default function SponsorCodes({ org, canWrite }) {
  const { toast } = useUI();
  const copy = useCopy();
  const [d, setD] = useState(null);
  const [form, setForm] = useState(BLANK);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(null);
  // آخر ما أُوقف من هنا: يبقى في سطره ما حدث وطريق عكسه، لا إشعار يمر
  const [stopped, setStopped] = useState(null);
  const [intake, setIntake] = useState(null);
  const load = useCallback(async () => {
    const [codes, ik] = await Promise.all([L('admin.sponsor-codes', { org_id: org.id }), L('admin.org-intake', { org_id: org.id })]);
    setD(codes);
    setIntake(ik?.success ? ik : null);
  }, [org.id]);
  useEffect(() => { load(); }, [load]);

  const create = async (e) => {
    e.preventDefault();
    setBusy(true);
    const { cohort_id, ...rest } = form;
    const r = await L('admin.sponsor-code-create', { org_id: org.id, ...rest, ...(cohort_id ? { cohort_id } : {}) });
    setBusy(false);
    if (!r.success) return toast(r.message, 'error');
    setForm(BLANK);
    toast(`أُنشئ الرمز ${r.code.code.toUpperCase()}`);
    load();
  };
  const toggle = async (c) => {
    const r = await L('admin.sponsor-code-update', { id: c.id, active: !c.active });
    if (!r.success) { toast(r.message, 'error'); return; }
    setStopped(c.active ? c.id : null);
    if (!c.active) toast('فُعّل الرمز');
    load();
  };

  const head = <h2 id="sc-h">رموز الرعاية</h2>;
  if (!d) return <section className="stg-sec" aria-labelledby="sc-h">{head}<Spinner /></section>;
  if (!d.success) return <section className="stg-sec" aria-labelledby="sc-h">{head}<LoadError message={d.message} onRetry={load} /></section>;
  if (d.ready === false) return <section className="stg-sec" aria-labelledby="sc-h">{head}<p className="la-muted">غير مفعّل بعد: يلزم تطبيق ترحيل القاعدة.</p></section>;
  const codes = d.codes || [];
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const ready = !!intake?.ready;
  const cohortName = (id) => (intake?.cohorts || []).find((c) => c.id === id)?.name;
  return (
    <>
    {ready && <IntakeCard org={org} intake={intake} copy={copy} />}
    <section className="stg-sec" aria-labelledby="sc-h">
      {head}
      <p className="stg-m">يكتبه المشارك في شاشة الرسوم «رشّحتك جهة؟» فيُربط بالجهة. لكل رمز عدد مستخدمين وتاريخ انتهاء اختياريان، وبلا تاريخ ينتهي بانتهاء عقد الجهة إن سُجّل. المقاعد يحكمها حد الجهة.</p>
      {codes.length ? (
        <div className="table-wrap"><table className="data-table">
          <thead><tr><th>الرمز</th>{ready && <th>الدفعة</th>}<th>الاستخدام</th><th>الانتهاء</th><th>الحالة</th><th /></tr></thead>
          <tbody>{codes.map((c) => (
            <React.Fragment key={c.id}>
              <tr>
                <td><code className="la-code" dir="ltr">{c.code.toUpperCase()}</code>{c.note && <><br /><small className="la-muted">{c.note}</small></>}</td>
                {ready && <td>{c.cohort_id ? (cohortName(c.cohort_id) || <span className="la-muted">دفعة مغلقة</span>) : <span className="la-muted">دفعة الاستقبال</span>}</td>}
                <td>{c.users?.length ? <button className="la-link" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)}>{usageAr(c)}</button> : usageAr(c)}</td>
                <td>{c.expires_at ? date(c.expires_at) : <span className="la-muted">بلا انتهاء</span>}</td>
                <td><span className={`la-chip ${CHIP[c.state] || ''}`}>{CODE_STATE_AR[c.state] || c.state}</span></td>
                <td><span className="la-row">
                  <button className="stg-act" onClick={() => copy(c.code.toUpperCase(), `نُسخ الرمز ${c.code.toUpperCase()}`)}>نسخ الرمز</button>
                  <button className="stg-act" onClick={() => copy(participantMessage(c.code, APP_URL, org.name), 'نُسخت رسالة المشارك')}>نسخ رسالة للمشارك</button>
                  {canWrite && <button className="stg-act" onClick={() => toggle(c)}>{c.active ? 'إيقاف' : stopped === c.id ? 'أعد تفعيله' : 'تفعيل'}</button>}
                </span>
                {!c.active && stopped === c.id && <p className="stg-late" role="status">أوقفته الآن، لن يقبله أحد بعد الآن</p>}</td>
              </tr>
              {open === c.id && (
                <tr><td colSpan={ready ? 6 : 5}><ul className="la-list">{c.users.map((u) => (
                  <li key={u.participant_id}><b>{u.full_name || '·'}</b> <small className="la-muted" dir="ltr">{u.email}</small> <small className="la-muted">· {date(u.used_at)}</small></li>
                ))}</ul></td></tr>
              )}
            </React.Fragment>
          ))}</tbody>
        </table></div>
      ) : <Empty compact title="لا رموز رعاية بعد" hint="أنشئ رمزًا وأرسله لمرشحي الجهة، أو استعمل رمز رابط الدعوة." />}
      {canWrite && (
        <form className="la-row sc-form" onSubmit={create} aria-label="أنشئ رمز رعاية">
          {/* الحقول كلها اختيارية: بلا رمز يُولَّد، وبلا تاريخ ينتهي بعقد الجهة */}
          <label><span className="of-label">الرمز</span><input dir="ltr" placeholder="اختياري، 8 أحرف فأكثر" maxLength={40} value={form.code} onChange={set('code')} /></label>
          <label><span className="of-label">عدد المستخدمين</span><input type="number" min="1" placeholder="بلا حد" value={form.max_uses} onChange={set('max_uses')} /></label>
          <label><span className="of-label">ينتهي في</span><input type="date" value={form.expires_at} onChange={set('expires_at')} /></label>
          {ready && (
            <label><span className="of-label">الدفعة</span>
              <select value={form.cohort_id} onChange={set('cohort_id')}>
                <option value="">دفعة الاستقبال</option>
                {(intake.cohorts || []).filter((c) => !c.is_intake).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select></label>
          )}
          <label><span className="of-label">ملاحظة</span><input placeholder="اختياري" maxLength={300} value={form.note} onChange={set('note')} /></label>
          <button className="stg-do" disabled={busy}>أنشئ رمزًا</button>
        </form>
      )}
    </section>
    </>
  );
}

// دفعة استقبال الجهة: من ينضم برابطها أو برمز بلا دفعة، وقائمة انتظار من بقي في المنصة العامة. النقل من ملف كل منهم أو معًا من «المشاركون»
function IntakeCard({ org, intake, copy }) {
  const ik = intake.intake;
  const link = org.invite_code && org.status !== 'inactive' ? inviteUrl(org) : null;
  const waiting = intake.waiting || [];
  return (
    <section className="stg-sec" aria-labelledby="ik-h">
      <h2 id="ik-h">دفعة الاستقبال</h2>
      <p className="stg-m">من ينضم برابط الجهة أو برمز بلا دفعة يُلحق بها آليًا. من له دفعة لا يُنقل آليًا، ومن امتلأت دفعته أو أُغلقت يبقى في المنصة العامة ويظهر في قائمة الانتظار أدناه.</p>
      {ik ? (
        <p><b>{ik.name}</b> <small className="la-muted">· {ik.members} عضو · السعة {ik.capacity == null ? 'بلا حد' : ik.capacity}{ik.status === 'closed' ? ' · مغلقة: المنضمون إلى المنصة العامة' : ''}</small></p>
      ) : <p className="la-muted">لم تُنشأ بعد: تُنشأ باسم الجهة على برنامجها عند أول انضمام، مثبتة على أحدث نسخة منه.</p>}
      {link && (
        <p className="la-row"><span>رابط الجهة:</span> <code className="la-code" dir="ltr">{link}</code>
          <button className="stg-act" onClick={() => copy(link, 'نُسخ رابط الجهة')}>نسخ الرابط</button></p>
      )}
      <h3>قائمة الانتظار {waiting.length ? `(${waiting.length})` : ''}</h3>
      {waiting.length ? (
        <ul className="la-list">{waiting.map((w) => (
          <li key={w.participant_id}><a href={`#/leaders/participants/${encodeURIComponent(w.participant_id)}`}><b>{w.full_name || '·'}</b></a> <small className="la-muted" dir="ltr">{w.email}</small> <small className="la-muted">· في {w.cohort}{w.since ? ` منذ ${date(w.since)}` : ''}{w.reason_ar ? ` · ${w.reason_ar}` : ''}</small></li>
        ))}</ul>
      ) : <p className="stg-m">لا أحد ينتظر.</p>}
      {waiting.some((w) => w.state !== 'private') && <p className="small"><a href={`#/leaders/participants?org=${encodeURIComponent(org.id)}&view=org_gap`}>انقلهم معًا من «المشاركون»</a></p>}
    </section>
  );
}
