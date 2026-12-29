// ════════════════════════════════════════════════════════════════
// سياق تطبيق القادة: المنهجية والكتاب والمختبر والمشاركون والجهات والشهادات
// ════════════════════════════════════════════════════════════════
import { claimPersonQueue, openFromList, takeSpot } from '../review-queue.js';
import { PageHeader, RecordName, SectionTitle } from '../PageHeader.jsx';
import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { lazyNamed, lazyRetry } from '../lazy-retry.js';
import { L } from '../leaders.js';
// كل قسم يُحمَّل عند أول فتح له (التدقيق 2026-11-10، البند 9.13): كانت الأقسام الاثنان والعشرون في الحزمة الرئيسية
// (515 ك.ب)، فينتظر المدير تنزيلها كلها ليرى النظرة العامة
// وملف قسم حذفه نشر أحدث يُعاد بإعادة تحميل الصفحة مرة واحدة (lazy-retry.js)
const named = lazyNamed;
const Orgs = lazyRetry(() => import('./Orgs.jsx'));
const Participants = lazyRetry(() => import('./Participants.jsx'));
const Certificates = lazyRetry(() => import('./Certificates.jsx'));
const Overview = lazyRetry(() => import('./Overview.jsx'));
const Waiting = lazyRetry(() => import('./Waiting.jsx'));
const StuckScreen = lazyRetry(() => import('./OverviewBoard.jsx'));
const Tracks = lazyRetry(() => import('./Tracks.jsx'));
const Assessment = named(() => import('./Questions.jsx'), 'Assessment');
const Journey = named(() => import('./ProgramJourney.jsx'), 'Journey');
const Levels = named(() => import('./Levels.jsx'), 'Levels');
const Handbook = lazyRetry(() => import('./Handbook.jsx'));
const Lab = lazyRetry(() => import('./Lab.jsx'));
const Activities = lazyRetry(() => import('./Activities.jsx'));
const Impact = lazyRetry(() => import('./Impact.jsx'));
const Capstones = lazyRetry(() => import('./Capstones.jsx'));
const Programs = lazyRetry(() => import('./Programs.jsx'));
const SprintBoard = lazyRetry(() => import('./SprintBoard.jsx'));
const KatonBank = lazyRetry(() => import('./Katon.jsx'));
const Payments = lazyRetry(() => import('./Payments.jsx'));
const HallScreen = lazyRetry(() => import('./Hall.jsx'));
const ContentBank = lazyRetry(() => import('./ContentBank.jsx'));
const Experts = lazyRetry(() => import('./Experts.jsx'));
const MailGallery = lazyRetry(() => import('./MailGallery.jsx'));
const MailCenter = lazyRetry(() => import('./MailCenter.jsx'));
const PlatformHealth = lazyRetry(() => import('./PlatformHealth.jsx'));
const AppSettings = lazyRetry(() => import('./AppSettings.jsx'));
const Feedback360 = lazyRetry(() => import('./Feedback360.jsx'));
const Insight = lazyRetry(() => import('./Insight.jsx'));
// «المساعد الذكي» بتبويباته الداخلية الثلاثة، وكل شاشة فيه تُحمَّل عند أول فتح لتبويبها (AiHub.jsx)
const AiHub = lazyRetry(() => import('./AiHub.jsx'));
const MasterBookScreen = lazyRetry(() => import('./MasterBookScreen.jsx'));
const LibraryScreen = lazyRetry(() => import('./LibraryScreen.jsx'));
const Review = lazyRetry(() => import('./Review.jsx'));
const ProgressTable = lazyRetry(() => import('./ProgressTable.jsx'));
const LevelProofs = lazyRetry(() => import('./LevelProofs.jsx'));
import { LoadError, ScreenBoundary, Spinner } from '../ui.jsx';
import { navigate, readQuery, useRoute } from '../route.js';
import { SECTION_EVENT, setFlags, setNavProgram, useFlags } from '../nav-state.js';
import { boardOf, FEATURE_TABS, resolveTab, REVIEW_TAB, STUCK_TAB, TAB_LABEL, TABS, WAITING_TAB, wideBody } from '../leaders-tabs.js';
import { featureFlags } from '../../../supabase/functions/leaders-api/features.js';

