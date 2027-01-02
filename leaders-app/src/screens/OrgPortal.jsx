// ════════════════════════════════════════════════════════════════
// بوابة مسؤول الجهة (/org): الدخول برمز البريد، ثم لوحة الجهة بعروضها («نظرة عامة»، «المشاركون»، «المبادرات»، «الأثر والتقارير»)
// ════════════════════════════════════════════════════════════════
// كل ما يظهر يأتي من الخادم مصفّى بصلاحيات المسؤول، ويصل مع فتح اللوحة في طلب واحد (coord.me)؛ ما بعده يطلبه عرضه وحده.
// العرض والدفعة والتصفية في العنوان (org-route.js)، ومبدّل الدفعة واحد يحكم الصفحة كلها (scopeOf في coord.js)
import React, { useEffect, useMemo, useRef, useState } from 'react';
import SusCard from '../SusCard.jsx';
import OtherDoors from '../Doors.jsx';
import AccountSwitch from '../AccountSwitch.jsx';
import JourneyMap from '../../../shared/ui/JourneyMap.jsx';
import { coordCall, coordSession, setCoordExpired } from '../api.js';
import { ORG_VALUE_AR, orgValueLineAr } from '../../../supabase/functions/leaders-api/doc-loop.js';
import { askSignOut } from '../SignOutDialog.jsx';
import { DevicesButton, useDevicesLink } from '../Devices.jsx';
import KeepBox from '../KeepBox.jsx';
import { restoreFocus, useKeepFocus } from '../keep-focus.js';
import { HeaderActions, HeaderIdentity, HeaderLead } from '../TopBar.jsx';
import { useTopbarHeight } from '../topbar-height.js';
import { orgHref, orgViewPatch, ORG_STATES, ORG_VIEWS, useOrgRoute } from '../org-route.js';
import { ViewTabs } from './PortalTabs.jsx';
import { filterRows, scopeOf, sortRows, stageOf, stageOptions, stagesOf, stateOf, stuckById, stuckTotal, NOT_STARTED, STALE, STALE_DAYS } from '../coord.js';
import { LEVELS, RESEND_SECONDS } from '../labels.js';
import { ErrorBox, JourneySkeleton, POPUP_BLOCKED } from '../ui.jsx';
import { downloadDoneAr, downloadErrorAr, isIOS } from '../../../src/lib/brand/download-errors.js';
import Captcha from '../Captcha.jsx';
import { captchaGate } from '../captcha.js';
import PortalConsent, { RatersAwaiting } from '../PortalConsent.jsx';

