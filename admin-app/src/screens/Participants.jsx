// ════════════════════════════════════════════════════════════════
// المشاركون: القائمة بفلاترها وتصديرها والنقل الجماعي، وملف المشارك
// ════════════════════════════════════════════════════════════════
import { IN_PROGRAM, PROGRAM_VIEW } from '../today.js';
import { isStopped } from '../../../supabase/functions/leaders-api/now.js';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { deleteFollowUp } from '../erase-follow.js';
import { useFollows } from '../follow-up.js';
import { FileFollow } from './FollowUp.jsx';
import { ErasureBanner, ErasureCard, dropOpen, ErasureLogLine, ErasureSheet, wantsOpen } from './Erasure.jsx';
import ImportParticipants from './ImportParticipants.jsx';
import { PersonAccess } from './Payments.jsx';
import Form from '../Form.jsx';
import EmployerGaps from './EmployerGaps.jsx';
import { countryName, countryOptions, employerOf } from '../../../supabase/functions/leaders-api/countries.js';
import {
  date, DIM, DIMS, isSuperAdmin, L, LVL, STATUS, SUB_ST, trackOfPlacements,
} from '../leaders.js';
import { ActionError, Empty, NoMatch, Spinner, StatusChip, useUI, useWide } from '../ui.jsx';
import { Stage, StagePage } from '../Stage.jsx';
import { Gains, PersonHead, PersonSide, PersonSummary, resultHidden } from './PersonStage.jsx';
import { FinalEvalCard } from './FinalEval.jsx';
import PeopleStage, { DONE_VIEW, isTab, STOPS, stopOf } from './PeopleStage.jsx';
import { markProvisional, participantsAr, participantStatusAr, PROVISIONAL_STATUS_AR, trackName } from '../../../supabase/functions/leaders-api/labels.js';
import { asksOrg, assignOrgGuarded, enrollCohort, movedAny, tellEnroll, tellOrgMove } from '../cohort-guard.js';
import { ExportDialog, EXPORT_EMPTY, exportLabel } from '../ExportButton.jsx';
import { ParticipantsExportDialog } from '../ParticipantsExport.jsx';
import { narrowOf } from '../exports.js';
import { INITIATIVE_STAGE_KEYS, INITIATIVE_STAGE_LABEL } from '../../../supabase/functions/leaders-api/capstone-stage.js';
import FilterBar, { SortTh, useFilters } from '../FilterBar.jsx';
import { applyFilters, isFiltered, presetCounts, sortRows } from '../filters.js';
import { phoneMatches } from '../../../supabase/functions/leaders-api/search-text.js';
import { Submission } from './Handbook.jsx';
import { ExpertAssign } from './ExpertMatch.jsx';
import PersonJourney, { stageDoneOn } from './PersonJourney.jsx';
import { stars } from '../handbook.js';
import { approveBlocker } from '../placement-card.js';
import LevelCard from './LevelCard.jsx';
import { GuideTranscriptButton } from '../GuideTranscripts.jsx';
import { PreviewAs } from './CohortVisibility.jsx';
import { DEMO_MATCH_AR, DEMO_MATCH_HINT_AR, demoMatch } from '../demo-match.js';
import { STATUS_REASON_MIN, statusNeedsReason } from '../../../supabase/functions/leaders-api/notice-rules.js';

// حد الإجراء الجماعي وإجراءا الحالة والدفعة من BulkPeople.jsx: يستدعيهما تبويب «المتابعة» في ملف الدفعة أيضًا
import { BULK_MAX, EnrollDialog, StatusDialog, useBulkCohorts } from '../BulkPeople.jsx';
import { Dlg, PickBox, SelDock } from '../Daily.jsx';
import { AccountEmails, FileExtras, FullTimeline, InitiativePanel, Observations, PreviousInitiatives } from './PersonFile.jsx';
import { isChapter, keepTab, keptTab, MENU_TEXT, MoreMenu, primaryAction, seenAt, startTab, tabBadges, tabOf, urlTab } from './PersonShell.jsx';
import AssessmentAnswers from './AssessmentAnswers.jsx';
import { NudgeLog, NudgeReport, NudgeSheet } from './Nudges.jsx';
import BulkApprove from './BulkApprove.jsx';
import DupCompare from './DupCompare.jsx';
import { backHere, SEND_HREF, seedBroadcast } from '../broadcast-seed.js';
import { BROADCAST_MAX } from '../../../supabase/functions/leaders-api/broadcast.js';
import { formatRoute, readQuery, writeQuery } from '../route.js';
import { actOf, isProvisional, nowOf, stationOf, STATIONS, statusAr } from '../people-line.js';
import { colsClass, OPTIONAL_COLS, readCols, writeCols } from '../pt-columns.js';
import { keepSpot, markPersonCursor, openFromList, personQueueFor, position, queueLabel, takeSpot } from '../review-queue.js';
import { useQueueKeys } from '../QueueNav.jsx';
import { MASTERY as LAB_MASTERY } from '../../../supabase/functions/leaders-api/lab.js';
import { EFFORT_AR } from '../../../supabase/functions/leaders-api/answer-review.js';
import { ONBOARDING_AR, ONBOARDING_STEPS, STUCK_STEPS as STUCK } from '../../../supabase/functions/leaders-api/onboarding.js';
import { pipelineStage, STUCK_STAGES } from '../../../supabase/functions/leaders-api/insight.js';
import { yearsExpAr } from '../../../supabase/functions/leaders-api/labels.js';

const SCOPE = { project: 'مشروع', program: 'برنامج', portfolio: 'محفظة' };

const DAY = 864e5;
export const TEST_VIEW = 'test';
// القائمة الظاهرة: حسابات الاختبار خارجها إلا في عرضها (المرحلة 9)
export const visibleBase = (list, view) => (view === TEST_VIEW ? list : list.filter((p) => p.is_test !== true));
// الكثافة (مريح أو مضغوط) تفضيل لهذا المتصفح وحده، داخل try/catch (التخزين قد يكون محجوبًا)
export const DENSITY_KEY = 'mi_admin_pt_density';
export function readDensity() { try { return localStorage.getItem(DENSITY_KEY) === 'compact' ? 'compact' : 'comfy'; } catch { return 'comfy'; } }
export function writeDensity(v) { try { localStorage.setItem(DENSITY_KEY, v); } catch { /* محجوب: للجلسة وحدها */ } }
// المحددون خارج القائمة الظاهرة بعد تغيير المرشح
// عدد الصفوف المرسومة في كل دفعة من «اعرض المزيد»
export const ROWS_STEP = 100;
export const pickedOutside = (picked, shown) => { const on = new Set(shown.map((p) => p.id)); return [...picked].filter((id) => !on.has(id)).length; };
// roving tabindex: الصف التالي بالأسهم وHome وEnd (null لمفتاح آخر)
export function rovingNext(key, i, n) {
  if (!n) return null;
  if (key === 'ArrowDown') return Math.min(n - 1, i + 1);
  if (key === 'ArrowUp') return Math.max(0, i - 1);
  if (key === 'Home') return 0;
  if (key === 'End') return n - 1;
  return null;
}
// «قد يكون مكررًا» (حماية التكرار): نظراء الحساب بالاسم المطبَّع في جهته ودفعته، من الخادم (duplicates.ts). للإدارة وحدها
export const DUP_VIEW = 'dup';
// البحث أصاب البريد لا الاسم: يظهر البريد في السطر
const mailHit = (q, email) => { const t = String(q || '').trim().toLowerCase(); return t.length > 1 && String(email || '').toLowerCase().includes(t); };
export const isMaybeDup = (p) => (p.maybe_duplicate_of || []).length > 0;
// عروض سريعة: الحالات التي يتدخل فيها المدير عادة، وعدد كل منها ظاهر على رقاقتها
// «جهته غير دفعته»، يفتحه رابط قائمة انتظار الجهة (SponsorCodes.jsx)
export const GAP_VIEW = 'org_gap';
// من مستواه مبدئي لا تُقال جدية إجابته في القائمة ولا مرشحها ولا ملفها: قارئ إثباته لا يراها قبل قراءته
const effortOf = (p) => (isProvisional(p) ? undefined : p.effort?.level);
const PRESETS = [
  // ما ينتظر قرار الإدارة أيًّا كان (waiting من whereNow في الخادم)
  { key: 'needs', label: 'ينتظرون قرارك', main: true, test: (p) => actOf(p) === 'review' },
  { key: 'approval', label: 'بانتظار اعتماد المسار', main: true, test: (p) => p.status === 'pending_approval' },
  // متعثر قبل الاعتماد: لم يكمل ملفه، أو لم يبدأ القياس، أو بدأه ولم يسلّمه (onboarding من الخادم، onboarding.js)
  { key: 'stuck', label: 'لم يكمل التسجيل', main: true, test: (p) => STUCK_STAGES.includes(pipelineStage(p)) },
  // وسم المستعجل من مؤشر الجهد المحفوظ على القياس (assessments.effort)، وطلب الإعادة القائم من القياس الملغى نفسه
  { key: 'rushed', label: 'أجابوا باستعجال', test: (p) => effortOf(p) === 'low' },
  { key: 'retake', label: 'طُلبت منهم الإعادة', test: (p) => !!p.retake },
  { key: 'tentative', label: 'مستوى مبدئي', test: (p) => (p.placements || []).some((x) => !x.approved_at) },
  { key: 'idle', label: 'متوقفون', main: true, test: isStopped },
  { key: 'new', label: 'جدد هذا الأسبوع', test: (p, now) => now - Date.parse(p.created_at) <= 7 * DAY },
  { key: DUP_VIEW, label: 'قد يكون مكررًا', test: isMaybeDup },
  { key: 'orphan', label: 'بلا جهة', test: (p) => !p.organization_id },
  // له جهة وهو في المنصة العامة، أو في دفعة جهة ليست جهته (org_cohort من الخادم). يظهر المرشح حين يوجد أحد
  { key: GAP_VIEW, label: 'جهته غير دفعته', test: (p) => (p.org_cohort === 'waiting' || p.org_cohort === 'mismatch') && p.status !== 'withdrawn' && p.status !== 'suspended' },
  // «في البرنامج»: الحالتان اللتان يعدّهما رقم «المشاركون في البرنامج» في النظرة العامة (البطاقة تفتح هذا المرشح)
  { key: PROGRAM_VIEW, label: 'في البرنامج', main: true, test: (p) => IN_PROGRAM.includes(p.status) },
  { key: DONE_VIEW, label: 'أنهوا', main: true, test: (p) => p.status === 'completed' || p.status === 'graduated' },
  { key: 'out', label: 'موقوف أو منسحب', test: (p) => p.status === 'suspended' || p.status === 'withdrawn' },
  // حسابات الاختبار (is_test القائم): مخفية من القائمة والتصدير افتراضيًا، وتظهر بهذا العرض وحده (المرحلة 9)
  { key: TEST_VIEW, label: 'حسابات اختبار', test: (p) => p.is_test === true },
];
// الترتيب من «تصفية» أيضًا: رؤوس الأعمدة على الشاشة العريضة وحدها، والمفاتيح نفسها (SORTS)
const SORT_OPTS = [['', 'الترتيب: الأصلي'], ['name', 'الاسم'], ['org', 'الجهة'], ['-org', 'الجهة، عكسي'], ['track', 'المسار'], ['status', 'الحالة'], ['step', 'أين توقف'], ['-waiting', 'ما ينتظرك أولًا'], ['-joined', 'الأحدث تسجيلًا'], ['joined', 'الأقدم تسجيلًا']];

