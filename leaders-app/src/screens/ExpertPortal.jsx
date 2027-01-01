// ════════════════════════════════════════════════════════════════
// لوحة الخبير: leaders.sunkvalue.com/x
// ════════════════════════════════════════════════════════════════
// يدخل الخبير المعتمد برمز البريد. يرى طلباته ومشاركيه المقبولين وجلساته
// وساعاته وتقييمه (بعد خمسة تقييمات)، ويقيّم المشارك، ويصدر شهادة ساعات خبرته.
// لا يرى سعر ساعته ولا تكلفته ولا ملاحظات الإدارة: الخادم لا يرسلها أصلًا.
import { cardKey, trapTab, usePhone, useSheetHistory, useSheetShell } from '../xp-sheet.js';
import NoteTemplates from '../../../shared/ui/NoteTemplates.jsx';
import UndoToast from '../../../shared/ui/UndoToast.jsx';
import { createUndoSend, flushOnLeave, UNDO_MS } from '../../../shared/ui/undo-send.js';
import React, { useCallback, useEffect, useState } from 'react';
import { CapstoneReviewForm, DocJourney, openInitiative, SecondOpinionInbox } from './CapstoneReview.jsx';
import XpBulk from './XpBulk.jsx';
import { lazyRetry } from '../../../shared/ui/lazy-retry.js';
import { SectionBoundary } from '../ErrorBoundary.jsx';
import SusCard from '../SusCard.jsx';
import AccountSwitch from '../AccountSwitch.jsx';
import { useAddressOnce } from '../address-once.js';
import { xpCall, xpSession } from '../api.js';
import { StaffThread } from '../ChapterThread.jsx';
import { askConfirm, dismissSheets } from '../ConfirmDialog.jsx';
import { askSignOut } from '../SignOutDialog.jsx';
import { DevicesButton, openDevices, useDevicesLink } from '../Devices.jsx';
import KeepBox from '../KeepBox.jsx';
import { restoreFocus } from '../keep-focus.js';
import { HeaderActions, HeaderIdentity, PHONE_MENU_QUERY } from '../TopBar.jsx';
import GoogleButton from '../GoogleButton.jsx';
import Captcha from '../Captcha.jsx';
import { captchaGate } from '../captcha.js';
import { DisabledWhy, Notice, POPUP_BLOCKED, Skel, useNotice } from '../ui.jsx';
import { CONTACT_EMAIL, countAr, EXPERT_ROLE_AR, PANEL_AR, peerPendingAr, XP_STALE_AR, ORPHAN_REASON, PORTAL_ROLE_AR, REFERRED_AR, referredBadgeAr, RETURN_COUNT_AR, rubricLevelAr, RUBRIC_SCALE, STAFF_MESSAGES_TEXT, XP_ACCOUNT_AR, XP_WHY_AR, XP_QUEUE_AR, XP_VIEW_AR, XP_SUP_AR, XP_WORK_AR, XP_INBOX_AR, XP_FAIL_AR, XP_OFFER_AR, XP_KEYS_AR, XP_THEME_AR, XP_TODAY_AR, UNDO_AR } from '../../../supabase/functions/leaders-api/labels.js';
import MessageCenter from './MessageCenter.jsx';
import PanelWork from './PanelWork.jsx';
import { assignmentScopeAr, codeDigits, MIN_RATINGS, cohortPeriodAr, readExpertInvite } from '../../../supabase/functions/leaders-api/logic.js';
import { chapterNoteOnly, isGateModel, readAllConfirm, readCapAr, readingByModel, readingList } from '../../../supabase/functions/leaders-api/model-review.js';
import { AnswerVal } from './ModelAnswers.jsx';
import { peerQueueView, queueCutAr, rosterLineAr } from '../../../supabase/functions/leaders-api/peer.js';
import { forgetRoster, rosterState } from '../roster-memory.js';
import { readFullThenLite, readWithRetry, transientFail, triageBoard, waitAgeAr, waitingAction } from '../xp-triage.js';
import ExpertApply from './ExpertApply.jsx';
import PortalConsent, { RatersAwaiting } from '../PortalConsent.jsx';
import OtherDoors, { DoorButtons, doorsFromCode } from '../Doors.jsx';
// الملف وصفحة القرار شاشتان مستقلتان تُحمَّلان عند فتحهما (تقسيم حزمة الخبير، تقرير خبراء الوثيقة المرحلة 3)
const ExpertFile = lazyRetry(() => import('./ExpertFile.jsx'));
const ExpertDecision = lazyRetry(() => import('./ExpertDecision.jsx'));
const LevelProofs = lazyRetry(() => import('./LevelProofs.jsx'));
const BookQuestions = lazyRetry(() => import('./BookQuestions.jsx'));
import ProofInbox from '../ProofInbox.jsx';
import { PROOF_AR } from '../../../shared/ui/proof-reading.js';
import BookInbox from '../BookInbox.jsx';
// «الإشراف» للمشرف العام وحده، فلا يُحمَّل لغيره
const SupervisorOverview = lazyRetry(() => import('./SupervisorOverview.jsx'));
import { dateAr } from '../../../supabase/functions/leaders-api/capstone.js';
import { SessionForm } from './ContactActions.jsx';
import { CONTACT_AR } from '../../../supabase/functions/leaders-api/contact.js';
import { mergeXpSearch, parseXpRoute, replaceXpQuery, scopeOfRoute, scopePatch, viewPatch, xpCardPath, xpDecidePath, xpHallPath, xpPath, xpProofPath, xpQuestionPath, xpScreenPath, xpUrl, XP_VIEWS } from '../xp-route.js';
import { useTopbarHeight } from '../topbar-height.js';
import PortalTabs from './PortalTabs.jsx';
import XpStage, { BigGem } from './XpStage.jsx';
import { stageFull, stageOrgs, stageTitle, STRIP_Q } from '../xp-stage.js';
import { Moved, PhoneRow, PlainRow } from './PhoneRow.jsx';
import { followList, isToday, personLine, sharedScope, XP_DAY_AR, XP_MSGS_AR, XP_PEER_AR, XP_PEOPLE_AR } from '../xp-people-text.js';
import { countedIn } from '../../../supabase/functions/leaders-api/cohort-map.js';
import { Scope, useCardDrafts, useWorkQueue, WorkBar, WorkList } from './WorkQueue.jsx';
import Advisor360 from './Advisor360.jsx';
import ResidueFlag from '../ResidueFlag.jsx';
import { anchorView, xpActionAnchor } from './xp-anchors.js';
import { flagsOf } from '../features.js';
import { HALL_ROOM_AR as XP_HALL_AR } from '../hall-room.js';
import { HALL_STAGE_AR } from '../../../supabase/functions/leaders-api/hall.js';
// القاعة والرمز وورقتا الحضور والجلسة الجماعية لا يحتاجها كل خبير ولا كل زيارة: تُحمَّل عند ظهورها (تقسيم حزمة الخبير)
const HallRoom = lazyRetry(() => import('./HallRoom.jsx'));
const HallDisplay = lazyRetry(() => import('./HallDisplay.jsx'));
const PresenterQr = lazyRetry(() => import('../../../shared/ui/PresenterQr.jsx'));
const AttendanceSheet = lazyRetry(() => import('../../../shared/ui/AttendanceSheet.jsx'));
const GroupSessionSheet = lazyRetry(() => import('../../../shared/ui/GroupSessionSheet.jsx'));
const ConfirmSessions = lazyRetry(() => import('./CoachThread.jsx').then((m) => ({ default: m.ConfirmSessions })));
const SessionBrief = lazyRetry(() => import('./CoachThread.jsx').then((m) => ({ default: m.SessionBrief })));
import { COMMITTEE_AR } from '../../../supabase/functions/leaders-api/committees.js';
import { hashRef } from '../../../shared/master-book/reader.js';
import EmailInput from '../../../shared/ui/EmailInput.jsx';
import { filterRoster, GROUP_BY_AR, groupRoster, rosterFacets } from '../roster-facets.js';
import CohortMap from './CohortMap.jsx';
import ParticipantsDownload from '../ParticipantsDownload.jsx';
import { cohortAr, daysObjAr, DOC_EXPORT_FAILED_AR, fmtPct, ITEM_KIND_AR, LEVEL_HIDDEN_AR, ROLE_AR, TERM_AR, EXPERT_HOURS_AR, latePeopleAr, participantsAr, XP_CARD_LINK_AR, XP_COUNTS_AR, XP_DEFS_AR, XP_RETURNED_AR, XP_SCOPE_AR, XP_STAGE_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { nextInQueue } from '../../../supabase/functions/leaders-api/decision-form.js';
import { COUNT_KINDS } from '../../../supabase/functions/leaders-api/expert-counts.js';
import PrevNote from './PrevNote.jsx';
import { hasBulk, roleBadgeAr, showReviews, teamCapNote, teamCounts } from '../xp-team.js';
import { createSettled, decisionQueue, filterQueue, mergeQueueMore, morePage, nextCard, prevCard, QUEUE_ORDERS, QUEUE_PAGE, QUEUE_SEARCH_FROM, queueHasMore, queueLoaded, queueNextOffset, queueShort, queueTotalFor, settleDoc, settleItem, settleMany, workPos } from '../xp-queue.js';
import { radioKeys, rovingTab } from '../radio-keys.js';
import { initialsOf } from '../initials.js';
import { THEME_PREFS, useThemePref } from '../xp-theme.js';
import { blindKept } from '../blind-kept.js';
import { hallActive, reviewTally, sessionLive, sessionsActionable, todayLine } from '../xp-today.js';
import { INBOX_TO_QUEUE, bareAll, inboxChips, inboxShows, inboxTally, judgeOnly, noDuties, panelHas, queueExtras, reviewParts, sectionCount, splitOffers } from '../xp-inbox.js';
import { inboxCohorts, inboxScopes, narrowPanel, narrowQueue, narrowReviews, scopeFailed } from '../xp-scope.js';
import { inCohort, orgLabel, scopeLine, scopeOf } from '../../../supabase/functions/leaders-api/person-scope.js';
import { totalsReady } from '../../../supabase/functions/leaders-api/expert-counts.js';

// الكتاب الأم لأعضاء لجنتي المحتوى والقياس: القارئ المشترك مع اللوحة، يُحمَّل عند فتحه فقط
// ملف الكتاب الأم بعد نشر أحدث: محاولة ثانية ثم إعادة تحميل واحدة (shared/ui/lazy-retry.js)
const XP_MESSAGES = { list: 'xp.messages', read: 'xp.messages-read', prefs: 'xp.mail-prefs', done: 'xp.messages-done' };
const XP_MSGS_T = { ...STAFF_MESSAGES_TEXT.expert, ...XP_MSGS_AR };
const XpBook = lazyRetry(() => import('./XpBook.jsx'));
const XpLibrary = lazyRetry(() => import('./XpLibrary.jsx'));

const HALL_ACTION = { state: 'xp.hall', open: 'xp.hall-open', step: 'xp.hall-step', split: 'xp.hall-split', assign: 'xp.hall-assign', close: 'xp.hall-close' };

// رابط الدعوة: /x#invite=<البريد>.<الرمز> يُقرأ مرة بصيغة الخادم نفسها (readExpertInvite)، ثم يُتحقق منه بمسار الرمز نفسه.
// يُمسح من الشريط صالحًا كان أو تالفًا، فلا يبقى الرمز في العنوان ولا في سجل المتصفح
const INVITE_STALE = 'رابط الدعوة استُخدم أو انتهى. ادخل ببريدك، ونرسل لك رمزًا.';
const INVITE_BROKEN = 'رابط الدعوة غير مكتمل. ادخل ببريدك، ونرسل لك رمزًا.';
const hasInvite = () => location.hash.startsWith('#invite=');
const invited = () => (hasInvite() ? readExpertInvite(location.hash) || { broken: true } : null);
const dropInvite = () => { if (hasInvite()) history.replaceState(null, '', location.pathname + location.search); };

// قبل الاعتماد: المدعو يستكمل ملفه، ومن أرسله يرى أنه بانتظار المراجعة ويعدّله إن شاء
// reviewer: عضو لجنة مدعو بلا دور في الرحلة، يؤكد اسمه ونبذته وإطاره وحدها، وبعد اعتماده يُفتح له الكتاب
function Onboarding({ expert, onOut, reload, reviewer = false }) {
  const [edit, setEdit] = useState(expert.status === 'invited');
  return (
    <div className="page narrow">
      <p className="eyebrow">بوابة الخبراء</p>
      <HeaderActions><AccountSwitch here="expert" doors={expert.switch_to} doSwitch={(to) => xpCall('xp.switch', { to })} />
        <DevicesButton send={xpCall} door="xp" className="link small" />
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
const dayShort = (d) => new Date(d).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Riyadh' });
const when = (d) => new Date(d).toLocaleString('ar-SA-u-ca-gregory-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Riyadh' });
const left = (iso) => { const h = Math.max(0, Math.round((Date.parse(iso) - Date.now()) / 36e5)); return h >= 1 ? countAr(h, 'ساعة واحدة', 'ساعتان', 'ساعات', 'ساعة') : 'أقل من ساعة'; };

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
        {step === 'email' && <KeepBox />}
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
// بقاء الصف المقضي بنتيجته في مكانه
const GONE_MS = 6000;
const RETURN_NEEDS_NOTE_AR = 'اكتب ملاحظة تشرح المطلوب تعديله أولًا';

// R7: قسم تعذّر جلبه (انقطاع الشبكة أو انشغال الخادم) يقول ذلك ويعيد المحاولة وحده، ولا يُسقط بقية اللوحة ولا يختفي صامتًا
const canRetry = transientFail;
// النتيجة التي حلّت محل زرها تأخذ التركيز حين تظهر، إن كان قد سقط
const focusOnce = (el) => { restoreFocus(el); };
// خطأ يظهر تحت أزراره عند أسفل الشاشة أو خلف شريط الهاتف: يُجلب إلى وسطها مرة عند ظهوره، والظاهر لا يتحرك
const revealOnce = (el) => { const r = el?.getBoundingClientRect(); if (r && (r.top < 80 || r.bottom > window.innerHeight - 80)) el.scrollIntoView?.({ block: 'center' }); };
function RetryLine({ res, onRetry }) {
  const [busy, setBusy] = useState(false);
  const again = async () => { setBusy(true); try { await onRetry(); } finally { setBusy(false); } };
  return (
    <p className="muted small" role="alert">{res.message}{canRetry(res) && <> <button type="button" className="btn ghost sm" disabled={busy} onClick={again}>{busy ? 'جارٍ المحاولة…' : 'أعد المحاولة'}</button></>}</p>
  );
}
// حاجز كل قسم وورقة كسولة: خطأ في رسمه يبقى في مكانه بعنوانه وزر إعادة، ولا يُسقط اللوحة (SectionBoundary، inline)
const Guard = ({ title = '', onFail = null, children }) => <SectionBoundary inline title={title} message={XP_INBOX_AR.boundary} onFail={onFail}>{children}</SectionBoundary>;
// نتيجة الفعل في صفه: { text, err }. الخطأ تنبيه والنجاح حالة تُقرأ
// رفض تحت طيّ الصفحة (زر في أعلى بطاقة طويلة على الهاتف) يُجلب إلى المرئي، بأقل تمرير
const showErr = (el) => el?.scrollIntoView?.({ block: 'nearest' });
export const RowMsg = ({ m, testid = 'xp-row-msg' }) => (m?.text ? <p ref={m.err ? showErr : undefined} className={`alert ${m.err ? 'err' : 'ok'} small xpp-rowmsg`} role={m.err ? 'alert' : 'status'} data-testid={testid}>{m.text}</p> : null);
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
// قائمة الهاتف: أول خمسة ثم «اعرض الكل»، ورابط عمود موسَّع (?col=) يفتحها كلها
function CapList({ list, row }) {
  const [more, setMore] = useState(() => !!parseXpRoute(location.pathname, location.search).col);
  const shown = more ? list : list.slice(0, TRIAGE_CAP);
  return <div>{shown.map(row)}{shown.length < list.length && <button type="button" className="link small xp-more" onClick={() => { setMore(true); replaceXpQuery({ col: 'late' }); }}>اعرض الكل ({list.length})</button>}</div>;
}
// «أعدتُها وتنتظر المشارك» (اعتمده المالك 2026-12-13): ما أعاده الخبير بطاقةً أو وثيقة ولم يُعد تسليمه، منذ متى وملاحظته.
// للاطلاع وحده ومطوي: لا يدخل في أعداد الصندوق ولا الرأس، ولا يظهر إن فرغ. تعذّر قراءته يُسقط القسم وحده بصمت
// initial: من الطلب المجمّع (preload.returned) فلا طلب ثانٍ عند فتح اللوحة؛ يُطلب وحده بعد كتابة (rev) أو إن أُرجئ
function ReturnedMine({ initial, rev = 0, onFile, added = [], cohort = '' }) {
  const [srv, setD] = useState(initial ?? null);
  const first = React.useRef(initial !== undefined);
  useEffect(() => {
    if (first.current) { first.current = false; return undefined; }
    let on = true;
    readWithRetry(() => xpCall('xp.returned-mine')).then((r) => { if (on) setD(r || null); });
    return () => { on = false; };
  }, [rev]);
  // ما أُعيد في هذه الزيارة يُضاف محليًا بلا طلب، ما لم تحمله قراءة الخادم
  const fresh = srv?.success ? added.filter((x) => !(srv.items || []).some((y) => y.kind === x.kind && y.id === x.id)) : [];
  const d = fresh.length ? { ...srv, items: [...(srv.items || []), ...fresh], total: (srv.total || 0) + fresh.length } : srv;
  // تحت مرشح الدفعة يُعرض ما يخصها من المقروء، وعدده عدد المعروض
  const list = (d?.items || []).filter((x) => inCohort(x, cohort));
  const phone = usePhone();
  if (!d?.success || !list.length) return null;
  // على الهاتف سطر بقيمته كبقية الأسطر، والقائمة الناقصة يقولها السطر وهو مطوي
  const cut = !cohort && d.total > d.items.length;
  return (
    <section className="card stack" aria-labelledby="xp-returned" data-testid="xp-returned">
      <details className="stp-row xi-row is-own">
        <summary><h2 className="as-h3 xpp-inline-h" id="xp-returned">{XP_RETURNED_AR.title}{!phone && <> <small className="muted">· <bdi>{cohort ? list.length : d.total}</bdi></small></>}</h2>{phone && <small>{cut ? XP_QUEUE_AR.of(d.items.length, d.total) : cohort ? list.length : d.total}</small>}</summary>
        <p className="small muted">{XP_RETURNED_AR.hint}</p>
        <ul className="plain stack">
          {list.map((x) => (
            <li key={`${x.kind}:${x.id}`} className="xpp-person" data-testid="xp-returned-row">
              <div className="row between"><span><b><bdi>{x.name || '·'}</bdi></b>{x.test && <span className="chip"> {XP_QUEUE_AR.test}</span>} <small className="muted">{XP_RETURNED_AR.kind[x.kind]} · {XP_RETURNED_AR.since(fmt(x.at))}</small></span>
                <button type="button" className="btn ghost sm" onClick={() => onFile(x.participant_id)}>{XP_INBOX_AR.open}</button></div>
              <Scope x={x} />
              {x.note && <small><span className="muted">{XP_RETURNED_AR.note}: </span>{x.note}</small>}
            </li>
          ))}
        </ul>
        {cut && <p className="small muted">{XP_RETURNED_AR.more(d.total - d.items.length)}</p>}
      </details>
    </section>
  );
}
// بنود الصندوق الواحد التي لا مصدر لها إلا صندوق الخادم (queueExtras في xp-inbox.js): معالم منجزة بلا تقييم بالمعيار، وطلبات التعديل
// لمن لا طابور له (المستشار يراها صفوفًا في «قرارات تنتظرك»). قرار كلٍّ في ملف المشارك (waitingAction)، الأقدم أولًا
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
          <Scope x={x} />
          <small className="muted">{x.text}{x.days != null ? ` · ${waitAgeAr(x.days)}` : ''}</small>
        </div>
      ))}
    </section>
  );
}

// متابعة المشاركين في «مشاركوك»: «عالقون» بلا تقدم و«متأخرون فعليًا» عن معالمهم، ولكلٍّ «ذكّر» باسم المرشد و«افتح الملف»
// وعلى الهاتف قائمة واحدة بعد ما ينتظر الاعتماد، والاسم نفسه يفتح الملف. said: ما ذُكّر وما تعذّر، عند اللوحة فلا يضيع بتدوير الجهاز
function FollowUp({ queue, onOpen, same = null, said: [{ sent, err }, setSaid] }) {
  const phone = usePhone();
  const setErr = (e) => setSaid((v) => ({ ...v, err: e }));
  const setSent = (f) => setSaid((v) => ({ ...v, sent: f(v.sent) }));
  const [nudging, setNudging] = useState(null);
  const b = triageBoard(queue);
  if (!b || (!b.idle.length && !b.late.length)) return null;
  const nudge = async (x) => {
    if (!(await askConfirm(`يصل ${x.name || 'المشارك'} تذكير باسمك بخطوته التالية. أرسله؟`, { ok: 'أرسل التذكير' }))) return;
    if (nudging) return;
    setNudging(x.participant_id); setErr({});
    const r = await xpCall('xp.nudge', { participant_ids: [x.participant_id] }).finally(() => setNudging(null));
    if (r.success && r.sent) { setSent((m) => ({ ...m, [x.participant_id]: true })); }
    else setErr({ [x.participant_id]: { err: true, text: r.success ? 'لم يُرسل: لا تذكير يناسبه الآن أو ذُكّر مؤخرًا. تجد التفصيل في ملفه.' : r.message } });
  };
  const remind = (x) => x.mentor && (sent[x.participant_id]
    ? <span className="chip ok" role="status">ذُكّر</span>
    : <button type="button" className="btn ghost sm" disabled={!!nudging} onClick={() => nudge(x)}>{nudging === x.participant_id ? 'جارٍ الإرسال…' : 'ذكّر'}</button>);
  if (phone) {
    return (
      <section className="card stack" aria-labelledby="xp-follow">
        <h2 className="as-h3" id="xp-follow">{XP_PEOPLE_AR.follow}</h2>
        <CapList list={followList(b, waitAgeAr)} row={(x) => (
          <div key={x.participant_id} className="xpp-person xp-prow">
            <div className="xp-prow-in"><button type="button" className="xp-pname" onClick={() => onOpen(x.participant_id)}>{x.name}</button>
              {!(same?.org && same.cohort) && <Scope x={x} />}<small className="muted">{x.why.join('، ')}</small></div>
            {remind(x)}
            <RowMsg m={err[x.participant_id]} />
          </div>
        )} />
      </section>
    );
  }
  return (
    <section className="card stack" aria-labelledby="xp-follow">
      <h2 className="as-h3" id="xp-follow">{XP_VIEW_AR.follow}</h2>
      <div className="xpp-cols">
        {b.idle.length > 0 && <TriageCol k="idle" title="عالقون" list={b.idle} empty="لا أحد بلا تقدم منذ أسبوع." card={(x) => (
          <div key={x.participant_id} className="xpp-person">
            <div className="row between"><b>{x.name}</b>
              <span className="row">{remind(x)}<button type="button" className="btn ghost sm" onClick={() => onOpen(x.participant_id)}>افتح الملف</button></span></div>
            <Scope x={x} />
            <small className="muted">بلا تقدم {waitAgeAr(x.days)}</small>
            <RowMsg m={err[x.participant_id]} />
          </div>
        )} />}
        {b.late.length > 0 && <TriageCol k="late" title={b.late.length ? latePeopleAr(b.late.length) : XP_VIEW_AR.lateNone} count={false} list={b.late} empty="لا معالم متأخرة عن موعدها." card={(x) => (
          <div key={x.participant_id} className="xpp-person">
            <div className="row between"><b>{x.name}</b>
              <span className="row">{remind(x)}<button type="button" className="btn ghost sm" onClick={() => onOpen(x.participant_id)}>افتح الملف</button></span></div>
            <Scope x={x} />
            <small className="muted">«{x.title}» متأخر {countAr(x.days, 'يومًا واحدًا', 'يومين', 'أيام', 'يومًا')}</small>
            <RowMsg m={err[x.participant_id]} />
          </div>
        )} />}
      </div>
    </section>
  );
}

// مجموعة اختيار مسطحة (تبويب بحافة وخط ذهبي للمختار) بنمط ARIA: محطة Tab واحدة، والأسهم تنقل الاختيار والتركيز (radio-keys.js)
export function SegRadio({ label, value, options, onChange, testid = undefined, className = 'xpp-seg' }) {
  const values = options.map(([k]) => k);
  const keys = radioKeys(values, value, onChange);
  return (
    <div className={className} role="radiogroup" aria-label={label} data-testid={testid}>
      {options.map(([k, l]) => <button key={String(k)} type="button" role="radio" aria-checked={value === k} tabIndex={rovingTab(values, value, k)} className={value === k ? 'on' : ''} onClick={() => onChange(k)} onKeyDown={keys}>{l}</button>)}
    </div>
  );
}

