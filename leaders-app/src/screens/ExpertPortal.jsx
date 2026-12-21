// ════════════════════════════════════════════════════════════════
// لوحة الخبير: leaders.sunkvalue.com/x
// ════════════════════════════════════════════════════════════════
// يدخل الخبير المعتمد برمز البريد. يرى طلباته ومشاركيه المقبولين وجلساته
// وساعاته وتقييمه (بعد خمسة تقييمات)، ويقيّم المشارك، ويصدر شهادة ساعات خبرته.
// لا يرى سعر ساعته ولا تكلفته ولا ملاحظات الإدارة: الخادم لا يرسلها أصلًا.
import { cardKey, trapTab, usePhone, useSheetHistory } from '../xp-sheet.js';
import NoteTemplates from '../../../shared/ui/NoteTemplates.jsx';
import UndoToast from '../../../shared/ui/UndoToast.jsx';
import { createUndoSend, flushOnLeave, UNDO_MS } from '../../../shared/ui/undo-send.js';
import React, { useCallback, useEffect, useState } from 'react';
import { CapstoneReviewForm, DocJourney, openInitiative, SecondOpinionInbox } from './CapstoneReview.jsx';
import XpBulk from './XpBulk.jsx';
import { lazyRetry } from '../../../shared/ui/lazy-retry.js';
import SusCard from '../SusCard.jsx';
import AccountSwitch from '../AccountSwitch.jsx';
import { xpCall, xpSession } from '../api.js';
import { StaffThread } from '../ChapterThread.jsx';
import { askConfirm } from '../ConfirmDialog.jsx';
import { askSignOut } from '../SignOutDialog.jsx';
import { restoreFocus } from '../keep-focus.js';
import { HeaderActions, HeaderIdentity } from '../TopBar.jsx';
import GoogleButton from '../GoogleButton.jsx';
import Captcha from '../Captcha.jsx';
import { captchaGate } from '../captcha.js';
import { Notice, POPUP_BLOCKED, Skel, useNotice } from '../ui.jsx';
import { CONTACT_EMAIL, countAr, EXPERT_ROLE_AR, peerPendingAr, XP_STALE_AR, ORPHAN_REASON, PORTAL_ROLE_AR, REFERRED_AR, referredBadgeAr, RETURN_COUNT_AR, rubricLevelAr, RUBRIC_SCALE, STAFF_MESSAGES_TEXT, XP_ACCOUNT_AR, XP_QUEUE_AR, XP_REF_AR, XP_INBOX_AR, XP_FAIL_AR, XP_OFFER_AR, XP_KEYS_AR, XP_THEME_AR, XP_TODAY_AR, UNDO_AR } from '../../../supabase/functions/leaders-api/labels.js';
import MessageCenter from './MessageCenter.jsx';
import PanelWork from './PanelWork.jsx';
import { assignmentScopeAr, codeDigits, MIN_RATINGS, cohortPeriodAr, readExpertInvite } from '../../../supabase/functions/leaders-api/logic.js';
import { chapterNoteOnly, isGateModel, readAllConfirm, readCapAr, readingByModel, readingList } from '../../../supabase/functions/leaders-api/model-review.js';
import { AnswerVal } from './ModelAnswers.jsx';
import { peerQueueView, queueCutAr, ROSTER_MAX, rosterLineAr } from '../../../supabase/functions/leaders-api/peer.js';
import { forgetRoster, rosterState } from '../roster-memory.js';
import { readFullThenLite, readWithRetry, transientFail, triageBoard, waitAgeAr, waitingAction } from '../xp-triage.js';
import ExpertApply from './ExpertApply.jsx';
import PortalConsent, { RatersAwaiting } from '../PortalConsent.jsx';
import OtherDoors, { DoorButtons, doorsFromCode } from '../Doors.jsx';
// الملف وصفحة القرار شاشتان مستقلتان تُحمَّلان عند فتحهما (تقسيم حزمة الخبير، تقرير خبراء الوثيقة المرحلة 3)
const ExpertFile = lazyRetry(() => import('./ExpertFile.jsx'));
const ExpertDecision = lazyRetry(() => import('./ExpertDecision.jsx'));
import { SessionForm } from './ContactActions.jsx';
import { CONTACT_AR } from '../../../supabase/functions/leaders-api/contact.js';
import { parseXpRoute, refOpen, refParam, replaceXpQuery, xpDecidePath, xpPath } from '../xp-route.js';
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
import { cohortAr, daysObjAr, DOC_EXPORT_FAILED_AR, EXPERT_HOURS_AR, latePeopleAr, participantsAr, XP_CARD_LINK_AR, XP_COUNTS_AR, XP_DEFS_AR, XP_RETURNED_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { COUNT_KINDS } from '../../../supabase/functions/leaders-api/expert-counts.js';
import PrevNote from './PrevNote.jsx';
import { hasBulk, roleBadgeAr, showReviews, teamCapNote, teamCounts } from '../xp-team.js';
import { decisionQueue, filterQueue, mergeQueueMore, morePage, nextCard, prevCard, QUEUE_KINDS, QUEUE_ORDERS, QUEUE_PAGE, QUEUE_SEARCH_FROM, queueHasMore, queueNextOffset, queueTotalFor, settleDoc, settleItem, settleMany } from '../xp-queue.js';
import { radioKeys, rovingTab } from '../radio-keys.js';
import { initialsOf } from '../initials.js';
import { THEME_PREFS, useThemePref } from '../xp-theme.js';
import { hallActive, reviewTally, sessionLive, sessionsActionable, todayLine } from '../xp-today.js';
import { INBOX_TO_QUEUE, inboxChips, inboxShows, inboxTally, queueExtras, reviewParts } from '../xp-inbox.js';
import { totalsReady } from '../../../supabase/functions/leaders-api/expert-counts.js';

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

// التاريخ وحده يُقرأ بيومه (UTC)، والطابع الزمني بيومه في توقيت الرياض لا توقيت الجهاز (N12)
const fmt = (d) => (d ? new Date(String(d).length === 10 ? `${d}T00:00:00Z` : d).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: String(d).length === 10 ? 'UTC' : 'Asia/Riyadh' }) : '·');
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
      {keys.map((k) => {
        // النجوم ltr: السهم الأيمن يزيد (radio-keys.js)
        const stars = [1, 2, 3, 4, 5];
        const onKey = radioKeys(stars, v[k], (n) => setV({ ...v, [k]: n }), { rtl: false });
        return (
          <div key={k} className="rx-row"><span>{criteria[k]}</span>
            <span className="rx-stars" role="radiogroup" aria-label={criteria[k]}>{stars.map((n) => <button key={n} type="button" role="radio" aria-checked={v[k] === n} tabIndex={rovingTab(stars, v[k], n)} aria-label={`${n} من 5`} className={n <= (v[k] || 0) ? 'on' : ''} onClick={() => setV({ ...v, [k]: n })} onKeyDown={onKey}>★</button>)}</span>
          </div>
        );
      })}
      <textarea className="input" rows={2} maxLength={1000} placeholder="ملاحظة للبرنامج عن تقدّمه (اختياري، لا يراها المشارك)" value={comment} onChange={(e) => setComment(e.target.value)} />
      {err && <div className="alert err small" role="alert">{err}</div>}
      <button className="btn sm" disabled={busy || !keys.every((k) => v[k])} onClick={send}>{busy ? 'لحظة…' : 'احفظ التقييم'}</button>
    </div>
  );
}


// المستشار الأساسي: نماذج مشاركي دفعته بانتظار تقييمه، بالمعيار نفسه في لوحة الإدارة
// H8: الجدول يُقرأ جدولًا بأعمدته (AnswerVal في ModelAnswers.jsx، القارئ نفسه في ملف المشارك M4)
// «بوابتان، والباقي ملاحظات» (قرار المالك 2026-11-23): التسليم محتسب للمشارك، والمستشار يقرأ ويكتب ملاحظة أو يطلب تعديلًا.
// «للقراءة» مجمّعة بالمشارك والأطول انتظارًا أولًا مع «علّمها كلها مقروءة»، وبطاقة المبادرة وحدها اعتماد أو إعادة (model-review.js)
// H9: الزر المعطل لا يُظهر title في أغلب المتصفحات ولا يصله قارئ الشاشة، فالسبب على غلافه وسطر مرئي مربوط به
const RETURN_NEEDS_NOTE_AR = 'اكتب ملاحظة تشرح المطلوب تعديله أولًا';
// H10: السطر محجوز المكان (text) ظاهرًا أو مخفيًا، فلا يتحرك صف الأزرار مع أول حرف يُكتب
function DisabledWhy({ why, text = why, id, children }) {
  if (!text) return children;
  return <span className="xpp-why" title={why || undefined}>{React.cloneElement(children, why ? { 'aria-describedby': id } : {})}<small id={id} className="muted" aria-hidden={why ? undefined : true} style={why ? undefined : { visibility: 'hidden' }}> {text}</small></span>;
}

// R7: قسم تعذّر جلبه (انقطاع الشبكة أو انشغال الخادم) يقول ذلك ويعيد المحاولة وحده، ولا يُسقط بقية اللوحة ولا يختفي صامتًا
const canRetry = transientFail;
// النتيجة التي حلّت محل زرها تأخذ التركيز حين تظهر، إن كان قد سقط
const focusOnce = (el) => { restoreFocus(el); };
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
// تصور لوحة الخبير، المرحلة 2: «ينتظرني» يبقى في طبقة العمل (مطلوب منك الآن)، و«عالقون» و«متأخرون فعليًا» متابعة تنتقل إلى «مشاركوك»
const TRIAGE_CAP = 5;
// عمود بعنوانه وعدده، أول خمسة ثم «اعرض الكل»، والعمود الموسَّع في العنوان (?col=): الرجوع من ملف أو نسخ الرابط يعيده كما كان (H16)
function TriageCol({ k, title, list, empty, card, count = true }) {
  const [more, setMore] = useState(() => parseXpRoute(location.pathname, location.search).col === k);
  const shown = more ? list : list.slice(0, TRIAGE_CAP);
  return (
    <div className="stack xpp-triage-col" data-testid={`triage-${k}`}>
      <p className="small"><b>{title}</b>{count && <span className="muted"> · {list.length}</span>}</p>
      {!list.length ? <p className="muted small">{empty}</p> : shown.map(card)}
      {shown.length < list.length && <button type="button" className="link small" onClick={() => { setMore(true); replaceXpQuery({ col: k }); }}>اعرض الكل ({list.length})</button>}
    </div>
  );
}
// «أعدتُها وتنتظر المشارك» (اعتمده المالك 2026-12-13): ما أعاده الخبير بطاقةً أو وثيقة ولم يُعد تسليمه، منذ متى وملاحظته.
// للاطلاع وحده ومطوي: لا يدخل في أعداد الصندوق ولا الرأس، ولا يظهر إن فرغ. تعذّر قراءته يُسقط القسم وحده بصمت
// initial: من الطلب المجمّع (preload.returned) فلا طلب ثانٍ عند فتح اللوحة؛ يُطلب وحده بعد كتابة (rev) أو إن أُرجئ
function ReturnedMine({ initial, rev = 0, onFile }) {
  const [d, setD] = useState(initial ?? null);
  const first = React.useRef(initial !== undefined);
  useEffect(() => {
    if (first.current) { first.current = false; return undefined; }
    let on = true;
    readWithRetry(() => xpCall('xp.returned-mine')).then((r) => { if (on) setD(r || null); });
    return () => { on = false; };
  }, [rev]);
  if (!d?.success || !d.items?.length) return null;
  return (
    <section className="card stack" aria-labelledby="xp-returned" data-testid="xp-returned">
      <details>
        <summary><h2 className="as-h3 xpp-inline-h" id="xp-returned">{XP_RETURNED_AR.title} <small className="muted">· <bdi>{d.total}</bdi></small></h2></summary>
        <p className="small muted">{XP_RETURNED_AR.hint}</p>
        <ul className="plain stack">
          {d.items.map((x) => (
            <li key={`${x.kind}:${x.id}`} className="xpp-person" data-testid="xp-returned-row">
              <div className="row between"><span><b><bdi>{x.name || '·'}</bdi></b>{x.test && <span className="chip"> {XP_QUEUE_AR.test}</span>} <small className="muted">{XP_RETURNED_AR.kind[x.kind]} · {XP_RETURNED_AR.since(fmt(x.at))}</small></span>
                <button type="button" className="btn ghost sm" onClick={() => onFile(x.participant_id)}>{XP_INBOX_AR.open}</button></div>
              {x.note && <small><span className="muted">{XP_RETURNED_AR.note}: </span>{x.note}</small>}
            </li>
          ))}
        </ul>
        {d.total > d.items.length && <p className="small muted">{XP_RETURNED_AR.more(d.total - d.items.length)}</p>}
      </details>
    </section>
  );
}
// بنود الصندوق الواحد التي لا مصدر لها إلا صندوق الخادم (queueExtras في xp-inbox.js): طلبات تعديل البطاقة المعتمدة وتحديثات الوثيقة
// المعتمدة والتقييم الختامي المعاد، ومعالم منجزة بلا تقييم بالمعيار. قرار كلٍّ في ملف المشارك (waitingAction)، الأقدم أولًا
function FileItems({ id, title, items, onOpen, queue }) {
  if (!items.length) return null;
  const list = triageBoard({ items }).waiting;
  return (
    <section className="card stack" aria-labelledby={id} data-testid={id}>
      <h2 className="as-h3" id={id}>{title} <small className="muted">· <bdi>{list.reduce((n, x) => n + (x.n || 1), 0)}</bdi></small></h2>
      {queue?.truncated && <p className="small muted" role="note">{queueCutAr(queue)}</p>}
      {list.map((x) => (
        <div key={`${x.participant_id}-${x.key}`} className="xpp-person" data-inbox-key={`${x.inbox}:${x.key}:${x.participant_id}`}>
          <div className="row between"><b>{x.name || '·'}</b>
            <button type="button" className="btn ghost sm" onClick={() => onOpen(x.participant_id)}>{waitingAction(x).label}</button></div>
          <small className="muted">{x.text}{x.days != null ? ` · ${waitAgeAr(x.days)}` : ''}</small>
        </div>
      ))}
    </section>
  );
}