// رحلته خط واحد: ممتلئ تم، ونصف ممتلئ الآن (أحمر إن توقف)، وفارغ لم يبدأ. يُقرأ جملة واحدة لقارئ الشاشة
function JourneyLine({ p, late }) {
  const { done, now, unknown } = stationOf(p);
  const label = unknown ? 'تعذرت قراءة مرحلة المبادرة' : now == null ? `أتم ${done} من ${STATIONS.length}` : `المحطة ${now + 1} من ${STATIONS.length}: ${STATIONS[now]}`;
  return <span className={`pl-line${late ? ' late' : ''}`} role="img" aria-label={label} title={label}>{STATIONS.map((s, i) => <i key={s} className={i === now ? 'now' : i < done ? 'full' : ''} />)}</span>;
}

// شارة بجوار الدفعة حين لا تتفق مع جهته وحده (org_cohort من الخادم، الحكم نفسه في القائمة وقائمة انتظار الجهة)
const ORG_COHORT_AR = { waiting: 'ليس في دفعة جهته', mismatch: 'الدفعة لجهة أخرى' };
const NEAR = { org: 'الجهة', cohort: 'الدفعة', stage: 'المبادرة' };
const KEYS = ['q', 'view', 'status', 'step', 'effort', 'org', 'cohort', 'stage', 'track', 'joined', 'seen', 'stop', 'sort'];

export function OrgSelect({ orgs, value, onChange, all = 'كل الجهات', label = 'الجهة' }) {
  return (
    <select className="filter-select" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{all}</option>
      {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      <option value="none">بدون جهة</option>
    </select>
  );
}

/** نافذة «انقل إلى جهة» للمحددين. onMove(الجهة، اسمها) يعيد true حين اكتمل النقل */
function OrgDialog({ n, orgs, onMove, onClose }) {
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    const ok = await onMove(to).finally(() => setBusy(false));
    if (ok) onClose();
  };
  return (
    <Dlg title={`انقل ${participantsAr(n)} إلى جهة`} busy={busy} onClose={onClose} testid="org-dialog"
      foot={<>
        <button type="button" className="dy-gold" onClick={go} disabled={!to || busy}>{busy ? 'يُنقل…' : n === 1 ? 'انقل' : 'انقلهم'}</button>
        <button type="button" className="dy-txt" onClick={onClose} disabled={busy}>إلغاء</button>
      </>}>
      <label className="dy-field">الجهة<OrgSelect orgs={orgs} value={to} onChange={setTo} all="اختر الجهة" label="نقل إلى جهة" /></label>
    </Dlg>
  );
}

function Lvl({ p, d }) {
  const x = (p.placements || []).find((y) => y.dimension === d);
  if (!x) return <span className="la-muted">·</span>;
  return <span className={`la-lvl ${x.level}${x.approved_at ? '' : ' tentative'}`} title={x.approved_at ? 'معتمد' : 'مبدئي'}>{LVL[x.level]}</span>;
}

// منتقي «الأعمدة»: الأعمدة الاختيارية وحدها (الدائمة لا تُخفى)، والاختيار محفوظ لهذا المدير
function ColumnPicker({ cols, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const btn = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    // التركيز الأول على أول خانة، وEscape يغلق ويعيد التركيز إلى الزر
    ref.current?.querySelector('#pt-cols-menu input')?.focus();
    const away = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus(); } };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  const n = OPTIONAL_COLS.filter(([k]) => cols[k]).length;
  return (
    <div className="pt-cols" ref={ref}>
      <button ref={btn} type="button" className="refresh-btn" aria-expanded={open} aria-controls="pt-cols-menu" onClick={() => setOpen((x) => !x)}>الأعمدة{n ? ` (+${n})` : ''}</button>
      {open && (
        <div id="pt-cols-menu" className="pt-cols-menu" role="group" aria-label="أعمدة اختيارية">
          {OPTIONAL_COLS.map(([k, l]) => (
            <label key={k}><input type="checkbox" checked={!!cols[k]} onChange={() => onChange({ ...cols, [k]: !cols[k] })} /> {l}</label>
          ))}
          <small className="la-muted">الاسم والجهة والرحلة وما ينتظر ظاهرة دائمًا.</small>
        </div>
      )}
    </div>
  );
}