// السلّم الرباعي الواحد بأسمائه ومراسيه (D08)، كما في أداة المراجع في اللوحة، بمفاتيح الأسهم. في النموذج العادي اختياري يُلغى بضغطة ثانية
export function RubricRadios({ value, onChange, optional }) {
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
export function ItemAnswers({ x, fields = undefined, cache }) {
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

// رسالة الصفحة (useNotice) بصيغة رسالة الصف (RowMsg)
const rowNote = (n) => (n ? { text: n.text, err: n.bad } : null);

// ثلاث مناطق للقرار متى اتسعت الشاشة لها (الحد نفسه في styles.css)
const WIDE_Q = '(min-width: 1200px)';

// لوحة قرار البطاقة المركزة داخل الصفحة (قرار المالك: لوحة لا صفحة في المرحلة 1): نص البطاقة أولًا ثم المعيار، وزران منفصلان،
// والتقدم «3 من 17» في الطابور. التركيز ينتقل إلى عنوانها حين تُفتح، وEscape يغلقها
// nav: قائمة الطابور في عمودها (الحاسوب الواسع)، فاللوحة ثلاث مناطق: الطابور، ونص البطاقة، والتقدير والقرار. وبلاها عمود واحد
function FocusPanel({ r, pos, total, f, setF, busy, onSend, onClose, onNext, onPrev = null, cache, sheet = false, msg = null, nav = null }) {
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
  useSheetShell(sheet);
  const x = r.src;
  const why = f.feedback.trim() ? null : RETURN_NEEDS_NOTE_AR;
  return (
    <li className={`xpp-focus${nav ? ' is-wide' : ''}`} data-xp-row={r.key} aria-labelledby={`xpf-${r.id}`} {...(sheet ? { role: 'dialog', 'aria-modal': 'true' } : {})} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); if (help) setHelp(false); else onClose(); } else if (sheet) trapTab(e, e.currentTarget); }}>
      <div className="xpp-focus-head">
        <h3 id={`xpf-${r.id}`} ref={head} tabIndex={-1}><bdi>{r.name}</bdi>{r.test && <span className="chip"> {XP_QUEUE_AR.test}</span>} · {XP_QUEUE_AR.kindLong.gate}</h3>
        <Scope x={x} was={r.org} />
        <span className="row small muted">{total > 1 && <span>{XP_QUEUE_AR.progress(pos, total)}</span>}<span className={`chip xpp-age ${r.age.tone}`}>{r.age.text}</span><RefBadge x={r} /></span>
      </div>
      {nav && <div className="xpp-focus-nav">{nav}</div>}
      <section className="stack xpp-focus-text" aria-label={XP_QUEUE_AR.cardText}>
        <h4>{XP_QUEUE_AR.cardText}</h4>
        <div className="xpp-fields"><ItemAnswers x={x} cache={cache} /></div>
      </section>
      <div className="xpp-focus-rail">
      {/* الماسة تكتسي بقدر التقدير (الحاسوب وحده)، والكلمة تحتها هي الاختيار نفسه */}
      {!sheet && <BigGem part={f.rating ? f.rating / 4 : 0} />}
      <section className="stack" aria-label={XP_QUEUE_AR.rubric}>
        <h4>{XP_QUEUE_AR.rubric}</h4>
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
      {/* على الهاتف الرسالة في شريط الأفعال اللاصق نفسه: لو كانت فوقه لغطاها */}
      {!sheet && <RowMsg m={msg} />}
      <div className="xpp-focus-acts">
        {sheet && <RowMsg m={msg} />}
        <DisabledWhy why={f.rating ? null : XP_QUEUE_AR.approveWhy} text={XP_QUEUE_AR.approveWhy} id={`awhy-${x.id}`}><button type="button" className="btn gold" data-testid="xp-q-approve" disabled={busy || !f.rating} onClick={() => onSend(x, 'reviewed')} aria-keyshortcuts={sheet ? undefined : 'A'}>{XP_QUEUE_AR.approve}</button></DisabledWhy>
        <DisabledWhy why={why} text={RETURN_NEEDS_NOTE_AR} id={`why-${x.id}`}><button type="button" className="btn ghost" disabled={busy || !!why} onClick={() => onSend(x, 'returned')}>{XP_QUEUE_AR.returnNote}</button></DisabledWhy>
        <span className="grow" />
        {onNext && <button type="button" className="link small" onClick={onNext} aria-keyshortcuts={sheet ? undefined : 'J'}>{XP_QUEUE_AR.next}</button>}
        {!sheet && <button type="button" className="link small" aria-expanded={help} aria-keyshortcuts="?" onClick={() => setHelp((h) => !h)} data-testid="xp-keys-btn">{XP_KEYS_AR.open}</button>}
        <button type="button" className="link small" onClick={onClose} aria-keyshortcuts={sheet ? undefined : 'Escape'}>{XP_QUEUE_AR.close}</button>
      </div>
      </div>
    </li>
  );
}

// قرار البطاقة من رابطها (/x/g/<التسليم>، بريد البطاقة واليومي): لوحة القرار نفسها (FocusPanel، وعلى الهاتف ورقتها) لبطاقة واحدة،
// بعد الدخول إن لزم (العنوان يبقى كما هو حتى تُفتح اللوحة). قُرّرت أو ليست له أو لم توجد: حالة واضحة ومخرج إلى صندوقه، وبعد
// القرار «التالي» في الطابور أيًا كان نوعه. الطابور والتنقل فيه كصفحة قرار الوثيقة (WorkQueue.jsx)
// نافذة التراجع كلوحة «صندوقك» (createUndoSend): المغادرة ترسل فورًا، وما لم يُحفظ بعدها يُقال باسم صاحبه (onLost)
// work: مسودات البطاقات وما قُرّر في هذه الزيارة، من اللوحة. notice: رسالتها، تُعرض على الهاتف داخل الورقة لأنها تغطي ما تحتها
function CardLink({ sid, onBack, onOpen, onFile, work, from = '', notice = null, onLost = null, onLate = null }) {
  const phone = usePhone();
  const wide = usePhone(WIDE_Q);
  const key = `gate:${sid}`;
  const { settled } = work;
  const rows = useWorkQueue(sid, key, settled);
  const nextKey = nextInQueue(rows.map((x) => x.key), key);
  const next = rows.find((x) => x.key === nextKey) || null;
  const [d, setD] = useState(null);
  const [n, setN] = useState(0);
  const drafts = useCardDrafts(work.drafts);
  const f = drafts.get(sid);
  const [wait, setWait] = useState(null);
  const pend = React.useRef(null);
  const live = React.useRef(null);
  const [note, say] = useNotice();
  const cache = React.useRef(new Map());
  useEffect(() => {
    let on = true;
    live.current = sid;
    setD(null); setWait(null); say(null);
    readWithRetry(() => xpCall('xp.card', { id: sid })).then((r) => { if (on) setD(r || {}); });
    return () => { on = false; live.current = null; pend.current?.flush(); };
  }, [sid, n]);
  useEffect(() => flushOnLeave(window, () => pend.current), []);
  const send = (x, status) => {
    if (status === 'returned' && !f.feedback.trim()) { say(RETURN_NEEDS_NOTE_AR, true); return; }
    const p = createUndoSend({
      ms: UNDO_MS,
      onTick: (left) => setWait((w) => w && { ...w, left }),
      send: async ({ keepalive }) => {
        const r = await xpCall('xp.review', { id: x.id, status, rating: f.rating || null, feedback: f.feedback }, keepalive ? { keepalive: true } : null);
        const here = live.current === x.id;
        if (pend.current === p) pend.current = null;
        if (here) setWait(null);
        if (!r?.success) {
          settled.drop(key);
          const text = r?.message || XP_QUEUE_AR.retry;
          if (here) say(text, true); else onLost?.(XP_SUP_AR.lost(x.participants?.full_name || '', text));
          return r;
        }
        settled.done(key);
        drafts.drop(x.id);
        if (here) setD({ success: true, state: 'decided', status, at: new Date().toISOString(), participant_id: x.participant_id, now: true }); else onLate?.();
        return r;
      },
    });
    pend.current = p;
    settled.hold(key);
    say(null);
    setWait({ kind: status === 'returned' ? 'return' : 'accept', left: Math.ceil(UNDO_MS / 1000) });
    p.start();
  };
  const undo = () => { if (!pend.current?.cancel()) return; pend.current = null; settled.drop(key); setWait(null); say(UNDO_AR.undone); };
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
            {next && <button type="button" className="btn" onClick={() => onOpen(next)} data-testid="xp-card-next" autoFocus={!!d.now}>{XP_WORK_AR.next}</button>}
            <button type="button" className={next ? 'btn ghost' : 'btn'} onClick={() => onBack()}>{XP_CARD_LINK_AR.backTo(from)}</button>
            {d.state === 'decided' && d.participant_id && <button type="button" className="btn ghost" onClick={() => onFile(d.participant_id)}>{XP_CARD_LINK_AR.file}</button>}
          </div>
        </section>
      </div>
    );
  }
  const x = { ...d.item, learning_models: { ...(d.item.learning_models || {}), fields: d.item.fields } };
  const r = decisionQueue({ gates: [x] })[0];
  const at = workPos(rows, key);
  if (wait) {
    return (
      <div className="page narrow">
        <section className="card stack" data-testid="xp-card-wait" aria-label={r.name}>
          <p><b><bdi>{r.name}</bdi></b> · {XP_QUEUE_AR.kindLong.gate}</p>
          <Scope x={x} was={r.org} />
          <UndoToast kind={wait.kind} left={wait.left} onUndo={undo} onNow={() => pend.current?.flush()} />
          <div className="row">
            {next && <button type="button" className="btn" onClick={() => onOpen(next)} data-testid="xp-card-next">{XP_WORK_AR.next}</button>}
            <button type="button" className={next ? 'btn ghost' : 'btn'} onClick={() => onBack()}>{XP_CARD_LINK_AR.backTo(from)}</button>
          </div>
        </section>
      </div>
    );
  }
  return (
    <div className="page wide xpp" data-testid="xp-card-link">
      {!phone && <div className="xw-head"><WorkBar rows={rows} current={key} onOpen={onOpen} onBack={onBack} backLabel={XP_VIEW_AR.backTo(from)} letters /></div>}
      {!phone && <Notice note={note} onClose={() => say(null)} reveal />}
      <ul className="plain xpp-q"><FocusPanel r={r} pos={1} total={1} f={f} setF={(v) => drafts.set(sid, v)} msg={phone ? rowNote(note || notice) : null} busy={false} onSend={send} onClose={() => onBack()} onNext={at?.next ? () => onOpen(at.next) : null} onPrev={at?.prev ? () => onOpen(at.prev) : null} cache={cache} sheet={phone}
        nav={wide && rows.length > 1 ? <WorkList rows={rows} current={key} onOpen={onOpen} /> : null} /></ul>
    </div>
  );
}