// متابعة المشاركين في «مشاركوك»: «عالقون» بلا تقدم و«متأخرون فعليًا» عن معالمهم، ولكلٍّ «ذكّر» باسم المرشد و«افتح الملف»
function FollowUp({ queue, onOpen }) {
  const [note, say] = useNotice();
  const [sent, setSent] = useState({});
  const [nudging, setNudging] = useState(null);
  const b = triageBoard(queue);
  if (!b || (!b.idle.length && !b.late.length)) return null;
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
  return (
    <section className="card stack" aria-labelledby="xp-follow">
      <h2 className="as-h3" id="xp-follow">{XP_REF_AR.follow}</h2>
      <Notice note={note} onClose={() => say(null)} reveal />
      <div className="xpp-cols">
        <TriageCol k="idle" title="عالقون" list={b.idle} empty="لا أحد بلا تقدم منذ أسبوع." card={(x) => (
          <div key={x.participant_id} className="xpp-person">
            <div className="row between"><b>{x.name}</b>
              <span className="row">{remind(x)}<button type="button" className="btn ghost sm" onClick={() => onOpen(x.participant_id)}>افتح الملف</button></span></div>
            <small className="muted">بلا تقدم {waitAgeAr(x.days)}</small>
          </div>
        )} />
        <TriageCol k="late" title={latePeopleAr(b.late.length)} count={false} list={b.late} empty="لا معالم متأخرة عن موعدها." card={(x) => (
          <div key={x.participant_id} className="xpp-person">
            <div className="row between"><b>{x.name}</b>
              <span className="row">{remind(x)}<button type="button" className="btn ghost sm" onClick={() => onOpen(x.participant_id)}>افتح الملف</button></span></div>
            <small className="muted">«{x.title}» متأخر {countAr(x.days, 'يومًا واحدًا', 'يومين', 'أيام', 'يومًا')}</small>
          </div>
        )} />
      </div>
    </section>
  );
}

// مجموعة اختيار مسطحة (تبويب بحافة وخط ذهبي للمختار) بنمط ARIA: محطة Tab واحدة، والأسهم تنقل الاختيار والتركيز (radio-keys.js)
function SegRadio({ label, value, options, onChange, testid = undefined, className = 'xpp-seg' }) {
  const values = options.map(([k]) => k);
  const keys = radioKeys(values, value, onChange);
  return (
    <div className={className} role="radiogroup" aria-label={label} data-testid={testid}>
      {options.map(([k, l]) => <button key={String(k)} type="button" role="radio" aria-checked={value === k} tabIndex={rovingTab(values, value, k)} className={value === k ? 'on' : ''} onClick={() => onChange(k)} onKeyDown={keys}>{l}</button>)}
    </div>
  );
}

// السلّم الرباعي الواحد بأسمائه ومراسيه (D08)، كما في أداة المراجع في اللوحة، بمفاتيح الأسهم. في النموذج العادي اختياري يُلغى بضغطة ثانية
function RubricRadios({ value, onChange, optional }) {
  const values = RUBRIC_SCALE.levels.map((l) => l.n);
  const keys = radioKeys(values, value, onChange);
  return (
    <div className="rx-scale" role="radiogroup" aria-label={XP_QUEUE_AR.rubric}>{RUBRIC_SCALE.levels.map((l) => (
      <button key={l.n} type="button" role="radio" aria-checked={value === l.n} tabIndex={rovingTab(values, value, l.n)} className={value === l.n ? 'on' : ''}
        onClick={() => onChange(value === l.n && optional ? 0 : l.n)} onKeyDown={keys}>
        <b>{l.ar}</b><small>{l.anchor_ar}</small></button>
    ))}</div>
  );
}

// إجابات التسليم بأسئلة نموذجه (H8: الجدول جدولًا بأعمدته)، وعلامة ما بقي من نص المثال
function Answers({ fields, answers, cohortStart = null }) {
  return (
    <>
      <ResidueFlag fields={fields} answers={answers} />
      <dl className="adv-answers">{(fields || []).map((fl) => <React.Fragment key={fl.key}><dt>{fl.label || fl.key}</dt><dd><AnswerVal field={fl} value={answers?.[fl.key]} cohortStart={cohortStart} /></dd></React.Fragment>)}</dl>
    </>
  );
}

// إجابات تسليم من القائمة الخفيفة (المرحلة 3، البند 7): القائمة بلا answers ولا fields، فتُجلب عند الفتح وحده (xp.review-item)
// وتُحفظ في ذاكرة القسم (cache) فلا يُعاد طلبها بالتنقل بين «التالي» والسابق. حمولة أقدم تحمل الإجابات فتُعرض كما هي
function ItemAnswers({ x, fields = undefined, cache }) {
  const inline = x.answers !== undefined;
  const [r, setR] = useState(() => (inline ? null : cache?.current?.get(x.id) || null));
  const [n, setN] = useState(0);
  useEffect(() => {
    if (inline) return undefined;
    const hit = cache?.current?.get(x.id);
    if (hit) { setR(hit); return undefined; }
    let on = true;
    setR(null);
    readWithRetry(() => xpCall('xp.review-item', { id: x.id })).then((res) => { if (res?.success && res.item) cache?.current?.set(x.id, res); if (on) setR(res || {}); });
    return () => { on = false; };
  }, [x.id, n]);
  if (inline) return <><PrevNote p={x.prev} /><Answers fields={fields ?? x.learning_models?.fields} answers={x.answers} cohortStart={x.cohort_start || null} /></>;
  if (!r) return <div aria-busy="true" data-testid="xp-item-loading"><span className="sr-only">{XP_QUEUE_AR.loading}</span><Skel h={12} /><Skel h={12} w="75%" style={{ marginTop: 6 }} /></div>;
  // رد بلا بند (أو مشوّه) خطأ قابل لإعادة المحاولة، لا انهيار للقسم كله
  if (!r.success || !r.item) return <p className="small alert warn" role="alert">{r.message || XP_QUEUE_AR.itemFailed} <button type="button" className="link small" onClick={() => setN((k) => k + 1)}>{XP_QUEUE_AR.retry}</button></p>;
  // سلسلة ملاحظات الفصل (المرحلة 7): يرى المستشار رد مشاركه ويعلّمها «تمت»؛ تغيير الحالة يعيد جلب البند
  return <><PrevNote p={r.item.prev} /><StaffThread thread={r.item.thread} ready={!!r.item.threads_ready} onChanged={() => { cache?.current?.delete(x.id); setN((k) => k + 1); }} /><Answers fields={r.item.fields} answers={r.item.answers} cohortStart={r.item.cohort_start || null} /></>;
}


// شارة الإحالة: «وصلك: دفعته بلا محكّم»، والسبب الطويل في title (العلة 12)
const RefBadge = ({ x }) => (x?.referred ? <span className="chip warn" title={ORPHAN_REASON[x.referred] || undefined} data-testid="xp-referred">{referredBadgeAr(x.referred)}</span> : null);

// لوحة قرار البطاقة المركزة داخل الصفحة (قرار المالك: لوحة لا صفحة في المرحلة 1): نص البطاقة أولًا ثم المعيار، وزران منفصلان،
// والتقدم «3 من 17» في الطابور. التركيز ينتقل إلى عنوانها حين تُفتح، وEscape يغلقها
function FocusPanel({ r, pos, total, f, setF, busy, onSend, onClose, onNext, onPrev = null, cache, sheet = false }) {
  const noteRef = React.useRef(null);
  const [help, setHelp] = useState(false);
  // الاختصارات في الحاسوب وحده (sheet = الهاتف): مستمع على النافذة ما دامت اللوحة مفتوحة، والكتابة في حقل لا تُقرأ اختصارًا
  const keyRef = React.useRef(null);
  keyRef.current = (e) => {
    const k = cardKey(e);
    if (!k || e.defaultPrevented) return;
    if (k === 'close') { if (help) { e.preventDefault(); setHelp(false); } return; }
    if (document.querySelector('[data-testid="confirm-dialog"]')) return;
    e.preventDefault();
    if (k === 'help') setHelp((h) => !h);
    else if (k === 'approve') { if (!busy && f.rating) onSend(r.src, 'reviewed'); }
    else if (k === 'note') noteRef.current?.focus?.();
    else if (k === 'next') onNext?.();
    else if (k === 'prev') onPrev?.();
  };
  useEffect(() => {
    if (sheet) return undefined;
    const h = (e) => keyRef.current?.(e);
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [sheet]);
  const head = React.useRef(null);
  useEffect(() => {
    const el = head.current;
    el?.closest('.xpp-focus')?.scrollIntoView?.({ block: 'nearest' });
    el?.focus?.({ preventScroll: true });
  }, [r.key]);
  // الورقة على الهاتف: ما خارج المحتوى (الترويسة والتذييل) خامل ومخفي ما دامت مفتوحة، فلا يعلو نصها شيء ولا يصله اللمس أو Tab
  useEffect(() => {
    if (!sheet) return undefined;
    const outside = [...document.querySelectorAll('body footer, body header')].filter((el) => !el.closest('.xpp-focus'));
    document.body.classList.add('xp-sheet-open');
    outside.forEach((el) => el.setAttribute('inert', ''));
    return () => { document.body.classList.remove('xp-sheet-open'); outside.forEach((el) => el.removeAttribute('inert')); };
  }, [sheet]);
  const x = r.src;
  const why = f.feedback.trim() ? null : RETURN_NEEDS_NOTE_AR;
  return (
    <li className="xpp-focus" data-xp-row={r.key} aria-labelledby={`xpf-${r.id}`} {...(sheet ? { role: 'dialog', 'aria-modal': 'true' } : {})} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); if (help) setHelp(false); else onClose(); } else if (sheet) trapTab(e, e.currentTarget); }}>
      <div className="xpp-focus-head">
        <h4 id={`xpf-${r.id}`} ref={head} tabIndex={-1}><bdi>{r.name}</bdi>{r.test && <span className="chip"> {XP_QUEUE_AR.test}</span>} · {XP_QUEUE_AR.kindLong.gate}</h4>
        <span className="row small muted">{total > 1 && <span>{XP_QUEUE_AR.progress(pos, total)}</span>}<span className={`chip xpp-age ${r.age.tone}`}>{r.age.text}</span><RefBadge x={r} /></span>
      </div>
      <section className="stack" aria-label={XP_QUEUE_AR.cardText}>
        <h5>{XP_QUEUE_AR.cardText}</h5>
        <div className="xpp-fields"><ItemAnswers x={x} cache={cache} /></div>
      </section>
      <section className="stack" aria-label={XP_QUEUE_AR.rubric}>
        <h5>{XP_QUEUE_AR.rubric}</h5>
        <RubricRadios value={f.rating} onChange={(n) => setF({ ...f, rating: n })} />
      </section>
      <textarea ref={noteRef} className="input" rows={3} maxLength={4000} aria-label={XP_QUEUE_AR.notePh} placeholder={XP_QUEUE_AR.notePh} value={f.feedback} onChange={(e) => setF({ ...f, feedback: e.target.value })} aria-keyshortcuts={sheet ? undefined : 'R'} data-testid="xp-q-note" />
      <NoteTemplates value={f.feedback} onChange={(v) => setF({ ...f, feedback: v })} max={4000} />
      {help && !sheet && (
        <div role="dialog" aria-label={XP_KEYS_AR.title} className="dz-keys-box" data-testid="xp-keys-dialog">
          <dl className="dz-keys small">{XP_KEYS_AR.rows.map(([k, v]) => <React.Fragment key={k}><dt><kbd>{k}</kbd></dt><dd>{v}</dd></React.Fragment>)}</dl>
          <button type="button" className="link small" onClick={() => setHelp(false)}>{XP_KEYS_AR.close}</button>
        </div>
      )}
      <div className="xpp-focus-acts">
        <DisabledWhy why={f.rating ? null : XP_QUEUE_AR.approveWhy} text={XP_QUEUE_AR.approveWhy} id={`awhy-${x.id}`}><button type="button" className="btn gold" data-testid="xp-q-approve" disabled={busy || !f.rating} onClick={() => onSend(x, 'reviewed')} aria-keyshortcuts={sheet ? undefined : 'A'}>{XP_QUEUE_AR.approve}</button></DisabledWhy>
        <DisabledWhy why={why} text={RETURN_NEEDS_NOTE_AR} id={`why-${x.id}`}><button type="button" className="btn ghost" disabled={busy || !!why} onClick={() => onSend(x, 'returned')}>{XP_QUEUE_AR.returnNote}</button></DisabledWhy>
        <span className="grow" />
        {onNext && <button type="button" className="link small" onClick={onNext} aria-keyshortcuts={sheet ? undefined : 'J'}>{XP_QUEUE_AR.next}</button>}
        {!sheet && <button type="button" className="link small" aria-expanded={help} aria-keyshortcuts="?" onClick={() => setHelp((h) => !h)} data-testid="xp-keys-btn">{XP_KEYS_AR.open}</button>}
        <button type="button" className="link small" onClick={onClose} aria-keyshortcuts={sheet ? undefined : 'Escape'}>{XP_QUEUE_AR.close}</button>
      </div>
    </li>
  );
}

