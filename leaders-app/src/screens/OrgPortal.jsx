// ════════════════════════════════════════════════════════════════
// بوابة منسق الجهة (/org): الدخول برمز البريد، ثم لوحة الجهة للاطلاع
// ════════════════════════════════════════════════════════════════
// كل ما يظهر يأتي من الخادم مصفّى بصلاحيات المنسق؛ لا تعديل هنا.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import SusCard from '../SusCard.jsx';
import OtherDoors from '../Doors.jsx';
import AccountSwitch from '../AccountSwitch.jsx';
import JourneyMap from '../../../shared/ui/JourneyMap.jsx';
import { coordCall, coordSession, setCoordExpired } from '../api.js';
import { ORG_VALUE_AR, orgValueLineAr } from '../../../supabase/functions/leaders-api/doc-loop.js';
import { askSignOut } from '../SignOutDialog.jsx';
import { restoreFocus, useKeepFocus } from '../keep-focus.js';
import { HeaderActions } from '../TopBar.jsx';
import { filterRows, sortRows, stageOf, stageOptions, isStale, NOT_STARTED, PRE_BASELINE, STALE, STALE_DAYS } from '../coord.js';
import { LEVELS, RESEND_SECONDS } from '../labels.js';
import { ErrorBox, JourneySkeleton, POPUP_BLOCKED } from '../ui.jsx';
import { downloadDoneAr, downloadErrorAr, isIOS } from '../../../src/lib/brand/download-errors.js';
import Captcha from '../Captcha.jsx';
import { captchaGate } from '../captcha.js';
import PortalConsent, { RatersAwaiting } from '../PortalConsent.jsx';

import { countAr, ORG_CARD_DRAFT_AR, ORG_LATE_AR, ORG_REMIND_AR, CONTACT_EMAIL, fmtNum, fmtPct, FULLY_COMPLETE_AR, FUNNEL, DIM_AR, expertRoleAr, INITIATIVE_STATS_AR, STAFF_MESSAGES_TEXT, DOC_OPEN_FAILED_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { stageCountRows } from '../../../supabase/functions/leaders-api/capstone-stage.js';
import { READY_AR, waitingAr } from '../../../supabase/functions/leaders-api/capstone-views.js';
import { readinessShown } from '../../../supabase/functions/leaders-api/doc-summary.js';
import MessageCenter from './MessageCenter.jsx';
import ParticipantsDownload from '../ParticipantsDownload.jsx';
import CoordCohorts from './CoordCohorts.jsx';
import JourneyLedgerList from '../../../shared/ui/JourneyLedgerList.jsx';
import { JOURNEY_SCOPE_AR as JS_AR } from '../../../supabase/functions/leaders-api/labels.js';

// تفضيلات بريد المنسق وحدها (صندوقه لاحقًا، قرار المالك 6): coord.mail-prefs يقرأ بلا muted ويحفظ معها
const COORD_PREFS = { list: 'coord.mail-prefs', prefs: 'coord.mail-prefs' };
import { skipGroups, SKIP_REASON_AR, SKIP_REASONS } from '../../../supabase/functions/leaders-api/export-plan.js';
import { codeDigits, coordSeesAllStates } from '../../../supabase/functions/leaders-api/logic.js';
import EmailInput from '../../../shared/ui/EmailInput.jsx';
const VIA = { link: 'رابط الجهة', domain: 'موقع الجهة', admin: 'أضافته الإدارة', none: 'غير محدد' };
const DIMS = [['milestone', 'Milestone'], ['impact', 'Impact'], ['leadership', 'Leadership']];
const lvl = (k) => LEVELS.find((l) => l.key === k)?.title || '·';
const fmt = (d) => (d ? new Date(d).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { year: 'numeric', month: 'short', day: 'numeric' }) : '·');