function List({ orgs, canWrite, onOpen, initialStatus }) {
  const [cols, setColsState] = useState(readCols);
  const setCols = (v) => { setColsState(v); writeCols(v); };
  const { toast, confirm } = useUI();
  const [f, setF, clearF, replaceF] = useFilters(KEYS, initialStatus ? { status: initialStatus } : {}, { scope: 'participants' });
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [picked, setPicked] = useState(() => new Set());
  const [asking, setAsking] = useState('');   // نافذة المحددين المفتوحة: org أو enroll أو status
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [density, setDensityState] = useState(readDensity);
  const setDensity = (v) => { setDensityState(v); writeDensity(v); };
  // الكثافة للشاشة العريضة وحدها؛ على الضيق بطاقات (la-cards) كما هي
  const wide = useWide();
  const compact = wide && density === 'compact';

  // القائمة كاملة مرة واحدة (الجميع، يقرؤهم الخادم صفحات من ألف)، والفلترة كلها في المتصفح فتستجيب فورًا
  // capped: القائمة بلغت حد الخادم، فما بعده لا يُرى إلا ببحث على الخادم (search)
  const [cap, setCap] = useState(null);
  const [listCohorts, setListCohorts] = useState([]);
  const [serverQ, setServerQ] = useState('');
  const [titles, setTitles] = useState({});
  // آخر بحث طُلب (نجح أو فشل): «حاول مرة أخرى» يعيده نفسه، فلا يُمرَّر حدث النقر مكان نص البحث
  const lastQ = useRef('');
  const load = useCallback(async (search = '') => {
    lastQ.current = search;
    setList(null); setError('');
    const r = await L('admin.participants', search ? { search } : {});
    if (!r.success) { setList([]); return setError(r.message); }
    setList(r.participants || []); setListCohorts(r.cohorts || []); setTitles(r.track_titles || {}); setCap(r.capped ? r.limit : null); setServerQ(search);
  }, []);
  useEffect(() => { load(); }, [load]);
  // طلبات حذف البيانات القائمة من المشاركين أنفسهم: تُنفَّذ من صفحة المشارك بمسار الحذف القائم
  const [erasures, setErasures] = useState(null);   // رد admin.erasures كما هو: ready والطلبات بأيامها
  // بعد كل تحميل للقائمة مرة واحدة: list تبدأ null ثم تُملأ، فكان يُطلب مرتين عند الفتح
  useEffect(() => { if (list) L('admin.erasures', {}).then((r) => setErasures(r.success ? r : null)); }, [list]);

  const everyone = list || [];
  // all: القائمة الظاهرة (بلا حسابات الاختبار إلا في عرضها)، وكل العدادات والتحديد والتصدير منها
  const all = useMemo(() => visibleBase(everyone, f.view), [everyone, f.view]);
  const tk = (p) => trackOfPlacements(p.placements) || p.track || '';
  const tn = (code) => trackName(code, titles);
  const tracks = useMemo(() => [...new Set(all.map((p) => trackOfPlacements(p.placements)).filter(Boolean))].sort(), [all]);
  const orgOf = (p) => orgs.find((o) => o.id === p.organization_id);
  const fields = useMemo(() => [
    { key: 'status', label: 'الحالات', get: (p) => (p.status === 'placed' && isProvisional(p) ? 'provisional' : p.status), options: [...Object.entries(STATUS), ...(f.status === 'provisional' || all.some((p) => p.status === 'placed' && isProvisional(p)) ? [['provisional', PROVISIONAL_STATUS_AR]] : [])] },
    { key: 'org', label: 'الجهات', get: (p) => p.organization_id || 'none', options: [...orgs.map((o) => [o.id, o.name]), ['none', 'بدون جهة']] },
    { key: 'track', label: 'المسارات', get: (p) => trackOfPlacements(p.placements) || p.track, options: tracks.map((k) => [k, tn(k)]) },
    // بعد الثلاثة الظاهرة (الباقي خلف «+ فلاتر»)، والعرض السريع «لم يكمل التسجيل» يغني عنه في الغالب
    { key: 'step', label: 'أين توقف', all: 'كل خطوات التسجيل', get: (p) => p.onboarding?.step, options: Object.entries(ONBOARDING_AR) },
    { key: 'effort', label: 'جدية الإجابة', get: effortOf, options: Object.entries(EFFORT_AR) },
    // دفعة المشارك من الخادم بقاعدة pickCohort نفسها التي تحكم رحلته
    { key: 'cohort', label: 'الدفعات', get: (p) => p.cohort_id || 'none', options: [...listCohorts.map((c) => [c.id, c.name]), ['none', 'بلا دفعة']] },
    // مرحلة المبادرة من الخادم (initiative_stage، initiativeStageKey نفسها التي تقرؤها قائمة المبادرات)
    { key: 'stage', label: 'مراحل المبادرة', aria: 'مرحلة المبادرة', get: (p) => p.initiative_stage, options: INITIATIVE_STAGE_KEYS.map((k) => [k, INITIATIVE_STAGE_LABEL[k]]) },
    // محطة الصورة أعلى الصفحة: الضغط على عددها يفتح من فيها
    { key: 'stop', label: 'المحطات', chip: 'المحطة', aria: 'محطة الرحلة', get: stopOf, options: STOPS.map((s, i) => [String(i), s]) },
    { key: 'joined', label: 'التسجيل', all: 'أي تاريخ تسجيل', type: 'period', get: (p) => p.created_at },
    { key: 'seen', label: 'آخر نشاط', all: 'أي آخر نشاط', type: 'period', get: seenAt },
  ], [orgs, tracks, listCohorts, titles, all, f.status]); // eslint-disable-line
  // phone: الجوال يُطابَق بأي صيغة يُكتب بها (filters.js)، وهو في النص أيضًا كما كان
  const spec = { fields, presets: PRESETS, phone: (p) => p.phone, text: (p) => [p.full_name, p.email, p.phone, p.job_title, orgOf(p)?.name || p.organization_name, p.employer_name, countryName(p.country), tk(p), tn(tk(p))].join(' ') };
  const SORTS = useMemo(() => ({
    name: (p) => p.full_name, org: (p) => orgOf(p)?.name || p.organization_name, track: (p) => tn(tk(p)),
    status: (p) => statusAr(p), step: (p) => ONBOARDING_STEPS.indexOf(p.onboarding?.step), joined: (p) => p.created_at,
    // ما ينتظر قرار الإدارة أولًا، ثم ما أُعيد للمشارك (waiting من whereNow في الخادم، now.js)
    waiting: (p) => (p.waiting?.who === 'admin' ? 2000 : p.waiting?.who === 'participant' ? 1000 : 0) + (p.waiting?.verdict?.state === 'stuck' ? 500 : p.waiting?.verdict?.state === 'late' ? 300 : 0) + (p.waiting?.n || 0),
  }), [orgs, titles]); // eslint-disable-line
  const shown = useMemo(() => sortRows(applyFilters(all, spec, f), SORTS, f.sort), [all, f, fields, SORTS]);
  // العدادات من القائمة بلا اختبار، وعدد «حسابات اختبار» من الكل
  const counts = useMemo(() => {
    const real = visibleBase(everyone, '');
    return { ...presetCounts(real, PRESETS), '': real.length, [TEST_VIEW]: everyone.length - real.length };
  }, [everyone]);
  // التبويبات في المشهد (PeopleStage)، وبقية العروض حقل «عرض خاص» في «تصفية» بأعدادها، والقيمة نفسها في الرابط (view)
  const special = PRESETS.filter((x) => !isTab(x.key) && (x.key !== GAP_VIEW || counts[GAP_VIEW] || f.view === GAP_VIEW))
    .sort((a, b) => Number(!counts[a.key]) - Number(!counts[b.key]));
  const panelFields = [{ key: 'view', label: 'العروض الخاصة', aria: 'عرض خاص', options: special.map((x) => [x.key, `${x.label} (${counts[x.key] ?? 0})`]) }, ...fields.map((x) => (NEAR[x.key] ? { ...x, near: NEAR[x.key] } : x))];
  // «بانتظار» يُخفى إن لم ينتظر أحد من الظاهرين شيئًا (البيانات صحيحة، والعمود الفارغ ضجيج)؛ الفرز به يبقى
  const showWaiting = shown.some((p) => p.waiting?.who);
  const nCols = (canWrite ? 1 : 0) + 1 + 1 + 1 + 1 + 1 + DIMS.length + 1 + 1;
  // بحث بلا نتيجة داخل تبويب أو تصفية: قد يكون الشخص خارجها، فيُقال كم يطابق في القائمة كلها ويُفتح بحثه فيها
  const qText = (f.q || '').trim();
  const narrowed = !!qText && isFiltered({ ...f, q: '' });
  const found = narrowed && !shown.length ? applyFilters(visibleBase(everyone, ''), spec, { q: f.q }).length : 0;
  const toSearch = () => requestAnimationFrame(() => document.querySelector('.flt-search input')?.focus());
  const outside = pickedOutside(picked, shown);
  const narrow = () => setPicked((s) => new Set(shown.filter((p) => s.has(p.id)).map((p) => p.id)));
  // roving tabindex: صف واحد في التبويب، والأسهم تنقل بين الصفوف، وEnter يفتح
  const [rove, setRove] = useState(0);
  // «اعرض المزيد» (قرار المالك 2026-12-21): يُرسم من الصفوف ROWS_STEP ثم يزيد بالطلب، فلا يُعاد رسم الدفعة كلها مع كل حرف
  // في البحث. التحديد والتصدير وقائمة السابق والتالي على ما يطابق الفلاتر كله (shown)، لا على المرسوم وحده
  const [more, setMore] = useState(ROWS_STEP);
  const filterSig = JSON.stringify(f);
  const firstSig = useRef(true);
  useEffect(() => { if (firstSig.current) { firstSig.current = false; return; } setMore(ROWS_STEP); }, [filterSig]);
  const drawn = shown.length > more ? shown.slice(0, more) : shown;
  const roveAt = Math.min(rove, Math.max(0, drawn.length - 1));
  const rowKey = (e, i, id) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter') return open(id);
    const j = rovingNext(e.key, i, drawn.length);
    if (j == null) return;
    e.preventDefault();
    setRove(j);
    e.currentTarget.parentElement?.children[j]?.focus();
  };
  // فتح مشارك يحفظ ترتيب ما يظهر الآن، فيتنقل المدير في الملفات بالسابق والتالي (review-queue.js)
  const open = (id, from = '') => { openFromList(id, { ids: (from ? waitingFirst : shown).map((p) => p.id), label: queueLabel(PRESETS, from || f.view) }); keepSpot(window.scrollY, id); onOpen(id); };
  // الرجوع من الملف: التمرير نفسه والتركيز على صف آخر ملف فُتح (review-queue.js)، بعد أن تُرسم القائمة
  const spot = useRef(undefined);
  if (spot.current === undefined) spot.current = takeSpot();
  useEffect(() => {
    const s = spot.current;
    if (!list || !s) return;
    spot.current = null;
    // الصف الذي يُعاد إليه قد يكون بعد المرسوم: يُرسم ما يبلغه قبل التمرير
    const at = s.id ? shown.findIndex((p) => p.id === s.id) : -1;
    if (at >= ROWS_STEP) setMore(Math.ceil((at + 1) / ROWS_STEP) * ROWS_STEP);
    requestAnimationFrame(() => {
      window.scrollTo({ top: s.y });
      const row = s.id && document.querySelector(`tr[data-pid="${CSS.escape(s.id)}"]`);
      if (row) { const i = Number(row.dataset.i); if (Number.isFinite(i)) setRove(i); row.tabIndex = 0; row.focus({ preventScroll: true }); }
    });
  }, [list]);

  const toggle = (id) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const allOn = shown.length > 0 && shown.every((p) => picked.has(p.id));
  const toggleAll = () => setPicked((s) => { const n = new Set(s); shown.forEach((p) => (allOn ? n.delete(p.id) : n.add(p.id))); return n; });

  const move = async (moveTo) => {
    // الهدف باسمه في التأكيد، فلا يُنقل أحد إلى جهة غير المقصودة
    const target = moveTo === 'none' ? 'فكّ ارتباطهم بأي جهة' : `«${orgs.find((o) => o.id === moveTo)?.name || 'الجهة المختارة'}»`;
    const off = outside ? ` (منهم ${outside} خارج القائمة الظاهرة)` : '';
    if (!(await confirm(moveTo === 'none' ? `${target} لـ${participantsAr(picked.size)}${off}؟` : `نقل ${participantsAr(picked.size)}${off} إلى ${target}؟`, { ok: picked.size === 1 ? 'انقل' : 'انقلهم' }))) return false;
    const r = await assignOrgGuarded({ participant_ids: [...picked], organization_id: moveTo === 'none' ? null : moveTo }, confirm);
    await tellOrgMove(r, { toast, confirm });
    if (r.success) setPicked(new Set());
    if (movedAny(r)) load();
    return !!r.success;
  };
  // التذكير الموحد للمحددين في أي مرحلة (Nudges.jsx): معاينة مجمّعة بالمرحلة قبل الإرسال، والحد المشترك على الخادم
  const [nudging, setNudging] = useState(null);
  const [report, setReport] = useState(false);
  const [gaps, setGaps] = useState(false);
  // طلب إعادة القياس للمحددين ممن سلّموا ولم يُعتمدوا (can_retake من الخادم): المدخل نفسه الذي في ملف المشارك
  const pickedRetake = all.filter((p) => picked.has(p.id) && p.can_retake).length;
  // الاعتماد الجماعي بالمستوى المحسوب (BulkApprove): للمحددين ممن ينتظرون الاعتماد، والحكم والاستبقاء على الخادم
  const [bulkApprove, setBulkApprove] = useState(null);
  // زوج «قارن»: الحساب ونظيره الأول من القائمة كاملة
  const [comparing, setComparing] = useState(null);
  const peers = (a, b) => (a.maybe_duplicate_of || []).includes(b.id) || (b.maybe_duplicate_of || []).includes(a.id);
  const compareOf = (p) => { const q = everyone.find((x) => (p.maybe_duplicate_of || []).includes(x.id)); if (q) setComparing([p, q]); else toast('الحساب الآخر خارج القائمة الحالية؛ امسح البحث لتظهر القائمة كاملة'); };
  const pickedPending = all.filter((p) => picked.has(p.id) && p.status === 'pending_approval').map((p) => p.id);
  const shownPending = shown.filter((p) => p.status === 'pending_approval').map((p) => p.id);
  const askRetake = async () => {
    if (!(await confirm(`طلب إعادة القياس من ${participantsAr(pickedRetake)}؟ يُلغى قياسهم الحالي، وتظهر لكل منهم بطاقة في الموقع ويصله بريد يطلب الإعادة بتأنٍّ.`, { danger: true, ok: 'اطلب الإعادة' }))) return;
    const ids = all.filter((p) => picked.has(p.id) && p.can_retake).map((p) => p.id), r = { done: 0, skipped: 0 };
    for (let i = 0; i < ids.length; i += BULK_MAX) {
      const x = await L('admin.reset-assessment', { participant_ids: ids.slice(i, i + BULK_MAX) });
      if (!x.success) { if (i) load(); return toast(i ? `طُلبت الإعادة من ${r.done} ثم توقفت: ${x.message}` : x.message, 'error'); }
      r.done += x.done || 0; r.skipped += x.skipped || 0;
    }
    toast(`طُلبت الإعادة من ${r.done}${r.skipped ? `، وتُخطّي ${r.skipped}` : ''}`);
    setPicked(new Set()); load();
  };
  // أعمدة التصدير: تعريف واحد، والزر الموحد يسأل ماذا يُصدَّر وأي أعمدة
  const lv = (p, d) => LVL[(p.placements || []).find((x) => x.dimension === d)?.level] || '';
  // تغيير الحالة والإلحاق بدفعة للمحددين: الإجراءان نفساهما اللذان في ملف المشارك (admin.status و admin.cohort-enroll)، بطلب واحد (BulkPeople.jsx)
  const cohorts = useBulkCohorts(canWrite);
  // النموذج نفسه في مركز البريد: المعاينة والاستثناء والسجل هناك، فلا يُكتب إرسال ثانٍ هنا
  const notifyPicked = () => {
    const href = seedBroadcast([...picked], backHere('المشاركين'));
    if (href) window.location.hash = href; else toast(`الحد ${BROADCAST_MAX} مستلم في الإرسال الواحد`);
  };
  const clearPicked = () => setPicked(new Set());
  const remindPicked = () => setNudging({ ids: [...picked], bulk: true });
  const remindText = 'ذكّر';
  const remindHint = 'بريد يسمّي لكل واحد مرحلته وخطوته التالية، بمعاينة قبل الإرسال';
  const tight = !wide && outside > 0;   // على الهاتف يأخذ «خارج القائمة» موضع «ذكّر»، فينزل إلى «إجراءات أخرى»
  // ما نُقل أو تغيّر يفرغ التحديد، والمتوقف في منتصفه يبقيه ليُنقل الباقون
  const bulkDone = (r) => { if (r?.code !== 'partial_move') setPicked(new Set()); load(serverQ); };
  const exportCols = [
    // البريد والجوال sensitive: غير مختارين افتراضيًا (chosenColumns)، ويُصدَّران باختيار صريح مع تنبيه (المرحلة 9)
    { key: 'name', label: 'الاسم', width: 26, get: (p) => p.full_name }, { key: 'email', label: 'البريد', width: 30, sensitive: true, contact: true, get: (p) => p.email },
    { key: 'phone', label: 'الجوال', width: 16, sensitive: true, contact: true, get: (p) => p.phone }, { key: 'title', label: 'المسمى', width: 22, get: (p) => p.job_title },
    { key: 'org', label: 'الجهة', width: 24, get: (p) => orgOf(p)?.name || p.organization_name },
    { key: 'employer', label: 'جهة العمل', width: 24, get: (p) => employerOf(p) },
    { key: 'country', label: 'الدولة', width: 16, get: (p) => countryName(p.country) },
    { key: 'years', label: 'سنوات الخبرة', width: 12, get: (p) => p.years_experience },
    ...DIMS.map((d) => ({ key: `lvl_${d}`, label: DIM[d], width: 12, get: (p) => markProvisional(lv(p, d), (p.placements || []).some((x) => x.dimension === d && x.source === 'provisional' && !x.approved_at)) })),
    { key: 'cohort', label: 'الدفعة', width: 22, get: (p) => listCohorts.find((c) => c.id === p.cohort_id)?.name },
    { key: 'track', label: 'المسار', width: 28, get: (p) => markProvisional(tn(tk(p)), isProvisional(p)) }, { key: 'track_code', label: 'رمز المسار', width: 10, get: (p) => tk(p) },
    { key: 'status', label: 'الحالة', width: 18, get: (p) => statusAr(p) },
    { key: 'step', label: 'أين توقف', width: 18, get: (p) => p.onboarding?.label }, { key: 'remaining', label: 'المتبقي', width: 40, get: (p) => p.onboarding?.remaining },
    { key: 'effort', label: 'جدية الإجابة', width: 16, get: (p) => EFFORT_AR[effortOf(p)] },
    { key: 'retake', label: 'طلب الإعادة', width: 16, get: (p) => (p.retake ? date(p.retake.requested_at) : '') },
    { key: 'joined', label: 'التسجيل', width: 16, get: (p) => date(p.created_at) }, { key: 'seen', label: 'آخر نشاط', width: 16, get: (p) => date(seenAt(p)) }, { key: 'login', label: 'آخر دخول', width: 16, get: (p) => date(p.last_login_at) },
  ];

  // القائمة مفلترة بجهة أو دفعة واحدة: يُسمّى النطاق في سطر التدقيق واسم الملف (narrowOf في exports.js)
  const exportNarrow = narrowOf(f, { orgs, cohorts: listCohorts });
  const [exporting, setExporting] = useState('');
  const chosen = everyone.filter((p) => picked.has(p.id));
  const exp = exportLabel({ label: 'تصدير القائمة المعروضة', all: (f.view === TEST_VIEW ? everyone : all).length, filtered: shown.length, selected: chosen.length });
  // «ابدأ بمن ينتظرك»: أول من ينتظر قرار الإدارة، بترتيب «المطلوب» نفسه، والسابق والتالي في ملفه بينهم وحدهم
  const waitingFirst = sortRows(applyFilters(visibleBase(everyone, ''), spec, { view: 'needs' }), SORTS, '-waiting');
  const first = waitingFirst[0] || null;
  return (
    <>
      <PeopleStage people={list && !error ? visibleBase(everyone, '') : null} failed={!!error} counts={counts} view={f.view || ''} stop={f.stop || ''} onTab={(k) => setF({ view: k, stop: '' })} onStop={(k) => setF({ view: '', stop: k })}
        first={first && { onClick: () => open(first.id, 'needs') }} onAdd={canWrite ? () => setAdding(true) : null}
        links={<>
          {canWrite && <MoreMenu text="أضف مشاركين ▾" label="إضافة المشاركين" items={[{ label: 'مشارك واحد', run: () => setAdding(true) }, { label: 'استيراد من قائمة', run: () => setImporting(true) }]} />}
          <MoreMenu text="تنزيل القائمة ▾" label="تنزيل المشاركين" items={[
            { label: exp.text, title: exp.empty ? EXPORT_EMPTY : undefined, run: () => (exp.empty ? toast(EXPORT_EMPTY) : setExporting('list')) },
            // التنزيل الموحد بالمجموعات من الخادم (participants-export.ts): القياس والنتائج والنهائية مع الحجب والتدقيق
            { label: 'تنزيل البيانات', run: () => (everyone.length ? setExporting('data') : toast(EXPORT_EMPTY)) },
          ]} />
          <MoreMenu text="المزيد ▾" label="المزيد من إجراءات المشاركين" items={[{ label: 'فاعلية التذكير', run: () => setReport(true) }, { label: 'بيانات الجهة الناقصة', run: () => setGaps(true) }]} />
        </>} />
      <StagePage className="ppl-pg is-wide">
      <FilterBar scope="participants" state={f} set={setF} clear={() => { clearF(); if (isTab(f.view) && f.view) setF({ view: f.view }); }} replace={replaceF} fields={panelFields} inline={['org', 'cohort', 'stage', 'sort']} quiet={isTab(f.view) ? ['view'] : []}
        shown={shown.length} total={all.length} noun="مشارك" placeholder="ابحث بالاسم أو البريد أو الجوال أو الجهة"
        capped={cap ? { limit: cap, onSearch: (q) => load(q) } : null}
        calm known={!!list && !error} sorts={SORT_OPTS}
        tools={<>
          {wide && <button type="button" className="refresh-btn pt-density" aria-pressed={compact} title="كثافة الجدول على الشاشة العريضة" onClick={() => setDensity(compact ? 'comfy' : 'compact')}>{compact ? 'عرض مريح' : 'عرض مضغوط'}</button>}
          <ColumnPicker cols={cols} onChange={setCols} />
        </>} />
      {serverQ && <div className="flt-cap" role="status">نتائج البحث في كل المشاركين عن «{serverQ}». <button type="button" className="flt-link" onClick={() => load()}>عُد إلى القائمة</button></div>}
      <ErasureBanner data={erasures} isSuper={isSuperAdmin()} onOpen={onOpen} />
      {canWrite && !picked.size && (f.view === 'approval' || f.view === 'needs') && shownPending.length > 0 && (
        <p className="ppl-hint" role="note">
          <span>{shownPending.length === 1 ? 'واحد' : shownPending.length} بانتظار اعتماد المسار.</span>
          <button type="button" className="stg-act" title="يُعتمد المتسق بمستواه المحسوب، ويبقى غيره لمراجعتك" onClick={() => setBulkApprove(shownPending.slice(0, BULK_MAX))}>اعتمد المتسقين{shownPending.length > BULK_MAX ? ` (أول ${BULK_MAX})` : ''}</button>
        </p>
      )}
      {gaps && <EmployerGaps onClose={() => setGaps(false)} onOpen={(id) => { setGaps(false); onOpen(id); }} />}
      {report && <NudgeReport onClose={() => setReport(false)} onOpen={(id) => { setReport(false); onOpen(id); }} />}
      {/* تذكير واحد من سطره لا يمس المحددين */}
      {nudging && <NudgeSheet ids={nudging.ids} onClose={(sent) => { setNudging(null); if (sent && nudging.bulk) setPicked((p) => new Set([...p].filter((id) => !sent.includes(id)))); }} />}
      {comparing && <DupCompare a={comparing[0]} b={comparing[1]} canWrite={canWrite} flagged={peers(...comparing)} orgName={(p) => orgOf(p)?.name || p.organization_name} cohortName={(p) => listCohorts.find((c) => c.id === p.cohort_id)?.name}
        onClose={(changed) => { setComparing(null); if (changed) load(serverQ); }} />}
      {bulkApprove && <BulkApprove ids={bulkApprove} onPerson={onOpen} onClose={(changed) => { setBulkApprove(null); if (changed) { setPicked(new Set()); load(serverQ); } }} />}
      <div className="table-wrap"><table className={`data-table t24 pt-table${canWrite ? ' has-pick' : ''}${compact ? ' pt-compact' : ''} ${colsClass(cols)}`}>
        <thead><tr>
          {canWrite && <th className="col-pick"><PickBox aria-label="تحديد الكل" checked={allOn} some={shown.some((p) => picked.has(p.id))} onChange={toggleAll} /></th>}
          <SortTh k="name" state={f} set={setF} className="col-name">الاسم</SortTh><SortTh k="step" state={f} set={setF} className="col-line">الرحلة</SortTh><SortTh k="status" state={f} set={setF} className="col-now">الآن</SortTh>
          {showWaiting ? <SortTh k="waiting" state={f} set={setF} className="col-act">المطلوب</SortTh> : <th className="col-act"><span className="sr-only">الإجراء</span></th>}
          <SortTh k="track" state={f} set={setF} className="col-track">المسار</SortTh><th className="col-email">البريد</th>{DIMS.map((d) => <th key={d} className="col-levels">{DIM[d]}</th>)}<SortTh k="joined" state={f} set={setF} className="col-joined">التسجيل</SortTh>
        </tr></thead>
        <tbody>
          {!list ? <tr className="loading-row"><td colSpan={nCols}><Spinner /></td></tr>
            : error ? <tr><td colSpan={nCols}><div className="la-err">{error} <button className="btn-sm ghost" onClick={() => load(lastQ.current)}>حاول مرة أخرى</button></div></td></tr>
              : !shown.length ? <tr><td colSpan={nCols}>{all.length && qText ? (
                <Empty compact title="لا مشاركين لهذه الفلاتر" hint={!narrowed ? 'جرّب اسمًا أقصر، أو بريدًا، أو رقم جوال.' : found ? `${participantsAr(found)} بهذا البحث خارج ما يُعرض الآن.` : 'ولا أحد بهذا البحث في القائمة كلها.'}>
                  {found > 0 && <button className="btn-sm primary" type="button" onClick={() => { replaceF(Object.fromEntries(KEYS.map((k) => [k, k === 'q' || k === 'sort' ? f[k] || '' : '']))); toSearch(); }}>ابحث في الكل ({counts['']})</button>}
                  <button className="btn-sm ghost" type="button" onClick={() => { setF({ q: '' }); toSearch(); }}>امسح البحث</button>
                </Empty>
              ) : all.length ? <NoMatch what="مشاركين" /> : <Empty title="لا مشاركين بعد" hint="يظهر هنا كل من يسجل من رابط جهته، ومن تضيفه أنت.">{canWrite && <><button className="btn-sm ghost" type="button" onClick={() => setImporting(true)}>أضف مشاركين من قائمة</button><button className="btn-sm ghost" type="button" onClick={() => setAdding(true)}>أضف مشاركًا واحدًا</button></>}</Empty>}</td></tr>
                : drawn.map((p, i) => {
                  const og = orgOf(p);
                  const code = trackOfPlacements(p.placements);
                  const at = nowOf(p);
                  const act = actOf(p);
                  const early = isProvisional(p);   // مستواه مبدئي: لا تُقال جدية إجابته هنا، فقارئ إثباته لا يراها قبل قراءته
                  const extra = [early && ['', PROVISIONAL_STATUS_AR, 'بدأ رحلته، ويثبت مستواه من عمله'], effortOf(p) === 'low' && ['bad', EFFORT_AR.low, p.effort.note], effortOf(p) === 'watch' && ['warn', 'يُراجع', p.effort.note],
                    p.retake && ['', 'طُلبت الإعادة', `طُلبت الإعادة ${date(p.retake.requested_at)}، ولم يسلّم قياسًا جديدًا بعد`]].filter(Boolean);
                  return (
                    <tr key={p.id} data-pid={p.id} data-i={i} tabIndex={i === roveAt ? 0 : -1} style={{ cursor: 'pointer' }} onClick={() => open(p.id)} onFocus={(e) => { if (e.target === e.currentTarget) setRove(i); }} onKeyDown={(e) => rowKey(e, i, p.id)}>
                      {canWrite && <td className="col-pick" onClick={(e) => e.stopPropagation()}><PickBox aria-label={`تحديد ${p.full_name}`} checked={picked.has(p.id)} onChange={() => toggle(p.id)} /></td>}
                      <td className="col-name"><b title={compact ? p.email : undefined}>{/* رابط حقيقي: يُفتح في تبويب جديد ويُنسخ، والنقر العادي للصف كله */}
                        <a href={formatRoute({ ctx: 'leaders', tab: 'participants', id: p.id })} tabIndex={-1} onClick={(e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) e.stopPropagation(); else e.preventDefault(); }}>{p.full_name}</a></b>{p.is_test && <> <span className="la-chip" title="حساب اختبار داخلي: خارج الإحصاءات">اختبار</span></>}{p.merged_into && <> <span className="la-chip" data-testid="merged-badge" title="مدموج في حساب آخر للشخص نفسه: خارج أرقام الجهة وتصديرها">مدموج</span></>}{isMaybeDup(p) && <> <button type="button" className="la-chip warn" data-testid="dup-badge" title="اسم مطابق في الجهة والدفعة نفسيهما: قارن" onClick={(e) => { e.stopPropagation(); compareOf(p); }}>قد يكون مكررًا، قارن</button></>}
                        {' '}<small className="pl-org" title={p.job_title || undefined}>{og ? og.name : p.organization_name || 'بلا جهة'}</small>
                        {/* وُجد ببريده أو برقمه: يظهر تحت الاسم، فيُعرف لماذا ظهر الصف */}
                        {mailHit(f.q, p.email) && !cols.email && <small dir="ltr">{p.email}</small>}
                        {phoneMatches(f.q, p.phone) && <small className="pt-phone" dir="ltr">{p.phone}</small>}</td>
                      <td className="col-line"><JourneyLine p={p} late={at.late} /></td>
                      <td className="col-now" title={at.full || undefined}>{at.text ? <span className="pl-now">{at.text}</span> : <StatusChip status={p.status} />}
                        {compact ? extra.length > 0 && <> <span className="la-chip" title={extra.map(([, l, t]) => (t ? `${l}: ${t}` : l)).join('، ')}>+{extra.length}<span className="sr-only">: {extra.map((x) => x[1]).join('، ')}</span></span></>
                          : extra.map(([tone, l, t]) => <React.Fragment key={l}> <span className={`la-chip${tone ? ` ${tone}` : ''}`} title={t}>{l}</span></React.Fragment>)}
                        {at.sub && <>{' '}<small className={at.late ? 'late' : at.due ? 'due' : undefined}>{at.sub}</small></>}</td>
                      <td className="col-act">{act === 'review' ? <button type="button" className="pl-act" aria-label={`راجع ${p.full_name}`} onClick={(e) => { e.stopPropagation(); open(p.id); }}>راجع</button>
                        : act === 'nudge' && canWrite ? <button type="button" className="pl-act" aria-label={`ذكّر ${p.full_name}`} onClick={(e) => { e.stopPropagation(); setNudging({ ids: [p.id] }); }}>ذكّر</button> : null}</td>
                      <td data-label="المسار" className="col-track">{code ? <span className="pt-track" title={code}>{tn(code)}<span className="sr-only"> ({code})</span></span> : <span className="la-muted">·</span>}</td>
                      <td data-label="البريد" className="col-email"><span dir="ltr">{p.email}</span></td>
                      {DIMS.map((d) => <td key={d} data-label={DIM[d]} className="col-levels"><Lvl p={p} d={d} /></td>)}
                      <td data-label="التسجيل" className="col-joined">{date(p.created_at)}</td>
                    </tr>
                  );
                })}
        </tbody>
      </table></div>
      {list && !error && shown.length > drawn.length && (
        <div className="la-row" data-testid="rows-more">
          <button type="button" className="btn-sm ghost" onClick={() => setMore((n) => n + ROWS_STEP)}>اعرض المزيد</button>
          <small className="la-muted" role="status">يظهر {drawn.length} من {shown.length}</small>
        </div>
      )}
      {canWrite && picked.size > 0 && (
        <SelDock n={picked.size} testid="picked-dock" onClear={wide ? clearPicked : null}
          note={outside > 0 && <>{wide && 'منهم '}{outside} خارج القائمة{wide && <> <button type="button" className="ppl-narrow" onClick={narrow}>اقصر على الظاهر</button></>}</>}
          act={pickedPending.length > 0
            ? <button type="button" className="stg-go" onClick={() => setBulkApprove(pickedPending.slice(0, BULK_MAX))} title="يُعتمد المتسق بمستواه المحسوب، ويبقى غيره لمراجعتك">اعتمد الجاهز{pickedPending.length > BULK_MAX ? ` (أول ${BULK_MAX})` : ''}</button>
            : <button type="button" className="stg-go" onClick={remindPicked} title={remindHint}>{remindText}</button>}
          more={[
            tight && pickedPending.length > 0 && { key: 'remind', label: remindText, title: remindHint, onClick: remindPicked },
            { key: 'notify', label: 'أرسل تنبيهًا', title: 'عنوان ونص تكتبهما، إلى المنصة أو البريد أو كليهما، بمعاينة قبل الإرسال', onClick: notifyPicked },
            { key: 'org', label: 'انقل إلى جهة', onClick: () => setAsking('org') },
            cohorts.length > 0 && { key: 'enroll', label: 'انقل إلى دفعة أخرى', title: 'المشارك يدخل دفعة جهته تلقائيًا. هذا للاستثناء: فرد في دفعة جهة، أو نقل بين دفعتين', onClick: () => setAsking('enroll') },
            { key: 'status', label: 'غيّر الحالة', onClick: () => setAsking('status') },
            pickedRetake > 0 && { key: 'retake', label: `اطلب إعادة القياس (${pickedRetake})`, title: 'يُلغى قياسهم، وتظهر لكل منهم بطاقة في الموقع ويصله بريد يطلب الإعادة بتأنٍّ', onClick: askRetake },
            chosen.length === 2 && { key: 'compare', label: 'قارن بينهما', onClick: () => setComparing(chosen) },
            !wide && outside > 0 && { key: 'narrow', label: 'اقصر على الظاهر', onClick: narrow },
            !wide && { key: 'clear', label: 'إلغاء التحديد', onClick: clearPicked },
          ]}>
          {!tight && pickedPending.length > 0 && <button type="button" onClick={remindPicked} title={remindHint}>{remindText}</button>}
        </SelDock>
      )}
      </StagePage>
      {asking === 'org' && <OrgDialog n={picked.size} orgs={orgs} onMove={move} onClose={() => setAsking('')} />}
      {asking === 'enroll' && <EnrollDialog ids={[...picked]} cohorts={cohorts} onDone={bulkDone} onClose={() => setAsking('')} orgOf={(id) => everyone.find((p) => p.id === id)?.organization_id} />}
      {asking === 'status' && <StatusDialog ids={[...picked]} onDone={bulkDone} onClose={() => setAsking('')} />}
      {exporting === 'list' && <ExportDialog scope="participants" meta={{ kind: 'PPL', title: 'مشاركو برنامج القادة', sheet: 'المشاركون', file: 'Participants' }} columns={exportCols} contact={canWrite}
        sets={{ selected: chosen, filtered: shown, all: f.view === TEST_VIEW ? everyone : all }} noun="مشارك" isTest={(p) => p.is_test === true} withTest={f.view === TEST_VIEW} onClose={() => setExporting('')} />}
      {exporting === 'data' && <ParticipantsExportDialog sets={{ selected: chosen, filtered: shown, all: everyone }} contact={canWrite} narrow={exportNarrow} onClose={() => setExporting('')} />}
      {importing && <ImportParticipants orgs={orgs} onClose={(added) => { setImporting(false); if (added) { toast('أُضيف المشاركون'); load(); } }} />}
      {adding && (
        <Form title="إضافة مشارك" className="dy-form" saveLabel="أضف"
          fields={[{ name: 'full_name', label: 'الاسم' }, { name: 'email', label: 'البريد', type: 'email', dir: 'ltr' }, { name: 'organization_name', label: 'الجهة' }, { name: 'job_title', label: 'المسمى' }]}
          onSave={(row) => L('admin.create-participant', row)}
          onClose={(saved) => { setAdding(false); if (saved) { toast('أُضيف المشارك'); load(); } }} />
      )}
    </>
  );
}