// قرار البطاقة من رابطها (/x/g/<التسليم>، بريد البطاقة واليومي): لوحة القرار نفسها (FocusPanel، وعلى الهاتف ورقتها) لبطاقة واحدة،
// بعد الدخول إن لزم (العنوان يبقى كما هو حتى تُفتح اللوحة). قُرّرت أو ليست له أو لم توجد: حالة واضحة ومخرج إلى صندوقه
function CardLink({ sid, onBack, onFile }) {
  const phone = usePhone();
  const [d, setD] = useState(null);
  const [n, setN] = useState(0);
  const [f, setF] = useState({ rating: 0, feedback: '', keep: false });
  const [busy, setBusy] = useState(false);
  const [note, say] = useNotice();
  const cache = React.useRef(new Map());
  useEffect(() => {
    let on = true;
    setD(null);
    readWithRetry(() => xpCall('xp.card', { id: sid })).then((r) => { if (on) setD(r || {}); });
    return () => { on = false; };
  }, [sid, n]);
  const send = async (x, status) => {
    if (status === 'returned' && !f.feedback.trim()) { say(RETURN_NEEDS_NOTE_AR, true); return; }
    setBusy(true); say(null);
    const r = await xpCall('xp.review', { id: x.id, status, rating: f.rating || null, feedback: f.feedback });
    setBusy(false);
    if (!r?.success) { say(r?.message || XP_QUEUE_AR.retry, true); return; }
    setD({ success: true, state: 'decided', status, at: new Date().toISOString(), participant_id: x.participant_id, now: true });
  };
  if (!d) return <div className="page"><SectionSkeleton label={XP_CARD_LINK_AR.loading} /></div>;
  if (!d.success) {
    return <div className="page narrow"><div className="alert err" role="alert">{d.message || XP_QUEUE_AR.itemFailed} <button type="button" className="link small" onClick={() => setN((k) => k + 1)}>{XP_QUEUE_AR.retry}</button></div></div>;
  }
  if (d.state !== 'open') {
    const t = d.state === 'decided' ? [d.now ? (d.status === 'returned' ? XP_CARD_LINK_AR.returnedNow : XP_CARD_LINK_AR.approvedNow) : XP_CARD_LINK_AR.decided, XP_CARD_LINK_AR.decidedHint(d.status)]
      : d.state === 'forbidden' ? [XP_CARD_LINK_AR.forbidden, XP_CARD_LINK_AR.forbiddenHint] : [XP_CARD_LINK_AR.missing, XP_CARD_LINK_AR.missingHint];
    return (
      <div className="page narrow">
        <section className="card stack" data-testid="xp-card-state" data-state={d.state} aria-labelledby="xp-card-state-h">
          <h1 className="as-h3" id="xp-card-state-h">{t[0]}</h1>
          <p className="muted">{t[1]}{d.state === 'decided' && d.at ? ` ${fmt(d.at)}.` : ''}</p>
          <div className="row">
            <button type="button" className="btn" onClick={() => onBack()}>{XP_CARD_LINK_AR.back}</button>
            {d.state === 'decided' && d.participant_id && <button type="button" className="btn ghost" onClick={() => onFile(d.participant_id)}>{XP_CARD_LINK_AR.file}</button>}
          </div>
        </section>
      </div>
    );
  }
  const x = { ...d.item, learning_models: { ...(d.item.learning_models || {}), fields: d.item.fields } };
  const r = decisionQueue({ gates: [x] })[0];
  return (
    <div className="page wide xpp" data-testid="xp-card-link">
      <Notice note={note} onClose={() => say(null)} reveal />
      <ul className="plain xpp-q"><FocusPanel r={r} pos={1} total={1} f={f} setF={setF} busy={busy} onSend={send} onClose={() => onBack()} onNext={null} cache={cache} sheet={phone} /></ul>
    </div>
  );
}

