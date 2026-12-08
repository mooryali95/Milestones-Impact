// ════════════════════════════════════════════════════════════════
// لوحة الخبير: leaders.sunkvalue.com/x
// ════════════════════════════════════════════════════════════════
// يدخل الخبير المعتمد برمز البريد. يرى طلباته ومشاركيه المقبولين وجلساته
// وساعاته وتقييمه (بعد خمسة تقييمات)، ويقيّم المشارك، ويصدر شهادة ساعات خبرته.
// لا يرى سعر ساعته ولا تكلفته ولا ملاحظات الإدارة: الخادم لا يرسلها أصلًا.
import React, { useCallback, useEffect, useState } from 'react';
import { CapstoneReviewForm, DocJourney, openInitiative, SecondOpinionInbox } from './CapstoneReview.jsx';
import XpBulk from './XpBulk.jsx';
import { lazyRetry } from '../../../shared/ui/lazy-retry.js';
import SusCard from '../SusCard.jsx';
import AccountSwitch from '../AccountSwitch.jsx';
import { xpCall, xpSession } from '../api.js';
import { askConfirm } from '../ConfirmDialog.jsx';
import { askSignOut } from '../SignOutDialog.jsx';
import { HeaderActions } from '../TopBar.jsx';
import GoogleButton from '../GoogleButton.jsx';
import Captcha from '../Captcha.jsx';
import { captchaGate } from '../captcha.js';
import { Notice, POPUP_BLOCKED, Skel, useNotice } from '../ui.jsx';
import { CONTACT_EMAIL, countAr, EXPERT_ROLE_AR, ORPHAN_REASON, PORTAL_ROLE_AR, REFERRED_AR, RETURN_COUNT_AR, rubricLevelAr, RUBRIC_SCALE, STAFF_MESSAGES_TEXT } from '../../../supabase/functions/leaders-api/labels.js';
import MessageCenter from './MessageCenter.jsx';
import PanelWork from './PanelWork.jsx';
import { assignmentScopeAr, codeDigits, MIN_RATINGS, cohortPeriodAr, readExpertInvite } from '../../../supabase/functions/leaders-api/logic.js';
import { chapterNoteOnly, isGateModel, readAllConfirm, readCapAr, readingByModel, readingList } from '../../../supabase/functions/leaders-api/model-review.js';
import { AnswerVal } from './ModelAnswers.jsx';
import { queueCutAr, ROSTER_MAX, rosterLineAr } from '../../../supabase/functions/leaders-api/peer.js';
import { readFullThenLite, readWithRetry, transientFail, triageBoard, waitAgeAr, waitingAction } from '../xp-triage.js';
import ExpertApply from './ExpertApply.jsx';
import PortalConsent, { RatersAwaiting } from '../PortalConsent.jsx';
import OtherDoors, { DoorButtons, doorsFromCode } from '../Doors.jsx';
// الملف وصفحة القرار شاشتان مستقلتان تُحمَّلان عند فتحهما (تقسيم حزمة الخبير، تقرير خبراء الوثيقة المرحلة 3)
const ExpertFile = lazyRetry(() => import('./ExpertFile.jsx'));
const ExpertDecision = lazyRetry(() => import('./ExpertDecision.jsx'));
import { SessionForm } from './ContactActions.jsx';
import { CONTACT_AR } from '../../../supabase/functions/leaders-api/contact.js';
import { parseXpRoute, replaceXpQuery, xpDecidePath, xpPath } from '../xp-route.js';
import Advisor360 from './Advisor360.jsx';
import SupervisorOverview from './SupervisorOverview.jsx';
import ResidueFlag from '../ResidueFlag.jsx';
import { xpActionAnchor } from './xp-anchors.js';
import { flagsOf } from '../features.js';
import { HALL_UI_APP } from '../../../shared/hall/hall-ui.js';
// القاعة والرمز وورقتا الحضور والجلسة الجماعية لا يحتاجها كل خبير ولا كل زيارة: تُحمَّل عند ظهورها (تقسيم حزمة الخبير)
const HallControl = lazyRetry(() => import('../../../shared/hall/HallControl.jsx'));
const PresenterQr = lazyRetry(() => import('../../../shared/ui/PresenterQr.jsx'));
const AttendanceSheet = lazyRetry(() => import('../../../shared/ui/AttendanceSheet.jsx'));
const GroupSessionSheet = lazyRetry(() => import('../../../shared/ui/GroupSessionSheet.jsx'));
import { COMMITTEE_AR } from '../../../supabase/functions/leaders-api/committees.js';
import { hashRef } from '../../../shared/master-book/reader.js';
import EmailInput from '../../../shared/ui/EmailInput.jsx';
import { filterRoster, GROUP_BY_AR, groupRoster, rosterFacets } from '../roster-facets.js';
import CohortMap from './CohortMap.jsx';
import ParticipantsDownload from '../ParticipantsDownload.jsx';
import { cohortAr, daysObjAr, participantsAr } from '../../../supabase/functions/leaders-api/labels.js';
import { hasBulk, roleBadgeAr, showReviews, teamCapNote, teamCounts } from '../xp-team.js';

// الكتاب الأم لأعضاء لجنتي المحتوى والقياس: القارئ المشترك مع اللوحة، يُحمَّل عند فتحه فقط
// ملف الكتاب الأم بعد نشر أحدث: محاولة ثانية ثم إعادة تحميل واحدة (shared/ui/lazy-retry.js)
const XP_MESSAGES = { list: 'xp.messages', read: 'xp.messages-read', prefs: 'xp.mail-prefs', done: 'xp.messages-done' };
const MasterBook = lazyRetry(() => import('../../../shared/master-book/MasterBook.jsx'));
const BOOK_API = {
  get: () => xpCall('xp.book'),
  add: (b) => xpCall('xp.book-comment', b),
  del: (id) => xpCall('xp.book-comment-delete', { id }),
  status: () => Promise.resolve({ success: false, message: 'حسم التعليقات للإدارة' }),
};

const HALL_ACTION = { state: 'xp.hall', open: 'xp.hall-open', step: 'xp.hall-step', split: 'xp.hall-split', assign: 'xp.hall-assign', close: 'xp.hall-close' };

// رابط الدعوة: /x#invite=<البريد>.<الرمز> يُقرأ مرة بصيغة الخادم نفسها (readExpertInvite)، ثم يُتحقق منه بمسار الرمز نفسه.
// يُمسح من الشريط صالحًا كان أو تالفًا، فلا يبقى الرمز في العنوان ولا في سجل المتصفح
const INVITE_STALE = 'رابط الدعوة استُخدم أو انتهى. ادخل ببريدك، ونرسل لك رمزًا.';
const INVITE_BROKEN = 'رابط الدعوة غير مكتمل. ادخل ببريدك، ونرسل لك رمزًا.';
function takeInvite() {
  if (!location.hash.startsWith('#invite=')) return null;
  const invite = readExpertInvite(location.hash);
  history.replaceState(null, '', location.pathname + location.search);
  return invite || { broken: true };
}

// قبل الاعتماد: المدعو يستكمل ملفه، ومن أرسله يرى أنه بانتظار المراجعة ويعدّله إن شاء
// reviewer: عضو لجنة مدعو بلا دور في الرحلة، يؤكد اسمه ونبذته وإطاره وحدها، وبعد اعتماده يُفتح له الكتاب
function Onboarding({ expert, onOut, reload, reviewer = false }) {
  const [edit, setEdit] = useState(expert.status === 'invited');
  return (
    <div className="page narrow">
      <p className="eyebrow">بوابة الخبراء</p>
      <HeaderActions><AccountSwitch here="expert" doors={expert.switch_to} doSwitch={(to) => xpCall('xp.switch', { to })} />
        <button className="link small logout" onClick={async () => { if (await askSignOut('expert')) onOut(); }}>خروج</button></HeaderActions>
      {edit
        ? <ExpertApply expert={expert} reviewer={reviewer} save={(v) => xpCall('xp.profile-save', v)} onSaved={() => { setEdit(false); reload(); }} />
        : <div className="card milestone-card stack">
            <div className="badge"><span>✓</span></div>
            <h1 className="as-h2">ملفك بانتظار الاعتماد</h1>
            {reviewer
              ? <p className="muted">شكرًا {expert.full_name}. نعتمد عضويتك ونراسلك على {expert.email} حين يُفتح لك الكتاب الأم في هذه البوابة.</p>
              : <p className="muted">شكرًا {expert.full_name}. نراجع ملفك ونراسلك على {expert.email} حين تُفعَّل لوحتك، وفيها طلبات الخدمة وجلساتك وساعاتك.</p>}
            <button className="btn ghost" onClick={() => setEdit(true)}>عدّل ملفك</button>
          </div>}
    </div>
  );
}

const fmt = (d) => (d ? new Date(d).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }) : '·');
const when = (d) => new Date(d).toLocaleString('ar-SA-u-ca-gregory-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const left = (iso) => { const h = Math.max(0, Math.round((Date.parse(iso) - Date.now()) / 36e5)); return h >= 1 ? `${h} ساعة` : 'أقل من ساعة'; };

function SignIn({ onIn, initialEmail = '' }) {
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [step, setStep] = useState('email');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [doors, setDoors] = useState([]);
  // الخادم يطلب التحقق البشري قبل كل رمز: تظهر الأداة، وتعيد الطلب وحدها حين تكتمل (كما في دخول المشارك والجهة)
  const [captchaKey, setCaptchaKey] = useState(null);
  const send = async (e, captcha) => {
    e?.preventDefault(); setBusy(true); setErr('');
    const r = await xpCall('xp.auth-start', { email, captcha });
    setBusy(false);
    if (r.code === 'captcha') { const g = captchaGate(r, captcha); setCaptchaKey(g.box); return setErr(g.error); }
    setCaptchaKey(null);
    if (r.success) setStep('code'); else setErr(r.message);
  };
  const verify = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    const r = await xpCall('xp.auth-verify', { email, code });
    setBusy(false);
    if (r.success) { xpSession.set(r.token); onIn(); } else setErr(r.message);
  };
  return (
    <div className="page narrow">
      <form className="card stack xpp-in" onSubmit={step === 'email' ? send : verify}>
        <p className="eyebrow">بوابة الخبراء</p>
        <h1 className="as-h2">لوحة الخبير</h1>
        <p className="muted">{step === 'email' ? 'أدخل بريدك المسجل في شبكة الخبراء، ونرسل لك رمز دخول.' : `أرسلنا رمزًا إلى ${email} إن كان مسجلًا في شبكة الخبراء. وإن كان مسجلًا في بوابة أخرى، يصلك بريد يدلّك عليها.`}</p>
        {step === 'email'
          ? <label className="field"><span>البريد الإلكتروني</span><EmailInput className="input" dir="ltr" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          : <label className="field"><span>رمز التحقق</span><input className="input" dir="ltr" inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(codeDigits(e.target.value))} /></label>}
        {err && <div className="alert err" role="alert">{err}<DoorButtons doors={doors} /></div>}
        {step === 'email' && captchaKey && <Captcha key={captchaKey.n} siteKey={captchaKey.site} onToken={(t) => send(null, t)} />}
        <button className="btn" disabled={busy}>{busy ? 'لحظة…' : step === 'email' ? 'أرسل الرمز' : 'دخول'}</button>
        {step === 'code' && <button type="button" className="link small" onClick={() => { setStep('email'); setCode(''); }}>غيّر البريد</button>}
        {step === 'email' && <>
          <div className="divider">أو</div>
          <GoogleButton disabled={busy} onCredential={async (credential) => {
            setBusy(true); setErr('');
            const r = await xpCall('xp.auth-google', { credential });
            setBusy(false);
            if (r.success) { xpSession.set(r.token); onIn(); } else { setErr(r.message); setDoors(doorsFromCode(r.code)); }
          }} />
          <p className="small muted">بحساب Google بالبريد نفسه المسجل في شبكة الخبراء.</p>
          <p className="small muted">لست في الشبكة بعد؟ <a className="link" href="/expert">قدّم طلب الانضمام</a></p>
          <OtherDoors here="expert" />
        </>}
      </form>
    </div>
  );
}