// rev: عداد هذا القسم وحده (revs في اللوحة)؛ يزيد حين يُطلب تحديثه من خارجه (إعادة العدّ بعد تعذّر)
// changes: طلبات التعديل من صندوق الخادم، صفوفًا في الطابور. count: عدد القرارات من عدّ الصندوق الواحد (sectionCount)
// onSettled: بعد كتابة ناجحة أُخرجت محليًا، تُحدَّث أعداد «مشاركوك» والصندوق وحدها. onReturned: ما أُعيد يُضاف إلى «أعدتُها» محليًا
// تصور لوحة الخبير، المرحلة 1: «راجع» قسم واحد بطبقتين حقيقيتين (h3): «قرارات تنتظرك» طابور واحد لما يحبس المشارك (البطاقة
// والوثيقة والتقييم الختامي نائبًا) بالمتأخر أولًا، و«للقراءة» ما لا يحبس أحدًا. القرار يُخرج صفه محليًا بعد نجاحه ويفتح التالي،
// وأعداد «مشاركوك» تُزامَن مرة حين يُغلق الخبير التدفق أو ينتهي الطابور، لا بعد كل قرار.
// reveal: { pid, type, n } من «ينتظرني»: يُظهر صف المشارك نفسه (يرفع التصفية ويكمل الصفحة ويفتح المجموعة) لا رأس القسم
// onTally: عدّ القسم لرأس «يومك» (xp-today.js) كلما تغيرت حمولته، فالإخراج المحلي بعد القرار ينقص المربع فورًا
// readOpen: لم يبق إلا القراءة فيُفتح قسمها على الهاتف. readAt وbulkAt: موضعا «للقراءة» والإجراءات الجماعية آخر الصفحة على الهاتف
function AdvisorReviews({ readOpen = false, readAt = null, bulkAt = null, initial, rev = 0, onSettled = null, onReturned = null, onDecide = null, onFile = null, reveal = null, onTally = null, onData = null, onFail = null, kind = '', changes = [], box = null, count = null, cohort = '', work, onLost = null, onLate = null }) {
  const [full, setD] = useState(initial ?? null);
  // المعروض والمعدود لدفعة واحدة حين تُختار (xp-scope.js)، والحمولة كاملة في full فلا طلب عند تغيير الدفعة
  const d = React.useMemo(() => narrowReviews(full, cohort), [full, cohort]);
  const [open, setOpen] = useState(null);
  const drafts = useCardDrafts(work.drafts);
  const { settled } = work;
  // شاشة البداية المضغوطة تقول الجملة نفسها
  const small = usePhone(STRIP_Q);
  const [busy, setBusy] = useState(false);
  // نتيجة كل فعل في موضعه: مفتاح الصف (gate:… أو cap:…) أو المجموعة (group:…) أو «اعرض المزيد» (more) أو مبادرات الفريق (team)
  const [msg, setMsg] = useState(null);
  const tell = (key, text, err = false) => setMsg(text ? { key, text, err } : null);
  // H12: «حسب المشارك» (الافتراضي، مع «علّمها كلها مقروءة») أو «حسب النموذج»: تسليمات نموذج واحد متتالية والمعيار بجانبها و«التالي»
  const [by, setBy] = useState(() => (parseXpRoute(location.pathname, location.search).read === 'model' ? 'model' : 'participant'));
  // H10: مجموعة «علّمها كلها مقروءة» تبقى مكانها صفًّا «تم ✓» لحظة قبل التحديث، فلا تقفز القائمة تحت المؤشر
  const [readDone, setReadDone] = useState(null);
  // بوابة المشرف العام (م3): «المحال إليّ» يقصر القائمتين على من وصله بالمستوى الثالث، والسبب بجانب كل منتظر
  const [onlyRef, setOnlyRef] = useState(false);
  // الطابور: البحث والشرائح والصفحة، والبطاقة المفتوحة في اللوحة المركزة، والصف المقضي لحظة «تم ✓»
  const [qf, setQf] = useState({ q: '', kind: '', late: false });
  // ترتيب الطابور (المرحلة 3): الخادم يقطع صفحاته به، فتغييره يعيد الصفحة الأولى ما لم يكن الطابور محمّلًا كله
  const [order, setOrder] = useState('late');
  const [moreBusy, setMoreBusy] = useState(false);
  // إجابات ما فُتح من القائمة الخفيفة (ItemAnswers)، ما دام القسم قائمًا
  const answers = React.useRef(new Map());
  const [limit, setLimit] = useState(QUEUE_PAGE);
  const [focus, setFocus] = useState(null);
  const [gone, setGone] = useState(null);
  // قرار البطاقة المؤجَّل بنافذة تراجع (سرعة القرار): صفه مخفي محليًا والتالية مفتوحة، والطلب يخرج بعد العدّ أو فور المغادرة
  const [undoQ, setUndoQ] = useState(null);
  const pendingCard = React.useRef(null);
  // القسم قائم؟ ما يصل رده بعد مغادرة «صندوقك» يُقال في الشاشة التي انتقل إليها (onLost)، فلا صف هنا يحمله
  const live = React.useRef(true);
  const [groupsOpen, setGroupsOpen] = useState({});
  const [scrollTo, setScrollTo] = useState(null);
  const dirty = React.useRef(false);
  // آخر صفحة طُلبت للدفعة المختارة (دفعة:محمّل) فلا تُطلب مرتين، وتُنسى مع كل حمولة جديدة. وpageErr: تعذّرت، فيُعرض «أعد المحاولة»
  const asked = React.useRef(null);
  const [pageErr, setPageErr] = useState(false);
  const load = () => readWithRetry(() => xpCall('xp.reviews', order === 'late' ? undefined : { order })).then((r) => { answers.current.clear(); asked.current = null; setPageErr(false); setD(r); });
  useEffect(() => { if (!initial || rev) load(); }, [rev]);
  useEffect(() => { if (!gone) return undefined; const t = setTimeout(() => setGone(null), GONE_MS); return () => clearTimeout(t); }, [gone]);
  useEffect(() => { onTally?.(reviewTally(full, { finals: !!onFile })); onData?.(full); onFail?.(!!full && !full.success); }, [full]);
  useEffect(() => { setLimit(QUEUE_PAGE); setFocus(null); setOpen(null); asked.current = null; setPageErr(false); }, [cohort]);
  // شريحة الصندوق الواحد (بطاقات أو وثائق أو تقييم ختامي) تضبط نوع الطابور، و«الكل» وغيرها ترفعه
  useEffect(() => { setQf((cur) => (cur.kind === (INBOX_TO_QUEUE[kind] || '') ? cur : { ...cur, kind: INBOX_TO_QUEUE[kind] || '' })); setLimit(QUEUE_PAGE); }, [kind]);
  // الإجراء الجماعي ومبادرات الفريق: ما تغيّر لا يُعرف محليًا، فيُعاد القسم وأعداد «مشاركوك» وحدهما
  const changed = () => { onSettled?.(); return load(); };
  // بعد قرارات أُخرجت محليًا: طلب واحد لأعداد «مشاركوك» حين يُغلق التدفق، والقسم نفسه لا يُعاد جلبه (حاله محلية صادقة)
  const sync = () => { if (dirty.current) { dirty.current = false; onSettled?.(); } };
  // صفحة من طابور الخادم (part = 'queue'): بعد المحمّل لـ«اعرض المزيد»، أو أولى بترتيب جديد
  const fetchQueue = async ({ replace = false, by = order } = {}) => {
    setMoreBusy(true); setPageErr(false);
    const r = await readWithRetry(() => xpCall('xp.reviews', { part: 'queue', order: by, offset: replace ? 0 : queueNextOffset(full) }));
    setMoreBusy(false);
    if (!r?.success) { setPageErr(true); tell('more', r?.message || XP_QUEUE_AR.retry, true); return false; }
    setMsg(null);
    // ترتيب جديد يحل محل المحمّل، فيُطلب ما بعده من أوله. وصفحة لم تزد المحمّل لا تُطلب ثانية وحدها
    if (replace) asked.current = null;
    else if (queueLoaded(mergeQueueMore(full, r)) <= queueLoaded(full)) setPageErr(true);
    setD((cur) => mergeQueueMore(cur, r, { replace }));
    return true;
  };
  // الدفعة المختارة قد يقع بعض طابورها بعد الصفحة المحمّلة: تُطلب الصفحات حتى يكتمل عددها، ولا يتوقف عندها إلا بنهاية الطابور
  useEffect(() => {
    if (!full?.success || moreBusy || !queueHasMore(full) || !queueShort(d, cohort)) return;
    const at = `${cohort}:${queueLoaded(full)}`;
    if (asked.current === at) return;
    asked.current = at;
    fetchQueue();
  }, [cohort, full, moreBusy]);
  const shownAny = !!d && !canRetry(d) && showReviews(d);
  const ready = shownAny && d.advisor;
  const keep = (x) => !onlyRef || !!x.referred || x.status !== 'submitted';
  const items = ready ? (d.items || []).filter(keep) : [];
  const { groups, gates } = readingList(items, undefined, 'oldest');
  const caps = ready ? (d.capstones || []).filter(keep) : [];
  // من ليس مستشارًا (نائب أو عضو فريق): الطابور نفسه بما له فيه، من ختامي وطلبات تعديل ومبادرات الفريق
  // «المحال إليّ» يقصره كما يقصر البطاقات والوثائق
  const finalsIn = shownAny && onFile ? (d.team_finals || []).filter((x) => !onlyRef || !!x.referred) : [];
  const parts = reviewParts(kind);
  const teamIn = shownAny && !onlyRef ? (d.team_items || []).filter((c) => !parts.teamDecideOnly || c.can_decide) : [];
  const queue = decisionQueue({ gates, caps, finals: finalsIn, changes: onlyRef || !onFile ? [] : changes, team: teamIn }, Date.now(), order);
  const rows = filterQueue(queue, qf).filter((r) => r.key !== undoQ?.key);
  // «من ينتظرني» إلى الصف نفسه: يُرفع ما يخفيه (التصفية والصفحة والطيّ)، ثم يُمرَّر إليه بعد الرسم
  useEffect(() => {
    if (!reveal || !ready) return;
    // البند بنوعه من الصندوق (المرحلة 3): card بطاقة في الطابور، وcapstone وثيقة، وmodel ما للقراءة أولًا ثم البطاقة
    const inQueue = (kind) => queue.find((r) => r.kind === kind && r.pid === reveal.pid);
    const reading = reveal.type === 'model' && groups.some((g) => g.id === reveal.pid);
    const gate = reveal.type === 'capstone' ? inQueue('doc') : reading ? null : inQueue('gate');
    if (gate) {
      setQf({ q: '', kind: '', late: false });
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
  const wide = usePhone(WIDE_Q);
  const closeSheet = React.useRef(null);
  useEffect(() => {
    live.current = true;
    const off = flushOnLeave(window, () => pendingCard.current);
    return () => { off(); live.current = false; const q = pendingCard.current; if (q?.state === 'waiting') q.flush({ keepalive: true }); };
  }, []);
  useSheetHistory(phone && !!focus, () => closeSheet.current?.());
  // تعذّرت قراءة الطابور أو لا شيء له فيه: طلبات التعديل قائمة وحدها فلا تختفي
  const changesCard = onFile && (!kind || kind === 'change') ? <FileItems id="xp-changes" title={XP_INBOX_AR.changeTitle} items={changes} onOpen={onFile} queue={box} /> : null;
  if (canRetry(d)) return <>{changesCard}<SectionRetry title={XP_QUEUE_AR.decisions} res={d} onRetry={load} /></>;
  if (!showReviews(d)) return changesCard;
  // فرق الخبراء (المرحلة 1): «للاطلاع» عدد منفصل عن «بانتظار قراري»، ولا يدخل العدّ القائم ولا الصندوق
  const team = teamCounts(d);
  const teamErr = d.team_error && <p className="small muted" role="status" data-testid="xp-team-error">{XP_QUEUE_AR.teamFailed} <button type="button" className="link small" onClick={load}>{XP_QUEUE_AR.retry}</button></p>;
  const capNote = teamCapNote(d);
  const refCount = new Set([...(d.items || []), ...(d.capstones || []), ...(onFile ? d.team_finals || [] : [])].filter((x) => x.referred).map((x) => x.participant_id)).size;
  // العلة 1: «حسب النموذج» يحترم «المحال إليّ» كما يحترمه «حسب المشارك»: المصدر القائمة المصفّاة نفسها
  const models = by === 'model' ? readingByModel(items) : [];
  // العدّاد الصادق الواحد (المرحلة 3): من إجماليات الخادم بلا حساب الاختبار (reviewTally نفسها التي تعدّ مربعات «يومك»)، لا من المعروض
  const shownRead = groups.reduce((n, g) => n + g.items.length, 0);
  const all = reviewTally(d, { finals: !!onFile }) || { decisions: queue.length, reading: shownRead };
  // «المحال إليّ» يقصر القائمتين على المحمّل منه، فعدّادا الطبقتين عدد ما يُعرض حينها
  // عدد القرارات من عدّ الصندوق الواحد (count، sectionCount): ما في شريحة الصندوق هو ما في عنوان القسم
  const tally = onlyRef ? { decisions: queue.length, reading: shownRead } : { ...all, decisions: count ?? all.decisions };
  // سطرا القطع: لكل قائمة سقفها وعددها الدقيق، بأصله (مع حساب الاختبار المعروض بشارته) ومعه ما لا يُعدّ منه
  const allRead = readingList(ready ? d.items || [] : [], undefined, 'oldest').groups.reduce((n, g) => n + g.items.length, 0);
  const capRead = readCapAr(allRead, d.read_total ?? d.pending_total, 'read', Number.isFinite(d.read_counted) ? d.read_total - d.read_counted : 0);
  const changeRows = queue.filter((r) => r.kind === 'change');
  const qTotal = queueTotalFor(d, { ...qf, ref: onlyRef }, finalsIn.length, { total: changeRows.length, late: changeRows.filter((r) => r.age.late > 0).length }, teamIn.length);
  const qShown = filterQueue(queue, { ...qf, q: '' }).length;
  const qTests = Number.isFinite(d.queue_counted) && !qf.kind && !qf.late ? d.queue_total - d.queue_counted : 0;
  const capGates = qTotal != null ? readCapAr(qShown, qTotal, 'gates', qTests) : null;
  const serverMore = queueHasMore(full);
  const lateN = Number.isFinite(d.gates_late) && Number.isFinite(d.capstones_late) ? d.gates_late + d.capstones_late + queue.filter((r) => (r.kind === 'final' || r.kind === 'change') && r.age.late > 0).length : queue.filter((r) => r.age.late > 0).length;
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
  const openItem = (x) => { setOpen(x ? x.id : null); if (!x) sync(); };
  const openFocus = (r) => { setFocus(r ? r.key : null); setOpen(null); if (!r) sync(); };
  closeSheet.current = () => openFocus(null);
  const done = (d.items || []).filter((x) => x.status !== 'submitted').slice(0, 8);
  const send = async (x, status) => {
    const at = `read:${x.id}`;
    const f = drafts.get(x.id);
    if (status === 'returned' && !f.feedback.trim()) { tell(at, RETURN_NEEDS_NOTE_AR, true); return; }
    setBusy(true); setMsg(null);
    // H9: في الإعادة يختار الخبير تعليق الاحتساب حتى يعيد التسليم (الافتراضي) أو إبقاءه محتسبًا
    const r = await xpCall('xp.review', { id: x.id, status, rating: f.rating || null, feedback: f.feedback, ...(status === 'returned' ? { keep_counted: !!f.keep } : {}) });
    setBusy(false);
    // الفشل يُبقي الصف مكانه برسالته (العلة 10): لا يُخرج شيء قبل نجاح الطلب
    if (!r.success) { tell(at, r.message, true); return; }
    tell(`group:${x.participant_id}`, status === 'returned' ? (f.keep ? 'أُعيد للمشارك ليعدّله، ويبقى محتسبًا له.' : 'أُعيد للمشارك ليعدّله، ويُعلَّق احتسابه حتى يعيد تسليمه.') : 'حُفظت ملاحظتك.');
    dirty.current = true;
    const nextRead = by === 'model' ? nextOf(x) : null;
    drafts.drop(x.id);
    answers.current.delete(x.id);
    setD((cur) => settleItem(cur, x.id, { status, rating: f.rating || null, feedback_ar: f.feedback }));
    openItem(nextRead);
  };
  // قرار البطاقة بنافذة تراجع: لا طلب قبل انتهاء العدّ أو «أرسل الآن» أو المغادرة، والتراجع يعيد البطاقة بما كُتب فيها.
  // قرار جديد يرسل المعلّق قبله فورًا، فلا يتعلق إلا قرار واحد ولا يُرسل قرار مرتين (createUndoSend يحرس الإرسال بعلم)
  const commitCard = async (x, status, fs, keepalive, at) => {
    const key = `gate:${x.id}`;
    const r = await xpCall('xp.review', { id: x.id, status, rating: fs.rating || null, feedback: fs.feedback }, keepalive ? { keepalive: true } : null);
    if (pendingCard.current?.key === key) pendingCard.current = null;
    setUndoQ((u) => (u?.key === key ? null : u));
    // الفشل يعيد البطاقة إلى صفها بما كُتب فيها ورسالته تحتها، ويقولها كذلك لوحُ البطاقة المفتوحة بعدها إن كانت
    if (!r?.success) {
      settled.drop(key);
      if (!live.current) { onLost?.(XP_SUP_AR.lost(x.participants?.full_name || '', r?.message || XP_QUEUE_AR.retry)); return r; }
      setMsg({ key, err: true, text: r?.message || XP_QUEUE_AR.retry, name: x.participants?.full_name || '' });
      setFocus((cur) => { if (cur == null) setTimeout(() => setScrollTo(`[data-xp-row="${key}"]`), 0); return cur; });
      return r;
    }
    settled.done(key);
    drafts.drop(x.id);
    if (!live.current) { onLate?.(); return r; }
    setGone({ key, name: x.participants?.full_name || '', at, text: status === 'returned' ? 'أُعيدت البطاقة للمشارك بملاحظتك.' : 'اعتُمدت البطاقة.' });
    if (status === 'returned') onReturned?.({ ...scopeOf(x), kind: 'card', id: x.id, participant_id: x.participant_id, name: x.participants?.full_name || '', test: !!x.participants?.is_test, at: new Date().toISOString(), note: fs.feedback });
    dirty.current = true;
    answers.current.delete(x.id);
    setD((cur) => settleItem(cur, x.id, { status, rating: fs.rating || null, feedback_ar: fs.feedback }));
    // التدفق أُغلق قبل وصول الرد: تُزامَن اللوحة الآن كما تُزامَن عند الإغلاق
    setFocus((cur) => { if (cur == null) setTimeout(sync, 0); return cur; });
    return r;
  };
  const decideCard = (x, status) => {
    const f = drafts.get(x.id);
    if (status === 'returned' && !f.feedback.trim()) { tell(`gate:${x.id}`, RETURN_NEEDS_NOTE_AR, true); return; }
    pendingCard.current?.flush();
    const key = `gate:${x.id}`;
    const fs = { ...f };
    const nextGate = nextCard(rows, key);
    const at = Math.max(0, page.findIndex((y) => y.key === key));
    setMsg(null);
    const p = createUndoSend({
      ms: UNDO_MS,
      send: ({ keepalive }) => commitCard(x, status, fs, keepalive, at),
      onTick: (left) => setUndoQ((u) => (u?.key === key ? { ...u, left } : u)),
    });
    p.key = key;
    pendingCard.current = p;
    settled.hold(key);
    setUndoQ({ key, x, fs, kind: status === 'returned' ? 'return' : 'accept', left: Math.ceil(UNDO_MS / 1000) });
    p.start();
    openFocus(nextGate && nextGate.key !== key ? nextGate : null);
  };
  const undoCard = () => {
    const u = undoQ;
    if (!u || !pendingCard.current?.cancel()) return;
    pendingCard.current = null;
    settled.drop(u.key);
    setUndoQ(null);
    setFocus(u.key); setOpen(null); drafts.set(u.x.id, u.fs);
    tell(u.key, UNDO_AR.undone);
  };
  // H10: إجراء جماعي بلا تراجع، فيُؤكَّد بعدد ما سيُعلَّم مقروءًا. البطاقات (البوابات) خارجه.
  // المرحلة 3، البند 6: يُرسل معرّفات المعروض وحدها، فيُعلِّم الخادم ما رآه الخبير بالعدد الذي أكّده، لا كل المسلَّم للمشارك
  const readAll = async (g) => {
    if (!(await askConfirm(readAllConfirm(g), { ok: 'علّمها مقروءة' }))) return;
    const ids = g.items.map((x) => x.id);
    setBusy(true); setMsg(null);
    const r = await xpCall('xp.review-bulk', { participant_id: g.id, ids });
    setBusy(false);
    if (!r.success) { tell(`group:${g.id}`, r.message, true); return; }
    tell(`group:${g.id}`, XP_QUEUE_AR.readMarked(Number.isFinite(r.marked) ? r.marked : ids.length, ids.length, g.name));
    setReadDone(g.id);
    setTimeout(() => { setReadDone(null); for (const id of ids) answers.current.delete(id); setD((cur) => settleMany(cur, ids, { status: 'reviewed' })); dirty.current = true; sync(); }, 1200);
  };
  // تسليم للقراءة (ملاحظة لا اعتماد)، مفتوحًا تحت صفه. في «حسب النموذج» الإجابات فوق القائمة فلا تتكرر هنا
  const item = (x, inModel = false) => {
    const nx = inModel ? nextOf(x) : null;
    const f = drafts.get(x.id);
    const setF = (v) => drafts.set(x.id, v);
    const why = f.feedback.trim() ? null : RETURN_NEEDS_NOTE_AR;
    return (
      <div key={x.id} className="xpp-ritem" data-xp-item={x.id}>
        <div className="xpp-ritem-head"><span>{inModel ? <b><bdi>{x.participants?.full_name}</bdi>{x.participants?.is_test && <span className="chip"> حساب اختبار</span>}</b> : <b>{x.learning_models?.title_ar}</b>}{inModel && <> <Scope x={x} was={x.participants?.organization_name || ''} /></>} <small className="muted">{fmt(x.submitted_at)}</small> <RefBadge x={x} /></span>
          {open !== x.id && <button type="button" className="btn ghost sm" onClick={() => openItem(x)}>{XP_QUEUE_AR.read}</button>}</div>
        {open === x.id && (
          <div className="stack" style={{ gap: 8 }}>
            {!inModel && <ItemAnswers x={x} cache={answers} />}
            <RubricRadios value={f.rating} optional onChange={(n) => setF({ ...f, rating: n })} />
            <textarea className="input" rows={3} maxLength={4000} aria-label={XP_QUEUE_AR.readNotePh} placeholder={XP_QUEUE_AR.readNotePh} value={f.feedback} onChange={(e) => setF({ ...f, feedback: e.target.value })} />
            {msg?.key === `read:${x.id}` && <RowMsg m={msg} />}
            <div className="row">
              <button type="button" className="btn sm" disabled={busy} onClick={() => send(x, 'reviewed')}>{f.feedback.trim() || f.rating ? XP_QUEUE_AR.sendNote : XP_QUEUE_AR.readOne}</button>
              {/* فصل في وثيقة المبادرة: ملاحظة لا إعادة («الوثيقة الحية»، chapterNoteOnly) */}
              {!chapterNoteOnly(x.learning_models) && <DisabledWhy why={why} text={RETURN_NEEDS_NOTE_AR} id={`why-${x.id}`}><button type="button" className="btn ghost sm" disabled={busy || !!why} onClick={() => send(x, 'returned')}>{XP_QUEUE_AR.needsEdit}</button></DisabledWhy>}
              <button type="button" className="link small" onClick={() => { drafts.drop(x.id); openItem(null); }}>{XP_QUEUE_AR.cancel}</button>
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
  // قرار الوثيقة من صفها: ما أُرسل بعد إغلاق نموذجه يُقال إن لم يُحفظ، ويُعاد الطابور إن حُفظ
  const sentDoc = (r) => ({
    onTrack: (state, { left }) => { if (state === 'wait') settled.hold(r.key); else if (state === 'saved') { settled.done(r.key); if (left) onLate?.(); } else settled.drop(r.key); },
    onLost: (x) => onLost?.(XP_SUP_AR.lost(r.name, x?.message || XP_QUEUE_AR.retry)),
  });
  // صف الطابور: صورة أحرف، والاسم بوزن 600، والجهة وتاريخ التسليم، وشارة النوع وحبة العمر والإحالة، وفعل أساسي ذهبي واحد
  const queueRow = (r) => {
    const team = r.kind === 'team';
    const slot = team ? `team:${r.pid}` : `cap:${r.pid}`;
    const act = r.kind === 'gate' ? () => openFocus(r) : team ? () => setOpen(slot) : r.kind === 'final' || r.kind === 'change' ? () => onFile(r.pid) : onDecide ? () => onDecide(r.pid) : () => setOpen(`cap:${r.pid}`);
    const capOpen = (team || r.kind === 'doc') && open === slot;
    return (
      <li key={r.key} className="xpp-qrow" data-xp-row={r.key} data-inbox-key={r.kind === 'change' ? r.key : undefined}>
        <span className="sh-avatar" aria-hidden="true">{initialsOf(r.name)}</span>
        <span className="xpp-qmain"><b className="xpp-qname"><bdi>{r.name}</bdi>{r.test && <span className="chip"> {XP_QUEUE_AR.test}</span>}</b>
          <Scope x={r.src} was={r.org} />
          <span className="xpp-qsub">{[r.text || null, r.at ? `${r.kind === 'change' ? XP_QUEUE_AR.asked : XP_QUEUE_AR.submitted} ${fmt(r.at)}` : null, r.revisions ? XP_QUEUE_AR.revised(r.revisions) : null, team && !r.viewOnly ? roleBadgeAr({ my_role: 'deputy_approved' }) : null].filter(Boolean).join(' · ')}</span></span>
        <span className="xpp-qmeta"><span className={`chip xpp-kind k-${r.kind}`} data-kind={r.kind} title={`${XP_QUEUE_AR.kindLong[r.kind]}: ${XP_QUEUE_AR.kindHint[r.kind]}`}>{XP_QUEUE_AR.kind[r.kind]}</span><span className={`chip xpp-age ${r.age.tone}`}>{r.age.text}</span><RefBadge x={r} /></span>
        <span className="xpp-qact">
          {!capOpen && <button type="button" className={`btn sm${r.viewOnly ? ' ghost' : ' gold'}`} data-testid={r.kind === 'doc' && onDecide ? 'xp-open-decide' : r.viewOnly ? 'xp-q-view' : 'xp-q-review'} aria-label={`${r.viewOnly ? XP_QUEUE_AR.view : XP_QUEUE_AR.review}: ${XP_QUEUE_AR.kindLong[r.kind]}، ${r.name}`} onClick={act}>{r.viewOnly ? XP_QUEUE_AR.view : XP_QUEUE_AR.review}</button>}
          {/* الوثيقة: صفحة القرار (المرحلة 3) هي الفعل الأساسي، والنافذة والقرار السريع في «⋯» */}
          {r.kind === 'doc' && <details className="xpp-more"><summary aria-label={`${XP_QUEUE_AR.moreActions}: ${r.name}`}>⋯</summary>
            <div>
              <button type="button" onClick={async (e) => { e.currentTarget.closest('details').open = false; const m = await openInitiative(r.pid); if (m) tell(r.key, m, true); }}>{XP_QUEUE_AR.openWindow}</button>
              {onDecide && !capOpen && <button type="button" onClick={(e) => { e.currentTarget.closest('details').open = false; setOpen(`cap:${r.pid}`); }}>{XP_QUEUE_AR.quick}</button>}
            </div></details>}
        </span>
        {msg?.key === r.key && <RowMsg m={msg} />}
        {capOpen && team && <div style={{ gridColumn: '1 / -1' }}><CapstoneReviewForm teamOnly pid={r.pid} onClose={() => setOpen(null)} {...sentDoc(r)} onDone={(m) => { setOpen(null); setGone({ key: r.key, name: r.name, at: Math.max(0, page.findIndex((y) => y.key === r.key)), text: m }); changed(); }} /></div>}
        {capOpen && !team && <div style={{ gridColumn: '1 / -1' }} className="stack">
          {/* القرار في الوثيقة يُخرج صفها محليًا (المرحلة 3، البند 7)، ثم تُزامَن اللوحة بلا إعادة قراءة القائمة */}
          <CapstoneReviewForm pid={r.pid} onClose={() => setOpen(null)} {...sentDoc(r)} onDone={(m, o) => {
            setOpen(null); setMsg(null);
            setGone({ key: r.key, name: r.name, at: Math.max(0, page.findIndex((y) => y.key === r.key)), text: m });
            if (o?.decision === 'return') onReturned?.({ ...scopeOf(r.src), kind: 'doc', id: r.pid, participant_id: r.pid, name: r.name, test: r.test, at: new Date().toISOString(), note: '' });
            setD((cur) => settleDoc(cur, r.pid)); dirty.current = true; sync();
          }} />
          {/* مسيرة الوثيقة بجانب القرار (المرحلة الأولى): خط الأساس مقابل المرسلة، مطوية حتى تُطلب */}
          <DocJourney pid={r.pid} />
        </div>}
      </li>
    );
  };
  const cards = rows.filter((r) => r.kind === 'gate');
  // الصف المقضي: يبقى مكانه لحظات بنتيجته («اعتُمدت البطاقة.») ثم يزول، فالنتيجة حيث كان الفعل
  const ghostRow = gone && <li key={`gone:${gone.key}`} className="xpp-gone is-said" data-testid="xp-gone"><bdi>{gone.name}</bdi><span className="chip ok" role="status">{gone.text || XP_QUEUE_AR.done}</span></li>;
  // في الحاسوب الواسع البطاقة المفتوحة ثلاث مناطق، والطابور عمودها الأول فلا تُكرَّر صفوفه تحتها
  const three = wide && !phone && rows.length > 1 && rows.some((r) => r.key === focus);
  const openRow = (r) => (r.kind === 'gate' ? openFocus(r) : r.kind === 'doc' && onDecide ? onDecide(r.pid) : r.kind === 'final' || r.kind === 'change' ? onFile(r.pid) : (openFocus(null), setOpen(`team:${r.pid}`), setScrollTo(`[data-xp-row="${r.key}"]`)));
  const listed = page.flatMap((r, i) => {
    if (three && r.key !== focus) return gone && gone.at === i ? [ghostRow] : [];
    const ghost = gone && gone.at === i ? [ghostRow] : [];
    if (r.key !== focus) return [...ghost, queueRow(r)];
    const nx = nextCard(rows, r.key);
    const pv = prevCard(rows, r.key);
    return [...ghost, <FocusPanel key={r.key} sheet={phone} r={r} pos={cards.indexOf(r) + 1} total={cards.length} f={drafts.get(r.id)} setF={(v) => drafts.set(r.id, v)} busy={busy} onSend={decideCard} cache={answers} nav={three ? <WorkList rows={rows} current={r.key} onOpen={openRow} /> : null}
      msg={msg?.key === r.key ? msg : msg?.err && msg.name ? { ...msg, text: `${msg.name}: ${msg.text}` } : null}
      onClose={() => { openFocus(null); setScrollTo(`[data-xp-row="${r.key}"]`); }} onNext={nx ? () => openFocus(nx) : null} onPrev={pv ? () => openFocus(pv) : null} />];
  });
  if (gone && gone.at >= page.length) listed.push(ghostRow);
  // تحت دفعة لم يصل كل طابورها بعد: «جارٍ التحميل»، أو «أعد المحاولة» إن تعذّر، لا «لا شيء ينتظرك»
  const partial = queueShort(d, cohort) && !queue.length;
  const again = pageErr || !serverMore;
  const partialLine = partial && <p className="muted small" role="status" data-testid="xp-cohort-partial">{again && !moreBusy ? <>{XP_QUEUE_AR.cohortFailed} <button type="button" className="link small" onClick={() => (serverMore ? fetchQueue() : load())}>{XP_QUEUE_AR.retry}</button></> : XP_QUEUE_AR.loading}</p>;
  const nothing = !queue.length && !groups.length && !teamErr && !partial;
  // يبقى ولو فرغ الطابور: المقبولة المنتظرة اعتمادها ليست من صفوفه، ولا عدد في اللوحة يقول إن له منها شيئًا
  const bulk = hasBulk(d) && <Moved to={bulkAt}><div className="xpp-bar"><XpBulk onChanged={changed} /></div></Moved>;
  // الهاتف: لا قسم فارغ ولا صفر. يبقى ما يقول شيئًا: صف أُنجز، وتعذّر، وما هو للاطلاع، وسقف الفريق
  const teamShown = team && (!kind || kind === 'team');
  const capShown = capNote && (!kind || kind === 'team');
  // وما بقي في الخادم لم يُحمّل بعد: زر «اعرض المزيد» يبقى
  const noQueue = phone && !kind && !queue.length && !gone && !partial && !teamErr && !(more.left > 0);
  const queueHidden = !parts.queue || (noQueue && !teamShown && !capShown && msg?.key !== 'more');
  const groupMsg = !!msg?.key?.startsWith('group:');
  const readingHidden = !parts.reading || (phone && !kind && !groups.length && !done.length && !groupMsg);
  // تسليم مفتوح أو نتيجة قراءة لا تُطوى تحت يده
  const readingNow = groupMsg || kind === 'reading' || groups.some((g) => g.items.some((x) => x.id === open));
  return (
    <section className={`card stack xpp-rv${phone && (nothing || queueHidden) ? ' is-bare' : ''}`} id="xp-reviews" aria-label={XP_QUEUE_AR.decisions}>
      {undoQ && <div className="undo-float"><UndoToast kind={undoQ.kind} left={undoQ.left} onUndo={undoCard} onNow={() => pendingCard.current?.flush()} /></div>}
      {d.supervisor && refCount > 0 && <SegRadio label={REFERRED_AR.filter} testid="xp-referred-filter" value={onlyRef}
        options={[[false, REFERRED_AR.all], [true, `${REFERRED_AR.filter} · ${refCount}`]]} onChange={(k) => { setOnlyRef(k); setOpen(null); openFocus(null); }} />}
      {/* الإجراءات الجماعية على مبادرات مشاركيه (المرحلة 5): بعد البنود لا قبلها (تقييم التجربة 2026-12-14)، ويبقى ولو فرغ الطابور */}
      {nothing && !onlyRef
        ? <>{ghostRow && <ul className="xpp-q">{ghostRow}</ul>}{msg && <RowMsg m={msg} />}{!small && <p className="xpp-clear" role="status" data-testid="xp-clear">{cohort ? (cohort.startsWith('org:') ? XP_SCOPE_AR.emptyOrg : XP_SCOPE_AR.empty) : XP_QUEUE_AR.allDoneHint}</p>}{bulk}</>
        : <>
          {/* «قرارات تنتظرك»: طابور واحد بالمتأخر أولًا، بحث وشرائح، و25 صفًّا ثم «اعرض المزيد» */}
          <div className="xpp-sub" aria-labelledby="xp-decisions" hidden={queueHidden} style={queueHidden ? { display: 'none' } : undefined} data-testid="xp-decisions-sub">
            <div className="xpp-sub-head">
              <h2 className="as-h3" id="xp-decisions">{XP_QUEUE_AR.decisions} <span className={`xpp-count${tally.decisions ? '' : ' quiet'}`}><bdi>{tally.decisions}</bdi></span></h2>
            </div>
            {!phone && queue.length > 0 && !kind && <p className="small muted">{XP_QUEUE_AR.decisionsHint}</p>}
            {teamShown && <p className="small muted" data-testid="xp-team-read">{ITEM_KIND_AR.team.many}: {team.line}</p>}
            {capShown && <p className="small muted" data-testid="xp-team-cap">{capNote}</p>}
            {queue.length >= QUEUE_SEARCH_FROM && <div className="xpp-tools">
              <input className="input" type="search" aria-label={XP_QUEUE_AR.search} placeholder={XP_QUEUE_AR.search} value={qf.q} onChange={(e) => { setQf({ ...qf, q: e.target.value }); setLimit(QUEUE_PAGE); }} />
              {lateN > 0 && <button type="button" className="xpp-toggle" aria-pressed={qf.late} onClick={() => { setQf({ ...qf, late: !qf.late }); setLimit(QUEUE_PAGE); }}>{XP_QUEUE_AR.late} · <bdi>{lateN}</bdi></button>}
              <SegRadio label={XP_QUEUE_AR.order} testid="xp-queue-order" value={order} options={QUEUE_ORDERS.map((o) => [o, XP_QUEUE_AR.orders[o]])} onChange={changeOrder} />
            </div>}
            {capGates && queue.length > 0 && <p className="small muted" role="note" data-testid="xp-queue-cap">{capGates}</p>}
            {qf.q.trim() && serverMore && <p className="small muted" role="note">{XP_QUEUE_AR.searchLoaded(queue.length)}</p>}
            {box?.truncated && changeRows.length > 0 && <p className="small muted" role="note">{queueCutAr(box)}</p>}
            {noQueue ? null : !rows.length && !gone ? partialLine || <p className="muted small">{queue.length && (qf.q.trim() || qf.late) ? XP_QUEUE_AR.noMatch : XP_QUEUE_AR.emptyDecisions}</p>
              : <ul className="xpp-q" aria-labelledby="xp-decisions" data-testid="xp-queue">{listed}</ul>}
            {more.left > 0 && <button type="button" className="btn ghost sm xpp-more-btn" data-testid="xp-queue-more" disabled={moreBusy} aria-busy={moreBusy || undefined} onClick={showMore}>{moreBusy ? XP_QUEUE_AR.loading : XP_QUEUE_AR.more(more.page, more.left)}</button>}
            {msg?.key === 'more' && <RowMsg m={msg} />}
            {teamErr}
          </div>
          {parts.queue && bulk}
          {/* «للقراءة»: لا تحبس أحدًا. المبدّل وسطر القطع في رأس القسم، والمجموعات مطوية إلا أطولها انتظارًا */}
          {d.advisor && <Moved to={readAt}><PhoneRow id="reading" title={XP_QUEUE_AR.reading} titleId="xp-reading" value={tally.reading > 0 ? XP_QUEUE_AR.readingValue(tally.reading) : null} open={readOpen || readingNow} hidden={readingHidden} data-testid="xp-reading-row"><div className="xpp-sub" aria-labelledby="xp-reading" hidden={!parts.reading} style={parts.reading ? undefined : { display: 'none' }} data-testid="xp-reading-sub">
            <div className="xpp-sub-head">
              {!phone && <h2 className="as-h3" id="xp-reading">{XP_QUEUE_AR.reading} <span className="xpp-count quiet"><bdi>{tally.reading}</bdi></span></h2>}
              {groups.length > 0 && <SegRadio label={XP_QUEUE_AR.byLabel} value={by} options={[['participant', XP_QUEUE_AR.byParticipant], ['model', XP_QUEUE_AR.byModel]]}
                onChange={(k) => { setBy(k); openItem(null); replaceXpQuery({ read: k === 'model' ? 'model' : null }); }} />}
            </div>
            {!phone && groups.length > 0 && <p className="small muted">{XP_QUEUE_AR.readingHint}</p>}
            {!phone && capRead && groups.length > 0 && <p className="small muted" role="note">{capRead}</p>}
            {msg?.key?.startsWith('group:') && (by === 'model' || !groups.some((g) => `group:${g.id}` === msg.key) || readDone) && <RowMsg m={msg} />}
            {!groups.length && <p className="muted small">{XP_QUEUE_AR.emptyReading}</p>}
            {by === 'participant' && groups.map((g, gi) => (readDone === g.id
              ? <div key={g.id} className="row between xpp-gone" data-testid="read-done"><b><bdi>{g.name}</bdi></b><span className="chip ok">{XP_QUEUE_AR.done}</span></div>
              : <details key={g.id} className="xpp-group" data-xp-group={g.id} open={groupsOpen[g.id] ?? gi === 0} onToggle={(e) => { const o = e.currentTarget.open; setGroupsOpen((m) => (m[g.id] === o ? m : { ...m, [g.id]: o })); }}>
                <summary><span className="sh-avatar" aria-hidden="true">{initialsOf(g.name)}</span>
                  <span className="xpp-qmain"><b className="xpp-qname"><bdi>{g.name}</bdi>{g.test && <span className="chip"> {XP_QUEUE_AR.test}</span>}</b><Scope x={g.items[0]} was={g.org} /><span className="xpp-qsub">{XP_QUEUE_AR.lastAt} {fmt(g.last)}</span></span>
                  <span className="xpp-count quiet"><bdi>{g.items.length}</bdi></span></summary>
                <div className="xpp-group-body">
                  {msg?.key === `group:${g.id}` && <RowMsg m={msg} />}
                  <div className="xpp-group-acts"><button type="button" className="link small" disabled={busy || !!readDone} onClick={() => readAll(g)}>{XP_QUEUE_AR.readAll(g.items.length)}</button></div>
                  {g.items.map((x) => item(x))}
                </div>
              </details>))}
            {by === 'model' && models.map((m) => {
              const at = m.items.findIndex((x) => x.id === open);
              return (
                <div key={m.key} className="stack xpp-model" style={{ gap: 6 }}>
                  <h3>{m.title} <span className="xpp-count quiet"><bdi>{m.items.length}</bdi></span>{at >= 0 && <small className="muted" data-testid="xp-read-progress">{XP_QUEUE_AR.progress(at + 1, m.items.length)}</small>}</h3>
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
          </div></PhoneRow>
            {/* سطر القطع لا يُطوى: يقول إن القائمة ليست كاملة */}
            {phone && parts.reading && capRead && groups.length > 0 && <p className="small muted" role="note" data-testid="xp-reading-cap">{capRead}</p>}
          </Moved>}
        </>}
    </section>
  );
}

// مشاركو الخبير (المرحلة 9): دفعاته بصفته مستشارها، ومن أُسند إليه بطلب خدمة؛ لكلٍّ موجز وملف
// أقسام لا يغيّرها العمل في ملف مشارك (CARRIED) تُركَّب بعد الرجوع من آخر قراءة لها من الخادم ما دام عمر القراءة دون CARRY_MS.
// الأقران خارجها لأن ملف المشارك يحسم إجاباتهم (PeerPending)، والورش لأن ورقتها ورمزها يتبدلان بالوقت
const CARRY_MS = 5 * 60e3;
const CARRIED = ['second', 'panel_calls', 'panel_items'];
const MINE_PAGE = 12;
// show360: مفتاح 360 من لوحة الخبير (features)؛ مطفأ فلا بطاقة 360 ولا طلب لها
// onQueue: صندوق الخبير (expertQueue) يعود مع كل قراءة للقائمة، فيُحدَّث به عداد رأس اللوحة بعد الإجراء بلا طلب ثانٍ
// آخر قائمة ناجحة تبقى معروضة بسطر وزر حين يتعذّر التحديث (rosterState، N2)
// follow(same): «تحتاج متابعتك» على الهاتف، بين ما ينتظر الاعتماد والقائمة
function MyParticipants({ onOpen, initial, f360, show360 = false, rev = 0, onQueue, onFail = null, onDecided = null, follow = null }) {
  const phone = usePhone();
  const [view, setView] = useState(() => (initial ? rosterState(null, initial) : { d: null, stale: null }));
  const d = view.d;
  const load = () => readWithRetry(() => xpCall('xp.participants')).then((r) => { setView((v) => rosterState(v.d, r)); if (r?.success && r.queue) onQueue?.(r.queue); onFail?.(canRetry(r)); });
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
  const [filterOn, setFilterOn] = useState(false);
  // المتابعة من صندوق اللوحة، فلا تنتظر القائمة
  if (!d) return <><SectionSkeleton label="جارٍ تحميل مشاركيك" rows={4} /><React.Fragment key="follow">{follow?.({})}</React.Fragment></>;
  const facets = rosterFacets(d?.items || []);
  const faceted = !!(facet.country || facet.employer || facet.by);
  const canFacet = facets.countries.length > 0 || facets.employers.length > 0;
  // على الهاتف: ما اختير في «تصفية» يُقال على زرها وهي مطوية
  const picked = [facets.countries.find((c) => c.key === facet.country)?.label, facet.employer, facet.by && GROUP_BY_AR[facet.by]].filter(Boolean).join('، ');
  // قائمة قُطعت عند حدها لا يُقال عمّن خارجها شيء
  const same = phone && !d.truncated ? sharedScope(d.items || []) : {};
  const rows = filterRoster(sorted, facet).filter((x) => (!onlyNeeds || x.needs > 0) && (!term || String(x.name).includes(term) || String(x.org || '').includes(term) || String(x.employer || '').includes(term)));
  const shown = all || term || onlyNeeds || faceted ? rows : rows.slice(0, MINE_PAGE);
  return (
    <>
    {phone && same.line && <p className="muted xp-same" data-testid="xp-same">{same.line}</p>}
    {/* عنوان واحد لما ينتظر الاعتماد، يظهر حين يكون تحته صف (xp-stage.css) */}
    {phone && <h2 className="xp-wait-h">{XP_PEOPLE_AR.await}</h2>}
    <RatersAwaiting items={d?.raters_pending} onDecide={decide} row={PhoneRow} phone={phone} />
    {show360 && <Advisor360 initial={f360} onDecided={onDecided} />}
    <React.Fragment key="follow">{follow?.(same)}</React.Fragment>
    <section className="card stack" aria-labelledby="xp-mine">
      <h2 className="as-h3" id="xp-mine">{XP_VIEW_AR.roster}{d?.items?.length ? <small className="muted"> · {d.total ?? d.items.length}{d.tests ? ` (و${countAr(d.tests, 'حساب اختبار واحد', 'حسابا اختبار', 'حسابات اختبار', 'حساب اختبار')})` : ''}</small> : null}</h2>
      {/* القائمة تُقطع عند حدها بعد ترتيبها بالعمل المعلق (pickRoster): السطر يقول كم ظهر ومن أولًا */}
      {d?.truncated && <p className="small muted" role="note">{rosterLineAr(d)}</p>}
      {view.stale && <RetryLine res={{ ...view.stale, message: XP_STALE_AR.line, code: 'busy' }} onRetry={load} />}
      {/* رد ناجح بلا items (خادم أقدم أو رد ناقص) يُعامل قائمة فارغة: لا يُسقط القسم كله ومعه ما فوقه (نتيجة الإجراء الجماعي بعد onChanged) */}
      {!d ? <p className="muted small">جارٍ التحميل…</p> : !d.success ? <RetryLine res={d} onRetry={load} /> : !d.items?.length ? <p className="muted small">لا مشاركين مسندين إليك الآن. حين تصير مستشارًا لدفعة أو يُقبل طلب خدمة لك يظهرون هنا.</p>
        : (
          <>
            {(d.items.length > MINE_PAGE || (phone && canFacet)) && (
              <div className="row wrap xpp-find">
                {d.items.length > MINE_PAGE && <><input className="input" type="search" aria-label="ابحث في مشاركيك" placeholder="ابحث بالاسم أو الجهة" value={q} onChange={(e) => setQ(e.target.value)} />
                <button className={`btn sm${onlyNeeds ? '' : ' ghost'}`} aria-pressed={onlyNeeds} onClick={() => setOnlyNeeds(!onlyNeeds)}>{phone ? XP_PEOPLE_AR.waiting(waiting) : <>بانتظارك (<bdi>{participantsAr(waiting)}</bdi>)</>}</button></>}
                {phone && canFacet && <button type="button" className="xpp-fbtn" aria-expanded={filterOn} onClick={() => setFilterOn(!filterOn)} data-testid="xp-people-filter">{picked ? XP_PEOPLE_AR.filtered(picked) : XP_PEOPLE_AR.filter}</button>}
              </div>
            )}
            {canFacet && (!phone || filterOn) && <RosterFacets facets={facets} value={facet} onChange={setFacet} />}
            {!rows.length && <p className="muted small">لا أحد بهذا البحث.</p>}
            <div className="xpp-wall">{groupRoster(shown, facet.by).map((x) => x.head ? <p key={`g:${x.key}`} className="xpp-group" role="heading" aria-level={3}><b>{x.label}</b> <small className="muted">· {x.n}</small></p> : phone ? <PersonRow key={x.id} x={x} same={same} onOpen={onOpen} /> : (
          <div key={x.id} className={`xpp-person${x.stuck_days > 0 ? ' is-late' : x.needs > 0 ? ' is-needs' : ''}`}>
            <div className="row between"><b className="xpp-who">{x.name}{x.is_test && <span className="chip"> حساب اختبار</span>}</b>
              <span className="row">{x.needs > 0 && <span className="chip warn">{countAr(x.needs, 'إجراء واحد', 'إجراءان', 'إجراءات', 'إجراءً')} بانتظارك</span>}{x.sprint_review && <span className="chip">راجع عدد رحلته</span>}{x.stuck_days > 0 && <span className="chip bad" title={x.stuck_title ? `عالق في «${x.stuck_title}»` : undefined}>عالق {daysObjAr(x.stuck_days)}</span>}
                <button className="btn ghost sm" onClick={() => onOpen(x.id)}>افتح الملف</button></span></div>
            <small className="muted">{x.degraded ? [x.advisor ? ROLE_AR.advisorSelf : x.role_ar, XP_STALE_AR.row].filter(Boolean).join(' · ')
              : [orgLabel(x), x.cohort ? cohortAr(x.cohort) : null, x.advisor ? ROLE_AR.advisorSelf : x.role_ar, x.level_ar ? `${x.level_ar}${x.approved ? '' : ' (مبدئي)'}` : x.level_hidden ? `مستواه ${LEVEL_HIDDEN_AR}` : 'بلا قياس بعد', x.stage ? (x.sprint ? `${x.sprint.unit} ${x.sprint.n}${x.sprint.of ? ` من ${x.sprint.of}` : ''}: ${x.stage}` : `المرحلة: ${x.stage}`) : null, x.progress != null ? fmtPct(x.progress) : null, x.continuous != null ? `${TERM_AR.continuous} ${fmtPct(x.continuous)}` : null].filter(Boolean).join(' · ')}</small>
          </div>
            ))}</div>
            {shown.length < rows.length && <button className="btn ghost sm" onClick={() => setAll(true)}>اعرض الكل ({rows.length})</button>}
          </>
        )}
    </section>
    {d?.success && countedIn(d.items).length > 0 && <PhoneRow id="map" title={XP_PEOPLE_AR.map} titleId="xp-map" value={participantsAr(countedIn(d.items).length)}><CohortMap items={d.items} onOpen={onOpen} head={!phone} /></PhoneRow>}
    {/* مستشار الدفعة (مسؤولها، تصور 2026-12-01، المرحلة 4): كشف دفعاته بالمستوى والحالة وحدهما من المصدّر الموحد، والخادم يحصر ويسجل */}
    {d?.success && d.cohorts?.length > 0 && <div className={phone ? 'xpp-bar' : 'row'}><ParticipantsDownload call={(b) => xpCall('xp.participants-export', b)} title="كشف دفعتك" file="Cohort"
      label={phone ? XP_PEOPLE_AR.roster : 'تنزيل كشف الدفعة'} className={phone ? 'link' : undefined} groups={['identity', 'levels', 'status', ...(d.cohorts.some((c) => c.initiatives) ? ['initiative'] : [])]} cohorts={d.cohorts}
      who={{ kind: 'advisor', initiatives: d.cohorts.some((c) => c.initiatives) }} scopeAll="دفعاتك" /></div>}
    {phone && d?.items?.length > 0 && <PlainRow id="people-defs" title={XP_PEOPLE_AR.help}><dl className="xi-defs">{XP_PEOPLE_AR.defs.map(([k, t]) => <div key={k}><dt>{k}</dt><dd>{t}</dd></div>)}</dl></PlainRow>}
    </>
  );
}

// صف المشارك على الهاتف: اسمه وما يستدعي النظر فيه، وسطر بمرحلته، والصف كله يفتح ملفه
function PersonRow({ x, same, onOpen }) {
  return (
    <div className={`xpp-person${x.stuck_days > 0 ? ' is-late' : x.needs > 0 ? ' is-needs' : ''}`}>
      <div className="xp-pline"><button type="button" className="xp-pname" onClick={() => onOpen(x.id)}>{x.name}</button>
        {x.is_test && <span className="chip">حساب اختبار</span>}
        {x.needs > 0 && <span className="chip warn">{countAr(x.needs, 'إجراء واحد', 'إجراءان', 'إجراءات', 'إجراءً')} بانتظارك</span>}
        {x.sprint_review && <span className="chip">راجع عدد رحلته</span>}
        {x.stuck_days > 0 && <span className="chip bad">عالق {daysObjAr(x.stuck_days)}</span>}</div>
      <small className="muted">{x.degraded ? [same.role ? '' : x.advisor ? ROLE_AR.advisorSelf : x.role_ar, XP_STALE_AR.row].filter(Boolean).join('، ') : personLine(x, same)}</small>
    </div>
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
// onRule: قاعدة الإشراف في دفعاته، تُقال على الهاتف في «ما معنى الأرقام؟» لا تحت العنوان
const peerRule = (d) => (d?.success && d.advisor ? `${(d.cohorts || []).map((c) => `${c.name}: ${c.supervision_ar}`).join(' · ')}. ما تؤكّده يُحسب لصاحبه في التقييم المستمر، وما تصحّحه يُحسب جزئيًا بملاحظتك.` : '');
function PeerQueue({ initial, rev = 0, onChanged, onCount = null, onFail = null, onRule = null, cohort = '' }) {
  const phone = usePhone();
  const [d, setD] = useState(initial ?? null);
  useEffect(() => { onRule?.(peerRule(d)); }, [d]);
  useEffect(() => { if (!d) return; onCount?.(d?.success && d.advisor ? peerQueueView(d.items).shown : []); onFail?.(canRetry(d)); }, [d]);
  const [note, setNote] = useState({});
  const [reply, setReply] = useState({});
  // على الهاتف: حقل التصحيح بعد «صحّح»، وإجابة الخبير وإغلاق الطلب بضغطة. الطي يخفي ولا يمحو ما كُتب،
  // وما كُتب والجهاز بالعرض يبقى حقله ظاهرًا حين يدور
  const [fixing, setFixing] = useState({});
  const [own, setOwn] = useState({});
  const [back, setBack] = useState(null);
  const [busy, setBusy] = useState(false);
  // نتيجة الفعل في بطاقة طلبها: { rid, at, text, err }، ومن خرج من القائمة تبقى نتيجته في مكانه
  const [done, setDone] = useState(null);
  const load = () => readWithRetry(() => xpCall('xp.peer-list')).then(setD);
  useEffect(() => { if (!initial || rev) load(); }, [rev]);
  if (canRetry(d)) return <SectionRetry title="طلبات الأقران" res={d} onRetry={load} />;
  if (!d?.success || !d.advisor) return null;
  const act = async (rid, action, body, ok) => {
    const at = open.findIndex((x) => x.id === rid);
    setBusy(true); setDone(null);
    const r = await xpCall(action, body);
    setBusy(false);
    // الفشل لا يحدّث شيئًا: الرسالة في بطاقته والقائمة كما هي
    if (!r.success) { setDone({ rid, at, text: r.message, err: true }); return; }
    setDone({ rid, at, text: ok }); setD(r); onChanged?.();
  };
  // القائمة والعدّاد من مصدر واحد (peerQueueView، N11): المؤكَّد الذي بقيت فيه إجابة تنتظرك يبقى معروضًا
  const { shown: open, pending } = peerQueueView(d.items.filter((x) => inCohort(x, cohort)));
  if ((cohort || phone) && !open.length && !done) return null;
  return (
    <section className="card stack" aria-labelledby="xp-peer">
      <h2 className="as-h3" id="xp-peer">{XP_INBOX_AR.kind.peer} {pending > 0 && <small className="muted" data-testid="xp-peer-pending">· {peerPendingAr(pending)}</small>}</h2>
      {!phone && <p className="small muted">{peerRule(d)}</p>}
      {!open.length && <p className="muted small">لا طلبات مفتوحة الآن.</p>}
      {done && !open.some((x) => x.id === done.rid) && <RowMsg m={done} />}
      {open.map((r) => (
        <div key={r.id} className="xpp-torate" data-inbox-key={`peer::${r.id}`}>
          <div><b>{r.author}</b> <small className="muted">· {scopeLine(r, '', r.cohort)} · {r.source_ar} ← {r.target_team_ar} · {fmt(r.at)}</small><p className="small">«{r.text}»</p></div>
          {r.answers.filter((a) => a.status !== 'hidden').map((a) => {
            const fix = !phone || !!fixing[a.id];
            const short = (note[a.id] || '').trim().length < 10;
            // ملاحظة في حقل مطوي لا تُرسل مع «أكّد» و«أخفِ» دون أن يراها
            const said = fix ? note[a.id] || '' : '';
            return (
            <div key={a.id} className="xf-answer"><span><b>{a.author}</b>: «{a.text}» <small className="muted">{a.status_ar}</small></span>
              {a.status === 'pending' && <span className="row xp-pact">
                {fix && <input className="input" aria-label="ملاحظة التصحيح" placeholder="ملاحظة (إلزامية للتصحيح)" value={note[a.id] || ''} onChange={(e) => { setNote({ ...note, [a.id]: e.target.value }); setFixing({ ...fixing, [a.id]: true }); }} autoFocus={phone} />}
                {phone && fix && <DisabledWhy why={short ? XP_WHY_AR.fix : null} text={XP_WHY_AR.fix} id={`fwhy-${a.id}`}><button className="btn sm" disabled={busy || short} onClick={() => act(r.id, 'xp.peer-review', { answer_id: a.id, status: 'corrected', note: note[a.id] }, 'صُحّحت الإجابة بملاحظتك.')}>{XP_PEER_AR.sendFix}</button></DisabledWhy>}
                <button className="btn sm" disabled={busy} onClick={() => act(r.id, 'xp.peer-review', { answer_id: a.id, status: 'confirmed', note: said }, 'أُكّدت الإجابة ونُسبت لصاحبها.')}>أكّد</button>
                {phone ? <button type="button" className="btn ghost sm" aria-expanded={fix} disabled={busy} onClick={() => setFixing({ ...fixing, [a.id]: !fix })}>{fix ? 'إلغاء' : 'صحّح'}</button>
                  : <DisabledWhy why={short ? XP_WHY_AR.fix : null} text={XP_WHY_AR.fix} id={`fwhy-${a.id}`}><button className="btn ghost sm" disabled={busy || short} onClick={() => act(r.id, 'xp.peer-review', { answer_id: a.id, status: 'corrected', note: note[a.id] }, 'صُحّحت الإجابة بملاحظتك.')}>صحّح</button></DisabledWhy>}
                <button className="link small" disabled={busy} onClick={() => act(r.id, 'xp.peer-review', { answer_id: a.id, status: 'hidden', note: said }, 'أُخفيت الإجابة.')}>أخفِ</button>
              </span>}
            </div>
            );
          })}
          {phone && !own[r.id] && <div className="row xp-pact">{r.answers.some((a) => a.status === 'pending')
            ? <button type="button" ref={back === r.id ? focusOnce : undefined} className="link small" onClick={() => setOwn({ ...own, [r.id]: true })}>{XP_PEER_AR.own}</button>
            : <><button type="button" ref={back === r.id ? focusOnce : undefined} className="btn sm" onClick={() => setOwn({ ...own, [r.id]: true })}>أجب</button>
              <button className="link small" disabled={busy} onClick={() => act(r.id, 'xp.peer-close', { request_id: r.id }, 'أُغلق الطلب.')}>أغلق</button></>}</div>}
          {(!phone || own[r.id]) && <div className="row">
            <textarea className="input" rows={2} maxLength={2000} aria-label="إجابتك" placeholder="إجابتك أنت (تُؤكَّد فورًا)" value={reply[r.id] || ''} onChange={(e) => { setReply({ ...reply, [r.id]: e.target.value }); setOwn({ ...own, [r.id]: true }); }} autoFocus={phone} />
            <DisabledWhy why={(reply[r.id] || '').trim().length < 10 ? XP_WHY_AR.reply : null} text={XP_WHY_AR.reply} id={`rwhy-${r.id}`}><button className="btn sm" disabled={busy || (reply[r.id] || '').trim().length < 10} onClick={() => act(r.id, 'xp.peer-answer', { request_id: r.id, text: reply[r.id] }, 'أُرسلت إجابتك وأُبلغ صاحب الطلب.')}>أجب</button></DisabledWhy>
            <button className="link small" disabled={busy} onClick={() => act(r.id, 'xp.peer-close', { request_id: r.id }, 'أُغلق الطلب.')}>أغلق</button>
            {phone && <button type="button" className="link small" onClick={() => { setOwn({ ...own, [r.id]: false }); setBack(r.id); }}>إلغاء</button>}
          </div>}
          {done?.rid === r.id && <RowMsg m={done} />}
        </div>
      ))}
    </section>
  );
}

// «تكليفاتك» (تصور ربط الخبراء بالجهة، المرحلة 2): كل دفعة كُلّف فيها، بجهتها ومدتها وما يحمله فيها وأعداد من يخدمهم.
// أعداد لا أسماء: أسماء مشاركيه في «مشاركوك» من مصدر صلاحيتها. والمغلقة لا تُعرض
function MyAssignments({ list }) {
  const phone = usePhone();
  if (!Array.isArray(list)) return list?.message ? <section className="card stack"><h2 className="as-h3">{XP_VIEW_AR.assignments}</h2><p className="small muted" role="alert">{list.message}</p></section> : null;
  const live = list.filter((a) => a.status !== 'closed');
  if (!live.length) return null;
  return (
    <PhoneRow id="assign" title={XP_VIEW_AR.assignments} titleId="xp-assign" value={XP_DAY_AR.assignments(live.length)}>
    <section className="card stack" aria-labelledby="xp-assign">
      {!phone && <h2 className="as-h3" id="xp-assign">{XP_VIEW_AR.assignments} <small className="muted">· <bdi>{live.length}</bdi></small></h2>}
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
    </PhoneRow>
  );
}

// القاعة من البوابة (المرحلة 9): دفعات المستشار وحدها، بالمكوّن المشترك مع اللوحة
const hallCall = (key, body) => xpCall(HALL_ACTION[key], body);
// القاعة في «الجلسات والحضور» سطر حالها وبابها: تُقاد من غرفتها (HallRoom.jsx)، وتُعرض من شاشتها المستقلة (HallDisplay.jsx).
// onLive: قاعة قائمة لدفعته (hallActive في xp-today.js)، فتتقدم في «الجلسات والحضور» ويقول شريط العروض إن فيه عملًا اليوم
// liveId: دفعته ذات القاعة القائمة من حمولة اللوحة (d.hall_live)، فتُختار عند الفتح بدل أولى دفعاته
const HALL_LINE_MS = 15000;
function ExpertHall({ cohorts, onLive = null, liveId = null, onOpen }) {
  const [cid, setCid] = useState(() => (cohorts.some((c) => c.id === liveId) ? liveId : cohorts[0]?.id || ''));
  const [r, setR] = useState(null);
  const live = React.useRef(onLive);
  live.current = onLive;
  useEffect(() => {
    if (!cid) return undefined;
    let on = true;
    setR(null);
    const read = () => hallCall('state', { cohort_id: cid }).then((x) => {
      if (!on) return;
      if (hallActive(x)) live.current?.();
      // إخفاق عابر بعد قراءة نجحت لا يمحو ما يُعرض
      setR((was) => (x.success || !was?.success ? x : was));
    });
    read();
    const t = setInterval(() => { if (!document.hidden) read(); }, HALL_LINE_MS);
    return () => { on = false; clearInterval(t); };
  }, [cid]);
  if (!cohorts.length) return null;
  const open = hallActive(r), can = r?.can_control !== false;
  return (
    <section className="card stack" aria-labelledby="xp-hall">
      <h2 className="as-h3" id="xp-hall">القاعة الحية</h2>
      {cohorts.length > 1 && <select className="input" aria-label="الدفعة" value={cid} onChange={(e) => setCid(e.target.value)}>{cohorts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}
      {!r ? <SectionSkeleton rows={1} /> : !r.success ? <p className="alert err small" role="alert">{r.message}</p> : <>
        <p className="muted">{open ? XP_HALL_AR.running(HALL_STAGE_AR[r.session.stage] || '') : XP_HALL_AR.none}{!can && ` ${XP_HALL_AR.noControl}`}</p>
        {(open || can) && <div className="row wrap">
          <button type="button" className={open ? 'btn gold' : 'btn ghost'} onClick={() => onOpen(cid)}>{!open ? XP_HALL_AR.open : can ? XP_HALL_AR.enter : XP_HALL_AR.watch}</button>
          {open && <a className="link xp-hall-screen" href={xpScreenPath(cid)} target="_blank" rel="noopener">{XP_HALL_AR.screenOpen}</a>}
        </div>}
      </>}
    </section>
  );
}

// «الحضور» من البوابة: جلسات دفعاته، ولكل جلسة رمزها (W2، تصور الحضور 2026-11-18 ب5.5 البند 5) وورقة حضورها (تصور تشغيل الدفعة
// 2026-11-19، المرحلة 2، القرار 3). شاشة الرمز والورقة هما مكوّنا لوحة الإدارة نفساهما (shared/ui/PresenterQr.jsx وAttendanceSheet.jsx).
// الخادم يتحقق أنه المكلف بدفعة الجلسة وأن الورقة في نافذتها، والقائمة لا تُظهر إلا ما له: qr للرمز وsheet للورقة.
// خادم أقدم لا يرسل العلامتين: تُعامل الجلسة كما كانت (رمز بلا ورقة).
// initial: من طلب اللوحة المجمّع (preload.workshops)، فلا طلب ثانٍ. ويُطلب وحده إن غاب (اللوحة الخفيفة)
// onLive: يوم جلسة (sessionLive في xp-today.js)، فيقول شريط العروض و«صندوقك» إن في اليوم جلسة
// على الهاتف: «اليوم» أولًا، والذهبي لرمز أول ورشة فيه (gold، وبلا قاعة قائمة)، وما سواها صف يُفتح بأزراره. onRead: عدد جلساته، و-1 إن تعذّرت
const attendRule = (sheet) => `اعرض الرمز على شاشة القاعة: يمسحه المشاركون أو يكتبون الأرقام الستة تحته، وترى من حضر ومن لم يحضر.${sheet ? ' ومن تعذّر عليه الرمز تسجّله أنت من ورقة الحضور، بسبب مكتوب.' : ''}`;
function ExpertAttendance({ initial, onLive = null, gold = true, onRead = null }) {
  const phone = usePhone();
  const [d, setD] = useState(initial ?? null);
  const [qr, setQr] = useState(null);
  const [sheet, setSheet] = useState(null);
  useEffect(() => { if (initial === undefined) xpCall('xp.workshops').then(setD); else setD(initial); }, [initial]);
  useEffect(() => { if (d?.success && Array.isArray(d.sessions) && d.sessions.some((s) => sessionLive(s))) onLive?.(); }, [d]);
  useEffect(() => { if (d) onRead?.(d.success && Array.isArray(d.sessions) ? { n: d.sessions.length, sheet: d.sessions.some((s) => s.sheet) } : { n: -1 }); }, [d]);
  const loadQr = useCallback(() => xpCall('xp.workshop-qr', { id: qr }), [qr]);
  const loadPeople = useCallback(() => xpCall('xp.workshop-attendance', { id: qr }), [qr]);
  const loadSheet = useCallback(() => xpCall('xp.workshop-attendance', { id: sheet?.id }), [sheet]);
  const saveSheet = useCallback((body) => xpCall('xp.workshop-mark-bulk', body), []);
  if (!d?.success || !Array.isArray(d.sessions) || !d.sessions.length) return null;
  const anySheet = d.sessions.some((s) => s.sheet);
  const now = Date.now();
  const today = phone ? d.sessions.filter((s) => isToday(s, now)) : d.sessions;
  // القادم أولًا بالأقرب، ثم ما مضى وورقته مفتوحة
  const past = (s) => Date.parse(s.starts_at) < now;
  const rest = phone ? d.sessions.filter((s) => !today.includes(s)).sort((a, b) => past(a) - past(b) || (past(a) ? -1 : 1) * (Date.parse(a.starts_at) - Date.parse(b.starts_at))) : [];
  const lead = phone && gold ? today.find((s) => s.qr !== false && !(Date.parse(s.ends_at) <= now)) : null;
  // دفعتان في القائمة: الدفعة مع اليوم، فلا يتشابه سطران
  const many = new Set(d.sessions.map((s) => s.cohort || '')).size > 1;
  const item = (s, bare = false) => (
        <article key={s.id} className="xpp-attend">
          <div className="grow">{!bare && <b>{s.title}</b>}{s.mine && <span className="chip ok xpp-attend-mine">أنت مدربها</span>}{s.optional && <span className="chip opt" data-testid="session-optional" title="اختيارية: يُسجَّل حضورها ولا تُحسب في تقدم المشاركين">اختيارية</span>}
            <small className="muted">{[s.cohort, when(s.starts_at), s.location, s.trainer ? `مع ${s.trainer}` : ''].filter(Boolean).join(' · ')}</small></div>
          {/* الزر دائمًا: open من تحميل البوابة وحده لا يتجدد، وشاشة الرمز تسأل الخادم كل نافذة فتنتقل إلى الرمز وحدها حين يُفتح */}
          <div className="xpp-attend-go">
            {s.qr !== false && <button type="button" className={`btn sm${s === lead ? ' gold' : ''}`} onClick={() => setQr(s.id)}>اعرض رمز الحضور</button>}
            {s.sheet && <button type="button" className={`btn sm${s.qr !== false ? ' ghost' : ''}`} onClick={() => setSheet(s)}>ورقة الحضور</button>}
            {s.qr !== false && !s.open && <small className="muted">يظهر الرمز قبل البدء بساعة، ويمكنك فتح الشاشة الآن</small>}
          </div>
        </article>
  );
  return (
    <section className="card stack" aria-labelledby="xp-attend">
      <h2 className="as-h3" id="xp-attend">{phone ? (today.length ? XP_DAY_AR.today : XP_DAY_AR.next) : anySheet ? 'الحضور' : 'رمز الحضور'}</h2>
      {!phone && <p className="small muted">{attendRule(anySheet)}</p>}
      {today.length > 0 && <div className="xpp-attend-list">{today.map((s) => item(s))}</div>}
      {rest.length > 0 && <div>{today.length > 0 && <h3 className="xp-sub">{XP_DAY_AR.others}</h3>}
        {rest.map((s) => <PlainRow key={s.id} title={s.title} value={[many && s.cohort, dayShort(s.starts_at)].filter(Boolean).join('، ')} h={3}>{item(s, true)}</PlainRow>)}</div>}
      {qr && <Guard key={`qr${qr}`} title="رمز الحضور"><React.Suspense fallback={null}><PresenterQr loadQr={loadQr} loadPeople={loadPeople} onClose={() => setQr(null)} whenText={(x) => (x.starts_at ? when(x.starts_at) : '')}
        onManual={d.sessions.find((s) => s.id === qr)?.sheet ? () => { setSheet(d.sessions.find((s) => s.id === qr)); setQr(null); } : null} /></React.Suspense></Guard>}
      {sheet && <Guard key={`sheet${sheet.id}`} title="ورقة الحضور"><React.Suspense fallback={null}><AttendanceSheet sessionId={sheet.id} load={loadSheet} save={saveSheet} role="trainer" title={sheet.title}
        sub={[sheet.cohort, when(sheet.starts_at)].filter(Boolean).join(' · ')} onClose={() => setSheet(null)} /></React.Suspense></Guard>}
    </section>
  );
}

// ── جلساته الجماعية (تصور تشغيل الدفعة 2026-11-19، المرحلة 5) ──
// صف واحد لكل جلسة بعدد مدعويها، لا صف لكل مدعو. الأسماء في ورقة الحضور وحدها (xp.coaching-group: بلا بريد ولا جوال)، ومنها
// يسجّل من حضر ومن لم يحضر في حفظ واحد. الخادم يحصرها في جلساته هو (coaching-groups.ts: assignedGroup)
const groupWhereAr = (g) => (g.mode === 'in_person' ? g.location || 'حضوري' : 'عن بعد');
const groupsShown = (groups) => (Array.isArray(groups) ? groups : []).filter((g) => !g.ended || g.sheet || g.awaiting);
function ExpertGroups({ groups, onChanged }) {
  const phone = usePhone();
  const [sheet, setSheet] = useState(null);
  const load = useCallback(() => xpCall('xp.coaching-group', { id: sheet?.id }), [sheet]);
  const save = useCallback((body) => xpCall('xp.coaching-group-mark', { id: sheet?.id, ...body }), [sheet]);
  // ما يعمل عليه الآن: القادمة، وما تُفتح ورقته، وما ينتظر تأكيده. الأقدم يبقى في شهادة الساعات وحدها
  const shown = groupsShown(groups);
  // ما فُتح لأن فيه ما ينتظر لا ينطوي تحت يده بعد أن يحفظ الحضور
  const due = React.useRef(false);
  due.current ||= shown.some((g) => g.awaiting || isToday(g));
  if (!shown.length) return null;
  return (
    // مفتوح على الهاتف حين فيه ما ينتظر: جلسة اليوم، أو حضور لم يُسجَّل
    <PhoneRow id="groups" title="جلساتك الجماعية" titleId="xp-groups" value={XP_DAY_AR.groups(shown.length)} open={due.current}>
    <section className="card stack" aria-labelledby="xp-groups" data-testid="xp-groups">
      {!phone && <h2 className="as-h3" id="xp-groups">جلساتك الجماعية</h2>}
      <p className="small muted">جلسة واحدة لعدة مشاركين. بعد الجلسة سجّل من حضر ومن لم يحضر من ورقتها.</p>
      <div className="xpp-attend-list">{shown.map((g) => (
        <article key={g.id} className="xpp-attend">
          <div className="grow"><b>{g.title}</b>{g.awaiting && <span className="chip warn xpp-attend-mine" style={{ justifySelf: 'start', width: 'fit-content' }}>تنتظر تأكيد الحضور</span>}
            <small className="muted">{[(g.orgs || []).join('، '), g.cohort, when(g.starts_at), groupWhereAr(g), countAr(g.count, 'مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركًا'),
              g.attended ? `حضر ${g.attended}` : '', g.no_show ? `لم يحضر ${g.no_show}` : ''].filter(Boolean).join(' · ')}</small></div>
          <div className="xpp-attend-go">
            {g.join_url && <a className="btn sm ghost" href={g.join_url} target="_blank" rel="noopener noreferrer">رابط الجلسة</a>}
            <button type="button" className={`btn sm${g.awaiting ? '' : ' ghost'}`} onClick={() => setSheet(g)}>{g.sheet ? 'ورقة الحضور' : 'المدعوون'}</button>
          </div>
        </article>
      ))}</div>
      {sheet && <Guard key={`gsheet${sheet.id}`} title="ورقة الحضور"><React.Suspense fallback={null}><GroupSessionSheet load={load} save={save} role="expert" title={sheet.title}
        sub={[(sheet.orgs || []).join('، '), sheet.cohort, when(sheet.starts_at), groupWhereAr(sheet)].filter(Boolean).join(' · ')} onClose={(changed) => { setSheet(null); if (changed) onChanged?.(); }} /></React.Suspense></Guard>}
    </section>
    </PhoneRow>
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
  const actions = (
    <HeaderActions>
      <DevicesButton send={xpCall} door="xp" />
      <HeaderIdentity name={e.full_name} />
      <AccountSwitch here="expert" doors={d.switch_to} doSwitch={(to) => xpCall('xp.switch', { to })} />
      <button type="button" className="btn sm xpp-head-btn logout" onClick={async () => { if (await askSignOut('expert')) onOut(); }}>خروج</button>
    </HeaderActions>
  );
  const sub = [e.title, committeesText(e.committees)].filter(Boolean).join('، ');
  // صفحته مكتبته: الكتاب الأم أولها، ومعه المبادرات المحلولة
  if (d.book_access) return <>{actions}<React.Suspense fallback={<DashboardSkeleton />}><XpLibrary who={e} service={false} book onBook={openBook} title={`أهلًا ${e.full_name}`} sub={sub} /></React.Suspense></>;
  return (
    <div className="page wide xpp">
      <section className="hero">
        <div className="stack">
          <p className="eyebrow">بوابة الخبراء</p>
          <h1>أهلًا {e.full_name}</h1>
          <p className="muted">{sub}</p>
        </div>
        {actions}
      </section>
      <section className="card stack"><p className="muted">{d.no_service
        ? 'لم تُحدَّد خدمتك في البرنامج بعد، فلا تكليفات لك الآن ولا كتاب. تواصل مع إدارة البرنامج.'
        : 'عضويتك في اللجنة غير فعّالة الآن، فالكتاب مغلق. تواصل مع إدارة البرنامج.'}</p></section>
    </div>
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
// تُغلق بـEscape (ويعود التركيز إلى زرها) وبالضغط خارجها. وحيث الترويسة نفسها قائمة (PHONE_MENU_QUERY) تُعرض بنودها فيها مباشرة،
// فلا قائمة داخل قائمة
function AccountMenu({ theme, onTheme, children }) {
  const ref = React.useRef(null);
  const flat = usePhone(PHONE_MENU_QUERY);
  useEffect(() => {
    const out = (ev) => { const el = ref.current; if (el?.open && !el.contains(ev.target)) el.open = false; };
    document.addEventListener('pointerdown', out);
    return () => document.removeEventListener('pointerdown', out);
  }, []);
  const esc = (ev) => { const el = ref.current; if (ev.key === 'Escape' && el?.open) { ev.stopPropagation(); el.open = false; el.querySelector('summary')?.focus(); } };
  const items = <><ThemeSwitch value={theme} onChange={onTheme} />{children}</>;
  if (flat) return <div className="xpp-acct xpp-acct-flat" role="group" aria-label={XP_ACCOUNT_AR.menu} data-testid="xp-account">{items}</div>;
  return (
    <details className="xpp-acct" ref={ref} onKeyDown={esc} data-testid="xp-account">
      <summary className="xpp-acct-btn">{XP_ACCOUNT_AR.menu}</summary>
      <div className="xpp-acct-pop" role="group" aria-label={XP_ACCOUNT_AR.menu}>{items}</div>
    </details>
  );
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

// تعريف الرقمين من مصدر أعداد الخبير الواحد (XP_COUNTS_AR والمهل من COUNT_KINDS)، مطويًا في سطر
const COUNT_DEFS = [['inbox', `${XP_DEFS_AR.inbox} ${XP_COUNTS_AR.blockingDef(COUNT_KINDS.model_gate.sla, COUNT_KINDS.capstone.sla)}`], ['reading', XP_COUNTS_AR.readingDef]];
const CountDefs = () => (
  <details className="xpp-defs small" data-testid="xp-defs">
    <summary>{XP_DEFS_AR.open}</summary>
    <dl>{COUNT_DEFS.map(([k, t]) => <React.Fragment key={k}><dt>{XP_TODAY_AR.tiles[k]}</dt><dd>{t}</dd></React.Fragment>)}</dl>
  </details>
);
const RATE_NOTE = 'تقييمك يساعد البرنامج في متابعة تقدّم القائد، ولا يدخل في درجته الرسمية ولا يراه.';
// على الهاتف مدخل واحد للشرح آخر الصفحة: تعريف الرقمين وما كان يُطبع تحت كل عنوان. more: [العنوان، شرحه] لما هو معروض
const PhoneDefs = ({ more }) => (
  <PlainRow id="defs" title={XP_DEFS_AR.open} data-testid="xp-defs">
    <dl className="xi-defs">{[...COUNT_DEFS.map(([k, t]) => [XP_TODAY_AR.tiles[k], k === 'reading' ? `${t} ${XP_QUEUE_AR.readingWhen}` : t]), ...more].map(([k, t]) => <div key={k}><dt>{k}</dt><dd>{t}</dd></div>)}</dl>
  </PlainRow>
);

// صندوق المشاركين (expertQueue) لـ«صندوقك» بلا قائمتهم: منه طلبات التعديل وتقييم المعيار. يُطلب حين لم تحمله اللوحة، وبعد كل
// كتابة تغيّره (rev). تعذّره يُبلَّغ الرأس فلا يُقال عدد ناقص
/** أقسام «صندوقك» التي يُنتظر ردها قبل الحكم بأن لا شيء ينتظر. والقرارات بعدّها (tally)، والصندوق بمصدره (mine) */
const BOX_PARTS = ['peers', 'bookq', 'second', 'panel', 'proofs'];

function QueueSource({ ready, rev = 0, onQueue, onFail }) {
  const skip = React.useRef(ready);
  useEffect(() => {
    if (skip.current) { skip.current = false; return undefined; }
    let on = true;
    readWithRetry(() => xpCall('xp.participants', { part: 'queue' })).then((r) => { if (!on) return; if (r?.success && r.queue) onQueue(r.queue); onFail(canRetry(r)); });
    return () => { on = false; };
  }, [rev]);
  return null;
}

// عنوان العرض (ما سوى «صندوقك»): يأخذ التركيز حين يُفتح العرض من الشريط، فيعرف قارئ الشاشة أين صار
function ViewHead({ title, focus }) {
  const h = React.useRef(null);
  useEffect(() => { if (focus) h.current?.focus({ preventScroll: true }); }, [title]);
  return <h1 className="as-h2 xpp-view-h" ref={h} tabIndex={-1}>{title}</h1>;
}

// هيكل اللوحة أثناء التحميل بدل دائرة في صفحة فارغة: يرى الخبير شكل ما سيأتي (البند 6.2)
// مهلة اللوحة الكاملة: محاولة واحدة، فمن ثقلت لوحته يراها خفيفة بعد ثوانٍ لا بعد أربعين
export const FULL_NET = Object.freeze({ timeout: 9_000, budget: 0 });
function DashboardSkeleton() {
  return (
    <div className="page wide xpp" aria-busy="true" aria-label="جارٍ تحميل بوابتك">
      <section className="xg is-strip" aria-hidden="true"><BigGem part={0} /><div className="xg-say"><div className="xg-words"><Skel h={16} w="30%" /><Skel h={64} w="70%" style={{ marginTop: 24 }} /></div><Skel h={64} w="85%" style={{ marginTop: 24 }} /></div></section>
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
function FirstSteps({ e, onGuide }) {
  const phone = usePhone();
  const profile = [e.bio, e.weekly_hours, (e.dimensions || []).length, (e.levels || []).length].every(Boolean);
  // [المفتاح، عنوان الخطوة، عنوان السطر وقيمته على الهاتف، نصها، ما بعده]
  const steps = [
    ['guide', 'اقرأ دليل الخبير', 'دليل الخبير', '', <>ما يصلك، وكيف تقرر، وما يراه القائد من قرارك. <button type="button" className="link" onClick={onGuide}>افتحه في المكتبة</button>.</>],
    ['profile', profile ? 'ملفك مكتمل' : 'أكمل ملفك', 'ملفك', profile ? 'مكتمل' : 'ينقصه شيء', <>نبذتك، والأبعاد والمستويات التي تخدمها، وساعاتك الأسبوعية المتاحة. منها يُرشَّح لك القادة.
      {!profile && <> ملفك معتمد فتعديله من الإدارة: <a className="link" href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('استكمال ملف خبير')}`}>راسلنا بما ينقصه</a>.</>}</>],
    ['wait', 'انتظر أول طلب', 'أول طلب', 'يصلك بالبريد وهنا', <>يصلك بالبريد ويظهر هنا تحت «{XP_INBOX_AR.offerTitle}»، ولك مهلة للقبول أو الاعتذار قبل أن يُعرض على خبير آخر.</>],
    ['after', 'بعد القبول', 'بعد القبول', 'يظهر في «مشاركوك»', <>يظهر القائد في «مشاركوك» بملفه ومرحلته. اقترح عليه موعد الجلسة من ملفه، فتُسجَّل في «الجلسات والحضور» حين تكون له جلسة توجيه مطلوبة مفتوحة. وتُحسب ساعاتك من الجلسات التي تؤكد انعقادها.</>],
  ];
  return (
    <section className="card stack" aria-labelledby="xp-first">
      <h2 className="as-h3" id="xp-first">بداية عملك في الشبكة</h2>
      {phone ? <div>{steps.map(([k, , row, value, body]) => <PlainRow key={k} id={k} h={3} title={row} value={value || null} open={k === 'profile' && !profile}><p>{body}</p></PlainRow>)}</div>
        : <ol className="xpp-steps">{steps.map(([k, title, , , body]) => <li key={k} className={k === 'profile' && profile ? 'done' : undefined}><b>{title}</b>: {body}</li>)}</ol>}
    </section>
  );
}

// عروض تُحمَّل أقسامها مع اللوحة في رحلة واحدة (PRELOAD_OF على الخادم)
const tabOf = () => { try { return new URLSearchParams(location.search).get('tab'); } catch { return null; } };
const LIST_VIEWS = ['inbox', 'people', 'sessions'];
// theme/onTheme: تفضيل المظهر من جذر البوابة (xp-theme.js)، والمبدّل في قائمة الحساب
function Dashboard({ onOut, theme = 'light', onTheme = () => {} }) {
  // الشاشة من العنوان (xp-route.js): /x/p/<مشارك> يفتح ملفه مباشرة، وزر الرجوع يعود إلى اللوحة بتصفيتها وموضعها
  const [view, setView] = useState(() => parseXpRoute(location.pathname, location.search).file);
  // صفحة قرار الوثيقة (/x/c/<مشارك>): رابط البريد يفتحها مباشرة، وزر الرجوع يعود إلى اللوحة كما يعود من الملف
  const [decide, setDecide] = useState(() => parseXpRoute(location.pathname, location.search).decide);
  // قرار البطاقة من رابطها (/x/g/<التسليم>): رابط البريد يفتحه مباشرة بعد الدخول، والخروج منه إلى اللوحة
  const [card, setCard] = useState(() => parseXpRoute(location.pathname, location.search).card);
  // قراءة إثبات المستوى (/x/l/<مشارك>)
  const [proof, setProof] = useState(() => parseXpRoute(location.pathname, location.search).proof || null);
  // سؤال من الكتاب (/x/q/<السؤال>)
  const [question, setQuestion] = useState(() => parseXpRoute(location.pathname, location.search).question || null);
  // غرفة تحكم القاعة (/x/h/<الدفعة>)
  const [room, setRoom] = useState(() => parseXpRoute(location.pathname, location.search).hall || null);
  // المكتبة (?tab=library): دليله ومهام المحكّم والمبادرات المحلولة، والكتاب الأم لأعضاء اللجان. صفحة فوق ما هو مفتوح كالرسائل
  const [lib, setLib] = useState(() => tabOf() === 'library');
  // العرض المفتوح (?view=، XP_VIEWS) وبند «الإشراف» (?item=): من العنوان، فالتحديث والرجوع والرابط المنسوخ يعيدونه كما كان.
  // والرابط القديم (?ref= أو بحث بلا view) يُكتب بعرضه عند الفتح
  const [place, setPlace] = useState(() => {
    const p = parseXpRoute(location.pathname, location.search);
    try { const u = xpUrl(location.pathname, location.search); if (u !== location.pathname + location.search) history.replaceState(history.state, '', u + location.hash); } catch { /* عنوان بلا تغيير */ }
    return { view: p.view, item: p.item };
  });
  // عرض فُتح بالنقر على الشريط يأخذ عنوانه التركيز، لا أول تحميل للصفحة
  const moved = React.useRef(false);
  const [scrollBack, setScrollBack] = useState(null);
  // قراءة إثبات مستوى بدأت ولم تُحفظ: سؤال قبل مغادرتها بزر الجهاز أو الرسائل أو المكتبة، ولا تُخزَّن على الجهاز
  const reading = React.useRef(null);
  const asking = React.useRef(false);
  const onReading = useCallback((dirty) => { reading.current = dirty ? { url: location.pathname + location.search, state: history.state } : null; }, []);
  const mayLeave = async () => {
    if (!reading.current) return true;
    if (asking.current) return false;
    asking.current = true;
    const ok = await askConfirm('في الصفحة قراءة لم تُحفظ. الخروج يتركها.', { ok: 'اخرج بلا حفظ', cancel: 'ابقَ', danger: true });
    asking.current = false;
    if (ok) reading.current = null;
    return ok;
  };
  // تراجع عن الخروج بعد «اخرج بلا حفظ»: القراءة ما زالت أمامه، فيعود السؤال عنها
  const signOut = async () => {
    const held = reading.current;
    if (!(await mayLeave())) return;
    if (await askSignOut('expert')) onOut(); else reading.current = held;
  };
  // زر الجهاز غيّر العنوان قبل السؤال: يُعاد مدخل القراءة، ثم يُرجع عنه إن اختار الخروج. ورجوع ثانٍ والسؤال مفتوح جوابه «ابقَ»
  const holdBack = () => {
    const at = reading.current;
    if (!at || at.url === location.pathname + location.search) return false;
    try { history.pushState(at.state, '', at.url); } catch { return false; }
    if (asking.current) dismissSheets(); else mayLeave().then((ok) => { if (ok) history.back(); });
    return true;
  };
  // مسار الصفحة المعروضة الآن، ولا شيء ما دامت الرسائل أو المكتبة أو الكتاب فوقها
  const pageRef = React.useRef(null);
  // بعد قبول طلب الخدمة (H11): خطوة «اقترح جلسة» للمشارك نفسه بدل نهاية مسدودة
  const [schedule, setSchedule] = useState(null);
  useEffect(() => {
    const on = () => {
      if (holdBack()) return;
      const { file, decide: dc, card: cd, proof: pf, question: qn, hall: hl, view: vw, item } = parseXpRoute(location.pathname, location.search);
      const page = file || dc || cd || pf || qn || hl;
      // عودة إلى قائمة (من ملف أو قرار أو عرض آخر): موضعها المحفوظ في مدخلها. وإلى صفحة: من أعلاها لا من عمق القائمة
      // وصفحة أُغلقت فوقها ورقتها (قرار الوثيقة على الهاتف): تبقى حيث هي
      if (page) { if (pageRef.current !== location.pathname) { try { window.scrollTo(0, 0); } catch { /* بيئة بلا تمرير */ } } } else if (spotRef.current !== (vw || 'inbox')) setScrollBack(history.state?.xpScroll ?? 0);
      setCard(cd); setView(file); setDecide(dc); setProof(pf || null); setQuestion(qn || null); setRoom(hl || null);
      setPlace({ view: vw, item });
      setMsgs(tabOf() === 'messages'); setLib(tabOf() === 'library');
      setBook((b) => (history.state?.xpBook ? true : b && false));
      const at = parseXpRoute(location.pathname, location.search);
      setInboxK(at.k); setCohortQ(scopeOfRoute(at));
    };
    window.addEventListener('popstate', on);
    // الموضع تعيده اللوحة نفسها بعد استقرار أقسامها، فلا يسابقها استرجاع المتصفح
    let prev = null;
    try { prev = history.scrollRestoration; history.scrollRestoration = 'manual'; } catch { /* متصفح بلا الخاصية */ }
    return () => { window.removeEventListener('popstate', on); try { if (prev) history.scrollRestoration = prev; } catch { /* لا شيء */ } };
  }, []);
  useEffect(() => {
    if (view || decide || card || proof || room || lib || scrollBack == null) return undefined;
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
  }, [view, decide, card, proof, lib, scrollBack]);
  // false: في المكتبة أو في نص منها (رابطها أو تحديث الصفحة)، فلا يحل الكتاب محلها
  // null: لم يختر بعد، فعضو اللجنة بلا دور يدخل القارئ مباشرة ومن جمع الخدمتين يرى لوحته
  const [book, setBook] = useState(() => (history.state?.xpBook ? true : !hashRef(window.location.hash) && (history.state?.lib || tabOf() === 'library') ? false : null));
  // رابط باب من الكتاب (‎#ch=…‎): يفتح القارئ على الباب لمن له وصول إلى الكتاب، والقارئ نفسه يتحقق أن الباب متاح له
  const [linked, setLinked] = useState(() => !!hashRef(window.location.hash));
  const bookLen = React.useRef(0);   // طول السجل عند فتح الكتاب: إن لم يزد فالإغلاق رجوع
  useEffect(() => {
    const on = () => { if (hashRef(window.location.hash)) { setLinked(true); setBook(null); } };
    window.addEventListener('popstate', on);
    return () => window.removeEventListener('popstate', on);
  }, []);
  const [d, setD] = useState(null);
  const [rating, setRating] = useState(null);
  // مركز رسائل الخبير وتفضيلات بريده (messages.ts): رابط ذيل البريد /x?tab=messages&prefs=<الفئة> يفتحه مباشرة
  const [msgs, setMsgs] = useState(() => tabOf() === 'messages');
  // شارة غير المقروء: من اللوحة أول مرة، ثم عند عودة التركيز إلى النافذة (xp.messages-unread)
  const [unread, setUnread] = useState(0);
  // عنصر «ينتظرك» يفتح قسم إنجازه في اللوحة (xp-anchors.js): يُمرَّر إليه بعد الخروج من الصندوق
  const [goTo, setGoTo] = useState(null);
  // والقسم يُطلب من جديد بعد الرسائل، فقد يظهر عنصره بعد اللوحة: يُنتظر ظهوره ثواني معدودة
  useEffect(() => {
    if (!goTo || msgs || !d) return undefined;
    const go = () => { const el = document.getElementById(goTo); if (el) { el.scrollIntoView?.({ block: 'start' }); setGoTo(null); } return !!el; };
    if (go()) return undefined;
    const seen = new MutationObserver(() => { if (go()) seen.disconnect(); });
    seen.observe(document.body, { childList: true, subtree: true });
    const t = setTimeout(() => setGoTo(null), 8000);
    return () => { seen.disconnect(); clearTimeout(t); };
  }, [goTo, msgs, d]);
  useEffect(() => { if (d?.messages_unread != null) setUnread(d.messages_unread); }, [d?.messages_unread]);
  useEffect(() => {
    const on = () => { if (document.visibilityState === 'visible') xpCall('xp.messages-unread').then((r) => { if (r?.success) setUnread(r.unread); }); };
    window.addEventListener('focus', on);
    document.addEventListener('visibilitychange', on);
    return () => { window.removeEventListener('focus', on); document.removeEventListener('visibilitychange', on); };
  }, []);
  const [note, say] = useNotice();   // رسالة خطأ لا تُعرض بعلامة النجاح
  // ما كُتب على البطاقات ولم يُرسل، وما قُرّر في هذه الزيارة: واحد لـ«صندوقك» وصفحتي القرار، ويزول بالخروج
  const [work] = useState(() => ({ drafts: new Map(), settled: createSettled() }));
  // قرار أُرسل بعد مغادرة شاشته: ما لم يُحفظ يُقال هنا، وما حُفظ تُعاد به القراءة
  const sentLost = useCallback((m) => say(m, true), [say]);
  // رأس «صندوقك»: عدّ القرارات من القسم نفسه، وما ينتظر تأكيده من الأقران، وارتفاع الترويسة للالتصاق تحتها
  const [tally, setTally] = useState(undefined);
  const [peerItems, setPeerItems] = useState([]);
  // الأقسام التي وصل ردها في هذه الزيارة للصندوق: لا يُقال «اكتمل يومك» ولا «لا قرار ينتظرك» وقسم منها لم يُقرأ بعد (allRead)
  const [heard, setHeard] = useState({});
  const hear = useCallback((k) => setHeard((m) => (m[k] ? m : { ...m, [k]: true })), []);
  const onProofs = useCallback((n) => { setProofN(n); hear('proofs'); }, [hear]);
  // الرأي الثاني والتحكيم في الصندوق الواحد: كل قسم يبلّغ عدده من حمولته (onCount)، فلا عدّ ثانٍ هنا
  // ولكلٍّ متأخره بموعده، فيدخل المتأخر الواحد في الرأس
  const [secondN, setSecondN] = useState({ n: 0, late: 0 });
  const [proofN, setProofN] = useState(0);
  const [bookItems, setBookItems] = useState([]);
  const [panelN, setPanelN] = useState({ n: 0, late: 0, has: undefined });
  const onSecond = useCallback((n, late) => { setSecondN({ n, late }); hear('second'); }, [hear]);
  // has: له عمل تحكيم أصلًا ولو أنجزه كله (panelHas)، وdue: أقرب موعد مما بقي
  const onPanel = useCallback((n, late, more) => setPanelN({ n, late, ...more }), []);
  // الأقسام التي تعذّرت قراءتها أو سقط رسمها: true أو 'crash'. ما دام أحد مصادر العدّ منها فلا رقم في الرأس بل «تعذّر العدّ»
  const [fails, setFails] = useState({});
  const mark = useCallback((k, v) => setFails((m) => ((m[k] || false) === (v || false) ? m : { ...m, [k]: v || false })), []);
  // آخر حمولة لكل قسم من CARRIED بوقت قراءتها من الخادم { v, at }: تُحمل إلى التركيب التالي بعد الرجوع. fetched: قراءة جديدة،
  // وبلاها تعديل محلي يُبقي وقت القراءة. وحمولة فارغة (تعذّر أو قراءة جزئية) تُسقط المحفوظ فيُطلب القسم
  const latest = React.useRef({});
  const keep = useCallback((k) => (v, fetched = false) => {
    if (v) latest.current[k] = { v, at: fetched ? Date.now() : latest.current[k]?.at ?? 0 }; else delete latest.current[k];
  }, []);
  const spotRef = React.useRef('inbox');
  const carriedNow = () => { const f = Object.entries(latest.current); return { ...Object.fromEntries(f.map(([k, x]) => [k, x.v])), carried: Object.fromEntries(f.map(([k, x]) => [k, x.at])) }; };
  // ما أعاده في هذه الزيارة (بطاقة أو وثيقة): يُضاف إلى «أعدتُها وتنتظر المشارك» بلا طلب
  const [returnedNow, setReturnedNow] = useState([]);
  const addReturned = useCallback((x) => setReturnedNow((m) => [x, ...m.filter((y) => !(y.kind === x.kind && y.id === x.id))]), []);
  // الصندوق الواحد (قرار المالك 2026-12-13): حمولة القرارات الحالية للعدّ الواحد، والشريحة المختارة من العنوان (?k=)
  const [reviewsD, setReviewsD] = useState(undefined);
  const [kindQ, setInboxK] = useState(() => parseXpRoute(location.pathname, location.search).k);
  const pickInbox = (k) => { setInboxK(k); replaceXpQuery({ k }); };
  // الدفعة المختارة (?cohort=): تقصر كل نوع في الصندوق وعدده، وتبقى عند فتح ملف أو قرار والرجوع منه. أسماؤها تُحفظ فلا يضيع اسم
  // المختارة حين يفرغ عملها
  const [cohortQ, setCohortQ] = useState(() => scopeOfRoute(parseXpRoute(location.pathname, location.search)));
  const pickCohort = (id) => { setCohortQ(id); replaceXpQuery(scopePatch(id)); };
  const cohortNames = React.useRef(new Map());
  const orgNames = React.useRef(new Map());
  const topH = useTopbarHeight();
  // الهاتف: phone عرض الأسطر المطوية (كما في xp-stage.css)، وsmall عرض شاشة البداية المضغوطة ومعها شارة الشريط
  const phone = usePhone();
  const small = usePhone(STRIP_Q);
  const [readAt, setReadAt] = useState(null);
  const [bulkAt, setBulkAt] = useState(null);
  const [peersRule, setPeersRule] = useState('');
  // شارة «صندوقك» في العروض الأخرى على الهاتف: عدد آخر قراءة له في هذه الزيارة، وتُسقط متى فُتح ما قد يغيّره (ملف أو قرار أو بند إشراف أو قائمة 360)
  const [boxRead, setBoxRead] = useState(false);
  const boxChanged = useCallback(() => setBoxRead(false), []);
  // عمل اليوم في «الجلسات والحضور»: قاعة قائمة لدفعته، أو يوم جلسة (sessionLive)، أو جلسة تنتظر حضورها (sessionsActionable).
  // يقوله الشريط و«صندوقك»، وفي العرض نفسه تتقدم القاعة القائمة
  const [dayLive, setDayLive] = useState(false);
  const hallLive = useCallback(() => setDayLive(true), []);
  // قاعة قائمة لدفعته: من اللوحة (hall_live، معرّف الدفعة أو null). وخادم لا يرسل الحقل: سؤال واحد عند الفتح لا سؤال دوري
  const [hallOn, setHallOn] = useState(false);
  // ما قُرئ من ورش الدفعة: { n, sheet }، وما ذُكّر من مشاركيه في هذه الزيارة
  const [days, setDays] = useState(null);
  const reminded = useState({ sent: {}, err: {} });
  const [filterOn, setFilterOn] = useState(false);
  // جلسات دفعاته: من اللوحة المجمّعة، وإلا (رابط مباشر أو لوحة خفيفة أو قسم مُرجأ) سؤال واحد حين يُعرض «صندوقك»، فلا يفوت يوم الجلسة
  const [shopsRead, setShopsRead] = useState(null);
  const shops = shopsRead?.success ? shopsRead : d?.preload?.workshops ?? shopsRead;
  const shopsAsked = React.useRef(false);
  const allRead = BOX_PARTS.every((k) => heard[k]) && (heard.mine || !!d?.queue) && !!shops;
  useEffect(() => { if (d?.preload?.workshops) setShopsRead(d.preload.workshops); }, [d?.preload?.workshops]);
  const hallProbe = !!d?.success && d.hall_live === undefined && flagsOf(d).hall ? d.advisor_cohorts?.[0]?.id || '' : '';
  useEffect(() => { if (d?.success && d.hall_live !== undefined) { setHallOn(!!d.hall_live); if (d.hall_live) hallLive(); } }, [d?.success, d?.hall_live, hallLive]);
  useEffect(() => {
    if (!hallProbe) return undefined;
    let on = true;
    xpCall(HALL_ACTION.state, { cohort_id: hallProbe }).then((r) => { if (on && hallActive(r)) { setHallOn(true); hallLive(); } });
    return () => { on = false; };
  }, [hallProbe, hallLive]);
  useEffect(() => {
    if (d?.success && (sessionsActionable({ sessions: d.sessions, groups: d.groups }) || (shops?.sessions || []).some((x) => sessionLive(x)))) hallLive();
  }, [d, shops, hallLive]);
  // «ينتظرني» حُذف من البوابة (الصندوق الواحد)، فلا طلب إظهار صف من خارج القسم الآن؛ الخاصية باقية للقسم
  const reveal = null;
  // التحميل الأول يجمع أقسام العرض المفتوح وحده في رحلة واحدة (view، preload)، وإعادة التحميل بعد إجراء خفيفة (lite) فكل قسم يحدّث نفسه.
  // وما فُتح برابطه مباشرة (ملف أو قرار أو رسائل أو «الإشراف») له طلبه هو، فاللوحة معه خفيفة
  // الخفيفة بلا صندوق (queue): يبقى عداده السابق حتى يعيده مصدره (onQueue)
  // الأولى كاملة بمحاولة واحدة قصيرة (FULL_NET)، وتعذّرها يُسقطها إلى الخفيفة؛ وبعد إجراء أو رجوع فالخفيفة مباشرة
  // الخفيفة تُبقي حمولات الأقسام (preload) كما هي: القسم القائم لا يعيد طلبه لأن اللوحة تجددت
  const load = (lite = false) => {
    const at = spotRef.current;
    const light = () => xpCall('xp.dashboard', { lite: true });
    return (lite || !LIST_VIEWS.includes(at) ? readWithRetry(light) : readFullThenLite(() => xpCall('xp.dashboard', { view: at }, { net: FULL_NET }), light)).then((r) => {
      // رأي ثانٍ وصل متعذّرًا في المجمّع: يطلبه قسمه وحده، فلا يبقى «جارٍ العدّ» بلا رد
      if (r.preload?.second && !r.preload.second.success) delete r.preload.second;
      if (r.success && r.preload) for (const k of CARRIED) if (!(r.preload.deferred || []).includes(k)) latest.current[k] = { v: r.preload[k] ?? null, at: Date.now() };
      if (!r.success && r.code === 'session') onOut(); else setD((x) => {
        if (!r.success) return r;
        // صفة المشرف من اللوحة نفسها في التحميلين؛ وما لم يحسمها الخادم (خادم أقدم أو تعذّر عابر) يبقى ما عُرف قبله
        const next = { ...r, supervisor: r.supervisor ?? r.preload?.reviews?.supervisor ?? x?.supervisor ?? false };
        // غادر العرض قبل وصول الرد: حمولته ليست لما هو معروض الآن
        return lite ? { ...next, ...(x?.queue && !r.queue ? { queue: x.queue } : {}), ...(x?.preload && !r.preload ? { preload: x.preload } : {}) } : r.preload && spotRef.current !== at ? { ...next, preload: carriedNow() } : next;
      });
    });
  };
  useEffect(() => { load(); }, []);
  // عداد لكل قسم: الكتابة في قسم تحدّث ما تغيّر به وحده (غالبًا أعداد «مشاركوك»، mine)، لا اللوحة وأقسامها كلها
  const [revs, setRevs] = useState({});
  const bump = useCallback((...ks) => setRevs((m) => ({ ...m, ...Object.fromEntries(ks.map((k) => [k, (m[k] || 0) + 1])) })), []);
  const settled = useCallback(() => bump('mine'), [bump]);
  const sentLate = useCallback(() => { if (spotRef.current !== 'inbox') setBoxRead(false); bump('reviews', 'mine'); }, [bump]);
  // مفتاح تركيب القسم: يزيد حين يُعاد قسم سقط رسمه من زر الرأس
  const [mounts, setMounts] = useState({});
  // قسم سقط رسمه: حمولته المجمّعة لا تُستعمل ثانية، فإعادته تطلب حاله من الخادم
  const crash = (k, pk) => (v) => {
    mark(k, v ? 'crash' : false);
    if (!v) return;
    for (const p of pk) delete latest.current[p];
    setD((x) => (x?.preload ? { ...x, preload: { ...Object.fromEntries(Object.entries(x.preload).filter(([p]) => !pk.includes(p))), deferred: [...(x.preload.deferred || []), ...pk] } } : x));
  };
  const retryCount = () => {
    const bad = Object.keys(fails).filter((k) => fails[k]);
    const fell = bad.filter((k) => fails[k] === 'crash');
    if (fell.length) { setMounts((m) => ({ ...m, ...Object.fromEntries(fell.map((k) => [k, (m[k] || 0) + 1])) })); setFails((m) => ({ ...m, ...Object.fromEntries(fell.map((k) => [k, false])) })); }
    bump(...bad.filter((k) => fails[k] !== 'crash'));
  };
  // الخروج من عرض (إلى آخر أو ملف أو صفحة قرار أو رسائل أو الكتاب) يفك أقسامه: ما يغيّره العمل هناك (القرارات ومشاركوك والمعاد)
  // يُطلب عند الرجوع، وما لا يغيّره يُركَّب من آخر قراءة له ما لم يمضِ عليها CARRY_MS. والرسائل قد تحمل بندًا وصل بعد القراءة، فلا
  // يُحمل بعدها شيء
  const reading0 = !!d?.book_access && (book ?? (linked || !!d?.content_only));
  // «الإشراف» صفته من اللوحة وحدها (d.supervisor)، والخادم يرفض أفعالها لغيره؛ ورابطها عند غيره يقع على «صندوقك»
  const at = place.view === 'supervision' && d?.success && !d.supervisor ? '' : place.view;
  // رابط غرفة لدفعة ليست له، أو والقاعة مخفية: القائمة كما هي
  const hallOf = room && d?.success && flagsOf(d).hall && (d.advisor_cohorts || []).find((c) => c.id === room);
  // المعروض الآن: صفحة فوق القوائم، أو عرض القائمة نفسه
  const spot = msgs ? 'msgs' : reading0 ? 'book' : lib ? 'library' : view ? 'file' : decide ? 'decide' : card ? 'card' : proof ? 'proof' : question ? 'question' : hallOf ? 'hall' : at || 'inbox';
  spotRef.current = spot;
  pageRef.current = msgs || lib || book ? null : location.pathname;
  const loaded = !!d?.success;
  useEffect(() => {
    if (!loaded || spot !== 'inbox' || shops?.success || shopsAsked.current || d.consent_needed || d.onboarding || d.content_only || d.no_service) return;
    shopsAsked.current = true;
    readWithRetry(() => xpCall('xp.workshops')).then((r) => setShopsRead(r || {}));
  }, [loaded, spot, shops, d]);
  useEffect(() => { if (loaded && spot === 'inbox') setBoxRead(allRead); else if (!['people', 'sessions', 'supervision'].includes(spot) || place.item) setBoxRead(false); }, [loaded, spot, place.item, allRead]);
  // آخر معروض بعد وصول اللوحة: لا يُفك شيء ولا يُحدَّث قبل أول انتقال
  const lastSpot = React.useRef(null);
  useEffect(() => {
    if (!loaded || lastSpot.current === spot) return;
    const was = lastSpot.current;
    lastSpot.current = spot;
    if (!was) return;
    setReturnedNow([]);
    if (was === 'inbox') setHeard({});
    if (spot === 'msgs') latest.current = {};
    // حال «صندوقك» مما تعرضه أقسامه: تُعاد قراءتها عند الرجوع إليه، فلا يبقى عدد قديم ولا تعذّر قديم
    if (spot === 'inbox') { setTally(undefined); setReviewsD(undefined); setFails({}); }
    const preload = carriedNow();
    setD((x) => ({ ...x, preload }));
    // طلبات الخدمة والجلسات في اللوحة نفسها: تُحدَّث لعرضيهما وحدهما
    if (spot === 'inbox' || spot === 'sessions') load(true);
  }, [spot, loaded]);
  // في المحمول (carried: { القسم: وقت قراءته }) لا يبقى عند الرجوع إلى «صندوقك» إلا ما قراءته حديثة
  const pre = React.useMemo(() => {
    const p = d?.preload;
    if (!p?.carried) return lastSpot.current && lastSpot.current !== spot ? {} : p || {};
    return { carried: p.carried, ...(spot === 'inbox' ? Object.fromEntries(CARRIED.filter((k) => k in p && Date.now() - p.carried[k] <= CARRY_MS).map((k) => [k, p[k]])) : {}) };
  }, [d?.preload, spot]);
  const toTop = () => { try { window.scrollTo(0, 0); } catch { /* بيئة بلا تمرير */ } };
  // فتح شاشة أو عرض مدخل تاريخ جديد: موضع التمرير يُحفظ في المدخل الحالي، فزر الرجوع يعيده. replace: مكانه بلا مدخل
  const pushUrl = (state, url, { replace = false } = {}) => {
    try {
      if (!replace) history.replaceState({ ...(history.state || {}), xpScroll: window.scrollY || 0 }, '');
      history[replace ? 'replaceState' : 'pushState'](state, '', url);
    } catch { /* عنوان بلا تغيير */ }
  };
  const listUrl = (v, item = null) => xpPath(null) + mergeXpSearch(location.search, { ...viewPatch(v, item), tab: null, prefs: null });
  const goView = (v, { replace = false } = {}) => {
    moved.current = true;
    pushUrl(replace ? null : { xpView: v }, listUrl(v), { replace });
    setView(null); setDecide(null); setCard(null); setProof(null); setQuestion(null); setRoom(null); setLib(false);
    setPlace({ view: v, item: null });
    toTop();
  };
  // الرسائل فوق ما هو مفتوح (عرض أو ملف أو قرار): مدخل تاريخ، فزر الرجوع يغلقها ويعود إليه، والتحديث يبقيها
  // الرجوع من صفحة: إلى العرض الذي فُتحت منه (xpFrom في مدخلها)، وnull حين فُتحت من صفحة أخرى. والرابط المباشر إلى العرض في عنوانه
  const fromHere = () => (view ? 'file' : decide || card || proof || question || room ? 'work' : at);
  const backFrom = () => { const f = history.state?.xpFromList ? history.state.xpFrom ?? at : at; return XP_VIEWS.includes(f) ? f : null; };
  const openMsgs = () => { pushUrl({ xpMsgs: true, xpOver: lib }, location.pathname + mergeXpSearch(location.search, { tab: 'messages', prefs: null })); setMsgs(true); setLib(false); toTop(); };
  const openLib = () => { if (lib) { if (history.state?.lib) history.back(); return; } pushUrl({ xpLib: true, xpOver: msgs }, location.pathname + mergeXpSearch(location.search, { tab: 'library', prefs: null })); setLib(true); setMsgs(false); toTop(); };
  const closeLib = () => { if (history.state?.xpLib) { history.back(); return; } setLib(false); replaceXpQuery({ tab: null }); };
  // الكتاب الأم مدخل تاريخ: زر الرجوع في المتصفح يعود إلى ما فُتح منه. وما فُتح فيه من أبواب مداخل بعده، فالإغلاق منها يزيل علامته وحدها
  // ويحل محل الرسائل إن كانت مفتوحة، والرجوع منه يعيدها. وما بقي من علامات الصفحات تحته يُزال معه، فلا يعيد زر الرجوع فيها إلى باب
  const openBook = () => {
    const { xpMsgs, ...rest } = history.state || {};
    pushUrl({ ...rest, xpBook: true, xpBookFrom: msgs ? 'msgs' : null }, location.pathname + (msgs ? mergeXpSearch(location.search, { tab: null, prefs: null }) : location.search));
    bookLen.current = history.length; setMsgs(false); setBook(true);
  };
  const closeBook = () => {
    setLinked(false);
    if (history.state?.xpBook && history.length === bookLen.current && history.length < 50) { history.back(); return; }
    if (history.state?.xpBook) {
      const { xpBook, xpBookFrom, xpLib, xpFromList, xpOver, lib: text, ...rest } = history.state;
      const back = xpBookFrom === 'msgs';
      pushUrl(rest, location.pathname + (back ? mergeXpSearch(location.search, { tab: 'messages' }) : location.search), { replace: true });
      if (back) setMsgs(true);
    }
    setBook(false);
  };
  const openSupItem = (key) => { pushUrl({ xpSupItem: true }, listUrl('supervision', key)); setPlace({ view: 'supervision', item: key }); };
  const closeSupItem = () => { setPlace({ view: 'supervision', item: null }); if (history.state?.xpSupItem) history.back(); else pushUrl(history.state, listUrl('supervision'), { replace: true }); };
  // ما جاء مجمّعًا يُستعمل مرة: فتح ملف مشارك ثم الرجوع يعيد تركيب الأقسام، فتطلب حالها الحالية لا نسخة التحميل الأول
  // فتح ملف مدخل تاريخ جديد، والعنوان يحمل العرض والتصفية كما هي فيعود إليهما
  const openFile = (id) => {
    pushUrl({ xpFile: id, xpFromList: true, xpFrom: fromHere() }, xpPath(id) + location.search);
    setDecide(null); setCard(null); setProof(null); setQuestion(null); setView(id);
    toTop();
  };
  const openProof = (id) => {
    pushUrl({ xpProof: id, xpFromList: true, xpFrom: fromHere() }, xpProofPath(id) + location.search);
    setView(null); setDecide(null); setCard(null); setQuestion(null); setProof(id);
    toTop();
  };
  const openQuestion = (id) => {
    pushUrl({ xpQuestion: id, xpFromList: true, xpFrom: fromHere() }, xpQuestionPath(id) + location.search);
    setView(null); setDecide(null); setCard(null); setProof(null); setQuestion(id);
    toTop();
  };
  const openHall = (id) => {
    pushUrl({ xpHall: id, xpFromList: true, xpFrom: fromHere() }, xpHallPath(id) + location.search);
    setView(null); setDecide(null); setCard(null); setProof(null); setQuestion(null); setRoom(id);
    toTop();
  };
  // من رابط الغرفة المباشر يكون الرجوع إلى «الجلسات والحضور» لا إلى «صندوقك»
  const closeHall = () => { if (history.state?.xpFromList) history.back(); else goView('sessions', { replace: true }); };
  // الرجوع من ملف أو صفحة قرار: إن فُتحت من القائمة فزر الرجوع نفسه (history.back) فيعود الموضع، وإن دخل برابط مباشر فالقائمة مكانها
  const closePage = (m = null) => {
    if (m) say(m);
    if (history.state?.xpFromList) { history.back(); return; }
    pushUrl(null, xpPath(null) + location.search, { replace: true });
    setView(null); setDecide(null); setCard(null); setProof(null); setQuestion(null);
    toTop();
  };
  // مساحة القرار (وثيقة /x/c أو بطاقة /x/g): من القائمة مدخل تاريخ جديد يحفظ الموضع، ومن بند إلى التالي استبدال فلا يتراكم الرجوع
  const openWork = (kind, id, m = null) => {
    pushUrl(decide || card ? { ...(history.state || {}), xpDecide: id } : { xpDecide: id, xpFromList: true, xpFrom: fromHere() }, (kind === 'gate' ? xpCardPath(id) : xpDecidePath(id)) + location.search, { replace: !!(decide || card) });
    setProof(null); setQuestion(null); setView(null); setDecide(kind === 'gate' ? null : id); setCard(kind === 'gate' ? id : null);
    if (m) say(m); else if (decide || card) say(null);
    toTop();
  };
  const openDecide = (id, m = null) => openWork('doc', id, m);
  const openRow = (r, m = null) => openWork(r.kind, r.id, m);
  // ردّ الخبير على عرض: { busy, id, accept } أثناء الطلب، ثم { id, err } إن تعذّر. وما رُدّ عليه يبقى مكانه بنتيجته (offerDone)
  const [offerAct, setOfferAct] = useState({});
  const [offerDone, setOfferDone] = useState({});
  const [rateDone, setRateDone] = useState({});
  if (!d) return <DashboardSkeleton />;
  // لا طريق مسدود: إعادة المحاولة والخروج ومراسلة الإدارة مع كل تعذّر، ولو كان إيقافًا أو رفضًا
  if (!d.success) return (
    <div className="page wide xpp" data-testid="xp-dash-failed"><section className="xg"><BigGem part={0} /><div className="xg-say">
      <p className="xg-big is-text" role="alert"><b>{d.message}</b></p>
      <div className="xg-acts">
        <button type="button" className="xg-go" onClick={() => { setD(null); load(); }}>{XP_FAIL_AR.retry}</button>
        <a className="xg-link" href={`mailto:${CONTACT_EMAIL}`}>{XP_FAIL_AR.contact}</a>
        <button type="button" className="xg-link logout" onClick={async () => { if (await askSignOut('expert')) onOut(); }}>{XP_FAIL_AR.out}</button>
      </div>
    </div></section></div>
  );
  // بعد الموافقة أو التعهد تُعاد اللوحة كاملة من xp.dashboard (التكليفات وبطاقة الكتاب والأقسام المجمّعة)، لا ردّ الفعل وحده
  if (d.consent_needed) return <PortalConsent role="expert" onAccept={async () => { const r = await xpCall('xp.consent'); if (r.success) await load(); return r; }} />;
  if (d.onboarding) return <Onboarding expert={{ ...d.expert, switch_to: d.switch_to }} reviewer={!!d.content_only} onOut={onOut} reload={() => { setD(null); load(); }} />;
  const center = msgs && <MessageCenter call={xpCall} actions={XP_MESSAGES} text={XP_MSGS_T} backLabel={XP_VIEW_AR.backTo(history.state?.xpOver || view || decide || card || proof || question || room ? null : at)} onUnread={setUnread}
    actionAnchor={xpActionAnchor} onAction={(anchor) => { setGoTo(anchor); setMsgs(false); setInboxK(''); setCohortQ(''); replaceXpQuery({ k: null, cohort: null, by_org: null }); goView(anchorView(anchor), { replace: true }); }}
    onBack={() => { if (history.state?.xpMsgs) { history.back(); return; } setMsgs(false); replaceXpQuery({ tab: null, prefs: null }); }} />;
  const service = !(d.content_only || d.no_service);
  if (center && !service) return center;
  if (reading0 && !msgs && d.pledge_needed) {
    return <BookPledge lines={d.pledge} onCancel={d.content_only ? null : closeBook}
      onAccept={async () => { const r = await xpCall('xp.pledge'); if (r.success) await load(); return r; }} />;
  }
  if (reading0 && !msgs) return <React.Suspense fallback={<DashboardSkeleton />}><XpBook onClose={closeBook} back={lib || !service ? 'المكتبة' : history.state?.xpBookFrom === 'msgs' ? 'رجوع' : 'صفحتي'} /></React.Suspense>;
  if (!service) return <ReviewerHome d={d} onOut={onOut} openBook={openBook} />;
  const e = d.expert;
  blindKept.forOwner(e.id || e.email || e.full_name);
  // القسم المرجأ من الخادم (preload.deferred، مهلة القسم) يطلب نفسه كما في اللوحة الخفيفة، فلا يُفترض فارغًا. وفي المحمول بعد
  // رجوع (carried) لا يُستغنى عن الطلب إلا لما حُمل
  const bundled = (k) => (pre.carried ? k in pre : !!d.preload && pre === d.preload && !(pre.deferred || []).includes(k));
  const roles = (e.roles || []).map((r) => EXPERT_ROLE_AR[r]?.[0]).filter(Boolean);
  const isNew = !d.requests.length && !d.sessions.length && !(d.groups || []).length && !d.stats.participants && !(d.advisor_cohorts || []).length
    && (Array.isArray(d.assignments) ? !d.assignments.some((a) => a.status !== 'closed') : !d.assignments);
  const offered = d.requests.filter((x) => x.status === 'offered');
  const now = Date.now();
  const upcoming = d.sessions.filter((s) => s.status === 'booked' && Date.parse(s.starts_at) > now).reverse();
  const toConfirm = d.sessions.filter((s) => s.mark === 'confirm' && !(Date.parse(s.ends_at) > now)).length;
  const rateRows = [...d.sessions.filter((s) => s.to_rate || rateDone[`session${s.id}`]).map((s) => ({ ...scopeOf(s), kind: 'session', id: s.id, who: s.participant, at: s.starts_at, what: 'جلسة توجيه' })),
    ...d.requests.filter((x) => x.to_rate || rateDone[`request${x.id}`]).map((x) => ({ ...scopeOf(x), kind: 'request', id: x.id, who: x.participant.name, at: x.accepted_at, what: x.role_ar }))];
  const toRateAll = rateRows.filter((it) => !rateDone[it.kind + it.id]);

  const respond = async (x, accept) => {
    if (offerAct.busy) return;
    say(null);
    setOfferAct({ busy: true, id: x.id, accept });
    const r = await xpCall('xp.respond', { id: x.id, accept });
    // النتيجة في موضعها: الخطأ في بطاقة العرض نفسها وتبقى، والنجاح يحل محل البطاقة في مكانها. لا تحديث بعد فشل
    setOfferAct(r.success ? {} : { id: x.id, err: r.message });
    if (!r.success) return;
    setOfferDone((m) => ({ ...m, [x.id]: accept ? XP_OFFER_AR.accepted(x.participant.name) : XP_OFFER_AR.declined }));
    setD((cur) => ({ ...cur, requests: cur.requests.map((q) => (q.id === x.id ? { ...q, status: accept ? 'accepted' : 'declined' } : q)) }));
    if (r.accepted && r.next === 'session' && r.participant_id) setSchedule({ pid: r.participant_id, requestId: r.request_id, name: r.participant_name || x.participant.name });
    // القبول يضيف مشاركًا إلى «مشاركوك»، والاعتذار لا يغيّر شيئًا سواه
    if (accept) bump('mine');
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

  // الرأس والشريط وشرائح الصندوق من عدّ واحد (inboxTally): القرارات من إجماليات xp.reviews، وطلبات التعديل وتقييم المعيار من
  // صندوق الخادم (by_key)، والأقران والعروض والتقديرات من قوائمها. كل بند يُعدّ مرة واحدة
  // قبل إجماليات الخادم لا رقم ولا «ولا شيء متأخر» («جارٍ العدّ»): التحميل المسبق بلا *_counted يُعدّ صفحته الأولى وحدها
  const preRev = totalsReady(pre.reviews) ? pre.reviews : null;
  const t = tally === undefined ? reviewTally(preRev, { finals: true }) : tally;
  const revNow = reviewsD === undefined ? preRev : reviewsD;
  const whole = inboxTally({ reviews: revNow, queue: d.queue, peers: peerQueueView(peerItems).pending, books: bookItems.length, offers: offered.length, rate: toRateAll.length, second: secondN.n, panel: panelN.n, late: t?.late || 0, extraLate: secondN.late + panelN.late, now });
  // تعذّر مصدر من مصادر العدّ: لا رقم ناقص يُقال كأنه كامل، بل «تعذّر العدّ · أعد المحاولة»
  const failed = ['reviews', 'second', 'panel', 'peers', 'bookq'].some((k) => fails[k]) || (!!fails.mine && !d.queue);
  const known = !!t && !failed;
  // محكّم فقط: صفحته بنوده وموعدها وتقديره وما أنجزه، بلا أقسام خدمة لا عمل له فيها. يُحسم من عمله كله لا من دفعة مختارة
  const has = panelN.has ?? panelHas(pre.panel_calls?.calls, pre.panel_items);
  const judge = !at && judgeOnly({ idle: isNew && !dayLive, free: noDuties({ assignments: d.assignments, workshops: shops }), supervisor: d.supervisor, has, tally: whole }) && known;
  // مرشح الدفعة (xp-scope.js): كل نوع وعدده من الدفعة المختارة، وما لا دفعة له بنود مستقلة خارجها يُقال عددها
  // تعذّرت مواضع البنود في الخادم: لا يُصفّى بها فتبدو الدفعة فارغة، بل يُعرض كل العمل ويُقال ذلك ومعه إعادة المحاولة
  const noScope = !judge && !!cohortQ && scopeFailed(d, d.queue, revNow);
  const cohort = judge || noScope ? '' : cohortQ;
  const cohorts = inboxCohorts({ reviews: revNow, queue: { items: queueExtras(d.queue) }, peers: peerQueueView(peerItems).shown, books: bookItems, rate: toRateAll, panel: panelN.cohorts });
  for (const c of [...(d.advisor_cohorts || []), ...cohorts]) if (c.name) cohortNames.current.set(c.id, c.name);
  // المرشح جهة من صف الجهات (org:): لا دفعة مختارة في شريطها
  const orgOn = cohort.startsWith('org:');
  if (cohort && !orgOn && !cohorts.some((c) => c.id === cohort)) cohorts.push({ id: cohort, name: cohortNames.current.get(cohort) || XP_SCOPE_AR.cohort });
  const boxQ = narrowQueue(d.queue, cohort);
  const rateIn = rateRows.filter((x) => inCohort(x, cohort));
  const toRate = toRateAll.filter((x) => inCohort(x, cohort));
  const panelIn = narrowPanel(panelN, cohort);
  const revIn = narrowReviews(revNow, cohort);
  const tIn = cohort && t ? reviewTally(revIn, { finals: true }) : t;
  const inbox = cohort ? inboxTally({ reviews: revIn, queue: boxQ, peers: peerQueueView(peerItems.filter((x) => inCohort(x, cohort))).pending, books: bookItems.filter((x) => inCohort(x, cohort)).length, rate: toRate.length, panel: panelIn.n, late: tIn?.late || 0, extraLate: panelIn.late, now }) : whole;
  // لا شيء ظاهرًا وقسم لم يصل رده: ما زال العدّ جاريًا، لا يوم مكتمل
  const early = !inbox.total && !allRead && !failed;
  const counted = known && !early;
  // نوع مختار أُنجز آخره: لا يبقى مرشحه يخفي ما بقي، ولا شرائح تزيله
  const inboxK = counted && !inbox.total && !inbox.by.reading ? '' : kindQ;
  const outside = cohort ? offered.length + secondN.n + proofN + (orgOn ? panelN.n + (d.queue?.raters || 0) : 0) : 0;
  // صف الجهات: توزيع إجمالي الصندوق كله على الجهات (inboxScopes)، ويظهر حين تزيد على واحدة. والمستقل يفتح نوعه في الصندوق
  const scoped = stageOrgs(inboxScopes({ reviews: revNow, queue: d.queue, peers: peerQueueView(peerItems).shown, books: bookItems, rate: toRateAll, offers: offered.length, second: secondN.n, panel: panelN.n }));
  const orgs = scoped.length > 1 && scoped.some((x) => x.sel) ? scoped : [];
  for (const x of scoped) if (x.sel) orgNames.current.set(x.sel, x.name);
  const pickOrg = (x) => {
    // شريحة النوع القائمة قد تخلو من بنود الجهة المختارة، فاختيار الجهة يعود إلى «الكل»
    if (x.sel) { if (inboxK) pickInbox(''); pickCohort(x.sel === cohort ? '' : x.sel); return; }
    if (cohort) pickCohort('');
    if (x.key === 'independent') pickInbox(offered.length ? 'offer' : secondN.n ? 'second' : 'panel');
    requestAnimationFrame(() => jumpTo('xp-inbox'));
  };
  const extras = queueExtras(boxQ);
  const changes = extras.filter((x) => x.inbox === 'change');
  // ما ينتظره خارج أعداد الصندوق (تأكيد حضور جلسة انتهت، وقوائم المقيّمين، وإثباتات المستوى): لا يُقال معه «اكتمل يومك»
  const asideAll = judge ? 0 : toConfirm + proofN + (d.queue?.raters || 0);
  const aside = judge ? 0 : (cohort ? 0 : toConfirm + proofN) + (boxQ?.raters || 0);
  // أول خطواته تُعرض ما دام بلا عمل: من بلا مشاركين قد يُسند إليه رأي ثانٍ أو تحكيم
  const fresh = isNew && !whole.total && !whole.by.reading && !asideAll;
  const line = todayLine({ aside, replies: fails.proofs ? 1 : 0, late: inbox.late, oldest: tIn && inbox.late === tIn.late ? tIn.oldest : null, decisions: t && !early ? inbox.total : null, reading: inbox.by.reading, decisionsOnly: inbox.decisionsOnly, lateMixed: inbox.lateMixed, failed, brief: small });
  // الشاشة الكاملة لليوم المكتمل أو الأول وحدهما، وفي يوم جلسة لا يُقال على الهاتف «اكتمل يومك»
  const full = stageFull({ done: line.done, counted, scoped: !!cohort, live: dayLive });
  const dayOpen = small && line.done && !cohort && dayLive;
  // خبير جديد لا يُقال له «أنجزت»، ودفعة لا عمل فيها لا يُقال عنها إن الصندوق فرغ
  // محكّم على الهاتف بلا موعد ولا عمل آخر: جملته عدد العنوان نفسه، فلا تُعاد
  const judgeBare = small && judge && panelN.n > 0 && !panelN.due && (panelN.parts?.open ?? panelN.n) === panelN.n;
  const lineText = dayOpen || judgeBare ? '' : judge ? (panelN.n ? PANEL_AR.leftAll(panelN.parts || { open: panelN.n }, panelN.due ? dateAr(panelN.due) : '') : PANEL_AR.allDone) : line.done && cohort && (whole.total || asideAll) ? (orgOn ? XP_SCOPE_AR.emptyOrg : XP_SCOPE_AR.empty) : line.done && fresh ? XP_TODAY_AR.newLine : line.text;
  const chips = inboxChips(inbox, XP_INBOX_AR, inboxK);
  // لم يبق إلا القراءة: قسمها مفتوح على الهاتف بأول مجموعة فيه
  const readOpen = counted && !inbox.total && inbox.by.reading > 0;
  // أول بند: أول صف في الطابور أيًا كان نوعه يُفتح بزره (البطاقة بلوحتها والوثيقة بصفحتها)، وإلا يُقفز إلى أول بند ظاهر في الصندوق
  const openFirst = () => {
    if (inboxK) pickInbox('');
    requestAnimationFrame(() => {
      const row = document.querySelector('[data-testid="xp-queue"] .xpp-qrow');
      const go = row?.querySelector('[data-testid="xp-q-review"], [data-testid="xp-open-decide"]');
      if (go) { go.click(); return; }
      if (row) { row.scrollIntoView({ block: 'center' }); return; }
      const first = document.querySelector('.xpp [data-inbox-key]:not([hidden] *, details:not([open]) *)');
      if (first) { first.scrollIntoView({ block: 'center' }); first.querySelector('button, a')?.focus?.(); }
      // لا بند في «صندوقك» نفسه: ما بقي يُقرَّر في «مشاركوك» (قوائم 360)
      else if (inbox.by.f360) goView('people'); else jumpTo('xp-inbox');
    });
  };
  const shows = (part) => inboxShows(inboxK, part);
  // العروض: ما رُدّ عليه يبقى مكانه بنتيجته، والعدد للمنتظر وحده
  const offers = splitOffers(d.requests.filter((x) => x.status === 'offered' || offerDone[x.id]), now);
  const offerSection = (list, { id, title, urgent = false }) => list.length > 0 && (
    <section className={`card stack${urgent ? ' xpp-urgent' : ''}`} aria-labelledby={id} data-testid={urgent ? 'xp-offers-urgent' : 'xp-offers-later'} hidden={(!shows('offer') || !!cohort) && !list.some((x) => offerDone[x.id])}>
      <h2 className="as-h3" id={id}>{title} <small className="muted">· <bdi>{list.filter((x) => !offerDone[x.id]).length}</bdi></small></h2>
      {list.map((x) => (offerDone[x.id]
        ? <p key={x.id} className="alert ok small" role="status" data-testid="xp-offer-done" tabIndex={-1} ref={focusOnce}>{offerDone[x.id]}</p>
        : <div key={x.id} className="xpp-offer" data-inbox-key={`offer::${x.id}`}>
            <div><b>{x.role_ar}</b> للقائد {x.participant.name}<small className="muted">{[x.dimension_ar, x.level_ar ? `مستوى ${x.level_ar}` : x.level_hidden ? `مستواه ${LEVEL_HIDDEN_AR}` : null, `يبقى ${left(x.expires_at)}`].filter(Boolean).join(' · ')}</small></div>
            <div className="row">{[true, false].map((yes) => (
              <button key={String(yes)} type="button" className={yes ? 'btn sm' : 'btn ghost sm'} disabled={!!offerAct.busy} onClick={() => respond(x, yes)}>{offerAct.busy && offerAct.id === x.id && offerAct.accept === yes ? XP_OFFER_AR.busy : yes ? XP_OFFER_AR.accept : XP_OFFER_AR.decline}</button>
            ))}</div>
            {offerAct.err && offerAct.id === x.id && <p className="alert err small" role="alert" data-testid="xp-offer-error" ref={revealOnce}>{offerAct.err}</p>}
          </div>))}
    </section>
  );
  const kpis = (
    <div className="xpp-kpis">
      <div><b>{d.stats.hours}</b><span>ساعة قدّمتها</span></div>
      <div><b>{d.stats.participants}</b><span>قائد خدمته</span></div>
      <div><b>{d.stats.upcoming}</b><span>جلسة قادمة</span></div>
      <div><b>{d.rating.avg != null ? `${d.rating.avg} / 5` : 'لم يكتمل'}</b><span>{d.rating.avg != null ? `تقييمك من ${d.rating.count} · يتحدث كل شهر إذا اجتمعت ${MIN_RATINGS} تقييمات جديدة` : `يظهر تقييمك بعد ${d.rating.min} تقييمات (${d.rating.count} حتى الآن)`}</span></div>
    </div>
  );

  // أزرار الترويسة واحدة في كل عرض وصفحة (ملف وقرار ورسائل): الرسائل والحساب والخروج لا تغيب عن أي منها
  const headActions = (
    <HeaderActions>
      {/* العلة 4: كان النص mist فوق خلفية mist عند التمرير بالمؤشر فيختفي. زر الرسائل بنمط زر الترويسة (xpp-head-btn) */}
      <button type="button" className="btn sm xpp-head-btn xp-msgs-btn" onClick={async () => { if (await mayLeave()) openMsgs(); }}
        aria-label={unread ? `${STAFF_MESSAGES_TEXT.expert.open}: ${unread} غير مقروءة` : undefined}>{STAFF_MESSAGES_TEXT.expert.open}{unread > 0 && <span className="la-chip xp-msgs-count" aria-hidden="true">{unread}</span>}</button>
      <button type="button" className="btn sm xpp-head-btn" onClick={async () => { if (await mayLeave()) openLib(); }} aria-current={lib ? 'page' : undefined}>المكتبة</button>
      <AccountMenu theme={theme} onTheme={onTheme}>
        <p className="xpp-acct-h">{XP_ACCOUNT_AR.numbers}</p>
        {kpis}
        {/* الشهادة تُصدر بعد أول جلسة منعقدة: بلا ساعات تكون وثيقة فارغة (البند 6.6) */}
        <button type="button" className="xpp-acct-item" onClick={certificate} disabled={!d.stats.hours}
          title={d.stats.hours ? undefined : XP_ACCOUNT_AR.certWhy} aria-describedby={d.stats.hours ? undefined : 'xp-cert-hint'}>{XP_ACCOUNT_AR.certificate}</button>
        {!d.stats.hours && <small id="xp-cert-hint" className="xpp-acct-why">{XP_ACCOUNT_AR.certWhy}</small>}
        {d.book_access && <button type="button" className="xpp-acct-item xpp-book-link" onClick={async () => { if (await mayLeave()) openBook(); }}>{XP_ACCOUNT_AR.book}<span aria-hidden="true">←</span></button>}
        <button type="button" className="xpp-acct-item" onClick={() => openDevices(xpCall, 'xp')}>أجهزتك</button>
      </AccountMenu>
      <HeaderIdentity name={e.full_name} />
      <AccountSwitch here="expert" doors={d.switch_to} doSwitch={(to) => xpCall('xp.switch', { to })} />
      <button type="button" className="btn sm xpp-head-btn logout" onClick={signOut}>خروج</button>
    </HeaderActions>
  );
  const said = note && <div className="page"><Notice note={note} onClose={() => say(null)} /></div>;
  if (center) return <>{headActions}{said}<div className="xpp xp-msgs">{center}</div></>;
  if (lib) return <React.Suspense fallback={<DashboardSkeleton />}>{headActions}{said}<XpLibrary who={e} book={!!d.book_access} onBook={openBook} onBack={closeLib} backLabel={XP_VIEW_AR.backTo(history.state?.xpOver || view || decide || card || proof || question || room ? null : at)} /></React.Suspense>;
  if (proof) return <React.Suspense fallback={<DashboardSkeleton />}>{headActions}{said}<LevelProofs key={proof} id={proof} onDirty={onReading} onBack={async () => { if (await mayLeave()) closePage(); }} backLabel={XP_VIEW_AR.backTo(backFrom())} /></React.Suspense>;
  if (question) return <React.Suspense fallback={<DashboardSkeleton />}>{headActions}{said}<BookQuestions key={question} id={question} onBack={() => closePage()} backLabel={XP_VIEW_AR.backTo(backFrom())} /></React.Suspense>;
  if (hallOf) return <React.Suspense fallback={<DashboardSkeleton />}>{headActions}{said}<HallRoom key={room} cohort={hallOf} call={hallCall} screen={xpScreenPath(room)} onExit={closeHall} backLabel={XP_VIEW_AR.backTo('sessions')} /></React.Suspense>;
  if (view || decide || card) {
    return (
      <React.Suspense fallback={<DashboardSkeleton />}>
        {headActions}
        {said}
        {view && <ExpertFile id={view} onProof={openProof} onCard={(sid) => openWork('gate', sid)} onBack={() => closePage()} onChanged={() => {}} backLabel={XP_VIEW_AR.backTo(backFrom())} onLost={(name, m) => sentLost(XP_SUP_AR.lost(name, m || XP_QUEUE_AR.retry))} />}
        {decide && <ExpertDecision pid={decide} onBack={closePage} onOpen={openRow} onFile={openFile} backLabel={XP_VIEW_AR.backTo(backFrom())} settled={work.settled} onLost={sentLost} onLate={sentLate} />}
        {card && <CardLink sid={card} onBack={closePage} onOpen={openRow} onFile={openFile} work={work} from={backFrom()} notice={note} onLost={sentLost} onLate={sentLate} />}
      </React.Suspense>
    );
  }
  const tabs = !judge && <PortalTabs view={at} supervisor={!!d.supervisor} onGo={goView} total={at ? undefined : counted ? inbox.total : null} away={small && boxRead && known ? whole.total : 0} live={dayLive} />;
  const setQueue = (q) => setD((x) => (x ? { ...x, queue: q } : x));
  const shell = (body) => (
    <div className="page wide xpp" style={topH ? { '--xq-top': `${topH}px` } : undefined} data-view={at || 'inbox'}>
      {headActions}
      {tabs}
      {/* منطقة إعلان ثابتة: ما يُحفظ ويُرسل ويُعتمد يسمعه قارئ الشاشة (البند 6.4)، والخطأ بتنبيه وعلامته */}
      <Notice note={note} onClose={() => say(null)} />
      {body}
    </div>
  );
  if (at === 'supervision') {
    return shell(d.supervisor && <React.Suspense fallback={<SectionSkeleton rows={4} />}>
      <SupervisorOverview openKey={place.item} onOpen={openSupItem} onClose={closeSupItem} onDecision={openDecide} onFile={openFile} onLost={sentLost} />
    </React.Suspense>);
  }
  // «مشاركوك»: من يحتاج متابعة أولًا، ثم ما ينتظر اعتماده (المقيّمون وقوائم 360)، ثم القائمة وخريطة الدفعة وكشفها
  if (at === 'people') {
    const followUp = (same) => <Guard title={XP_VIEW_AR.follow}><FollowUp queue={d.queue} onOpen={openFile} said={reminded} same={same} /></Guard>;
    return shell(<>
      <ViewHead title={XP_VIEW_AR.tab.people} focus={moved.current} />
      {!phone && followUp()}
      <Guard key={`mine${mounts.mine || 0}`} title={XP_VIEW_AR.tab.people} onFail={crash('mine', ['participants', 'f360'])}><MyParticipants onOpen={openFile} initial={pre.participants} f360={bundled('f360') ? pre.f360 ?? null : undefined} show360={flagsOf(d).f360} rev={revs.mine} onQueue={setQueue} onFail={(v) => mark('mine', v)} onDecided={boxChanged} follow={phone ? followUp : null} /></Guard>
    </>);
  }
  // «الجلسات والحضور»: القاعة القائمة أولًا، ثم حضور اليوم ورمزه، ثم جلساته الفردية والجماعية، ثم تكليفاته
  if (at === 'sessions') {
    const hall = flagsOf(d).hall && <Guard key="hall" title="القاعة الحية"><ExpertHall cohorts={d.advisor_cohorts || []} onLive={hallLive} liveId={d.hall_live || null} onOpen={openHall} /></Guard>;
    // الهاتف: لا يُطبع قسم فارغ بجانب عمل قائم، وحين لا شيء إطلاقًا جملة واحدة. ولا يُقال «لا شيء» قبل أن تُقرأ ورش الدفعة أو بعد تعذّرها
    const nothing = !upcoming.length && days?.n === 0 && !hallOn && !d.sessions.some((s) => s.mark) && !groupsShown(d.groups).length;
    return shell(<>
      <ViewHead title={XP_VIEW_AR.tab.sessions} focus={moved.current} />
      {/* التقديم بترتيب المصدر لا بالـCSS، والمفاتيح ثابتة: نقلٌ لا إعادة تركيب فلا تفقد القاعة حالها */}
      {[hallOn && hall,
        <Guard key="attend" title="الحضور"><ExpertAttendance initial={bundled('workshops') ? pre.workshops ?? null : undefined} onLive={hallLive} gold={!hallOn} onRead={setDays} /></Guard>,
        <Guard key="confirm" title="تأكيد جلساتك"><React.Suspense fallback={null}><ConfirmSessions sessions={d.sessions} onSaved={(t) => { say(t); load(true); }} /></React.Suspense></Guard>,
        phone && !upcoming.length && days?.n !== -1 ? nothing && <p key="up" className="muted" data-testid="xp-day-none">{XP_DAY_AR.none}</p> : <section key="up" className="card stack" aria-labelledby="xp-sessions">
          <h2 className="as-h3" id="xp-sessions">{phone ? XP_DAY_AR.upcoming : XP_VIEW_AR.upcoming}</h2>
          {upcoming.length ? upcoming.map((x) => (
            <div key={x.id} className="xpp-person xpp-sess row between wrap"><span className="xpp-qmain"><b className="xpp-who">{x.participant}</b><Scope x={x} /></span><small className="muted">{when(x.starts_at)}</small>{x.join_url && <a className="btn ghost sm" href={x.join_url} target="_blank" rel="noopener noreferrer">{XP_VIEW_AR.join}</a>}<React.Suspense fallback={null}><SessionBrief s={x} onFile={openFile} /></React.Suspense></div>
          )) : <p className="muted small">{XP_VIEW_AR.noUpcoming}</p>}
        </section>,
        <Guard key="groups" title="جلساتك الجماعية"><ExpertGroups groups={d.groups} onChanged={() => load(true)} /></Guard>,
        !hallOn && hall].filter(Boolean)}
      <Guard title={XP_VIEW_AR.assignments}><MyAssignments list={d.assignments} /></Guard>
      {phone && days?.n > 0 && <PlainRow id="attend-rule" title={XP_DAY_AR.help}><p className="small muted">{attendRule(days.sheet)}</p></PlainRow>}
    </>);
  }
  // ما بعد أسئلة الكتاب: على الهاتف ما يُجاب أولًا ثم الأسطر المطوية، وعلى الحاسوب ترتيبه كما كان. المفاتيح ثابتة: نقلٌ لا إعادة تركيب
  const quiet = [
    // إثبات المستوى: لا يحبس مشاركًا فلا يدخل أعداد الصندوق، ويُعرض مع «الكل». بلا دفعة في حمولته، فتحت مرشحها يُقال عدده مع ما هو خارجها
    <React.Fragment key="proofs"><div hidden={!!inboxK || !!cohort}><Guard title={ITEM_KIND_AR.level_proof.name}><ProofInbox initial={pre.proofs || (bundled('proofs') ? { success: true, items: [] } : undefined)} onOpen={openProof} onCount={onProofs} onFail={(v) => mark('proofs', v)} /></Guard></div></React.Fragment>,
    // «أعدتُها وتنتظر المشارك»: للاطلاع وحده، خارج أعداد الصندوق (xp.returned-mine من الحالات القائمة)
    <div key="returned" hidden={!shows('reviews')}><Guard title={XP_RETURNED_AR.title}><ReturnedMine initial={pre.returned || (bundled('returned') ? { success: true, items: [], total: 0 } : undefined)} added={returnedNow} onFile={openFile} cohort={cohort} /></Guard></div>,
  ];
  const answerable = [
    rateIn.length > 0 && (
      <section key="rate" className="card stack" aria-labelledby="xp-rate" hidden={!shows('rate')}>
        <h2 className="as-h3" id="xp-rate">{XP_INBOX_AR.rateTitle} <small className="muted">· <bdi>{toRate.length}</bdi></small></h2>
        {!phone && <p className="small muted">{RATE_NOTE}</p>}
        {rateIn.map((it) => (rateDone[it.kind + it.id] ? <p key={it.kind + it.id} className="alert ok small" role="status" data-testid="xp-rate-done" tabIndex={-1} ref={focusOnce}>{rateDone[it.kind + it.id]}</p> :
          <div key={it.kind + it.id} className="xpp-torate" data-inbox-key={`rate:${it.kind}:${it.id}`}>
            <div className="row between"><span><b>{it.who}</b> <small className="muted">{it.what} · {fmt(it.at)}</small><Scope x={it} /></span>
              {rating?.id !== it.id && <button className="btn ghost sm" onClick={() => setRating(it)}>قيّم</button>}</div>
            {rating?.id === it.id && <RateParticipant item={it} criteria={d.criteria} onDone={() => { setRating(null); setRateDone((m) => ({ ...m, [it.kind + it.id]: XP_INBOX_AR.rated(it.who) })); }} />}
          </div>
        ))}
      </section>
    ),
    <div key="files" hidden={!shows('rate')}><Guard title={XP_INBOX_AR.rubricTitle}><FileItems id="xp-rubric" title={XP_INBOX_AR.rubricTitle} items={extras.filter((x) => x.inbox === 'rate' && x.key !== 'sprint_review')} onOpen={openFile} queue={d.queue} /></Guard>
      <Guard title={XP_INBOX_AR.sprintTitle}><FileItems id="xp-sprints" title={XP_INBOX_AR.sprintTitle} items={extras.filter((x) => x.key === 'sprint_review')} onOpen={openFile} queue={d.queue} /></Guard></div>,
  ];
  // ما طُبع تحت العناوين يُقال على الهاتف في مدخل واحد، ولما هو معروض وحده
  const defs = phone && !judge && [
    inbox.total > 0 && [XP_QUEUE_AR.decisions, XP_QUEUE_AR.decisionsHint],
    peerItems.length > 0 && peersRule && [XP_INBOX_AR.kind.peer, peersRule],
    rateIn.length > 0 && [XP_INBOX_AR.rateTitle, RATE_NOTE],
    proofN > 0 && [PROOF_AR.title, PROOF_AR.going],
  ].filter(Boolean);
  const cohortPick = cohorts.length > 1 || (!!cohort && !orgOn);
  const orgPicks = !counted || noScope ? [] : orgs;
  const scopeName = !cohort ? '' : orgOn ? orgs.find((x) => x.sel === cohort)?.name || orgNames.current.get(cohort) || XP_PEOPLE_AR.oneOrg : cohorts.find((c) => c.id === cohort)?.name || XP_PEOPLE_AR.oneCohort;
  const pointer = (n, text, k) => n > 0 && <div className="xpp-pointer row between wrap" data-testid={`xp-point-${k}`}><span>{text(n)}</span><button type="button" className="btn ghost sm" onClick={() => goView('people')}>{XP_VIEW_AR.peopleOpen}</button></div>;
  return shell(<>
      <QueueSource ready={!!d.queue && !!d.preload && pre === d.preload} rev={revs.mine} onQueue={setQueue} onFail={(v) => { mark('mine', v); hear('mine'); }} />
      {/* شاشة البداية: العدد كبيرًا وزر يفتح أول بند، وصف الجهات من توزيع العدد نفسه (xp-stage.js). والجملة تحته: المتأخر وحاله.
          المحكّم بلا صف جهات: عمله كله بلا جهة */}
      <XpStage name={e.full_name} sub={[e.title, roles.join('، ')].filter(Boolean).join(' · ')} role={judge ? '' : d.supervisor ? PORTAL_ROLE_AR.supervisor : PORTAL_ROLE_AR.expert}
        title={stageTitle({ total: inbox.total, decisionsOnly: inbox.decisionsOnly, done: line.done && !cohort && !dayOpen, isNew: fresh, failed: !!line.failed, counted: !!t && !early, org: orgOn ? orgs.find((x) => x.sel === cohort)?.name || orgNames.current.get(cohort) || '' : '' })}
        total={whole.total} full={full} ready={counted} orgs={phone || judge || !counted || noScope ? [] : orgs} sel={orgOn ? cohort : ''} onOrg={pickOrg} onAll={() => pickCohort('')}
        line={lineText && <p className={`xpp-today-line${line.tone && !judge ? ` ${line.tone}` : ''}${line.done ? ' is-done' : ''}`} role={line.failed ? 'alert' : undefined} data-testid="xp-today-line">{lineText}{line.failed && <> · <button type="button" className="link" data-testid="xp-count-retry" onClick={retryCount}>{XP_FAIL_AR.retry}</button></>}</p>}
        action={!line.failed && !line.done && !!t && inbox.total > 0 && <button type="button" className="xg-go" data-testid="xp-open-first" onClick={openFirst}>{XP_STAGE_AR.start}</button>} />
      {toConfirm > 0 && <div className="xpp-pointer row between wrap" data-testid="xp-point-confirm"><span>{`${countAr(toConfirm, 'جلسة واحدة انتهت وتنتظر', 'جلستان انتهتا وتنتظران', 'جلسات انتهت وتنتظر', 'جلسة انتهت وتنتظر')} تأكيدك.`}</span><button type="button" className="btn ghost sm" onClick={() => goView('sessions')}>أكّد الحضور</button></div>}
      {dayLive && <div className="xpp-pointer row between wrap" data-testid="xp-point-day"><span>{XP_VIEW_AR.today}</span><button type="button" className="btn sm" onClick={() => goView('sessions')}>{XP_VIEW_AR.todayOpen}</button></div>}

      {/* الصندوق الواحد (قرار المالك 2026-12-13): كل ما ينتظر الخبير مرة واحدة تحت شرائح نوع بعددها، وكل بند يفتح سطح قراره القائم.
          الأقسام أدناه أجزاؤه، تُخفى بالشريحة ولا تُفك فيبقى عدّها حيًّا */}
      {!judge && <section className="xpp-inbox" aria-labelledby="xp-inbox" data-testid="xp-inbox">
        <h2 className="sr-only" id="xp-inbox">{XP_INBOX_AR.section}</h2>
        <div className="xpp-fline">
          {chips.length > 2 && <SegRadio label={XP_INBOX_AR.kinds} testid="xp-inbox-kinds" className="xpp-seg xpp-inbox-kinds" value={inboxK} options={phone ? bareAll(chips, XP_INBOX_AR) : chips} onChange={pickInbox} />}
          {phone && (orgPicks.length > 0 || cohortPick) && <button type="button" className="xpp-fbtn" aria-expanded={filterOn} onClick={() => setFilterOn(!filterOn)} data-testid="xp-filter-open">{scopeName ? XP_PEOPLE_AR.filtered(scopeName) : XP_PEOPLE_AR.filter}</button>}
        </div>
        {/* على الهاتف الجهات في «تصفية» لا في شاشة البداية، بأعدادها ومرشحها نفسه */}
        {phone && filterOn && orgPicks.length > 0 && <div className="xpp-fgroup" role="group" aria-label={XP_STAGE_AR.orgs} data-testid="xp-filter-orgs">{orgPicks.map((o) => <button key={o.key} type="button" aria-pressed={o.sel ? o.sel === cohort : undefined} className={o.sel && o.sel === cohort ? 'on' : ''} onClick={() => pickOrg(o)}>{o.name} <small>{o.n}</small></button>)}</div>}
        {/* الدفعة لكل أنواع العمل لا للقرارات وحدها، وعددها مع كل اختيار، والاختيار في العنوان */}
        {cohortPick && (!phone || filterOn) ? <div className="row wrap xpp-cohorts"><SegRadio label={XP_SCOPE_AR.cohort} testid="xp-cohort-filter" value={orgOn ? '' : cohort} options={[['', XP_SCOPE_AR.all], ...cohorts.map((c) => [c.id, c.name])]} onChange={pickCohort} /></div> : null}
        {noScope && <p className="small muted" role="alert" data-testid="xp-cohort-failed">{cohortQ.startsWith('org:') ? XP_SCOPE_AR.failedOrg : XP_SCOPE_AR.failed} <button type="button" className="link small" onClick={() => { bump('reviews', 'mine'); if (d.scope_error) load(true); }}>{XP_SCOPE_AR.retry}</button></p>}
        {outside > 0 && <p className="small muted" role="note" data-testid="xp-cohort-outside">{(orgOn ? XP_SCOPE_AR.outsideOrg : XP_SCOPE_AR.outside)(outside)} <button type="button" className="link small" onClick={() => pickCohort('')}>{orgOn ? XP_SCOPE_AR.clearOrg : XP_SCOPE_AR.clear}</button></p>}
        {phone && !filterOn && cohort && !orgOn && !(outside > 0) && !noScope && <p className="small muted">{XP_PEOPLE_AR.only(scopeName)} <button type="button" className="link small" onClick={() => pickCohort('')}>{XP_SCOPE_AR.clear}</button></p>}
        {!phone && (inbox.total > 0 || inbox.by.reading > 0) && <CountDefs />}
      </section>}
      {!inboxK && pointer(inbox.by.f360, XP_VIEW_AR.f360, 'f360')}
      {!inboxK && pointer(boxQ?.raters || 0, XP_VIEW_AR.raters, 'raters')}

      {/* العروض التي تنتهي خلال ست ساعات شريط فوق القرارات (الأقرب انتهاءً أولًا)، والبقية تحتها */}
      {offerSection(offers.urgent, { id: 'xp-offers', title: XP_INBOX_AR.offerSoonTitle, urgent: true })}

      {schedule && (
        <section className="card stack" aria-labelledby="xp-schedule" data-testid="xp-schedule-step">
          <h2 className="as-h3" id="xp-schedule">{CONTACT_AR.session}: {schedule.name}</h2>
          <p className="small muted">{CONTACT_AR.afterAccept}</p>
          <SessionForm pid={schedule.pid} requestId={schedule.requestId} autoFocus onDone={(r) => { say(`${schedule.name}: ${r?.message || CONTACT_AR.sent}`); setSchedule(null); if (r?.recorded) load(true); }} />
          <div className="row"><button type="button" className="btn ghost sm" onClick={() => setSchedule(null)}>لاحقًا</button></div>
        </section>
      )}

      <div hidden={!shows('reviews')}><Guard key={`reviews${mounts.reviews || 0}`} title={XP_QUEUE_AR.decisions} onFail={crash('reviews', ['reviews'])}><AdvisorReviews initial={pre.reviews} readOpen={readOpen} readAt={phone ? readAt : null} bulkAt={phone ? bulkAt : null} rev={revs.reviews} onSettled={settled} onReturned={addReturned} onDecide={openDecide} onFile={openFile} reveal={reveal} onTally={setTally} onData={setReviewsD} onFail={(v) => mark('reviews', v)} kind={inboxK} changes={changes} box={boxQ} cohort={cohort} count={sectionCount(inbox, inboxK)} work={work} onLost={sentLost} onLate={sentLate} /></Guard></div>
      {offerSection(offers.later, { id: offers.urgent.length ? 'xp-offers-later' : 'xp-offers', title: XP_INBOX_AR.offerTitle })}
      {/* طلبات الرأي الثاني المسندة إليه (الوثيقة الحية، المرحلة الرابعة): مستقلة عن مشاركيه، ولا تظهر إلا حين تُسند */}
      <div hidden={!shows('second') || !!cohort}><Guard key={`second${mounts.second || 0}`} title={ITEM_KIND_AR.second.name} onFail={crash('second', ['second'])}><SecondOpinionInbox initial={pre.second} rev={revs.second} onCount={onSecond} onFail={(v) => mark('second', v)} onData={keep('second')} /></Guard></div>
      {/* «تحكيمي» (لجنة التحكيم، المرحلة الثالثة): لا يظهر إلا لمن له دعوة أو بنود، فاللجنة المطفأة لا تغيّر اللوحة.
          دعوة التحكيم وبنوده عمل بمهلة، والقسم لا يظهر أصلًا لغير المدعو */}
      <div id="xp-panel" hidden={!shows('panel') || orgOn}><Guard key={`panel${mounts.panel || 0}`} title={XP_INBOX_AR.kind.panel} onFail={crash('panel', ['panel_calls', 'panel_items'])}><PanelWork rev={revs.panel} focused={judge} cohort={orgOn ? '' : cohort} onCount={onPanel} onRead={() => hear('panel')} onFail={(v) => mark('panel', v)} onCalls={keep('panel_calls')} onItems={keep('panel_items')} initialCalls={pre.panel_calls || (bundled('panel_calls') ? { success: true, calls: [] } : undefined)} initialItems={pre.panel_items || (bundled('panel_items') ? { success: true, total: 0 } : undefined)} /></Guard></div>
      <div hidden={!shows('peer')}><Guard key={`peers${mounts.peers || 0}`} title={XP_INBOX_AR.kind.peer} onFail={crash('peers', ['peers'])}><PeerQueue initial={pre.peers} rev={revs.peers} onChanged={settled} cohort={cohort} onCount={(x) => { setPeerItems(x); hear('peers'); }} onRule={setPeersRule} onFail={(v) => mark('peers', v)} /></Guard></div>
      <div hidden={!shows('book')}><Guard key={`bookq${mounts.bookq || 0}`} title={ITEM_KIND_AR.book_question.many} onFail={crash('bookq', ['bookq'])}><BookInbox initial={pre.bookq} rev={revs.bookq} cohort={cohort} onOpen={openQuestion} onCount={(x) => { setBookItems(x); hear('bookq'); }} onFail={(v) => mark('bookq', v)} /></Guard></div>
      {phone ? [...answerable, <div key="read" className="xi-slot" ref={setReadAt} />, ...quiet, <div key="bulk" className="xi-slot" ref={setBulkAt} />] : [...quiet, ...answerable]}

      {fresh && !judge && counted && <FirstSteps e={e} onGuide={openLib} />}
      {/* استبيان سهولة الاستخدام: يظهر حين يُطلب وحده، فمكانه «صندوقك» */}
      <Guard><SusCard call={xpCall} stateAction="xp.sus-state" submitAction="xp.sus-submit" initial={pre.sus} row={phone ? PlainRow : null} /></Guard>
      {defs && (inbox.total > 0 || inbox.by.reading > 0 || proofN > 0) && <PhoneDefs more={defs} />}

  </>);
}

export default function ExpertPortal() {
  // مظهر البوابة بما يختاره المستخدم (xp-theme.js): يُطبَّق على الجذر ما دامت البوابة معروضة، دخولًا ولوحةً
  const [theme, setTheme] = useThemePref();
  const invite = useAddressOnce(invited, dropInvite);
  const pending = invite && !invite.broken;
  const [screen] = useState(() => parseXpRoute(location.pathname, location.search).screen || null);
  const [inside, setInside] = useState(() => !pending && !!xpSession.get());
  const [err, setErr] = useState(invite?.broken ? INVITE_BROKEN : '');
  useDevicesLink(inside, xpCall, 'xp');
  useEffect(() => {
    if (!pending) return;
    xpCall('xp.auth-verify', invite).then((r) => {
      if (r.success) { xpSession.set(r.token); setInside(true); }
      // رمز لا يطابق يعني أن دعوة أحدث أو رمز دخول طُلب بعده حلّ محله: الرابط لم يعد صالحًا، لا «رمز غير صحيح» كتبه الخبير
      else setErr(['used', 'expired', 'code'].includes(r.code) ? INVITE_STALE : r.message);
    });
  }, []);
  if (pending && !inside && !err) return <DashboardSkeleton />;
  // شاشة العرض نافذة مستقلة بلا لوحة: لا يُحمَّل معها عمل الخبير ولا يظهر على الشاشة الكبيرة
  if (inside && screen) return <React.Suspense fallback={null}><HallDisplay cohortId={screen} call={hallCall} /></React.Suspense>;
  // إن تعذّرت الدعوة يبقى بريدها معبّأً في نموذج الدخول، فيطلب الخبير رمزًا بضغطة
  return inside ? <Dashboard onOut={() => { forgetRoster(); setInside(false); }} theme={theme} onTheme={setTheme} /> : <>{err && <div className="page narrow"><div className="alert err" role="alert">{err}</div></div>}<SignIn onIn={() => { forgetRoster(); setInside(true); }} initialEmail={invite?.email} /></>;
}
