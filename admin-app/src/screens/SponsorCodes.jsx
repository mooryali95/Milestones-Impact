// ════════════════════════════════════════════════════════════════
// رموز الرعاية ودفعة الاستقبال وقائمة الانتظار: العمود الجانبي في تبويب «الرعاية» (sponsor-codes.ts وadmin.org-intake)
// ════════════════════════════════════════════════════════════════
// المشارك يكتب الرمز في شاشة الرسوم «رشّحتك جهة؟» كرمز رابط الجهة. لكل رمز عدد مستخدمين وتاريخ انتهاء اختياريان، وإيقافه أو
// إيقاف الجهة يوقفه فورًا. المقاعد يحكمها حد الجهة نفسه لا الرمز. رابط الجهة والرمز بلا دفعة يُلحقان بدفعة استقبالها، ومن امتلأت
// دفعته أو أُغلقت يبقى في المنصة العامة ويظهر في «قائمة الانتظار».
import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { APP_URL, date, dateOnly, L } from '../leaders.js';
import { ActionError, LoadError, Spinner, useCopy, useUI } from '../ui.jsx';
import { Dlg } from '../Daily.jsx';
import { codeUse, shortDay, termPlan } from '../org-sponsor-view.js';
import { CODE_STATE_AR, participantMessage } from '../../../supabase/functions/leaders-api/sponsor-codes.js';
import { countAr } from '../../../supabase/functions/leaders-api/labels.js';

const BLANK = { code: '', max_uses: '', expires_at: '', note: '', cohort_id: '' };
const CODE_CAP = 5, WAIT_CAP = 6;
// زر الباقين يختفي بعد ضغطه، فينتقل التركيز إلى أول ما ظهر
const focusFrom = (list, i) => requestAnimationFrame(() => list.current?.children[i]?.querySelector('a, button')?.focus());

export default function SponsorCodes({ org, canWrite }) {
  const { toast } = useUI();
  const copy = useCopy();
  const [d, setD] = useState(null);
  const [form, setForm] = useState(BLANK);
  const [making, setMaking] = useState(false);
  const [open, setOpen] = useState(null);
  const [all, setAll] = useState(false);
  // آخر ما أُوقف من هنا: يبقى في سطره ما حدث وطريق عكسه، لا إشعار يمر
  const [stopped, setStopped] = useState(null);
  const [intake, setIntake] = useState(null);
  const list = useRef(null);
  const turn = useRef(0);
  const load = useCallback(async () => {
    const mine = ++turn.current;
    const [codes, ik] = await Promise.all([L('admin.sponsor-codes', { org_id: org.id }), L('admin.org-intake', { org_id: org.id })]);
    if (mine !== turn.current) return;
    setD(codes || { success: false });
    setIntake(ik || { success: false });
  }, [org.id]);
  useEffect(() => { load(); }, [load]);

  const toggle = async (c) => {
    const r = await L('admin.sponsor-code-update', { id: c.id, active: !c.active });
    if (!r.success) { toast(r.message, 'error'); return; }
    setStopped(c.active ? c.id : null);
    if (!c.active) toast('فُعّل الرمز');
    load();
  };

  const codes = Array.isArray(d?.codes) ? d.codes : null;
  const off = d?.ready === false;
  const ready = !!intake?.success && !!intake.ready;
  const cohortOf = (c) => (c.cohort_id ? (intake?.cohorts || []).find((x) => x.id === c.cohort_id)?.name || 'دفعة مغلقة' : 'دفعة الاستقبال');
  const shown = codes && !all ? codes.slice(0, CODE_CAP) : codes || [];
  return (
    <>
      <section aria-labelledby="sc-h">
        <div className="stg-h">
          <h2 id="sc-h">رموز الرعاية</h2>
          {canWrite && codes && !off && <button type="button" className="stg-act" aria-label="أنشئ رمز رعاية: رمز جديد" onClick={() => setMaking(true)}>رمز جديد</button>}
        </div>
        {!d ? <Spinner /> : !d.success ? <LoadError message={d.message} onRetry={load} /> : off ? <p className="stg-m">غير مفعّل بعد: يلزم تطبيق ترحيل القاعدة.</p>
          : !codes ? <LoadError message="لم تصل قائمة الرموز" onRetry={load} />
            : codes.length ? <ul className="os-codes" role="list" ref={list} aria-label="رموز الجهة">{shown.map((c) => (
              <Code key={c.id} c={c} org={org} cohort={ready ? cohortOf(c) : ''} {...{ copy, canWrite }} stopped={stopped === c.id} open={open === c.id} onOpen={() => setOpen(open === c.id ? null : c.id)} onToggle={() => toggle(c)} />
            ))}</ul> : <p className="stg-m">لا رموز رعاية بعد. أنشئ رمزًا وأرسله لمرشحي الجهة، أو استعمل رابط التسجيل.</p>}
        {codes && codes.length > shown.length && <button type="button" className="stg-act" onClick={() => { setAll(true); focusFrom(list, CODE_CAP); }}>بقية الرموز ({codes.length - shown.length})</button>}
      </section>
      {intake && !intake.success && d?.success && !off && <section className="stg-sec"><h2>دفعة الاستقبال</h2><LoadError message={intake.message} onRetry={load} /></section>}
      {ready && <Intake org={org} intake={intake} />}
      {codes && !off && (
        <details className="os-how"><summary>كيف تعمل الرموز؟</summary>
          <p>يكتب المشارك الرمز في شاشة الرسوم «رشّحتك جهة؟» فيُربط بالجهة. الرمز بلا تاريخ ينتهي بانتهاء عقد الجهة إن سُجّل، والمقاعد يحكمها حد الجهة لا الرمز.</p>
          {ready && <p>من له دفعة لا يُنقل آليًا. ومن امتلأت دفعته أو أُغلقت يبقى في المنصة العامة ويظهر في قائمة الانتظار.</p>}
        </details>
      )}
      {making && <NewCode org={org} form={form} setForm={setForm} cohorts={ready ? (intake.cohorts || []).filter((c) => !c.is_intake) : null} onClose={() => setMaking(false)}
        onDone={(code) => { setMaking(false); setForm(BLANK); toast(`أُنشئ الرمز ${code}`); load(); }} />}
    </>
  );
}