import { COORD_COHORTS_AR, countAr, ORG_CARD_DRAFT_AR, ORG_CARD_UNNAMED_AR, ORG_LATE_AR, ORG_STUCK_NEXT_AR, ORG_STUCK_REASON_AR, CONTACT_EMAIL, fmtNum, fmtPct, FULLY_COMPLETE_AR, FUNNEL, DIM_AR, expertRoleAr, INITIATIVE_MOVE_AR, INITIATIVE_STATS_AR, STAFF_MESSAGES_TEXT, DOC_OPEN_FAILED_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { PRIOR_ORG_AR } from '../../../supabase/functions/leaders-api/prior-org.js';
import { ORG_VIEW_AR as V } from '../../../supabase/functions/leaders-api/org-view-text.js';
import { stageCountRows } from '../../../supabase/functions/leaders-api/capstone-stage.js';
import { READY_AR, waitingAr } from '../../../supabase/functions/leaders-api/capstone-views.js';
import { readinessShown } from '../../../supabase/functions/leaders-api/doc-summary.js';
import { lazyView } from '../reload-view.js';
import CohortResults, { OrgStuck, RemindOne } from './CoordCohorts.jsx';
import { BeforeAfter, BeforeAfterKey, BriefLines, Dm, ImpactBrief, InitiativesBrief, OrgAsks, StageBoard, useNarrow } from './OrgBoard.jsx';
import { openFolds, Row, RowLink } from '../step.jsx';
import { Moved } from './PhoneRow.jsx';
import '../org-view.css';
import JourneyLedgerList from '../../../shared/ui/JourneyLedgerList.jsx';
import { JOURNEY_SCOPE_AR as JS_AR, PROVISIONAL_MARK_AR } from '../../../supabase/functions/leaders-api/labels.js';

// بريد الجهة ولوحة التنزيل لا يحتاجهما فتح اللوحة، فلكل منهما قطعته
const MessageCenter = lazyView(() => import('./MessageCenter.jsx'));
const OrgLibrary = lazyView(() => import('./OrgLibrary.jsx'));
const ParticipantsDownload = lazyView(() => import('../ParticipantsDownload.jsx'));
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
              <h1>دخول مسؤول الجهة</h1>
              <p className="muted">أدخل البريد المسجّل لدى Milestone Impact، ونرسل لك رمز دخول. لا كلمات مرور.</p>
            </div>
            <label className="field"><span>البريد الإلكتروني</span>
              <EmailInput className="input ltr" type="email" inputMode="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@org.sa" />
            </label>
            <KeepBox />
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
              <p className="muted">إن كان <b className="ltr">{email}</b> مسجّلًا مسؤولًا لجهة، وصله رمز من 6 أرقام ورابط دخول.</p>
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

const peopleUnit = (n) => countAr(n, 'مشارك', 'مشاركان', 'مشاركين', 'مشاركًا').replace(/^\d+ /, '');

// steps: خطوات متتابعة تُعرض بترتيبها لا بأكبرها
function Bars({ obj, label = (k) => k, total, steps = false }) {
  const list = Object.entries(obj || {}).sort((a, b) => (steps ? 0 : b[1] - a[1])).slice(0, 8);
  if (!list.length) return <p className="small muted">لا بيانات بعد.</p>;
  return <div className="op-bars">{list.map(([k, n]) => (
    <div key={k} className="op-bar"><span>{label(k)}</span><i><b style={{ width: `${barPct(n, total, list.map((x) => x[1]))}%` }} /></i><em>{n}</em></div>
  ))}</div>;
}

// أثر الجهة: القياس المبدئي مقابل البعدي كما يحسبه الخادم، دون أي حساب هنا

// سجل مبادرات الدفعة: مشاريع تخرج مشاركي الجهة. الوثيقة كاملة بعد اعتمادها
const P = V.phone;
const SCOPE_AR = { project: 'مشروع', program: 'برنامج', portfolio: 'محفظة' };
const I = V.ini;
const pctOf = (v) => (v == null ? '·' : fmtPct(v));
// إحصائيات المبادرات (قرار المالك 2026-12-09، إذن initiative_stats): أرقام مجمّعة من الخادم وحده (orgInitiativeStats)، بلا أسماء ولا محتوى،
// وتظهر ولو بلا «القائمة». المراحل بأعدادها وتفصيل «البطاقة»، و«معتمدة» مقابل «مكتملة بكل بنودها»، ونطاقات جاهزية التقديم لمن لم يقدّم
// part: الهاتف يعرض الشريط أعلى العرض (bar) وبقية الأرقام في سطر يُفتح (rest)، والحاسوب يعرضهما معًا
export function InitiativeStats({ s, part = null }) {
  if (!s) return null;
  const rows = stageCountRows(s.by_stage, s.card_states);
  const rest = (
    <>
      <div className="op-facts small muted">
        <span>{INITIATIVE_STATS_AR.total} <b>{s.total}</b></span>
        <span data-testid="org-stats-complete">{INITIATIVE_STATS_AR.complete} <b>{s.complete}</b></span>
      </div>
      {s.ready_bands && <p className="small"><b>{INITIATIVE_STATS_AR.bands}:</b> {Object.entries(READY_AR).map(([k, l]) => `${l}: ${s.ready_bands[k] ?? 0}`).join(' · ')}
        {s.avg_readiness != null ? ` · ${INITIATIVE_STATS_AR.avg} ${fmtPct(s.avg_readiness)}` : null}</p>}
      {/* دون الحد تُكتم النطاقات والمتوسط معًا في الخادم (initiativeStatsOf)، ويبقى سطر يقول ذلك */}
      {!s.ready_bands && s.avg_suppressed && <p className="small muted" data-testid="org-stats-suppressed"><b>{INITIATIVE_STATS_AR.bands}:</b> {INITIATIVE_STATS_AR.suppressed(s.min_cohort || 5)}</p>}
    </>
  );
  if (part === 'rest') return rest;
  return (
    <section className="card" aria-labelledby="op-stats-h" data-testid="org-initiative-stats">
      <h2 id="op-stats-h" className="op-h sr-only" tabIndex={-1}>{INITIATIVE_STATS_AR.title}</h2>
      {/* شريط واحد بنسبة كل مرحلة: ما فيه أحد يأخذ عرضه، والمرحلة الخالية يقرؤها قارئ الشاشة وحده */}
      <ol className="small op-stats-stages" aria-label="المراحل">
        {rows.map((r) => (
          <li key={r.key} data-stage={r.key} data-n={r.n} style={{ '--n': r.n }}>
            <span>{r.label} <b>{r.n}</b>{r.sub ? <small className="muted"> ({r.sub})</small> : null}</span>
          </li>
        ))}
      </ol>
      {part !== 'bar' && rest}
    </section>
  );
}

// narrow: الهاتف. كل مبادرة سطر باسمها وصاحبها وحالها، وتفتح على وثيقتها وأرقامها. والمتأخرة أولًا، ثم أسطر ما بقي (children)
function Initiatives({ list, outcomes, perms = {}, narrow = false, children = null }) {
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
  // ومبادرة بدأت في جهة سابقة (prior_org) تصل بلا اسم ولا وثيقة
  const titleOf = (x) => (x.prior_org ? PRIOR_ORG_AR.name : x.draft_hidden ? null : x.initiative) || null;
  const nameOf = (x) => titleOf(x) || x.full_name || ORG_CARD_DRAFT_AR;
  // المبادرة السابقة (archive_id) أرقام فقط: فتحها باسم صاحبها يفتح وثيقته الجارية لا هي
  const readable = (x) => !x.archive_id && !x.prior_org && !!x.participant_id && (x.status === 'approved' || perms.initiatives === true);
  const seg = lateN > 0 && <div className="op-seg" role="group" aria-label={I.status} data-testid="org-late">
    <button type="button" aria-pressed={!late} onClick={() => setLate(false)}>{I.all} <small>{list.length}</small></button>
    <button type="button" aria-pressed={late} title={ORG_LATE_AR(lateN)} onClick={() => setLate(true)} data-testid="org-late-only">{I.late} <small>{lateN}</small></button>
  </div>;
  const grant = (!perms.initiatives || !perms.export) && <p className="small muted op-grant">{!perms.export ? 'تحميل وثائق المبادرات يتيحه فريق البرنامج عند الحاجة.' : 'وثائق المبادرات قبل اعتمادها يتيحها فريق البرنامج عند الحاجة.'}</p>;
  const said = <>{msg && <div className="alert err" role="alert" ref={(n) => n?.scrollIntoView?.({ block: 'nearest' })}>{msg}</div>}{done && <div className="alert ok" ref={(n) => { if (narrow) n?.scrollIntoView?.({ block: 'nearest' }); }}>{done}</div>}</>;
  const docOf = (x) => (readable(x) ? (
    <div className="op-act-row">
      <button type="button" className="btn ghost sm" aria-label={`الوثيقة: ${nameOf(x)}`} onClick={() => open(x)}>{I.doc}</button>
      {perms.export && <button type="button" className="btn sm" disabled={!!busy} data-testid="org-pdf" title={x.stage?.download || I.download} aria-label={`${x.stage?.download || I.download}: ${nameOf(x)}`} onClick={(e) => download(x, false, e.currentTarget)}>{busy === `${x.participant_id}:pdf` ? 'لحظة…' : I.download}</button>}
      {perms.export && perms.clean_download && <button type="button" className="btn ghost sm" disabled={!!busy} data-testid="org-clean" aria-label={`تحميل بلا وسم: ${nameOf(x)}`} onClick={(e) => download(x, true, e.currentTarget)}>{busy === `${x.participant_id}:clean` ? 'لحظة…' : 'تحميل بلا وسم'}</button>}
    </div>
  ) : null);
  const total = cost > 0 && <p className="small muted">{I.costAll(fmtNum(Math.round(cost)))}</p>;
  const after = (
    <>
      {outcomes?.approved > 0 && <dl className="ov-ls op-follow" aria-label={I.follow}>
        <div><dt>{I.reportingL}</dt><dd>{I.reporting(outcomes.reporting, outcomes.approved)}</dd></div>
        <div><dt>{I.onTime}</dt><dd>{pctOf(outcomes.on_time)}</dd></div>
        <div><dt>{I.benefits}</dt><dd>{pctOf(outcomes.realization)}</dd></div>
        <div><dt>{I.verified}</dt><dd>{outcomes.verified}</dd></div>
      </dl>}
      {/* قيمة الجهة بعملة صاحب القرار (تقرير خبراء الوثيقة، المرحلة 5): تقدير متحفظ مما أكّده الرعاة وحده، وحالات النجاح */}
      {orgValueLineAr(outcomes) && <p className="small" data-testid="org-value"><b>{ORG_VALUE_AR.title}:</b> {orgValueLineAr(outcomes)} <span className="muted">{ORG_VALUE_AR.note}</span></p>}
      {outcomes?.success_cases?.length > 0 && (
        <details data-testid="org-success">
          <summary className="small">{ORG_VALUE_AR.success} ({outcomes.success_cases.length})</summary>
          <p className="small muted">{ORG_VALUE_AR.successNote}</p>
          <ol className="small">{outcomes.success_cases.map((x, i) => <li key={i}>{x.title || 'مبادرة'}{x.realization != null ? ` · تحقق المنافع ${pctOf(x.realization)}` : ''}{x.value != null ? ` · ${fmtNum(x.value)} ريال` : ''}</li>)}</ol>
        </details>
      )}
    </>
  );
  if (narrow) {
    const first = [...rows].sort((a, b) => Number(!!b.waiting?.over) - Number(!!a.waiting?.over));
    const facts = (x) => [[P.goal, titleOf(x) && x.objective], [P.scope, !x.prior_org && SCOPE_AR[x.scope]], [P.run, x.tracking && <span className={x.tracking.health === 'red' ? 'op-bad' : undefined}>{x.tracking.health_title}</span>],
      [I.cost, x.cost != null && `${fmtNum(Math.round(x.cost))} ريال`], [I.benefits, x.tracking?.benefits?.realization != null && pctOf(x.tracking.benefits.realization)]].filter(([, v]) => v);
    return (
      <section className="op-reg" aria-labelledby="op-init-h">
        <h2 id="op-init-h" className="sr-only" tabIndex={-1}>سجل مبادرات الجهة</h2>
        {seg}
        {grant}
        {said}
        <div className="stp ov-lines op-folds" data-testid="org-initiatives">
          {first.map((x, i) => (
            <Row key={x.archive_id || x.participant_id || x.initiative || i} h={3} title={titleOf(x) || (x.stage?.key === 'card' ? ORG_CARD_UNNAMED_AR : ORG_CARD_DRAFT_AR)} data-testid="org-initiative"
              value={<>{[x.full_name, x.archive_id && INITIATIVE_MOVE_AR.previousTag].filter(Boolean).map((t) => `${t}، `)}<span data-testid="org-stage">{x.stage?.label || x.status_title}</span>{[x.fully_complete && FULLY_COMPLETE_AR, readinessShown(x.status) && x.readiness != null && fmtPct(x.readiness)].filter(Boolean).map((t) => `، ${t}`)}
                {x.stage?.appeal_label && <b className="op-bad">{x.stage.appeal_label}</b>}
                {x.waiting && <b className={x.waiting.over ? 'op-bad' : undefined} data-testid="org-waiting">{waitingAr(x.waiting)}{x.waiting.over ? `، ${I.lateOne}` : ''}</b>}</>}>
              {readable(x) ? <div className="op-acts">{docOf(x)}</div> : x.participant_id && !x.archive_id && <p className="small muted">{x.prior_org ? PRIOR_ORG_AR.note : 'وثيقتها تتاح بعد الاعتماد.'}</p>}
              <dl className="ov-ls">{facts(x).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            </Row>
          ))}
        </div>
        <div className="stp ov-lines op-folds" data-testid="org-initiatives-more">
          {(outcomes?.approved > 0 || approved.length > 0) && <Row title={I.follow} value={outcomes?.approved > 0 ? `${I.reportingL} ${I.reporting(outcomes.reporting, outcomes.approved)}` : null}>{after}{total}</Row>}
          {children}
        </div>
      </section>
    );
  }
  return (
    <section className="card op-table op-reg" aria-labelledby="op-init-h">
      <div className="ov-hd"><h2 id="op-init-h" className="op-h" tabIndex={-1}>سجل مبادرات الجهة</h2>
        {/* المتأخر عن مهلته مرشّح ظاهر بعدده، لا وسم ومربع اختيار */}
        {seg}</div>
      {grant}
      {said}
      {/* على الجوال كل مبادرة سطران بنمط قائمة المشاركين نفسه (org-8)، فلا يُمرَّر الجدول أفقيًا */}
      <div className="op-scroll"><table className="op-people op-inits">
        <caption className="sr-only">سجل مبادرات الجهة</caption>
        <thead><tr><th scope="col">{I.name}</th><th scope="col">{I.status}</th><th scope="col">{I.cost}</th><th scope="col">{I.benefits}</th><th scope="col"><span className="sr-only">{I.doc}</span></th></tr></thead>
        <tbody>{rows.map((x, i) => (
          <tr key={x.archive_id || x.participant_id || x.initiative || i}>
            {/* الهدف في تلميح العنوان ولقارئ الشاشة، ومتنه في الوثيقة */}
            <td className="op-name">{titleOf(x) ? <b title={x.objective || undefined}>{titleOf(x)}</b> : <b className="muted" data-testid="org-card-draft">{x.stage?.key === 'card' ? ORG_CARD_UNNAMED_AR : ORG_CARD_DRAFT_AR}</b>}{titleOf(x) && x.objective && <span className="sr-only"> {x.objective}</span>}{x.archive_id && <> <span className="chip" data-testid="org-previous">{INITIATIVE_MOVE_AR.previousTag}</span></>}
              <small className="muted">{[x.full_name, !x.prior_org && SCOPE_AR[x.scope]].filter(Boolean).join(' · ') || '·'}</small></td>
            <td data-label={I.status} className="op-st"><span>{x.stage ? <span className={`chip ${x.stage.tone}`} data-testid="org-stage">{x.stage.label}</span> : x.status_title}{x.fully_complete ? <> · <span data-testid="org-complete">{FULLY_COMPLETE_AR}</span></> : null}{readinessShown(x.status) && x.readiness != null ? ` · ${fmtPct(x.readiness)}` : ''}</span>
              {x.stage?.appeal_label ? <small className="op-bad">{x.stage.appeal_label}</small> : null}
              {x.waiting ? <small data-testid="org-waiting" className={x.waiting.over ? 'op-bad' : 'muted'}>{waitingAr(x.waiting)}{x.waiting.over ? `، ${I.lateOne}` : ''}</small> : null}
              {x.tracking && <small className={x.tracking.health === 'red' ? 'op-bad' : 'muted'}>التنفيذ: {x.tracking.health_title}</small>}</td>
            <td data-label={I.cost} className={x.cost != null ? undefined : 'is-none'}>{x.cost != null ? <span>{fmtNum(Math.round(x.cost))} ريال</span> : <span className="muted">{x.prior_org ? '·' : I.noCost}</span>}</td>
            <td data-label={I.benefits} className={x.tracking?.benefits?.realization != null ? undefined : 'is-none'}>{x.tracking?.benefits?.realization != null ? <span><span className="op-prog"><i style={{ width: `${Math.min(100, x.tracking.benefits.realization)}%` }} /></span> {pctOf(x.tracking.benefits.realization)}</span> : <span className="muted">{x.prior_org ? '·' : I.noBenefits}</span>}</td>
            <td className="op-wide op-acts" data-label={I.doc}>{docOf(x) || <span className="small muted">{x.participant_id && !x.archive_id && !x.prior_org ? 'تتاح بعد الاعتماد' : '·'}</span>}</td>
          </tr>
        ))}</tbody>
      </table></div>
      {total}
      {after}
    </section>
  );
}
// تصور الوثائق 2026-11-29 (قرار المالك): المنسق يصدّر وثائق مشاركي جهته في الدفعة بكل حالاتها للمتابعة والتقارير.
// الخادم يحصر جهته ويسجل كل طلب (coord.cohort-export ثم coord.doc-export)، وغير المعتمدة بنسخة الإرسال المختومة «للاطلاع»،
// والتشغيل والدمج والـZIP والبيان من buildVolume المشترك مع لوحة الإدارة.
// وغير المعتمدة بإذن «المبادرات» وحده (قرار المالك 2026-12-02، coordSeesAllStates): بدونه المعتمدة وحدها بلا خيار «الكل»، كما يحصرها الخادم
// النطاق دفعة الصفحة، أو الجهة كلها حين لا دفعة مختارة
export function OrgExport({ cohort = null, perms = {} }) {
  const allStates = coordSeesAllStates(perms);
  const at = cohort?.id || '';
  const target = at ? { cohort_id: at } : { scope: 'organization' };
  const [include, setInclude] = useState(allStates ? 'all' : 'approved');
  const [d, setD] = useState(null);
  const [zip, setZip] = useState(true);
  const [run, setRun] = useState(null);
  const ac = useRef(null);
  // عند الفتح العد المسبق وحده (count_only): الأعداد والمستثنون بلا صفوف ولا سطر cohort_export، فلا يُسجَّل تصدير لم يقع.
  // الصفوف وسطرها بطلب التصدير نفسه عند ضغط «تصدير»
  useEffect(() => { let live = true; setD(null); setRun(null); coordCall('coord.cohort-export', { ...target, include, count_only: true }).then((x) => live && setD(x)); return () => { live = false; ac.current?.abort(); ac.current = null; }; }, [at, include]);
  // زر «تصدير» و«إيقاف» يتبادلان مكانهما: التركيز على موضع التشغيل ونتيجته
  const [runBox, keepRun] = useKeepFocus([!!run, run?.report]);
  const c = d?.counts || {};
  const n = d?.success ? (c.approved || 0) + (c.preview || 0) : 0;
  const start = async () => {
    const my = new AbortController();
    ac.current = my;
    // تغيّر الدفعة أو الحالة أثناء التجهيز يُسقط هذا التشغيل: لا يُكمل ولا يكتب تقدمه ولا رسالته تحت النطاق الجديد
    const put = (x) => { if (ac.current === my) setRun(x); };
    keepRun();
    put({ done: 0, total: n });
    try {
      const x = await coordCall('coord.cohort-export', { ...target, include });
      if (ac.current !== my) return;
      if (!x?.success) { put({ report: x?.message || 'تعذر التصدير' }); return; }
      const rows = x.rows || [];
      put({ done: 0, total: rows.length });
      const B = await import('../../../src/lib/brand/cohort-export.js');
      const r = await B.buildVolume({ cohort: x.cohort || x.organization, rows, volume: { n: 1, of: 1 }, signal: my.signal, zip, onProgress: (p) => put((y) => ({ ...y, ...p })),
        fetchDoc: (x) => coordCall('coord.doc-export', { participant_id: x.participant_id }) });
      put({ report: r.cancelled ? 'أُوقف التصدير.' : r.failed?.length ? `اكتمل، وتعذرت: ${r.failed.map((f) => f.full_name).join('، ')}` : 'اكتمل التصدير ونُزّل.' });
    } catch (e) { put({ report: e?.message || 'تعذر التصدير' }); }
  };
  return (
    <section className="card op-dl" data-testid="org-export" aria-labelledby="op-xp-h">
      <h2 id="op-xp-h" className="op-h" tabIndex={-1}>كل وثائق المبادرات في ملف واحد</h2>
      <p className="small" data-testid="org-export-scope">النطاق: {cohort?.name || V.allCohorts}</p>
      <p className="small muted">{allStates ? 'وثائق مشاركي جهتك للمتابعة والتقارير، بلا بيانات تواصل. غير المعتمدة مختومة «للاطلاع» في كل صفحة، ورمز التحقق للمعتمدة وحدها.' : 'وثائق مشاركي جهتك المعتمدة للمتابعة والتقارير، بلا بيانات تواصل، ورمز التحقق في كل وثيقة.'}</p>
      <div className="op-dl-fields">
        {allStates && <label className="small">الحالة{' '}<select className="input" value={include} onChange={(e) => setInclude(e.target.value)}><option value="all">الكل</option><option value="approved">المعتمدة وحدها</option></select></label>}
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
          <label className="small op-xp-zip op-check"><input type="checkbox" checked={zip} onChange={(e) => setZip(e.target.checked)} /> ومعه الوثائق منفردة (ZIP وملف بيان)</label>
          <button type="button" className="btn" disabled={!n} onClick={start}>تصدير ({n})</button>
          {run?.report && <span className="small" role="status" ref={runBox} tabIndex={-1}>{run.report}</span>}
        </div>
      )}
    </section>
  );
}
// «فريق البرنامج» (تصور ربط الخبراء بالجهة، قرار المالك 2026-11-11): من يخدم موظفي الجهة في كل دفعة غير مغلقة.
// أسماء وأدوار بلا وسائل تواصل (التواصل عبر إدارة البرنامج)، وأسماء أعضاء المجموعات بصلاحية القائمة. الخادم يصفّي كل ذلك
function ProgramTeam({ team }) {
  if (!team) return null;
  if (!Array.isArray(team)) return <section className="card"><h2 className="op-h">{P.team}</h2><p className="small muted" role="alert">{team.error}</p></section>;
  if (!team.length) return null;
  const roles = (rs) => (rs || []).map(expertRoleAr).join('، ');
  return (
    <section className="card stack op-team" aria-labelledby="op-team-h">
      <h2 id="op-team-h" className="op-h" tabIndex={-1}>{P.team}</h2>
      {team.map((t) => (
        <div key={t.cohort.name} className="op-team-cohort">
          {team.length > 1 && <h3>{t.cohort.name}</h3>}
          {t.advisor ? (
            <div className="op-team-adv"><span className="small muted">مستشار الدفعة</span><b>{t.advisor.full_name}</b>
              {t.advisor.title && <small className="muted">{t.advisor.title}</small>}{t.advisor.bio && <p className="small">{t.advisor.bio}</p>}</div>
          ) : <p className="small muted">لم يُعيَّن مستشار لهذه الدفعة بعد.</p>}
          {t.team.length > 0 && <ul className="op-team-list">{t.team.map((x, i) => (
            <li key={`${x.full_name}-${i}`}><b>{x.full_name}</b> <small className="muted">{[roles(x.roles), x.title, x.groups.length ? x.groups.join('، ') : null].filter(Boolean).join(' · ')}</small></li>
          ))}</ul>}
          {t.groups.length > 0 && (
            <div className="stack">
              <span className="small muted">المجموعات: {t.groups.length} · {countAr(t.participants, 'مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركًا')}</span>
              {t.groups.map((g) => (
                <details key={g.name} className="op-team-group">
                  <summary>{g.name} ({g.count}) · {g.expert || (t.advisor ? 'يتبع مستشار الدفعة' : 'بلا خبير بعد')}</summary>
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

const Whole = ({ on }) => (on ? <p className="small"><span className="chip">{V.whole}</span></p> : null);
function ImpactCard({ im, whole }) {
  if (!im) return null;
  const c = im.counts || {};
  return (
    <section className="card op-impact">
      <div className="ov-hd"><h2 className="op-h">{V.imp.title}</h2>{!im.suppressed && c.paired > 0 && <BeforeAfterKey />}</div>
      <Whole on={whole} />
      {im.caution && <div className="alert info small">{im.caution}</div>}
      {im.rows_withheld && <p className="small muted">تظهر نتائج من وافق من مشاركيك بأسمائهم حين لا يبقى غير موافق، أو يبلغ غير الموافقين خمسة على الأقل، فلا تُستنتج نتيجة أحد منهم من المتوسط.</p>}
      {im.suppressed ? <p className="small muted">تظهر المقارنة حين يكمل {im.suppressed} مشاركين على الأقل القياسين، حفاظًا على خصوصيتهم.</p> : c.paired > 0 ? (
        <BeforeAfter cohort={im.cohort} full label={V.impactTable} />
      ) : <p className="small muted">تظهر المقارنة حين يكمل مشاركوك القياس البعدي في نهاية البرنامج.</p>}
      {/* صيغة لا تتغير بالعدد (7.12 و8.5): «1 أجروا» و«0 أجروا» كانت خطأ في المطابقة */}
      <p className="small muted">القياس المبدئي: {c.baseline || 0} · البعدي: {c.post || 0} · القياسان معًا: {c.paired || 0}</p>
    </section>
  );
}

// تقييم 360 للتطوير: ما تراه الجهة مجموع لا فرد (orgTotals في feedback360.js). المتوسطات فوق حد الجهة المضبوط
// في الإعدادات وحده وبعدد الأشخاص، وتُحدَّث بتقارير جديدة من خمسة أشخاص، ولا صف فردي ولو وافق المشارك على اطلاع جهته على مستوياته
function Feedback360Card({ f, whole }) {
  if (!f) return null;
  return (
    <section className="card op-impact" aria-labelledby="op-f360">
      <h2 id="op-f360" className="op-h" tabIndex={-1}>{P.f360}</h2>
      <Whole on={whole} />
      <p className="small muted">تقارير مكتملة: {f.reports}{f.response_pct != null && ` · استجابة المقيّمين: ${fmtPct(f.response_pct)} (${f.submitted} من ${f.invited})`}</p>
      {f.dims ? (
        <div className="op-scroll" role="region" tabIndex={0} aria-label={V.f360Table}><table>
          <caption className="sr-only">متوسط تقييم 360 في الجهة لكل إطار: تقدير المشاركين لأنفسهم وتقدير مقيّميهم</caption>
          <thead><tr><th scope="col">الإطار</th><th scope="col">تقديرهم لأنفسهم</th><th scope="col">تقدير مقيّميهم</th></tr></thead>
          <tbody>{f.dims.map((d) => <tr key={d.dimension}><td><b lang="en">{DIMS.find(([k]) => k === d.dimension)?.[1]}</b><br /><small className="muted">{DIM_AR[d.dimension]}</small></td><td>{d.self ?? '·'}</td><td>{d.all ?? '·'}</td></tr>)}</tbody>
        </table></div>
      ) : f.people >= f.min ? <p className="small muted">تظهر المتوسطات بعد تقارير جديدة كافية، حفاظًا على خصوصية المشاركين ومقيّميهم.</p>
        : <p className="small muted">تظهر المتوسطات حين تكتمل تقارير {countAr(f.min, 'مشارك واحد', 'مشاركَين', 'مشاركين', 'مشاركًا')} على الأقل، حفاظًا على خصوصية المشاركين ومقيّميهم.</p>}
      <p className="small muted">{f.dims && 'تُحدَّث المتوسطات بتقارير جديدة من خمسة مشاركين، فقد لا تشمل أحدثها. '}للتطوير وحده: لا يدخل تقييم أحد ولا شهادته، ولا تظهر للجهة نتيجة فرد.</p>
    </section>
  );
}

// رابط تسجيل موظفي الجهة كما في رسالة دعوة المنسق (org-6)، بنسخ بنقرة. لا يظهر لجهة موقوفة (الخادم لا يرسله)
function JoinLink({ url, big = false, gold = false }) {
  const [state, setState] = useState('');
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setState('copied'); setTimeout(() => setState(''), 2500); } catch { setState('copyFailed'); }
  };
  return (
    <div className={`op-join${big ? ' is-big' : ''}`}>
      <span className="small">{V.linkLabel}</span>
      <a className="ltr" href={url} target="_blank" rel="noopener noreferrer">{url}</a>
      <button type="button" className={big ? `btn${gold ? ' gold' : ''}` : 'btn sm xpp-head-btn'} onClick={copy}>{state === 'copied' ? V.copied : V.copy}</button>
      <span className={state === 'copyFailed' ? 'small' : 'sr-only'} role="status">{state ? V[state] : ''}</span>
    </div>
  );
}

// ونسخته في الشريط الجانبي: زر واحد، والرابط كاملًا في تلميحه
function CopyJoin({ url }) {
  const [state, setState] = useState('');
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setState('copied'); setTimeout(() => setState(''), 2500); } catch { setState('copyFailed'); }
  };
  return (
    <span className="os-join">
      <button type="button" className="link small" title={url} onClick={copy}>{state === 'copied' ? V.copied : V.copyJoin}</button>
      <span className={state === 'copyFailed' ? 'small' : 'sr-only'} role="status">{state === 'copyFailed' ? <>{V.copyFailed} <bdi className="ltr">{url}</bdi></> : state ? V[state] : ''}</span>
    </span>
  );
}

// أفعال الترويسة في كل عرض: اللوحة وبريد الجهة وشاشة الخطأ والتحميل (كانت في الصفحة الرئيسة وحدها)
function OrgHead({ me = null, onGuide = null, onMsgs = null, onLogout, children = null }) {
  return (
    <HeaderActions>
      {children}
      {me?.coordinator?.full_name && <span className="os-who"><b>{me.coordinator.full_name}</b><small>{V.role}</small></span>}
      {onGuide && <button type="button" className="btn sm xpp-head-btn" onClick={onGuide}>{V.guide}</button>}
      {onMsgs && <button type="button" className="btn sm xpp-head-btn" onClick={onMsgs}>{STAFF_MESSAGES_TEXT.coordinator.open}</button>}
      {me && <DevicesButton send={coordCall} door="coord" />}
      <HeaderIdentity name={me?.coordinator?.full_name} />
      <AccountSwitch here="org" doors={me?.switch_to} doSwitch={(to) => coordCall('coord.switch', { to })} />
      <button type="button" className="btn sm xpp-head-btn logout" onClick={onLogout}>خروج</button>
    </HeaderActions>
  );
}

const Mail = ({ gold = false }) => <a className={gold ? 'btn gold' : 'btn ghost sm'} href={`mailto:${CONTACT_EMAIL}`}>{V.mail}</a>;
const Privacy = () => <p className="small muted op-privacy">بيانات المشاركين سرية، ومخصصة لمتابعة برنامج جهتك فقط. للتواصل مع إدارة البرنامج: <a className="link ltr" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>;
const Seats = ({ org, kpis }) => (
  // D20: الاستهلاك من الرعاية المثبتة لا من عدد المسجلين، ومعه من ينتظر قرار الرعاية
  <div className="op-seats"><span className="os-l">{org.seats ? V.seatsLabel : V.tab.people}</span><b>{org.seats ? (kpis.seats_used ?? kpis.total) : kpis.total}</b><small>{org.seats ? `من ${countAr(org.seats, 'مقعد واحد', 'مقعدين', 'مقاعد', 'مقعدًا')}${kpis.seats_waiting ? ` · ${kpis.seats_waiting} بانتظار قرار الرعاية` : ''}` : peopleUnit(kpis.total)}</small>
    {org.seats > 0 && <span className="op-kpi-bar" aria-hidden="true"><i style={{ width: `${barPct(kpis.seats_used ?? kpis.total, org.seats)}%` }} /></span>}
    {/* حساب الاختبار خارج كل أرقام اللوحة ومقاعدها (forStats)، فيُذكر عدده هنا بصدق ولا يُترك فرقًا بلا تفسير */}
    {kpis.test_accounts > 0 && <small className="op-test">{countAr(kpis.test_accounts, 'حساب اختبار واحد', 'حسابا اختبار', 'حسابات اختبار', 'حساب اختبار')} خارج الإحصاءات</small>}</div>
);

const jump = (id) => { const el = document.getElementById(id); el?.scrollIntoView({ behavior: 'smooth', block: 'start' }); el?.focus({ preventScroll: true }); };
const exportable = (d, perms) => perms.export && perms.list !== false && (d.initiatives || []).length > 0;

// أهم الأرقام مفتوحة بلا بطاقات، وتحت كل رقم نسبته من مجموعه (اعتماد المالك 2026-12-22). كل رقم يفتح ما وراءه.
// strip: شريط الهاتف، الرقم ثم اسمه. ومن يرى قائمة المتوقفين قاله له عنوانها، فلا يُعاد أمامه؛ ومن يرى الأرقام وحدها لا يجده إلا هنا
function Kpis({ kpis, stuck, initiatives, onOpen, strip = false, listed = false }) {
  const t = V.kpi;
  const all = kpis.total || 0;
  const cards = [
    { k: 'active', n: kpis.active_week ?? 0, label: t.active, of: all },
    { k: 'stuck', n: stuck, label: t.stuck, of: all, tone: stuck && !strip ? ' op-bad' : '', hide: strip && listed },
    { k: 'progress', n: fmtPct(kpis.avg_progress ?? 0), label: t.progress, pct: kpis.avg_progress ?? 0 },
    // null: مفتاح الرؤية يحجب المبادرات عن الجهة، فلا بطاقة. وخادم أقدم بلا الحقل: من السجل
    ...(kpis.initiatives_approved === null ? [] : [{ k: 'approved', n: kpis.initiatives_approved ?? initiatives.filter((x) => x.status === 'approved').length, label: t.approved, of: initiatives.length }]),
  ];
  if (strip) cards.push(...cards.splice(1, 1));
  return (
    <ul className={`op-kpis${strip ? ' is-strip' : ''}`} style={strip ? { '--n': listed ? cards.length - 1 : 2 } : undefined} aria-label={V.aria} data-testid="org-kpis">{cards.map((c) => {
      const go = onOpen[c.k];
      const num = <span className="op-kpi-n"><b data-testid={`org-kpi-${c.k}`}>{c.n ?? '·'}</b>{c.of > 0 && <small className="muted">{t.of(c.of)}</small>}</span>;
      const inner = strip ? <>{num}<span className="op-kpi-l">{c.label}</span></> : <><span className="op-kpi-l">{c.label}</span>{num}
        <span className="op-kpi-bar" aria-hidden="true"><i style={{ width: `${c.pct ?? barPct(c.n, c.of)}%` }} /></span></>;
      return <li key={c.k} hidden={c.hide || undefined} className={`op-kpi-li${c.tone || ''}`}>{go ? <button type="button" className="op-kpi" onClick={go}>{inner}</button> : <div className="op-kpi">{inner}</div>}</li>;
    })}</ul>
  );
}

// مبدّل الدفعة واحد يحكم الصفحة: أسماء مفتوحة حين تتسع، وقائمة منسدلة لما كثر أو طال
function CohortPick({ cohorts, total, value, onPick }) {
  if (cohorts.length < 2) return null;
  if (cohorts.length > 3 || cohorts.reduce((n, c) => n + String(c.name).length, 0) > 48) return (
    <label className="small op-scope">{V.cohort}{' '}
      <select className="input" value={value || ''} data-testid="org-cohort" onChange={(e) => onPick(e.target.value || null)}>
        <option value="">{V.cohortOption(V.allCohorts, total)}</option>
        {cohorts.map((c) => <option key={c.cohort_id} value={c.cohort_id}>{V.cohortOption(c.name, c.members)}</option>)}
      </select></label>
  );
  return (
    <div className="op-seg op-scope" role="group" aria-label={V.cohort} data-testid="org-cohort" data-value={value || ''}>
      {[{ cohort_id: '', name: V.allCohorts }, ...cohorts].map((c) => (
        <button key={c.cohort_id || 'all'} type="button" data-cohort={c.cohort_id} aria-pressed={(value || '') === c.cohort_id} onClick={() => onPick(c.cohort_id || null)}>{c.name}</button>
      ))}
    </div>
  );
}

// أيقونات العروض: خط واحد بسماكة النص
const TAB_ICON = {
  '': 'M3 3h6v8H3zM11 3h6v4h-6zM11 9h6v8h-6zM3 13h6v4H3z', people: 'M7.5 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM2 17c0-3.3 2.2-5 5.5-5s5.5 1.7 5.5 5M13 4.3a3 3 0 0 1 0 5.400M15 12.400c1.900.6 3 2.200 3 4.600',
  initiatives: 'M4 2.500h8l4 4v11H4zM12 2.500v4h4M7 11h6M7 14h4', impact: 'M3 17h14M4.500 14v-4M10 14V6M15.500 14V3',
};
const TabIcon = ({ v }) => <svg className="xs-ico" viewBox="0 0 20 20" aria-hidden="true"><path d={TAB_ICON[v]} /></svg>;

// جهة لم ينضم منها أحد: بطاقة بداية واحدة بدل لوحة أصفار. وعلى الهاتف فعل ذهبي واحد: نسخ الرابط، أو المراسلة حين لا رابط
function StartCard({ org, kpis }) {
  const narrow = useNarrow();
  return (
    <section className="card op-start" aria-labelledby="op-view-h" data-testid="org-start">
      <h1 id="op-view-h" tabIndex={-1}>{V.startTitle}</h1>
      <p>{org.join_url ? V.startLead : V.startLeadNoLink}</p>
      {org.join_url && <JoinLink url={org.join_url} big gold={narrow} />}
      {org.seats > 0 && <p className="small muted">{narrow && !kpis.seats_used ? V.seatsFree(org.seats) : V.seatsOf(kpis.seats_used ?? 0, org.seats)}</p>}
      <h3>{V.startNext}</h3>
      <ol>{V.startSteps.map((x) => <li key={x}>{x}</li>)}</ol>
      <Mail gold={narrow && !org.join_url} />
    </section>
  );
}

function Dashboard({ me, onLogout }) {
  // ما جاء مع الهوية (preload) يُعرض فورًا، وإعادة التحميل بعد إجراء تطلب اللوحة وحدها (البند 8.1)
  const [all, setAll] = useState(me.preload?.dashboard ?? null);
  // نتائج الدفعات ومن توقف: مع الهوية أيضًا، وطلبها وحدها بعد تذكير أو من خادم أقدم
  const [sc, setSc] = useState(me.preload?.scorecard ?? null);
  const [msg, setMsg] = useState('');
  const { route, go, set, close } = useOrgRoute();
  const topH = useTopbarHeight();
  const narrow = useNarrow();
  // على الهاتف تصل الصفحة إلى رسالة التقرير حين تظهر، مرة لكل رسالة
  const alertBox = useRef(null);
  useEffect(() => { if (msg && narrow) alertBox.current?.scrollIntoView?.({ block: 'nearest' }); }, [msg]);
  // لوحة «كل الوثائق»: تُفتح من زرها أو من رابطها القديم (‎#op-xp-h‎)، وتُغلق مع تبديل العرض
  const [docs, setDocs] = useState(() => typeof window !== 'undefined' && window.location.hash === '#op-xp-h');
  const load = () => { setAll(null); coordCall('coord.dashboard').then(setAll); };
  // إعادة قراءة في مكانها: ما تعذّر منها يُبقي المعروض كما هو
  const refresh = () => coordCall('coord.dashboard').then((r) => { if (r?.success) setAll(r); }, () => {});
  const loadStuck = () => coordCall('coord.scorecard').then((r) => setSc((old) => (r?.success || !old?.success ? r : old)));
  // قرار المقيّم لا يغيّر في اللوحة إلا قائمة المنتظرين (تأكيده يرسل دعوته، ورحلة المشارك تتغير حين يُسلّم تقييمه)،
  // فيُزال من القائمة محليًا (org-5 وorg-15): كانت اللوحة كلها تُستبدل بالهيكل وتُعاد رحلة كل مشارك على الخادم،
  // فتقفز الصفحة إلى أعلاها وتضيع رسالة «أُرسلت الدعوة»
  const decideRater = async (b) => {
    const r = await coordCall('coord.rater-confirm', b);
    if (r.success) setAll((x) => ({ ...x, raters_pending: (x.raters_pending || []).filter((y) => y.id !== b.id) }));
    return r;
  };
  const ready = !!all?.success;
  const sees = ready && all.permissions.list !== false;
  useEffect(() => { if (!me.preload?.dashboard) load(); }, []);
  useEffect(() => { if (sees && !sc) loadStuck(); }, [sees]);

  // مبدّل واحد: دفعة لا تعرفها اللوحة (رابط قديم) تُعاد إلى «كل الدفعات» في العنوان أيضًا
  const cohorts = all?.by_cohort || [];
  const known = cohorts.length > 1 && cohorts.some((x) => x.cohort_id === route.cohort) ? route.cohort : null;
  useEffect(() => { if (ready && route.cohort && !known) set({ cohort: null }); }, [ready, route.cohort, known]);
  const d = useMemo(() => (ready ? scopeOf(all, known) : all), [all, ready, known]);
  // عرض لا يخص هذا الحساب («المشاركون» لمن له الأرقام المجمّعة وحدها) يفتح «اليوم»
  const views = ORG_VIEWS.filter((v) => v !== 'people' || sees);
  const view = views.includes(route.view) ? route.view : '';
  useEffect(() => { if (ready && view !== route.view) set(orgViewPatch('')); }, [ready, view, route.view]);

  // رابط «مقيّمون ينتظرون تأكيدك» في الملخص الأسبوعي (/org#ra-h) ومراسي الصفحة القديمة: ينقل إلى قسمه حين تُحمَّل اللوحة.
  // وبعد التحديث يعود موضع التمرير المحفوظ
  useEffect(() => {
    if (!ready || route.msgs || route.guide) return;
    const id = window.location.hash.slice(1);
    requestAnimationFrame(() => {
      const el = /^(ra-h|op-[a-z0-9-]+)$/.test(id) ? document.getElementById(id) : null;
      // وما كان داخل سطر مطوي على الهاتف يُفتح سطره، وعنوان السطر مكان عنوان القسم المخفي فيه
      openFolds(el);
      const at = el?.closest('summary') || (el && !el.offsetParent ? el.closest('details')?.querySelector('summary') || el : el);
      if (at) { at.scrollIntoView({ block: 'start' }); at.focus({ preventScroll: true }); } else if (history.state?.orgScroll) { try { window.scrollTo(0, history.state.orgScroll); } catch { /* بيئة بلا تمرير */ } }
    });
  }, [ready]);

  // بريد الجهة ودليلها فوق العرض المفتوح: كل منهما يحل مكان الآخر، والإغلاق يعيد العرض
  const aside = route.msgs || route.guide;
  const openMsgs = () => { if (!route.msgs) go({ tab: 'messages', prefs: null }, { focus: null }); };
  const openGuide = () => { if (!route.guide) go({ tab: 'guide', prefs: null }, { focus: null }); };
  // ما يلي رمز اللوحة: اسم الجهة وعروضها. على الحاسوب شريط جانبي، وعلى الهاتف العروض شريط سفلي (org-view.css)
  const inside = ready && all.kpis.total > 0;
  const count = { people: d?.kpis?.total, initiatives: d?.initiatives?.length };
  const lead = (
    <HeaderLead>
      <span className="os-org"><b>{all?.org?.name || me.org?.name}</b><small>{V.program}</small></span>
      {inside && <ViewTabs view={aside ? 'aside' : view} label={V.nav} onGo={(v) => go(orgViewPatch(v))} testId="org-tabs"
        tabs={views.map((v) => ({ view: v, href: orgHref(v, known), label: V.tab[v], brief: V.tabShort[v], icon: <TabIcon v={v} />, testId: `org-tab-${v || 'today'}`,
          extra: count[v] ? <span className="xs-n"><span className="sr-only">: </span>{count[v]}</span> : null }))} />}
    </HeaderLead>
  );
  const head = <>{lead}<OrgHead me={me} onGuide={openGuide} onMsgs={openMsgs} onLogout={onLogout}>{ready && <Seats org={all.org} kpis={all.kpis} />}{inside && all.org.join_url && <CopyJoin url={all.org.join_url} />}</OrgHead></>;
  if (route.msgs) return <>{head}<React.Suspense fallback={<JourneySkeleton />}><MessageCenter call={coordCall} actions={COORD_PREFS} inbox={false} text={STAFF_MESSAGES_TEXT.coordinator} backLabel={V.backFrom}
    onBack={() => close({ tab: null, prefs: null })} /></React.Suspense></>;
  if (route.guide) return <>{head}<React.Suspense fallback={<JourneySkeleton />}><OrgLibrary who={me.coordinator || {}} backLabel={V.backTo} onBack={() => close({ tab: null, prefs: null })} /></React.Suspense></>;
  if (!d) return <>{head}<JourneySkeleton /></>;
  if (!d.success) return <>{head}<div className="page narrow stack"><ErrorBox message={d.message} onRetry={load} /></div></>;

  const { org, kpis, permissions: perms } = d;
  const shell = { className: 'page wide op', style: { ...(org.color ? { '--org': org.color } : {}), '--xq-top': `${topH}px` } };
  // محرك الوثائق يُحمَّل عند الطلب فقط
  const print = async (build) => {
    const win = window.open('', '_blank');   // تُفتح قبل التحميل حتى لا يحجبها المتصفح
    setMsg('');
    try {
      const [{ writeDocument }, R] = await Promise.all([import('../../../src/lib/brand/doc.js'), import('../../../src/lib/brand/reports.js')]);
      const { meta, body } = build(R);
      if (!writeDocument(win, meta, body)) setMsg(POPUP_BLOCKED);
    } catch (e) { console.error(e); win?.close(); setMsg(DOC_OPEN_FAILED_AR); }
  };
  // التقرير المطبوع بأرقام النطاق المعروض وكل مشاركيه، لا بتصفية القائمة: كان ملخصه للجهة وصفوفه للمعروضين
  const printReport = () => print((R) => R.orgReport({ ...d, scope_name: d.scope?.name, participants: sortRows(d.participants, 'name') }, 'coordinator'));
  // أثر الجهة كلها، فمعه حصيلة الجهة كلها
  const printImpact = () => print((R) => R.impactReport(all.impact, { org: org.name, audience: 'coordinator', names: perms.scores, outcomes: all.outcomes || null }));

  // جهة لم ينضم منها أحد: بطاقة البداية وحدها، وفريق برنامجها إن عُيّن
  if (!all.kpis.total) return <>{head}<div {...shell}><StartCard org={org} kpis={all.kpis} />{Array.isArray(d.program_team) && <ProgramTeam team={d.program_team} />}<Privacy /></div></>;

  const goView = (v, patch = {}) => go({ ...orgViewPatch(v), ...patch });
  const toStuck = (cohort) => go({ ...orgViewPatch(''), ...(cohort && cohorts.length > 1 ? { cohort } : {}) }, { focus: 'op-stuck-h' });
  const stuck = stuckTotal(sc, { cohort: known });
  const shared = { d, all, me, perms, scope: d.scope, sc, sees };
  const linkTo = (v) => ({ href: orgHref(v, known), onOpen: (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return; e.preventDefault(); goView(v); } });
  // «نظرة عامة» على الهاتف: الأرقام والتقرير ورسالته وجملة الصلاحية داخل «اليوم» بترتيبه، وعلى الحاسوب فوقه كما هي
  const small = narrow && view === '';
  const alert = msg && <div className="alert err small" role="alert" ref={alertBox}>{msg}</div>;
  const figures = view === '' && <Kpis kpis={kpis} stuck={stuck} initiatives={d.initiatives || []} strip={small} listed={sees} onOpen={{
    active: sees ? () => goView('people', perms.activity ? { sort: 'recent' } : {}) : null,
    stuck: sees && stuck ? () => jump('op-stuck-h') : null,
    progress: sees ? () => goView('people', { sort: 'progress' }) : null,
    approved: () => goView('initiatives'),
  }} />;
  const note = !sees && <p className="small muted" data-testid="org-aggregate">{V.aggregateNote}</p>;
  return (
    <>
      {head}
      <div {...shell} data-view={view || 'today'}>
        <div className="op-top">
          <h1 id="op-view-h" tabIndex={-1}>{V.tab[view]}</h1>
          <CohortPick cohorts={cohorts} total={all.kpis.total} value={known} onPick={(c) => set({ cohort: c, stage: null, track: null, person: null })} />
          {view === '' && !small && sees && perms.export && <button type="button" className="btn op-report" onClick={printReport}>{d.scope ? V.reportCohort : V.report}</button>}
          {view === 'initiatives' && !(narrow && d.initiatives?.length) && exportable(d, perms) && <button type="button" className="btn op-report" aria-expanded={docs} onClick={() => setDocs(!docs)} data-testid="org-docs">{V.allDocs}</button>}
        </div>
        {!small && alert}
        {view === '' && <>
          {!small && figures}
          {!small && note}
          <Today {...shared} narrow={small} figures={figures} onDecide={decideRater} onReminded={loadStuck} onRetry={loadStuck} onReload={refresh} linkTo={linkTo}
            onPerson={perms.activity ? (id) => goView('people', { person: id }) : null} onImpact={() => goView('impact')}
            report={sees && perms.export && <><RowLink title={d.scope ? V.reportCohort : V.report} onClick={printReport} data-testid="org-line-report" />{alert}</>} />
          {small && note}
        </>}
        {view === 'people' && <People {...shared} narrow={narrow} route={route} set={set} go={go} close={close} onReminded={loadStuck} />}
        {view === 'initiatives' && <InitiativesView {...shared} narrow={narrow} docs={docs} onDocs={setDocs} />}
        {view === 'impact' && <ImpactView {...shared} narrow={narrow} onStuck={toStuck} onRetry={loadStuck} onReport={printReport} onImpactReport={printImpact} />}
        <Privacy />
      </div>
    </>
  );
}

// ── «اليوم»: ما ينتظر مسؤول الجهة أولًا، ثم أين يقف مشاركوه ──
// والهاتف (narrow): المطلوب من الجهة، فمن توقف، فالأرقام، فموقع كل دفعة، فأسطر تفتح عروضها، فالاستبيان. ومن يرى الأرقام وحدها يبدأ بالأثر.
// المفاتيح ثابتة بين الترتيبين، فتدوير الهاتف لا يضيع سببًا كُتب ولا إجابة استبيان
/** عدد الدفعات التي يقرأ الخادم طلباتها */
const ASKS_READ = 8;
const SusRow = (p) => <div className="stp ov-lines"><Row {...p} /></div>;
function Today({ d, all, me, scope, sc, sees, narrow, figures, report, onDecide, onReminded, onRetry, onReload, onPerson, onImpact, linkTo }) {
  const stuck = useMemo(() => stuckById(sc), [sc]);
  const cohort = scope?.id || null;
  const known = onPerson ? (id) => d.participants.some((p) => p.id === id) && onPerson(id) : null;
  const waiting = all.kpis.seats_waiting || 0;
  const value = orgValueLineAr(d.outcomes);
  const sponsor = narrow && !sees;
  const mine = (id) => !cohort || id === cohort;
  const asks = <OrgAsks key="asks" asks={(all.asks || []).filter((a) => mine(a.cohort_id))} failed={(all.asks_failed || []).some(mine)} onRetry={onReload} />;
  const sus = <SusCard key="sus" call={coordCall} stateAction="coord.sus-state" submitAction="coord.sus-submit" initial={me.preload?.sus} row={narrow ? SusRow : null} />;
  const impact = <ImpactBrief im={all.impact} {...linkTo('impact')} />, initiatives = <InitiativesBrief list={d.initiatives} outcomes={d.outcomes} {...linkTo('initiatives')} />;
  // جملة الأسبوع الهادئ حكم على الجهة كلها، ولا تُقال إلا وقد وصلت القائمة والطلبات فعلًا: قائمة تعذرت تبقى بخطئها وزر إعادتها
  const calm = narrow && stuckTotal(sc) === 0 && Array.isArray(all.asks) && !all.asks.length && !all.asks_failed?.length && !all.raters_pending?.length && !waiting && all.own_cohorts !== 0
    // الخادم يقرأ طلبات أول ثماني دفعات (coordinator.ts)، فمع أكثر منها لا يُقال «لا شيء مطلوب»
    && (all.by_cohort || []).length <= ASKS_READ;
  const notes = <React.Fragment key="notes">
      {waiting > 0 && <section className="card op-note" data-testid="org-seats-waiting"><p><b>{V.seats(waiting)}.</b> <span className="muted">{V.seatsHint}</span></p><Mail /></section>}
      {/* المفتوحة العامة ليست دفعة للجهة، فالحكم لعدد دفعاتها وحده. وخادم أقدم بلا own_cohorts لا يُقال له «لا دفعة» */}
      {all.own_cohorts === 0 && <section className="card op-note" data-testid="org-no-cohort"><p><b>{V.noCohortTitle}.</b> <span className="muted">{V.noCohort}</span></p><Mail /></section>}
    </React.Fragment>;
  return (
    <>
      {!sponsor && asks}
      <RatersAwaiting items={d.raters_pending} onDecide={onDecide} key="raters" />
      {!sponsor && notes}
      {!narrow && sus}
      <div key="co" className="ov-co">
      {/* ما ينتظر الجهة أولًا في القراءة ولوحة المفاتيح وعلى الهاتف، وعلى الحاسوب بجانب اللوحة (org-view.css) */}
      <aside key="side" className="ov-side">
      {sees
        ? <OrgStuck sc={sc} narrow={narrow} calm={calm} cohort={scope?.id || null} cohortName={scope?.name || ''} showCohort={(all.by_cohort || []).length > 1} onPerson={onPerson} onReminded={onReminded} onRetry={onRetry} />
        : <section className="card op-note" data-testid="org-sponsor"><div><h2 className="op-h">{V.sponsorTitle}</h2><p className="small">{value ? <>{value} <span className="muted">{ORG_VALUE_AR.note}</span></> : V.sponsorNone}</p></div>
          <button type="button" className="btn ghost sm" onClick={onImpact}>{V.sponsorOpen}</button></section>}
      {sponsor && impact}
      {sponsor && asks}
      {sponsor && notes}
      </aside>
      {narrow && figures}
      <div key="main" className="ov-main">
      {sponsor && initiatives}
      {/* موقع كل دفعة على مراحلها (اعتماد المالك 2026-12-22)، وتحته خريطة الرحلة كاملة بمواعيدها وأسبابها وخدماتها */}
      <StageBoard d={d} stuck={stuck} cohort={cohort} onPerson={known}><CohortMaps key={cohort || ''} d={d} cohort={cohort} /></StageBoard>
      {/* ودفعة بلا خريطة (أبعد من الثماني التي يرسلها الخادم) تُعرض مراحلها، فلا يختفي القسم بلا قول */}
      {!mapFor(d, cohort) && <section className="card op-ind"><h2 className="op-h">مراحل الرحلة</h2><Bars steps obj={Object.fromEntries(FUNNEL.map(([k, l]) => [l, d.funnel?.[k] || 0]))} total={d.funnel?.registered} /></section>}
      {!narrow ? <div className="ov-lo">{impact}{initiatives}</div>
        : !sponsor && <BriefLines im={all.impact} scoped={!!cohort} list={d.initiatives} impact={linkTo('impact')} initiatives={linkTo('initiatives')}>{report}</BriefLines>}
      </div>
      </div>
      {narrow && sus}
    </>
  );
}

// ── «المشاركون»: التصفية في العنوان، والتنزيل بها وبدفعة الصفحة ──
const trackInfo = (d, perms) => {
  // D18: المسار مشتق من المستويات، فلا يظهر إلا مع صلاحية المستويات، والخادم يحصره فيمن وافق من المشاركين.
  // مفتاحه الداخلي لا يُعرض عنوانًا، والمسارات التي تشترك في ملف تعريف واحد تُجمع في شريط واحد
  const tracks = perms.scores ? Object.entries(d.by_track || {}).sort((a, b) => b[1] - a[1]) : [];
  // توزيع المسارات للمثبت وحده، والمرشّح يضم مسارات المبدئيين كذلك فيُعثر على أصحابها
  const trackKeys = perms.scores ? [...new Set([...tracks.map(([k]) => k), ...d.participants.map((p) => p.track).filter(Boolean)])] : [];
  const titleOf = (k) => d.track_titles?.[k] || d.participants.find((p) => p.track === k)?.track_title || 'مسار';
  return { tracks, trackKeys, titleOf };
};
// narrow: الهاتف. لكل مشارك اسمه وسطر واحد: سبب توقفه، أو مرحلته وإنجازه؛ وبقية بياناته في صفحته. ومن لا تُفتح له صفحة (بلا إذن «النشاط») تبقى بياناته في سطوره
function People({ d, perms, scope, sc, route, set, go, close, onReminded, narrow }) {
  const lean = narrow && perms.activity;
  // التنزيل عنصر واحد يُنقل: بجانب العدد على الحاسوب وتحت القائمة على الهاتف، فتدوير الجهاز لا يغلق لوحته ولا يمحو ما اختير فيها
  const [end, setEnd] = useState(/** @type {HTMLElement | null} */ (null));
  const { org, kpis } = d;
  const { q, state, stage, track, sort } = route;
  const stuck = useMemo(() => stuckById(sc), [sc]);
  const rows = useMemo(() => sortRows(filterRows(d.participants, { q, stage, track }), sort).filter((p) => !state || stateOf(p, stuck) === state), [d, q, state, stage, track, sort, stuck]);
  const order = useMemo(() => (d.journey_map?.stages || []).filter((s) => !s.off && !s.service && !(d.journey_map.lanes?.tracks || []).includes(s.key)).map((s) => s.title), [d]);
  const { trackKeys, titleOf } = trackInfo(d, perms);
  const canOne = stuck.size > 0;
  const person = perms.activity && route.person ? d.participants.find((p) => p.id === route.person) : null;
  // إغلاق اللوحة يعيد التركيز إلى اسم المشارك الذي فتحها (لوحة المفاتيح وقارئ الشاشة)
  const last = useRef(null);
  useEffect(() => {
    if (person) last.current = person.id;
    // ومن أخرجته التصفية من القائمة: إلى عنوان العرض
    else if (last.current) { const id = last.current; last.current = null; setTimeout(() => (document.querySelector(`[data-person="${id}"]`) || document.getElementById('op-view-h'))?.focus?.({ preventScroll: true }), 0); }
  }, [person?.id]);
  // مجموعات التنزيل لصلاحيات الحساب، كما يحصرها الخادم (exportPolicy): والمبادرة لمن يرى كل حالاتها (coordSeesAllStates)
  const exportGroups = ['identity', ...(perms.contact ? ['contact'] : []), ...(perms.scores ? ['levels'] : []), 'status', ...(coordSeesAllStates(perms) ? ['initiative'] : [])];
  const lineOf = (p) => (stuck.has(p.id) ? <>{ORG_STUCK_REASON_AR[stuck.get(p.id).reason]} <small className="op-bad">{V.since(stuck.get(p.id).days)}</small></>
    : stateOf(p, stuck) === 'done' ? V.stateOne.done : `${stageOf(p)}، ${fmtPct(p.progress ?? 0)}`);
  const picks = (
    <>
      {/* المرشّح على ما يعرضه عمود «المرحلة» نفسه (org-2)، ومعه خيار يجمع من لم يكمل القياس المبدئي */}
      <select className="input" aria-label="المرحلة" value={stage} onChange={(e) => set({ stage: e.target.value })}>
        <option value="">كل المراحل</option><option value={NOT_STARTED}>لم يكملوا القياس المبدئي</option>
        {perms.activity && <option value={STALE}>لم يدخلوا منذ {STALE_DAYS} يومًا</option>}
        {stageOptions(d.participants, (d.journey_map?.stages || []).map((s) => s.title)).map((t) => <option key={t} value={t}>{t}</option>)}
      </select>
      {trackKeys.length > 0 && <select className="input" aria-label="المسار" value={track} onChange={(e) => set({ track: e.target.value })}>
        <option value="">كل المسارات</option>{trackKeys.map((k) => <option key={k} value={k}>{titleOf(k)}</option>)}
      </select>}
      <select className="input" aria-label="الترتيب" value={sort} onChange={(e) => set({ sort: e.target.value === 'name' ? null : e.target.value })}>
        <option value="name">بالاسم</option><option value="progress">بالإنجاز</option>{perms.activity && <option value="recent">بآخر نشاط</option>}
      </select>
    </>
  );
  /* التنزيل الموحد (تصور 2026-12-01، المرحلة 3): جهته وحدها، والتواصل والمستوى بصلاحيتيهما، بلا درجات ولا نهائية. الخادم يحصر ويسجل */
  const download = perms.export ? <React.Suspense fallback={null}><ParticipantsDownload key={scope?.id || ''} call={(b) => coordCall('coord.participants-export', b)} title={`مشاركو ${org.name}`} file="Organization"
    groups={exportGroups} scope={scope}
    who={{ kind: 'coordinator', perms }} scopeAll={`${org.name} كاملة`} shown={{ ids: rows.map((p) => p.id), total: d.participants.length }} label="تنزيل القائمة" className="btn ghost sm op-lk" /></React.Suspense>
    : <p className="small muted" data-testid="org-dl-grant">التنزيل يتيحه فريق البرنامج لمن يحتاجه من مسؤولي الجهة.</p>;
  const picked = [stage === NOT_STARTED ? 'لم يكملوا القياس المبدئي' : stage === STALE ? `لم يدخلوا منذ ${STALE_DAYS} يومًا` : stage, track && titleOf(track), { progress: P.byProgress, recent: P.byRecent }[sort]].filter(Boolean).join('، ');
  return (
    <>
      {person && <PersonDetail key={person.id} p={person} perms={narrow ? perms : null} why={stuck.get(person.id)} remind={sc?.remind} onReminded={onReminded} onClose={() => close({ person: null }, { focus: null })}
        onStep={rows.length > 1 && rows.includes(person) ? (n) => set({ person: rows[(rows.indexOf(person) + n + rows.length) % rows.length].id }) : null} />}
      <section className="card op-table" aria-label={V.tab.people}>
        <div className="op-tools">
          {/* عنوان ظاهر للبحث (8.6)، لا aria-label وحده */}
          <label className="op-search"><span className="small">ابحث</span><input className="input" type="search" placeholder="بالاسم أو المسمى…" value={q} onChange={(e) => set({ q: e.target.value })} /></label>
          {/* الحال أولًا: ما يفتح مسؤول الجهة القائمة لأجله، بعدده */}
          <div className="op-seg" role="group" aria-label={V.state.title} data-testid="org-state">{ORG_STATES.map((k) => (
            <button key={k || 'all'} type="button" aria-pressed={state === k} data-state={k} onClick={() => set({ state: k })}>{V.state[k]} <small>{k ? d.participants.filter((p) => stateOf(p, stuck) === k).length : d.participants.length}</small></button>
          ))}</div>
          {narrow ? null : picks}
        </div>
        {narrow && <div className="stp ov-lines op-folds"><Row title={P.filter} value={picked || null} data-testid="org-filter"><div className="op-picks">{picks}</div></Row></div>}
        <div className="op-dl-btns op-people-acts">
          {/* الهاتف: العدد مع «الكل» أعلاه، فلا يُكتب إلا وقد ضاقت القائمة */}
          <p className={narrow && rows.length === d.participants.length ? 'sr-only' : 'small muted'} aria-live="polite">{rows.length} من {kpis.total}</p>
          <Moved to={narrow ? end : null}>{download}</Moved>
        </div>
        {/* على الجوال يصير كل مشارك بطاقة (styles.css: .op-people)، فلا جدول يُمرَّر أفقيًا ولا عمود مقصوص */}
        <div className="op-scroll"><table className={`op-people${lean ? ' is-lean' : ''}`}>
          {/* عنوان الجدول ورؤوس الأعمدة لقارئ الشاشة (8.6) */}
          <caption className="sr-only">مشاركو {org.name}{scope ? `، ${scope.name}` : ''}: {rows.length} من {kpis.total}</caption>
          <thead>{lean ? <tr><th scope="col">الاسم</th><th scope="col">{V.state.title}</th>{canOne && <th scope="col">{V.one.ask}</th>}</tr> : <tr><th scope="col">الاسم</th>{perms.scores && <th scope="col">المسار</th>}<th scope="col">المرحلة</th><th scope="col">الإنجاز</th><th scope="col">{V.state.title}</th>{perms.activity && <th scope="col">آخر دخول</th>}{canOne && <th scope="col"><span className="sr-only">{V.one.ask}</span></th>}
            {perms.contact && <th scope="col">التواصل</th>}{perms.scores && DIMS.map(([k, en]) => <th key={k} scope="col" lang="en">{en}</th>)}</tr>}</thead>
          <tbody>{rows.length ? rows.map((p) => (
            <tr key={p.id}>
              <td className="op-name">{perms.activity
                ? <button type="button" className="link op-person" data-testid="org-person" data-person={p.id} aria-label={`تفاصيل رحلة ${p.full_name}`} onClick={() => (person ? set({ person: p.id }) : go({ person: p.id }, { focus: null }))}><b>{p.full_name}</b></button>
                : <b>{p.full_name}</b>}{!lean && <><br /><small className="muted">{p.job_title}</small></>}</td>
              {lean ? <td data-k="line" data-testid="org-person-state">{lineOf(p)}</td> : <>
              {perms.scores && <td data-label="المسار">{p.track_title || <span className="muted">·</span>}{p.track && !p.approved && <small className="muted"> ({PROVISIONAL_MARK_AR})</small>}</td>}
              <td data-label="المرحلة" data-k="stage"><StageMarks p={p} order={order} bad={stuck.has(p.id)} /><span className="chip">{stageOf(p)}</span>
                {p.tracks?.length > 0 && <small className="muted op-lane"><br />ومسار مستمر: {p.tracks.join('، ')}</small>}</td>
              <td data-label="الإنجاز" data-k="progress"><span><span className="op-prog"><i style={{ width: `${p.progress ?? 0}%` }} /></span> {fmtPct(p.progress ?? 0)}</span>
                {p.pass_tally && <small className="muted op-pass"><br />شروط الشهادة {p.pass_tally}</small>}</td>
              <td data-label={V.state.title} data-k="state" data-testid="org-person-state">{stuck.has(p.id) ? <span>{ORG_STUCK_REASON_AR[stuck.get(p.id).reason]} <small className="op-bad">{V.since(stuck.get(p.id).days)}</small></span> : V.stateOne[stateOf(p, stuck)] || <span className="muted">·</span>}</td>
              {perms.activity && <td data-label="آخر دخول" data-k="last" className="muted"><span title={fmt(p.last_login_at)}>{p.last_login_at ? V.ago(p.last_login_at) : '·'}</span></td>}
              </>}
              {canOne && <td className={stuck.has(p.id) ? 'op-one' : 'op-one op-na'}>{stuck.has(p.id) && <RemindOne s={stuck.get(p.id)} name={p.full_name} remind={sc?.remind} onDone={onReminded} />}</td>}
              {!lean && perms.contact && <td className="ltr op-wide" data-label="التواصل"><small>{p.email}<br />{p.phone}</small></td>}
              {!lean && perms.scores && DIMS.map(([k, en]) => <td key={k} className="op-dim" data-label={en}>{lvl(p.levels?.[k])}{p.levels?.[k] && p.level_provisional && <small className="muted"> ({PROVISIONAL_MARK_AR})</small>}</td>)}
            </tr>
          )) : <tr><td colSpan={11} className="muted">لا نتائج لهذا البحث.</td></tr>}</tbody>
        </table></div>
        {narrow && <div className="op-dl-end" ref={setEnd} />}
      </section>
    </>
  );
}

// موضعه على مراحل البرنامج: معيّن لكل مرحلة، مملوء حتى مرحلته. زخرفة لاسم المرحلة المكتوب بجانبه
function StageMarks({ p, order, bad }) {
  const i = p.status === 'completed' ? order.length - 1 : Math.max(...stagesOf(p).map((t) => order.indexOf(t)));
  if (i < 0 || order.length > 8) return null;
  return <span className="op-marks" aria-hidden="true">{order.map((t, k) => <Dm key={t} tone={k > i ? 'open' : k === i && bad ? 'bad' : ''} />)}</span>;
}

// لوح جانبي بلا حجب للصفحة: Escape من داخله يغلقه، والتركيز يبدأ منه
function SidePanel({ labelledby, onClose, children }) {
  const box = useRef(null);
  useEffect(() => { box.current?.focus?.(); }, []);
  return (
    <section ref={box} tabIndex={-1} className="op-panel" aria-labelledby={labelledby} onKeyDown={(e) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); onClose(); } }}>
      <div className="op-person-nav"><button type="button" className="btn ghost sm op-lk" onClick={onClose}>{V.close}</button></div>
      {children}
    </section>
  );
}

// ── «المبادرات»: الأرقام، والسجل بوثائقه، والملف الواحد لكل الوثائق (عدّه يُطلب عند فتح هذا العرض وحده) ──
function InitiativesView({ d, perms, scope, docs, onDocs, narrow }) {
  useEffect(() => () => onDocs(false), []);
  const list = d.initiatives || [];
  const exports = exportable(d, perms);
  const fold = narrow && list.length > 0 && !!d.initiative_stats;
  return (
    <>
      <InitiativeStats s={d.initiative_stats} part={fold ? 'bar' : null} />
      <Initiatives key={scope?.id || ''} list={list} outcomes={d.outcomes} perms={perms} narrow={narrow}>
        {fold && <Row title={P.numbers} value={`${INITIATIVE_STATS_AR.complete} ${d.initiative_stats.complete}`}><InitiativeStats s={d.initiative_stats} part="rest" /></Row>}
        {exports && <RowLink title={V.allDocs} aria-expanded={docs} onClick={() => onDocs(!docs)} data-testid="org-docs" />}
      </Initiatives>
      {!list.length && <p className="card muted" data-testid="org-no-initiatives">{scope ? V.noInitiativesCohort : V.noInitiatives}</p>}
      {exports && docs && <SidePanel labelledby="op-xp-h" onClose={() => { onDocs(false); setTimeout(() => document.querySelector('[data-testid="org-docs"]')?.focus(), 0); }}><OrgExport cohort={scope} perms={perms} /></SidePanel>}
    </>
  );
}

// ── «الأثر والتقارير» ──
function ImpactView({ d, all, perms, scope, sc, sees, onStuck, onRetry, onReport, onImpactReport, narrow }) {
  const { kpis } = d;
  // ما فُتح لخطأ يبقى مفتوحًا بعد إعادة محاولة ناجحة، فتظهر نتيجتها
  const bad = !!sc && !sc.success;
  const failed = useRef(false);
  if (bad) failed.current = true;
  const { tracks, titleOf } = trackInfo(d, perms);
  const trackBars = tracks.reduce((o, [k, n]) => { const t = titleOf(k); o[t] = (o[t] || 0) + n; return o; }, {});
  const canImpact = perms.export && all.impact?.counts?.paired > 0 && !all.impact.suppressed;
  const indicators = (
    <dl className="ov-ls">
      {[['انضموا هذا الأسبوع', kpis.joined_week ?? 0], ['اعتُمد مسارهم', kpis.approved ?? 0], ['أنهوا البرنامج', kpis.completed ?? 0], ['متوسط الإنجاز', fmtPct(kpis.avg_progress ?? 0)]]
        .map(([l, n]) => <div key={l}><dt>{l}</dt><dd>{n}</dd></div>)}
    </dl>
  );
  // يظهر هنا مسار مشاركيك متى تحددت مستوياتهم (V.tracksNone)
  const trackList = tracks.length ? <Bars obj={trackBars} total={kpis.total} /> : <p className="small muted">{V.tracksNone}</p>;
  const joined = <Bars obj={d.by_via} label={(k) => VIA[k] || k} total={kpis.total} />;
  const grant = (at = {}) => <p className="small muted" data-testid="org-dl-grant" {...at}>التنزيل يتيحه فريق البرنامج لمن يحتاجه من مسؤولي الجهة.</p>;
  // الهاتف: التحسّن أولًا، ثم التقريران، ثم كل قسم سطر بقيمته يُفتح. وما تعذّرت قراءته يُفتح ابتداءً فلا يُخفى خطؤه
  if (narrow) {
    const team = Array.isArray(d.program_team) ? d.program_team : null;
    // مرساة «التقارير» القديمة تقف على أول ما يخصها هنا
    const first = !perms.export ? 'grant' : sees ? 'report' : canImpact ? 'impact' : 'none';
    const dl = (k) => (k === first ? { id: 'op-dl-h', ...(k === 'grant' || k === 'none' ? { tabIndex: -1 } : {}) } : {});
    return (
      <>
        <div className="ov-co is-first"><ImpactCard im={d.impact} whole={!!scope} /></div>
        {!perms.export && grant(dl('grant'))}
        <div className="stp ov-lines op-folds" data-testid="org-impact-lines">
          {perms.export && sees && <RowLink title={scope ? V.reportCohort : V.report} onClick={onReport} {...dl('report')} />}
          {canImpact && <RowLink title={V.impactReport} onClick={onImpactReport} {...dl('impact')} />}
          <Row title={<span id="op-ind-h">{V.indicators}</span>} value={`متوسط الإنجاز ${fmtPct(kpis.avg_progress ?? 0)}`}>{indicators}</Row>
          {sees && <Row title={COORD_COHORTS_AR.title} value={bad ? P.failed : null} open={failed.current}><CohortResults sc={sc} cohort={scope?.id || null} onStuck={onStuck} onRetry={onRetry} /></Row>}
          {d.feedback360 && <Row title={P.f360} value={`تقارير مكتملة: ${d.feedback360.reports}`}><Feedback360Card f={d.feedback360} whole={!!scope} /></Row>}
          {perms.scores && <Row title={P.tracks}>{trackList}</Row>}
          <Row title={P.joined}>{joined}</Row>
          {d.program_team && (!team || team.length > 0) && <Row title={P.team} value={team ? (team.length === 1 && team[0].advisor?.full_name) || null : P.failed} open={!team}><ProgramTeam team={d.program_team} /></Row>}
        </div>
        {perms.export && !canImpact && <p className="small muted" {...dl('none')}>{V.reportNone}</p>}
      </>
    );
  }
  return (
    <>
      <div className="ov-co is-first">
        <div className="ov-main"><ImpactCard im={d.impact} whole={!!scope} /></div>
        <aside className="ov-side">
          {/* تقارير الجهة وتنزيلاتها: التقريران هنا، وبيانات المشاركين ووثائق المبادرات كل منها في عرضه */}
          <section className="card" aria-labelledby="op-dl-h" data-testid="org-downloads">
            <h2 id="op-dl-h" className="op-h" tabIndex={-1}>{V.reports}</h2>
            {!perms.export ? grant() : <>
              <ul className="ov-ls">
                {sees && <li><button type="button" className="link" title={V.reportHint} onClick={onReport}>{scope ? V.reportCohort : V.report}</button></li>}
                {canImpact && <li><button type="button" className="link" onClick={onImpactReport}>{V.impactReport}</button></li>}
              </ul>
              {!canImpact && <p className="small muted">{V.reportNone}</p>}
            </>}
          </section>
          <section className="card" aria-labelledby="op-ind-h">
            <h2 id="op-ind-h" className="op-h" tabIndex={-1}>{V.indicators}</h2>
            {indicators}
          </section>
        </aside>
      </div>
      {sees && <CohortResults sc={sc} cohort={scope?.id || null} onStuck={onStuck} onRetry={onRetry} />}
      <Feedback360Card f={d.feedback360} whole={!!scope} />
      <div className="op-grid two">
        {perms.scores && <section className="card"><h2 className="op-h">{P.tracks}</h2>{trackList}</section>}
        <section className="card"><h2 className="op-h">{P.joined}</h2>{joined}</section>
        <ProgramTeam team={d.program_team} />
      </div>
    </>
  );
}

// صفحة المشارك التفصيلية للمشرف (المرحلة 3 من صفحة الجهة): رحلته كما يراها هو، مراحل وبنودًا وحالاتها ومواعيدها،
// بلا إجابات ولا ملاحظات ولا ملفات. بإذن «النشاط»، والخادم يتحقق من الإذن والجهة ويسجل كل اطلاع (coord.participant)
const ITEM_AR = { done: 'تم', active: 'جارية', available: 'متاحة', pending: 'لم يتم', locked: 'لم تُفتح بعد' };
const STAGE_TONE = { done: 'ok', active: 'warn' };
// برنامج السبرنتات: لكل محطة حالة واحدة وموعدها، بلا بنود ولا أعداد (org-journey.js على الخادم)
const STEP_AR = { current: 'يعمل عليه الآن', done: 'أنهاه', past: 'انتهت مدته', next: 'لم يبدأ بعد', waiting: 'ينتظر موعده', late: 'متأخر عن موعده' };
const STEP_TONE = { done: 'ok', current: 'warn', late: 'op-bad' };
// perms: على الهاتف وحده، فبيانات القائمة التي لا يسعها سطره تُقرأ هنا بالصلاحيات نفسها
export function PersonDetail({ p, onClose, why = null, remind = null, onReminded, onStep = null, perms = null }) {
  const [d, setD] = useState(null);
  const box = useRef(null);
  useEffect(() => { coordCall('coord.participant', { participant_id: p.id }).then(setD); }, [p.id]);
  useEffect(() => { box.current?.scrollIntoView?.({ block: 'nearest' }); box.current?.focus?.(); }, []);
  const x = d?.participant;
  // Escape يغلق اللوحة من داخلها، ولا يسابق نافذة فوقها
  const esc = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); onClose(); } };
  return (
    <section ref={box} onKeyDown={esc} tabIndex={-1} className="card op-panel op-person-detail" data-testid="org-person-detail" aria-labelledby="op-person-h">
      <div className="op-person-head">
        <h3 id="op-person-h">رحلة {p.full_name}</h3>
        <div className="op-person-nav">
          {onStep && <><button type="button" className="op-step" aria-label={V.prev} onClick={() => onStep(-1)}>↑</button><button type="button" className="op-step" aria-label={V.nextOne} onClick={() => onStep(1)}>↓</button></>}
          <button type="button" className="btn ghost sm op-lk" onClick={onClose}>إغلاق</button>
        </div>
      </div>
      {why && <div className="op-why" data-testid="org-person-why"><p>{ORG_STUCK_REASON_AR[why.reason]} <span className="op-bad">{V.since(why.days)}</span></p><small className="muted">{V.next}: {ORG_STUCK_NEXT_AR[why.reason]}</small>
        <RemindOne s={why} name={p.full_name} remind={remind} onDone={onReminded} /></div>}
      {perms && <PersonFacts p={p} perms={perms} />}
      {!d ? <p className="small muted" aria-live="polite">لحظة…</p>
        : !d.success ? <>{perms && <p className="small">الإنجاز {fmtPct(p.progress ?? 0)}{stageOf(p) ? ` · ${stageOf(p)}` : ''}</p>}<div className="alert err" role="alert">{d.message || 'تعذر عرض التفاصيل'}</div></>
        : <>
          <p className="small">الإنجاز {fmtPct(x.progress)}{x.stage ? ` · المرحلة الحالية: ${x.stage}` : stageOf(p) ? ` · ${stageOf(p)}` : ''}{x.milestones?.total ? ` · المعالم ${x.milestones.done} من ${x.milestones.total}${x.milestones.late ? ` (متأخر ${x.milestones.late})` : ''}` : ''}{x.last_login_at ? ` · آخر دخول ${fmt(x.last_login_at)}` : ''}</p>
          <ol className="op-person-stages">{x.stages.map((s) => (s.state ? (
            <li key={s.key} data-state={s.state} aria-current={['current', 'late', 'waiting'].includes(s.state) ? 'step' : undefined}>
              <b>{s.title}</b> <span className={`chip ${STEP_TONE[s.state] || ''}`}>{STEP_AR[s.state] || '·'}</span>{s.window?.from ? <small className="muted"> · {!s.window.to || fmt(s.window.from) === fmt(s.window.to) ? fmt(s.window.from) : `من ${fmt(s.window.from)} إلى ${fmt(s.window.to)}`}</small> : null}
            </li>
          ) : (
            <li key={s.key}>
              <details open={s.status === 'active'}>
                <summary><b>{s.title}</b> <span className={`chip ${STAGE_TONE[s.status] || ''}`}>{ITEM_AR[s.status] || s.status || '·'}</span>{s.total ? <small className="muted"> · {s.done} من {s.total}</small> : null}{s.window?.to ? <small className="muted"> · حتى {fmt(s.window.to)}</small> : null}</summary>
                <ul className="small">{s.items.map((r, i) => (
                  <li key={i}>{r.title}{!r.required ? <small className="muted"> (اختياري)</small> : null}: <span className={r.status === 'done' ? 'ok' : 'muted'}>{ITEM_AR[r.status] || r.status || '·'}</span>{r.completed_at ? <small className="muted"> · {fmt(r.completed_at)}</small> : null}</li>
                ))}</ul>
              </details>
            </li>
          )))}</ol>
          <PersonLedger pid={p.id} />
          <p className="small muted">{x.stages.some((s) => s.state) ? 'مواعيد البرنامج وموضعه منها، بلا تفاصيل عمله ولا إجاباته ولا ملفاته.' : 'رحلة المشارك كما يراها هو، بلا إجاباته ولا ملفاته.'} يُسجَّل كل اطلاع.</p>
        </>}
    </section>
  );
}