// حذف مشارك بأثر: ما سيُمحى معه، وما يمنعه (شهادة سارية أو دفع مؤكد)؛ للمدير العام بكتابة البريد
function PersonDanger({ p, onDeleted, erasurePending = false }) {
  const { toast, confirm } = useUI();
  const [open, setOpen] = useState(false);
  const [impact, setImpact] = useState(null);
  const [typed, setTyped] = useState('');
  useEffect(() => { if (open && !impact) L('admin.participant-impact', { participant_id: p.id }).then(setImpact); }, [open, impact, p.id]);
  const remove = async () => {
    const r = await L('admin.participant-delete', { participant_id: p.id, confirm_email: typed });
    if (!r.success) return toast(r.message, 'error');
    // ما بقي عليه في نافذة لا تختفي وحدها: فيها العنوان الوحيد الباقي لإرسال التأكيد يدويًّا
    const follow = deleteFollowUp(r);
    if (follow) await confirm(follow, { ok: 'فهمت' }); else toast('حُذف المشارك');
    onDeleted();
  };
  const c = impact?.counts || {};
  return (
    <section className="la-card of-danger">
      <div className="of-danger-head">
        <div><b>منطقة الخطر</b><small>الإيقاف (تغيير الحالة) يحفظ البيانات. الحذف نهائي ويمحو ملفاته المرفوعة، وهو للمدير العام.</small></div>
        {!erasurePending && <button type="button" className="btn-sm danger" aria-expanded={open} onClick={() => setOpen(!open)}>حذف المشارك…</button>}
      </div>
      {/* للتنفيذ مسار واحد: من له طلب قائم يُنفَّذ طلبه من بطاقته فيُغلق ويُبلَّغ (التصور 4.9) */}
      {erasurePending && <p className="la-where" role="note">لهذا المشارك طلب حذف قائم. نفّذه من بطاقة الطلب أعلى الملف ليُغلق الطلب ويُبلَّغ.</p>}
      {open && (
        <div className="of-danger-body">
          {!impact ? <small>جارٍ حساب الأثر…</small> : !impact.success ? <p className="of-err">{impact.message}</p> : impact.blockers.length ? (
            <p className="of-err">لا يمكن حذفه الآن: {impact.blockers.join('، ')}.</p>
          ) : (
            <>
              <p>سيُمحى معه: {c.assessments} قياس، و{c.submissions} نموذج، و{c.capstones} وثيقة، و{c.requirements} متطلب، و{c.sessions} جلسة، وكل ملفاته المرفوعة. اكتب بريده للتأكيد:</p>
              <input dir="ltr" aria-label="اكتب بريد المشارك للتأكيد" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={p.email} />
              <button type="button" className="btn-sm danger" disabled={typed.trim().toLowerCase() !== p.email} onClick={remove}>حذف نهائي</button>
            </>
          )}
        </div>
      )}
    </section>
  );
}