function RateParticipant({ item, criteria, onDone }) {
  const [v, setV] = useState({});
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const keys = Object.keys(criteria);
  const send = async () => {
    setBusy(true);
    const r = await xpCall('xp.rate', { kind: item.kind, id: item.id, scores: v, comment });
    setBusy(false);
    if (r.success) onDone(); else setErr(r.message);
  };
  return (
    <div className="xpp-rate">
      {keys.map((k) => (
        <div key={k} className="rx-row" role="radiogroup" aria-label={criteria[k]}><span>{criteria[k]}</span>
          <span className="rx-stars">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={v[k] === n} aria-label={`${n} من 5`} className={n <= (v[k] || 0) ? 'on' : ''} onClick={() => setV({ ...v, [k]: n })}>★</button>)}</span>
        </div>
      ))}
      <textarea className="input" rows={2} maxLength={1000} placeholder="ملاحظة للبرنامج عن تقدّمه (اختياري، لا يراها المشارك)" value={comment} onChange={(e) => setComment(e.target.value)} />
      {err && <div className="alert err small" role="alert">{err}</div>}
      <button className="btn sm" disabled={busy || !keys.every((k) => v[k])} onClick={send}>{busy ? 'لحظة…' : 'احفظ التقييم'}</button>
    </div>
  );
}


// المستشار الأساسي: نماذج مشاركي دفعته بانتظار تقييمه، بالمعيار نفسه في لوحة الإدارة
// H8: الجدول يُقرأ جدولًا بأعمدته (AnswerVal في ModelAnswers.jsx، القارئ نفسه في ملف المشارك M4)
// «بوابتان، والباقي ملاحظات» (قرار المالك 2026-11-23): التسليم محتسب للمشارك، والمستشار يقرأ ويكتب ملاحظة أو يطلب تعديلًا.
// «للقراءة» مجمّعة بالمشارك والأحدث أولًا مع «قرأتها كلها»، وبطاقة المبادرة وحدها اعتماد أو إعادة (model-review.js)
// H9: الزر المعطل لا يُظهر title في أغلب المتصفحات ولا يصله قارئ الشاشة، فالسبب على غلافه وسطر مرئي مربوط به
const RETURN_NEEDS_NOTE_AR = 'اكتب ملاحظة تشرح المطلوب تعديله أولًا';
// H10: السطر محجوز المكان (text) ظاهرًا أو مخفيًا، فلا يتحرك صف الأزرار مع أول حرف يُكتب
function DisabledWhy({ why, text = why, id, children }) {
  if (!text) return children;
  return <span className="xpp-why" title={why || undefined}>{React.cloneElement(children, why ? { 'aria-describedby': id } : {})}<small id={id} className="muted" aria-hidden={why ? undefined : true} style={why ? undefined : { visibility: 'hidden' }}> {text}</small></span>;
}

// R7: قسم تعذّر جلبه (انقطاع الشبكة أو انشغال الخادم) يقول ذلك ويعيد المحاولة وحده، ولا يُسقط بقية اللوحة ولا يختفي صامتًا
const canRetry = transientFail;
function RetryLine({ res, onRetry }) {
  const [busy, setBusy] = useState(false);
  const again = async () => { setBusy(true); try { await onRetry(); } finally { setBusy(false); } };
  return (
    <p className="muted small" role="alert">{res.message}{canRetry(res) && <> <button type="button" className="btn ghost sm" disabled={busy} onClick={again}>{busy ? 'جارٍ المحاولة…' : 'أعد المحاولة'}</button></>}</p>
  );
}
function SectionRetry({ title, res, onRetry }) {
  return <section className="card stack" aria-label={title}><h2 className="as-h3">{title}</h2><RetryLine res={res} onRetry={onRetry} /></section>;
}

// لوحة الفرز (المرحلة 2): «ينتظرني» و«عالقون» و«متأخرون فعليًا» من صندوق الخبير وحده (xp-triage.js)
const TRIAGE_CAP = 5;
function TriageBoard({ queue, onOpen, onAnchor }) {
  // العمود الموسَّع في العنوان (?col=): الرجوع من ملف أو نسخ الرابط يعيده كما كان (H16)
  const [more, setMore] = useState(() => { const c = parseXpRoute(location.pathname, location.search).col; return c ? { [c]: true } : {}; });
  const [note, say] = useNotice();
  const [sent, setSent] = useState({});
  const [nudging, setNudging] = useState(null);
  const b = triageBoard(queue);
  if (!b || (!b.waiting.length && !b.idle.length && !b.late.length)) return null;
  const nudge = async (x) => {
    if (!(await askConfirm(`يصل ${x.name || 'المشارك'} تذكير باسمك بخطوته التالية. أرسله؟`, { ok: 'أرسل التذكير' }))) return;
    if (nudging) return;
    setNudging(x.participant_id);
    const r = await xpCall('xp.nudge', { participant_ids: [x.participant_id] }).finally(() => setNudging(null));
    if (r.success && r.sent) { setSent((m) => ({ ...m, [x.participant_id]: true })); say('أُرسل التذكير باسمك.'); }
    else say(r.success ? 'لم يُرسل: لا تذكير يناسبه الآن أو ذُكّر مؤخرًا. تجد التفصيل في ملفه.' : r.message, true);
  };
  const remind = (x) => x.mentor && (sent[x.participant_id]
    ? <span className="chip ok">ذُكّر</span>
    : <button type="button" className="btn ghost sm" disabled={!!nudging} onClick={() => nudge(x)}>{nudging === x.participant_id ? 'جارٍ الإرسال…' : 'ذكّر'}</button>);
  const col = (key, title, list, empty, card) => {
    const shown = more[key] ? list : list.slice(0, TRIAGE_CAP);
    return (
      <div className="stack xpp-triage-col" data-testid={`triage-${key}`}>
        <p className="small"><b>{title}</b> <span className="muted">· {list.length}</span></p>
        {!list.length ? <p className="muted small">{empty}</p> : shown.map(card)}
        {shown.length < list.length && <button type="button" className="link small" onClick={() => { setMore((m) => ({ ...m, [key]: true })); replaceXpQuery({ col: key }); }}>اعرض الكل ({list.length})</button>}
      </div>
    );
  };
  return (
    <section className="card stack" aria-labelledby="xp-triage">
      <h2 className="as-h3" id="xp-triage">مطلوب منك الآن</h2>
      <Notice note={note} onClose={() => say(null)} reveal />
      {queue?.truncated && <p className="small muted" role="note">{queueCutAr(queue)}</p>}
      <div className="xpp-cols">
        {col('waiting', 'ينتظرني', b.waiting, 'لا شيء ينتظرك الآن.', (x, i) => {
          const a = waitingAction(x);
          return (
            <div key={`${x.participant_id || x.request_id}-${x.key}-${i}`} className="xpp-person">
              <div className="row between"><b>{x.name || 'عرض خدمة'}</b>
                <button type="button" className="btn ghost sm" onClick={() => { if (a.kind === 'file' && x.participant_id) onOpen(x.participant_id); else if (onAnchor(a.anchor || 'xp-mine') === false) say('لم يعد هذا معروضًا في اللوحة، فحدّث الصفحة لترى أحدث ما ينتظرك.', true); }}>{a.label}</button></div>
              <small className="muted">{x.text}{x.days != null ? ` · ${waitAgeAr(x.days)}` : ''}</small>
            </div>
          );
        })}
        {col('idle', 'عالقون', b.idle, 'لا أحد بلا تقدم منذ أسبوع.', (x) => (
          <div key={x.participant_id} className="xpp-person">
            <div className="row between"><b>{x.name}</b>
              <span className="row">{remind(x)}<button type="button" className="btn ghost sm" onClick={() => onOpen(x.participant_id)}>افتح الملف</button></span></div>
            <small className="muted">بلا تقدم {waitAgeAr(x.days)}</small>
          </div>
        ))}
        {col('late', 'متأخرون فعليًا', b.late, 'لا معالم متأخرة عن موعدها.', (x) => (
          <div key={x.participant_id} className="xpp-person">
            <div className="row between"><b>{x.name}</b>
              <span className="row">{remind(x)}<button type="button" className="btn ghost sm" onClick={() => onOpen(x.participant_id)}>افتح الملف</button></span></div>
            <small className="muted">«{x.title}» متأخر {countAr(x.days, 'يومًا واحدًا', 'يومين', 'أيام', 'يومًا')}</small>
          </div>
        ))}
      </div>
    </section>
  );
}