function PersonFacts({ p, perms }) {
  const mark = p.level_provisional ? ` (${PROVISIONAL_MARK_AR})` : '';
  const facts = [[P.job, p.job_title], [P.track, perms.scores && p.track_title && `${p.track_title}${p.track && !p.approved ? ` (${PROVISIONAL_MARK_AR})` : ''}`],
    ...(perms.scores ? DIMS.filter(([k]) => p.levels?.[k]).map(([k]) => [DIM_AR[k], `${lvl(p.levels[k])}${mark}`]) : []),
    [P.lane, p.tracks?.join('، ')], [P.pass, p.pass_tally], [P.last, perms.activity && (p.last_login_at ? V.ago(p.last_login_at) : P.never)],
    ['البريد', perms.contact && p.email && <a className="link" dir="ltr" href={`mailto:${p.email}`}>{p.email}</a>], ['الجوال', perms.contact && p.phone && <span dir="ltr">{p.phone}</span>]].filter(([, v]) => v);
  if (!facts.length) return null;
  return <div className="stp ov-lines op-folds"><Row h={4} title={P.about} value={p.job_title || null} data-testid="org-person-facts"><dl className="ov-ls">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></Row></div>;
}

// سجل الرحلة بنطاق المنسق (ملف الرحلة الموحد، المرحلة 5): بطلب صريح لا عند فتح الصفحة، من coord.participant نفسه وبواباته.
// الخادم يرسل الصفة وحدها بلا أسماء ولا ملاحظات ولا روابط، وأبواب المبادرة بإذنها ومفتاح الرؤية (journey-scope.js)
export function PersonLedger({ pid }) {
  const [st, setSt] = useState(null);
  const [box, keep] = useKeepFocus([st]);
  if (!st) return <button type="button" ref={box} className="btn ghost sm op-lk" data-testid="op-ledger-open" onClick={() => { keep(); setSt({ loading: true }); coordCall('coord.participant', { participant_id: pid, ledger: true }).then((r) => setSt(r?.success ? { list: r.participant?.ledger || [] } : { err: r?.message || 'تعذر عرض السجل' })); }}>{JS_AR.ledgerShow}</button>;
  if (st.loading) return <p className="small muted" aria-live="polite">{JS_AR.ledgerLoading}</p>;
  if (st.err) return <div className="alert err" role="alert" ref={box} tabIndex={-1}>{st.err}</div>;
  return (
    <>
      <JourneyLedgerList list={st.list} title={JS_AR.ledgerTitle} testId="op-ledger" className="op-ledger" btn={{ on: 'btn sm', off: 'btn ghost sm' }} muted="muted" chip="chip" />
      <button type="button" ref={box} className="btn ghost sm" onClick={() => { keep(); setSt(null); }}>{JS_AR.ledgerHide}</button>
    </>
  );
}