// قسم ميزة مخفية عن المستخدمين: ما يعنيه إخفاؤها هنا، والمدير يبني فيها كما يشاء (مفاتيح الميزات P2)
const HIDDEN_NOTE_AR = {
  hall: 'لا يدخلها مشارك ولا يديرها خبير، ولا تُفتح منها جلسة حتى تُظهرها. رسائل الورش تطلب الحضور برمز QR.',
  katon: 'شاشة «كاتون» لا تظهر للمشاركين. ابنِ البنك هنا كما تشاء، ووزنه في التقييم لا يتغير بالمفتاح.',
  f360: 'لا يراه مشارك ولا مستشار ولا مسؤول جهة ولا مقيّم. الدورات الجارية متجمدة بلا بريد ولا إرسال، وبياناتها باقية وتُستأنف حين تُظهره.',
};

// الأقسام وأسماؤها في ملف صغير يقرؤه شريط البحث (Palette) دون أن يجرّ الأقسام كلها إلى الحزمة الرئيسية
export { TABS };
// لغة الصفحات الداخلية (calm.css): كل قسم إلا ما له تصميمه: الرئيسية وما بابه منها، وقائمة المشاركين، ولوحة السبرنتات
const FILE_TABS = new Set(['participants', 'orgs', 'capstones', 'experts', 'payments', 'programs', 'tracks']);
// ما صُمِّم رأسه مشهدًا (Stage.jsx) يأخذ عرض الشاشة كله
const STAGE_TABS = new Set(['overview', 'journey', 'payments', 'experts', 'orgs', 'activities', 'certs', 'impact', 'analytics', 'insight', 'progress', 'mailcenter', 'mail', 'health', 'settings', 'tracks', 'content', 'assessment', 'levels', 'ai', 'lab', 'proofs', 'f360', 'katon', 'hall', WAITING_TAB, STUCK_TAB]);
// قائمة المبادرات وحدها بالمشهد، والمبادرة المفتوحة بتخطيطها
const calmBody = (tab, person, board) => !board && !['overview', 'payments', WAITING_TAB, STUCK_TAB].includes(tab) && (tab !== 'participants' || !!person);
// تحتاج كتالوج المنهجية (admin.catalog)، فيُحمَّل عند أول فتح لأحدها
const NEEDS_CATALOG = new Set(['tracks', 'journey', 'content', 'assessment', 'levels', 'handbook']);
const IMPACT_TABS = new Set(['impact', 'analytics']);
const pageOf = (tab) => (IMPACT_TABS.has(tab) ? 'impact' : tab);
// عنوان الترويسة والمستند للقسم: اسمه في الأقسام نفسه، و«تطبيق القادة» لقسم غير معروف
export const sectionTitle = (tab) => TAB_LABEL[tab] || 'تطبيق القادة';
// التبويب والمعرّف من عنوان الصفحة: #/leaders/participants/<id> · orgs/<id> · tracks/<key> · capstones/<id>
const at = (tab, id) => navigate({ ctx: 'leaders', tab, id });