function Code({ c, org, cohort, copy, canWrite, stopped, open, onOpen, onToggle }) {
  const id = useId();
  const code = String(c.code || '').toUpperCase(), use = codeUse(c), live = c.state === 'active';
  const ends = !c.expires_at ? 'بلا انتهاء' : `${c.state === 'expired' ? 'انتهى' : 'ينتهي'} ${date(c.expires_at)}`;
  const say = c.active ? 'أوقفه' : stopped ? 'أعد تفعيله' : 'فعّله';
  // زر واحد بمفتاحه ينتقل من آخر السطر إلى أوله، فلا يسقط التركيز بعد الإيقاف أو التفعيل
  const toggle = canWrite && <button key="t" type="button" className={`stg-act${c.active ? ' quiet' : ''}`} aria-label={`${say}: ${code}`} onClick={onToggle}>{say}</button>;
  const copies = [
    <button key="c" type="button" className={`stg-act${live ? '' : ' quiet'}`} aria-label={`انسخ الرمز: ${code}`} onClick={() => copy(code, `نُسخ الرمز ${code}`)}>انسخ الرمز</button>,
    <button key="m" type="button" className={`stg-act${live ? '' : ' quiet'}`} aria-label={`رسالة للمشارك: انسخها بالرمز ${code}`} onClick={() => copy(participantMessage(c.code, APP_URL, org.name), 'نُسخت رسالة المشارك')}>رسالة للمشارك</button>,
  ];
  return (
    <li className={live ? undefined : 'is-off'}>
      <p className="os-code" dir="ltr">{code}</p>
      <p className="stg-m">
        {!live && c.state !== 'expired' && <>{CODE_STATE_AR[c.state] || CODE_STATE_AR.unknown}، </>}
        {c.users?.length ? <button type="button" className="os-use-n" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={`${use.text}: من استعمل الرمز ${code}`} onClick={onOpen}>{use.text}</button> : use.text}
        {`، ${ends}`}
        {(cohort || c.note) && <span>{[cohort, c.note].filter(Boolean).join('، ')}</span>}
      </p>
      {use.pct != null && live && <div className="os-use" aria-hidden="true" style={{ '--u': `${use.pct}%` }}><i /></div>}
      {open && <ul id={id} className="os-users" aria-label={`من استعمل الرمز ${code}`}>{(c.users || []).map((u) => (
        <li key={u.participant_id}><b>{u.full_name || 'بلا اسم'}</b><small><bdi dir="ltr">{u.email}</bdi>{u.email && u.used_at ? '، ' : ''}{date(u.used_at)}</small></li>
      ))}</ul>}
      <p className="stg-line-acts">{c.active ? [...copies, toggle] : [toggle, ...copies]}</p>
      {!c.active && stopped && <p className="stg-late" role="status">أوقفته الآن، لن يقبله أحد بعد الآن</p>}
    </li>
  );
}