const EDIT_FIELDS = [
  { name: 'full_name', label: 'الاسم' },
  { name: 'email', label: 'البريد', type: 'email', dir: 'ltr', help: 'تغييره يُسقط توثيقه، فيوثّقه المشارك عند دخوله التالي' },
  { name: 'phone', label: 'الجوال', dir: 'ltr' },
  { name: 'job_title', label: 'المسمى' },
  { name: 'organization_name', label: 'اسم الجهة في الملف (يستبدله اسم الجهة الراعية عند الربط)' },
  // جهة العمل الفعلية والدولة (الترحيل 20261130300000): لا يمسهما الربط بجهة راعية
  { name: 'employer_name', label: 'جهة العمل الفعلية' },
  { name: 'country', label: 'الدولة', type: 'select', empty: 'غير محددة', options: Object.fromEntries(countryOptions().map((c) => [c.code, c.name])) },
];

function Person({ id, orgs, canWrite, onBack, onNav }) {
  const { toast, confirm, prompt } = useUI();
  const [picked, setTab] = useState(() => urlTab(readQuery())); // التبويب الذي اختاره المدير في هذا الملف، أو في رابطه
  // كل جزء يكتب ما يخصه في سؤال الرابط ويُبقي غيره: التبويب، والإجابات المفتوحة، وطلب الحذف
  const setQs = (k, v) => { const p = new URLSearchParams(readQuery()); if (v) p.set(k, v); else p.delete(k); writeQuery(p.toString()); };
  // موضعه في القائمة التي فُتح منها (لقطة الجلسة)، وإلا فلا شريط تنقل
  // الطابور الموحد (openFromList): القائمة التي فُتح منها ورابطها، فـ«→ القائمة» يرجع إليها لا إلى المشاركين دائمًا
  // الطابور لهذا الملف وحده: فُتح منه أو وُصل إليه بالتنقل فيه (personQueueFor)، فلا يتسرب طابور قائمة سابقة إلى بحث أو رابط مباشر
  const queue = useMemo(() => personQueueFor(id), [id]);
  const pos = useMemo(() => position(queue, id), [queue, id]);
  const fromList = !!(queue?.back && pos);
  const back = useCallback(() => { if (fromList && queue.back !== window.location.hash) window.location.hash = queue.back; else onBack(); }, [fromList, queue, onBack]);
  const navTo = useCallback((d) => { markPersonCursor(d); onNav(d); }, [onNav]);
  useQueueKeys(pos, navTo);
  // «عاين بعين الخبير» في رأس الملف: ما يصل المستشار أو الخبير المسند عنه بمفاتيح الرؤية النافذة (visibility.js)
  const [previewAs, setPreviewAs] = useState(false);
  const [finalShown, setFinalShown] = useState(false);
  const [go, setGo] = useState(null);   // مرحلة نُقرت في مسار الرأس، فتُفتح في تبويب الرحلة
  // طلب الحذف: بطاقته أعلى الملف، وورقته تُفتح من البطاقة أو الشريط أو رابط بريد المالك (?erasure=open)
  const [erasure, setErasure] = useState(null);
  const [erasureOpen, setErasureOpen] = useState(() => wantsOpen(id) || /(^|&)erasure=open(&|$)/.test(readQuery()));
  useEffect(() => { dropOpen(id); }, [id]);
  const loadErasure = useCallback(() => L('admin.erasure-get', { participant_id: id }).then((x) => setErasure(x.success ? x : null)), [id]);
  useEffect(() => { loadErasure(); }, [loadErasure]);
  const closeErasure = () => { setErasureOpen(false); setQs('erasure', null); };
  const [r, setR] = useState(null);
  const [status, setStatus] = useState('');
  const [levels, setLevels] = useState({});
  const [notes, setNotes] = useState({});
  const [approveErr, setApproveErr] = useState('');   // تعذّر الاعتماد: يبقى تحت البطاقة حتى المحاولة التالية أو تغيير المكتوب
  const [sub, setSub] = useState(null);
  const [editing, setEditing] = useState(false);
  const [linkWith, setLinkWith] = useState('');   // جوال لحساب قائم عند التعديل: يُقترح ربطه (can_link)
  const [cohorts, setCohorts] = useState(null);   // الدفعات المفتوحة للتسجيل الصريح
  const [cohortTo, setCohortTo] = useState('');
  // «إجابات القياس»: لوحة جانبية للمدير ذي الكتابة، وعنوانها قابل للنسخ (?answers=<البُعد> أو all)
  const [answers, setAnswers] = useState(() => (canWrite ? new URLSearchParams(readQuery()).get('answers') : null));
  const openAnswers = (d) => { const v = d || 'all'; setAnswers(v); setQs('answers', v); };
  const closeAnswers = () => { setAnswers(null); setQs('answers', null); };
  useEffect(() => {
    if (!canWrite) return;
    L('admin.programs', {}).then((x) => setCohorts(x.success ? (x.cohorts || []).filter((c) => !c.is_default && c.status !== 'closed') : []));
  }, [canWrite]);

  const load = useCallback(async () => {
    const d = await L('admin.participant', { id });
    setR(d);
    if (!d.success) return;
    setStatus(d.participant.status);
    const latest = (d.assessments || []).find((a) => a.status === 'submitted');
    const lv = {}, nt = {};
    DIMS.forEach((dm) => {
      const x = d.profile?.dimensions.find((y) => y.dimension === dm);
      const ev = latest?.assessment_results?.find((y) => y.dimension === dm)?.evaluation;
      // قبل الاعتماد يُقترح مستوى المعيار؛ بعده يبقى ما اعتُمد
      lv[dm] = (!x?.approved && ev ? ev.level : x?.level) || '';
      nt[dm] = x?.note || '';
    });
    setLevels(lv); setNotes(nt);
  }, [id]);
  useEffect(() => { load(); }, [load]);

  // «موعد متابعة»: قراءة مستقلة، فتعذّرها لا يُسقط الملف
  const follows = useFollows(id);
  const [following, setFollowing] = useState(false);
  const canFollow = follows.ready && follows.canAct && !following && !follows.items.some((x) => x.mine && !x.done);
  const headBack = { label: fromList && queue.label ? queue.label : 'المشاركون', onClick: back };
  if (!r) return <><Stage className="psn" low busy title="المشاركون" back={headBack} say="لحظة…" /><StagePage className="psn-pg"><Spinner /></StagePage></>;
  if (!r.success) return <><Stage className="psn" low title="المشاركون" back={headBack} say="تعذّر فتح الملف" /><StagePage className="psn-pg"><div className="la-err" role="alert">{r.message} <button className="btn-sm ghost" onClick={load}>حاول مرة أخرى</button></div></StagePage></>;

  const p = r.participant;
  const prof = r.profile;
  const statusNow = participantStatusAr({ status: p.status, level_provisional: prof?.provisional }) || p.status;
  const latest = (r.assessments || []).find((a) => a.status === 'submitted');
  const res = (d) => latest?.assessment_results?.find((x) => x.dimension === d);
  const approvedAt = (r.history || []).filter((h) => h.action === 'placement.approve').map((h) => h.created_at).filter(Boolean).sort().at(-1) || stageDoneOn((r.journey || []).find((s) => s.key === 'approval') || {});
  // المستوى القائم في البُعد: المعتمد أو المسجل من القياس، وإلا المحسوب من آخر قياس
  const currentLevel = (d) => prof?.dimensions?.find((y) => y.dimension === d)?.level || res(d)?.evaluation?.level || null;
  const act = async (action, body, ok) => {
    const d = await L(action, body);
    toast(d.success ? ok : d.message, !d.success && 'error');
    if (d.success) load();
    return d;
  };

  // ما يمنع الاعتماد ظاهر تحت الزر: مستوى ناقص، أو مخالفة المستوى القائم بلا تعليل (الخادم يرفض بدونه)
  const blocker = approveBlocker(DIMS, { levels, notes, currentLevel, dimName: (d) => DIM[d] });
  const approve = async (next = false) => {
    if (blocker) return toast(blocker.text);
    if (!(await confirm(`اعتماد مستويات ${p.full_name}؟`, { ok: 'اعتمد', lines: [...DIMS.map((d) => `${DIM[d]}: ${LVL[levels[d]]}`), 'يصل المشارك بريد، وتُفتح مراحله.'] }))) return;
    setApproveErr('');
    const d = await L('admin.approve', { participant_id: p.id, levels, notes });
    if (!d.success) return setApproveErr(d.message || 'تعذّر الاتصال، حاول مرة أخرى');
    toast('اعتُمد المسار وأُبلغ المشارك');
    load();
    // «اعتمد وانتقل للتالي»: في مراجعة متتالية يفتح التالي في القائمة بعد نجاح الاعتماد
    if (next && pos?.next) navTo(pos.next);
  };
  const reset = async () => {
    if (!(await confirm(`إعادة قياس ${p.full_name}؟ يُلغى القياس الحالي ويعيده المشارك من البداية، وتظهر له بطاقة في الموقع ويصله بريد يطلب الإعادة. ` + (prof?.provisional ? 'رحلته تبقى مفتوحة وما كتبه محفوظ، ويثبت مستواه من عمله.' : 'المستوى المعتمد يبقى حتى تعتمد غيره.'), { danger: true, ok: 'اطلب الإعادة' }))) return;
    act('admin.reset-assessment', { participant_id: p.id }, 'طُلبت الإعادة وأُبلغ المشارك');
  };
  // تصفير المبادرة المؤرشف (قرار المالك 2026-11-30): للمدير العام، بكتابة اسم المشارك. نسخة كاملة تُحفظ قبل الحذف،
  // والنقاط وبقية الرحلة لا تُمس، ويبدأ المشارك مبادرته من البطاقة على التصميم الحالي
  const resetInitiative = async () => {
    const name = await prompt(`تصفير مبادرة ${p.full_name}: تُحفظ نسخة كاملة منها في الأرشيف، ثم تُفرَّغ البطاقة وفصول الوثيقة وروابط المشاركة، ويبدأها من جديد. نقاطه وبقية رحلته لا تتغير.\nاكتب اسمه كما هو للتأكيد:`);
    if (name === null) return;
    if (String(name).trim() !== String(p.full_name || '').trim()) return toast('الاسم لا يطابق، فلم يُصفَّر شيء', 'error');
    act('admin.capstone-reset', { participant_id: p.id, confirm_name: name }, 'صُفّرت المبادرة وحُفظ أرشيفها');
  };
  // مراجعة بند: الإرجاع بملاحظة للمشارك، والتجاوز اليدوي لبند يحسمه دليله بسبب يأتي مكتوبًا (PersonJourney.jsx)
  const review = async (req, st, given = null, override = false) => {
    let note = given;
    if (st === 'returned' && note == null) { note = await prompt('ملاحظة للمشارك: ما المطلوب تعديله؟'); if (note === null) return; }
    act('admin.review', { participant_id: p.id, requirement_id: req, status: st, note, ...(override ? { override: true } : {}) }, st === 'returned' ? 'أُعيد مع الملاحظة' : override ? 'اعتُمد بتجاوز يدوي' : 'تم');
  };
  // تدخل في مرحلة لهذا المشارك وحده، بسبب مكتوب يُحفظ في السجل. lines: ما ينقص المرحلة تحت السؤال («أكمل هذه المرحلة»)
  const stageAct = async (s, action, lines = null) => {
    const msg = { open: `فتح «${s.title_ar}» له الآن؟`, complete: `اعتماد اكتمال «${s.title_ar}»؟`, skip: `إعفاؤه من «${s.title_ar}»؟`, '': `إلغاء التدخل في «${s.title_ar}» وإعادتها لقواعد البرنامج؟` }[action];
    const note = await prompt(`${msg}\nالسبب (يُحفظ في السجل):`, '', lines?.length ? { lines } : {});
    if (note === null) return;
    if (action && !String(note).trim()) return toast('اكتب السبب');
    act('admin.stage-override', { participant_id: p.id, stage_key: s.key, stage_action: action, note }, 'تم');
  };
  // الملفات الخاصة تُفتح بطلب صريح يُسجَّل في السجل، للمدير وحده (الخادم يرفض غيره)
  const evidence = async (path) => {
    const d = await L('admin.evidence-url', { participant_id: p.id, path });
    if (d.success) window.open(d.url, '_blank', 'noopener'); else toast(d.message, 'error');
  };
  // تغيير الحالة بتأكيد يسمي أثره (تدقيق الجاهزية admin-core-9): الانسحاب قبل فتح أول باب يرد مقعد الراعي
  // ولا تعيده إعادة الحالة (admin.ts setStatus)، والإيقاف يمنعه من الدخول (participant.ts)
  const changeStatus = async () => {
    const to = `تغيير حالة ${p.full_name} من «${statusNow}» إلى «${STATUS[status] || status}»؟`;
    const effect = {
      withdrawn: ' يخرج من البرنامج، وإن لم يفتح أي باب من الكتاب بعدُ أُلغي إعفاء رعاية جهته ورُدّ مقعده إليها، ولا تعيده إعادة الحالة لاحقًا.',
      suspended: ' يخرج من البرنامج ولا يستطيع الدخول إلى حسابه حتى تعيد حالته.',
    }[status] || '';
    if (!(await confirm(to + effect, { danger: !!effect, ok: 'تغيير الحالة' }))) return;
    // الإيقاف والانسحاب بسبب مكتوب: يُحفظ في ملفه ويصله بالبريد (الخادم يرفض بدونه)
    let reason;
    if (statusNeedsReason(status)) {
      reason = await prompt('سبب الإيقاف أو الانسحاب (يُحفظ في ملف المشارك ويُبلَّغ به بالبريد):');
      if (reason === null) return;
      if (String(reason).trim().length < STATUS_REASON_MIN) return toast('اكتب السبب بوضوح');
    }
    act('admin.status', { participant_id: p.id, status, ...(reason ? { reason } : {}) }, 'تم التحديث');
  };
  // التسجيل الصريح في دفعة (كان يتطلب تعديل القاعدة يدويًا): يُسحب من أي دفعة أخرى سُجّل فيها صراحةً
  const enroll = async () => {
    const c = (cohorts || []).find((x) => x.id === cohortTo);
    // دفعة الأفراد: النقل اليدوي يتجاوز سعتها عمدًا (cohortEnroll)، فيُنبَّه المدير حين تمتلئ. ودفعة الجهة حدها مقاعد عقدها على الخادم
    const full = !c?.organization_id && c?.capacity != null && Number(c.enrolled || 0) >= Number(c.capacity) ? ` تنبيه: الدفعة ممتلئة (${c.enrolled} من ${c.capacity})، والنقل اليدوي يتجاوز سعتها.` : '';
    if (!asksOrg(c, [p.id], () => p.organization_id || null) && !(await confirm(`نقل ${p.full_name} إلى دفعة «${c?.name}»؟ يخرج من دفعته الحالية.${full}`, { ok: 'انقل' }))) return;
    const d = await enrollCohort({ cohort_id: cohortTo, participant_ids: [p.id] }, confirm);
    await tellEnroll(d, c?.name, { toast, confirm });
    if (movedAny(d)) { setCohortTo(''); load(); }
  };

  const pts = r.points || { total: 0, rank: { title: 'مستكشف' } };
  // فصول وثيقة المبادرة في تبويب «المبادرة» وحده بحالتها الواحدة وفعل «قيّم» (المرحلة 1)، و«التعلم» يشير إليها
  const learnModels = (r.models || []).filter((x) => !isChapter(x));
  const chapters = (r.models || []).filter(isChapter);
  const book = r.book || [];
  const sc = book.reduce((a, b) => [a[0] + (b.quiz_score || 0), a[1] + (b.quiz_total || 0)], [0, 0]);

  const tab = picked || startTab(p, keptTab());
  const orgOf = (orgs || []).find((o) => o.id === p.organization_id);
  // التبويب الظاهر: المنتظر اعتماده يفتح على القرار، وغيره على آخر تبويب في الجلسة (PersonShell.jsx)
  const show = (t, focus) => {
    setTab(t); keepTab(t); setQs('tab', t);
    if (focus) setTimeout(() => { const el = document.getElementById(focus); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); el.setAttribute('tabindex', '-1'); el.focus({ preventScroll: true }); } }, 0);
  };
  const primary = primaryAction(r, canWrite);
  // ما ينتظر القرار (needsFor) يُسرد في الملخص حين يكون فيه ما لا يفتحه الزر الذهبي: بند واحد يفتحه الزر لا يُكرر تحته
  const needs = canWrite ? r.needs || [] : [];
  const asks = needs.length > 1 || (needs.length && (!primary || primary.quiet)) ? needs : [];
  const openAsk = (n) => {
    if (['capstone', 'core_update', 'card_reopen'].includes(n.key)) { window.location.hash = `#/leaders/capstones/${encodeURIComponent(p.id)}`; return; }
    if (n.key.startsWith('final')) { show('measure', 'pf-final'); return; }
    show({ card: 'initiative', submissions: tabBadges(r).learning ? 'learning' : 'initiative', peer: 'sessions', rate: 'sessions' }[n.key] || 'journey');
  };
  const panel = (k, body) => tab === k && <div id={`pf-panel-${k}`} role="tabpanel" aria-labelledby={`pf-tab-${k}`} className="pf-panel">{body}</div>;
  const menu = canWrite && <MoreMenu text="إجراءات أخرى" items={[
    { label: 'تعديل البيانات', run: () => setEditing(true) },
    { label: 'إعادة القياس', run: reset },
    ...(isSuperAdmin() ? [{ label: 'تصفير المبادرة (مع أرشفتها)', run: resetInitiative }] : []),
    // حساب تجريبي مطابق (المرحلة 2 من «اعرض كما يراه»): المستوى والمرحلة فقط، بسبب يُسجل باسم المدير
    ...(canWrite ? [{ label: DEMO_MATCH_AR, sub: DEMO_MATCH_HINT_AR, run: () => demoMatch({ id: p.id, prompt, toast }) }] : []),
    // حساب اختبار داخلي: خارج الإحصاءات وحدها، ويبقى حسابًا عاديًا (قرار المالك 2026-11-11)
    { label: p.is_test ? 'إلغاء علامة الاختبار' : 'اجعله حساب اختبار', title: 'يُستبعد من النظرة العامة وأعداد الجهات ولوحتها والمالية وتقرير الأثر',
      run: () => act('admin.participant-save', { participant_id: p.id, fields: { is_test: !p.is_test } }, p.is_test ? 'عاد محسوبًا في الإحصاءات' : 'صار حساب اختبار، خارج الإحصاءات') },
  ]} />;

  return (
    <>
      <PersonHead r={r} org={orgOf} tab={tab} onTab={(t) => show(t)} onStage={(k) => { show('journey'); setGo({ key: k }); }} canWrite={canWrite} menu={menu}
        primary={primary} onPrimary={() => { show(primary.tab, primary.focus); if (primary.stage) setGo({ key: primary.stage }); }} onPreview={() => setPreviewAs(true)}
        pos={pos} onBack={back} onNav={navTo} listLabel={fromList ? queue.label : ''} onFollow={canFollow ? () => { show('summary'); setFollowing(true); } : null} />
      {erasureOpen && erasure?.request && (
        <ErasureSheet e={erasure} onClose={closeErasure}
          onDecided={() => { closeErasure(); loadErasure(); load(); }} onDeleted={() => { closeErasure(); onBack(); }} />
      )}
      {/* إجابات القياس نافذة فوق الملف لا داخل تبويب: رابطها المنسوخ (?answers=) يفتحها أيًا كان التبويب الافتتاحي */}
      {answers && latest && <AssessmentAnswers participant={p} dim={answers} onClose={closeAnswers} />}
      <StagePage className={`psn-pg is-${tab}`} side={tab === 'summary' && <PersonSide r={r} onTab={(t) => show(t)} />} sideLabel="حقائقه وآخر ما جرى">
        <div className="pf-main">
          <ErasureCard e={erasure} onOpen={() => setErasureOpen(true)} />
          {panel('summary', <>
            <FileFollow participantId={id} follows={follows} phone={p.phone} masked={!canWrite && follows.canAct} open={following} onOpen={setFollowing} onNote={() => show('log', 'pf-obs-h')} />
            {asks.length > 0 && (
              <section className="psn-asks" aria-labelledby="psn-asks-h">
                <h2 id="psn-asks-h">ينتظر قرارك</h2>
                <ul>{asks.map((n) => <li key={n.key}><button type="button" className="stg-act" onClick={() => openAsk(n)}>{n.text}</button></li>)}</ul>
              </section>
            )}
            <PersonSummary r={r} latest={latest} onTab={(t) => show(t)} />
          </>)}

          {panel('measure', <>
              {r.retake && !resultHidden(r) && <p className="la-where" role="status"><b>طُلبت إعادة القياس</b> {date(r.retake.requested_at)} ({r.retake.reason === 'effort' ? 'لاستعجال في الإجابة' : 'بقرار إداري'})، ولم يسلّم قياسًا جديدًا بعد.</p>}
              {STUCK.includes(r.onboarding?.step) && (
                <p className="la-where" role="status">
                  <b>أين توقف:</b> {r.onboarding.label}. {r.onboarding.remaining}.
                  {r.onboarding.started_at && <> بدأ القياس {date(r.onboarding.started_at)}.</>}
                  {r.onboarding.last_answer_at && <> آخر إجابة {date(r.onboarding.last_answer_at)}.</>}
                  {!seenAt(p) ? ' لم يدخل بعد التسجيل.' : <> آخر نشاط {date(seenAt(p))}.</>}
                </p>
              )}
          <LevelCard inFile gold={!!primary && primary.focus === 'lc-title'} approvedAt={approvedAt} prof={prof} proof={r.level_proof} personId={p.id} latest={latest} model={r.placement_model} effort={r.effort} canWrite={canWrite} levels={levels} setLevels={(v) => { setApproveErr(''); setLevels(v); }}
            notes={notes} setNotes={(v) => { setApproveErr(''); setNotes(v); }} currentLevel={currentLevel} blocker={blocker} onApprove={() => approve(false)}
            onApproveNext={pos?.next ? () => approve(true) : null} onAnswers={canWrite ? openAnswers : null} />
            <ActionError lead="لم يُحفظ الاعتماد" message={approveErr} />
            {latest && !resultHidden(r) && <Gains id={p.id} latest={latest} once />}
            <div id="pf-final" tabIndex={-1}>{resultHidden(r) && !finalShown
              ? <section className="stg-sec" data-testid="pf-final-folded"><p className="stg-m">تقييمه الختامي مطوي حتى تُقرأ إجابته، ففيه نتيجة قياسه.</p><button type="button" className="stg-act" aria-expanded={false} onClick={() => setFinalShown(true)}>اعرض التقييم</button></section>
              : <FinalEvalCard participantId={p.id} canWrite={canWrite} gold={primary?.focus === 'pf-final'} />}</div>
          </>)}

          {panel('journey', <PersonJourney key={(r.journey || []).map((s) => s.status).join()} r={r} canWrite={canWrite} onDone={load}
            onReview={review} onStage={stageAct} onEvidence={evidence} onTab={(t) => show(tabOf(t) || t)} go={go} />)}

          {panel('learning', <>
          <section className="la-card la-book-card">
            <div className="la-row between"><h3 id="pf-book-h">كتاب القائد والنماذج</h3><span className="rank-chip">{pts.rank.title} · {pts.total} نقطة</span></div>
            <div className="la-book-kpis">
              <span><b>{book.length}</b>باب أتمّه</span>
              <span><b>{sc[1] ? Math.round((sc[0] / sc[1]) * 100) : 0}٪</b>دقة الاختبارات</span>
              <span><b>{learnModels.filter((x) => x.status !== 'draft').length}</b>نموذج سلّمه</span>
            </div>
            {/* «التوجيه والإرشاد» G3: أعداد بلا نص، والمحادثة خاصة بالمشارك */}
            {r.guidance?.asked > 0 && <p className="la-muted small" data-guidance-counts>المساعد الذكي في آخر {r.guidance.days} يومًا: {r.guidance.asked} سؤالًا، ولم يتأكد في {r.guidance.unsure}، وطلب التأكد من خبير {r.guidance.confirmed}.</p>}
            {r.guidance && <GuideTranscriptButton pid={r.participant.id} />}
            {chapters.length > 0 && (
              <p className="la-muted small" data-chapters-link>فصول وثيقة المبادرة ({chapters.length}{chapters.some((x) => x.status === 'submitted') ? `، منها ${chapters.filter((x) => x.status === 'submitted').length} للقراءة` : ''}) في تبويب <button type="button" className="la-link" onClick={() => show('initiative')}>المبادرة</button>.</p>
            )}
            {learnModels.length > 0 && (
              <ul className="la-reqs">{learnModels.map((x) => (
                <li key={x.id}><span>{x.learning_models?.title_ar} <span className={`la-chip ${SUB_ST[x.status]?.[1] || ''}`}>{SUB_ST[x.status]?.[0]}</span>{x.rating ? <span className="stars-c"> {stars(x.rating)}</span> : null}{x.manager_confirmed_at ? <span className="la-chip ok" data-testid="agreement-confirmed"> أكّده مديره</span> : null}</span>
                  {x.status !== 'draft' && <button className="la-link" onClick={() => setSub(x.id)}>{x.status === 'submitted' ? 'قيّم' : 'عرض'}</button>}</li>
              ))}</ul>
            )}
            {!learnModels.length && <p className="pf-empty-next">لم يبدأ نموذجًا بعد. الخطوة التالية: أن يفتح أول باب في كتاب القائد ويسلّم نموذجه، فيظهر هنا للقراءة.</p>}
            {sub && <Submission id={sub} canWrite={canWrite} onClose={(saved) => { setSub(null); if (saved) load(); }} />}
            {(r.labs || []).length > 0 && (
              <>
                <h4 className="la-phase">المختبر</h4>
                <ul className="la-reqs la-labs">{r.labs.map((x) => (
                  <li key={x.item_id}>
                    <span>{x.title} <span className={`la-chip ${x.best >= LAB_MASTERY ? 'ok' : ''}`}>أفضل نتيجة {x.best}٪</span></span>
                    <small className="la-muted">
                      {x.attempts === 1 ? 'محاولة واحدة' : x.attempts === 2 ? 'محاولتان' : `${x.attempts} محاولات`}{x.first != null && x.attempts > 1 ? ` (الأولى ${x.first}٪)` : ''}
                      {x.hints ? ` · عدد التلميحات ${x.hints}` : ''}
                      {x.mix ? ` · أكثر خلط: من ${x.mix.expected_ar} إلى ${x.mix.chosen_ar} (${x.mix.n})` : ''}
                    </small>
                  </li>
                ))}</ul>
              </>
            )}
          </section>
          </>)}

          {panel('initiative', <>
          {r.group && <p className="la-muted">المجموعة في دفعته: <b>{r.group.name}</b> ({r.group.members} أعضاء)</p>}
            <InitiativePanel participantId={p.id} hidden={resultHidden(r)} canWrite={canWrite} onChanged={load} />
            <PreviousInitiatives list={r.previous_initiatives} />
          </>)}

          {panel('sessions', <>
            <ExpertAssign participantId={id} canWrite={canWrite} />
            <FileExtras r={r} />
          </>)}

          {panel('messages', <>
            <NudgeLog participantId={p.id} canWrite={canWrite} />
            <section className="la-card" aria-labelledby="pf-mail-h">
              <h3 id="pf-mail-h">البريد والتنبيهات</h3>
              <p className="la-muted">ما أُرسل إليه من بريد المنصة وحال وصوله في «البريد»، ومنه التنبيه الذي تكتبه أنت.</p>
              <p className="stg-line-acts">
                {canWrite && p.email && <a className="stg-act" href={`#/leaders/mailcenter?who=${encodeURIComponent(p.id)}`}>لم يصله بريد؟</a>}
                {canWrite && <a className="stg-act" href={SEND_HREF} onClick={(e) => { if (!e.ctrlKey && !e.metaKey && !e.shiftKey) seedBroadcast([p.id], backHere(`ملف ${p.full_name || 'المشارك'}`)); }}>أرسل تنبيهًا</a>}
                {p.email && <a className="stg-act" href={`mailto:${p.email}`}>أرسل من بريدك</a>}
              </p>
            </section>
          </>)}

          {panel('profile', <>
            <section className="la-card" aria-labelledby="pf-data-h">
              <h3 id="pf-data-h">البيانات والدفعة</h3>
              <dl className="la-dl">
                <dt>البريد</dt><dd dir="ltr">{p.email}</dd>
                <dt>الجوال</dt><dd dir="ltr">{p.phone}</dd>
                <dt>المسمى</dt><dd>{p.job_title}</dd>
                <dt>جهة العمل</dt><dd>{employerOf(p) || <span className="la-muted">لم تُكتب</span>}</dd>
                <dt>الدولة</dt><dd>{p.country ? countryName(p.country) : <span className="la-muted">لم تُحدد</span>}</dd>
                <dt>القطاع</dt><dd>{p.sector}</dd>
                <dt>الخبرة</dt><dd>{p.years_experience != null ? yearsExpAr(p.years_experience) : ''}</dd>
                <dt>النطاق</dt><dd>{SCOPE[p.work_scope] || 'لم يحدد'}</dd>
                <dt>LinkedIn</dt><dd>{p.linkedin_url && <a href={p.linkedin_url} target="_blank" rel="noopener noreferrer">فتح</a>}</dd>
                <dt>السيرة</dt><dd>{!p.cv_path ? 'لم تُرفع' : canWrite
                  ? <button className="la-link" title="رابط مؤقت، ويُسجَّل الفتح" onClick={() => evidence(p.cv_path)}>افتح السيرة</button>
                  : <span className="la-muted">مرفوعة · فتحها للمدير</span>}</dd>
                <dt>سجّل</dt><dd>{date(p.created_at)}</dd>
                <dt>آخر نشاط</dt><dd>{seenAt(p) ? date(seenAt(p)) : 'لم يدخل'}</dd>
                <dt>آخر دخول</dt><dd>{p.last_login_at ? date(p.last_login_at) : 'لم يدخل'}</dd>
                <dt>الدفعة</dt><dd>
                  {r.program?.cohort?.id ? <a href={`#/leaders/programs/${encodeURIComponent(r.program.cohort.id)}`}>{r.program.cohort.is_default ? 'الدفعة المفتوحة' : r.program.cohort.name}</a> : 'بلا دفعة'}
                  {ORG_COHORT_AR[r.org_cohort] && <> <span className="la-chip warn">{ORG_COHORT_AR[r.org_cohort]}</span></>}{r.team_ar ? ` · ${r.team_ar}` : ''}{r.program?.cohort?.content_release ? ` · إصدار المحتوى ${r.program.cohort.content_release}` : ''}
                  {canWrite && cohorts?.length > 0 && (
                    <span className="la-row">
                      <select aria-label="نقل إلى دفعة أخرى (استثناء)" value={cohortTo} onChange={(e) => setCohortTo(e.target.value)}>
                        <option value="">نقل إلى دفعة أخرى (استثناء)…</option>
                        {cohorts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                      {cohortTo && <button className="btn-sm ghost" onClick={enroll}>انقله إلى «{cohorts.find((c) => c.id === cohortTo)?.name}»</button>}
                    </span>
                  )}
                </dd>
                {/* D05: لا إصدار يدويًا؛ تصدر من اعتماد التقييم الختامي بقرار اجتاز أو اجتاز بملاحظات */}
                <dt>الشهادة</dt><dd>تصدر آليًا عند اعتماد التقييم الختامي بقرار «اجتاز» أو «اجتاز بملاحظات»</dd>
                <dt>الدفع</dt><dd><PersonAccess participantId={p.id} name={p.full_name} canWrite={canWrite} /></dd>
              </dl>
              {p.bio && <p className="la-bio">{p.bio}</p>}
            </section>
            {canWrite && (
              <section className="la-card" aria-labelledby="pf-status-h">
                <h3 id="pf-status-h">حالة المشاركة</h3>
                <div className="la-row">
                  <select aria-label="الحالة" value={status} onChange={(e) => setStatus(e.target.value)}>
                    {Object.entries(STATUS).map(([k, l]) => <option key={k} value={k}>{k === p.status ? statusNow : l}</option>)}
                  </select>
                  {status !== p.status && <button className="btn-sm ghost" onClick={changeStatus}>تغيير الحالة إلى «{STATUS[status] || status}»</button>}
                </div>
              </section>
            )}
            <AccountEmails participantId={p.id} canWrite={canWrite} suggest={linkWith} onChanged={load} onMoved={onNav} />
            {canWrite && <PersonDanger p={p} onDeleted={onBack} erasurePending={!!erasure?.request} />}
          </>)}

          {panel('log', <>
            {!erasure?.request && <ErasureLogLine last={erasure?.last} />}
            <Observations participantId={p.id} name={p.full_name} list={r.observations} canWrite={canWrite} advisorReads={!!r.advisor_reads_notes} onChanged={load} />
            <FullTimeline participantId={p.id} />
          </>)}
        </div>
      </StagePage>
      {editing && (
        <Form title={`تعديل بيانات ${p.full_name}`} fields={EDIT_FIELDS}
          values={{ full_name: p.full_name, email: p.email, phone: p.phone || '', job_title: p.job_title || '', organization_name: p.organization_name || '', employer_name: p.employer_name || '', country: p.country || '' }}
          onSave={async (fields) => {
            const res = await L('admin.participant-save', { participant_id: p.id, fields });
            if (res.code === 'phone_exists' && res.can_link && res.existing?.email) setLinkWith(res.existing.email);
            return res;
          }}
          onClose={(saved) => { setEditing(false); if (saved) { toast('حُفظت البيانات'); load(); } }} />
      )}
      {previewAs && <PreviewAs participantId={p.id} onClose={() => setPreviewAs(false)} />}
    </>
  );
}

export default function Participants({ orgs, canWrite, personId, onOpen, initialStatus }) {
  // key: كل ملف يبدأ بحالة نظيفة (لا تبقى لوحة أو تعديل مفتوح من المشارك السابق عند التنقل)
  return personId
    ? <Person key={personId} id={personId} orgs={orgs} canWrite={canWrite} onBack={() => onOpen(null)} onNav={onOpen} />
    : <List orgs={orgs} canWrite={canWrite} onOpen={onOpen} initialStatus={initialStatus} />;
}