export default function Leaders({ canWrite, pending, isSuper = false, isOwner = false, reader = '' }) {
  const route = useRoute();
  // رابط قديم (#/leaders/agent و/guidance و/guidance-access): يُستبدل بعنوان «المساعد الذكي» وتبويبه الداخلي دون إضافة إلى سجل المتصفح،
  // ويُحمل سؤاله (?…) معه فلا تضيع فلاتر رابط عميق قديم
  // والقسم المفتوح من resolveTab نفسها التي تقرؤها القائمة الجانبية: شاشة المساعد للمدير الأعلى والمالك وحدهما
  const { alias, tab, id: rId } = resolveTab(route, isSuper || isOwner);
  // اتجاه البرنامج انتقل إلى «الأثر والتحليل»: الرابط المحفوظ القديم يصل إليه
  const oldTrend = route.tab === 'overview' && new URLSearchParams(readQuery()).get('trend') === '1';
  useEffect(() => { if (oldTrend) navigate({ ctx: 'leaders', tab: 'analytics', query: 'trend=1' }, { replace: true }); }, [oldTrend]);
  useEffect(() => { if (alias) navigate({ ctx: 'leaders', tab: alias[0], id: alias[1], query: readQuery() }, { replace: true }); }, [alias]);
  const person = tab === 'participants' ? route.id : null;
  const orgId = tab === 'orgs' ? route.id : null;
  const track = tab === 'tracks' ? route.id : null;
  const capId = tab === 'capstones' ? route.id : null;
  const expertId = tab === 'experts' ? route.id : null;
  // لوحة السبرنتات لبرنامج (‎#/leaders/programs/board/<البرنامج>‎): الشاشة كلها لها، وما عداها ملف دفعة بمعرّفها
  const boardPid = boardOf(tab, route.id);
  const cohortId = tab === 'programs' && !boardPid ? route.id : null;
  // البرامج والدفعات وملف الدفعة بالمشهد، ولوحة السبرنتات وحدها بتصميمها
  const staged = STAGE_TABS.has(tab) || tab === 'capstones' || tab === 'participants' || (tab === 'programs' && !boardPid);
  const payId = tab === 'payments' ? route.id : null;
  // السجل المفتوح يعلن اسمه لعنوان المستند والعنوان الأول. العملية المالية عنوانها مبلغ أو قرار لا اسم، فتبقى باسم القسم
  const [record, setRecord] = useState(null);
  const named = !!(person || orgId || capId || expertId || cohortId || boardPid);
  const [orgData, setOrgData] = useState(null);
  const [status, setStatus] = useState('');
  // اختيار قسم من القائمة الجانبية يصفّر تصفية المشاركين التي حملها فتحهم من «التحليل العام»
  useEffect(() => {
    const clear = () => setStatus('');
    window.addEventListener(SECTION_EVENT, clear);
    return () => window.removeEventListener(SECTION_EVENT, clear);
  }, []);
  const [catalog, setCatalog] = useState(null);
  // مفاتيح الميزات من المخزن نفسه الذي تقرؤه القائمة وتحرره «الإعدادات العامة» (nav-state.js)، وتُحدَّث بعد كل حفظ هناك (onSettings)
  const flags = useFlags();
  const hiddenOf = (k) => !!flags && FEATURE_TABS[k] && !flags[FEATURE_TABS[k]];
  const [programId, setProgramId] = useState(() => (tab === 'journey' ? route.id || null : null));
  const wantPid = useRef(programId);

  const loadOrgs = useCallback(async () => {
    const r = await L('admin.orgs');
    setOrgData(r.success ? r : { orgs: [], unassigned: {}, failed: r.message || 'تعذّرت القراءة' });
  }, []);
  useEffect(() => { loadOrgs(); }, [loadOrgs]);
  // رد برنامج سابق لا يكتب فوق كتالوج البرنامج المختار بعده (تبديل سريع أو رابط بعد الفتح)
  const loadCatalog = useCallback(async () => {
    wantPid.current = programId;
    const r = await L('admin.catalog', programId ? { program_id: programId } : {});
    if (wantPid.current === programId) setCatalog(r);
  }, [programId]);
  useEffect(() => { if ((NEEDS_CATALOG.has(tab) || IMPACT_TABS.has(tab)) && !catalog) loadCatalog(); }, [tab, catalog, loadCatalog]);
  // البرنامج المختار في «الرحلة والمتطلبات» في الرابط (P9): ‎#/leaders/journey/<البرنامج>‎، فالتحديث وزر الرجوع والرابط
  // المنسوخ تفتح البرنامج نفسه. الرابط مصدره الوحيد، وتغيّره يعيد تحميل الكتالوج له
  const journeyPid = tab === 'journey' ? route.id || null : undefined;
  useEffect(() => {
    if (journeyPid === undefined || journeyPid === programId) return;
    // الرد المعلق للبرنامج السابق يُهمل من هذه اللحظة، لا من بدء الطلب الجديد
    wantPid.current = journeyPid;
    setProgramId(journeyPid); setCatalog(null);
  }, [journeyPid, programId]);
  const pickProgram = (id) => at('journey', id || null);
  // القائمة الجانبية تعود إلى «الرحلة» بالبرنامج نفسه ما دام تطبيق القادة مفتوحًا
  useEffect(() => { setNavProgram(programId); return () => setNavProgram(null); }, [programId]);

  // العودة إلى «الرحلة والمتطلبات» من القائمة تبقي البرنامج الذي كان مفتوحًا
  const go = (t) => { setStatus(''); at(t, t === 'journey' ? programId : null); };
  // فتح ملف من شاشة أخرى: list ({ids,label}) يحفظ ترتيب قائمتها للتنقل (openFromList)، وبدونه يُنسى أي طابور قديم
  const openPerson = (id, list) => { if (list && Array.isArray(list.ids)) openFromList(id, list); claimPersonQueue(id); at('participants', id); window.scrollTo({ top: 0 }); };
  // الرجوع من ملف إلى القائمة التي فُتح منها (openFromList حفظ موضعها بنطاق رابطها): يعيد التمرير ويضع التركيز على صف آخر
  // ملف فُتح إن وُجد زره، بعد أن تُرسم القائمة. قائمة المشاركين تستعيد موضعها بنفسها (نطاقها الافتراضي)
  useEffect(() => {
    const s = takeSpot(window.location.hash);
    if (!s) return undefined;
    let n = 0; let t;
    const tryIt = () => {
      const tall = document.documentElement.scrollHeight - window.innerHeight >= s.y - 4;
      if (tall || n++ > 30) {
        window.scrollTo({ top: s.y });
        const el = s.id && document.querySelector(`[data-pid="${CSS.escape(s.id)}"]`);
        if (el && typeof el.focus === 'function') el.focus({ preventScroll: true });
        return;
      }
      t = setTimeout(tryIt, 100);
    };
    t = setTimeout(tryIt, 50);
    return () => clearTimeout(t);
  }, [tab, route.id]);
  const navPerson = (id) => { at('participants', id); window.scrollTo({ top: 0 }); };
  const openTrack = (k) => { at('tracks', k); window.scrollTo({ top: 0 }); };
  const openOrg = (id) => { at('orgs', id); window.scrollTo({ top: 0 }); };
  const byStatus = (k) => { setStatus(k); at('participants'); };
  const meth = { catalog, reload: loadCatalog, canWrite };

  let body;
  if (NEEDS_CATALOG.has(tab) && !catalog) body = <Spinner />;
  else if (NEEDS_CATALOG.has(tab) && !catalog.success) body = <LoadError message={catalog.message} onRetry={() => setCatalog(null)} />;   // الفراغ يعيد القراءة (الأثر أعلاه)
  else if (tab === 'overview') body = <Overview canWrite={canWrite} pending={pending} orgs={orgData?.orgs || []} orgsLoaded={orgData != null} onPerson={openPerson} onTab={go} />;
  else if (tab === WAITING_TAB) body = <Waiting canWrite={canWrite} contacts={pending?.contacts || 0} contactsLate={pending?.contactsLate || 0} />;
  else if (tab === STUCK_TAB) body = <StuckScreen canWrite={canWrite} onPerson={openPerson} />;
  else if (tab === 'participants') body = <Participants key={status} orgs={orgData?.orgs || []} canWrite={canWrite} personId={person} onOpen={(id) => (id ? navPerson(id) : at('participants'))} initialStatus={status} />;
  else if (tab === 'insight') body = <Insight onPerson={openPerson} onExpert={(id) => navigate({ ctx: 'leaders', tab: 'experts', id })} onTab={go} />;
  // «قياس الأثر» و«التحليل العام» بابان لصفحة واحدة: التبويب من الرابط، والجهة المختارة تبقى بينهما
  else if (IMPACT_TABS.has(tab)) body = <Impact {...meth} section={tab} f360={flags ? flags.f360 : undefined} orgs={orgData?.orgs || []} onPerson={openPerson} onCapstone={(id) => { at('capstones', id); window.scrollTo({ top: 0 }); }} onTrack={openTrack} onStatus={byStatus} onOrg={openOrg} onTab={go} />;
  else if (tab === 'mail') body = <MailGallery canWrite={canWrite} />;
  else if (tab === 'mailcenter') body = <MailCenter canWrite={canWrite} isSuper={isSuper} onPerson={openPerson} view={route.id} onView={(v) => at('mailcenter', v === 'status' ? null : v)} />;
  else if (tab === 'health') body = <PlatformHealth canWrite={canWrite} isOwner={isSuper || isOwner} orgs={orgData?.orgs || []} orgsLoaded={orgData != null} reloadOrgs={loadOrgs} />;
  else if (tab === 'settings') body = <AppSettings canWrite={canWrite} isSuper={isSuper || isOwner} focus={route.id} onSettings={(r) => setFlags(featureFlags(r.values))} />;
  else if (tab === 'ai') body = <AiHub sub={rId} isSuper={isSuper} canSet={canWrite && (isSuper || isOwner)} />;
  else if (tab === 'f360') body = <Feedback360 canWrite={canWrite} onPerson={openPerson} />;
  else if (tab === 'experts') body = <Experts canWrite={canWrite} expertId={expertId} onPerson={openPerson} onOpen={(id) => (id ? navigate({ ctx: 'leaders', tab: 'experts', id }) : at('experts'))} />;
  else if (tab === 'payments') body = <Payments canWrite={canWrite} onPerson={openPerson} payId={payId} onOpen={(id) => { at('payments', id); window.scrollTo({ top: 0 }); }} />;
  else if (tab === 'certs') body = <Certificates canWrite={canWrite} onPerson={openPerson} orgs={orgData?.orgs || []} />;
  else if (tab === 'tracks') body = <Tracks {...meth} trackKey={track} onOpen={(k) => (k ? openTrack(k) : at('tracks'))} onPerson={openPerson} />;
  else if (tab === 'journey') body = <Journey {...meth} onProgram={pickProgram} onPatch={(fn) => setCatalog((c) => (c?.success ? fn(c) : c))} />;
  else if (boardPid) body = <SprintBoard key={boardPid} programId={boardPid} canWrite={canWrite} onBack={() => at('programs')} onCohort={() => navigate({ ctx: 'leaders', tab: 'programs', query: `program=${encodeURIComponent(boardPid)}` })} />;
  else if (tab === 'programs') body = <Programs canWrite={canWrite} cohortId={cohortId} onCohort={(id) => { at('programs', id); window.scrollTo({ top: 0 }); }} onEditJourney={pickProgram} onBoard={(id) => { at('programs', `board/${id}`); window.scrollTo({ top: 0 }); }} onPerson={openPerson} />;
  else if (tab === 'content') body = <ContentBank {...meth} />;
  else if (tab === 'activities') body = <Activities canWrite={canWrite} />;
  else if (tab === 'handbook') body = <Handbook {...meth} />;
  else if (tab === 'book') body = <MasterBookScreen onClose={() => at('handbook')} onExperts={() => at('experts')} />;
  else if (tab === 'library') body = <LibraryScreen reader={reader} textId={rId} onOpen={(id) => at('library', id)} onBook={() => at('book')} />;
  else if (tab === 'katon') body = <KatonBank canWrite={canWrite} programId={programId} />;   // البرنامج المختار في «الرحلة والمتطلبات»، فجدول نقاطه هو المعروض والمحرَّر
  else if (tab === 'hall') body = <HallScreen canWrite={canWrite} />;
  else if (tab === 'capstones') body = <Capstones canWrite={canWrite} capId={capId} onOpen={(id, query = '') => { navigate({ ctx: 'leaders', tab: 'capstones', id, query }); window.scrollTo({ top: 0 }); }} onPerson={openPerson} />;
  else if (tab === 'lab') body = <Lab canWrite={canWrite} />;
  else if (tab === 'progress') body = <ProgressTable canWrite={canWrite} onPerson={openPerson} />;
  else if (tab === 'proofs') body = <LevelProofs canWrite={canWrite} personId={rId} onOpen={(id) => { at('proofs', id || null); window.scrollTo({ top: 0 }); }} onPerson={openPerson} />;
  else if (tab === 'assessment') body = <Assessment {...meth} />;
  else if (tab === 'levels') body = <Levels key={catalog.placement_model?.[0]?.updated_at || 'm'} {...meth} />;
  else body = <Orgs data={orgData} reload={loadOrgs} canWrite={canWrite} orgId={orgId} onOpen={(id) => (id ? openOrg(id) : at('orgs'))} onPerson={openPerson} />;

  // شاشة المراجعة تأخذ الشاشة كلها: لا ترويسة ولا أقسام بجوارها، والرجوع منها إلى الرئيسية في أعلاها
  if (tab === REVIEW_TAB) return <ScreenBoundary><Suspense fallback={<Spinner />}><Review canWrite={canWrite} /></Suspense></ScreenBoundary>;
  const wide = wideBody(tab, rId);
  // المسار المفتوح اسمه من الكتالوج، وعنوانه داخل صفحته ثانٍ كما هو
  const trackTitle = track ? (catalog?.tracks || []).find((t) => t.key === track)?.title_ar : null;
  return (
    <SectionTitle.Provider value={sectionTitle(tab)}><RecordName.Provider value={named ? setRecord : null}>
    <div className={`dash-body${wide ? ' wide' : ''}${staged ? ' stg-body' : ''}${tab === 'participants' && !person ? ' people-body' : ''}${boardPid ? ' sb-focus' : ''}${person || capId || cohortId || orgId || tab === 'activities' || tab === 'journey' ? ' calm psn-body' : ''}${!staged && calmBody(tab, person, boardPid) ? ` calm${rId && FILE_TABS.has(tab) ? ' calm-file' : ''}` : ''}`}>
      {/* عنوان الترويسة وعنوان المستند اسم القسم المفتوح (المرحلة 7)، واسم التطبيق فوقه سطرًا صغيرًا */}
      {/* الترويسة: العنوان وحده، والنطاق في عنوان المستند (تصور 2026-11-26، القسم العام البند 3) */}
      {/* مفتاحها القسم: التبديل بين الأقسام يعيد تركيبها فينتقل التركيز إلى h1 (PageHeader)، ولا يُسحب عند أول تحميل */}
      <PageHeader key={pageOf(tab)} eyebrow="تطبيق القادة" title={sectionTitle(tab)} domain="leaders.sunkvalue.com" status={!canWrite ? 'عرض فقط' : null}
        record={record || trackTitle} under={!!record} />
      <div className="la-body">
        {hiddenOf(tab) && (
          <div className="ft-banner" role="status" data-testid="feature-hidden-banner">
            <b>مخفي عن المستخدمين.</b> {HIDDEN_NOTE_AR[FEATURE_TABS[tab]]}{' '}
            <button type="button" className="ft-show" onClick={() => go('settings')}>أظهره من «الميزات قيد البناء»</button>
          </div>
        )}
        <ScreenBoundary key={boardPid || pageOf(tab)}><Suspense fallback={<Spinner />}>{body}</Suspense></ScreenBoundary>
      </div>
    </div>
    </RecordName.Provider></SectionTitle.Provider>
  );
}