// rev: عداد مراجعة اللوحة؛ كل كتابة في أي قسم تزيده (onChanged) فتعيد الأقسام الشقيقة جلب حالها
// تصور لوحة الخبير، المرحلة 1: «راجع» قسم واحد بطبقتين حقيقيتين (h3): «قرارات تنتظرك» طابور واحد لما يحبس المشارك (البطاقة
// والوثيقة والتقييم الختامي نائبًا) بالمتأخر أولًا، و«للقراءة» ما لا يحبس أحدًا. القرار يُخرج صفه محليًا بعد نجاحه ويفتح التالي،
// واللوحة تُزامَن مرة حين يُغلق الخبير التدفق أو ينتهي الطابور، لا بعد كل قرار.
// reveal: { pid, type, n } من «ينتظرني»: يُظهر صف المشارك نفسه (يرفع التصفية ويكمل الصفحة ويفتح المجموعة) لا رأس القسم
// onTally: عدّ القسم لرأس «يومك» (xp-today.js) كلما تغيرت حمولته، فالإخراج المحلي بعد القرار ينقص المربع فورًا
function AdvisorReviews({ initial, rev = 0, onChanged, onDecide = null, onFile = null, reveal = null, onTally = null, onData = null, kind = '' }) {
  const [d, setD] = useState(initial ?? null);
  const [open, setOpen] = useState(null);
  const [f, setF] = useState({ rating: 0, feedback: '', keep: false });
  const [busy, setBusy] = useState(false);
  const [note, say] = useNotice();
  // H12: «حسب المشارك» (الافتراضي، مع «علّمها كلها مقروءة») أو «حسب النموذج»: تسليمات نموذج واحد متتالية والمعيار بجانبها و«التالي»
  const [by, setBy] = useState(() => (parseXpRoute(location.pathname, location.search).read === 'model' ? 'model' : 'participant'));
  // H10: مجموعة «علّمها كلها مقروءة» تبقى مكانها صفًّا «تم ✓» لحظة قبل التحديث، فلا تقفز القائمة تحت المؤشر
  const [readDone, setReadDone] = useState(null);
  // بوابة المشرف العام (م3): «المحال إليّ» يقصر القائمتين على من وصله بالمستوى الثالث، والسبب بجانب كل منتظر
  const [onlyRef, setOnlyRef] = useState(false);
  // الطابور: البحث والشرائح والصفحة، والبطاقة المفتوحة في اللوحة المركزة، والصف المقضي لحظة «تم ✓»
  const [qf, setQf] = useState({ q: '', kind: '', late: false, cohort: '' });
  // ترتيب الطابور (المرحلة 3): الخادم يقطع صفحاته به، فتغييره يعيد الصفحة الأولى ما لم يكن الطابور محمّلًا كله
  const [order, setOrder] = useState('late');
  const [moreBusy, setMoreBusy] = useState(false);
  // إجابات ما فُتح من القائمة الخفيفة (ItemAnswers)، ما دام القسم قائمًا
  const answers = React.useRef(new Map());
  // مزامنة اللوحة بعد قرار أُخرج محليًا تعيد رأسها وأقسامها الشقيقة، لا هذا القسم (البند 7: لا تُعاد قراءة القائمة بعد قرار)
  const skipRev = React.useRef(false);
  const [limit, setLimit] = useState(QUEUE_PAGE);
  const [focus, setFocus] = useState(null);
  const [gone, setGone] = useState(null);
  // قرار البطاقة المؤجَّل بنافذة تراجع (سرعة القرار): صفه مخفي محليًا والتالية مفتوحة، والطلب يخرج بعد العدّ أو فور المغادرة
  const [undoQ, setUndoQ] = useState(null);
  const pendingCard = React.useRef(null);
  const [groupsOpen, setGroupsOpen] = useState({});
  const [scrollTo, setScrollTo] = useState(null);
  const dirty = React.useRef(false);
  const load = () => {
    // المزامنة بعد قرار محلي (sync) تزيد rev للأقسام الشقيقة: هذا القسم يتخطاها مرة، فلا تُعاد قراءة قائمته
    if (skipRev.current) { skipRev.current = false; return Promise.resolve(); }
    return readWithRetry(() => xpCall('xp.reviews', order === 'late' ? undefined : { order })).then((r) => { answers.current.clear(); setD(r); });
  };
  useEffect(() => { if (!initial || rev) load(); }, [rev]);
  useEffect(() => { if (!gone) return undefined; const t = setTimeout(() => setGone(null), 1600); return () => clearTimeout(t); }, [gone]);
  useEffect(() => { onTally?.(reviewTally(d, { finals: !!onFile })); onData?.(d); }, [d]);
  // شريحة الصندوق الواحد (بطاقات أو وثائق أو تقييم ختامي) تضبط نوع الطابور، و«الكل» وغيرها ترفعه
  useEffect(() => { setQf((cur) => (cur.kind === (INBOX_TO_QUEUE[kind] || '') ? cur : { ...cur, kind: INBOX_TO_QUEUE[kind] || '' })); setLimit(QUEUE_PAGE); }, [kind]);
  const changed = () => (onChanged ? onChanged() : load());
  // مزامنة اللوحة بعد قرارات أُخرجت محليًا: مرة واحدة حين يُغلق التدفق، والقسم نفسه لا يُعاد جلبه (حاله محلية صادقة)
  const sync = () => { if (dirty.current) { dirty.current = false; if (onChanged) { skipRev.current = true; onChanged(); } } };
  // صفحة من طابور الخادم (part = 'queue'): بعد المحمّل لـ«اعرض المزيد»، أو أولى بترتيب جديد
  const fetchQueue = async ({ replace = false, by = order } = {}) => {
    setMoreBusy(true);
    const r = await readWithRetry(() => xpCall('xp.reviews', { part: 'queue', order: by, offset: replace ? 0 : queueNextOffset(d) }));
    setMoreBusy(false);
    if (!r?.success) { say(r?.message || XP_QUEUE_AR.retry, true); return false; }
    setD((cur) => mergeQueueMore(cur, r, { replace }));
    return true;
  };
  const ready = !!d && !canRetry(d) && showReviews(d) && d.advisor;
  const keep = (x) => !onlyRef || !!x.referred || x.status !== 'submitted';
  const items = ready ? (d.items || []).filter(keep) : [];
  const { groups, gates } = readingList(items, undefined, 'oldest');
  const caps = ready ? (d.capstones || []).filter(keep) : [];
  const finalsIn = ready && onFile ? d.team_finals || [] : [];
  const queue = decisionQueue({ gates, caps, finals: finalsIn }, Date.now(), order);
  const rows = filterQueue(queue, qf).filter((r) => r.key !== undoQ?.key);
  // «من ينتظرني» إلى الصف نفسه: يُرفع ما يخفيه (التصفية والصفحة والطيّ)، ثم يُمرَّر إليه بعد الرسم
  useEffect(() => {
    if (!reveal || !ready) return;
    // البند بنوعه من الصندوق (المرحلة 3): card بطاقة في الطابور، وcapstone وثيقة، وmodel ما للقراءة أولًا ثم البطاقة
    const inQueue = (kind) => queue.find((r) => r.kind === kind && r.pid === reveal.pid);
    const reading = reveal.type === 'model' && groups.some((g) => g.id === reveal.pid);
    const gate = reveal.type === 'capstone' ? inQueue('doc') : reading ? null : inQueue('gate');
    if (gate) {
      setQf({ q: '', kind: '', late: false, cohort: '' });
      const i = queue.indexOf(gate);
      setLimit((n) => Math.max(n, Math.ceil((i + 1) / QUEUE_PAGE) * QUEUE_PAGE));
      setScrollTo(`[data-xp-row="${gate.key}"]`);
    } else if (groups.some((g) => g.id === reveal.pid)) {
      setBy('participant');
      setGroupsOpen((m) => ({ ...m, [reveal.pid]: true }));
      setScrollTo(`[data-xp-group="${reveal.pid}"]`);
    } else setScrollTo('#xp-reviews');
  }, [reveal?.n, ready]);
  useEffect(() => {
    if (!scrollTo) return;
    const el = document.querySelector(scrollTo);
    el?.scrollIntoView?.({ block: scrollTo === '#xp-reviews' ? 'start' : 'center' });
    el?.querySelector?.('button, summary')?.focus?.({ preventScroll: true });
    setScrollTo(null);
  }, [scrollTo]);

  // الهاتف أولًا: لوحة القرار ورقة بملء الشاشة حتى 620px، وزر الرجوع يغلقها ولا يغادر اللوحة (xp-sheet.js)
  const phone = usePhone();
  const closeSheet = React.useRef(null);
  useEffect(() => {
    const off = flushOnLeave(window, () => pendingCard.current);
    return () => { off(); const q = pendingCard.current; if (q?.state === 'waiting') q.flush({ keepalive: true }); };
  }, []);
  useSheetHistory(phone && !!focus, () => closeSheet.current?.());
  if (canRetry(d)) return <SectionRetry title={XP_QUEUE_AR.section} res={d} onRetry={load} />;
  if (!showReviews(d)) return null;
  // فرق الخبراء (المرحلة 1): «للاطلاع» عدد منفصل عن «بانتظار قراري»، ولا يدخل العدّ القائم ولا الصندوق
  const team = teamCounts(d);
  // شريحة الصندوق: «فريقي» مبادرات الفريق بقرارك وحدها، و«قراءة» المجموعات وحدها، والبطاقات والوثائق والختامي الطابور وحده
  const parts = reviewParts(kind);
  const teamShown = parts.team ? (d.team_items || []).filter((c) => !parts.teamDecideOnly || c.can_decide) : [];
  // مبادرات الفريق: ما يقرّره النائب المعتمد أولًا ثم ما يطّلع عليه، وكل صف يفتح لوحة المراجعة (القراءة وحدها لمن لا يقرّر)
  const teamErr = d.team_error && <p className="small muted" role="status" data-testid="xp-team-error">تعذّر تحميل مبادرات الفريق. <button type="button" className="link small" onClick={load}>حاول مرة أخرى</button></p>;
  const capNote = teamCapNote(d);
  const teamList = teamShown.length > 0 && (
    <ul className="xpp-q" data-testid="xp-team-items">{capNote && <li><small className="muted" data-testid="xp-team-cap">{capNote}</small></li>}{teamShown.map((c) => (
      <li key={`t:${c.participant_id}`} className="xpp-ritem">
        <div className="xpp-ritem-head"><span><b><bdi>{c.participants?.full_name}</bdi>{c.participants?.is_test && <span className="chip"> حساب اختبار</span>}</b> · {XP_QUEUE_AR.kindLong.doc} <small className="muted">{fmt(c.submitted_at)}</small> <span className="chip">{c.can_decide ? roleBadgeAr({ my_role: 'deputy_approved' }) : XP_QUEUE_AR.view}</span></span>
          {open !== `team:${c.participant_id}` && <button type="button" className={`btn sm${c.can_decide ? ' gold' : ' ghost'}`} onClick={() => setOpen(`team:${c.participant_id}`)}>{c.can_decide ? XP_QUEUE_AR.review : XP_QUEUE_AR.view}</button>}</div>
        {open === `team:${c.participant_id}` && <CapstoneReviewForm teamOnly pid={c.participant_id} onClose={() => setOpen(null)} onDone={(m) => { setOpen(null); say(m); changed(); }} />}
      </li>
    ))}</ul>
  );
  if (!d.advisor) {
    // التقييم الختامي المرفوع الذي يقرّره نائبًا (قرار الشهادة 2ب): الصف يفتح ملف المشارك، وفيه الاعتماد أو الإعادة
    const finals = (d.team_finals || []).length > 0 && onFile && (!kind || kind === 'final') && (
      <ul className="xpp-q" data-testid="xp-team-finals">{d.team_finals.map((x) => (
        <li key={`tf:${x.participant_id}`} className="xpp-ritem">
          <div className="xpp-ritem-head"><span><b><bdi>{x.participants?.full_name}</bdi></b> · {XP_QUEUE_AR.kindLong.final} <small className="muted">{fmt(x.submitted_at)}</small> <span className="chip">{roleBadgeAr({ my_role: 'deputy_approved' })}</span></span>
            <button type="button" className="btn gold sm" onClick={() => onFile(x.participant_id)}>{XP_QUEUE_AR.review}</button></div>
        </li>
      ))}</ul>
    );
    return (
      <section className="card stack xpp-rv" aria-labelledby="xp-reviews">
        <h2 className="as-h3" id="xp-reviews">مبادرات فريقي</h2>
        <Notice note={note} onClose={() => say(null)} reveal />
        {team && parts.team && <p className="small muted" data-testid="xp-team-read">{team.line}</p>}
        {parts.team && teamErr}
        {teamList}
        {finals}
        {hasBulk(d) && <div className="xpp-bar"><XpBulk onChanged={changed} /></div>}
      </section>
    );
  }
  const refCount = new Set([...(d.items || []), ...(d.capstones || [])].filter((x) => x.referred).map((x) => x.participant_id)).size;
  // العلة 1: «حسب النموذج» يحترم «المحال إليّ» كما يحترمه «حسب المشارك»: المصدر القائمة المصفّاة نفسها
  const models = by === 'model' ? readingByModel(items) : [];
  // العدّاد الصادق الواحد (المرحلة 3): من إجماليات الخادم بلا حساب الاختبار (reviewTally نفسها التي تعدّ مربعات «يومك»)، لا من المعروض
  const shownRead = groups.reduce((n, g) => n + g.items.length, 0);
  const all = reviewTally(d, { finals: !!onFile }) || { decisions: queue.length, reading: shownRead };
  const waiting = all.decisions + all.reading;
  // «المحال إليّ» يقصر القائمتين على المحمّل منه، فعدّادا الطبقتين عدد ما يُعرض حينها
  const tally = onlyRef ? { decisions: queue.length, reading: shownRead } : all;
  // سطرا القطع: لكل قائمة سقفها وعددها الدقيق، بأصله (مع حساب الاختبار المعروض بشارته) ومعه ما لا يُعدّ منه
  const allRead = readingList(ready ? d.items || [] : [], undefined, 'oldest').groups.reduce((n, g) => n + g.items.length, 0);
  const capRead = readCapAr(allRead, d.read_total ?? d.pending_total, 'read', Number.isFinite(d.read_counted) ? d.read_total - d.read_counted : 0);
  const qTotal = queueTotalFor(d, { ...qf, ref: onlyRef }, finalsIn.length);
  const qShown = filterQueue(queue, { ...qf, q: '' }).length;
  const qTests = Number.isFinite(d.queue_counted) && !qf.kind && !qf.late ? d.queue_total - d.queue_counted : 0;
  const capGates = qTotal != null ? readCapAr(qShown, qTotal, 'gates', qTests) : null;
  const serverMore = queueHasMore(d);
  const lateN = Number.isFinite(d.gates_late) && Number.isFinite(d.capstones_late) ? d.gates_late + d.capstones_late + queue.filter((r) => r.kind === 'final' && r.age.late > 0).length : queue.filter((r) => r.age.late > 0).length;
  const cohortName = new Map((d.cohorts || []).map((c) => [c.id, c.name]));
  const cohorts = (d.cohorts || []).filter((c) => queue.some((r) => r.cohort === c.id));
  const kinds = QUEUE_KINDS.filter((k) => queue.some((r) => r.kind === k));
  const page = rows.slice(0, limit);
  // «اعرض 25 أخرى (بقي N)»: N من إجمالي الخادم حين يُعرف للشرائح المختارة، وإلا من المحمّل؛ وما بعد المحمّل يُطلب من الخادم
  const more = morePage(page.length, qTotal != null && !qf.q.trim() ? Math.max(qTotal, rows.length) : rows.length);
  const showMore = async () => {
    if (limit + QUEUE_PAGE > rows.length && serverMore && !(await fetchQueue())) return;
    setLimit((n) => n + QUEUE_PAGE);
  };
  const changeOrder = async (o) => {
    if (o === order) return;
    setLimit(QUEUE_PAGE); openFocus(null);
    // الطابور محمّل كله: يُرتَّب محليًا بالمقارن نفسه، وإلا تُطلب صفحته الأولى بالترتيب الجديد
    if (!serverMore) { setOrder(o); return; }
    if (await fetchQueue({ replace: true, by: o })) setOrder(o);
  };
  // «التالي» في القراءة حسب النموذج: يفتح التسليم الذي يلي المفتوح في النموذج نفسه
  const nextOf = (x) => { const m = models.find((mm) => mm.items.some((y) => y.id === x.id)); const i = m ? m.items.findIndex((y) => y.id === x.id) : -1; return m && i >= 0 ? m.items[i + 1] || null : null; };
  const resetForm = () => setF({ rating: 0, feedback: '', keep: false });
  const openItem = (x) => { setOpen(x ? x.id : null); resetForm(); if (!x) sync(); };
  const openFocus = (r) => { setFocus(r ? r.key : null); setOpen(null); resetForm(); if (!r) sync(); };
  closeSheet.current = () => openFocus(null);
  const done = (d.items || []).filter((x) => x.status !== 'submitted').slice(0, 8);
  const send = async (x, status) => {
    const gate = isGateModel(x.learning_models?.key);
    if (status === 'returned' && !f.feedback.trim()) { say(RETURN_NEEDS_NOTE_AR, true); return; }
    setBusy(true); say(null);
    // H9: في الإعادة يختار الخبير تعليق الاحتساب حتى يعيد التسليم (الافتراضي) أو إبقاءه محتسبًا
    const r = await xpCall('xp.review', { id: x.id, status, rating: f.rating || null, feedback: f.feedback, ...(status === 'returned' && !gate ? { keep_counted: !!f.keep } : {}) });
    setBusy(false);
    // الفشل يُبقي الصف مكانه برسالته (العلة 10): لا يُخرج شيء قبل نجاح الطلب
    if (!r.success) { say(r.message, true); return; }
    say(status === 'returned' ? (gate ? 'أُعيدت البطاقة للمشارك بملاحظتك.' : f.keep ? 'أُعيد للمشارك ليعدّله، ويبقى محتسبًا له.' : 'أُعيد للمشارك ليعدّله، ويُعلَّق احتسابه حتى يعيد تسليمه.') : (gate ? 'اعتُمدت البطاقة.' : 'حُفظت ملاحظتك.'));
    dirty.current = true;
    const key = `gate:${x.id}`;
    const nextGate = gate ? nextCard(rows, key) : null;
    const nextRead = !gate && by === 'model' ? nextOf(x) : null;
    if (gate) setGone({ key, name: x.participants?.full_name || '', at: page.findIndex((y) => y.key === key) });
    answers.current.delete(x.id);
    setD((cur) => settleItem(cur, x.id, { status, rating: f.rating || null, feedback_ar: f.feedback }));
    if (gate) openFocus(nextGate);
    else openItem(nextRead);
  };
  // قرار البطاقة بنافذة تراجع: لا طلب قبل انتهاء العدّ أو «أرسل الآن» أو المغادرة، والتراجع يعيد البطاقة بما كُتب فيها.
  // قرار جديد يرسل المعلّق قبله فورًا، فلا يتعلق إلا قرار واحد ولا يُرسل قرار مرتين (createUndoSend يحرس الإرسال بعلم)
  const commitCard = async (x, status, fs, keepalive) => {
    const key = `gate:${x.id}`;
    const r = await xpCall('xp.review', { id: x.id, status, rating: fs.rating || null, feedback: fs.feedback }, keepalive ? { keepalive: true } : null);
    if (pendingCard.current?.key === key) pendingCard.current = null;
    setUndoQ((u) => (u?.key === key ? null : u));
    if (!r?.success) { say(r?.message || XP_QUEUE_AR.retry, true); return r; }
    say(status === 'returned' ? 'أُعيدت البطاقة للمشارك بملاحظتك.' : 'اعتُمدت البطاقة.');
    dirty.current = true;
    answers.current.delete(x.id);
    setD((cur) => settleItem(cur, x.id, { status, rating: fs.rating || null, feedback_ar: fs.feedback }));
    // التدفق أُغلق قبل وصول الرد: تُزامَن اللوحة الآن كما تُزامَن عند الإغلاق
    setFocus((cur) => { if (cur == null) setTimeout(sync, 0); return cur; });
    return r;
  };
  const decideCard = (x, status) => {
    if (status === 'returned' && !f.feedback.trim()) { say(RETURN_NEEDS_NOTE_AR, true); return; }
    pendingCard.current?.flush();
    const key = `gate:${x.id}`;
    const fs = { ...f };
    const nextGate = nextCard(rows, key);
    say(null);
    const p = createUndoSend({
      ms: UNDO_MS,
      send: ({ keepalive }) => commitCard(x, status, fs, keepalive),
      onTick: (left) => setUndoQ((u) => (u?.key === key ? { ...u, left } : u)),
    });
    p.key = key;
    pendingCard.current = p;
    setUndoQ({ key, x, fs, kind: status === 'returned' ? 'return' : 'accept', left: Math.ceil(UNDO_MS / 1000) });
    p.start();
    openFocus(nextGate && nextGate.key !== key ? nextGate : null);
  };
  const undoCard = () => {
    const u = undoQ;
    if (!u || !pendingCard.current?.cancel()) return;
    pendingCard.current = null;
    setUndoQ(null);
    setFocus(u.key); setOpen(null); setF(u.fs);
    say(UNDO_AR.undone);
  };
  // H10: إجراء جماعي بلا تراجع، فيُؤكَّد بعدد ما سيُعلَّم مقروءًا. البطاقات (البوابات) خارجه.
  // المرحلة 3، البند 6: يُرسل معرّفات المعروض وحدها، فيُعلِّم الخادم ما رآه الخبير بالعدد الذي أكّده، لا كل المسلَّم للمشارك
  const readAll = async (g) => {
    if (!(await askConfirm(readAllConfirm(g), { ok: 'علّمها مقروءة' }))) return;
    const ids = g.items.map((x) => x.id);
    setBusy(true); say(null);
    const r = await xpCall('xp.review-bulk', { participant_id: g.id, ids });
    setBusy(false);
    if (!r.success) { say(r.message, true); return; }
    say(XP_QUEUE_AR.readMarked(Number.isFinite(r.marked) ? r.marked : ids.length, ids.length, g.name));
    setReadDone(g.id);
    setTimeout(() => { setReadDone(null); for (const id of ids) answers.current.delete(id); setD((cur) => settleMany(cur, ids, { status: 'reviewed' })); dirty.current = true; sync(); }, 1200);
  };
  // تسليم للقراءة (ملاحظة لا اعتماد)، مفتوحًا تحت صفه. في «حسب النموذج» الإجابات فوق القائمة فلا تتكرر هنا
  const item = (x, inModel = false) => {
    const nx = inModel ? nextOf(x) : null;
    const why = f.feedback.trim() ? null : RETURN_NEEDS_NOTE_AR;
    return (
      <div key={x.id} className="xpp-ritem" data-xp-item={x.id}>
        <div className="xpp-ritem-head"><span>{inModel ? <b><bdi>{x.participants?.full_name}</bdi>{x.participants?.is_test && <span className="chip"> حساب اختبار</span>}</b> : <b>{x.learning_models?.title_ar}</b>} <small className="muted">{fmt(x.submitted_at)}</small> <RefBadge x={x} /></span>
          {open !== x.id && <button type="button" className="btn ghost sm" onClick={() => openItem(x)}>{XP_QUEUE_AR.read}</button>}</div>
        {open === x.id && (
          <div className="stack" style={{ gap: 8 }}>
            {!inModel && <ItemAnswers x={x} cache={answers} />}
            <RubricRadios value={f.rating} optional onChange={(n) => setF({ ...f, rating: n })} />
            <textarea className="input" rows={3} maxLength={4000} aria-label={XP_QUEUE_AR.readNotePh} placeholder={XP_QUEUE_AR.readNotePh} value={f.feedback} onChange={(e) => setF({ ...f, feedback: e.target.value })} />
            <div className="row">
              <button type="button" className="btn sm" disabled={busy} onClick={() => send(x, 'reviewed')}>{f.feedback.trim() || f.rating ? XP_QUEUE_AR.sendNote : XP_QUEUE_AR.readOne}</button>
              {/* فصل في وثيقة المبادرة: ملاحظة لا إعادة («الوثيقة الحية»، chapterNoteOnly) */}
              {!chapterNoteOnly(x.learning_models) && <DisabledWhy why={why} text={RETURN_NEEDS_NOTE_AR} id={`why-${x.id}`}><button type="button" className="btn ghost sm" disabled={busy || !!why} onClick={() => send(x, 'returned')}>{XP_QUEUE_AR.needsEdit}</button></DisabledWhy>}
              <button type="button" className="link small" onClick={() => openItem(null)}>{XP_QUEUE_AR.cancel}</button>
              {nx && <button type="button" className="link small" onClick={() => openItem(nx)}>{XP_QUEUE_AR.next}</button>}</div>
            {!chapterNoteOnly(x.learning_models) && (
              <fieldset className="row wrap small" aria-label="الاحتساب عند طلب التعديل"><legend className="small">إن طلبت تعديلًا:</legend>
                <label><input type="radio" name={`keep-${x.id}`} checked={!f.keep} onChange={() => setF({ ...f, keep: false })} /> {RETURN_COUNT_AR.suspend}</label>
                <label><input type="radio" name={`keep-${x.id}`} checked={!!f.keep} onChange={() => setF({ ...f, keep: true })} /> {RETURN_COUNT_AR.keep}</label>
              </fieldset>
            )}
          </div>
        )}
      </div>
    );
  };
  // صف الطابور: صورة أحرف، والاسم بوزن 600، والجهة وتاريخ التسليم، وشارة النوع وحبة العمر والإحالة، وفعل أساسي ذهبي واحد
  const queueRow = (r) => {
    const act = r.kind === 'gate' ? () => openFocus(r) : r.kind === 'final' ? () => onFile(r.pid) : onDecide ? () => onDecide(r.pid) : () => setOpen(`cap:${r.pid}`);
    const capOpen = r.kind === 'doc' && open === `cap:${r.pid}`;
    return (
      <li key={r.key} className="xpp-qrow" data-xp-row={r.key}>
        <span className="sh-avatar" aria-hidden="true">{initialsOf(r.name)}</span>
        <span className="xpp-qmain"><b className="xpp-qname"><bdi>{r.name}</bdi>{r.test && <span className="chip"> {XP_QUEUE_AR.test}</span>}</b>
          <span className="xpp-qsub">{[r.org, cohorts.length > 1 ? cohortName.get(r.cohort) : null, `${XP_QUEUE_AR.submitted} ${fmt(r.at)}`, r.revisions ? XP_QUEUE_AR.revised(r.revisions) : null].filter(Boolean).join(' · ')}</span></span>
        <span className="xpp-qmeta"><span className={`chip xpp-kind k-${r.kind}`} data-kind={r.kind} title={`${XP_QUEUE_AR.kindLong[r.kind]}: ${XP_QUEUE_AR.kindHint[r.kind]}`}>{XP_QUEUE_AR.kind[r.kind]}</span><span className={`chip xpp-age ${r.age.tone}`}>{r.age.text}</span><RefBadge x={r} /></span>
        <span className="xpp-qact">
          {!capOpen && <button type="button" className="btn gold sm" data-testid={r.kind === 'doc' && onDecide ? 'xp-open-decide' : 'xp-q-review'} onClick={act}>{XP_QUEUE_AR.review}</button>}
          {/* الوثيقة: صفحة القرار (المرحلة 3) هي الفعل الأساسي، والنافذة والقرار السريع في «⋯» */}
          {r.kind === 'doc' && <details className="xpp-more"><summary aria-label={`${XP_QUEUE_AR.moreActions}: ${r.name}`}>⋯</summary>
            <div>
              <button type="button" onClick={async (e) => { e.currentTarget.closest('details').open = false; const m = await openInitiative(r.pid); if (m) say(m, true); }}>{XP_QUEUE_AR.openWindow}</button>
              {onDecide && !capOpen && <button type="button" onClick={(e) => { e.currentTarget.closest('details').open = false; setOpen(`cap:${r.pid}`); }}>{XP_QUEUE_AR.quick}</button>}
            </div></details>}
        </span>
        {capOpen && <div style={{ gridColumn: '1 / -1' }} className="stack">
          {/* القرار في الوثيقة يُخرج صفها محليًا (المرحلة 3، البند 7)، ثم تُزامَن اللوحة بلا إعادة قراءة القائمة */}
          <CapstoneReviewForm pid={r.pid} onClose={() => setOpen(null)} onDone={(m) => { setOpen(null); say(m); setD((cur) => settleDoc(cur, r.pid)); dirty.current = true; sync(); }} />
          {/* مسيرة الوثيقة بجانب القرار (المرحلة الأولى): خط الأساس مقابل المرسلة، مطوية حتى تُطلب */}
          <DocJourney pid={r.pid} />
        </div>}
      </li>
    );
  };
  const cards = rows.filter((r) => r.kind === 'gate');
  const listed = page.flatMap((r, i) => {
    const ghost = gone && gone.at === i ? [<li key={`gone:${gone.key}`} className="xpp-gone" aria-hidden="true"><bdi>{gone.name}</bdi><span className="chip ok">{XP_QUEUE_AR.done}</span></li>] : [];
    if (r.key !== focus) return [...ghost, queueRow(r)];
    const nx = nextCard(rows, r.key);
    const pv = prevCard(rows, r.key);
    return [...ghost, <FocusPanel key={r.key} sheet={phone} r={r} pos={cards.indexOf(r) + 1} total={cards.length} f={f} setF={setF} busy={busy} onSend={decideCard} cache={answers}
      onClose={() => { openFocus(null); setScrollTo(`[data-xp-row="${r.key}"]`); }} onNext={nx ? () => openFocus(nx) : null} onPrev={pv ? () => openFocus(pv) : null} />];
  });
  if (gone && gone.at >= page.length && gone.at >= 0) listed.push(<li key={`gone:${gone.key}`} className="xpp-gone" aria-hidden="true"><bdi>{gone.name}</bdi><span className="chip ok">{XP_QUEUE_AR.done}</span></li>);
  const nothing = !queue.length && !groups.length && !(d.team_items || []).length;
  return (
    <section className="card stack xpp-rv" aria-labelledby="xp-reviews">
      <h2 className="as-h3" id="xp-reviews">{XP_QUEUE_AR.section} <span className={`xpp-count${waiting ? '' : ' quiet'}`}><bdi>{waiting}</bdi></span></h2>
      <Notice note={note} onClose={() => say(null)} reveal />
      {undoQ && <div className="undo-float"><UndoToast kind={undoQ.kind} left={undoQ.left} onUndo={undoCard} onNow={() => pendingCard.current?.flush()} /></div>}
      {d.supervisor && refCount > 0 && <SegRadio label={REFERRED_AR.filter} testid="xp-referred-filter" value={onlyRef}
        options={[[false, REFERRED_AR.all], [true, `${REFERRED_AR.filter} · ${refCount}`]]} onChange={(k) => { setOnlyRef(k); setOpen(null); openFocus(null); }} />}
      {/* الإجراءات الجماعية على مبادرات مشاركيه (المرحلة 5): بعد البنود لا قبلها (تقييم التجربة 2026-12-14)، ويبقى ولو فرغ الطابور */}
      {nothing && !onlyRef
        ? <><div className="xpp-clear" role="status"><b>{XP_QUEUE_AR.allDone}</b><p className="small muted">{XP_QUEUE_AR.allDoneHint}</p></div><div className="xpp-bar"><XpBulk onChanged={changed} /></div></>
        : <>
          {/* «قرارات تنتظرك»: طابور واحد بالمتأخر أولًا، بحث وشرائح، و25 صفًّا ثم «اعرض المزيد» */}
          <div className="xpp-sub" aria-labelledby="xp-decisions" hidden={!parts.queue && !parts.team} style={parts.queue || parts.team ? undefined : { display: 'none' }} data-testid="xp-decisions-sub">
            <div className="xpp-sub-head">
              <h3 id="xp-decisions">{XP_QUEUE_AR.decisions} <span className={`xpp-count${tally.decisions ? '' : ' quiet'}`}><bdi>{tally.decisions}</bdi></span></h3>
              {kinds.length > 1 && <SegRadio label={XP_QUEUE_AR.kinds} value={qf.kind} options={[['', XP_QUEUE_AR.all], ...kinds.map((k) => [k, XP_QUEUE_AR.kind[k]])]} onChange={(k) => { setQf({ ...qf, kind: k }); setLimit(QUEUE_PAGE); }} />}
              {/* الدفعة (المرحلة 3): من الخادم لكل صف، والشريحة حين يجمع الطابور أكثر من دفعة */}
              {cohorts.length > 1 && <SegRadio label={XP_QUEUE_AR.cohort} testid="xp-cohort-filter" value={qf.cohort} options={[['', XP_QUEUE_AR.all], ...cohorts.map((c) => [c.id, c.name])]} onChange={(k) => { setQf({ ...qf, cohort: k }); setLimit(QUEUE_PAGE); }} />}
            </div>
            <p className="small muted">{XP_QUEUE_AR.decisionsHint}</p>
            {team && parts.team && <p className="small muted" data-testid="xp-team-read">مبادرات فريقي: بانتظار قراري <bdi>{(d.capstones_counted ?? caps.length) + team.toDecide}</bdi> · {team.line}</p>}
            {parts.team && teamErr}
            {teamList}
            {parts.queue && <>
            {queue.length >= QUEUE_SEARCH_FROM && <div className="xpp-tools">
              <input className="input" type="search" aria-label={XP_QUEUE_AR.search} placeholder={XP_QUEUE_AR.search} value={qf.q} onChange={(e) => { setQf({ ...qf, q: e.target.value }); setLimit(QUEUE_PAGE); }} />
              {lateN > 0 && <button type="button" className="xpp-toggle" aria-pressed={qf.late} onClick={() => { setQf({ ...qf, late: !qf.late }); setLimit(QUEUE_PAGE); }}>{XP_QUEUE_AR.late} · <bdi>{lateN}</bdi></button>}
              <SegRadio label={XP_QUEUE_AR.order} testid="xp-queue-order" value={order} options={QUEUE_ORDERS.map((o) => [o, XP_QUEUE_AR.orders[o]])} onChange={changeOrder} />
            </div>}
            {capGates && queue.length > 0 && <p className="small muted" role="note" data-testid="xp-queue-cap">{capGates}</p>}
            {qf.q.trim() && serverMore && <p className="small muted" role="note">{XP_QUEUE_AR.searchLoaded(queue.length)}</p>}
            {!queue.length ? <p className="muted small">{XP_QUEUE_AR.emptyDecisions}</p>
              : !rows.length ? <p className="muted small">{XP_QUEUE_AR.noMatch}</p>
              : <ul className="xpp-q" aria-labelledby="xp-decisions" data-testid="xp-queue">{listed}</ul>}
            {more.left > 0 && <button type="button" className="btn ghost sm xpp-more-btn" data-testid="xp-queue-more" disabled={moreBusy} aria-busy={moreBusy || undefined} onClick={showMore}>{moreBusy ? XP_QUEUE_AR.loading : XP_QUEUE_AR.more(more.page, more.left)}</button>}
            </>}
          </div>
          <div className="xpp-bar"><XpBulk onChanged={changed} /></div>
          {/* «للقراءة»: لا تحبس أحدًا. المبدّل وسطر القطع في رأس القسم، والمجموعات مطوية إلا أطولها انتظارًا */}
          <div className="xpp-sub" aria-labelledby="xp-reading" hidden={!parts.reading} style={parts.reading ? undefined : { display: 'none' }} data-testid="xp-reading-sub">
            <div className="xpp-sub-head">
              <h3 id="xp-reading">{XP_QUEUE_AR.reading} <span className="xpp-count quiet"><bdi>{tally.reading}</bdi></span></h3>
              {groups.length > 0 && <SegRadio label={XP_QUEUE_AR.byLabel} value={by} options={[['participant', XP_QUEUE_AR.byParticipant], ['model', XP_QUEUE_AR.byModel]]}
                onChange={(k) => { setBy(k); openItem(null); replaceXpQuery({ read: k === 'model' ? 'model' : null }); }} />}
            </div>
            <p className="small muted">{XP_QUEUE_AR.readingHint}</p>
            {capRead && groups.length > 0 && <p className="small muted" role="note">{capRead}</p>}
            {!groups.length && <p className="muted small">{XP_QUEUE_AR.emptyReading}</p>}
            {by === 'participant' && groups.map((g, gi) => (readDone === g.id
              ? <div key={g.id} className="row between xpp-gone" data-testid="read-done"><b><bdi>{g.name}</bdi></b><span className="chip ok">{XP_QUEUE_AR.done}</span></div>
              : <details key={g.id} className="xpp-group" data-xp-group={g.id} open={groupsOpen[g.id] ?? gi === 0} onToggle={(e) => { const o = e.currentTarget.open; setGroupsOpen((m) => (m[g.id] === o ? m : { ...m, [g.id]: o })); }}>
                <summary><span className="sh-avatar" aria-hidden="true">{initialsOf(g.name)}</span>
                  <span className="xpp-qmain"><b className="xpp-qname"><bdi>{g.name}</bdi>{g.test && <span className="chip"> {XP_QUEUE_AR.test}</span>}</b><span className="xpp-qsub">{[g.org, (d.cohorts || []).length > 1 ? cohortName.get(g.items[0]?.cohort_id) : null, `${XP_QUEUE_AR.lastAt} ${fmt(g.last)}`].filter(Boolean).join(' · ')}</span></span>
                  <span className="xpp-count quiet"><bdi>{g.items.length}</bdi></span></summary>
                <div className="xpp-group-body">
                  <div className="xpp-group-acts"><button type="button" className="link small" disabled={busy || !!readDone} onClick={() => readAll(g)}>{XP_QUEUE_AR.readAll(g.items.length)}</button></div>
                  {g.items.map((x) => item(x))}
                </div>
              </details>))}
            {by === 'model' && models.map((m) => {
              const at = m.items.findIndex((x) => x.id === open);
              return (
                <div key={m.key} className="stack xpp-model" style={{ gap: 6 }}>
                  <h4>{m.title} <span className="xpp-count quiet"><bdi>{m.items.length}</bdi></span>{at >= 0 && <small className="muted" data-testid="xp-read-progress">{XP_QUEUE_AR.progress(at + 1, m.items.length)}</small>}</h4>
                  {/* القارئ: إجابات المفتوح بأسئلة النموذج الثابتة فوق، ثم تسليمات الدفعة متتالية */}
                  {at >= 0 && <ItemAnswers x={m.items[at]} fields={m.model?.fields} cache={answers} />}
                  {m.items.map((x) => item(x, true))}
                </div>
              );
            })}
            {done.length > 0 && <details className="xpp-recent"><summary>{XP_QUEUE_AR.recent}</summary>
              <ul>{done.map((x) => (
                <li key={x.id}><b><bdi>{x.participants?.full_name}</bdi></b><span className="muted">{x.learning_models?.title_ar}</span>
                  <span className={`chip ${x.status === 'returned' ? 'warn' : 'ok'}`}>{x.status === 'returned' ? XP_QUEUE_AR.needsEdit : isGateModel(x.learning_models?.key) ? 'اعتُمدت' : 'قُرئ'}</span>
                  {x.rating ? <span className="muted">{rubricLevelAr(x.rating)}</span> : null}{x.reviewed_by ? <small className="muted">{x.reviewed_by}</small> : null}</li>
              ))}</ul></details>}
          </div>
        </>}
    </section>
  );
}

