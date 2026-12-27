// ════════════════════════════════════════════════════════════════
// تطبيق القادة — توجيه المشارك حسب موقعه في الرحلة
// ════════════════════════════════════════════════════════════════
// لا موجّه مسارات: الشاشة تُشتق من حالة المشارك على الخادم.
//   بلا جلسة          ← الدخول
//   الملف لم يكتمل    ← الملف الشخصي
//   القياس لم يُرسل   ← تحديد المستوى
//   غير ذلك           ← الرحلة
// المسارات في الرابط: /verify من بريد الدخول، و/org لمنسق الجهة، و/v/<الرقم> للتحقق من شهادة،
// و/rate?t= لتقدير المدير أو الزميل في القياس البعدي، و/expert لطلب الانضمام إلى شبكة الخبراء، و/offer?t= لرد الخبير على طلب خدمة، و/x للوحة الخبير.
import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { OPEN_BOOK } from './guide-reply.js';
import Ico from './Ico.jsx';
import { flagsOf, shownView } from './features.js';
import { bootPreload, call, session, setExpiredHandler, signOut } from './api.js';
import { askSignOut } from './SignOutDialog.jsx';
import { clearHallPending } from './hall-pending.js';
import { onEcoNotice, takeEcoNotice } from './eco-ask.js';
import { ecoGlint, ecoPhase } from './eco-frame.js';
import logo from './milestone-impact-inverted.svg';
import { MasterLink } from './BrandMark.jsx';
import './eco.css';
import { SITES } from '../../supabase/functions/_shared/sites.js';
import { OnboardingRail, OnboardingWelcome, onboardingStep } from './Onboarding.jsx';
import { tabFromSearch } from './deeplink.js';
import { lazyView, noteView, urlForView } from './reload-view.js';
import { appUpdate, reloadOnNavigate } from '../../shared/ui/app-update.js';
import { replayViewEnter } from '../../shared/ui/view-enter.js';
import { welcomeSeen } from './api.js';
import Journey from './screens/Journey.jsx';
// «استشارة»: المدخل الواحد للعون في كل شاشة من رحلة المشارك المعتمد (ConsultLauncher.jsx، تصور 2026-12-10 م1)
import ConsultLauncher from './screens/ConsultLauncher.jsx';
import { consultShown } from './consult.js';
const Handbook = lazyView(() => import('./screens/Handbook.jsx'));
// شاشات قبل الرحلة (الدخول، الملف، القياس، الرسم) لا يحتاجها مشارك في رحلته عند الفتح، فلكل منها قطعته. ملف الدخول
// يُطلب مع إقلاع التطبيق للجميع بالتوازي (signInFile أدناه): الزائر لا ينتظر رحلة ثانية بعد رسم التطبيق، وصاحب
// الجلسة الذي ينقطع اتصاله يجد «ادخل بحساب آخر» جاهزة، فالملف لا يُجلب بلا اتصال
const signInFile = () => import('./screens/SignIn.jsx');
const SignIn = lazyView(signInFile);
signInFile().catch(() => { /* lazyView يعيد المحاولة عند الرسم */ });
const Profile = lazyView(() => import('./screens/Profile.jsx'));
const MyData = lazyView(() => import('./screens/MyData.jsx'));
const Assessment = lazyView(() => import('./screens/Assessment.jsx'));
const paywallFile = () => import('./screens/Paywall.jsx');
const Paywall = lazyView(paywallFile);
const AwaitingApproval = lazyView(() => paywallFile().then((m) => ({ default: m.AwaitingApproval })));
const SponsorshipPending = lazyView(() => paywallFile().then((m) => ({ default: m.SponsorshipPending })));
// المنظومة: تُحمَّل عند أول ضغطة على معيّن الشعار (EcoGate.jsx)
const EcoGate = lazyView(() => import('./EcoGate.jsx'));
const LabScreen = lazyView(() => import('./screens/Lab.jsx'));
const OrgPortal = lazyView(() => import('./screens/OrgPortal.jsx'));
const Verify = lazyView(() => import('./screens/Verify.jsx'));
const PublicLeader = lazyView(() => import('./screens/LeaderPage.jsx'));
import { CheckIn } from './screens/Activities.jsx';
import { checkinKeep, receiptFor, signInNote } from './checkin.js';
const Impact = lazyView(() => import('./screens/Impact.jsx'));
const Messages = lazyView(() => import('./screens/Messages.jsx'));
const Feedback360 = lazyView(() => import('./screens/Feedback360.jsx'));
const Feedback360Entry = lazyView(() => import('./screens/Feedback360.jsx').then((m) => ({ default: m.Feedback360Entry })));
const Rater = lazyView(() => import('./screens/Rater.jsx'));
const Sponsor = lazyView(() => import('./screens/Sponsor.jsx'));
const SharedInitiative = lazyView(() => import('./screens/SharedInitiative.jsx'));
const Outcome = lazyView(() => import('./screens/Outcome.jsx'));
const Agree = lazyView(() => import('./screens/Agree.jsx'));
const ExpertApply = lazyView(() => import('./screens/ExpertApply.jsx'));
const ExpertOffer = lazyView(() => import('./screens/ExpertOffer.jsx'));
const ExpertPortal = lazyView(() => import('./screens/ExpertPortal.jsx'));
import AccountSwitch from './AccountSwitch.jsx';
import { gateDone, hasAccess, impactNeedsBaseline, impactOpen, seatHold } from './gates.js';
import { labKey } from './lab-key.js';
import { openedOf } from './level-state.js';
import RetakeOpen from './RetakeOpen.jsx';
import { clearAttribution } from './attribution.js';
import { UNEXPECTED_ERROR } from '../../supabase/functions/leaders-api/labels.js';
import SponsorNote from './SponsorNote.jsx';
const Capstone = lazyView(() => import('./screens/Capstone.jsx'));
const LevelProof = lazyView(() => import('./screens/LevelProof.jsx'));
const Katon = lazyView(() => import('./screens/Katon.jsx'));
const HallScreen = lazyView(() => import('./screens/Hall.jsx'));
const LiveTour = lazyView(() => import('./LiveTour.jsx'));
import TopBar from './TopBar.jsx';
import { captureDemoLink, DemoConflict, demoPending, dropDemoLink, EcoFromConflict, tourMode } from './tour-gate.jsx';
import { askEcoFrom, ECO_FROM_TEXT, ecoFromPending } from './eco-from.js';
import { captureTryLink, TRY_GONE, TryLinkAsk, TryLinkGone } from './TryLink.jsx';
import DemoBar from './DemoBar.jsx';
const Legal = lazyView(() => import('./screens/Legal.jsx'));
// يُنتظر مع الوثيقة فلا تزيح قائمته نصًا بدأت قراءته، وتعذّر حزمته يعرضها بلا قائمة
const noGuide = { default: () => null };
const LegalGuide = lazyView(() => import('./screens/LegalGuide.jsx').then((m) => m || noGuide, () => noGuide));
import Consent, { PolicyBanner } from './Consent.jsx';
import { LEGAL_PATH } from '../../supabase/functions/leaders-api/labels.js';
import { ErrorBox, JourneySkeleton } from './ui.jsx';
import { autoReboot, isTransient, reconnectCopy } from './reconnect.js';
import { lastJourney, savedAtAr, STAGE_STATE_AR } from './last-journey.js';
import { PHASES } from './labels.js';
import { MESSAGES_TEXT } from '../../supabase/functions/leaders-api/labels.js';
import { SectionBoundary } from './ErrorBoundary.jsx';
import { useModalFocus } from '../../shared/ui/modal-focus.js';
import { groupLocked } from './nav-group.js';
// الشاشات الثقيلة أو النادرة تُحمَّل كسولًا (قطعة لكل منها) فتصغر قطعة الدخول؛ Suspense في main.jsx
// lazyView (reload-view.js): ملف قسم حذفه نشر أحدث يُعاد بمحاولة ثانية ثم إعادة تحميل واحدة إلى القسم المطلوب