function SignIn({ onIn, initialError, initialEmail = '' }) {
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [step, setStep] = useState('email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError || '');
  const ref = useRef(null);
  // والتركيز يعود إلى الحقل بعد رمز خاطئ (org-10): كان يُعطَّل أثناء الطلب فيذهب التركيز إلى الصفحة وتنغلق لوحة المفاتيح
  useEffect(() => { if (step === 'code' && !busy) ref.current?.focus(); }, [step, busy]);
  // إعادة إرسال الرمز من خطوته بمهلة دخول المشارك نفسها (RESEND_SECONDS)، والخادم يحد الطلبات في الساعة
  const [wait, setWait] = useState(0);
  useEffect(() => {
    if (!wait) return undefined;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const [captchaKey, setCaptchaKey] = useState(null);
  const start = async (e, captcha) => {
    e?.preventDefault();
    setBusy(true); setError('');
    const r = await coordCall('coord.auth-start', { email, captcha });
    setBusy(false);
    if (r.code === 'captcha') { const g = captchaGate(r, captcha); setCaptchaKey(g.box); return setError(g.error); }
    setCaptchaKey(null);
    if (!r.success) return setError(r.message);
    setStep('code'); setCode(''); setWait(RESEND_SECONDS);
  };
  const verify = async (v) => {
    setBusy(true); setError('');
    const r = await coordCall('coord.auth-verify', { email, code: v });
    setBusy(false);
    if (r.success) onIn(r); else { setError(r.message); setCode(''); }
  };

  return (
    <div className="auth-wrap">
      <div className="auth card stack">
        {step === 'email' ? (
          <form className="stack" onSubmit={start}>
            <div>
              <p className="eyebrow">لوحة الجهة · برنامج القادة</p>
              <h1>دخول منسق الجهة</h1>
              <p className="muted">أدخل البريد المسجّل لدى Milestone Impact، ونرسل لك رمز دخول. لا كلمات مرور.</p>
            </div>
            <label className="field"><span>البريد الإلكتروني</span>
              <EmailInput className="input ltr" type="email" inputMode="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@org.sa" />
            </label>
            {error && <div className="alert err">{error}</div>}
            {captchaKey && <Captcha key={captchaKey.n} siteKey={captchaKey.site} onToken={(t) => start(null, t)} />}
            <button className="btn block" disabled={busy || !email}>{busy ? 'لحظة…' : 'أرسل الرمز'}</button>
            <OtherDoors here="org" />
          </form>
        ) : (
          <div className="stack">
            <div>
              <p className="eyebrow">تحقّق من بريدك</p>
              <h1>أدخل رمز الدخول</h1>
              <p className="muted">إن كان <b className="ltr">{email}</b> مسجّلًا منسقًا لجهة، وصله رمز من 6 أرقام ورابط دخول.</p>
            </div>
            <input ref={ref} className="input code-input" inputMode="numeric" autoComplete="one-time-code" aria-label="رمز التحقق" placeholder="••••••"
              value={code} disabled={busy} onChange={(e) => { const d = codeDigits(e.target.value); setCode(d); if (d.length === 6) verify(d); }} />
            {error && <div className="alert err">{error}</div>}
            {captchaKey && <Captcha key={captchaKey.n} siteKey={captchaKey.site} onToken={(t) => start(null, t)} />}
            <div className="row between small">
              <button type="button" className="link" onClick={() => { setStep('email'); setError(''); }}>تغيير البريد</button>
              {wait ? <span className="muted">إعادة الإرسال بعد {wait} ثانية</span>
                : <button type="button" className="link" onClick={() => start()} disabled={busy}>أعد إرسال الرمز</button>}
            </div>
            <p className="muted small">لم يصل؟ تفقّد مجلد الرسائل غير المرغوبة.</p>
          </div>
        )}
      </div>
    </div>
  );
}

// نسبة الشريط: المجموع الغائب أو الأقل من أكبر قيمة لا يملأ الأشرطة (فحص الهاتف 2026-11-30)
export function barPct(n, total, values = []) {
  const max = Math.max(Number(total) || 0, ...values.map((v) => Number(v) || 0));
  return max > 0 ? Math.min(100, ((Number(n) || 0) / max) * 100) : 0;
}

function Bars({ obj, label = (k) => k, total }) {
  const list = Object.entries(obj || {}).sort((a, b) => b[1] - a[1]).slice(0, 8);
  if (!list.length) return <p className="small muted">لا بيانات بعد.</p>;
  return <div className="op-bars">{list.map(([k, n]) => (
    <div key={k} className="op-bar"><span>{label(k)}</span><i><b style={{ width: `${barPct(n, total, list.map((x) => x[1]))}%` }} /></i><em>{n}</em></div>
  ))}</div>;
}

// أثر الجهة: القياس المبدئي مقابل البعدي كما يحسبه الخادم، دون أي حساب هنا

// سجل مبادرات الدفعة: مشاريع تخرج مشاركي الجهة. الوثيقة كاملة بعد اعتمادها
const SCOPE_AR = { project: 'مشروع', program: 'برنامج', portfolio: 'محفظة' };
const HEALTH_CHIP = { green: 'ok', amber: 'warn', red: 'bad', stale: 'warn', pending: '', closed: 'ok' };
const pctOf = (v) => (v == null ? '·' : fmtPct(v));
// إحصائيات المبادرات (قرار المالك 2026-12-09، إذن initiative_stats): أرقام مجمّعة من الخادم وحده (orgInitiativeStats)، بلا أسماء ولا محتوى،
// وتظهر ولو بلا «القائمة». المراحل بأعدادها وتفصيل «البطاقة»، و«معتمدة» مقابل «مكتملة بكل بنودها»، ونطاقات جاهزية التقديم لمن لم يقدّم
export function InitiativeStats({ s }) {
  if (!s) return null;
  const rows = stageCountRows(s.by_stage, s.card_states);
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <section className="card" aria-labelledby="op-stats-h" data-testid="org-initiative-stats">
      <h3 id="op-stats-h" tabIndex={-1}>{INITIATIVE_STATS_AR.title}</h3>
      <p className="small muted">{INITIATIVE_STATS_AR.note}</p>
      <div className="tr-kpis">
        <div><b>{s.total}</b><small>{INITIATIVE_STATS_AR.total}</small></div>
        <div><b>{s.approved}</b><small>{INITIATIVE_STATS_AR.approved}</small></div>
        <div data-testid="org-stats-complete"><b>{s.complete}</b><small>{INITIATIVE_STATS_AR.complete}</small></div>
      </div>
      <ol className="small op-stats-stages" aria-label="المراحل">
        {rows.map((r) => (
          <li key={r.key} data-stage={r.key}>
            <span>{r.label} <b>{r.n}</b>{r.sub ? <small className="muted"> ({r.sub})</small> : null}</span>
            <span className="bar" aria-hidden="true"><i style={{ width: `${Math.round((r.n / max) * 100)}%` }} /></span>
          </li>
        ))}
      </ol>
      {s.ready_bands && <p className="small"><b>{INITIATIVE_STATS_AR.bands}:</b> {Object.entries(READY_AR).map(([k, l]) => `${l}: ${s.ready_bands[k] ?? 0}`).join(' · ')}
        {s.avg_readiness != null ? ` · ${INITIATIVE_STATS_AR.avg} ${fmtPct(s.avg_readiness)}` : null}</p>}
      {/* دون الحد تُكتم النطاقات والمتوسط معًا في الخادم (initiativeStatsOf)، ويبقى سطر يقول ذلك */}
      {!s.ready_bands && s.avg_suppressed && <p className="small muted" data-testid="org-stats-suppressed"><b>{INITIATIVE_STATS_AR.bands}:</b> {INITIATIVE_STATS_AR.suppressed(s.min_cohort || 5)}</p>}
    </section>
  );
}

function Initiatives({ list, outcomes, perms = {} }) {
  const [msg, setMsg] = useState('');
  const [done, setDone] = useState('');
  const [busy, setBusy] = useState('');
  const [late, setLate] = useState(false);
  if (!list.length) return null;
  // عند من تقف المبادرة ومنذ متى (المرحلة 2 من صفحة الجهة): الطرف والأيام والمهلة من الخادم، بحساب قائمة الإدارة نفسه
  const lateN = list.filter((x) => x.waiting?.over).length;
  const rows = late && lateN ? list.filter((x) => x.waiting?.over) : list;
  const approved = list.filter((x) => x.status === 'approved');
  const cost = approved.reduce((a, x) => a + (x.cost || 0), 0);
  const open = async (x) => {
    const win = window.open('', '_blank');
    try {
      const r = await coordCall('coord.capstone', { participant_id: x.participant_id });
      if (!r.success) { win?.close(); return setMsg(r.message); }
      // قارئ من الجهة: الوثيقة المؤسسية، أو «قيد الإعداد» قبل اكتمالها؛ لا ملحق ما ينقص ولا ختم مسودة
      // وبوسم حالتها من المصدر الواحد (stage-stamp.js) لما لم يُعتمد، قرار المالك 2026-12-02
      const [{ writeDocument }, { renderInitiative }, { stampByStage }] = await Promise.all([import('../../../src/lib/brand/doc.js'), import('../../../src/lib/brand/institutional.js'), import('../../../src/lib/brand/stage-stamp.js')]);
      const { meta, body } = stampByStage(renderInitiative(r.doc, 'external'), r.stage);
      if (!writeDocument(win, meta, body)) setMsg(POPUP_BLOCKED);
    } catch (e) {
      // تعذر التحميل أو البناء: لا تبقى نافذة فارغة، ورسالة عربية للمنسق
      console.error(e); win?.close(); setMsg(DOC_OPEN_FAILED_AR);
    }
  };
  // التحميل بصلاحية التصدير، بوسم الحالة، وبلا وسم بإذن «تحميل بلا وسم» وحده. الخادم يفحص الصلاحيتين ويسجل كل طلب
  // رسائل التحميل بنمط المشارك (المرحلة 5): الخطأ بسببه، والنجاح ظاهر، وiOS بنافذة تُفتح مع النقرة
  const download = async (x, clean = false, btn = null) => {
    const ios = isIOS();
    const win = ios ? window.open('', '_blank') : null;
    setBusy(`${x.participant_id}:${clean ? 'clean' : 'pdf'}`); setMsg(''); setDone('');
    try {
      const r = await coordCall('coord.doc-export', { participant_id: x.participant_id, clean });
      if (!r.success) { win?.close(); setBusy(''); backTo(btn); return setMsg(r.message); }
      const [{ finalDocument, EXPORT_PRESETS }, { downloadBest }, { stampByStage }] = await Promise.all([import('../../../src/lib/brand/institutional.js'), import('../../../src/lib/brand/pdf.js'), import('../../../src/lib/brand/stage-stamp.js')]);
      const out = stampByStage(finalDocument(r.doc, clean ? { ...EXPORT_PRESETS.send, qr: false } : EXPORT_PRESETS.send), r.stage, { clean });
      const how = await downloadBest(out.meta, out.body, { server: r.pdf, win });
      setDone(downloadDoneAr(how, !!r.pdf, ios));
    } catch (e) {
      console.error(e);
      win?.close();
      setMsg(downloadErrorAr(e));
    }
    setBusy('');
    backTo(btn);
  };
  // الزر يُعطَّل أثناء التجهيز فيسقط التركيز: يعود إليه بعد أن ينتهي
  const backTo = (btn) => setTimeout(() => restoreFocus(btn), 0);
  // اسم المبادرة، أو صاحبها حين تكون البطاقة مسودة لم تُرسل (draft_hidden)
  const nameOf = (x) => x.initiative || x.full_name || ORG_CARD_DRAFT_AR;
  const readable = (x) => !!x.participant_id && (x.status === 'approved' || perms.initiatives === true);
  return (
    <section className="card op-table" aria-labelledby="op-init-h">
      <h3 id="op-init-h" tabIndex={-1}>سجل مبادرات الجهة</h3>
      <p className="small muted">مبادرات مشاركيك: مبادرات حقيقية في جهتك{perms.initiatives ? '، بكل حالاتها لتتابع أين وصل كل مشارك' : ''}. {approved.length} معتمدة{cost ? ` بتكلفة تقديرية ${fmtNum(Math.round(cost))} ريال` : ''}.</p>
      {outcomes?.approved > 0 && (
        <div className="tr-kpis">
          <div><b>{outcomes.reporting}</b><small>من {outcomes.approved} تتابع تنفيذها</small></div>
          <div><b>{pctOf(outcomes.on_time)}</b><small>معالم في موعدها</small></div>
          <div><b>{pctOf(outcomes.realization)}</b><small>تحقق المنافع المقيسة</small></div>
          <div><b>{outcomes.verified}</b><small>مراجعة أثر أكّدها الرعاة</small></div>
        </div>
      )}
      {/* قيمة الجهة بعملة صاحب القرار (تقرير خبراء الوثيقة، المرحلة 5): تقدير متحفظ مما أكّده الرعاة وحده، وحالات النجاح */}
      {orgValueLineAr(outcomes) && <p className="small" data-testid="org-value"><b>{ORG_VALUE_AR.title}:</b> {orgValueLineAr(outcomes)} <span className="muted">{ORG_VALUE_AR.note}</span></p>}
      {outcomes?.success_cases?.length > 0 && (
        <details data-testid="org-success">
          <summary className="small">{ORG_VALUE_AR.success} ({outcomes.success_cases.length})</summary>
          <p className="small muted">{ORG_VALUE_AR.successNote}</p>
          <ol className="small">{outcomes.success_cases.map((x, i) => <li key={i}>{x.title || 'مبادرة'}{x.realization != null ? ` · تحقق المنافع ${pctOf(x.realization)}` : ''}{x.value != null ? ` · ${fmtNum(x.value)} ريال` : ''}</li>)}</ol>
        </details>
      )}
      {(!perms.initiatives || !perms.export) && <p className="small muted op-grant">{!perms.export ? 'تحميل وثائق المبادرات يتيحه فريق البرنامج عند الحاجة.' : 'وثائق المبادرات قبل اعتمادها يتيحها فريق البرنامج عند الحاجة.'}</p>}
      {lateN > 0 && <p className="small" data-testid="org-late"><span className="chip warn">{ORG_LATE_AR(lateN)}</span>{' '}
        <label><input type="checkbox" checked={late} onChange={(e) => setLate(e.target.checked)} data-testid="org-late-only" /> المتأخرة وحدها</label></p>}
      {msg && <div className="alert err" role="alert" ref={(n) => n?.scrollIntoView?.({ block: 'nearest' })}>{msg}</div>}
      {done && <div className="alert ok">{done}</div>}
      {/* على الجوال بطاقة لكل مبادرة بنمط قائمة المشاركين نفسه (org-8): كان الجدول يُمرَّر أفقيًا وزر الوثيقة خارج الشاشة */}
      <div className="op-scroll"><table className="op-people op-inits">
        <caption className="sr-only">سجل مبادرات الجهة</caption>
        <thead><tr><th scope="col">المبادرة</th><th scope="col">القائد</th><th scope="col">النوع</th><th scope="col">الحالة</th><th scope="col">عند من</th><th scope="col">التنفيذ</th><th scope="col">الوثيقة</th></tr></thead>
        <tbody>{rows.map((x, i) => (
          <tr key={x.participant_id || x.initiative || i}>
            <td className="op-name">{x.initiative ? <b>{x.initiative}</b> : <span className="muted" data-testid="org-card-draft">{ORG_CARD_DRAFT_AR}</span>}{x.objective && <small className="muted" style={{ display: "block" }}>{x.objective}</small>}</td>
            <td data-label="القائد">{x.full_name || <span className="muted">·</span>}</td><td data-label="النوع">{SCOPE_AR[x.scope] || '·'}</td>
            <td data-label="الحالة">{x.stage ? <span className={`chip ${x.stage.tone}`} data-testid="org-stage">{x.stage.label}</span> : x.status_title}{x.stage?.appeal_label ? <> <span className="chip warn">{x.stage.appeal_label}</span></> : null}{x.fully_complete ? <> <span className="chip ok" data-testid="org-complete">{FULLY_COMPLETE_AR}</span></> : null}{readinessShown(x.status) && x.readiness != null ? ` · ${fmtPct(x.readiness)}` : ''}</td>
            <td data-label="عند من" data-testid="org-waiting">{x.waiting ? <span className={x.waiting.over ? 'chip warn' : 'small'}>{waitingAr(x.waiting)}{x.waiting.over ? ' · متأخرة' : ''}</span> : <span className="muted">·</span>}</td>
            {/* التنفيذ وتحقق المنافع والتكلفة في خلية واحدة: لا تُملأ إلا للمعتمدة، وكانت ثلاثة أعمدة تخرج أزرار الصف من البطاقة */}
            <td data-label="التنفيذ" className="op-run">{x.tracking || x.cost != null ? <>
              {x.tracking && <span className={`chip ${HEALTH_CHIP[x.tracking.health] || ''}`}>{x.tracking.health_title}</span>}
              {x.tracking && <small>تحقق المنافع {pctOf(x.tracking.benefits.realization)}</small>}
              {x.cost != null && <small>التكلفة {fmtNum(Math.round(x.cost))} ريال</small>}
            </> : <span className="muted">·</span>}</td>
            <td className="op-wide op-acts" data-label="الوثيقة">{readable(x) ? <div className="op-act-row">
              <button type="button" className="btn ghost sm" aria-label={`الوثيقة: ${nameOf(x)}`} onClick={() => open(x)}>الوثيقة</button>
              {perms.export && <button type="button" className="btn sm" disabled={!!busy} data-testid="org-pdf" aria-label={`${x.stage?.download || 'تحميل'}: ${nameOf(x)}`} onClick={(e) => download(x, false, e.currentTarget)}>{busy === `${x.participant_id}:pdf` ? 'لحظة…' : (x.stage?.download || 'تحميل')}</button>}
              {perms.export && perms.clean_download && <button type="button" className="btn ghost sm" disabled={!!busy} data-testid="org-clean" aria-label={`تحميل بلا وسم: ${nameOf(x)}`} onClick={(e) => download(x, true, e.currentTarget)}>{busy === `${x.participant_id}:clean` ? 'لحظة…' : 'تحميل بلا وسم'}</button>}
            </div> : <span className="small muted">{x.participant_id ? 'تتاح بعد الاعتماد' : '·'}</span>}</td>
          </tr>
        ))}</tbody>
      </table></div>
    </section>
  );
}
// تصور الوثائق 2026-11-29 (قرار المالك): المنسق يصدّر وثائق مشاركي جهته في الدفعة بكل حالاتها للمتابعة والتقارير.
// الخادم يحصر جهته ويسجل كل طلب (coord.cohort-export ثم coord.doc-export)، وغير المعتمدة بنسخة الإرسال المختومة «للاطلاع»،
// والتشغيل والدمج والـZIP والبيان من buildVolume المشترك مع لوحة الإدارة.
// وغير المعتمدة بإذن «المبادرات» وحده (قرار المالك 2026-12-02، coordSeesAllStates): بدونه المعتمدة وحدها بلا خيار «الكل»، كما يحصرها الخادم
export function OrgExport({ cohorts, perms = {} }) {
  const allStates = coordSeesAllStates(perms);
  const [at, setAt] = useState(cohorts[0]?.cohort_id || '');
  const [include, setInclude] = useState(allStates ? 'all' : 'approved');
  const [d, setD] = useState(null);
  const [zip, setZip] = useState(true);
  const [run, setRun] = useState(null);
  const ac = useRef(null);
  // عند الفتح العد المسبق وحده (count_only): الأعداد والمستثنون بلا صفوف ولا سطر cohort_export، فلا يُسجَّل تصدير لم يقع.
  // الصفوف وسطرها بطلب التصدير نفسه عند ضغط «تصدير»
  useEffect(() => { if (!at) return; setD(null); coordCall('coord.cohort-export', { cohort_id: at, include, count_only: true }).then(setD); }, [at, include]);
  useEffect(() => () => ac.current?.abort(), []);
  // زر «تصدير» و«إيقاف» يتبادلان مكانهما: التركيز على موضع التشغيل ونتيجته
  const [runBox, keepRun] = useKeepFocus([!!run, run?.report]);
  const c = d?.counts || {};
  const n = d?.success ? (c.approved || 0) + (c.preview || 0) : 0;
  const start = async () => {
    ac.current = new AbortController();
    keepRun();
    setRun({ done: 0, total: n });
    try {
      const x = await coordCall('coord.cohort-export', { cohort_id: at, include });
      if (!x?.success) { setRun({ report: x?.message || 'تعذر التصدير' }); return; }
      const rows = x.rows || [];
      setRun({ done: 0, total: rows.length });
      const B = await import('../../../src/lib/brand/cohort-export.js');
      const r = await B.buildVolume({ cohort: x.cohort, rows, volume: { n: 1, of: 1 }, signal: ac.current.signal, zip, onProgress: (p) => setRun((y) => ({ ...y, ...p })),
        fetchDoc: (x) => coordCall('coord.doc-export', { participant_id: x.participant_id }) });
      setRun({ report: r.cancelled ? 'أُوقف التصدير.' : r.failed?.length ? `اكتمل، وتعذرت: ${r.failed.map((f) => f.full_name).join('، ')}` : 'اكتمل التصدير ونُزّل.' });
    } catch (e) { setRun({ report: e?.message || 'تعذر التصدير' }); }
  };
  return (
    <section className="op-dl-group" data-testid="org-export" aria-labelledby="op-xp-h">
      <h4 id="op-xp-h">كل وثائق المبادرات في ملف واحد</h4>
      <p className="small muted">{allStates ? 'وثائق مشاركي جهتك للمتابعة والتقارير، بلا بيانات تواصل. غير المعتمدة مختومة «للاطلاع» في كل صفحة، ورمز التحقق للمعتمدة وحدها.' : 'وثائق مشاركي جهتك المعتمدة للمتابعة والتقارير، بلا بيانات تواصل، ورمز التحقق في كل وثيقة.'}</p>
      <div className="op-dl-fields">
        {cohorts.length > 1 && <label className="small">الدفعة{' '}<select value={at} onChange={(e) => setAt(e.target.value)}>{cohorts.map((m) => <option key={m.cohort_id} value={m.cohort_id}>{m.name}</option>)}</select></label>}
        {allStates && <label className="small">الحالة{' '}<select value={include} onChange={(e) => setInclude(e.target.value)}><option value="all">الكل</option><option value="approved">المعتمدة وحدها</option></select></label>}
      </div>
      {!d ? <p className="small muted">يُحسب العدد…</p> : !d.success ? <div className="alert err">{d.message}</div> : (
        <div data-testid="org-export-count"><p className="small">معتمدة <b>{c.approved || 0}</b> · للاطلاع <b>{c.preview || 0}</b>{c.skipped ? <> · تُستثنى <b>{c.skipped}</b></> : null}</p>
          {d.skipped?.length > 0 && <details className="small op-xp-skip" data-testid="org-export-skipped"><summary>{skipGroups(d.skipped).map(([k, m]) => `${SKIP_REASON_AR[k]} ${m}`).join(' · ')}</summary>
            {skipGroups(d.skipped).map(([k]) => <div key={k}><b>{SKIP_REASON_AR[k]}</b><ul>{d.skipped.filter((x) => (SKIP_REASONS.includes(x?.reason) ? x.reason : 'other') === k).map((x) => <li key={x.participant_id}>{x.full_name || '·'}</li>)}</ul></div>)}
          </details>}</div>
      )}
      {run && !run.report ? (
        <div role="status" aria-live="polite" ref={runBox} tabIndex={-1}><p className="small">{run.merging ? 'يُدمج الكتاب…' : `تُجهز الوثيقة ${Math.min((run.done || 0) + 1, run.total || 1)} من ${run.total || 0}`}</p>
          <progress max={run.total || 1} value={run.done || 0} /> <button type="button" className="link small" onClick={() => { keepRun(); ac.current?.abort(); }}>إيقاف</button></div>
      ) : (
        <div className="op-dl-btns op-xp-run">
          <label className="small op-xp-zip"><input type="checkbox" checked={zip} onChange={(e) => setZip(e.target.checked)} /> ومعه الوثائق منفردة (ZIP وملف بيان)</label>
          <button type="button" className="btn" disabled={!n} onClick={start}>تصدير ({n})</button>
          {run?.report && <span className="small" role="status" ref={runBox} tabIndex={-1}>{run.report}</span>}
        </div>
      )}
    </section>
  );
}
const signed = (x) => (x == null ? '·' : x > 0 ? `+${x}` : `${x}`);
// «فريق البرنامج» (تصور ربط الخبراء بالجهة، قرار المالك 2026-11-11): من يخدم موظفي الجهة في كل دفعة غير مغلقة.
// أسماء وأدوار بلا وسائل تواصل (التواصل عبر إدارة البرنامج)، وأسماء أعضاء المجموعات بصلاحية القائمة. الخادم يصفّي كل ذلك
function ProgramTeam({ team }) {
  if (!team) return null;
  if (!Array.isArray(team)) return <section className="card"><h3>فريق البرنامج</h3><p className="small muted" role="alert">{team.error}</p></section>;
  if (!team.length) return null;
  const roles = (rs) => (rs || []).map(expertRoleAr).join('، ');
  return (
    <section className="card stack op-team" aria-labelledby="op-team-h">
      <h3 id="op-team-h">فريق البرنامج</h3>
      {team.map((t) => (
        <div key={t.cohort.name} className="op-team-cohort">
          {team.length > 1 && <h4>{t.cohort.name}</h4>}
          {t.advisor ? (
            <div className="op-team-adv"><span className="small muted">المستشار الأساسي</span><b>{t.advisor.full_name}</b>
              {t.advisor.title && <small className="muted">{t.advisor.title}</small>}{t.advisor.bio && <p className="small">{t.advisor.bio}</p>}</div>
          ) : <p className="small muted">لم يُعيَّن مستشار أساسي لهذه الدفعة بعد.</p>}
          {t.team.length > 0 && <ul className="op-team-list">{t.team.map((x, i) => (
            <li key={`${x.full_name}-${i}`}><b>{x.full_name}</b> <small className="muted">{[roles(x.roles), x.title, x.groups.length ? x.groups.join('، ') : null].filter(Boolean).join(' · ')}</small></li>
          ))}</ul>}
          {t.groups.length > 0 && (
            <div className="stack">
              <span className="small muted">المجموعات: {t.groups.length} · {countAr(t.participants, 'مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركًا')}</span>
              {t.groups.map((g) => (
                <details key={g.name} className="op-team-group">
                  <summary>{g.name} ({g.count}) · {g.expert || (t.advisor ? 'يتبع المستشار الأساسي' : 'بلا خبير بعد')}</summary>
                  {g.members ? (g.members.length ? <p className="small">{g.members.join('، ')}</p> : <p className="small muted">لا أعضاء بعد.</p>)
                    : <p className="small muted">أسماء الأعضاء لمن يرى قائمة المشاركين.</p>}
                </details>
              ))}
            </div>
          )}
        </div>
      ))}
      <p className="small muted">للتواصل مع الفريق: إدارة البرنامج.</p>
    </section>
  );
}

function ImpactCard({ im, onReport }) {
  if (!im) return null;
  const c = im.counts || {};
  return (
    <section className="card op-impact">
      <div className="row between"><h3>أثر البرنامج على مشاركيك</h3>{onReport && c.paired > 0 && !im.suppressed && <button className="btn sm" onClick={onReport}>تقرير الأثر PDF</button>}</div>
      {/* صيغة لا تتغير بالعدد (7.12 و8.5): «1 أجروا» و«0 أجروا» كانت خطأ في المطابقة */}
      <p className="small muted">القياس المبدئي: {c.baseline || 0} · البعدي: {c.post || 0} · القياسان معًا: {c.paired || 0}</p>
      {im.caution && <div className="alert info small">{im.caution}</div>}
      {im.rows_withheld && <p className="small muted">تظهر نتائج من وافق من مشاركيك بأسمائهم حين لا يبقى غير موافق، أو يبلغ غير الموافقين خمسة على الأقل، فلا تُستنتج نتيجة أحد منهم من المتوسط.</p>}
      {im.suppressed ? <p className="small muted">تظهر المقارنة حين يكمل {im.suppressed} مشاركين على الأقل القياسين، حفاظًا على خصوصيتهم.</p> : c.paired > 0 ? (
        <div className="op-scroll"><table>
          <caption className="sr-only">أثر البرنامج في الجهة: قبل وبعد لكل إطار</caption>
          <thead><tr><th scope="col">الإطار</th><th scope="col">قبل</th><th scope="col">بعد</th><th scope="col">الفرق</th><th scope="col">تحسن موثوق</th></tr></thead>
          <tbody>{DIMS.map(([k, en]) => {
            const x = im.cohort?.[k];
            if (!x) return null;
            return <tr key={k}><td><b lang="en">{en}</b><br /><small className="muted">{DIM_AR[k]}</small></td><td>{x.pre ?? '·'}</td><td>{x.post ?? '·'}</td><td><b>{signed(x.diff)}</b></td><td>{x.reliable_up ?? 0} من {x.n ?? 0}</td></tr>;
          })}</tbody>
        </table></div>
      ) : <p className="small muted">تظهر المقارنة حين يكمل مشاركوك القياس البعدي في نهاية البرنامج.</p>}
    </section>
  );
}

// تقييم 360 للتطوير: ما تراه الجهة مجموع لا فرد (orgTotals في feedback360.js). المتوسطات فوق حد الجهة المضبوط
// في الإعدادات وحده، ولا صف فردي ولو وافق المشارك على اطلاع جهته على مستوياته
function Feedback360Card({ f }) {
  if (!f) return null;
  return (
    <section className="card op-impact" aria-labelledby="op-f360">
      <h3 id="op-f360">تقييم 360 للتطوير</h3>
      <p className="small muted">تقارير مكتملة: {f.reports} · استجابة المقيّمين: {f.response_pct == null ? '—' : fmtPct(f.response_pct)} ({f.submitted} من {f.invited})</p>
      {f.dims ? (
        <div className="op-scroll"><table>
          <caption className="sr-only">متوسط تقييم 360 في الجهة لكل إطار: تقدير المشاركين لأنفسهم وتقدير مقيّميهم</caption>
          <thead><tr><th scope="col">الإطار</th><th scope="col">تقديرهم لأنفسهم</th><th scope="col">تقدير مقيّميهم</th></tr></thead>
          <tbody>{f.dims.map((d) => <tr key={d.dimension}><td><b lang="en">{DIMS.find(([k]) => k === d.dimension)?.[1]}</b><br /><small className="muted">{DIM_AR[d.dimension]}</small></td><td>{d.self ?? '·'}</td><td>{d.all ?? '·'}</td></tr>)}</tbody>
        </table></div>
      ) : <p className="small muted">تظهر المتوسطات حين تكتمل {f.min} تقارير على الأقل، حفاظًا على خصوصية المشاركين ومقيّميهم.</p>}
      <p className="small muted">للتطوير وحده: لا يدخل تقييم أحد ولا شهادته، ولا تظهر للجهة نتيجة فرد.</p>
    </section>
  );
}

// رابط تسجيل موظفي الجهة كما في رسالة دعوة المنسق (org-6)، بنسخ بنقرة. لا يظهر لجهة موقوفة (الخادم لا يرسله)
function JoinLink({ url }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { setCopied(false); }
  };
  return (
    <p className="small" style={{ overflowWrap: 'anywhere' }}><span>رابط تسجيل موظفيكم: </span><a className="ltr" style={{ color: 'inherit' }} href={url} target="_blank" rel="noopener noreferrer">{url}</a>{' '}
      <button type="button" className="btn ghost sm" style={{ color: 'var(--brand-mist)' }} onClick={copy}>{copied ? 'نُسخ' : 'انسخ الرابط'}</button>
      <span className="sr-only" role="status">{copied ? 'نُسخ الرابط' : ''}</span></p>
  );
}

function Dashboard({ me, onLogout }) {
  // ما جاء مع الهوية (preload) يُعرض فورًا، وإعادة التحميل بعد إجراء تطلب اللوحة وحدها (البند 8.1)
  const [d, setD] = useState(me.preload?.dashboard ?? null);
  const [f, setF] = useState({ q: '', stage: '', track: '' });
  const [sort, setSort] = useState('name');
  const [person, setPerson] = useState(null);
  // إغلاق اللوحة يعيد التركيز إلى اسم المشارك الذي فتحها (لوحة المفاتيح وقارئ الشاشة)
  const closePerson = () => { const id = person?.id; setPerson(null); setTimeout(() => document.querySelector(`[data-person="${id}"]`)?.focus?.(), 0); };
  const [msg, setMsg] = useState('');
  // رابط ذيل الملخص الأسبوعي /org?tab=messages&prefs=coord_digest يفتح التفضيلات مباشرة
  const [prefs, setPrefs] = useState(() => { try { return new URLSearchParams(location.search).get('tab') === 'messages'; } catch { return false; } });
  const load = () => { setD(null); coordCall('coord.dashboard').then(setD); };
  // قرار المقيّم لا يغيّر في اللوحة إلا قائمة المنتظرين (تأكيده يرسل دعوته، ورحلة المشارك تتغير حين يُسلّم تقييمه)،
  // فيُزال من القائمة محليًا (org-5 وorg-15): كانت اللوحة كلها تُستبدل بالهيكل وتُعاد رحلة كل مشارك على الخادم،
  // فتقفز الصفحة إلى أعلاها وتضيع رسالة «أُرسلت الدعوة»
  const decideRater = async (b) => {
    const r = await coordCall('coord.rater-confirm', b);
    if (r.success) setD((x) => ({ ...x, raters_pending: (x.raters_pending || []).filter((y) => y.id !== b.id) }));
    return r;
  };
  useEffect(() => { if (!me.preload?.dashboard) load(); }, []);

  const rows = useMemo(() => (d?.success ? sortRows(filterRows(d.participants, f), sort) : []), [d, f, sort]);
  // رابط «مقيّمون ينتظرون تأكيدك» في الملخص الأسبوعي (/org#ra-h، تصور المرحلة 1 البند 5): ينقل إلى القسم حين تُحمَّل اللوحة
  const hasRaters = !!d?.raters_pending?.length;
  useEffect(() => {
    if (!hasRaters || window.location.hash !== '#ra-h') return;
    requestAnimationFrame(() => { const el = document.getElementById('ra-h'); el?.scrollIntoView({ behavior: 'smooth', block: 'start' }); el?.focus({ preventScroll: true }); });
  }, [hasRaters]);
  if (prefs) return <MessageCenter call={coordCall} actions={COORD_PREFS} inbox={false} text={STAFF_MESSAGES_TEXT.coordinator} backLabel="رجوع إلى لوحة الجهة"
    onBack={() => { setPrefs(false); try { history.replaceState(null, '', location.pathname); } catch { /* عنوان بلا تغيير */ } }} />;
  if (!d) return <JourneySkeleton />;
  if (!d.success) return <div className="page narrow"><div className="alert err">{d.message}</div><div className="row" style={{ marginTop: 12 }}><button className="btn sm" onClick={load}>حاول مرة أخرى</button> <button type="button" className="link small" onClick={onLogout}>خروج</button></div></div>;

  const { org, kpis, funnel, permissions: perms } = d;
  // D18: المسار مشتق من المستويات، فلا يظهر إلا مع صلاحية المستويات، والخادم يحصره فيمن وافق من المشاركين.
  // مفتاحه الداخلي لا يُعرض عنوانًا، والمسارات التي تشترك في ملف تعريف واحد تُجمع في شريط واحد
  const tracks = perms.scores ? Object.entries(d.by_track || {}).sort((a, b) => b[1] - a[1]) : [];
  const titleOf = (k) => d.track_titles?.[k] || d.participants.find((p) => p.track === k)?.track_title || 'مسار';
  const trackBars = tracks.reduce((o, [k, n]) => { const t = titleOf(k); o[t] = (o[t] || 0) + n; return o; }, {});
  // مجموعات التنزيل لصلاحيات الحساب، كما يحصرها الخادم (exportPolicy): والمبادرة لمن يرى كل حالاتها (coordSeesAllStates)
  const exportGroups = ['identity', ...(perms.contact ? ['contact'] : []), ...(perms.scores ? ['levels'] : []), 'status', ...(coordSeesAllStates(perms) ? ['initiative'] : [])];
  // محرك الوثائق يُحمَّل عند الطلب فقط. وExcel كله من التنزيل الموحد (ParticipantsDownload) بتصفية الشاشة، فلا مصدّر ثانٍ
  const printReport = async () => {
    const win = window.open('', '_blank');   // تُفتح قبل التحميل حتى لا يحجبها المتصفح
    const [{ writeDocument }, { orgReport }] = await Promise.all([import('../../../src/lib/brand/doc.js'), import('../../../src/lib/brand/reports.js')]);
    const { meta, body } = orgReport({ ...d, participants: rows }, 'coordinator');
    if (!writeDocument(win, meta, body)) setMsg(POPUP_BLOCKED);
  };
  // الانتقال إلى قسم بعينه: على الجوال تبدأ القائمة بعد شاشات من البطاقات (org-7)، فيُمرَّر إليها ويُنقل التركيز
  const goTo = (id) => requestAnimationFrame(() => {
    const el = document.getElementById(id);
    // قفزة أطول من ثلاث شاشات فورية: التمرير الناعم فيها ينتظر أكثر من ثانية
    const far = Math.abs(el?.getBoundingClientRect?.().top || 0) > window.innerHeight * 3;
    el?.scrollIntoView({ behavior: far ? 'auto' : 'smooth', block: 'start' });
    el?.focus({ preventScroll: true });
  });
  const show = (s) => {
    if (s.to) return goTo(s.to);
    setF({ q: '', track: '', stage: s.stage });
    goTo('op-people-h');
  };
  const printImpact = async () => {
    const win = window.open('', '_blank');
    const [{ writeDocument }, { impactReport }] = await Promise.all([import('../../../src/lib/brand/doc.js'), import('../../../src/lib/brand/reports.js')]);
    const { meta, body } = impactReport(d.impact, { org: org.name, audience: 'coordinator', names: perms.scores, outcomes: d.outcomes || null });
    if (!writeDocument(win, meta, body)) setMsg(POPUP_BLOCKED);
  };
  return (
    <div className="page op" style={org.color ? { '--org': org.color } : undefined}>
      <section className="hero op-hero">
        <div className="stack">
          <p className="eyebrow">لوحة الجهة · للاطلاع</p>
          <h1>{org.name}</h1>
          <p className="muted op-intro">أهلًا {me.coordinator.full_name || ''}. لوحة مشاركي جهتك في برنامج القادة، تُحدَّث مع كل نشاط.</p>
          {org.join_url && <JoinLink url={org.join_url} />}
          {msg && <div className="alert err small" role="alert">{msg}</div>}
          {/* المرحلة 2 (تصور سهولة الاستخدام): ما ينتظر المنسق أول ما يراه، فأفعال الرأس الثانوية في «المزيد» ولا تُحذف */}
          <div className="row op-head-acts">
            <details className="op-more">
              <summary className="btn ghost sm" style={{ color: 'var(--brand-mist)' }}>المزيد</summary>
              <div className="row op-more-list">
                {perms.export && <button type="button" className="btn ghost sm" style={{ color: 'var(--brand-mist)' }} onClick={() => goTo('op-dl-h')}>التنزيل والتقارير</button>}
                {perms.list !== false && <button type="button" className="btn ghost sm" style={{ color: 'var(--brand-mist)' }} onClick={() => goTo('op-people-h')}>إلى قائمة المشاركين</button>}
                <button type="button" className="btn ghost sm" style={{ color: 'var(--brand-mist)' }} onClick={() => setPrefs(true)}>{STAFF_MESSAGES_TEXT.coordinator.open}</button>
              </div>
            </details>
            <HeaderActions>
              <AccountSwitch here="org" doors={me.switch_to} doSwitch={(to) => coordCall('coord.switch', { to })} />
              <button className="link small logout" onClick={onLogout}>خروج</button>
            </HeaderActions>
          </div>
        </div>
        {/* D20: الاستهلاك من الرعاية المثبتة لا من عدد المسجلين، ومعه من ينتظر قرار الرعاية */}
        <div className="op-seats"><b>{org.seats ? (kpis.seats_used ?? kpis.total) : kpis.total}</b><small>{org.seats ? `من ${countAr(org.seats, 'مقعد واحد', 'مقعدين', 'مقاعد', 'مقعدًا')}${kpis.seats_waiting ? ` · ${kpis.seats_waiting} بانتظار قرار الرعاية` : ''}` : 'مشارك'}</small>
          {/* حساب الاختبار خارج كل أرقام اللوحة ومقاعدها (forStats)، فيُذكر عدده هنا بصدق ولا يُترك فرقًا بلا تفسير */}
          {kpis.test_accounts > 0 && <small className="op-test">{countAr(kpis.test_accounts, 'حساب اختبار واحد', 'حسابا اختبار', 'حسابات اختبار', 'حساب اختبار')} خارج الإحصاءات</small>}</div>
      </section>
      <RatersAwaiting items={d.raters_pending} onDecide={decideRater} />

      <NeedsYou d={d} onShow={show} canNudge={me.org?.nudges !== false} />
      {/* دفعات الجهة وقائمة تعثرها (المرحلة 5 من تصور لوحة الإدارة): لمن يرى قائمة المشاركين، والخادم يحصرها في جهته */}
      {perms.list !== false && <CoordCohorts />}
      <SusCard call={coordCall} stateAction="coord.sus-state" submitAction="coord.sus-submit" initial={me.preload?.sus} />

      <div className="op-kpis">
        {[['انضموا هذا الأسبوع', kpis.joined_week ?? 0], ['نشطون هذا الأسبوع', kpis.active_week ?? 0], ['اعتُمد مسارهم', kpis.approved ?? 0], ['أنهوا البرنامج', kpis.completed ?? 0], ['متوسط الإنجاز', fmtPct(kpis.avg_progress ?? 0)]]
          .map(([l, n]) => <div key={l} className="card op-kpi"><b>{n}</b><span className="small muted">{l}</span></div>)}
      </div>

      {/* تصور تنظيم لوحة الجهة 2026-12-02: تنقل بين الأقسام، ثم التنزيل والتقارير في مكان واحد، ثم المبادرات والمشاركون، ثم المؤشرات */}
      <nav className="op-nav" aria-label="أقسام اللوحة">
        {perms.list !== false && <button type="button" className="btn ghost sm" onClick={() => goTo('op-people-h')}>المشاركون</button>}
        {d.initiative_stats && <button type="button" className="btn ghost sm" onClick={() => goTo('op-stats-h')}>{INITIATIVE_STATS_AR.title}</button>}
        {d.initiatives?.length > 0 && <button type="button" className="btn ghost sm" onClick={() => goTo('op-init-h')}>المبادرات</button>}
        <button type="button" className="btn ghost sm" onClick={() => goTo('op-dl-h')}>التنزيل والتقارير</button>
        <button type="button" className="btn ghost sm" onClick={() => goTo('op-ind-h')}>المؤشرات</button>
      </nav>

      <section className="card op-dl" aria-labelledby="op-dl-h" data-testid="org-downloads">
        <h3 id="op-dl-h" tabIndex={-1}>التنزيل والتقارير</h3>
        {!perms.export ? <p className="small muted" data-testid="org-dl-grant">التنزيل يتيحه فريق البرنامج لمن يحتاجه من منسقي الجهة.</p> : <>
          {perms.list !== false && <div className="op-dl-group">
            <h4>بيانات المشاركين</h4>
            <div className="op-dl-btns">
            {/* التنزيل الموحد (تصور 2026-12-01، المرحلة 3): جهته وحدها، والتواصل والمستوى بصلاحيتيهما، بلا درجات ولا نهائية. الخادم يحصر ويسجل */}
              <ParticipantsDownload call={(b) => coordCall('coord.participants-export', b)} title={`مشاركو ${org.name}`} file="Organization"
              groups={exportGroups}
              cohorts={(d.export_cohorts || []).map((c) => ({ id: c.cohort_id, name: c.name }))} who={{ kind: 'coordinator', perms }} scopeAll={`${org.name} كاملة`} shown={{ ids: rows.map((p) => p.id), total: d.participants.length }} label="تنزيل البيانات (Excel أو CSV)" className="btn sm" />
              <button type="button" className="btn ghost sm" onClick={printReport}>تقرير الجهة</button>
            </div>
          </div>}
          {d.initiatives?.length > 0 && <div className="op-dl-group">
            <h4>وثائق المبادرات</h4>
            <p className="small muted">وثيقة كل مبادرة تُحمَّل من صفها في «سجل مبادرات الجهة» بوسم حالتها.</p>
            <div className="op-dl-btns"><button type="button" className="btn ghost sm" data-testid="org-dl-initiatives" onClick={() => goTo('op-init-h')}>اذهب إلى وثائق المبادرات</button></div>
          </div>}
          {perms.list !== false && d.initiatives?.length > 0 && d.export_cohorts?.length > 0 && <OrgExport cohorts={d.export_cohorts} perms={perms} />}
        </>}
      </section>

      <InitiativeStats s={d.initiative_stats} />
      <Initiatives list={d.initiatives || []} outcomes={d.outcomes} perms={perms} />

      {perms.list === false ? <section className="card"><h3>المشاركون</h3><p className="muted">صلاحيتك أرقام مجمّعة عن مشاركي جهتك، بلا أسماء ولا صفوف فردية.</p></section> : <section className="card op-table">
        <div className="row between op-tools">
          <h3 id="op-people-h" tabIndex={-1}>المشاركون</h3>
          <div className="row">
            {/* عنوان ظاهر للبحث (8.6)، لا aria-label وحده */}
            <label className="op-search"><span className="small">ابحث</span><input className="input" type="search" placeholder="بالاسم أو المسمى…" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} /></label>
            {/* المرشّح على ما يعرضه عمود «المرحلة» نفسه (org-2)، ومعه خيار يجمع من لم يكمل القياس المبدئي */}
            <select className="input" aria-label="المرحلة" value={f.stage} onChange={(e) => setF({ ...f, stage: e.target.value })}>
              <option value="">كل المراحل</option><option value={NOT_STARTED}>لم يكملوا القياس المبدئي</option>
              {perms.activity && <option value={STALE}>لم يدخلوا منذ {STALE_DAYS} يومًا</option>}
              {stageOptions(d.participants, (d.journey_map?.stages || []).map((s) => s.title)).map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            {tracks.length > 0 && <select className="input" aria-label="المسار" value={f.track} onChange={(e) => setF({ ...f, track: e.target.value })}>
              <option value="">كل المسارات</option>{tracks.map(([k]) => <option key={k} value={k}>{titleOf(k)}</option>)}
            </select>}
            <select className="input" aria-label="الترتيب" value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="name">بالاسم</option><option value="progress">بالإنجاز</option>{perms.activity && <option value="recent">بآخر نشاط</option>}
            </select>
          </div>
        </div>
        <p className="small muted" aria-live="polite">{rows.length} من {kpis.total}</p>
        {/* على الجوال يصير كل مشارك بطاقة (styles.css: .op-people)، فلا جدول يُمرَّر أفقيًا ولا عمود مقصوص */}
        <div className="op-scroll"><table className="op-people">
          {/* عنوان الجدول ورؤوس الأعمدة لقارئ الشاشة (8.6) */}
          <caption className="sr-only">مشاركو {org.name}: {rows.length} من {kpis.total}</caption>
          <thead><tr><th scope="col">الاسم</th>{perms.scores && <th scope="col">المسار</th>}<th scope="col">المرحلة</th><th scope="col">الإنجاز</th>{perms.activity && <th scope="col">آخر دخول</th>}
            {perms.contact && <th scope="col">التواصل</th>}{perms.scores && DIMS.map(([k, en]) => <th key={k} scope="col" lang="en">{en}</th>)}</tr></thead>
          <tbody>{rows.length ? rows.map((p) => (
            <tr key={p.id}>
              <td className="op-name">{perms.activity
                ? <button type="button" className="link op-person" data-testid="org-person" data-person={p.id} aria-label={`تفاصيل رحلة ${p.full_name}`} onClick={() => setPerson(p)}><b>{p.full_name}</b></button>
                : <b>{p.full_name}</b>}<br /><small className="muted">{p.job_title}</small></td>
              {perms.scores && <td data-label="المسار">{p.track_title || <span className="muted">·</span>}{p.track && !p.approved && <small className="muted"> (مبدئي)</small>}</td>}
              <td data-label="المرحلة"><span className="chip">{stageOf(p)}</span>
                {p.tracks?.length > 0 && <small className="muted op-lane"><br />ومسار مستمر: {p.tracks.join('، ')}</small>}</td>
              <td data-label="الإنجاز"><span><span className="op-prog"><i style={{ width: `${p.progress ?? 0}%` }} /></span> {fmtPct(p.progress ?? 0)}</span>
                {p.pass_tally && <small className="muted op-pass"><br />شروط الشهادة {p.pass_tally}</small>}</td>
              {perms.activity && <td data-label="آخر دخول">{fmt(p.last_login_at)}</td>}
              {perms.contact && <td className="ltr op-wide" data-label="التواصل"><small>{p.email}<br />{p.phone}</small></td>}
              {perms.scores && DIMS.map(([k, en]) => <td key={k} className="op-dim" data-label={en}>{lvl(p.levels?.[k])}</td>)}
            </tr>
          )) : <tr><td colSpan={9} className="muted" style={{ textAlign: 'center', padding: 24 }}>{kpis.total ? 'لا نتائج لهذا البحث.' : org.join_url ? 'لم ينضم أحد من جهتك بعد. شارك رابط تسجيل موظفيكم المعروض أعلى اللوحة.' : 'لم ينضم أحد من جهتك بعد. شارك رابط الدعوة الذي أرسلته لك الإدارة.'}</td></tr>}</tbody>
        </table></div>
        {perms.activity && person && <PersonDetail key={person.id} p={person} onClose={closePerson} />}
      </section>}

      <h2 id="op-ind-h" tabIndex={-1} className="op-h2">المؤشرات</h2>
      {/* خريطة الرحلة: مراحل برنامج الجهة وكم يقف عند كل منها (قرار المالك 2026-11-11)، وتحل محل أعمدة القمع الأربعة */}
      {d.journey_map && (d.journey_maps?.length > 1 ? <CohortMaps maps={d.journey_maps} /> : <JourneyMap map={d.journey_map} />)}

      <div className={`op-grid${d.journey_map ? ' two' : ''}`}>
        {!d.journey_map && <section className="card"><h3>مراحل الرحلة</h3><Bars obj={Object.fromEntries(FUNNEL.map(([k, l]) => [l, funnel[k] || 0]))} total={funnel.registered} /></section>}
        <section className="card"><h3>المسارات</h3>
          {tracks.length ? <Bars obj={trackBars} total={kpis.total} />
            : <p className="small muted">{perms.scores ? 'لا مسار ظاهر بعد: يظهر هنا مسار مشاركيك متى تحددت مستوياتهم.' : 'المسار مشتق من مستويات المشارك، فلا يظهر إلا مع صلاحية المستويات.'}</p>}</section>
        <section className="card"><h3>طريقة الانضمام</h3><Bars obj={d.by_via} label={(k) => VIA[k] || k} total={kpis.total} /></section>
      </div>

      <ImpactCard im={d.impact} onReport={perms.export ? printImpact : null} />
      <Feedback360Card f={d.feedback360} />
      <ProgramTeam team={d.program_team} />
      <p className="small muted op-privacy">بيانات المشاركين سرية، ومخصصة لمتابعة برنامج جهتك فقط. للتواصل مع إدارة البرنامج: <a className="link ltr" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>
    </div>
  );
}

// صفحة المشارك التفصيلية للمشرف (المرحلة 3 من صفحة الجهة): رحلته كما يراها هو، مراحل وبنودًا وحالاتها ومواعيدها،
// بلا إجابات ولا ملاحظات ولا ملفات. بإذن «النشاط»، والخادم يتحقق من الإذن والجهة ويسجل كل اطلاع (coord.participant)
const ITEM_AR = { done: 'تم', active: 'جارية', available: 'متاحة', pending: 'لم يتم', locked: 'لم تُفتح بعد' };
const STAGE_TONE = { done: 'ok', active: 'warn' };
export function PersonDetail({ p, onClose }) {
  const [d, setD] = useState(null);
  const box = useRef(null);
  useEffect(() => { coordCall('coord.participant', { participant_id: p.id }).then(setD); }, [p.id]);
  useEffect(() => { box.current?.scrollIntoView?.({ block: 'nearest' }); box.current?.focus?.(); }, []);
  const x = d?.participant;
  return (
    <section ref={box} tabIndex={-1} className="card op-person-detail" data-testid="org-person-detail" aria-labelledby="op-person-h">
      <div className="op-person-head">
        <h3 id="op-person-h">رحلة {p.full_name}</h3>
        <button type="button" className="btn ghost sm" onClick={onClose}>إغلاق</button>
      </div>
      {!d ? <p className="small muted" aria-live="polite">لحظة…</p>
        : !d.success ? <div className="alert err" role="alert">{d.message || 'تعذر عرض التفاصيل'}</div>
        : <>
          <p className="small">الإنجاز {fmtPct(x.progress)}{x.stage ? ` · المرحلة الحالية: ${x.stage}` : stageOf(p) ? ` · ${stageOf(p)}` : ''}{x.milestones?.total ? ` · المعالم ${x.milestones.done} من ${x.milestones.total}${x.milestones.late ? ` (متأخر ${x.milestones.late})` : ''}` : ''}{x.last_login_at ? ` · آخر دخول ${fmt(x.last_login_at)}` : ''}</p>
          <ol className="op-person-stages">{x.stages.map((s) => (
            <li key={s.key}>
              <details open={s.status === 'active'}>
                <summary><b>{s.title}</b> <span className={`chip ${STAGE_TONE[s.status] || ''}`}>{ITEM_AR[s.status] || s.status || '·'}</span>{s.total ? <small className="muted"> · {s.done} من {s.total}</small> : null}{s.window?.to ? <small className="muted"> · حتى {fmt(s.window.to)}</small> : null}</summary>
                <ul className="small">{s.items.map((r, i) => (
                  <li key={i}>{r.title}{!r.required ? <small className="muted"> (اختياري)</small> : null} — <span className={r.status === 'done' ? 'ok' : 'muted'}>{ITEM_AR[r.status] || r.status || '·'}</span>{r.completed_at ? <small className="muted"> · {fmt(r.completed_at)}</small> : null}</li>
                ))}</ul>
              </details>
            </li>
          ))}</ol>
          <PersonLedger pid={p.id} />
          <p className="small muted">رحلة المشارك كما يراها هو، بلا إجاباته ولا ملفاته. يُسجَّل كل اطلاع.</p>
        </>}
    </section>
  );
}

// سجل الرحلة بنطاق المنسق (ملف الرحلة الموحد، المرحلة 5): بطلب صريح لا عند فتح الصفحة، من coord.participant نفسه وبواباته.
// الخادم يرسل الصفة وحدها بلا أسماء ولا ملاحظات ولا روابط، وأبواب المبادرة بإذنها ومفتاح الرؤية (journey-scope.js)
export function PersonLedger({ pid }) {
  const [st, setSt] = useState(null);
  const [box, keep] = useKeepFocus([st]);
  if (!st) return <button type="button" ref={box} className="btn ghost sm" data-testid="op-ledger-open" onClick={() => { keep(); setSt({ loading: true }); coordCall('coord.participant', { participant_id: pid, ledger: true }).then((r) => setSt(r?.success ? { list: r.participant?.ledger || [] } : { err: r?.message || 'تعذر عرض السجل' })); }}>{JS_AR.ledgerShow}</button>;
  if (st.loading) return <p className="small muted" aria-live="polite">{JS_AR.ledgerLoading}</p>;
  if (st.err) return <div className="alert err" role="alert" ref={box} tabIndex={-1}>{st.err}</div>;
  return (
    <>
      <JourneyLedgerList list={st.list} title={JS_AR.ledgerTitle} testId="op-ledger" className="op-ledger" btn={{ on: 'btn sm', off: 'btn ghost sm' }} muted="muted" chip="chip" />
      <button type="button" ref={box} className="btn ghost sm" onClick={() => { keep(); setSt(null); }}>{JS_AR.ledgerHide}</button>
    </>
  );
}

// ما يحتاج تدخل المنسق، أول اللوحة: كانت متفرقة في الرأس والجدول فتُعرض ولا توجّه. يُعدّ مما وصل اللوحة فعلًا
// (بحسب صلاحياته)، ولا يظهر القسم إن لم يكن فيه شيء. «متوقف» من آخر دخول، فلا يُحسب إلا لمن له صلاحية النشاط.
// show: ما يعرضهم بنقرة (org-7): بطاقة المقيّمين، أو مرشّح القائمة الذي يحصرهم
// خريطة لكل دفعة حالية للجهة (تصور المرحلة 4، م5): محوّل بأسماء الدفعات وأعدادها، والافتراضية أكبرها عددًا (أولى ما يرسله الخادم)
export function CohortMaps({ maps }) {
  const [at, setAt] = useState(maps[0]?.cohort_id || '');
  const cur = maps.find((m) => m.cohort_id === at) || maps[0];
  return (
    <>
      <label className="small op-cohort-pick">الدفعة{' '}
        <select value={cur.cohort_id || ''} onChange={(e) => setAt(e.target.value)}>
          {maps.map((m) => <option key={m.cohort_id} value={m.cohort_id}>{`${m.name} (${m.members})`}</option>)}
        </select>
      </label>
      <JourneyMap map={cur.map} />
    </>
  );
}

export function needsYou(d, now = Date.now()) {
  const ps = d.permissions?.list === false ? [] : (d.participants || []);
  const out = [];
  const raters = (d.raters_pending || []).length;
  // بطاقة التأكيد تُعرض قبل هذا القسم، فالتلميح «أعلاه» (org-7)
  if (raters) out.push({ key: 'raters', n: raters, text: 'مقيّمون بانتظار تأكيدك', label: countAr(raters, 'مقيّم واحد ينتظر تأكيدك', 'مقيّمان ينتظران تأكيدك', 'مقيّمين ينتظرون تأكيدك', 'مقيّمًا ينتظرون تأكيدك'), hint: 'في بطاقة التأكيد أعلى هذا القسم', show: { to: 'ra-h' } });
  if (d.kpis?.seats_waiting) out.push({ key: 'seats', n: d.kpis.seats_waiting, text: 'مشاركون بانتظار قرار الرعاية', label: countAr(d.kpis.seats_waiting, 'مشارك واحد بانتظار قرار الرعاية', 'مشاركان بانتظار قرار الرعاية', 'مشاركين بانتظار قرار الرعاية', 'مشاركًا بانتظار قرار الرعاية'), hint: 'بلغ العقد مقاعده؛ تواصل مع إدارة البرنامج لإضافة مقاعد', contact: true });
  const notStarted = ps.filter((p) => PRE_BASELINE.includes(p.status)).length;
  if (notStarted) out.push({ key: 'baseline', n: notStarted, text: 'سجّلوا ولم يكملوا القياس المبدئي', label: countAr(notStarted, 'مشارك واحد سجّل ولم يكمل القياس المبدئي', 'مشاركان سجّلا ولم يكملا القياس المبدئي', 'مشاركين سجّلوا ولم يكملوا القياس المبدئي', 'مشاركًا سجّلوا ولم يكملوا القياس المبدئي'), show: { stage: NOT_STARTED }, nudge: 'baseline' });
  if (d.permissions?.activity) {
    const stale = ps.filter((p) => isStale(p, now)).length;
    if (stale) out.push({ key: 'stale', n: stale, text: `لم يدخلوا منذ ${STALE_DAYS} يومًا`, label: countAr(stale, `مشارك واحد لم يدخل منذ ${STALE_DAYS} يومًا`, `مشاركان لم يدخلا منذ ${STALE_DAYS} يومًا`, `مشاركين لم يدخلوا منذ ${STALE_DAYS} يومًا`, `مشاركًا لم يدخلوا منذ ${STALE_DAYS} يومًا`), show: { stage: STALE }, nudge: 'stale' });
  }
  return out;
}
// «ذكّرهم» للمنسق (التذكير الموحد P4، 2026-11-16): معاينة بأعداد كل مرحلة بلا أسماء ولا نص، ثم إرسال بتوقيع الجهة.
// الخادم يختار من يُذكَّر ويبني النص ويطبّق الحد المشترك مع الإدارة والمرشد، وحد الجهة اليومي (nudges.ts)
const SKIP_AR = { recent: 'ذُكِّروا قريبًا', approval: 'ينتظرون اعتماد الإدارة', locked: 'مرحلتهم بانتظار ما ليس بأيديهم', nothing: 'لا خطوة مطلوبة منهم', no_email: 'بلا بريد', finished: 'أتموا الرحلة', out: 'خارج البرنامج', demo: 'حسابات تجريبية' };
const skipText = (sk) => Object.entries(sk || {}).map(([k, n]) => `${n} ${SKIP_AR[k] || k}`).join('، ');
function CoordNudge({ group, onClose }) {
  const [p, setP] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  useEffect(() => { coordCall('coord.nudge-preview', { group }).then(setP); }, [group]);
  const [box, keep] = useKeepFocus([done]);
  const send = async () => { keep(); setBusy(true); setDone(await coordCall('coord.nudge', { group })); setBusy(false); };
  return (
    <div className="op-nudge" role="region" aria-label="تذكيرهم">
      {!p ? <p className="muted small">لحظة…</p> : !p.success ? <p className="alert err small" role="alert">{p.message}</p> : done ? (
        <p className="small" role="status" ref={box} tabIndex={-1}>{done.success ? <>{ORG_REMIND_AR.sent(done.sent || 0)}{Object.keys(done.skipped || {}).length ? `، وتُخطّي ${skipText(done.skipped)}` : ''}.</> : done.message}</p>
      ) : (
        <>
          <p className="small">يصل كل واحد بريد يسمّي خطوته التالية في رحلته، ويظهر له أعلى رحلته، {p.signed ? <>موقّعًا «{p.signed}»</> : 'موقّعًا باسم جهتك'}. النص يكتبه البرنامج ولا يُعرض هنا.</p>
          {p.count > 0 ? <ul className="small">{p.stages.map((x) => <li key={x.stage}><b>{x.n}</b> في «{x.stage}»</li>)}</ul> : <p className="muted small">لا أحد منهم يحتاج تذكيرًا الآن.</p>}
          {Object.keys(p.skipped).length > 0 && <p className="muted small">لا يُذكَّر: {skipText(p.skipped)}.</p>}
          <p className="muted small">بقي من حد جهتك اليوم {p.left}، ولا يُذكَّر أحد مرتين خلال {p.gap_days} أيام من أي مرسل.</p>
          <div className="row">
            <button type="button" className="btn sm" disabled={busy || !p.count || !p.left} onClick={send}>{busy ? 'يُرسل…' : ORG_REMIND_AR.send(Math.min(p.count, p.left))}</button>
            <button type="button" className="link small" onClick={onClose}>إلغاء</button>
          </div>
        </>
      )}
    </div>
  );
}

function NeedsYou({ d, onShow, canNudge = false }) {
  const items = needsYou(d);
  const [nudging, setNudging] = useState(null);
  if (!items.length) return null;
  return (
    <section className="card op-todo" aria-labelledby="op-todo-h">
      <h3 id="op-todo-h">يحتاج تدخلك</h3>
      <ul>{items.map((x) => (
        <li key={x.key}>
          <span>{x.label}{x.hint && <small className="muted"> · {x.hint}</small>}</span>
          {x.contact && <a className="btn ghost sm" href={`mailto:${CONTACT_EMAIL}`}>راسل إدارة البرنامج</a>}
          {x.show && <button type="button" className="btn ghost sm" onClick={() => onShow(x.show)}>{x.show.to ? 'انتقل إليها' : 'اعرضهم في القائمة'}</button>}
          {canNudge && x.nudge && <button type="button" className="btn ghost sm" aria-expanded={nudging === x.nudge} onClick={() => setNudging(nudging === x.nudge ? null : x.nudge)}>ذكّرهم</button>}
          {nudging && nudging === x.nudge && <CoordNudge group={x.nudge} onClose={() => setNudging(null)} />}
        </li>
      ))}</ul>
    </section>
  );
}

export default function OrgPortal() {
  const [me, setMe] = useState(null);
  const [boot, setBoot] = useState(true);
  const [error, setError] = useState('');
  const [email, setEmail] = useState('');
  // تعذّر جلب الهوية والجلسة باقية (org-3): يُعرض الخطأ بمرجعه مع إعادة المحاولة، لا شاشة الدخول كأن المنسق خرج.
  // انتهاء الجلسة أو إيقافها يمرّان بـsetCoordExpired إلى شاشة الدخول برسالتهما كما كانا
  const [bootError, setBootError] = useState('');

  const resume = async () => {
    const r = await coordCall('coord.me', { with_dashboard: true });
    if (r.success) setMe(r);
    else if (coordSession.get()) setBootError(r.message);
    return r.success;
  };
  const start = async () => {
    // رابط البريد: /org/verify?e=...&t=...
    if (location.pathname === '/org/verify') {
      const q = new URLSearchParams(location.search);
      history.replaceState(null, '', '/org');
      const r = await coordCall('coord.auth-verify', { email: q.get('e'), link: q.get('t') });
      if (r.success) { coordSession.set(r.token); setMe(r); }
      // رابط مستعمل أو منتهٍ والجلسة في المتصفح نافذة (org-4): تُفتح اللوحة بها، وإلا يُعرض الخطأ وبريد الرابط معبأ لطلب رمز جديد
      else if (!(coordSession.get() && (await resume()))) { setBootError(''); setError(r.message); setEmail(q.get('e') || ''); }
    } else if (coordSession.get()) await resume();
    setBoot(false);
  };
  useEffect(() => {
    setCoordExpired((m) => { setMe(null); setBootError(''); setError(m || ''); });
    start();
  }, []);

  const signedIn = (r) => { coordSession.set(r.token); setMe(r); };
  const logout = async () => { if (await askSignOut('org')) { setMe(null); setBootError(''); } };

  if (boot) return <div className="center-load"><div className="spinner" aria-label="جارٍ التحميل" /></div>;
  if (!me && bootError) return (
    <div className="page narrow stack">
      <ErrorBox message={bootError} onRetry={() => { setBootError(''); setBoot(true); resume().finally(() => setBoot(false)); }} />
      <button type="button" className="link small" onClick={logout}>خروج</button>
    </div>
  );
  if (me?.consent_needed) return <PortalConsent role="coordinator" onAccept={async () => { const r = await coordCall('coord.consent'); if (r.success) setMe((m) => ({ ...m, ...r })); return r; }} />;
  return me ? <Dashboard me={me} onLogout={logout} /> : <SignIn onIn={signedIn} initialError={error} initialEmail={email} />;
}