// rev: عداد مراجعة اللوحة؛ كل كتابة في أي قسم تزيده (onChanged) فتعيد الأقسام الشقيقة جلب حالها
function AdvisorReviews({ initial, rev = 0, onChanged, onDecide = null, onFile = null }) {
  const [d, setD] = useState(initial ?? null);
  const [open, setOpen] = useState(null);
  const [f, setF] = useState({ rating: 0, feedback: '', keep: false });
  const [busy, setBusy] = useState(false);
  const [note, say] = useNotice();
  // H12: «حسب المشارك» (الافتراضي، مع «قرأتها كلها») أو «حسب النموذج»: تسليمات نموذج واحد متتالية والمعيار بجانبها و«التالي»
  const [by, setBy] = useState(() => (parseXpRoute(location.pathname, location.search).read === 'model' ? 'model' : 'participant'));
  // H10: مجموعة «قرأتها كلها» تبقى مكانها صفًّا «تم ✓» لحظة قبل التحديث، فلا تقفز القائمة تحت المؤشر
  const [readDone, setReadDone] = useState(null);
  // بوابة المشرف العام (م3): «المحال إليّ» يقصر القائمة على من وصله بالمستوى الثالث، والسبب بجانب كل منتظر
  const [onlyRef, setOnlyRef] = useState(false);
  const load = () => readWithRetry(() => xpCall('xp.reviews')).then(setD);
  useEffect(() => { if (!initial || rev) load(); }, [rev]);
  const changed = () => (onChanged ? onChanged() : load());
  if (canRetry(d)) return <SectionRetry title="راجع" res={d} onRetry={load} />;
  if (!showReviews(d)) return null;
  // فرق الخبراء (المرحلة 1): «للاطلاع» عدد منفصل عن «بانتظار قراري»، ولا يدخل العدّ القائم ولا الصندوق
  const team = teamCounts(d);
  // مبادرات الفريق: ما يقرّره النائب المعتمد أولًا ثم ما يطّلع عليه، وكل صف يفتح لوحة المراجعة (القراءة وحدها لمن لا يقرّر)
  const teamErr = d.team_error && <p className="small muted" role="status" data-testid="xp-team-error">تعذّر تحميل مبادرات الفريق. <button type="button" className="link small" onClick={load}>حاول مرة أخرى</button></p>;
  const capNote = teamCapNote(d);
  const teamList = (d.team_items || []).length > 0 && (
    <div className="stack" style={{ gap: 6 }} data-testid="xp-team-items">{capNote && <small className="muted" data-testid="xp-team-cap">{capNote}</small>}{d.team_items.map((c) => (
      <div key={`t:${c.participant_id}`} className="xpp-torate">
        <div className="row between"><span><b>{c.participants?.full_name}</b> · وثيقة المبادرة <small className="muted">{fmt(c.submitted_at)}</small> <span className="chip">{c.can_decide ? roleBadgeAr({ my_role: 'deputy_approved' }) : 'للاطلاع'}</span></span>
          {open !== `team:${c.participant_id}` && <button className="btn ghost sm" onClick={() => setOpen(`team:${c.participant_id}`)}>{c.can_decide ? 'اقبل أو أعد' : 'اطّلع'}</button>}</div>
        {open === `team:${c.participant_id}` && <CapstoneReviewForm teamOnly pid={c.participant_id} onClose={() => setOpen(null)} onDone={(m) => { setOpen(null); say(m); changed(); }} />}
      </div>
    ))}</div>
  );
  // التقييم الختامي المرفوع الذي يقرّره نائبًا (قرار الشهادة 2ب): الصف يفتح ملف المشارك، وفيه الاعتماد أو الإعادة
  const teamFinals = (d.team_finals || []).length > 0 && onFile && (
    <div className="stack" style={{ gap: 6 }} data-testid="xp-team-finals">{d.team_finals.map((x) => (
      <div key={`tf:${x.participant_id}`} className="xpp-torate">
        <div className="row between"><span><b>{x.participants?.full_name}</b> · التقييم الختامي <small className="muted">{fmt(x.submitted_at)}</small> <span className="chip">{roleBadgeAr({ my_role: 'deputy_approved' })}</span></span>
          <button className="btn ghost sm" onClick={() => onFile(x.participant_id)}>اعتمد أو أعد</button></div>
      </div>
    ))}</div>
  );
  if (!d.advisor) return (
    <section className="card stack" aria-labelledby="xp-reviews">
      <h2 className="as-h3" id="xp-reviews">مبادرات فريقي</h2>
      <Notice note={note} onClose={() => say(null)} reveal />
      {team && <p className="small muted" data-testid="xp-team-read">{team.line}</p>}
      {teamErr}
      {teamList}
      {teamFinals}
      {hasBulk(d) && <XpBulk onChanged={changed} />}
    </section>
  );
  const refCount = new Set([...(d.items || []), ...(d.capstones || [])].filter((x) => x.referred).map((x) => x.participant_id)).size;
  const keep = (x) => !onlyRef || !!x.referred || x.status !== 'submitted';
  const { groups, gates } = readingList(d.items.filter(keep));
  const caps = (d.capstones || []).filter(keep);
  const refBadge = (x) => (x.referred ? <span className="chip warn" title={ORPHAN_REASON[x.referred] || undefined} data-testid="xp-referred">{REFERRED_AR.badge}{ORPHAN_REASON[x.referred] ? ` · ${ORPHAN_REASON[x.referred]}` : ''}</span> : null);
  const models = by === 'model' ? readingByModel(d.items) : [];
  // العدد من الخادم الدقيق بلا حساب الاختبار (pending_counted + capstones_counted، كبندي الصندوق) لا من المعروض، فالسقف لا يُنقصه صامتًا
  const shownRead = groups.reduce((n, g) => n + g.items.length, 0) + gates.length;
  const waiting = (d.pending_counted ?? d.pending_total ?? shownRead) + (d.capstones_counted ?? d.capstones_total ?? caps.length);
  const capLine = readCapAr(d.pending_shown ?? shownRead, d.pending_total);
  // «التالي»: يفتح التسليم الذي يلي المفتوح في النموذج نفسه
  const nextOf = (x) => { const m = models.find((mm) => mm.items.some((y) => y.id === x.id)); const i = m ? m.items.findIndex((y) => y.id === x.id) : -1; return m && i >= 0 ? m.items[i + 1] || null : null; };
  const openItem = (x) => { setOpen(x ? x.id : null); setF({ rating: 0, feedback: '', keep: false }); };
  const done = d.items.filter((x) => x.status !== 'submitted').slice(0, 8);
  const send = async (x, status) => {
    const gate = isGateModel(x.learning_models?.key);
    if (status === 'returned' && !f.feedback.trim()) { say(RETURN_NEEDS_NOTE_AR, true); return; }
    setBusy(true); say(null);
    // H9: في الإعادة يختار الخبير تعليق الاحتساب حتى يعيد التسليم (الافتراضي) أو إبقاءه محتسبًا
    const r = await xpCall('xp.review', { id: x.id, status, rating: f.rating || null, feedback: f.feedback, ...(status === 'returned' && !gate ? { keep_counted: !!f.keep } : {}) });
    setBusy(false);
    if (r.success) { const nx = by === 'model' ? nextOf(x) : null; openItem(nx); say(status === 'returned' ? (gate ? 'أُعيدت البطاقة للمشارك بملاحظتك.' : f.keep ? 'أُعيد للمشارك ليعدّله، ويبقى محتسبًا له.' : 'أُعيد للمشارك ليعدّله، ويُعلَّق احتسابه حتى يعيد تسليمه.') : (gate ? 'اعتُمدت البطاقة.' : 'حُفظت ملاحظتك.')); changed(); } else say(r.message, true);
  };
  // H10: إجراء جماعي بلا تراجع، فيُؤكَّد بعدد ما سيُعلَّم مقروءًا. البطاقات (البوابات) خارجه
  const readAll = async (g) => {
    if (!(await askConfirm(readAllConfirm(g), { ok: 'علّمها مقروءة' }))) return;
    setBusy(true); say(null);
    const r = await xpCall('xp.review-bulk', { participant_id: g.id });
    setBusy(false);
    if (r.success) { say(`عُلّم ما سلّمه ${g.name} مقروءًا.`); setReadDone(g.id); setTimeout(() => { setReadDone(null); changed(); }, 1200); } else say(r.message, true);
  };
  const item = (x, inModel = false) => {
    const gate = isGateModel(x.learning_models?.key);
    const nx = inModel ? nextOf(x) : null;
    return (
      <div key={x.id} className="xpp-torate">
        <div className="row between"><span>{(gate || inModel) && <b>{x.participants?.full_name} · </b>}{!inModel && <b>{x.learning_models?.title_ar}</b>} <small className="muted">{fmt(x.submitted_at)}</small> {refBadge(x)}</span>
          {open !== x.id && <button className="btn ghost sm" onClick={() => openItem(x)}>{gate ? 'اعتمد أو أعد' : 'اقرأ'}</button>}</div>
        {open === x.id && (
          <div className="stack" style={{ gap: 8 }}>
            {!inModel && <ResidueFlag fields={x.learning_models?.fields} answers={x.answers} />}
            <dl className="adv-answers">{(inModel ? [] : x.learning_models?.fields || []).map((fl) => <React.Fragment key={fl.key}><dt>{fl.label || fl.key}</dt><dd><AnswerVal field={fl} value={x.answers?.[fl.key]} /></dd></React.Fragment>)}</dl>
            {/* D08: السلّم الرباعي الواحد بأسمائه ومراسيه، كما في أداة المراجع في اللوحة. في النموذج العادي اختياري */}
            <div className="rx-scale" role="radiogroup" aria-label="التقدير">{RUBRIC_SCALE.levels.map((l) => (
              <button key={l.n} type="button" role="radio" aria-checked={f.rating === l.n} className={f.rating === l.n ? 'on' : ''} onClick={() => setF({ ...f, rating: f.rating === l.n && !gate ? 0 : l.n })}>
                <b>{l.ar}</b><small>{l.anchor_ar}</small></button>
            ))}</div>
            <textarea className="input" rows={3} maxLength={4000} placeholder={gate ? 'ملاحظاتك المكتوبة للمشارك' : 'ملاحظتك للمشارك (تلزم لطلب التعديل، ويكفي «قرأته» بدونها)'} value={f.feedback} onChange={(e) => setF({ ...f, feedback: e.target.value })} />
            <div className="row">{gate
              ? <><button className="btn sm" disabled={busy || !f.rating} onClick={() => send(x, 'reviewed')}>اعتمد</button>
                <DisabledWhy why={f.feedback.trim() ? null : RETURN_NEEDS_NOTE_AR} text={RETURN_NEEDS_NOTE_AR} id={`why-${x.id}`}><button className="btn ghost sm" disabled={busy || !f.feedback.trim()} onClick={() => send(x, 'returned')}>أعده بملاحظة</button></DisabledWhy></>
              : <><button className="btn sm" disabled={busy} onClick={() => send(x, 'reviewed')}>{f.feedback.trim() || f.rating ? 'أرسل الملاحظة' : 'قرأته'}</button>
                {/* فصل في وثيقة المبادرة: ملاحظة لا إعادة («الوثيقة الحية»، chapterNoteOnly) */}
                {!chapterNoteOnly(x.learning_models) && <DisabledWhy why={f.feedback.trim() ? null : RETURN_NEEDS_NOTE_AR} text={RETURN_NEEDS_NOTE_AR} id={`why-${x.id}`}><button className="btn ghost sm" disabled={busy || !f.feedback.trim()} onClick={() => send(x, 'returned')}>يحتاج تعديلًا</button></DisabledWhy>}</>}
              <button className="link small" onClick={() => setOpen(null)}>إلغاء</button>
              {nx && <button className="link small" onClick={() => openItem(nx)}>التالي ←</button>}</div>
            {!gate && !chapterNoteOnly(x.learning_models) && (
              <div className="stack" style={{ gap: 4 }}>
                <fieldset className="row wrap small" aria-label="الاحتساب عند طلب التعديل"><legend className="small">إن طلبت تعديلًا:</legend>
                  <label><input type="radio" name={`keep-${x.id}`} checked={!f.keep} onChange={() => setF({ ...f, keep: false })} /> {RETURN_COUNT_AR.suspend}</label>
                  <label><input type="radio" name={`keep-${x.id}`} checked={!!f.keep} onChange={() => setF({ ...f, keep: true })} /> {RETURN_COUNT_AR.keep}</label>
                </fieldset>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };
  return (
    <section className="card stack" aria-labelledby="xp-reviews">
      <h2 className="as-h3" id="xp-reviews">راجع <small className="muted">· <bdi>{waiting}</bdi></small></h2>
      <p className="small muted">أنت مستشار هؤلاء المشاركين. ما يسلّمونه يُحتسب لهم فورًا، ويصلك ملخصه مرة في اليوم؛ اقرأ واكتب ملاحظة أو اطلب تعديلًا. بطاقة المبادرة وحدها تنتظر اعتمادك وتصلك فور تسليمها.</p>
      <Notice note={note} onClose={() => say(null)} reveal />
      {d.supervisor && refCount > 0 && <div className="seg-opts" role="radiogroup" aria-label={REFERRED_AR.filter} data-testid="xp-referred-filter">
        {[[false, REFERRED_AR.all], [true, `${REFERRED_AR.filter} · ${refCount}`]].map(([k, l]) => <button key={String(k)} type="button" role="radio" aria-checked={onlyRef === k} className={onlyRef === k ? 'on' : ''} onClick={() => { setOnlyRef(k); setOpen(null); }}>{l}</button>)}
      </div>}
      {!waiting && <p className="muted small">لا شيء ينتظر القراءة الآن.</p>}
      {team && <p className="small muted" data-testid="xp-team-read">مبادرات فريقي: بانتظار قراري <bdi>{(d.capstones_counted ?? caps.length) + team.toDecide}</bdi> · {team.line}</p>}
      {teamErr}
      {teamList}
      {teamFinals}
      {/* وثيقة المبادرة المسلّمة بوابة (R2، القسم 11): تُقرأ وتُقبل بالمعيار أو تُعاد من هنا أو من ملف المشارك */}
      {caps.length > 0 && <div className="stack" style={{ gap: 6 }}><b className="small">وثائق مبادرات بانتظار مراجعتك</b>{caps.map((c) => (
        <div key={c.participant_id} className="xpp-torate">
          <div className="row between"><span><b>{c.participants?.full_name}</b> · وثيقة المبادرة <small className="muted">{fmt(c.submitted_at)}{c.revisions ? ` · بعد تحسين ${c.revisions}` : ''}</small> {refBadge(c)}</span>
            {/* صفحة القرار (المرحلة 3): الوثيقة والمعيار والقرار جنبًا إلى جنب. النافذة والقرار في البطاقة يبقيان خيارًا ثانويًا */}
            <span className="row">{onDecide && <button type="button" className="btn sm" onClick={() => onDecide(c.participant_id)} data-testid="xp-open-decide">راجع وقرر</button>}
              <button type="button" className="link small" onClick={async () => { const m = await openInitiative(c.participant_id); if (m) say(m, true); }}>اقرأ ↗</button>
              {open !== `cap:${c.participant_id}` && <button className={onDecide ? 'link small' : 'btn ghost sm'} onClick={() => setOpen(`cap:${c.participant_id}`)}>{onDecide ? 'قرار سريع هنا' : 'راجع وقرر'}</button>}</span></div>
          {open === `cap:${c.participant_id}` && <CapstoneReviewForm pid={c.participant_id} onClose={() => setOpen(null)} onDone={(m) => { setOpen(null); say(m); changed(); }} />}
          {/* مسيرة الوثيقة بجانب القرار (المرحلة الأولى): خط الأساس مقابل المرسلة، مطوية حتى تُطلب */}
          {open === `cap:${c.participant_id}` && <DocJourney pid={c.participant_id} />}
        </div>
      ))}</div>}
      {/* الإجراءات الجماعية على مبادرات مشاركيه (المرحلة 5): اعتماد المقبولة وتذكير من يكتب */}
      <XpBulk onChanged={changed} />
      {gates.length > 0 && <div className="stack" style={{ gap: 6 }}><b className="small">بطاقات بانتظار اعتمادك</b>{gates.map((x) => item(x))}</div>}
      {capLine && <p className="small muted" role="note">{capLine}</p>}
      {groups.length > 0 && <div className="seg-opts" role="radiogroup" aria-label="ترتيب القراءة">
        {[['participant', 'حسب المشارك'], ['model', 'حسب النموذج']].map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={by === k} className={by === k ? 'on' : ''} onClick={() => { setBy(k); setOpen(null); replaceXpQuery({ read: k === 'model' ? 'model' : null }); }}>{l}</button>)}
      </div>}
      {by === 'participant' && groups.map((g) => (
        <div key={g.id} className="stack" style={{ gap: 6 }}>
          {readDone === g.id
            ? <div className="row between" data-testid="read-done"><b>{g.name}</b><span className="chip ok">تم ✓</span></div>
            : <><div className="row between"><b>{g.name}</b><button className="btn ghost sm" disabled={busy || !!readDone} onClick={() => readAll(g)}>قرأتها كلها</button></div>
              {g.items.map((x) => item(x))}</>}
        </div>
      ))}
      {by === 'model' && models.map((m) => (
        <div key={m.key} className="stack" style={{ gap: 6 }}>
          <b>{m.title} <small className="muted">· {m.items.length}</small></b>
          {/* القارئ: إجابات المفتوح بأسئلة النموذج الثابتة فوق، ثم تسليمات الدفعة متتالية */}
          {m.items.some((x) => x.id === open) && (() => { const x = m.items.find((y) => y.id === open); return (
            <><ResidueFlag fields={m.model?.fields} answers={x.answers} />
            <dl className="adv-answers">{(m.model?.fields || []).map((fl) => <React.Fragment key={fl.key}><dt>{fl.label || fl.key}</dt><dd><AnswerVal field={fl} value={x.answers?.[fl.key]} /></dd></React.Fragment>)}</dl></>
          ); })()}
          {m.items.map((x) => item(x, true))}
        </div>
      ))}
      {done.length > 0 && <details><summary className="small">آخر ما قُرئ</summary>
        <ul className="small muted">{done.map((x) => <li key={x.id}>{x.participants?.full_name} · {x.learning_models?.title_ar} · {x.status === 'returned' ? 'يحتاج تعديلًا' : `${isGateModel(x.learning_models?.key) ? 'اعتُمدت' : 'قُرئ'}${x.rating ? ` (${rubricLevelAr(x.rating)})` : ''}`}{x.reviewed_by ? ` · ${x.reviewed_by}` : ''}</li>)}</ul></details>}
    </section>
  );
}

// مشاركو الخبير (المرحلة 9): دفعاته بصفته مستشارها، ومن أُسند إليه بطلب خدمة؛ لكلٍّ موجز وملف
const MINE_PAGE = 12;
// show360: مفتاح 360 من لوحة الخبير (features)؛ مطفأ فلا بطاقة 360 ولا طلب لها
// onQueue: صندوق الخبير (expertQueue) يعود مع كل قراءة للقائمة، فيُحدَّث به عداد رأس اللوحة بعد الإجراء بلا طلب ثانٍ
function MyParticipants({ onOpen, initial, f360, show360 = false, rev = 0, onQueue }) {
  const [d, setD] = useState(initial ?? null);
  const load = () => readWithRetry(() => xpCall('xp.participants')).then((r) => { setD(r); if (r?.success && r.queue) onQueue?.(r.queue); });
  useEffect(() => { if (!initial || rev) load(); }, [rev]);
  const decide = async (b) => { const r = await xpCall('xp.rater-confirm', b); if (r.success) load(); return r; };
  // خمسون مشاركًا في القائمة: من ينتظرك أولًا ثم المتأخر ثم بالاسم، وبحث وتصفية، وعرض مختصر يُوسَّع
  // البحث والتصفية من العنوان (?q=&needs=1) وإليه، فالرجوع من ملف المشارك يعيدهما (H16)
  const [q, setQRaw] = useState(() => parseXpRoute(location.pathname, location.search).q);
  const [onlyNeeds, setNeedsRaw] = useState(() => parseXpRoute(location.pathname, location.search).needs);
  const setQ = (v) => { setQRaw(v); replaceXpQuery({ q: v.trim() ? v : null }); };
  const setOnlyNeeds = (v) => { setNeedsRaw(v); replaceXpQuery({ needs: v }); };
  const [all, setAll] = useState(false);
  const sorted = [...(d?.items || [])].sort((x, y) => (y.needs || 0) - (x.needs || 0) || (y.stuck_days || 0) - (x.stuck_days || 0) || String(x.name).localeCompare(String(y.name), 'ar'));
  // «بانتظارك» إجراءاتك وحدها (needsFor)، وحساب الاختبار خارج العدد كما هو خارج «مشاركوك» (C4)
  const waiting = d?.queue ? d.queue.participants_waiting : sorted.filter((x) => x.needs > 0 && !x.is_test).length;
  const term = q.trim();
  // الدولة وجهة العمل (roster-facets.js): تصفية وتجميع، ويظهران متى كتبهما أحد من القائمة
  const [facet, setFacet] = useState({ country: '', employer: '', by: '' });
  if (!d) return <SectionSkeleton label="جارٍ تحميل مشاركيك" rows={4} />;
  const facets = rosterFacets(d?.items || []);
  const faceted = !!(facet.country || facet.employer || facet.by);
  const rows = filterRoster(sorted, facet).filter((x) => (!onlyNeeds || x.needs > 0) && (!term || String(x.name).includes(term) || String(x.org || '').includes(term) || String(x.employer || '').includes(term)));
  const shown = all || term || onlyNeeds || faceted ? rows : rows.slice(0, MINE_PAGE);
  return (
    <>
    <RatersAwaiting items={d?.raters_pending} onDecide={decide} />
    {show360 && <Advisor360 initial={f360} />}
    {d?.success && <CohortMap items={d.items} onOpen={onOpen} />}
    {/* مستشار الدفعة (مسؤولها، تصور 2026-12-01، المرحلة 4): كشف دفعاته بالمستوى والحالة وحدهما من المصدّر الموحد، والخادم يحصر ويسجل */}
    {d?.success && d.cohorts?.length > 0 && <div className="row"><ParticipantsDownload call={(b) => xpCall('xp.participants-export', b)} title="كشف دفعتك" file="Cohort"
      label="تنزيل كشف الدفعة" groups={['identity', 'levels', 'status', ...(d.cohorts.some((c) => c.initiatives) ? ['initiative'] : [])]} cohorts={d.cohorts}
      who={{ kind: 'advisor', initiatives: d.cohorts.some((c) => c.initiatives) }} scopeAll="دفعاتك" /></div>}
    <section className="card stack" aria-labelledby="xp-mine">
      <h2 className="as-h3" id="xp-mine">مشاركوك{d?.items?.length ? <small className="muted"> · {d.total ?? d.items.length}{d.tests ? ` (و${countAr(d.tests, 'حساب اختبار واحد', 'حسابا اختبار', 'حسابات اختبار', 'حساب اختبار')})` : ''}</small> : null}</h2>
      {/* القائمة تُقطع عند حدها بعد ترتيبها بالعمل المعلق (pickRoster): السطر يقول كم ظهر ومن أولًا */}
      {d?.truncated && <p className="small muted" role="note">{rosterLineAr(d)}</p>}
      {/* رد ناجح بلا items (خادم أقدم أو رد ناقص) يُعامل قائمة فارغة: لا يُسقط القسم كله ومعه ما فوقه (نتيجة الإجراء الجماعي بعد onChanged) */}
      {!d ? <p className="muted small">جارٍ التحميل…</p> : !d.success ? <RetryLine res={d} onRetry={load} /> : !d.items?.length ? <p className="muted small">لا مشاركين مسندين إليك الآن. حين تصير مستشارًا أساسيًا لدفعة أو يُقبل طلب خدمة لك يظهرون هنا.</p>
        : (
          <>
            {d.items.length > MINE_PAGE && (
              <div className="row wrap xpp-find">
                <input className="input" type="search" aria-label="ابحث في مشاركيك" placeholder="ابحث بالاسم أو الجهة" value={q} onChange={(e) => setQ(e.target.value)} />
                <button className={`btn sm${onlyNeeds ? '' : ' ghost'}`} aria-pressed={onlyNeeds} onClick={() => setOnlyNeeds(!onlyNeeds)}>بانتظارك (<bdi>{participantsAr(waiting)}</bdi>)</button>
              </div>
            )}
            {(facets.countries.length > 0 || facets.employers.length > 0) && <RosterFacets facets={facets} value={facet} onChange={setFacet} />}
            {!rows.length && <p className="muted small">لا أحد بهذا البحث.</p>}
            {groupRoster(shown, facet.by).map((x) => x.head ? <p key={`g:${x.key}`} className="xpp-group" role="heading" aria-level={3}><b>{x.label}</b> <small className="muted">· {x.n}</small></p> : (
          <div key={x.id} className="xpp-person">
            <div className="row between"><b>{x.name}{x.is_test && <span className="chip"> حساب اختبار</span>}</b>
              <span className="row">{x.needs > 0 && <span className="chip warn">{countAr(x.needs, 'إجراء واحد', 'إجراءان', 'إجراءات', 'إجراءً')} بانتظارك</span>}{x.stuck_days > 0 && <span className="chip bad" title={x.stuck_title ? `عالق في «${x.stuck_title}»` : undefined}>عالق {daysObjAr(x.stuck_days)}</span>}
                <button className="btn ghost sm" onClick={() => onOpen(x.id)}>افتح الملف</button></span></div>
            <small className="muted">{[x.cohort ? cohortAr(x.cohort) : null, x.advisor ? 'مستشارها' : x.role_ar, x.level_ar ? `${x.level_ar}${x.approved ? '' : ' (مبدئي)'}` : 'بلا قياس بعد', x.stage ? `المرحلة: ${x.stage}` : null, `${x.progress}٪`, x.continuous != null ? `المستمر ${x.continuous}٪` : null].filter(Boolean).join(' · ')}</small>
          </div>
            ))}
            {shown.length < rows.length && <button className="btn ghost sm" onClick={() => setAll(true)}>اعرض الكل ({rows.length})</button>}
          </>
        )}
    </section>
    </>
  );
}

// شريط الدولة وجهة العمل فوق «مشاركوك»: كل قائمة تعرض القيم الموجودة بعددها
function RosterFacets({ facets, value, onChange }) {
  const set = (k) => (e) => onChange({ ...value, [k]: e.target.value });
  return (
    <div className="row wrap xpp-find">
      {facets.countries.length > 0 && <select className="input" aria-label="الدولة" value={value.country} onChange={set('country')}>
        <option value="">كل الدول</option>{facets.countries.map((c) => <option key={c.key} value={c.key}>{c.label} ({c.n})</option>)}</select>}
      {facets.employers.length > 0 && <select className="input" aria-label="جهة العمل" value={value.employer} onChange={set('employer')}>
        <option value="">كل الجهات</option>{facets.employers.map((c) => <option key={c.key} value={c.key}>{c.label} ({c.n})</option>)}</select>}
      <select className="input" aria-label="جمّع حسب" value={value.by} onChange={set('by')}>
        {Object.entries(GROUP_BY_AR).map(([k, l]) => <option key={k} value={k}>{k ? `جمّع حسب ${l}` : l}</option>)}</select>
    </div>
  );
}

// طلبات الأقران في دفعات الخبير (المرحلة 8): يؤكّد أو يصحّح أو يخفي إجابات الزملاء، ويجيب بنفسه
function PeerQueue({ initial, rev = 0, onChanged }) {
  const [d, setD] = useState(initial ?? null);
  const [note, setNote] = useState({});
  const [reply, setReply] = useState({});
  const [busy, setBusy] = useState(false);
  const [result, say] = useNotice();
  const load = () => readWithRetry(() => xpCall('xp.peer-list')).then(setD);
  useEffect(() => { if (!initial || rev) load(); }, [rev]);
  if (canRetry(d)) return <SectionRetry title="طلبات الأقران" res={d} onRetry={load} />;
  if (!d?.success || !d.advisor) return null;
  const act = async (action, body, ok) => {
    setBusy(true);
    const r = await xpCall(action, body);
    setBusy(false);
    if (!r.success) return say(r.message, true);
    say(ok); setD(r); onChanged?.();
  };
  const open = d.items.filter((x) => x.status !== 'confirmed');
  return (
    <section className="card stack" aria-labelledby="xp-peer">
      <h2 className="as-h3" id="xp-peer">طلبات الأقران <small className="muted">· {d.pending} إجابة بانتظار تأكيدك</small></h2>
      <p className="small muted">{d.cohorts.map((c) => `${c.name}: ${c.supervision_ar}`).join(' · ')}. ما تؤكّده يُحسب لصاحبه في التقييم المستمر، وما تصحّحه يُحسب جزئيًا بملاحظتك.</p>
      <Notice note={result} onClose={() => say(null)} reveal />
      {!open.length && <p className="muted small">لا طلبات مفتوحة الآن.</p>}
      {open.map((r) => (
        <div key={r.id} className="xpp-torate">
          <div><b>{r.author}</b> <small className="muted">· {r.cohort} · {r.source_ar} ← {r.target_team_ar} · {fmt(r.at)}</small><p className="small">«{r.text}»</p></div>
          {r.answers.filter((a) => a.status !== 'hidden').map((a) => (
            <div key={a.id} className="xf-answer"><span><b>{a.author}</b>: «{a.text}» <small className="muted">{a.status_ar}</small></span>
              {a.status === 'pending' && <span className="row">
                <input className="input" aria-label="ملاحظة التصحيح" placeholder="ملاحظة (إلزامية للتصحيح)" value={note[a.id] || ''} onChange={(e) => setNote({ ...note, [a.id]: e.target.value })} />
                <button className="btn sm" disabled={busy} onClick={() => act('xp.peer-review', { answer_id: a.id, status: 'confirmed', note: note[a.id] || '' }, 'أُكّدت الإجابة ونُسبت لصاحبها.')}>أكّد</button>
                <button className="btn ghost sm" disabled={busy || (note[a.id] || '').trim().length < 10} onClick={() => act('xp.peer-review', { answer_id: a.id, status: 'corrected', note: note[a.id] }, 'صُحّحت الإجابة بملاحظتك.')}>صحّح</button>
                <button className="link small" disabled={busy} onClick={() => act('xp.peer-review', { answer_id: a.id, status: 'hidden', note: note[a.id] || '' }, 'أُخفيت الإجابة.')}>أخفِ</button>
              </span>}
            </div>
          ))}
          <div className="row">
            <textarea className="input" rows={2} maxLength={2000} aria-label="إجابتك" placeholder="إجابتك أنت (تُؤكَّد فورًا)" value={reply[r.id] || ''} onChange={(e) => setReply({ ...reply, [r.id]: e.target.value })} />
            <button className="btn sm" disabled={busy || (reply[r.id] || '').trim().length < 10} onClick={() => act('xp.peer-answer', { request_id: r.id, text: reply[r.id] }, 'أُرسلت إجابتك وأُبلغ صاحب الطلب.')}>أجب</button>
            <button className="link small" disabled={busy} onClick={() => act('xp.peer-close', { request_id: r.id }, 'أُغلق الطلب.')}>أغلق</button>
          </div>
        </div>
      ))}
    </section>
  );
}

// «تكليفاتي» (تصور ربط الخبراء بالجهة، المرحلة 2): كل دفعة كُلّف فيها، بجهتها ومدتها وما يحمله فيها وأعداد من يخدمهم.
// أعداد لا أسماء: أسماء مشاركيه في «مشاركوك» من مصدر صلاحيتها. والمغلقة لا تُعرض
function MyAssignments({ list }) {
  if (!Array.isArray(list)) return list?.message ? <section className="card stack"><h2 className="as-h3">تكليفاتي</h2><p className="small muted" role="alert">{list.message}</p></section> : null;
  const live = list.filter((a) => a.status !== 'closed');
  if (!live.length) return null;
  return (
    <section className="card stack" aria-labelledby="xp-assign">
      <h2 className="as-h3" id="xp-assign">تكليفاتي <small className="muted">· <bdi>{live.length}</bdi></small></h2>
      <div className="xpp-assign-list">{live.map((a) => (
        <article key={a.cohort_id} className="xpp-assign">
          <b>{a.org || 'دفعة أفراد'}</b>
          <span>{a.cohort} · {assignmentScopeAr(a)}</span>
          <small className="muted">{cohortPeriodAr(a)}</small>
          <small className="muted">{[
            (a.advisor || a.groups.length || a.fallback) ? `تخدم ${countAr(a.serves ?? 0, 'مشاركًا واحدًا', 'مشاركَين', 'مشاركين', 'مشاركًا')} بصفتك مستشارهم` : a.member ? 'تُرشَّح لمشاركي الدفعة أولًا حين يطلبون خبيرًا' : null,
            a.participants != null ? `في الدفعة ${countAr(a.participants, 'مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركًا')}` : null,
            ...a.groups.map((g) => (g.count != null ? `${g.name}: ${g.count}` : g.name)),
            // التكليف الفردي (R5): طلب خدمة مقبول، كالموجّه في الدفعة المفتوحة
            ...(a.individual || []).map((r) => `${r.role_ar}: ${countAr(r.count, 'مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركًا')}`),
          ].filter(Boolean).join(' · ')}</small>
        </article>
      ))}</div>
      <p className="small muted">أسماء من تخدمهم في «مشاركوك». لتعديل تكليف أو الاعتذار عنه راسل إدارة البرنامج.</p>
    </section>
  );
}

// القاعة من البوابة (المرحلة 9): دفعات المستشار وحدها، بالمكوّن المشترك مع اللوحة
function ExpertHall({ cohorts }) {
  const [cid, setCid] = useState(cohorts[0]?.id || '');
  // ما تقوله القاعة (toast(نص، خطأ؟)) يُعرض في بطاقتها. بلا reveal: السؤال الدوري قد يبلّغ إخفاقًا والخبير في قسم آخر
  const [note, say] = useNotice();
  const call = useCallback((key, body) => xpCall(HALL_ACTION[key], body), []);
  if (!cohorts.length) return null;
  return (
    <section className="card stack" aria-labelledby="xp-hall">
      <div className="row between"><h2 className="as-h3" id="xp-hall">القاعة الحية</h2>
        <select className="input" aria-label="الدفعة" value={cid} onChange={(e) => setCid(e.target.value)}>{cohorts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
      <Notice note={note} onClose={() => say(null)} />
      <React.Suspense fallback={null}><HallControl cohortId={cid} call={call} toast={say} confirm={askConfirm} ui={HALL_UI_APP} /></React.Suspense>
    </section>
  );
}

// «الحضور» من البوابة: جلسات دفعاته، ولكل جلسة رمزها (W2، تصور الحضور 2026-11-18 ب5.5 البند 5) وورقة حضورها (تصور تشغيل الدفعة
// 2026-11-19، المرحلة 2، القرار 3). شاشة الرمز والورقة هما مكوّنا لوحة الإدارة نفساهما (shared/ui/PresenterQr.jsx وAttendanceSheet.jsx).
// الخادم يتحقق أنه المكلف بدفعة الجلسة وأن الورقة في نافذتها، والقائمة لا تُظهر إلا ما له: qr للرمز وsheet للورقة.
// خادم أقدم لا يرسل العلامتين: تُعامل الجلسة كما كانت (رمز بلا ورقة).
// initial: من طلب اللوحة المجمّع (preload.workshops)، فلا طلب ثانٍ. ويُطلب وحده إن غاب (اللوحة الخفيفة)
function ExpertAttendance({ initial }) {
  const [d, setD] = useState(initial ?? null);
  const [qr, setQr] = useState(null);
  const [sheet, setSheet] = useState(null);
  useEffect(() => { if (initial === undefined) xpCall('xp.workshops').then(setD); else setD(initial); }, [initial]);
  const loadQr = useCallback(() => xpCall('xp.workshop-qr', { id: qr }), [qr]);
  const loadPeople = useCallback(() => xpCall('xp.workshop-attendance', { id: qr }), [qr]);
  const loadSheet = useCallback(() => xpCall('xp.workshop-attendance', { id: sheet?.id }), [sheet]);
  const saveSheet = useCallback((body) => xpCall('xp.workshop-mark-bulk', body), []);
  if (!d?.success || !Array.isArray(d.sessions) || !d.sessions.length) return null;
  const anySheet = d.sessions.some((s) => s.sheet);
  return (
    <section className="card stack" aria-labelledby="xp-attend">
      <h2 className="as-h3" id="xp-attend">{anySheet ? 'الحضور' : 'رمز الحضور'}</h2>
      <p className="small muted">اعرض الرمز على شاشة القاعة: يمسحه المشاركون أو يكتبون الأرقام الستة تحته، وترى من حضر ومن لم يحضر.
        {anySheet && ' ومن تعذّر عليه الرمز تسجّله أنت من ورقة الحضور، بسبب مكتوب.'}</p>
      <div className="xpp-attend-list">{d.sessions.map((s) => (
        <article key={s.id} className="xpp-attend">
          <div className="grow"><b>{s.title}</b>{s.mine && <span className="chip ok xpp-attend-mine">أنت مدربها</span>}{s.optional && <span className="chip opt" data-testid="session-optional" title="اختيارية: يُسجَّل حضورها ولا تُحسب في تقدم المشاركين">اختيارية</span>}
            <small className="muted">{[s.cohort, when(s.starts_at), s.location, s.trainer ? `مع ${s.trainer}` : ''].filter(Boolean).join(' · ')}</small></div>
          {/* الزر دائمًا: open من تحميل البوابة وحده لا يتجدد، وشاشة الرمز تسأل الخادم كل نافذة فتنتقل إلى الرمز وحدها حين يُفتح */}
          <div className="xpp-attend-go">
            {s.qr !== false && <button type="button" className="btn sm" onClick={() => setQr(s.id)}>اعرض رمز الحضور</button>}
            {s.sheet && <button type="button" className={`btn sm${s.qr !== false ? ' ghost' : ''}`} onClick={() => setSheet(s)}>ورقة الحضور</button>}
            {s.qr !== false && !s.open && <small className="muted">يظهر الرمز قبل البدء بساعة، ويمكنك فتح الشاشة الآن</small>}
          </div>
        </article>
      ))}</div>
      {qr && <React.Suspense fallback={null}><PresenterQr loadQr={loadQr} loadPeople={loadPeople} onClose={() => setQr(null)} whenText={(x) => (x.starts_at ? when(x.starts_at) : '')}
        onManual={d.sessions.find((s) => s.id === qr)?.sheet ? () => { setSheet(d.sessions.find((s) => s.id === qr)); setQr(null); } : null} /></React.Suspense>}
      {sheet && <React.Suspense fallback={null}><AttendanceSheet sessionId={sheet.id} load={loadSheet} save={saveSheet} role="trainer" title={sheet.title}
        sub={[sheet.cohort, when(sheet.starts_at)].filter(Boolean).join(' · ')} onClose={() => setSheet(null)} /></React.Suspense>}
    </section>
  );
}

// ── جلساته الجماعية (تصور تشغيل الدفعة 2026-11-19، المرحلة 5) ──
// صف واحد لكل جلسة بعدد مدعويها، لا صف لكل مدعو. الأسماء في ورقة الحضور وحدها (xp.coaching-group: بلا بريد ولا جوال)، ومنها
// يسجّل من حضر ومن لم يحضر في حفظ واحد. الخادم يحصرها في جلساته هو (coaching-groups.ts: assignedGroup)
const groupWhereAr = (g) => (g.mode === 'in_person' ? g.location || 'حضوري' : 'عن بعد');
function ExpertGroups({ groups, onChanged }) {
  const [sheet, setSheet] = useState(null);
  const load = useCallback(() => xpCall('xp.coaching-group', { id: sheet?.id }), [sheet]);
  const save = useCallback((body) => xpCall('xp.coaching-group-mark', { id: sheet?.id, ...body }), [sheet]);
  // ما يعمل عليه الآن: القادمة، وما تُفتح ورقته، وما ينتظر تأكيده. الأقدم يبقى في شهادة الساعات وحدها
  const shown = (Array.isArray(groups) ? groups : []).filter((g) => !g.ended || g.sheet || g.awaiting);
  if (!shown.length) return null;
  return (
    <section className="card stack" aria-labelledby="xp-groups" data-testid="xp-groups">
      <h2 className="as-h3" id="xp-groups">جلساتك الجماعية</h2>
      <p className="small muted">جلسة واحدة لعدة مشاركين. بعد الجلسة سجّل من حضر ومن لم يحضر من ورقتها.</p>
      <div className="xpp-attend-list">{shown.map((g) => (
        <article key={g.id} className="xpp-attend">
          <div className="grow"><b>{g.title}</b>{g.awaiting && <span className="chip warn xpp-attend-mine" style={{ justifySelf: 'start', width: 'fit-content' }}>تنتظر تأكيد الحضور</span>}
            <small className="muted">{[g.cohort, when(g.starts_at), groupWhereAr(g), countAr(g.count, 'مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركًا'),
              g.attended ? `حضر ${g.attended}` : '', g.no_show ? `لم يحضر ${g.no_show}` : ''].filter(Boolean).join(' · ')}</small></div>
          <div className="xpp-attend-go">
            {g.join_url && <a className="btn sm ghost" href={g.join_url} target="_blank" rel="noopener noreferrer">رابط الجلسة</a>}
            <button type="button" className={`btn sm${g.awaiting ? '' : ' ghost'}`} onClick={() => setSheet(g)}>{g.sheet ? 'ورقة الحضور' : 'المدعوون'}</button>
          </div>
        </article>
      ))}</div>
      {sheet && <React.Suspense fallback={null}><GroupSessionSheet load={load} save={save} role="expert" title={sheet.title}
        sub={[sheet.cohort, when(sheet.starts_at), groupWhereAr(sheet)].filter(Boolean).join(' · ')} onClose={(changed) => { setSheet(null); if (changed) onChanged?.(); }} /></React.Suspense>}
    </section>
  );
}

// ── مراجعو الكتاب الأم (تصور فصل خدمة الرحلة عن لجان الكتاب، المرحلة 1، اعتمده المالك 2026-11-15) ──
// اللجنة التي يحملها: «لجنة المحتوى» أو «لجنتا المحتوى والقياس»
const committeesText = (cs) => {
  const on = Object.keys(COMMITTEE_AR).filter((k) => (cs || []).includes(k));
  return on.length === 2 ? 'لجنتا المحتوى والقياس' : on.map((k) => COMMITTEE_AR[k]).join('');
};
// تعهد السرية في أول دخول قبل الكتاب: فيه بنك الأسئلة بإجاباته. نصه من الخادم (BOOK_PLEDGE_AR) فيُسجَّل ما قُرئ
function BookPledge({ lines, onAccept, onCancel }) {
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const accept = async () => {
    setBusy(true); setErr('');
    const r = await onAccept();
    setBusy(false);
    if (!r?.success) setErr(r?.message || 'تعذّر تسجيل تعهدك الآن، حاول بعد قليل');
  };
  return (
    <div className="page narrow">
      <section className="card stack" aria-labelledby="xp-pledge">
        <p className="eyebrow">الكتاب الأم</p>
        <h1 className="as-h2" id="xp-pledge">تعهد السرية</h1>
        <p className="muted">قبل أن تفتح الكتاب أول مرة: فيه المتن والمسودات وبنك الأسئلة بإجاباته الصحيحة.</p>
        <ul className="stack">{(lines || []).map((l) => <li key={l}>{l}</li>)}</ul>
        <label className="row"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} /> <span>قرأت التعهد وألتزم به</span></label>
        {err && <div className="alert err" role="alert">{err}</div>}
        <div className="row">
          <button className="btn" disabled={!ok || busy} onClick={accept}>{busy ? 'لحظة…' : 'أتعهد وأفتح الكتاب'}</button>
          {onCancel && <button className="btn ghost" onClick={onCancel}>ليس الآن</button>}
        </div>
      </section>
    </div>
  );
}
// لوحة عضو اللجنة بلا دور في الرحلة: الكتاب وحده، بلا مشاركين ولا دفعات ولا قاعة ولا ساعات. ومن لا خدمة له بعد يرى سطرًا يدله على الإدارة
function ReviewerHome({ d, onOut, openBook }) {
  const e = d.expert;
  return (
    <div className="page wide xpp">
      <section className="hero">
        <div className="stack">
          <p className="eyebrow">بوابة الخبراء</p>
          <h1>أهلًا {e.full_name}</h1>
          <p className="muted">{[e.title, committeesText(e.committees)].filter(Boolean).join(' · ')}</p>
        </div>
        <HeaderActions>
          <AccountSwitch here="expert" doors={d.switch_to} doSwitch={(to) => xpCall('xp.switch', { to })} />
          <button className="link small logout" onClick={async () => { if (await askSignOut('expert')) onOut(); }}>خروج</button>
        </HeaderActions>
      </section>
      {d.book_access
        ? <BookCard label={committeesText(e.committees)} onOpen={openBook} />
        : <section className="card stack"><p className="muted">{d.no_service
          ? 'لم تُحدَّد خدمتك في البرنامج بعد، فلا تكليفات لك الآن ولا كتاب. تواصل مع إدارة البرنامج.'
          : 'عضويتك في اللجنة غير فعّالة الآن، فالكتاب مغلق. تواصل مع إدارة البرنامج.'}</p></section>}
    </div>
  );
}
// بطاقة الكتاب: لعضو اللجنة وحدها، ولمن جمع الخدمتين فوق أقسام الرحلة
function BookCard({ label = 'للجنتي المحتوى والقياس', onOpen }) {
  return (
    <button type="button" className="xpp-book" onClick={onOpen}>
      <span className="xpp-book-ic" aria-hidden="true"><i /><i /><i /></span>
      <span><small>{label}</small><b>الكتاب الأم</b><em>اقرأ الأطر الثلاثة كاملة بمستوياتها، وعلّق على أي قسم باسمك</em></span>
      <span className="xpp-book-go" aria-hidden="true">←</span>
    </button>
  );
}

// هيكل اللوحة أثناء التحميل بدل دائرة في صفحة فارغة: يرى الخبير شكل ما سيأتي (البند 6.2)
// مهلة اللوحة الكاملة: محاولة واحدة، فمن ثقلت لوحته يراها خفيفة بعد ثوانٍ لا بعد أربعين
export const FULL_NET = Object.freeze({ timeout: 9_000, budget: 0 });
function DashboardSkeleton() {
  return (
    <div className="page wide xpp" aria-busy="true" aria-label="جارٍ تحميل لوحتك">
      <div className="skel-hero"><Skel h={14} w="22%" /><Skel h={28} w="50%" /><Skel h={14} w="35%" /></div>
      <div className="xpp-kpis">{[0, 1, 2, 3].map((i) => <div key={i}><Skel h={26} w="40%" /><Skel h={12} w="70%" style={{ marginTop: 8 }} /></div>)}</div>
      {[0, 1].map((i) => <div key={i} className="card"><Skel h={18} w="35%" /><Skel h={12} style={{ marginTop: 10 }} /><Skel h={12} w="75%" style={{ marginTop: 6 }} /></div>)}
    </div>
  );
}

// هيكل قسم يُحمَّل وحده (R8/H15): بطاقة بعنوانها وصفوف رمادية بدل فراغ يقفز حين يصل الرد
export function SectionSkeleton({ label = 'جارٍ التحميل', rows = 3 }) {
  return (
    <section className="card stack" aria-busy="true" aria-label={label}>
      <Skel h={18} w="35%" />
      {Array.from({ length: rows }, (_, i) => <Skel key={i} h={12} w={i % 2 ? '70%' : '100%'} style={{ marginTop: 6 }} />)}
    </section>
  );
}

// خبير جديد بلا طلبات ولا جلسات ولا مشاركين: ما يفعله الآن وما يحدث بعده، بدل لوحة فارغة (البند 6.9)
// الملف المعتمد تعدّله الإدارة لا الخبير (portalProfileSave)، فخطوة الملف تدل على مراسلتها
function FirstSteps({ e }) {
  const profile = [e.bio, e.weekly_hours, (e.dimensions || []).length, (e.levels || []).length].every(Boolean);
  return (
    <section className="card stack" aria-labelledby="xp-first">
      <h2 className="as-h3" id="xp-first">بداية عملك في الشبكة</h2>
      <ol className="xpp-steps">
        <li className={profile ? 'done' : ''}><b>{profile ? 'ملفك مكتمل' : 'أكمل ملفك'}</b>: نبذتك، والأبعاد والمستويات التي تخدمها، وساعاتك الأسبوعية المتاحة. منها يُرشَّح لك القادة.
          {!profile && <> ملفك معتمد فتعديله من الإدارة: <a className="link" href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('استكمال ملف خبير')}`}>راسلنا بما ينقصه</a>.</>}</li>
        <li><b>انتظر أول طلب</b>: يصلك بالبريد ويظهر هنا تحت «طلبات بانتظار ردك»، ولك مهلة للقبول أو الاعتذار قبل أن يُعرض على خبير آخر.</li>
        <li><b>بعد القبول</b>: يظهر القائد في «مشاركوك» بملفه ومرحلته، وتظهر جلساتكما هنا، وتُحسب ساعاتك من الجلسات المنعقدة.</li>
      </ol>
    </section>
  );
}

function Dashboard({ onOut }) {
  // الشاشة من العنوان (xp-route.js): /x/p/<مشارك> يفتح ملفه مباشرة، وزر الرجوع يعود إلى اللوحة بتصفيتها وموضعها
  const [view, setView] = useState(() => parseXpRoute(location.pathname, location.search).file);
  // صفحة قرار الوثيقة (/x/c/<مشارك>): رابط البريد يفتحها مباشرة، وزر الرجوع يعود إلى اللوحة كما يعود من الملف
  const [decide, setDecide] = useState(() => parseXpRoute(location.pathname, location.search).decide);
  const [scrollBack, setScrollBack] = useState(null);
  // بعد قبول طلب الخدمة (H11): خطوة «اقترح جلسة» للمشارك نفسه بدل نهاية مسدودة
  const [schedule, setSchedule] = useState(null);
  useEffect(() => {
    const on = () => {
      const { file, decide: dc } = parseXpRoute(location.pathname, location.search);
      setView((cur) => {
        if (cur && !file && !dc) setScrollBack(history.state?.xpScroll ?? 0);
        return file;
      });
      setDecide((cur) => {
        if (cur && !dc && !file) setScrollBack(history.state?.xpScroll ?? 0);
        return dc;
      });
      // إلى ملف أو صفحة قرار (بزر التقدم): يبدأ من أعلاه لا من عمق اللوحة
      if (file || dc) { try { window.scrollTo(0, 0); } catch { /* بيئة بلا تمرير */ } }
    };
    window.addEventListener('popstate', on);
    // الموضع تعيده اللوحة نفسها بعد استقرار أقسامها، فلا يسابقها استرجاع المتصفح
    let prev = null;
    try { prev = history.scrollRestoration; history.scrollRestoration = 'manual'; } catch { /* متصفح بلا الخاصية */ }
    return () => { window.removeEventListener('popstate', on); try { if (prev) history.scrollRestoration = prev; } catch { /* لا شيء */ } };
  }, []);
  useEffect(() => {
    if (view || decide || scrollBack == null) return undefined;
    // الأقسام تُعاد جلبًا بعد الرجوع فيقصر طول الصفحة أولًا: يُعاد الموضع حتى يبلغه الطول أو تمضي ثانيتان
    const y = scrollBack;
    const start = Date.now();
    let t = null;
    const go = () => {
      try { window.scrollTo(0, y); } catch { /* بيئة بلا تمرير */ }
      const tall = (document.documentElement?.scrollHeight || 0) - (window.innerHeight || 0) >= y;
      if (tall || Date.now() - start > 2000) { setScrollBack(null); return; }
      t = setTimeout(go, 100);
    };
    const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(go) : null;
    if (raf == null) t = setTimeout(go, 0);
    return () => { if (raf != null) cancelAnimationFrame(raf); clearTimeout(t); };
  }, [view, decide, scrollBack]);
  // null: لم يختر بعد، فعضو اللجنة بلا دور يدخل القارئ مباشرة ومن جمع الخدمتين يرى لوحته
  const [book, setBook] = useState(null);
  // رابط باب من الكتاب (‎#ch=…‎): يفتح القارئ على الباب لمن له وصول إلى الكتاب، والقارئ نفسه يتحقق أن الباب متاح له
  const [linked, setLinked] = useState(() => !!hashRef(window.location.hash));
  useEffect(() => {
    const on = () => { if (hashRef(window.location.hash)) { setLinked(true); setBook(null); } };
    window.addEventListener('popstate', on);
    return () => window.removeEventListener('popstate', on);
  }, []);
  const [d, setD] = useState(null);
  const [rating, setRating] = useState(null);
  // مركز رسائل الخبير وتفضيلات بريده (messages.ts): رابط ذيل البريد /x?tab=messages&prefs=<الفئة> يفتحه مباشرة
  const [msgs, setMsgs] = useState(() => { try { return new URLSearchParams(location.search).get('tab') === 'messages'; } catch { return false; } });
  // شارة غير المقروء: من اللوحة أول مرة، ثم عند عودة التركيز إلى النافذة (xp.messages-unread)
  const [unread, setUnread] = useState(0);
  // عنصر «ينتظرك» يفتح قسم إنجازه في اللوحة (xp-anchors.js): يُمرَّر إليه بعد الخروج من الصندوق
  const [goTo, setGoTo] = useState(null);
  useEffect(() => {
    if (!goTo || msgs || !d) return;
    const el = document.getElementById(goTo);
    if (el) { el.scrollIntoView?.({ block: 'start' }); setGoTo(null); }
  }, [goTo, msgs, d]);
  useEffect(() => { if (d?.messages_unread != null) setUnread(d.messages_unread); }, [d?.messages_unread]);
  useEffect(() => {
    const on = () => { if (document.visibilityState === 'visible') xpCall('xp.messages-unread').then((r) => { if (r?.success) setUnread(r.unread); }); };
    window.addEventListener('focus', on);
    document.addEventListener('visibilitychange', on);
    return () => { window.removeEventListener('focus', on); document.removeEventListener('visibilitychange', on); };
  }, []);
  const [note, say] = useNotice();   // رسالة خطأ لا تُعرض بعلامة النجاح
  // التحميل الأول يجمع أقسام اللوحة في رحلة واحدة (preload)، وإعادة التحميل بعد إجراء خفيفة (lite) فكل قسم يحدّث نفسه
  // الخفيفة بلا صندوق (queue): يبقى عداده السابق حتى تعيده قائمة «مشاركوك» (onQueue)
  // الأولى كاملة بمحاولة واحدة قصيرة (FULL_NET)، وتعذّرها يُسقطها إلى الخفيفة؛ وبعد إجراء أو رجوع فالخفيفة مباشرة
  const load = (lite = false) => (lite ? readWithRetry(() => xpCall('xp.dashboard', { lite: true }))
    : readFullThenLite(() => xpCall('xp.dashboard', {}, { net: FULL_NET }), () => xpCall('xp.dashboard', { lite: true }))).then((r) => { if (!r.success && r.code === 'session') onOut(); else setD((x) => (lite && r.success && x?.queue && !r.queue ? { ...r, queue: x.queue } : r)); });
  useEffect(() => { load(); }, []);
  // التحديث بعد الحفظ: عداد مراجعة يُمرَّر لكل قسم ويدخل تبعياته، فكل كتابة تعيد اللوحة والأقسام الشقيقة معًا
  const [rev, setRev] = useState(0);
  const refresh = () => { setRev((n) => n + 1); return load(true); };
  // ما جاء مجمّعًا يُستعمل مرة: فتح ملف مشارك ثم الرجوع يعيد تركيب الأقسام، فتطلب حالها الحالية لا نسخة التحميل الأول
  // فتح ملف مدخل تاريخ جديد: موضع التمرير يُحفظ في مدخل اللوحة، والعنوان يحمل التصفية كما هي
  const openFile = (id) => {
    setD((x) => (x ? { ...x, preload: undefined } : x));
    try {
      history.replaceState({ ...(history.state || {}), xpScroll: window.scrollY || 0 }, '');
      history.pushState({ xpFile: id, xpFromList: true }, '', xpPath(id) + location.search);
    } catch { /* عنوان بلا تغيير */ }
    setView(id);
    try { window.scrollTo(0, 0); } catch { /* بيئة بلا تمرير */ }
  };
  // الرجوع من الملف: إن فُتح من اللوحة فزر الرجوع نفسه (history.back) فيعود الموضع، وإن دخل برابط مباشر فاللوحة مكانه
  const closeFile = () => {
    if (history.state?.xpFromList) { history.back(); return; }
    try { history.replaceState(null, '', xpPath(null) + location.search); } catch { /* عنوان بلا تغيير */ }
    setView(null);
    try { window.scrollTo(0, 0); } catch { /* بيئة بلا تمرير */ }
  };
  // صفحة القرار: من اللوحة مدخل تاريخ جديد يحفظ الموضع، ومن صفحة قرار إلى التالية استبدال فلا يتراكم الرجوع
  const openDecide = (id, m = null) => {
    setD((x) => (x ? { ...x, preload: undefined } : x));
    try {
      if (decide) history.replaceState({ ...(history.state || {}), xpDecide: id }, '', xpDecidePath(id) + location.search);
      else {
        history.replaceState({ ...(history.state || {}), xpScroll: window.scrollY || 0 }, '');
        history.pushState({ xpDecide: id, xpFromList: true }, '', xpDecidePath(id) + location.search);
      }
    } catch { /* عنوان بلا تغيير */ }
    setView(null);
    setDecide(id);
    if (m) say(m);
    try { window.scrollTo(0, 0); } catch { /* بيئة بلا تمرير */ }
  };
  const closeDecide = (m = null) => {
    if (m) say(m);
    if (history.state?.xpFromList) { history.back(); return; }
    try { history.replaceState(null, '', xpPath(null) + location.search); } catch { /* عنوان بلا تغيير */ }
    setDecide(null);
    try { window.scrollTo(0, 0); } catch { /* بيئة بلا تمرير */ }
  };
  // العودة من الملف (بالزر أو بزر المتصفح) تعيد اللوحة الخفيفة: الأقسام يُعاد تركيبها بلا نسخة مجمّعة فتطلب حالها مرة، فلا يُزاد rev فيُطلب مرتين
  const prevView = React.useRef(view || decide);
  useEffect(() => { const now = view || decide; if (prevView.current && !now) load(true); prevView.current = now; }, [view, decide]);
  if (!d) return <DashboardSkeleton />;
  if (!d.success) return <div className="page narrow"><div className="alert err" role="alert">{d.message}{canRetry(d) && <> <button type="button" className="btn ghost sm" onClick={() => { setD(null); load(); }}>أعد المحاولة</button></>}</div></div>;
  // بعد الموافقة أو التعهد تُعاد اللوحة كاملة من xp.dashboard (التكليفات وبطاقة الكتاب والأقسام المجمّعة)، لا ردّ الفعل وحده
  if (d.consent_needed) return <PortalConsent role="expert" onAccept={async () => { const r = await xpCall('xp.consent'); if (r.success) await load(); return r; }} />;
  if (d.onboarding) return <Onboarding expert={{ ...d.expert, switch_to: d.switch_to }} reviewer={!!d.content_only} onOut={onOut} reload={() => { setD(null); load(); }} />;
  // ما كُتب في الملف (اعتماد معلم، تقييم ختامي، مراجعة) يظهر بعد العودة بالأثر أعلاه
  if (view) return <React.Suspense fallback={<DashboardSkeleton />}><ExpertFile id={view} onBack={closeFile} onChanged={() => setRev((n) => n + 1)} /></React.Suspense>;
  if (decide) {
    return (
      <React.Suspense fallback={<DashboardSkeleton />}>
        {note && <div className="page"><Notice note={note} onClose={() => say(null)} /></div>}
        <ExpertDecision pid={decide} onBack={closeDecide} onOpen={openDecide} onFile={(id) => { setDecide(null); openFile(id); }} />
      </React.Suspense>
    );
  }
  if (msgs) return <MessageCenter call={xpCall} actions={XP_MESSAGES} text={STAFF_MESSAGES_TEXT.expert} backLabel="رجوع إلى لوحتك" onUnread={setUnread}
    actionAnchor={xpActionAnchor} onAction={(anchor) => { setGoTo(anchor); setMsgs(false); replaceXpQuery({ tab: null, prefs: null }); refresh(); }}
    onBack={() => { setMsgs(false); replaceXpQuery({ tab: null, prefs: null }); refresh(); }} />;
  const reading = !!d.book_access && (book ?? (linked || !!d.content_only));
  if (reading && d.pledge_needed) {
    return <BookPledge lines={d.pledge} onCancel={d.content_only ? null : () => setBook(false)}
      onAccept={async () => { const r = await xpCall('xp.pledge'); if (r.success) await load(); return r; }} />;
  }
  if (reading) return <React.Suspense fallback={<DashboardSkeleton />}><MasterBook api={BOOK_API} place="expert" onClose={() => { setLinked(false); setBook(false); }} /></React.Suspense>;
  if (d.content_only || d.no_service) return <ReviewerHome d={d} onOut={onOut} openBook={() => setBook(true)} />;
  const e = d.expert;
  const pre = d.preload || {};
  // القسم المرجأ من الخادم (preload.deferred، مهلة القسم) يطلب نفسه كما في اللوحة الخفيفة، فلا يُفترض فارغًا
  const bundled = (k) => !!d.preload && !(pre.deferred || []).includes(k);
  const roles = (e.roles || []).map((r) => EXPERT_ROLE_AR[r]?.[0]).filter(Boolean);
  const isNew = !d.requests.length && !d.sessions.length && !(d.groups || []).length && !d.stats.participants && !(d.advisor_cohorts || []).length
    && !(Array.isArray(d.assignments) && d.assignments.some((a) => a.status !== 'closed'));
  const offered = d.requests.filter((x) => x.status === 'offered');
  const now = Date.now();
  const upcoming = d.sessions.filter((s) => s.status === 'booked' && Date.parse(s.starts_at) > now).reverse();
  const toRate = [...d.sessions.filter((s) => s.to_rate).map((s) => ({ kind: 'session', id: s.id, who: s.participant, at: s.starts_at, what: 'جلسة توجيه' })),
    ...d.requests.filter((x) => x.to_rate).map((x) => ({ kind: 'request', id: x.id, who: x.participant.name, at: x.accepted_at, what: x.role_ar }))];

  const respond = async (x, accept) => {
    const r = await xpCall('xp.respond', { id: x.id, accept });
    say(r.success ? (accept ? `قبلت طلب ${x.participant.name}. تجده في «مشاركوك».` : 'سُجّل اعتذارك، وعُرض الطلب على خبير آخر.') : r.message, !r.success);
    if (r.success && r.accepted && r.next === 'session' && r.participant_id) setSchedule({ pid: r.participant_id, requestId: r.request_id, name: r.participant_name || x.participant.name });
    refresh();
  };
  const certificate = async () => {
    const win = window.open('', '_blank');
    const { writeDocument, section, kpis, table } = await import('../../../src/lib/brand/doc.js');
    // المنعقدة: الفردية بمشاركها، والجماعية سطر واحد بعدد من حضرها (ساعاتها محسوبة مرة واحدة في d.stats.hours)
    const done = [...d.sessions.filter((s) => s.status === 'attended'),
      ...(d.groups || []).filter((g) => g.attended > 0).map((g) => ({ starts_at: g.starts_at, ends_at: g.ends_at, participant: `جلسة جماعية: ${countAr(g.attended, 'مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركًا')}` }))]
      .sort((x, y) => Date.parse(y.starts_at) - Date.parse(x.starts_at));
    const body = section('Service record', 'سجل الخدمة', kpis([
      { value: d.stats.hours, label: 'ساعة خبرة مقدّمة' }, { value: d.stats.participants, label: 'قائد خدمه' }, { value: d.stats.attended, label: 'جلسة منعقدة' },
    ])) + section('Sessions', 'الجلسات المنعقدة', table(
      [{ label: 'التاريخ', width: '30%' }, { label: 'المشارك' }, { label: 'المدة', width: '18%' }],
      done.map((s) => [fmt(s.starts_at), s.participant || '·', `${Math.round((Date.parse(s.ends_at) - Date.parse(s.starts_at)) / 6e4)} دقيقة`]),
      'لا جلسات منعقدة بعد'));
    const { reportFileName } = await import('../../../src/lib/brand/reports.js');
    if (!writeDocument(win, { kind: 'EXP', kindLabel: 'Expert Hours', eyebrow: 'Milestone Impact · Expert Network', title: `شهادة ساعات خبرة: ${e.full_name}`, pdfName: reportFileName('شهادة-ساعات-خبرة', e.full_name),
      subtitle: 'برنامج القادة', rows: [['الخبير', e.full_name], ['الساعات', String(d.stats.hours)], ['حتى تاريخ', fmt(new Date())]],
      closing: 'تُحسب من الجلسات المنعقدة المسجلة في المنصة حتى تاريخ الإصدار.' }, body)) say(POPUP_BLOCKED, true);
  };

  return (
    <div className="page wide xpp">
      <section className="hero">
        <div className="stack">
          <p className="eyebrow">بوابة الخبراء</p>
          <h1>أهلًا {e.full_name}</h1>
          <p className="muted">{[e.title, roles.join('، ')].filter(Boolean).join(' · ')}</p>
          {/* سطر الصفة (م3): بأي صفة يعمل هنا، وأن ما يعتمده يُنسب إليه */}
          <p className="small" data-testid="xp-role-line">{pre.reviews?.supervisor ? PORTAL_ROLE_AR.supervisor : PORTAL_ROLE_AR.expert}</p>
        </div>
        <div className="row xpp-head-acts">
          {/* الشهادة تُصدر بعد أول جلسة منعقدة: بلا ساعات تكون وثيقة فارغة (البند 6.6) */}
          <button className="btn ghost sm" style={{ color: 'var(--brand-mist)' }} onClick={certificate} disabled={!d.stats.hours}
            title={d.stats.hours ? undefined : 'تُتاح بعد أول جلسة منعقدة'} aria-describedby={d.stats.hours ? undefined : 'xp-cert-hint'}>شهادة ساعات الخبرة</button>
          {!d.stats.hours && <span id="xp-cert-hint" className="sr-only">تُتاح بعد أول جلسة منعقدة</span>}
          <button type="button" className="btn ghost sm xp-msgs-btn" style={{ color: 'var(--brand-mist)' }} onClick={() => setMsgs(true)}
            aria-label={unread ? `${STAFF_MESSAGES_TEXT.expert.open}: ${unread} غير مقروءة` : undefined}>{STAFF_MESSAGES_TEXT.expert.open}{unread > 0 && <span className="la-chip xp-msgs-count" aria-hidden="true">{unread}</span>}</button>
          <HeaderActions>
            <AccountSwitch here="expert" doors={d.switch_to} doSwitch={(to) => xpCall('xp.switch', { to })} />
            <button className="link small logout" onClick={async () => { if (await askSignOut('expert')) onOut(); }}>خروج</button>
          </HeaderActions>
        </div>
      </section>
      {/* منطقة إعلان ثابتة: ما يُحفظ ويُرسل ويُعتمد يسمعه قارئ الشاشة (البند 6.4)، والخطأ بتنبيه وعلامته */}
      <Notice note={note} onClose={() => say(null)} />

      <TriageBoard queue={d.queue} onOpen={openFile} onAnchor={(a) => { const el = document.getElementById(a); el?.scrollIntoView?.({ block: 'start' }); return !!el; }} />

      {schedule && (
        <section className="card stack" aria-labelledby="xp-schedule" data-testid="xp-schedule-step">
          <h2 className="as-h3" id="xp-schedule">{CONTACT_AR.session}: {schedule.name}</h2>
          <p className="small muted">{CONTACT_AR.afterAccept}</p>
          <SessionForm pid={schedule.pid} requestId={schedule.requestId} autoFocus onDone={() => { say(`أُرسل اقتراح الجلسة إلى ${schedule.name}.`); setSchedule(null); }} />
          <div className="row"><button type="button" className="btn ghost sm" onClick={() => setSchedule(null)}>لاحقًا</button></div>
        </section>
      )}

      {offered.length > 0 && (
        <section className="card stack" aria-labelledby="xp-offers">
          <h2 className="as-h3" id="xp-offers">طلبات بانتظار ردك</h2>
          {offered.map((x) => (
            <div key={x.id} className="xpp-offer">
              <div><b>{x.role_ar}</b> للقائد {x.participant.name}<small className="muted">{[x.dimension_ar, x.level_ar ? `مستوى ${x.level_ar}` : null].filter(Boolean).join(' · ')} · يبقى {left(x.expires_at)}</small></div>
              <div className="row"><button className="btn sm" onClick={() => respond(x, true)}>أقبل</button><button className="btn ghost sm" onClick={() => respond(x, false)}>أعتذر</button></div>
            </div>
          ))}
        </section>
      )}

      {/* المرحلة 2 (تصور سهولة الاستخدام): «مطلوب منك الآن» ثم الطلبات ثم «راجع»، والأرقام والكتاب بعد العمل */}
      <AdvisorReviews initial={pre.reviews} rev={rev} onChanged={refresh} onDecide={openDecide} onFile={openFile} />
      {/* طلبات الرأي الثاني المسندة إليه (الوثيقة الحية، المرحلة الرابعة): مستقلة عن مشاركيه، ولا تظهر إلا حين تُسند */}
      <SecondOpinionInbox initial={pre.second} rev={rev} />
      {/* «تحكيمي» (لجنة التحكيم، المرحلة الثالثة): لا يظهر إلا لمن له دعوة أو بنود، فاللجنة المطفأة لا تغيّر اللوحة */}
      <div id="xp-panel"><PanelWork rev={rev} onChanged={() => load(true)} initialCalls={pre.panel_calls || (bundled('panel_calls') ? { success: true, calls: [] } : undefined)} initialItems={pre.panel_items || (bundled('panel_items') ? { success: true, total: 0 } : undefined)} /></div>
      <PeerQueue initial={pre.peers} rev={rev} onChanged={refresh} />

      <MyAssignments list={d.assignments} />

      {isNew && <FirstSteps e={e} />}

      {/* القاعة قبل قائمة المشاركين: يوم الجلسة يديرها الخبير من جواله دون تمرير خمسين بطاقة */}
      {/* مفتاح القاعة من لوحة الخبير (features): مخفية فلا بطاقة لها */}
      {flagsOf(d).hall && <ExpertHall cohorts={d.advisor_cohorts || []} />}
      {/* يوم الجلسة: رمز الحضور للقاعة قبل بقية العمل، لمن كُلّف بدفعتها (W2) */}
      <ExpertAttendance initial={bundled('workshops') ? pre.workshops ?? null : undefined} />
      <ExpertGroups groups={d.groups} onChanged={() => refresh()} />

      {/* العمل المعلّق قبل القائمة: ما ينتظر تقييم الخبير وتأكيده أول ما يراه، لا بعد خمسين مشاركًا */}

      <SusCard call={xpCall} stateAction="xp.sus-state" submitAction="xp.sus-submit" initial={pre.sus} />
      {/* «نظرة المشرف» (قرار المالك 2026-11-30): المشرف العام يرى الكل، والخبير نطاقه وحده */}
      <SupervisorOverview supervisor={!!pre.reviews?.supervisor} say={say} />

      <div className="xpp-kpis">
        <div><b>{d.stats.hours}</b><span>ساعة قدّمتها</span></div>
        <div><b>{d.stats.participants}</b><span>قائد خدمته</span></div>
        <div><b>{d.stats.upcoming}</b><span>جلسة قادمة</span></div>
        {/* صندوق الخبير الموحد (expertQueue): العدد نفسه الذي تُجمع منه شارات «مشاركوك»، والعالقون منفصلون عنه */}
        {d.queue && <div data-testid="xp-queue-total"><b>{d.queue.total}</b><span>ينتظرك الآن{d.queue.stuck?.length ? ` · ${countAr(d.queue.stuck.length, 'مشارك عالق', 'مشاركان عالقان', 'مشاركين عالقين', 'مشاركًا عالقًا')}` : ''}{d.queue.truncated ? ` · بين ${ROSTER_MAX} من ${d.queue.roster_total} مشاركًا` : ''}</span></div>}
        <div><b>{d.rating.avg != null ? `${d.rating.avg} / 5` : 'لم يكتمل'}</b><span>{d.rating.avg != null ? `تقييمك من ${d.rating.count} · يتحدث كل شهر إذا اجتمعت ${MIN_RATINGS} تقييمات جديدة` : `يظهر تقييمك بعد ${d.rating.min} تقييمات (${d.rating.count} حتى الآن)`}</span></div>
      </div>

      {d.book_access && <BookCard onOpen={() => setBook(true)} />}

      <div className="xpp-cols">
        <MyParticipants onOpen={openFile} initial={pre.participants} f360={bundled('f360') ? pre.f360 ?? null : undefined} show360={flagsOf(d).f360} rev={rev} onQueue={(q) => setD((x) => (x ? { ...x, queue: q } : x))} />
        <section className="card stack">
          <h2 className="as-h3">جلساتك القادمة</h2>
          {upcoming.length ? upcoming.map((s) => (
            <div key={s.id} className="xpp-person"><b>{s.participant}</b><small className="muted">{when(s.starts_at)}</small>{s.join_url && <a className="link small" href={s.join_url} target="_blank" rel="noopener noreferrer">رابط الجلسة</a>}</div>
          )) : <p className="muted small">لا جلسات قادمة.</p>}
        </section>
      </div>

      {toRate.length > 0 && (
        <section className="card stack">
          <h2 className="as-h3">قيّم مشاركيك <small className="muted">· <bdi>{toRate.length}</bdi></small></h2>
          <p className="small muted">تقييمك يساعد البرنامج في متابعة تقدّم القائد، ولا يدخل في درجته الرسمية ولا يراه.</p>
          {toRate.map((it) => (
            <div key={it.kind + it.id} className="xpp-torate">
              <div className="row between"><span><b>{it.who}</b> <small className="muted">{it.what} · {fmt(it.at)}</small></span>
                {rating?.id !== it.id && <button className="btn ghost sm" onClick={() => setRating(it)}>قيّم</button>}</div>
              {rating?.id === it.id && <RateParticipant item={it} criteria={d.criteria} onDone={() => { setRating(null); say('حُفظ تقييمك.'); refresh(); }} />}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

export default function ExpertPortal() {
  const [invite] = useState(takeInvite);
  const pending = invite && !invite.broken;
  const [inside, setInside] = useState(() => !pending && !!xpSession.get());
  const [err, setErr] = useState(invite?.broken ? INVITE_BROKEN : '');
  useEffect(() => {
    if (!pending) return;
    xpCall('xp.auth-verify', invite).then((r) => {
      if (r.success) { xpSession.set(r.token); setInside(true); }
      // رمز لا يطابق يعني أن دعوة أحدث أو رمز دخول طُلب بعده حلّ محله: الرابط لم يعد صالحًا، لا «رمز غير صحيح» كتبه الخبير
      else setErr(['used', 'expired', 'code'].includes(r.code) ? INVITE_STALE : r.message);
    });
  }, []);
  if (pending && !inside && !err) return <DashboardSkeleton />;
  // إن تعذّرت الدعوة يبقى بريدها معبّأً في نموذج الدخول، فيطلب الخبير رمزًا بضغطة
  return inside ? <Dashboard onOut={() => setInside(false)} /> : <>{err && <div className="page narrow"><div className="alert err" role="alert">{err}</div></div>}<SignIn onIn={() => setInside(true)} initialEmail={invite?.email} /></>;
}