// مشاركو الخبير (المرحلة 9): دفعاته بصفته مستشارها، ومن أُسند إليه بطلب خدمة؛ لكلٍّ موجز وملف
const MINE_PAGE = 12;
// show360: مفتاح 360 من لوحة الخبير (features)؛ مطفأ فلا بطاقة 360 ولا طلب لها
// onQueue: صندوق الخبير (expertQueue) يعود مع كل قراءة للقائمة، فيُحدَّث به عداد رأس اللوحة بعد الإجراء بلا طلب ثانٍ
// آخر قائمة ناجحة تبقى معروضة بسطر وزر حين يتعذّر التحديث (rosterState، N2)
function MyParticipants({ onOpen, initial, f360, show360 = false, rev = 0, onQueue }) {
  const [view, setView] = useState(() => (initial ? rosterState(null, initial) : { d: null, stale: null }));
  const d = view.d;
  const load = () => readWithRetry(() => xpCall('xp.participants')).then((r) => { setView((v) => rosterState(v.d, r)); if (r?.success && r.queue) onQueue?.(r.queue); });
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
      {view.stale && <RetryLine res={{ ...view.stale, message: XP_STALE_AR.line, code: 'busy' }} onRetry={load} />}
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
            <small className="muted">{x.degraded ? [x.advisor ? 'مستشارها' : x.role_ar, XP_STALE_AR.row].filter(Boolean).join(' · ')
              : [x.cohort ? cohortAr(x.cohort) : null, x.advisor ? 'مستشارها' : x.role_ar, x.level_ar ? `${x.level_ar}${x.approved ? '' : ' (مبدئي)'}` : 'بلا قياس بعد', x.stage ? `المرحلة: ${x.stage}` : null, x.progress != null ? `${x.progress}٪` : null, x.continuous != null ? `المستمر ${x.continuous}٪` : null].filter(Boolean).join(' · ')}</small>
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
// onCount: ما ينتظر تأكيده لمربع «ردود» في رأس «يومك»
function PeerQueue({ initial, rev = 0, onChanged, onCount = null }) {
  const [d, setD] = useState(initial ?? null);
  useEffect(() => { onCount?.(d?.success && d.advisor ? peerQueueView(d.items).pending : 0); }, [d]);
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
  // القائمة والعدّاد من مصدر واحد (peerQueueView، N11): المؤكَّد الذي بقيت فيه إجابة تنتظرك يبقى معروضًا
  const { shown: open, pending } = peerQueueView(d.items);
  return (
    <section className="card stack" aria-labelledby="xp-peer">
      <h2 className="as-h3" id="xp-peer">طلبات الأقران {pending > 0 && <small className="muted" data-testid="xp-peer-pending">· {peerPendingAr(pending)}</small>}</h2>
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
// onLive: قاعة قائمة لدفعته (hallActive في xp-today.js)، فتفتح اللوحة مقطع «القاعة والحضور» المطوي، كما يفعل يوم الجلسة
function ExpertHall({ cohorts, onLive = null }) {
  const [cid, setCid] = useState(cohorts[0]?.id || '');
  // ما تقوله القاعة (toast(نص، خطأ؟)) يُعرض في بطاقتها. بلا reveal: السؤال الدوري قد يبلّغ إخفاقًا والخبير في قسم آخر
  const [note, say] = useNotice();
  const live = React.useRef(onLive);
  live.current = onLive;
  const call = useCallback((key, body) => xpCall(HALL_ACTION[key], body).then((r) => { if (key === 'state' && hallActive(r)) live.current?.(); return r; }), []);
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
// onLive: يوم جلسة (sessionLive في xp-today.js)، فتفتح اللوحة مقطع «القاعة والحضور» المطوي: عمل الساعة لا مرجع
function ExpertAttendance({ initial, onLive = null }) {
  const [d, setD] = useState(initial ?? null);
  const [qr, setQr] = useState(null);
  const [sheet, setSheet] = useState(null);
  useEffect(() => { if (initial === undefined) xpCall('xp.workshops').then(setD); else setD(initial); }, [initial]);
  useEffect(() => { if (d?.success && Array.isArray(d.sessions) && d.sessions.some((s) => sessionLive(s))) onLive?.(); }, [d]);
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
          <HeaderIdentity name={e.full_name} />
          <AccountSwitch here="expert" doors={d.switch_to} doSwitch={(to) => xpCall('xp.switch', { to })} />
          <button type="button" className="btn sm xpp-head-btn logout" onClick={async () => { if (await askSignOut('expert')) onOut(); }}>خروج</button>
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

// مبدّل المظهر في قائمة الحساب: «فاتح» و«داكن» و«حسب الجهاز»، مجموعة اختيار بمفاتيح الأسهم، والاختيار يُحفظ في متصفحه (xp-theme.js)
// «حسب الجهاز» بلا رمز: لا رمز له في خط التطبيق، والنص يكفيه
const THEME_ICON = { light: '☀', dark: '☾', system: null };
function ThemeSwitch({ value, onChange }) {
  const values = THEME_PREFS;
  const keys = radioKeys(values, value, onChange);
  return (
    <div className="xpp-theme" role="radiogroup" aria-label={XP_THEME_AR.label} data-testid="xp-theme">
      {values.map((k) => <button key={k} type="button" role="radio" aria-checked={value === k} tabIndex={rovingTab(values, value, k)} onClick={() => onChange(k)} onKeyDown={keys}>
        {THEME_ICON[k] && <span aria-hidden="true">{THEME_ICON[k]} </span>}{XP_THEME_AR[k]}</button>)}
    </div>
  );
}

// قائمة الحساب في الترويسة (تصور لوحة الخبير، المرحلة 2): المظهر والأرقام والشهادة والكتاب، فتبقى الصفحة للعمل.
// تُغلق بـEscape (ويعود التركيز إلى زرها) وبالضغط خارجها
function AccountMenu({ theme, onTheme, children }) {
  const ref = React.useRef(null);
  useEffect(() => {
    const out = (ev) => { const el = ref.current; if (el?.open && !el.contains(ev.target)) el.open = false; };
    document.addEventListener('pointerdown', out);
    return () => document.removeEventListener('pointerdown', out);
  }, []);
  const esc = (ev) => { const el = ref.current; if (ev.key === 'Escape' && el?.open) { ev.stopPropagation(); el.open = false; el.querySelector('summary')?.focus(); } };
  return (
    <details className="xpp-acct" ref={ref} onKeyDown={esc} data-testid="xp-account">
      <summary className="xpp-acct-btn">{XP_ACCOUNT_AR.menu}</summary>
      <div className="xpp-acct-pop" role="group" aria-label={XP_ACCOUNT_AR.menu}>
        <ThemeSwitch value={theme} onChange={onTheme} />
        {children}
      </div>
    </details>
  );
}

// ارتفاع الترويسة اللاصقة: يلتصق تحته شريط «يومك» وتقف عنده المراسي، ويتبع التفافها على الجوال
function useTopbarHeight() {
  const [h, setH] = useState(0);
  useEffect(() => {
    const tb = document.querySelector('.topbar');
    if (!tb) return undefined;
    const m = () => setH(Math.round(tb.getBoundingClientRect().height || 0));
    m();
    if (typeof ResizeObserver !== 'function') return undefined;
    const ro = new ResizeObserver(m);
    ro.observe(tb);
    return () => ro.disconnect();
  }, []);
  return h;
}

// يقفز إلى مرساة قسم: يفتح ما يطويها من المرجع، ثم يمرّر إليها وينقل التركيز إليها لقارئ الشاشة ولوحة المفاتيح
export function jumpTo(id) {
  const el = typeof document !== 'undefined' ? document.getElementById(id) : null;
  if (!el) return false;
  for (let p = el.parentElement; p; p = p.parentElement) if (p.tagName === 'DETAILS' && !p.open) p.open = true;
  el.scrollIntoView?.({ block: 'start' });
  if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
  el.focus?.({ preventScroll: true });
  return true;
}

// شريط «يومك»: أربعة مربعات عمل، كل منها يقفز إلى قسمه. يلتصق تحت الترويسة مختصرًا بخط ذهبي سفلي حين يُمرَّر تحته
// تعريف رقم كل مربع من مصدر أعداد الخبير الواحد (XP_COUNTS_AR والمهل من COUNT_KINDS)
const tileDef = (k) => (k === 'inbox' ? `${XP_DEFS_AR.inbox} ${XP_COUNTS_AR.blockingDef(COUNT_KINDS.model_gate.sla, COUNT_KINDS.capstone.sla)}`
  : k === 'reading' ? XP_COUNTS_AR.readingDef : k === 'dates' ? XP_DEFS_AR.dates : '');
function TodayTiles({ tiles }) {
  const mark = React.useRef(null);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const el = mark.current;
    if (!el || typeof IntersectionObserver !== 'function') return undefined;
    const io = new IntersectionObserver(([en]) => setStuck(!en.isIntersecting && en.boundingClientRect.top < (en.rootBounds?.top ?? 0) + 1));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <>
      <div ref={mark} className="xpp-tiles-mark" aria-hidden="true" />
      <nav className={`xpp-tiles${stuck ? ' is-stuck' : ''}`} aria-label={XP_TODAY_AR.label} data-testid="xp-today">
        {tiles.map((t) => {
          const body = <><b><bdi>{t.n ?? '·'}</bdi></b><span>{XP_TODAY_AR.tiles[t.k]}</span>{t.late > 0 && <em className="xpp-tile-late">{XP_TODAY_AR.late(t.late)}</em>}</>;
          return t.anchor && t.n
            ? <a key={t.k} className={`xpp-tile${t.late > 0 ? ' is-late' : ''}`} href={`#${t.anchor}`} data-tile={t.k} title={tileDef(t.k)} onClick={(ev) => { ev.preventDefault(); if (t.pick) { t.pick(); requestAnimationFrame(() => jumpTo(t.anchor)); } else jumpTo(t.anchor); }}>{body}</a>
            : <span key={t.k} className="xpp-tile is-zero" data-tile={t.k} title={tileDef(t.k)}>{body}</span>;
        })}
      </nav>
      {/* تعريف كل رقم بجانبه (أعداد الخبير، #885): مطوي في سطر واحد تحت المربعات، وفي title كل مربع */}
      <details className="xpp-defs small" data-testid="xp-defs">
        <summary>{XP_DEFS_AR.open}</summary>
        <dl>{tiles.map((t) => <React.Fragment key={t.k}><dt>{XP_TODAY_AR.tiles[t.k]}</dt><dd>{tileDef(t.k)}</dd></React.Fragment>)}</dl>
      </details>
    </>
  );
}

// مقطع مرجع مطوي: يُفتح بطلبه وتُحفظ حالته في العنوان (?ref=)، ويختفي إن لم يكن فيه شيء (CSS)
function RefSection({ k, open, onToggle, children }) {
  return (
    <details className="xpp-ref" data-xp-ref={k} open={open} onToggle={(ev) => onToggle(k, ev.currentTarget.open)}>
      <summary><span className="xpp-ref-title">{XP_REF_AR[k]}</span></summary>
      <div className="xpp-ref-body">{children}</div>
    </details>
  );
}

// هيكل اللوحة أثناء التحميل بدل دائرة في صفحة فارغة: يرى الخبير شكل ما سيأتي (البند 6.2)
// مهلة اللوحة الكاملة: محاولة واحدة، فمن ثقلت لوحته يراها خفيفة بعد ثوانٍ لا بعد أربعين
export const FULL_NET = Object.freeze({ timeout: 9_000, budget: 0 });
function DashboardSkeleton() {
  return (
    <div className="page wide xpp" aria-busy="true" aria-label="جارٍ تحميل لوحتك">
      <div className="skel-hero"><Skel h={14} w="22%" /><Skel h={28} w="50%" /><Skel h={14} w="35%" /></div>
      <div className="xpp-tiles">{[0, 1, 2, 3].map((i) => <div key={i} className="xpp-tile"><Skel h={22} w="40%" /><Skel h={12} w="70%" style={{ marginTop: 6 }} /></div>)}</div>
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

// theme/onTheme: تفضيل المظهر من جذر البوابة (xp-theme.js)، والمبدّل في قائمة الحساب
function Dashboard({ onOut, theme = 'light', onTheme = () => {} }) {
  // الشاشة من العنوان (xp-route.js): /x/p/<مشارك> يفتح ملفه مباشرة، وزر الرجوع يعود إلى اللوحة بتصفيتها وموضعها
  const [view, setView] = useState(() => parseXpRoute(location.pathname, location.search).file);
  // صفحة قرار الوثيقة (/x/c/<مشارك>): رابط البريد يفتحها مباشرة، وزر الرجوع يعود إلى اللوحة كما يعود من الملف
  const [decide, setDecide] = useState(() => parseXpRoute(location.pathname, location.search).decide);
  // قرار البطاقة من رابطها (/x/g/<التسليم>): رابط البريد يفتحه مباشرة بعد الدخول، والخروج منه إلى اللوحة
  const [card, setCard] = useState(() => parseXpRoute(location.pathname, location.search).card);
  const [scrollBack, setScrollBack] = useState(null);
  // بعد قبول طلب الخدمة (H11): خطوة «اقترح جلسة» للمشارك نفسه بدل نهاية مسدودة
  const [schedule, setSchedule] = useState(null);
  useEffect(() => {
    const on = () => {
      const { file, decide: dc, card: cd } = parseXpRoute(location.pathname, location.search);
      setCard(cd);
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
  // رأس «يومك» (المرحلة 2): عدّ «راجع» من القسم نفسه، وما ينتظر تأكيده من الأقران، وارتفاع الترويسة للالتصاق تحتها
  const [tally, setTally] = useState(undefined);
  const [peerN, setPeerN] = useState(0);
  // الرأي الثاني والتحكيم في الصندوق الواحد: كل قسم يبلّغ عدده من حمولته (onCount)، فلا عدّ ثانٍ هنا
  const [secondN, setSecondN] = useState(0);
  const [panelN, setPanelN] = useState(0);
  // الصندوق الواحد (قرار المالك 2026-12-13): حمولة «راجع» الحالية للعدّ الواحد، والشريحة المختارة من العنوان (?k=)
  const [reviewsD, setReviewsD] = useState(undefined);
  const [inboxK, setInboxK] = useState(() => parseXpRoute(location.pathname, location.search).k);
  const pickInbox = (k) => { setInboxK(k); replaceXpQuery({ k }); };
  const topH = useTopbarHeight();
  // مقاطع المرجع المفتوحة من العنوان (?ref=) وإليه، فالرجوع من ملف أو نسخ الرابط يعيدها كما كانت
  const [refs, setRefs] = useState(() => refOpen(parseXpRoute(location.pathname, location.search).ref));
  // يوم جلسة: «القاعة والحضور» يُفتح وحده ما لم يختر الخبير مقاطعه بنفسه (?ref= في العنوان أو طيّ/فتح في هذه الزيارة)
  const refsChosen = React.useRef(parseXpRoute(location.pathname, location.search).ref != null);
  // وكذلك «جلساتك» حين فيها ما ينتظره الآن (sessionsActionable)، والقاعة حين تقوم لدفعته (hallActive). الفتح الآلي لا يُكتب في العنوان
  const autoOpen = useCallback((k) => { if (!refsChosen.current) setRefs((cur) => (cur.has(k) ? cur : new Set([...cur, k]))); }, []);
  // ويوم الجلسة أو قيام القاعة تتقدم «القاعة والحضور» على «مشاركوك» في ترتيب الصفحة (عمل الساعة أولًا)، بترتيب المصدر لا بالـCSS
  const [hallNow, setHallNow] = useState(false);
  const hallLive = useCallback(() => { setHallNow(true); autoOpen('hall'); }, [autoOpen]);
  useEffect(() => { if (d?.success && sessionsActionable({ sessions: d.sessions, groups: d.groups })) autoOpen('sessions'); }, [d, autoOpen]);
  const toggleRef = (k, o) => {
    if (refs.has(k) === o) return;
    refsChosen.current = true;
    const n = new Set(refs);
    if (o) n.add(k); else n.delete(k);
    setRefs(n);
    replaceXpQuery({ ref: refParam(n) });
  };
  // «ينتظرني» حُذف من البوابة (الصندوق الواحد)، فلا طلب إظهار صف من خارج القسم الآن؛ الخاصية باقية للقسم
  const reveal = null;
  // التحميل الأول يجمع أقسام اللوحة في رحلة واحدة (preload)، وإعادة التحميل بعد إجراء خفيفة (lite) فكل قسم يحدّث نفسه
  // الخفيفة بلا صندوق (queue): يبقى عداده السابق حتى تعيده قائمة «مشاركوك» (onQueue)
  // الأولى كاملة بمحاولة واحدة قصيرة (FULL_NET)، وتعذّرها يُسقطها إلى الخفيفة؛ وبعد إجراء أو رجوع فالخفيفة مباشرة
  const load = (lite = false) => (lite ? readWithRetry(() => xpCall('xp.dashboard', { lite: true }))
    : readFullThenLite(() => xpCall('xp.dashboard', {}, { net: FULL_NET }), () => xpCall('xp.dashboard', { lite: true }))).then((r) => { if (!r.success && r.code === 'session') onOut(); else setD((x) => {
      if (!r.success) return r;
      // صفة المشرف من اللوحة نفسها في التحميلين؛ وما لم يحسمها الخادم (خادم أقدم أو تعذّر عابر) يبقى ما عُرف قبله
      const next = { ...r, supervisor: r.supervisor ?? r.preload?.reviews?.supervisor ?? x?.supervisor ?? false };
      return lite && x?.queue && !r.queue ? { ...next, queue: x.queue } : next;
    }); });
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
  const closeCard = () => {
    try { history.replaceState(null, '', xpPath(null) + location.search); } catch { /* عنوان بلا تغيير */ }
    setCard(null);
    load(true);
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
  // ردّ الخبير على عرض: { busy, id, accept } أثناء الطلب، ثم { ok } أو { id, err }
  const [offerAct, setOfferAct] = useState({});
  const prevView = React.useRef(view || decide);
  useEffect(() => { const now = view || decide; if (prevView.current && !now) load(true); prevView.current = now; }, [view, decide]);
  if (!d) return <DashboardSkeleton />;
  // لا طريق مسدود: إعادة المحاولة والخروج ومراسلة الإدارة مع كل تعذّر، ولو كان إيقافًا أو رفضًا
  if (!d.success) return (
    <div className="page narrow stack" data-testid="xp-dash-failed">
      <div className="alert err" role="alert">{d.message}</div>
      <div className="row wrap">
        <button type="button" className="btn sm" onClick={() => { setD(null); load(); }}>{XP_FAIL_AR.retry}</button>
        <a className="btn ghost sm" href={`mailto:${CONTACT_EMAIL}`}>{XP_FAIL_AR.contact}</a>
        <button type="button" className="link small logout" onClick={async () => { if (await askSignOut('expert')) onOut(); }}>{XP_FAIL_AR.out}</button>
      </div>
    </div>
  );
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
  if (card) return <CardLink sid={card} onBack={closeCard} onFile={(id) => { try { history.replaceState(null, '', xpPath(null) + location.search); } catch { /* عنوان بلا تغيير */ } setCard(null); openFile(id); }} />;
  if (msgs) return <MessageCenter call={xpCall} actions={XP_MESSAGES} text={STAFF_MESSAGES_TEXT.expert} backLabel="رجوع إلى لوحتك" onUnread={setUnread}
    actionAnchor={xpActionAnchor} onAction={(anchor) => { setGoTo(anchor); setMsgs(false); setInboxK(''); replaceXpQuery({ tab: null, prefs: null, k: null }); refresh(); }}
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
    if (offerAct.busy) return;
    say(null);
    setOfferAct({ busy: true, id: x.id, accept });
    const r = await xpCall('xp.respond', { id: x.id, accept });
    // النتيجة في موضعها: الخطأ في بطاقة العرض نفسها وتبقى، والنجاح سطر في القسم بعد أن تخرج البطاقة
    setOfferAct(r.success ? { ok: accept ? XP_OFFER_AR.accepted(x.participant.name) : XP_OFFER_AR.declined } : { id: x.id, err: r.message });
    if (!r.success) return;
    if (r.accepted && r.next === 'session' && r.participant_id) setSchedule({ pid: r.participant_id, requestId: r.request_id, name: r.participant_name || x.participant.name });
    refresh();
  };
  const certificate = async () => {
    const win = window.open('', '_blank');
    if (!win) return say(POPUP_BLOCKED, true);
    try {
      const [{ writeDocument, section, kpis, table }, { reportFileName }] = await Promise.all([import('../../../src/lib/brand/doc.js'), import('../../../src/lib/brand/reports.js')]);
      // الحد الأدنى: الشهادة يشاركها الخبير خارج المنصة، فلا أسماء للقادة فيها؛ نوع الجلسة وحده (فردية أو جماعية بعددها)
      const done = [...d.sessions.filter((s) => s.status === 'attended').map((s) => ({ ...s, kind: EXPERT_HOURS_AR.individual })),
        ...(d.groups || []).filter((g) => g.attended > 0).map((g) => ({ starts_at: g.starts_at, ends_at: g.ends_at, kind: `${EXPERT_HOURS_AR.group}: ${countAr(g.attended, 'مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركًا')}` }))]
        .sort((x, y) => Date.parse(y.starts_at) - Date.parse(x.starts_at));
      const body = section('Service record', 'سجل الخدمة', kpis([
        { value: d.stats.hours, label: 'ساعة خبرة مقدّمة' }, { value: d.stats.participants, label: 'قائد خدمه' }, { value: d.stats.attended, label: 'جلسة منعقدة' },
      ])) + section('Sessions', 'الجلسات المنعقدة', table(
        [{ label: 'التاريخ', width: '30%' }, { label: 'نوع الجلسة' }, { label: 'المدة', width: '18%' }],
        done.map((s) => [fmt(s.starts_at), s.kind, `${Math.round((Date.parse(s.ends_at) - Date.parse(s.starts_at)) / 6e4)} دقيقة`]),
        'لا جلسات منعقدة بعد'));
      if (!writeDocument(win, { kind: 'EXP', kindLabel: EXPERT_HOURS_AR.kind, refLabel: EXPERT_HOURS_AR.ref, pageAr: true, selfFonts: true,
        eyebrow: 'Milestone Impact · Expert Network', title: `${EXPERT_HOURS_AR.kind}: ${e.full_name}`, pdfName: reportFileName(EXPERT_HOURS_AR.file, e.full_name),
        subtitle: 'برنامج القادة', rows: [['الخبير', e.full_name], ['الساعات', String(d.stats.hours)], ['حتى تاريخ', fmt(new Date())]],
        confidential: EXPERT_HOURS_AR.confidential,
        closing: 'تُحسب من الجلسات المنعقدة المسجلة في المنصة حتى تاريخ الإصدار.' }, body)) { win.close(); say(POPUP_BLOCKED, true); }
    } catch { win.close(); say(DOC_EXPORT_FAILED_AR, true); }
  };

  // مربعات «يومك» والرأس وشرائح الصندوق من عدّ واحد (inboxTally): القرارات من إجماليات «راجع»، وطلبات التعديل وتقييم المعيار من
  // صندوق الخادم (by_key)، والأقران والعروض والتقديرات من قوائمها. كل بند يُعدّ مرة واحدة
  // قبل إجماليات الخادم لا رقم ولا «ولا شيء متأخر» («جارٍ العدّ»): التحميل المسبق بلا *_counted يُعدّ صفحته الأولى وحدها
  const preRev = totalsReady(pre.reviews) ? pre.reviews : null;
  const t = tally === undefined ? reviewTally(preRev, { finals: true }) : tally;
  const groupsAhead = (d.groups || []).filter((g) => Date.parse(g.starts_at) > now).length;
  const inbox = inboxTally({ reviews: reviewsD === undefined ? preRev : reviewsD, queue: d.queue, peers: peerN, offers: offered.length, rate: toRate.length, second: secondN, panel: panelN, late: t?.late || 0, now });
  const extras = queueExtras(d.queue);
  const line = todayLine({ ...(t || {}), decisions: t ? inbox.total : null, reading: inbox.by.reading, decisionsOnly: inbox.decisionsOnly });
  const chips = inboxChips(inbox, XP_INBOX_AR, inboxK);
  // أول بند: أول قرار في الطابور يُفتح بلوحته، وإلا يُقفز إلى أول بند ظاهر في الصندوق
  const openFirst = () => {
    if (inboxK) pickInbox('');
    requestAnimationFrame(() => {
      const go = document.querySelector('[data-testid="xp-queue"] [data-testid="xp-q-review"]');
      if (go) { go.click(); return; }
      const first = document.querySelector('.xpp [data-inbox-key]:not([hidden] *)');
      if (first) { first.scrollIntoView({ block: 'center' }); first.querySelector('button, a')?.focus?.(); } else jumpTo('xp-inbox');
    });
  };
  const tiles = [
    { k: 'inbox', n: t ? inbox.total : undefined, late: inbox.late, anchor: 'xp-inbox', pick: () => pickInbox('') },
    { k: 'reading', n: t ? inbox.by.reading : undefined, anchor: 'xp-reading', pick: reviewParts(inboxK).reading ? null : () => pickInbox('reading') },
    { k: 'dates', n: upcoming.length + groupsAhead, anchor: upcoming.length ? 'xp-sessions' : 'xp-groups' },
  ];
  const shows = (part) => inboxShows(inboxK, part);
  const kpis = (
    <div className="xpp-kpis">
      <div><b>{d.stats.hours}</b><span>ساعة قدّمتها</span></div>
      <div><b>{d.stats.participants}</b><span>قائد خدمته</span></div>
      <div><b>{d.stats.upcoming}</b><span>جلسة قادمة</span></div>
      {/* الصندوق الواحد (inboxTally): العدد نفسه في «يومك» وشريحة «الكل»، والعالقون منفصلون عنه */}
      {d.queue && <div data-testid="xp-queue-total"><b>{t ? inbox.total : '·'}</b><span>ينتظرك الآن{d.queue.stuck?.length ? ` · ${countAr(d.queue.stuck.length, 'مشارك عالق', 'مشاركان عالقان', 'مشاركين عالقين', 'مشاركًا عالقًا')}` : ''}{d.queue.truncated ? ` · بين ${ROSTER_MAX} من ${d.queue.roster_total} مشاركًا` : ''}</span></div>}
      <div><b>{d.rating.avg != null ? `${d.rating.avg} / 5` : 'لم يكتمل'}</b><span>{d.rating.avg != null ? `تقييمك من ${d.rating.count} · يتحدث كل شهر إذا اجتمعت ${MIN_RATINGS} تقييمات جديدة` : `يظهر تقييمك بعد ${d.rating.min} تقييمات (${d.rating.count} حتى الآن)`}</span></div>
    </div>
  );

  return (
    <div className="page wide xpp" style={topH ? { '--xq-top': `${topH}px` } : undefined}>
      {/* رأس «يومك» (تصور لوحة الخبير، المرحلة 2): التحية والصفة، وجملة واحدة تلخص اليوم، ثم مربعات العمل الأربعة */}
      <section className="hero xpp-today" aria-labelledby="xp-hello">
        <div className="xpp-hello">
          <p className="eyebrow">بوابة الخبراء</p>
          <h1 id="xp-hello">أهلًا {e.full_name}</h1>
          <p className="muted">{[e.title, roles.join('، ')].filter(Boolean).join(' · ')}</p>
          {/* سطر الصفة (م3): بأي صفة يعمل هنا، وأن ما يعتمده يُنسب إليه */}
          <p className="small" data-testid="xp-role-line">{d.supervisor ? PORTAL_ROLE_AR.supervisor : PORTAL_ROLE_AR.expert}</p>
        </div>
        {/* جملة اليوم زر يفتح أول بند في الصندوق (تقييم التجربة 2026-12-14)، وحين لا شيء ينتظر تبقى سطرًا */}
        {line.done || !(t && inbox.total)
          ? <p className={`xpp-today-line${line.tone ? ` ${line.tone}` : ''}${line.done ? ' is-done' : ''}`} data-testid="xp-today-line">{line.text}</p>
          : <button type="button" className={`xpp-today-line xpp-today-go${line.tone ? ` ${line.tone}` : ''}`} data-testid="xp-today-line" onClick={openFirst}>{line.text}<span className="xpp-today-go-hint">{XP_INBOX_AR.openFirst} <span aria-hidden="true">←</span></span></button>}
        <HeaderActions>
          {/* العلة 4: كان النص mist فوق خلفية mist عند التمرير بالمؤشر فيختفي. زر الرسائل بنمط زر الترويسة (xpp-head-btn) */}
          <button type="button" className="btn sm xpp-head-btn xp-msgs-btn" onClick={() => setMsgs(true)}
            aria-label={unread ? `${STAFF_MESSAGES_TEXT.expert.open}: ${unread} غير مقروءة` : undefined}>{STAFF_MESSAGES_TEXT.expert.open}{unread > 0 && <span className="la-chip xp-msgs-count" aria-hidden="true">{unread}</span>}</button>
          <AccountMenu theme={theme} onTheme={onTheme}>
            <h2 className="xpp-acct-h">{XP_ACCOUNT_AR.numbers}</h2>
            {kpis}
            {/* الشهادة تُصدر بعد أول جلسة منعقدة: بلا ساعات تكون وثيقة فارغة (البند 6.6) */}
            <button type="button" className="xpp-acct-item" onClick={certificate} disabled={!d.stats.hours}
              title={d.stats.hours ? undefined : XP_ACCOUNT_AR.certWhy} aria-describedby={d.stats.hours ? undefined : 'xp-cert-hint'}>{XP_ACCOUNT_AR.certificate}</button>
            {!d.stats.hours && <small id="xp-cert-hint" className="xpp-acct-why">{XP_ACCOUNT_AR.certWhy}</small>}
            {d.book_access && <button type="button" className="xpp-acct-item xpp-book-link" onClick={() => setBook(true)}>{XP_ACCOUNT_AR.book}<span aria-hidden="true">←</span></button>}
          </AccountMenu>
          <HeaderIdentity name={e.full_name} />
          <AccountSwitch here="expert" doors={d.switch_to} doSwitch={(to) => xpCall('xp.switch', { to })} />
          <button type="button" className="btn sm xpp-head-btn logout" onClick={async () => { if (await askSignOut('expert')) onOut(); }}>خروج</button>
        </HeaderActions>
      </section>
      <TodayTiles tiles={tiles} />
      {/* منطقة إعلان ثابتة: ما يُحفظ ويُرسل ويُعتمد يسمعه قارئ الشاشة (البند 6.4)، والخطأ بتنبيه وعلامته */}
      <Notice note={note} onClose={() => say(null)} />

      {/* طبقة العمل: الصندوق الواحد (قرار المالك 2026-12-13). كل ما ينتظر الخبير مرة واحدة تحت شرائح نوع بعددها، وكل بند يفتح
          سطح قراره القائم. الأقسام أدناه أجزاء الصندوق، تُخفى بالشريحة ولا تُفك فيبقى عدّها حيًّا */}
      <section className="card stack xpp-inbox" aria-labelledby="xp-inbox" data-testid="xp-inbox">
        <h2 className="as-h3" id="xp-inbox">{XP_INBOX_AR.section} <span className={`xpp-count${inbox.total ? '' : ' quiet'}`} data-testid="xp-inbox-total" title={tileDef('inbox')}><bdi>{t ? inbox.total : '·'}</bdi></span></h2>
        <p className="small muted">{XP_INBOX_AR.hint}</p>
        {chips.length > 1 && <SegRadio label={XP_INBOX_AR.kinds} testid="xp-inbox-kinds" className="xpp-seg xpp-inbox-kinds" value={inboxK} options={chips} onChange={pickInbox} />}
      </section>

      {schedule && (
        <section className="card stack" aria-labelledby="xp-schedule" data-testid="xp-schedule-step">
          <h2 className="as-h3" id="xp-schedule">{CONTACT_AR.session}: {schedule.name}</h2>
          <p className="small muted">{CONTACT_AR.afterAccept}</p>
          <SessionForm pid={schedule.pid} requestId={schedule.requestId} autoFocus onDone={() => { say(`أُرسل اقتراح الجلسة إلى ${schedule.name}.`); setSchedule(null); }} />
          <div className="row"><button type="button" className="btn ghost sm" onClick={() => setSchedule(null)}>لاحقًا</button></div>
        </section>
      )}

      <div hidden={!shows('change')}><FileItems id="xp-changes" title={XP_INBOX_AR.changeTitle} items={extras.filter((x) => x.inbox === 'change')} onOpen={openFile} queue={d.queue} /></div>

      {(offered.length > 0 || offerAct.ok) && (
        <section className="card stack" aria-labelledby="xp-offers" hidden={!shows('offer') && !offerAct.ok}>
          <h2 className="as-h3" id="xp-offers">{XP_INBOX_AR.offerTitle} <small className="muted">· <bdi>{offered.length}</bdi></small></h2>
          {offerAct.ok && <p className="alert ok small" role="status" data-testid="xp-offer-done" tabIndex={-1} ref={focusOnce}>{offerAct.ok}</p>}
          {offered.map((x) => (
            <div key={x.id} className="xpp-offer" data-inbox-key={`offer::${x.id}`}>
              <div><b>{x.role_ar}</b> للقائد {x.participant.name}<small className="muted">{[x.dimension_ar, x.level_ar ? `مستوى ${x.level_ar}` : null].filter(Boolean).join(' · ')} · يبقى {left(x.expires_at)}</small></div>
              <div className="row">{[true, false].map((yes) => (
                <button key={String(yes)} type="button" className={yes ? 'btn sm' : 'btn ghost sm'} disabled={!!offerAct.busy} onClick={() => respond(x, yes)}>{offerAct.busy && offerAct.id === x.id && offerAct.accept === yes ? XP_OFFER_AR.busy : yes ? XP_OFFER_AR.accept : XP_OFFER_AR.decline}</button>
              ))}</div>
              {offerAct.err && offerAct.id === x.id && <p className="alert err small" role="alert" data-testid="xp-offer-error">{offerAct.err}</p>}
            </div>
          ))}
        </section>
      )}

      <div hidden={!shows('reviews')}><AdvisorReviews initial={pre.reviews} rev={rev} onChanged={refresh} onDecide={openDecide} onFile={openFile} reveal={reveal} onTally={setTally} onData={setReviewsD} kind={inboxK} /></div>
      {/* طلبات الرأي الثاني المسندة إليه (الوثيقة الحية، المرحلة الرابعة): مستقلة عن مشاركيه، ولا تظهر إلا حين تُسند */}
      <div hidden={!shows('second')}><SecondOpinionInbox initial={pre.second} rev={rev} onCount={setSecondN} /></div>
      {/* «تحكيمي» (لجنة التحكيم، المرحلة الثالثة): لا يظهر إلا لمن له دعوة أو بنود، فاللجنة المطفأة لا تغيّر اللوحة.
          يبقى في طبقة العمل لا المرجع: دعوة التحكيم وبنوده عمل بمهلة، والقسم لا يظهر أصلًا لغير المدعو */}
      <div id="xp-panel" hidden={!shows('panel')}><PanelWork rev={rev} onCount={setPanelN} onChanged={() => load(true)} initialCalls={pre.panel_calls || (bundled('panel_calls') ? { success: true, calls: [] } : undefined)} initialItems={pre.panel_items || (bundled('panel_items') ? { success: true, total: 0 } : undefined)} /></div>
      <div hidden={!shows('peer')}><PeerQueue initial={pre.peers} rev={rev} onChanged={refresh} onCount={setPeerN} /></div>
      {/* «أعدتُها وتنتظر المشارك»: للاطلاع وحده، خارج أعداد الصندوق (xp.returned-mine من الحالات القائمة) */}
      <div hidden={!shows('reviews')}><ReturnedMine initial={pre.returned || (bundled('returned') ? { success: true, items: [], total: 0 } : undefined)} rev={rev} onFile={openFile} /></div>

      {toRate.length > 0 && (
        <section className="card stack" aria-labelledby="xp-rate" hidden={!shows('rate')}>
          <h2 className="as-h3" id="xp-rate">{XP_INBOX_AR.rateTitle} <small className="muted">· <bdi>{toRate.length}</bdi></small></h2>
          <p className="small muted">تقييمك يساعد البرنامج في متابعة تقدّم القائد، ولا يدخل في درجته الرسمية ولا يراه.</p>
          {toRate.map((it) => (
            <div key={it.kind + it.id} className="xpp-torate" data-inbox-key={`rate:${it.kind}:${it.id}`}>
              <div className="row between"><span><b>{it.who}</b> <small className="muted">{it.what} · {fmt(it.at)}</small></span>
                {rating?.id !== it.id && <button className="btn ghost sm" onClick={() => setRating(it)}>قيّم</button>}</div>
              {rating?.id === it.id && <RateParticipant item={it} criteria={d.criteria} onDone={() => { setRating(null); say('حُفظ تقييمك.'); refresh(); }} />}
            </div>
          ))}
        </section>
      )}

      <div hidden={!shows('rate')}><FileItems id="xp-rubric" title={XP_INBOX_AR.rubricTitle} items={extras.filter((x) => x.inbox === 'rate')} onOpen={openFile} queue={d.queue} /></div>

      {isNew && <FirstSteps e={e} />}
      {/* استبيان سهولة الاستخدام: يظهر حين يُطلب وحده، فيبقى في طبقة العمل لا في المرجع المطوي (لا يُسأل ثم يُخفى) */}
      <SusCard call={xpCall} stateAction="xp.sus-state" submitAction="xp.sus-submit" initial={pre.sus} />

      {/* المرجع (المرحلة 2): مقاطع مطوية أسفل الصفحة تُفتح بطلبها، وحالتها في العنوان. «مشاركوك» مفتوح افتراضيًا وفيه متابعة
          العالقين والمتأخرين، والمقطع الفارغ لا يظهر. الأرقام والشهادة والكتاب في قائمة الحساب */}
      <section className="xpp-refs" aria-labelledby="xp-refs">
        <div className="xpp-refs-head"><h2 className="as-h3" id="xp-refs">{XP_REF_AR.label}</h2><p className="small muted">{XP_REF_AR.hint}</p></div>
        {/* القاعة والحضور: يوم الجلسة يُفتح بضغطة من الجوال، ورمز الحضور لمن كُلّف بدفعتها (W2). مفتاح القاعة (features): مخفية فلا بطاقة لها.
            ويوم الجلسة أو قيام القاعة تتقدم على «مشاركوك» بترتيب المصدر (لا CSS order، فترتيب القراءة يطابق المرئي). المفاتيح ثابتة:
            التقديم نقلٌ لا إعادة تركيب، فلا تفقد القاعة حالها ولا تعيد طلبها */}
        {((hall, rest) => (hallNow ? [hall, ...rest] : [...rest, hall]))(
        <RefSection k="hall" open={refs.has('hall')} onToggle={toggleRef} key="hall">
          {flagsOf(d).hall && <ExpertHall cohorts={d.advisor_cohorts || []} onLive={hallLive} />}
          <ExpertAttendance initial={bundled('workshops') ? pre.workshops ?? null : undefined} onLive={hallLive} />
        </RefSection>,
        [
        <RefSection k="mine" open={refs.has('mine')} onToggle={toggleRef} key="mine">
          <FollowUp queue={d.queue} onOpen={openFile} />
          <MyParticipants onOpen={openFile} initial={pre.participants} f360={bundled('f360') ? pre.f360 ?? null : undefined} show360={flagsOf(d).f360} rev={rev} onQueue={(q) => setD((x) => (x ? { ...x, queue: q } : x))} />
        </RefSection>,
        <RefSection k="sessions" open={refs.has('sessions')} onToggle={toggleRef} key="sessions">
          <section className="card stack" aria-labelledby="xp-sessions">
            <h2 className="as-h3" id="xp-sessions">جلساتك القادمة</h2>
            {upcoming.length ? upcoming.map((x) => (
              <div key={x.id} className="xpp-person"><b>{x.participant}</b><small className="muted">{when(x.starts_at)}</small>{x.join_url && <a className="link small" href={x.join_url} target="_blank" rel="noopener noreferrer">رابط الجلسة</a>}</div>
            )) : <p className="muted small">لا جلسات قادمة.</p>}
          </section>
          <ExpertGroups groups={d.groups} onChanged={() => refresh()} />
        </RefSection>,
        ])}
        {/* «نظرة المشرف» (قرار المالك 2026-11-30): المشرف العام يرى الكل، والخبير نطاقه وحده */}
        <RefSection k="supervisor" open={refs.has('supervisor')} onToggle={toggleRef}>
          <SupervisorOverview supervisor={!!d.supervisor} say={say} />
        </RefSection>
        <RefSection k="more" open={refs.has('more')} onToggle={toggleRef}>
          <MyAssignments list={d.assignments} />
        </RefSection>
      </section>
    </div>
  );
}

export default function ExpertPortal() {
  // مظهر البوابة بما يختاره المستخدم (xp-theme.js): يُطبَّق على الجذر ما دامت البوابة معروضة، دخولًا ولوحةً
  const [theme, setTheme] = useThemePref();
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
  return inside ? <Dashboard onOut={() => { forgetRoster(); setInside(false); }} theme={theme} onTheme={setTheme} /> : <>{err && <div className="page narrow"><div className="alert err" role="alert">{err}</div></div>}<SignIn onIn={() => { forgetRoster(); setInside(true); }} initialEmail={invite?.email} /></>;
}