// كل الحقول اختيارية: بلا رمز يُولَّد، وبلا تاريخ ينتهي بعقد الجهة. الرفض يُقال بجوار الزر وما كُتب باقٍ
function NewCode({ org, form, setForm, cohorts, onClose, onDone }) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (e) => { setErr(''); setForm((f) => ({ ...f, [k]: e.target.value })); };
  const t = termPlan(org, null);
  // العقد المنتهي لا يعطي الرمز نهاية، والخادم يرد الإنشاء بلا تاريخ: يُقال قبل المحاولة
  const none = t.state === 'ended' ? 'العقد منتهٍ، فالتاريخ لازم' : t.ends ? `${dateOnly(t.ends)}، نهاية العقد` : 'بلا انتهاء';
  const sub = t.state === 'ended' ? 'حدّد تاريخ انتهاء، فعقد الجهة انتهى. وبقية الحقول اختيارية.' : `كل حقل اختياري. اتركها فارغة فيُولَّد رمز بلا حد، ${t.ends ? 'وينتهي بنهاية العقد' : 'وبلا تاريخ انتهاء'}.`;
  const create = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setErr('');
    const { cohort_id, ...rest } = form;
    const r = await L('admin.sponsor-code-create', { org_id: org.id, ...rest, ...(cohort_id ? { cohort_id } : {}) }).catch((x) => ({ success: false, message: x?.message }));
    setBusy(false);
    if (!r?.success) { setErr(r?.message || 'انقطع الاتصال، حاول مرة أخرى'); return; }
    onDone(String(r.code?.code || '').toUpperCase());
  };
  return (
    <Dlg title="رمز رعاية جديد" sub={sub} onClose={onClose} busy={busy} className="os-new" foot={<>
      <ActionError lead="لم يُنشأ الرمز" message={err} />
      <button type="submit" form={id} className="dy-gold" disabled={busy}>{busy ? 'لحظة…' : 'أنشئ الرمز'}</button>
      <button type="button" className="dy-txt" disabled={busy} onClick={onClose}>إلغاء</button>
    </>}>
      <form id={id} className="os-form" aria-label="أنشئ رمز رعاية" onSubmit={create}>
        <label className="dy-field"><span>الرمز</span><input dir={form.code ? 'auto' : undefined} autoComplete="off" autoCapitalize="characters" placeholder="8 أحرف فأكثر" maxLength={40} value={form.code} onChange={set('code')} /></label>
        {cohorts && (
          <label className="dy-field"><span>الدفعة</span>
            <select value={form.cohort_id} onChange={set('cohort_id')}>
              <option value="">دفعة الاستقبال</option>
              {cohorts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select></label>
        )}
        <label className="dy-field"><span>عدد المستخدمين</span><input type="number" min="1" inputMode="numeric" placeholder="بلا حد" value={form.max_uses} onChange={set('max_uses')} /></label>
        <label className={`dy-field os-date${form.expires_at ? ' has' : ''}`}><span>ينتهي في</span><input type="date" aria-describedby={`${id}-e`} value={form.expires_at} onChange={set('expires_at')} /><small id={`${id}-e`}>{none}</small></label>
        <label className="dy-field os-all"><span>ملاحظة</span><input placeholder="لك وحدك" maxLength={300} value={form.note} onChange={set('note')} /></label>
      </form>
    </Dlg>
  );
}

function Intake({ org, intake }) {
  const [all, setAll] = useState(false);
  const list = useRef(null);
  const ik = intake.intake, waiting = Array.isArray(intake.waiting) ? intake.waiting : null;
  const shown = waiting && !all ? waiting.slice(0, WAIT_CAP) : waiting || [];
  const movable = (waiting || []).filter((w) => w.state !== 'private').length;
  return (<>
    <section className="stg-sec" aria-labelledby="ik-h">
      <h2 id="ik-h">دفعة الاستقبال</h2>
      {ik ? <p>{[ik.name, ik.members != null && (ik.members ? countAr(ik.members, 'عضو واحد', 'عضوان', 'أعضاء', 'عضوًا') : 'بلا أعضاء بعد'), ik.capacity === null ? 'بلا حد' : ik.capacity === undefined ? '' : `سعتها ${ik.capacity}`].filter(Boolean).join('، ')}</p>
        : <p>لم تُنشأ بعد، وتُنشأ باسم الجهة على برنامجها عند أول انضمام.</p>}
      {ik?.status === 'closed' && <p className="stg-late">مغلقة: المنضمون إلى المنصة العامة</p>}
      <p className="stg-m">يدخلها من ينضم برابط تسجيل الجهة أو برمز بلا دفعة</p>
    </section>
    <section className="stg-sec" aria-labelledby="wl-h">
      <h2 id="wl-h">قائمة الانتظار {waiting?.length > 0 && <b className="os-n1">{waiting.length}</b>}</h2>
      {!waiting ? <p className="stg-m">لم تصل القائمة.</p> : waiting.length ? <ul className="os-wait" role="list" ref={list} aria-labelledby="wl-h">{shown.map((w) => (
        <li key={w.participant_id}><a href={`#/leaders/participants/${encodeURIComponent(w.participant_id)}`}>{w.full_name || 'بلا اسم'}</a>
          <small>{[w.reason_ar, w.cohort && `الآن في ${w.cohort}`, w.since && `منذ ${shortDay(w.since)}`].filter(Boolean).join('، ')}</small>
          {w.email && <small><bdi dir="ltr">{w.email}</bdi></small>}</li>
      ))}</ul> : <p className="stg-m">لا أحد ينتظر.</p>}
      <p className="stg-line-acts">
        {waiting && waiting.length > shown.length && <button type="button" className="stg-act quiet" onClick={() => { setAll(true); focusFrom(list, WAIT_CAP); }}>اعرض الباقين ({waiting.length - shown.length})</button>}
        {movable > 0 && <a className="stg-act" href={`#/leaders/participants?org=${encodeURIComponent(org.id)}&view=org_gap`}>{waiting.length === 1 ? 'النقل من «المشاركون»' : 'انقلهم معًا من «المشاركون»'}</a>}
      </p>
    </section>
  </>);
}