const SectionLoading = () => <div className="center-load"><div className="spinner" aria-label="جارٍ التحميل" /></div>;

// هوية الجهة بجانب شعار Milestone: الشعار يُجلب مرة ويُحفظ على الجهاز بنسخته
const LOGO_KEY = 'mi_leaders_org_logo';
function OrgMark({ org }) {
  const [src, setSrc] = useState(null);
  useEffect(() => {
    if (!org?.logo_v) { setSrc(null); return; }
    try {
      const saved = JSON.parse(localStorage.getItem(LOGO_KEY) || 'null');
      if (saved?.v === org.logo_v) { setSrc(saved.logo); return; }
    } catch { /* التخزين غير متاح: نجلبه */ }
    let live = true;
    call('org.logo').then((r) => {
      if (!live || !r.success || !r.logo) return;
      setSrc(r.logo);
      try { localStorage.setItem(LOGO_KEY, JSON.stringify({ v: org.logo_v, logo: r.logo })); } catch { /* يكفي العرض */ }
    });
    return () => { live = false; };
  }, [org?.logo_v]);
  if (!org) return null;
  return (
    <span className="org-mark" title={org.name}>
      {src ? <img src={src} alt={org.name} /> : <b>{org.short_name || org.name}</b>}
    </span>
  );
}

// أيقونات التنقل: خط واحد بسماكة واحدة، تأخذ لون النص
const ICONS = {
  home: 'M3 11.5 12 4l9 7.5M5.5 10v9.5h4.5v-6h4v6h4.5V10',
  handbook: 'M4 5.5C6.5 4.2 9.5 4.2 12 5.5v14c-2.5-1.3-5.5-1.3-8 0v-14ZM12 5.5c2.5-1.3 5.5-1.3 8 0v14c-2.5-1.3-5.5-1.3-8 0',
  lab: 'M9.5 3.5h5M10.5 3.5v5.5L5 18.5A1.5 1.5 0 0 0 6.3 20.5h11.4a1.5 1.5 0 0 0 1.3-2L13.5 9V3.5M7.5 14.5h9',
  capstone: 'M5 3.5h10l4 4v13H5v-17ZM15 3.5v4h4M8.5 12h7M8.5 15.5h7M8.5 8.5h3',
  katon: 'M4 6.5h16M4 12h10M4 17.5h7M17 14.5l2 2 3.5-4',
  hall: 'M3 20.5h18M5 20.5v-6.5h14v6.5M8 14V9.5M16 14V9.5M12 3.5 4 9.5h16L12 3.5Z',
  impact: 'M4 19.5h16M6.5 16V12M11 16V8.5M15.5 16v-5M20 5.5l-5 4-3.5-2.5L6 10.5',
  profile: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20.5c1.2-3.6 4.2-5.5 7.5-5.5s6.3 1.9 7.5 5.5',
  soon: 'M6 10.5h12v10H6v-10ZM8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3M12 14.5v2.5',
};
const Icon = ({ name }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[name]} /></svg>
);

// التنقل الواحد للمنصة: تبويبات في الشريط العلوي على الحاسب والتابلت، وشريط سفلي على الهاتف
function Nav({ items, view, onGo, className }) {
  // القسم المقفل يقول سبب قفله عند لمسه: الزر المعطّل صامت على الهاتف، وtitle لا يظهر باللمس
  const [hint, setHint] = useState('');
  useEffect(() => { if (!hint) return undefined; const t = setTimeout(() => setHint(''), 4000); return () => clearTimeout(t); }, [hint]);
  return (
    <nav className={className} aria-label="أقسام المنصة">
      {hint && <p className="nav-hint" role="status">{hint}</p>}
      {items.map((it) => (
        <button key={it.key} type="button" data-tour={`nav-${it.key}`} data-tour-holds={it.holds?.join(' ')} className={`nav-item${it.locked ? ' locked' : ''}`} aria-current={view === it.key ? 'page' : undefined}
          aria-disabled={it.locked ? true : undefined} title={it.locked || undefined} aria-label={it.locked ? `${it.label}: ${it.locked}` : undefined}
          onClick={() => (it.locked ? setHint(it.group ? `${it.locked}.` : `«${it.label}» ${it.locked}`) : onGo(it.key))}>
          <Icon name={it.key} /><span>{it.label}{it.locked && <i className="nav-lock" aria-hidden="true"><Ico name="lock" size="12" /></i>}</span>
        </button>
      ))}
    </nav>
  );
}

// الحرف الأول من الاسم: الحروف العربية تتصل فيما بينها، فحرفان يُقرآن كلمة
const initials = (name = '') => name.trim().charAt(0);

// /org و/org/verify: بوابة منسق الجهة، بجلسة مستقلة عن المشارك
const isOrgPortal = () => location.pathname === '/org' || location.pathname.startsWith('/org/');

// /v/<الرقم>: التحقق العام من شهادة، بلا دخول
const isVerify = () => location.pathname === '/v' || location.pathname.startsWith('/v/');

export default function App() {
  // حبس التركيز في كل نافذة aria-modal من مكان واحد مع لوحة الإدارة (shared/ui/modal-focus.js)، ومنها نوافذ الكتاب الأم
  // في لوحة الخبير («اقتراح تعديل» والتعليقات): يُركَّب قبل اختيار البوابة فيشمل البوابات كلها
  useModalFocus();
  if (isVerify()) return <Shell tag="التحقق من الشهادات"><Verify /></Shell>;
  // /p/<المعرّف>: «صفحة القائد» العامة، بلا دخول، يفتحها القائد بنفسه (LeaderPage.jsx)
  if (location.pathname.startsWith('/p/')) return <Shell tag="صفحة القائد" back={false}><PublicLeader /></Shell>;
  if (location.pathname === '/rate') return <Shell tag="تقدير الأثر" back={false}><Rater /></Shell>;
  if (location.pathname === '/sponsor') return <Shell tag="تأييد المبادرة" back={false}><Sponsor /></Shell>;
  // وثيقة مبادرة مشاركة برابط خاص من صاحبها (Share.jsx)، بلا حساب
  if (location.pathname === '/i') return <Shell tag="وثيقة مبادرة" back={false}><SharedInitiative /></Shell>;
  if (location.pathname === '/agree') return <Shell tag="اتفاق التعلم" back={false}><Agree /></Shell>;
  if (location.pathname === '/outcome') return <Shell tag="تأكيد أثر المبادرة" back={false}><Outcome /></Shell>;
  if (location.pathname === '/expert') return <Shell tag="شبكة الخبراء"><ExpertApply /></Shell>;
  if (location.pathname === '/offer') return <Shell tag="طلب خدمة"><ExpertOffer /></Shell>;
  // /x وروابطها العميقة (/x/p/<مشارك>): xp-route.js
  if (location.pathname === '/x' || location.pathname.startsWith('/x/')) return <Shell tag="لوحة الخبير" home="/x"><ExpertPortal /></Shell>;
  if (location.pathname === LEGAL_PATH.index || location.pathname.startsWith(`${LEGAL_PATH.index}/`)) return <Shell tag="الخصوصية والشروط"><Legal /><LegalGuide /></Shell>;
  if (isOrgPortal()) return <Shell tag="لوحة الجهة" home="/org"><OrgPortal /></Shell>;
  // رابط لا تعرفه المنصة: صفحة تقول ذلك وتدل على الرئيسية، بدل صفحة الدخول تحت عنوان خاطئ
  if (!PARTICIPANT_PATHS.includes(location.pathname)) return <Shell tag="صفحة غير موجودة"><NotFound /></Shell>;
  return <Participant />;
}

// مسارات تطبيق المشارك نفسه: الرئيسية، ورابط الدخول من البريد
// رمز الحضور الممسوح قبل الدخول: إيصاله يُحفظ في الجهاز (checkin.js)، فيُسجَّل الحضور بعد الدخول ولو فُتح رابط البريد في تبويب آخر
const PARTICIPANT_PATHS = ['/', '/verify', '/index.html'];