// خريطة كل دفعة حالية للجهة (تصور المرحلة 4، م5): دفعة الصفحة خريطتها وحدها، و«كل الدفعات» خريطة لكل دفعة تُفتح واحدة بعد واحدة،
// أولاها أكبرها عددًا كما يرسلها الخادم
const mapsOf = (d) => (d.journey_maps?.length > 1 ? d.journey_maps : null);
/** خريطة النطاق المعروض، أو null فتحل محلها أعمدة المراحل */
function mapFor(d, cohort) {
  if (!cohort) return d.journey_map || null;
  const maps = mapsOf(d);
  return (maps ? maps.find((m) => m.cohort_id === cohort)?.map : d.export_cohorts?.[0]?.cohort_id === cohort ? d.journey_map : null) || null;
}
export function CohortMaps({ d, cohort = null }) {
  const maps = mapsOf(d);
  const [open, setOpen] = useState(maps?.[0]?.cohort_id ?? null);
  if (!d.journey_map) return null;
  if (cohort || !maps) {
    const map = mapFor(d, cohort);
    return map ? <JourneyMap map={map} /> : null;
  }
  return (
    <section className="card op-maps" aria-labelledby="op-maps-h">
      <h2 id="op-maps-h" className="op-h">{V.maps}</h2>
      {maps.map((m) => (
        <div key={m.cohort_id}>
          <button type="button" className="btn ghost sm op-map-btn" aria-expanded={open === m.cohort_id} onClick={() => setOpen(open === m.cohort_id ? null : m.cohort_id)} data-testid="op-map"><b>{m.name}</b> <small className="muted">{countAr(m.members, 'مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركًا')}</small></button>
          {open === m.cohort_id && <JourneyMap map={m.map} />}
        </div>
      ))}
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
    if (r.success) { setMe(r); setBootError(''); }
    else if (coordSession.get()) setBootError(r.message);
    return r.success;
  };
  // بعد الدخول أو الموافقة: الهوية ولوحتها في طلب واحد كما في كل فتح (resume)، لا هوية ثم لوحة ثم استبيان
  const enter = async (r) => { if (r.consent_needed) setMe(r); else await resume(); };
  const start = async () => {
    // رابط البريد: /org/verify?e=...&t=...
    if (location.pathname === '/org/verify') {
      const q = new URLSearchParams(location.search);
      history.replaceState(null, '', '/org');
      const r = await coordCall('coord.auth-verify', { email: q.get('e'), link: q.get('t') });
      if (r.success) { coordSession.set(r.token); await enter(r); }
      // رابط مستعمل أو منتهٍ والجلسة في المتصفح نافذة (org-4): تُفتح اللوحة بها، وإلا يُعرض الخطأ وبريد الرابط معبأ لطلب رمز جديد
      else if (!(coordSession.get() && (await resume()))) { setBootError(''); setError(r.message); setEmail(q.get('e') || ''); }
    } else if (coordSession.get()) await resume();
    setBoot(false);
  };
  useEffect(() => {
    setCoordExpired((m) => { setMe(null); setBootError(''); setError(m || ''); });
    start();
  }, []);

  useDevicesLink(!!me && !me.consent_needed, coordCall, 'coord');
  const signedIn = async (r) => { coordSession.set(r.token); setBoot(true); await enter(r); setBoot(false); };
  const logout = async () => { if (await askSignOut('org')) { setMe(null); setBootError(''); } };

  if (boot) return <div className="center-load"><div className="spinner" aria-label="جارٍ التحميل" /></div>;
  if (!me && bootError) return (
    <div className="page narrow stack">
      <OrgHead onLogout={logout} />
      <ErrorBox message={bootError} onRetry={() => { setBootError(''); setBoot(true); resume().finally(() => setBoot(false)); }} />
    </div>
  );
  if (me?.consent_needed) return <PortalConsent role="coordinator" onAccept={async () => { const r = await coordCall('coord.consent'); if (r.success && !(await resume())) setMe(null); return r; }} />;
  return me ? <Dashboard me={me} onLogout={logout} /> : <SignIn onIn={signedIn} initialError={error} initialEmail={email} />;
}