function NotFound() {
  return (
    <div className="page narrow">
      <section className="card stack" style={{ textAlign: 'center' }}>
        <h1 style={{ fontSize: 'var(--fs-h3)' }}>هذه الصفحة غير موجودة</h1>
        <p className="muted">قد يكون الرابط ناقصًا أو قديمًا. إن وصلك في رسالة فانسخه كاملًا وجرّب مرة أخرى.</p>
        <div className="row" style={{ justifyContent: 'center' }}><a className="btn" href="/">بوابة المشاركين</a></div>
        <p className="small"><a className="link" href="/expert">بوابة الخبراء</a> · <a className="link" href="/org">بوابة الجهات</a></p>
      </section>
    </div>
  );
}

// رابط الوثائق القانونية في كل تذييل: المشارك والمقيّم والراعي والخبير والمنسق
const LegalLink = () => <a className="link small" href={LEGAL_PATH.index}>الخصوصية والشروط</a>;

// الرجوع من الصفحات المستقلة (طلب الخبير، لوحة الخبير، لوحة الجهة، الوثائق، التحقق من شهادة): من جاء من داخل المنصة
// يعود إلى حيث كان، ومن فتح الرابط مباشرة يذهب إلى رئيسيتها. بلا هذا لا مخرج من الصفحة إلا زر المتصفح.
// ownHome: لوحة لها رئيسيتها (الجهة والخبير): «رجوع» لمن جاء من داخل المنصة وحده، ولا «الرئيسية» إلى دخول المشارك
function BackLink({ ownHome = false }) {
  const inside = typeof document !== 'undefined' && document.referrer.startsWith(location.origin) && history.length > 1;
  if (ownHome && !inside) return null;
  return (
    <a className="topbar-back" href="/" onClick={(e) => { if (inside) { e.preventDefault(); history.back(); } }}>
      <span aria-hidden="true">→</span> {inside ? 'رجوع' : 'الرئيسية'}
    </a>
  );
}

// صفحة دخول المشارك هي رئيسية النطاق، فلا رجوع لها داخل المنصة: من جاء من صفحة في المنصة يعود إليها،
// ومن فتحها مباشرة يذهب إلى الموقع العام
const SITE_URL = SITES.mi;
function SiteBackLink() {
  const inside = typeof document !== 'undefined' && document.referrer.startsWith(location.origin) && history.length > 1;
  return (
    <a className="topbar-back" href={SITE_URL} onClick={(e) => { if (inside) { e.preventDefault(); history.back(); } }}>
      <span aria-hidden="true">→</span> {inside ? 'رجوع' : 'الموقع الرئيسي'}
    </a>
  );
}

// back=false لصفحات الرمز التي تصل أصحابها بالبريد (المقيّم، والراعي، وتأكيد الأثر): ليسوا مشاركين،
// ورئيسية المنصة صفحة دخول المشارك فلا تعنيهم
// home: البوابة التي لها رئيسيتها (لوحة الجهة /org، ولوحة الخبير /x): الشعار يعيد إليها، ولا «رجوع» يقود إلى دخول
// المشارك، فهي ليست صفحته (التدقيق 2026-11-10، البند 8.4)
function Shell({ tag, back = true, home = null, children }) {
  // عنوان التبويب يسمّي الصفحة: «لوحة الخبير · رحلة القادة» بدل عنوان واحد لكل الصفحات
  useEffect(() => { document.title = `${tag} · رحلة القادة`; }, [tag]);
  return (
    <>
      <a className="skip-link" href="#main">تخطَّ إلى المحتوى</a>
      {/* ترويسة الأدوار كلها (TopBar.jsx): أفعال حساب الخبير والجهة تصل آخرها من شاشتها بـ HeaderActions */}
      {/* العلامة المؤيَّدة: رمز اللوحة واسمها أولًا وهما بيتها، وشعار المنظومة الأم في آخر الترويسة إلى الموقع الأم */}
      <TopBar tag={tag} end={back && <BackLink ownHome={!!home} />} masterHref={SITE_URL} legalHref={LEGAL_PATH.index}
        tagHref={home || (back ? '/' : undefined)} tagLabel={home ? tag : `${tag}: الرئيسية`}
        master={<span className="topbar-brand"><MasterLink src={logo} href={home || back ? SITE_URL : null} /></span>}>
        {/* البوابات المستقلة (الخبير والجهة والمقيّم...) قسم واحد: خطؤها لا يُسقط الترويسة ولا التذييل */}
        <main id="main" tabIndex={-1}><SectionBoundary key={tag} onHome={home ? () => { location.href = home; } : null} homeLabel="الرئيسية">{children}</SectionBoundary></main>
        <footer className="foot">© Milestone Impact. جميع الحقوق محفوظة. <LegalLink /></footer>
      </TopBar>
    </>
  );
}

// «جارٍ إعادة الاتصال…» أو «لا اتصال بالإنترنت»: حالة لا خطأ، والإعادة تلقائية، والزر يعجّلها
// working: إعادة تلقائية جارية الآن، فالزر معطل بـ«جارٍ المحاولة…» بدل ضغطة لا أثر لها. code رمز آخر إخفاق (الشبكة أو الخادم)
// آخر ملخص رحلة معروف (last-journey.js، المرحلة 3 البند 5): المراحل وحالها ونسبة الإنجاز كما حُفظت في آخر فتح ناجح، بسطر
// «آخر ما عُرف، للقراءة فقط» ووقته. لا زر فيه ولا رابط: الأفعال كلها تنتظر عودة الاتصال
function LastKnown({ summary }) {
  if (!summary?.stages?.length) return null;
  return (
    <section className="card stack last-known" aria-label="آخر ما عُرف من رحلتك" data-testid="last-known">
      <div className="row last-known-head">
        <b>رحلتك</b>
        <span className="spacer" />
        <span className="small muted">{summary.progress}% من الرحلة</span>
      </div>
      <p className="small muted last-known-note">آخر ما عُرف، للقراءة فقط · {savedAtAr(summary.at)}</p>
      {PHASES.map((ph) => {
        const list = summary.stages.filter((st) => st.p === ph.key);
        if (!list.length) return null;
        return (
          <div key={ph.key} className="last-known-phase">
            <span className="small muted">{ph.title}</span>
            <ul>
              {list.map((st) => <li key={st.k} className={`lk-${st.s}`}><span>{st.t}</span><span className="small muted">{STAGE_STATE_AR[st.s]}</span></li>)}
            </ul>
          </div>
        );
      })}
      <p className="small muted">الإجراءات تعود حين يعود الاتصال.</p>
    </section>
  );
}

function Reconnecting({ online, code, working, onRetry, onOther, last }) {
  const t = reconnectCopy(online, code);
  const [tapped, setTapped] = useState(false);
  const busy = tapped || working;
  const now = async () => { setTapped(true); try { await onRetry(); } finally { setTapped(false); } };
  return (
    <div className="page narrow stack reconnect" role="status" aria-live="polite">
      <div className="card stack reconnect-card">
        {online !== false && <div className="spinner" aria-hidden="true" />}
        <h2>{t.title}</h2>
        <p className="muted">{t.line}</p>
        <div className="row">
          <button className="btn sm ghost" onClick={now} disabled={busy}>{busy ? 'جارٍ المحاولة…' : 'حاول الآن'}</button>
        </div>
      </div>
      <LastKnown summary={last} />
      <button className="link small" onClick={onOther}>ادخل بحساب آخر</button>
    </div>
  );
}

function Participant() {
  const [me, setMe] = useState(null);
  const [booting, setBooting] = useState(true);
  // عدد غير المقروء في مركز الرسائل: من me عند الإقلاع، ويحدّثه القسم نفسه
  const [unread, setUnread] = useState(0);
  useEffect(() => { if (typeof me?.messages_unread === 'number') setUnread(me.messages_unread); }, [me?.messages_unread]);
  // home | profile | handbook | capstone | hall | impact | lab؛ ورابط البريد /?tab=profile يفتح قسمه مباشرة (deeplink.js)
  const [view, setView] = useState(() => {
    const link = tabFromSearch(location.search);
    if (!link) return 'home';
    history.replaceState({ view: link.view }, '', location.pathname + link.search + location.hash);
    return link.view;
  });
  const viewRef = useRef(view);
  viewRef.current = view;
  // القسم المطلوب لإعادة التحميل بعد فشل ملفه (reload-view.js): يعود المشارك إليه لا إلى «رحلتي»
  noteView(view);
  // قياس الزيارات (قرار المالك 2026-11-29): اسم القسم وحده مسارًا افتراضيًا، بلا معرّف ولا رمز. /analytics.js (data-spa) يتجاهل التكرار
  const signedIn = !!me;
  useEffect(() => {
    if (typeof window.miTrackView !== 'function') return undefined;
    const id = setTimeout(() => window.miTrackView(signedIn ? `/${String(view).replace(/[^a-z0-9-]/gi, '')}` : '/entry'), 600);
    return () => clearTimeout(id);
  }, [view, signedIn]);
  // حركة دخول القسم عند كل تنقل (ومنه زر الرجوع)، لا عند أول رسم: شاشة الدخول لها حركتها
  const enteredRef = useRef(false);
  useEffect(() => {
    if (!enteredRef.current) { enteredRef.current = true; return; }
    replayViewEnter();
  }, [view]);
  useEffect(() => {
    // العودة من طبقة المنظومة إلى القسم نفسه لا تغيّر موضع الصفحة
    const back = (e) => { const v = e.state?.view || 'home'; const same = v === viewRef.current; setView(v); if (!same) window.scrollTo({ top: 0 }); };
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, []);
  const resetUserRef = useRef(() => {});   // resetUser أدناه: يقرؤه معالج انتهاء الجلسة المسجَّل مرة
  const [lab, setLab] = useState(null);       // أدوات المختبر المفتوحة للمشارك، ونقاطه
  const [labOpen, setLabOpen] = useState(null);
  const [verifyError, setVerifyError] = useState('');
  const [bootError, setBootError] = useState('');   // فشل جلب الرحلة والجلسة باقية: يُعرض بإعادة محاولة لا بشاشة الدخول
  // إخفاق عابر في الإقلاع (شبكة، أو خدمة مشغولة): «جارٍ إعادة الاتصال…» وإعادة تلقائية، لا طريق مسدود (reconnect.js، ش9)
  const [reconnect, setReconnect] = useState(false);
  const [rebootTries, setRebootTries] = useState(0);
  // «ادخل بحساب آخر» من شاشة الإخفاق: شاشة الدخول والجلسة القائمة باقية حتى ينجح الدخول الجديد (لا مسح بخطأ شبكة)
  const [switching, setSwitching] = useState(false);
  const [reconnectCode, setReconnectCode] = useState(null);   // رمز آخر إخفاق عابر: نص الحالة يتبعه (reconnectCopy)
  const [rebooting, setRebooting] = useState(false);          // إقلاع جارٍ الآن (للزر «حاول الآن»)
  const booting1 = useRef(false);
  // جيل الإقلاع: يزيد حين يبدأ الدخول بحساب آخر وحين ينجح. إقلاع بدأ في جيل سابق لا يطبّق نتيجته (جلسة قديمة قد تصل بعد
  // دخول سريع بمفتاح المرور أو Google، فتُعرض رحلة الحساب السابق بتوكن الحساب الجديد)
  const bootGen = useRef(0);
  const startSwitch = () => { bootGen.current += 1; setSwitching(true); };
  const [linkChoice, setLinkChoice] = useState(null);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [install, setInstall] = useState(null);   // حدث التثبيت المؤجل من المتصفح
  // رمز حضور الورشة من مسح QR: /?checkin=...
  // رابط العرض من لوحة الإدارة: يُلتقط قبل أي شيء
  const [demo, setDemo] = useState(() => captureDemoLink() || demoPending());
  // رابط تجربة حساب العرض (/#try=...): رمزه يُلتقط مرة ويُبدَّل بجلسة في الإقلاع. tryGone: الرابط لا يفتح (انتهى أو أُلغي أو
  // خاطئ، أو تعذّر الاتصال) فتُعرض رسالته. demoShared: الجلسة بدأها رابط، فتقول الشارة إن الحساب يشترك فيه غيره
  const tryToken = useRef(undefined);
  if (tryToken.current === undefined) tryToken.current = captureTryLink();
  const [tryGone, setTryGone] = useState(null);
  // tryAsk: على الجهاز جلسة قائمة، فيُسأل صاحبها قبل أن يستبدلها الرابط (لا يخرجه رابط أُرسل إليه من حسابه بصمت)
  const [tryAsk, setTryAsk] = useState(false);
  const tryOk = useRef(false);
  const [demoShared, setDemoShared] = useState(false);
  // { t } رمز ممسوح، أو { r, exp, title } إيصال مسح قبل الدخول، أو { error } رفض لحظة المسح، أو { t, kept } رمز حُفظ
  // احتياطًا (قبل ترحيل الإيصال أو انقطاع الشبكة)
  const [checkin, setCheckin] = useState(() => {
    const t = new URLSearchParams(location.search).get('checkin');
    if (t) { history.replaceState(null, '', '/'); return { t }; }
    return checkinKeep.get();
  });
  // مسح بلا دخول (أو بجلسة انتهت): الخادم يتحقق من الرمز الآن ويعطي إيصالًا، فلا ينتهي الرمز أثناء الدخول (W1)
  const scanning = !!checkin?.t && !checkin.kept && !me && (!session.get() || !booting);
  useEffect(() => {
    if (!scanning) return;
    let alive = true;
    receiptFor(checkin.t, call).then((c) => {
      if (!alive) return;
      if (c.error) checkinKeep.clear(); else checkinKeep.set(c);
      setCheckin(c.t ? { ...c, kept: true } : c);
    });
    return () => { alive = false; };
  }, [scanning, checkin?.t]);
  // ما ينتظر التسجيل بعد الدخول: لا الرفض ولا ما زال يُطلب إيصاله
  const pendingCheckin = checkin && !checkin.error && !scanning ? checkin : null;

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    const offer = (e) => { e.preventDefault(); setInstall(e); };
    const installed = () => setInstall(null);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    window.addEventListener('beforeinstallprompt', offer);
    window.addEventListener('appinstalled', installed);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
      window.removeEventListener('beforeinstallprompt', offer);
      window.removeEventListener('appinstalled', installed);
    };
  }, []);
  const doInstall = async () => { install.prompt(); await install.userChoice; setInstall(null); };

  const accept = useCallback((res) => {
    if (res?.token) { session.set(res.token); clearAttribution(); }
    if (res?.participant) {
      setMe(res);
      // كثير من الردود يحمل الحساب بلا هذه العلامة (حفظ الملف، إرسال القياس): تبقى ما دام الحساب حساب العرض
      if (res.demo_shared) setDemoShared(true); else if (!res.participant.is_demo) setDemoShared(false);
    }
    // بعد الدخول تظهر الرحلة بتلاشٍ ناعم بدل القفزة من شاشة الانتقال
    if (res?.token) { document.body.classList.add('entering'); setTimeout(() => document.body.classList.remove('entering'), 700); }
  }, []);

  // الإقلاع: رابط البريد أو الجلسة المحفوظة. فشل الشبكة أو الخادم لا يُسقط الجلسة الصالحة
  // (كان يرمي إلى شاشة الدخول صامتًا فيطلب المشارك رمزًا جديدًا بلا داعٍ)
  const boot = useCallback(async () => {
    // إقلاع واحد في وقت واحد: المؤقت وحدث online والزر قد يتلاقون
    if (booting1.current) return;
    booting1.current = true;
    setRebooting(true);
    try { await bootOnceRef.current(); } finally { booting1.current = false; setRebooting(false); }
  }, []);
  const bootOnceRef = useRef(null);
  bootOnceRef.current = async () => {
    const gen = bootGen.current;
    // بدأ دخول بحساب آخر أو نجح أثناء هذا الإقلاع: لا يُطبَّق شيء من نتيجة الجلسة القديمة
    const stale = () => { if (gen === bootGen.current) return false; setBooting(false); return true; };
    setBootError('');
    // رابط البريد: /verify?e=...&t=... . بلا رابط كامل (فُتح يدويًا أو قُصّ) لا شيء يُتحقق منه، فيكمل كأي زيارة بلا خطأ
    const q = location.pathname === '/verify' ? new URLSearchParams(location.search) : null;
    if (q) history.replaceState(null, '', '/');
    if (q?.get('e') && q.get('t')) {
      const email = q.get('e'); const link = q.get('t');
      const res = await call('auth.verify', { email, link });
      if (stale()) return;
      // تعذّر الاتصال: الرابط لم يُستعمل على الأرجح لكنه زال من العنوان. بجلسة قائمة يكمل منها بإعادة الاتصال التلقائية،
      // وبلا جلسة رسالة تدل على الخطوة التالية لا «تعذّر التأكد»
      if (res.code === 'network') {
        if (session.get()) { setReconnectCode('network'); setReconnect(true); setRebootTries((n) => n + 1); }
        else setVerifyError('تعذّر إكمال الدخول من الرابط، اطلب رمزًا جديدًا من شاشة الدخول');
        setBooting(false);
        return;
      }
      // بريد جديد: اختيار الوجهة (لبريد خبير أو منسق جهة) أو الاسم يكمل في شاشة الدخول، والرابط يبقى صالحًا حتى يُنشأ الحساب
      if (res.success && res.choose_role) { setLinkChoice({ email, link, roles: res.roles }); setBooting(false); return; }
      if (res.code === 'needs_name') { setLinkChoice({ email, link, needsName: true }); setBooting(false); return; }
      if (res.success) { accept(res); setBooting(false); return; }
      // رابط مستعمل أو منتهٍ وفي الجهاز جلسة سارية: صاحبه داخل أصلًا، فيكمل منها بدل رسالة خطأ
      if (session.get()) {
        const again = await call('me');
        if (stale()) return;
        if (again.success) { accept(again); setBooting(false); return; }
      }
      setVerifyError(res.message);
      setBooting(false);
      return;
    }
    // رابط التجربة: يُبدَّل رمزه بجلسة حساب العرض. ما لا يفتح يعرض رسالته، والرمز يبقى لإعادة المحاولة إن كان العطل عابرًا
    if (tryToken.current && session.get() && !tryOk.current) { setTryAsk(true); setBooting(false); return; }
    if (tryToken.current) {
      const t = tryToken.current;
      tryOk.current = false;
      const res = await call('demo.link-open', { t });
      if (stale()) return;
      if (res.success) { tryToken.current = null; setTryGone(null); setReconnect(false); accept(res); setBooting(false); return; }
      if (TRY_GONE.includes(res.code)) tryToken.current = null;
      setTryGone({ code: res.code, message: res.message });
      setBooting(false);
      return;
    }
    if (session.get()) {
      // الفتح الأول يجمع الرئيسية في رحلة واحدة (البند 7.5)، وتأخذ الأقسام ما يخصها منه مرة واحدة
      const res = await call('me', { with_home: true });
      if (stale()) return;
      if (res.success) { setReconnect(false); setRebootTries(0); bootPreload.set(res.preload); accept(res); lastJourney.save(res, session.get()); }
      else if (res.code === 'suspended') { setReconnect(false); session.clear(); setVerifyError(res.message); }
      // عابر: «جارٍ إعادة الاتصال…» ويعيد الإقلاع وحده (autoReboot)، والجلسة باقية
      else if (isTransient(res)) { setReconnectCode(res.code); setReconnect(true); setRebootTries((n) => n + 1); }
      else if (res.code !== 'session') { setReconnect(false); setBootError(res.message || UNEXPECTED_ERROR); }   // session: أزالها الحارس في call وأظهر الدخول برسالته
      else setReconnect(false);
    }
    setBooting(false);
  };
  // إعادة الإقلاع تلقائيًا ما دام الإخفاق عابرًا، وتتوقف أثناء الدخول بحساب آخر
  useEffect(() => autoReboot({ active: reconnect && !me && !switching, tries: Math.max(0, rebootTries - 1), reboot: boot }), [reconnect, me, switching, rebootTries, boot]);
  useEffect(() => {
    // جلسة رابط تجربة انتهى رابطها أو أُلغي أثناء الاستعمال (res.link): رسالة الرابط لا «انتهت جلستك»
    setExpiredHandler((res) => {
      resetUserRef.current();
      if (res?.link) setTryGone({ code: res.link === 'expired' ? 'link_expired' : 'link_revoked', message: res.message });
      else setVerifyError('انتهت جلستك. ادخل مرة أخرى.');
    });
    boot();
  }, [boot]);

  // رابط تجربة يُلصق في صفحة مفتوحة أصلًا: تغيّر جزء الرابط لا يعيد التحميل، فيُلتقط هنا ويُفتح
  useEffect(() => {
    const on = () => {
      const t = captureTryLink();
      if (!t) return;
      tryToken.current = t;
      tryOk.current = false;
      setTryGone(null); setBooting(true); boot();
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, [boot]);

  // المختبر قسم مستقل: يظهر مدخله متى فُتح للمشارك أو لجهته شيء منه.
  // يُعاد جلبه متى تغيّر ما يحكم جواب الخادم (labKey في lab-key.js: الحق في البرنامج، ربط الجهة، الاعتماد، الحالة)،
  // فيظهر بعد الدفع أو رمز الجهة بلا إعادة تحميل، ولا يُجلب مع كل رد «me» لم يتغير فيه شيء من ذلك
  const meId = me?.participant?.id;
  const labGate = labKey(me);
  const loadLab = useCallback(async () => {
    const r = bootPreload.take('lab') || await call('lab.list');
    setLab(r.success ? { items: r.items, points: r.points } : null);
  }, []);
  useEffect(() => { if (labGate) loadLab(); else setLab(null); }, [labGate, loadLab]);
  const hasLab = !!lab?.items?.length;
  // المنظومة (eco.js): حال المشارك فيها يُجلب بعد الدخول. قبل ترحيلها أو لحساب تجريبي لا يظهر معيّن البوابة أصلًا
  const [eco, setEco] = useState(null);
  const [ecoOpen, setEcoOpen] = useState(false);
  // عبور طلبته أداة ولم تصدر تذكرته (eco-ask.js): سطر واحد بعد زوال إطار العبور، بإشعار المنصة العابر نفسه (.toast)
  const [ecoNote, setEcoNote] = useState('');
  useEffect(() => {
    const show = () => { const m = takeEcoNotice(); if (m) setEcoNote(m); };
    show();
    return onEcoNotice(show);
  }, []);
  useEffect(() => { if (!ecoNote) return undefined; const t = setTimeout(() => setEcoNote(''), 4000); return () => clearTimeout(t); }, [ecoNote]);
  const ecoDoor = useRef(null);
  // القادم من أداة بإثبات هويته (eco-from.js): يُسأل مرة بعد الإقلاع. حساب غير الداخل: يُعرض الخيار. بلا جلسة: يُعبأ حقل البريد
  const [ecoFrom, setEcoFrom] = useState(null);
  const [ecoMail, setEcoMail] = useState('');
  useEffect(() => {
    if (booting || !ecoFromPending()) return;
    askEcoFrom(!!me).then((r) => { if (r?.conflict) setEcoFrom(r.conflict); else if (r?.prefill) setEcoMail(r.prefill); });
  }, [booting]);
  const isDemo = !!me?.participant?.is_demo;
  useEffect(() => {
    setEco(null); setEcoOpen(false);
    if (!meId || isDemo) return undefined;
    let live = true;
    call('eco.state').then((r) => { if (live && r?.success && r.ready) setEco(r); }).catch(() => {});
    return () => { live = false; };
  }, [meId, isDemo]);
  const closeEco = useCallback(() => { setEcoOpen(false); requestAnimationFrame(() => ecoDoor.current?.focus({ preventScroll: true })); }, []);
  const ecoDoorEl = useCallback(() => ecoDoor.current?.firstElementChild || null, []);
  // حين يظهر المعيّن: طور تنفسه من الساعة لحظة ظهوره، ولمعة واحدة أول مرة على هذا الجهاز ثم لا تعود (eco-frame.js)
  const ecoDoorRef = useCallback((n) => {
    ecoDoor.current = n;
    if (!n) return;
    ecoPhase(n);
    if (ecoGlint(window)) n.classList.add('is-glint');
  }, []);
  // تغيير القسم يبدأ من أعلى الصفحة وينقل التركيز إلى المحتوى لقارئ الشاشة
  const go = useCallback((v, fromHistory = false, { reloadable = true } = {}) => {
    // تحديث متاح (المرحلة 5 البند 4): أول تنقل داخلي يعيد التحميل إلى القسم المطلوب نفسه، ما لم يكن هنا نموذج غير محفوظ.
    // وبلا تحديث معروف يُفحص version.json (بفاصل دقيقة على الأقل). لا إعادة تحميل إلى القسم نفسه، ولا لتنقل يحمل حالة لا
    // يحملها الرابط (أداة بعينها في المختبر، باب في الكتاب، العودة إلى فصل المبادرة): reloadable: false، ويُفحص فقط
    if (reloadable && viewRef.current !== v) { if (reloadOnNavigate(appUpdate(), { to: () => urlForView(location.href, v) })) return; }
    else appUpdate()?.check();
    // كل قسم خطوة في سجل المتصفح، فزر الرجوع يعيد إلى القسم السابق ولا يخرج من المنصة
    if (!fromHistory && viewRef.current !== v) history.pushState({ view: v }, '');
    setView(v);
    window.scrollTo({ top: 0 });
    requestAnimationFrame(() => document.getElementById('main')?.focus({ preventScroll: true }));
  }, []);
  // العودة إلى «رحلتي» من قسم آخر (تقييم سفراء R4 وU2): الحالة والنقاط تُجلب من الخادم في الخلفية، فلا يبقى عداد القراءة
  // أو حالة البطاقة أو الرصيد على ما كان قبل الإجراء حتى إعادة تحميل الصفحة. الشاشة تبقى معروضة، والفشل يُبقي ما كان
  const prevView = useRef(view);
  useEffect(() => {
    const was = prevView.current;
    prevView.current = view;
    if (view !== 'home' || was === 'home' || !me?.participant) return;
    let live = true;
    call('me').then((r) => { if (live && r?.success) accept(r); }).catch(() => {});
    if (hasLab) loadLab().catch(() => {});
    return () => { live = false; };
  }, [view]);
  const openLab = (id = null) => { setLabOpen(id); go('lab', false, { reloadable: id == null }); };
  // إحالة من فصل في وثيقة المبادرة إلى بابه في الكتاب، والعودة إلى الفصل نفسه (anatomy.json)
  const [bookTarget, setBookTarget] = useState(null);
  const [capReturn, setCapReturn] = useState(null);
  const openBook = (t) => { setBookTarget(t); setCapReturn(t?.chapter_id || null); go('handbook', false, { reloadable: t == null }); };
  useEffect(() => { if (view !== 'handbook') setBookTarget(null); }, [view]);
  // سطر المصدر في جواب المساعد (guide-reply.js OPEN_BOOK): يفتح الكتاب على الباب والقسم من أي لوحة تحوي المحادثة
  const openBookRef = useRef(openBook);
  openBookRef.current = openBook;
  useEffect(() => {
    const on = (e) => { if (e.detail?.dimension) openBookRef.current(e.detail); };
    window.addEventListener(OPEN_BOOK, on);
    return () => window.removeEventListener(OPEN_BOOK, on);
  }, []);   // «كتابي» من القائمة يفتح الكتاب عاديًا لا على إحالة قديمة

  // ما يخص الحساب في ذاكرة الصفحة: يُفرَّغ كله عند الخروج، فلا يرى من يدخل بعده على الجهاز نفسه مختبر من قبله ولا
  // رسائله ولا إحالته ولا ما جُلب مسبقًا له (كان الخروج يفرّغ me والقسم وحدهما، فتبقى أدوات المختبر وعدّاد الرسائل
  // والمنظومة حتى يعيدها الدخول التالي). انتهاء الجلسة يفرّغها كذلك، والجهاز (الشعار والإجابة المعلقة في القاعة) يُمسح عند الخروج
  const resetUser = () => {
    setMe(null); setView('home'); setDemoShared(false);
    setLab(null); setLabOpen(null); setUnread(0);
    setEco(null); setEcoOpen(false); setEcoNote('');
    setBookTarget(null); setCapReturn(null); setConsentLater(false);
    bootPreload.set(null);
  };
  resetUserRef.current = resetUser;
  // «أكمل بحساب المصدر»: خروج من هذا الحساب هنا، ثم دخول القادة المعتاد وبريد المصدر معبأ. لا دخول بالإثبات نفسه
  const ecoSwitch = async () => {
    const email = ecoFrom;
    setEcoFrom(null);
    await signOut('participant');
    try { localStorage.removeItem(LOGO_KEY); } catch { /* لا شيء محفوظ */ }
    clearHallPending();
    resetUser();
    setEcoMail(email || '');
  };
  const logout = async () => {
    if (!(await askSignOut('participant'))) return;
    try { localStorage.removeItem(LOGO_KEY); } catch { /* لا شيء محفوظ */ }
    clearHallPending();
    resetUser();
  };

  // الأقسام المتاحة الآن فقط: الكتاب والمبادرة بعد فتح الرحلة، والمختبر متى فُتح، والأثر متى فُتحت مرحلته
  // الحق في البرنامج (دفع أو رعاية أو إعفاء): مصدره الخادم (me.access)، وغيابه يعني الدفع مطفأ (hasAccess في gates.js)
  const paidFor = (item) => hasAccess(me, item);
  const inJourney = me && gateDone(me, 'profile') && gateDone(me, 'assessment') && paidFor('program') && !pendingCheckin;
  // معالج البداية: خطوته من البوابات نفسها (Onboarding.jsx)؛ الرأس يظهر فوق شاشات القبول، والخطوة 4 بطاقة في الرحلة
  const [onbTick, setOnbTick] = useState(0);
  const [consentLater, setConsentLater] = useState(false);   // D18: أجّل تجديد الموافقة في هذه الجلسة
  const onb = me && !pendingCheckin ? onboardingStep(me, { assessmentPaywall: !paidFor('assessment') }) : null;
  const rail = onb && onb.key !== 'next' && onbTick >= 0 ? <OnboardingRail step={onb} /> : null;
  // فُتحت رحلته بمستوى معتمد أو مبدئي (level-state.js): منه كل بوابة هنا، و«معتمد» لفظًا في الشاشات من profile.approved
  const opened = openedOf(me?.profile);
  // مفاتيح الميزات قيد البناء من الخادم (me.features): القاعة وكاتون و360 لا تظهر ولا تُفتح حين تُخفى، ورابط /?tab=hall يقع على الرحلة
  const ft = flagsOf(me);
  const navItems = inJourney ? groupLocked([
    { key: 'home', label: 'رحلتي' },
    // ما لم يُفتح بعد يظهر مقفلًا بسبب فتحه، فيعرف المشارك ما ينتظره ولا يظن المنصة أصغر مما هي
    { key: 'handbook', label: 'كتابي', ...(!opened && { locked: 'يُفتح بعد اعتماد مسارك' }) },
    { key: 'capstone', label: 'مبادرتي', ...(!opened && { locked: 'يُفتح بعد اعتماد مسارك' }) },
    ft.katon && { key: 'katon', label: 'كاتون', ...(!opened && { locked: 'يُفتح بعد اعتماد مسارك' }) },
    ft.hall && { key: 'hall', label: 'القاعة', ...(!opened && { locked: 'يُفتح بعد اعتماد مسارك' }) },
    hasLab && { key: 'lab', label: 'المختبر' },
    { key: 'impact', label: 'أثري', ...(!(opened && impactOpen(me)) && (opened && impactNeedsBaseline(me) ? { locked: 'أكمل القياس المبدئي أولًا، فهو خط الأساس' } : { locked: 'يُفتح مع القياس البعدي في طور الأثر' })) },
    { key: 'profile', label: 'ملفي' },
  ].filter(Boolean)) : [];
  const navView = view === 'lab' && !hasLab ? 'home' : shownView(view, ft);
  // ميزة أُخفيت والشاشة مفتوحة (رد hall_off وأخواته): تُحدَّث الرئيسية فيزول عنصرها، ويعود المشارك إلى رحلته
  const featureGone = async () => { go('home'); const r = await call('me'); if (r.success) accept(r); };
  const onNav = (k) => (k === 'lab' ? openLab() : go(k));

  const consentNeed = me?.participant?.consent?.needed ?? null;
  // بطاقة «جارٍ إعادة الاتصال…» معروضة فعلًا: هي تقول «لا اتصال» فلا يتكرر الشريط. وفي شاشة الدخول يبقى الشريط
  const reconnectShown = !booting && !me && reconnect && !switching && !linkChoice;
  let screen;
  if (booting) screen = session.get() && !tryToken.current ? <JourneySkeleton /> : <div className="center-load"><div className="spinner" aria-label="جارٍ التحميل" /></div>;
  else if (tryAsk) screen = (
    <TryLinkAsk
      onOpen={() => { tryOk.current = true; setTryAsk(false); setMe(null); setBooting(true); boot(); }}
      onStay={() => { tryToken.current = null; setTryAsk(false); if (!me) { setBooting(true); boot(); } }} />
  );
  // رابط تجربة لا يفتح: رسالته أولًا، ومنها إلى حسابه إن كان داخلًا أو إلى شاشة الدخول
  else if (tryGone && !me) screen = (
    <TryLinkGone gone={tryGone} hasSession={!!session.get()}
      onContinue={() => { tryToken.current = null; setTryGone(null); if (session.get()) { setBooting(true); boot(); } }}
      onRetry={tryToken.current ? () => { setTryGone(null); setBooting(true); boot(); } : null} />
  );
  else if (!me && switching) screen = (
    <SignIn onKeepSession={() => setSwitching(false)} onSignedIn={(r) => { bootGen.current += 1; setSwitching(false); setReconnect(false); setBootError(''); accept(r); }} />
  );
  else if (!me && linkChoice) screen = <SignIn pendingLink={linkChoice} onSignedIn={(r) => { setLinkChoice(null); accept(r); }} />;
  else if (reconnectShown) screen = <Reconnecting online={online} code={reconnectCode} working={rebooting} onRetry={boot} onOther={startSwitch} last={lastJourney.read(session.get())} />;
  else if (!me && bootError) screen = (
    <div className="page narrow stack">
      <ErrorBox message={bootError} onRetry={() => { setBooting(true); boot(); }} />
      <button className="link small" onClick={startSwitch}>ادخل بحساب آخر</button>
    </div>
  );
  else if (!me && scanning) screen = <div className="center-load"><div className="spinner" aria-label="جارٍ حفظ المسح" /></div>;
  else if (!me) screen = <SignIn onSignedIn={accept} initialError={verifyError || signInNote(checkin)} initialEmail={ecoMail} />;
  // D18: من لم يوافق قط يوافق مرة، ومن وافق قبل آخر نسخة جوهرية يرى ما تغيّر ويوافق أو يؤجل (الحالة من الخادم)
  else if (consentNeed === 'first' && !me.participant.is_demo) screen = <Consent consent={me.participant.consent} onAccepted={accept} />;
  // الحضور قبل تجديد الموافقة القابل للتأجيل (W1): من في القاعة يُسجَّل أولًا، ويرى التجديد بعده
  else if (pendingCheckin) screen = <CheckIn token={pendingCheckin.t} receipt={pendingCheckin.r} onDone={async ({ keep } = {}) => { if (!keep) checkinKeep.clear(); setCheckin(null); const r = await call('me'); if (r.success) accept(r); }} />;
  else if (consentNeed === 'renew' && !me.participant.is_demo && !consentLater) screen = <Consent consent={me.participant.consent} onAccepted={accept} onLater={() => setConsentLater(true)} />;
  else if (onb?.key === 'welcome') screen = <OnboardingWelcome me={me} step={onb} onStart={() => { welcomeSeen.set(true); setOnbTick((n) => n + 1); go('home'); }} />;
  // مركز الرسائل: مفتوح لكل مشارك داخل حسابه، قبل بوابات الرحلة، فيصل إليه رابط ذيل البريد أيًّا كانت خطوته
  else if (view === 'messages') screen = <Messages onBack={() => go('home')} onUnread={setUnread} onGo={(v) => go(v)} />;
  else if (!gateDone(me, 'profile') || view === 'profile') {
    screen = <>{!gateDone(me, 'profile') && rail}<Profile me={me} onSaved={(res) => { accept(res); go('home'); }} onboarding={!gateDone(me, 'profile')} onCancel={() => go('home')} />{gateDone(me, 'profile') && <div className="page narrow" style={{ paddingTop: 0 }}><MyData me={me} /></div>}{gateDone(me, 'profile') && opened && ft.f360 && <Feedback360Entry onOpen={() => go('f360')} />}</>;
  } else if (seatHold(me) && (!paidFor('assessment') || !paidFor('program'))) screen = <SponsorshipPending onProfile={() => go('profile')} onMessages={() => go('messages')} />;   // D20: لا بوابة دفع أثناء قرار الرعاية
  else if (!gateDone(me, 'assessment') && !paidFor('assessment')) screen = <>{rail}<Paywall item="assessment" me={me} onUpdate={accept} /></>;
  else if (!gateDone(me, 'assessment')) screen = <>{rail}{me.access?.sponsor && <div className="page narrow" style={{ paddingBottom: 0 }}><SponsorNote access={me.access} /></div>}<Assessment me={me} onSubmitted={accept} /></>;
  // إعادة القياس لمن رحلته مفتوحة: قبل بوابة الدفع، فالقياس ليس وراءها
  else if (view === 'assessment' && opened && me.retake) screen = <Assessment me={me} onSubmitted={(r) => { accept(r); go('home'); }} onBack={() => go('home')} />;
  else if (!paidFor('program') && opened && me.retake) screen = <><div className="page narrow" style={{ paddingBottom: 0 }}><RetakeOpen retake={me.retake} onGo={() => go('assessment')} /></div><Paywall item="program" me={me} onUpdate={accept} /></>;
  // D04: رسم البرنامج بعد فتح الرحلة بمستوى معتمد أو مبدئي؛ ومن ينتظر اعتماد مساره يرى حالة انتظار مؤرخة بلا بوابة دفع
  else if (!paidFor('program')) screen = opened ? <Paywall item="program" me={me} onUpdate={accept} /> : <AwaitingApproval me={me} onProfile={() => go('profile')} onMessages={() => go('messages')} />;
  else if (view === 'lab' && hasLab) screen = <LabScreen items={lab.items} points={lab.points} open={labOpen} onOpen={setLabOpen} reload={loadLab} owner={me.participant?.id} onCapstone={() => { setLabOpen(null); go('capstone'); }} onBack={() => { setLabOpen(null); go('home'); }} />;
  else if (view === 'handbook' && opened) screen = <Handbook me={me} lab={lab?.items} onLab={openLab} onBack={() => { setBookTarget(null); go('home'); }} target={bookTarget} onCapstone={() => go('capstone')} onReturn={bookTarget && !bookTarget.model_key && !['guide', 'sprint'].includes(bookTarget.via) ? () => { setBookTarget(null); go('capstone', false, { reloadable: false }); } : null} />;
  else if (ft.katon && view === 'katon' && opened) screen = <Katon onBack={() => go('home')} />;
  else if (ft.hall && view === 'hall' && opened) screen = <HallScreen userId={me.participant?.id} onBack={() => go('home')} onHidden={featureGone} />;
  else if (view === 'capstone' && opened) screen = <Capstone me={me} onEditProfile={() => go('profile')} onBack={() => go('home')} onHandbook={openBook} reopen={capReturn} onReopened={() => setCapReturn(null)} />;
  else if (view === 'impact' && opened) screen = <Impact me={me} onUpdate={accept} onBack={() => go('home')} />;
  else if (ft.f360 && view === 'f360' && opened) screen = <Feedback360 onBack={() => go('profile')} />;
  // أسئلة إثبات المستوى (level-proofs.ts)
  else if (view === 'proof' && opened && me.level_proof) screen = <LevelProof me={me} onUpdate={accept} onBack={() => go('home')} />;
  else screen = <Journey me={me} onUpdate={accept} onProof={() => go('proof')} onRetake={() => go('assessment')} onEditProfile={() => go('profile')} onHandbook={(t) => (t?.via === 'sprint' ? openBook(t) : go('handbook'))} onImpact={() => go('impact')} onCapstone={(t) => (t?.model_key ? openBook({ model_key: t.model_key }) : go('capstone'))} onHall={ft.hall ? () => go('hall') : undefined} lab={lab?.items} onLab={() => openLab()} onLabItem={(labId) => openLab(labId)} />;

  // المدخل لا يظهر قبل الدخول ولا فوق ما يحجب الرحلة: الموافقة الأولى أو تجديدها، الترحيب، الحضور، روابط التجربة
  const consultOn = !booting && !tryAsk && !(tryGone && !me) && consultShown(me, {
    inJourney: !!inJourney,
    blocked: (consentNeed === 'first' && !me?.participant?.is_demo) || (consentNeed === 'renew' && !me?.participant?.is_demo && !consentLater) || onb?.key === 'welcome',
  });
  return (
    <>
      <a className="skip-link" href="#main">تخطَّ إلى المحتوى</a>
      <TopBar style={me?.org?.color ? { '--org': me.org.color } : undefined} tag="رحلة القادة"
        menuName={me?.participant?.full_name} menuRole={me ? 'مشارك' : undefined} masterHref={SITE_URL} legalHref={LEGAL_PATH.index} unread={me ? unread : 0}
        // العلامة المؤيَّدة: رمز رحلة القادة واسمها بيت المسجّل يعيده إلى رحلته، وشعار المنظومة الأم في آخر الترويسة
        tagHref={me ? '/' : undefined} tagLabel="رحلة القادة: رحلتي" onTagClick={me ? (e) => { e.preventDefault(); go('home'); } : undefined}
        logo={me?.org && <OrgMark org={me.org} />}
        master={<span className="topbar-brand">
          <MasterLink src={logo} href={SITE_URL} />
          {/* معيّن الشعار بوابة المنظومة: زر فوق المعيّن نفسه، وباقي الشعار رابط الموقع الأم */}
          {me && eco && <button type="button" className="eco-door" ref={ecoDoorRef} aria-label="منظومة Milestone Impact" aria-haspopup="dialog" onClick={() => setEcoOpen(true)}><i aria-hidden="true" /></button>}
        </span>}
        items={navItems.length > 0 && <Nav className="nav-tabs" items={navItems} view={navView} onGo={onNav} />}
        end={<>
          {install && <button className="link small install" onClick={doInstall}>ثبّت التطبيق</button>}
          {me && !me.participant.is_demo && (
            <button type="button" className={`msgs-btn${view === 'messages' ? ' on' : ''}`} aria-current={view === 'messages' ? 'page' : undefined}
              aria-label={unread ? `${MESSAGES_TEXT.tab}: ${unread} ${MESSAGES_TEXT.unread}` : MESSAGES_TEXT.tab} onClick={() => go('messages')}>
              <Ico name="inbox" size="20" /><span className="msgs-label">{MESSAGES_TEXT.tab}</span>
              {unread > 0 && <span className="msgs-badge" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}
            </button>
          )}
          {me && (
            <button className="who" title="ملفي وأجهزتي" aria-label={`ملفي: ${me.participant.full_name}`} onClick={() => go('profile')}>
              <span className="avatar" aria-hidden="true">{initials(me.participant.full_name)}</span>
              <span className="who-name">{me.participant.full_name}</span>
              {/* صف «ملفي» في قائمة الهاتف وحدها؛ مخفي على الحاسوب */}
              <span className="who-menu" aria-hidden="true">ملفي وأجهزتي</span>
            </button>
          )}
          {!me && !booting && <SiteBackLink />}
          {me && <AccountSwitch here="participant" doors={me.switch_to} doSwitch={(to) => call('me.switch', { to })} />}
          {me && <button className="link small logout" onClick={logout}>خروج</button>}
        </>} />
      {me && eco && ecoOpen && <Suspense fallback={null}><EcoGate me={me} eco={eco} door={ecoDoorEl} onState={setEco} onClose={closeEco} /></Suspense>}
      {/* شارة الحساب التجريبي: في كل شاشة منه، من اللوحة أو برابط تجربة، ولا تُغلق (DemoBar.jsx) */}
      {me?.participant?.is_demo && <DemoBar me={me} shared={demoShared} onUpdate={accept} onRestart={() => go('home')} />}
      {ecoNote && <div className="toast" role="status">{ecoNote}</div>}
      {!online && !reconnectShown && <div className="offline-bar" role="status">أنت دون اتصال. تحتاج اتصالًا لعرض رحلتك وحفظ ما تكتبه.</div>}
      <main id="main" tabIndex={-1} className={[navItems.length && 'with-tabbar', consultOn && 'with-consult'].filter(Boolean).join(' ') || undefined}>
        {me && !me.participant.is_demo && <PolicyBanner consent={me.participant.consent} deferred={consentLater} onAccepted={(r) => { setConsentLater(false); accept(r); }} />}
        {/* حاجز لكل قسم يُصفَّر بمفتاحه: خطأ في رسم «كتابي» مثلًا لا يُسقط الترويسة والتنقل، والانتقال إلى قسم آخر يعيده سليمًا */}
        {/* وانتظار ملف القسم الكسول داخله (Suspense): الترويسة والتنقل باقيان أثناء التحميل، وفشل الملف يقع على حاجز القسم لا على التطبيق كله */}
        <SectionBoundary key={navView} onHome={navView === 'home' ? null : () => go('home')}><Suspense fallback={<SectionLoading />}>{screen}</Suspense></SectionBoundary>
      </main>
      <footer className={`foot${navItems.length ? ' with-tabbar' : ''}`}>© Milestone Impact <LegalLink /></footer>
      {!booting && tourMode(me, demo) === 'conflict' && <DemoConflict onSignOut={logout} onDismiss={() => { dropDemoLink(); setDemo(false); }} />}
      {!booting && me && ecoFrom && tourMode(me, demo) !== 'conflict' && <EcoFromConflict text={ECO_FROM_TEXT} mine={me.participant.email} email={ecoFrom} onStay={() => setEcoFrom(null)} onSwitch={ecoSwitch} />}
      {!booting && tourMode(me, demo) === 'tour' && <Suspense fallback={null}><LiveTour me={me} onAccept={(r) => { accept(r); setDemo(true); }} onGo={go} /></Suspense>}
      {navItems.length > 0 && <Nav className="tabbar" items={navItems} view={navView} onGo={onNav} />}
      {consultOn && <ConsultLauncher key={me.participant.id} me={me} view={navView} onHandbook={() => go('handbook')} />}
    </>
  );
}
