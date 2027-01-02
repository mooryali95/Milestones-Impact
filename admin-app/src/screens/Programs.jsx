// ════════════════════════════════════════════════════════════════
// البرامج والدفعات
// ════════════════════════════════════════════════════════════════
// البرنامج: ماذا يمر به القائد (المراحل والمتطلبات)، يُبنى مرة ويُحفظ بنسخ.
// الدفعة: الجهة والبرنامج ونسخته والتواريخ وطريقة تنفيذ كل نشاط.
// المشارك يتبع دفعة جهته الجارية تلقائيًا، ومن ليس له جهة يتبع الدفعة المفتوحة.
import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { date, dateOnly, L, LVL, STATUS } from '../leaders.js';
import { programReach } from '../program-reach.js';
import CohortEditor from './CohortEditor.jsx';
import DiffList from './ProgramDiff.jsx';
import NewProgram from './NewProgram.jsx';
import { CertOverride } from '../cert.jsx';
import { Empty, LoadError, Spinner, useCopy, useEscape, useGuardedClose, useUI } from '../ui.jsx';
import { canSaveVersion, draftCount, draftSummaryAr, howOpen, readHow, splitArchived, versionState, writeHow } from '../program-state.js';
import CohortTeam from './CohortTeam.jsx';
import CohortVisibility from './CohortVisibility.jsx';
import CohortIdentity from './CohortIdentity.jsx';
import CohortExport from './CohortExport.jsx';
import UnifiedExport from '../UnifiedExport.jsx';
import CohortWizard from './CohortWizard.jsx';
import { FinalConfig } from './FinalEval.jsx';
import CapstoneSettings, { withRubricReason } from './CapstoneSettings.jsx';
import { withRulesReason } from '../rubric-reason.js';
import { ACTION_LABEL, cohortHub, DEPUTY_PENDING_AR, deputyPendingCount, hubSummary, IDENT_AR, KIND_AR, OPEN_TO_ALL, VIS_AR } from '../cohort-hub.js';
import { versionNotice } from '../../../supabase/functions/leaders-api/cohort-readiness.js';
import { navigate, readQuery, useRoute, writeQuery } from '../route.js';
import { VERSION_FLOW_AR, VERSION_HOLD_AR, VERSION_LOCK_AR, countAr, PROGRAM_VERSION_STATE, PROGRAM_VERSION_STATE_TONE, RUBRIC_ONE_AR } from '../../../supabase/functions/leaders-api/labels.js';
import CohortPage from './CohortPage.jsx';
import { useToday } from './CohortPulse.jsx';
import { BeforeNext, BoardHead, CohortColumns, HowItWorks, NoPrograms, PastCohorts, ProgramRows } from './ProgramsBoard.jsx';
import { splitCohorts, todayIso } from '../cohort-board.js';
import { Stage, StagePage } from '../Stage.jsx';
import { lazyRetry } from '../lazy-retry.js';

const BuildDemo = lazyRetry(() => import('./BuildDemo.jsx'));

// العدد والمعدود بقاعدة countAr: «عضوان» و«3 أعضاء» و«11 عضوًا»، و«دفعتان» و«3 دفعات» و«12 دفعة»
const membersAr = (n) => countAr(n, 'عضو واحد', 'عضوان', 'أعضاء', 'عضوًا');
const cohortsAr = (n) => countAr(n, 'دفعة واحدة', 'دفعتان', 'دفعات', 'دفعة');
// حفظ نسخة: ما رُقّي تلقائيًا (آمن: لا مانع ولا تقدم يضيع ولا إعداد يسقط)، وما بقي على نسخة أقدم بسببه، فيُفتح من ملفه
export function versionSavedAr(r) {
  const up = r.upgraded || [];
  const held = r.held || [];
  const parts = [`حُفظت النسخة ${r.version.number}.`];
  if (up.length) parts.push(`رُقّيت تلقائيًا: ${up.map((n) => `«${n}»`).join('، ')}.`);
  if (held.length) parts.push(`${cohortsAr(held.length)} ${held.length === 2 ? 'باقيتان' : 'باقية'} على نسخة أقدم: ${held.map((h) => `«${h.name}» (${h.reason})`).join('، ')}.`);
  else if (!up.length && r.behind) parts.push(`${cohortsAr(r.behind)} على نسخة أقدم؛ رقِّها من ملفها.`);
  return parts.join(' ');
}


// أثر الترقية على الدفعة (cohortUpgrade): من له تقدم فيما يختفي، وما يُسقط من إعدادها، وما يمنعها
function UpgradeImpact({ r }) {
  const d = r.dropped || {};
  const lines = [
    r.affected ? `${membersAr(r.affected)} ${r.affected === 1 ? 'له' : r.affected === 2 ? 'لهما' : 'لهم'} تقدم في متطلبات تختفي من الرحلة. يبقى ما أُنجز محفوظًا ويعود إن عادت.` : '',
    d.delivery?.length ? `يُلغى تخصيص التنفيذ لما ليس في النسخة: ${d.delivery.join('، ')}.` : '',
    d.schedule?.length ? `تُسقط من خطة الدفعة مراحل ليست في النسخة: ${d.schedule.join('، ')}.` : '',
    d.stage_modes?.length ? `يُسقط وضع العمل لمراحل ليست في النسخة: ${d.stage_modes.join('، ')}.` : '',
  ].filter(Boolean);
  return (
    <>
      {lines.length > 0 && <ul className="la-diff">{lines.map((l) => <li key={l}>{l}</li>)}</ul>}
      {r.blocked && <div className="la-err" role="alert">لا تُرقّى الدفعة: {r.blocked}</div>}
    </>
  );
}

export default function Programs({ canWrite, onEditJourney, onBoard = null, cohortId = null, onCohort = () => {}, onPerson = null }) {
  const { toast, confirm, prompt } = useUI();
  const [d, setD] = useState(null);
  const [wizard, setWizard] = useState(null);
  const [fresh, setFresh] = useState(false);
  const [demo, setDemo] = useState(false);   // «شاهد كيف تُبنى رحلة»
  const onWizard = (preset) => setWizard(preset);
  const [editor, setEditor] = useState(null);
  const [open, setOpen] = useState(null);
  const [compare, setCompare] = useState(null);
  const [cert, setCert] = useState(null);
  const [groups, setGroups] = useState(null);
  const [vis, setVis] = useState(null);
  const [ident, setIdent] = useState(null);
  const [exp, setExp] = useState(null);
  // «تصدير المبادرات» الموحد (قرار المالك 2026-11-30): زر ظاهر في صف الدفعة، والكتاب المدمج القائم من داخله
  const [ux, setUx] = useState(null);
  const [finalCfg, setFinalCfg] = useState(null);
  const [capCfg, setCapCfg] = useState(null);
  // تفضيل طي شرح الخطوات (localStorage داخل try/catch في program-state.js)
  const [howPref, setHowPref] = useState(() => readHow());
  const [onlyPending, setOnlyPending] = useState(false);
  const [showOld, setShowOld] = useState(false);
  const pulse = useToday();

  const load = useCallback(async () => setD(await L('admin.programs')), []);
  useEffect(() => { load(); }, [load]);
  // «دفعة جديدة لهذه الجهة» من صفحة الجهة يصل برابط ‎#/leaders/programs?new=<الجهة>‎ فيفتح المعالج عليها مرة واحدة
  // يُقرأ عند كل تغيّر في العنوان لا عند الفتح وحده: قد يصل الرابط والشاشة مفتوحة
  const route = useRoute();
  useEffect(() => {
    const qs = new URLSearchParams(readQuery());
    // «أنشئ دفعة» من لوحة السبرنتات (?program=): المعالج على البرنامج نفسه
    const program = qs.get('program');
    if (program && canWrite) { writeQuery(''); setWizard({ program_id: program }); return; }
    const org = qs.get('new');
    if (org == null || !canWrite) return;
    writeQuery('');
    setWizard(org ? { organization_id: org } : {});
  }, [route, canWrite]);
  // نافذتا «قارن» والشهادة تُغلقان بـEsc كغيرهما، والشهادة تسأل قبل أن يضيع تعديلها
  const closeCert = useGuardedClose(!!cert && JSON.stringify(cert.value) !== JSON.stringify(cert.p.cert || {}), () => setCert(null), { open: !!cert });
  useEscape(() => setCompare(null), !!compare);
  useEscape(closeCert, !!cert);
  if (!d) return cohortId ? <Stage title="ملف الدفعة" busy say="نقرأ الدفعة" /> : <Stage title="البرامج والدفعات" busy say="نقرأ البرامج والدفعات" />;
  if (!d.success) return cohortId ? <div className="stg-page"><Stage low title="البرامج والدفعات" say="تعذّرت قراءة الدفعة" back={{ label: 'البرامج والدفعات', onClick: () => onCohort(null) }} /><StagePage><LoadError message={d.message} onRetry={load} /></StagePage></div>
    : <><Stage low title="البرامج والدفعات" say="تعذّرت قراءة البرامج والدفعات" /><StagePage><LoadError message={d.message} onRetry={load} /></StagePage></>;

  const programs = d.programs;
  const pendingDeputies = deputyPendingCount(d.cohorts);
  const progName = (id) => programs.find((p) => p.id === id)?.name || '';
  const orgName = (id) => d.organizations.find((o) => o.id === id)?.name || '';
  const versionOf = (c) => programs.find((p) => p.id === c.program_id)?.versions.find((v) => v.id === c.program_version_id);
  const latestOf = (pid) => programs.find((p) => p.id === pid)?.versions[0];

  // المعيار المقفل بعد أول تقييم (الترقية والاسترجاع): الخادم يرد rubric_locked فيُطلب سبب مكتوب ويُعاد الإرسال به
  const act = async (action, body, ok) => {
    const r = await withRubricReason((more) => withRulesReason((why) => L(action, { ...body, ...more, ...why }), prompt), prompt);
    if (r.cancelled) return null;
    if (!r.success) { toast(r.message, 'error'); return null; }
    if (ok) toast(ok);
    load();
    return r;
  };
  // «برنامج جديد من هذا» (قرار المالك 16): يسبقه سؤال «لجهة بعينها؟»، لأن تخصيص جهة مكانه دفعتها لا نسخة من البرنامج
  // (النسخة لا ترث تحسينات الأصل ولا يُنقل إليها تقدم)
  const newProgram = async (from, from_version) => {
    if (from && !(await confirm(`لجهة بعينها؟ خصّص دفعتها بدل النسخ: أنشئ لها دفعة على «${progName(from)}»، ثم من ملف الدفعة أخفِ ما لا يلزمها من البنود واضبط مدد مراحلها، فتصلها تحسينات البرنامج الآمنة تلقائيًا عند نشر نسخة. أما البرنامج الجديد فمنهج مستقل لا يرث ما يُحسَّن في الأصل بعد اليوم.`, { ok: 'برنامج جديد من هذا' }))) return;
    const name = await prompt('اسم البرنامج الجديد', from ? `${progName(from)} (نسخة)` : '');
    if (name) act('admin.program-save', { name, from, from_version }, 'أُنشئ البرنامج بنسخة من المراحل والمتطلبات');
  };
  // برنامج بالسبرنتات يُحرَّر في لوحته، وغيره في محرر الرحلة كما كان. قائمة البرامج لا تقول أيهما، فتُقرأ مراحله عند الفتح
  const editJourney = async (p) => {
    if (!onBoard) { onEditJourney(p.id); return; }
    const r = p.sprints == null ? await L('admin.program', { id: p.id }) : null;
    if (r ? r.success && (r.stages || []).some((s) => s.active !== false && s.rules?.sprint) : p.sprints) onBoard(p.id); else onEditJourney(p.id);
  };
  const saveVersion = async (p) => {
    // أثر النشر على كل دفعة قبل الضغط، بحساب الترقية نفسه. تعذّره لا يمنع الحفظ
    const fx = await L('admin.program-effect', { id: p.id });
    const lines = (fx?.success && fx.cohorts || []).map((c) => (c.upgrades ? `«${c.name}» تنتقل إلى النسخة الجديدة` : { text: `«${c.name}» تبقى على نسختها: ${c.reason}`, tone: 'warn' }));
    const label = await prompt('اسم النسخة (مثل: بعد مراجعة أكتوبر)', `النسخة ${(p.versions[0]?.number || 0) + 1}`, lines.length ? { lines } : {});
    if (!label) return;
    const r = await act('admin.program-version', { id: p.id, label });
    // الآمن انتقل إلى النسخة تلقائيًا، وما بقي على نسخته يُسمّى بسببه
    if (r) toast(versionSavedAr(r));
  };
  const restore = async (v) => {
    if (!(await confirm(`استرجاع «${v.label}» إلى مسودة البرنامج؟ يُحفظ الوضع الحالي نسخةً أولًا، ولا يُحذف شيء من تقدم المشاركين. الدفعات باقية على نسخها الآن.`, { ok: 'استرجعها' }))) return;
    const r = await act('admin.program-restore', { version_id: v.id });
    // المسترجع يُحفظ نسخة أحدث من الاحتياطية، فالدفعة الجديدة وزر الترقية يقرآن ما رجعت إليه لا ما تراجعت عنه
    if (r) toast(r.restored_as
      ? `استُرجعت النسخة ${r.restored} وحُفظت باسم النسخة ${r.restored_as.number}، وحُفظ ما قبلها باسم النسخة ${r.backup.number}. الدفعات الجديدة تُثبَّت على ${r.restored_as.number}، والقائمة باقية على نسخها الآن: رقِّها من ملفها، أو تنتقل مع نسخة تنشرها لاحقًا إن كان التعديل آمنًا.`
      : `استُرجعت النسخة ${r.restored} إلى المسودة، وحُفظ ما قبلها باسم النسخة ${r.backup.number}. ${r.restored_note || ''} احفظ نسخة بعد إصلاحها، فأحدث نسخة الآن هي ${r.backup.number}.`);
  };
  const showCompare = async (v) => setCompare({ v, r: await L('admin.program-compare', { version_id: v.id }) });
  const archive = async (p) => {
    if (!(await confirm(p.archived_at ? `إعادة «${p.name}» للبرامج الفعالة؟` : `أرشفة «${p.name}»؟ تبقى نسخه محفوظة.`, { ok: p.archived_at ? 'أعده' : 'أرشفه' }))) return;
    act('admin.program-archive', { id: p.id, archive: !p.archived_at }, 'تم');
  };
  const upgrade = async (c) => {
    const r = await L('admin.cohort-upgrade', { id: c.id });
    if (!r.success) return toast(r.message, 'error');
    if (r.unchanged) return toast('الدفعة على أحدث نسخة');
    setCompare({ cohort: c, pin: !c.program_version_id, r: { ...r, version: r.to } });
  };
  const lockVersion = async (c) => {
    const on = !c.version_locked;
    if (!(await confirm(on ? VERSION_LOCK_AR.askLock(c.name) : VERSION_LOCK_AR.askUnlock(c.name), { ok: on ? VERSION_LOCK_AR.lock : VERSION_LOCK_AR.unlock }))) return;
    act('admin.cohort-save', { id: c.id, version_locked: on }, on ? VERSION_LOCK_AR.locked : VERSION_LOCK_AR.unlocked);
  };
  const editCert = async (p) => {
    const g = await L('admin.cert-settings');
    setCert({ p, value: p.cert || {}, base: g.success ? g.settings : {} });
  };
  const saveCert = async () => {
    const r = await act('admin.program-save', { id: cert.p.id, cert: cert.value }, 'حُفظت شهادة البرنامج. تسري على ما يصدر من الآن.');
    if (r) setCert(null);
  };
  // لمن يسري البرنامج: أعضاء دفعاته غير المغلقة الفعليون من الخادم (program-reach.js، P9)، لا عدد الدفعات
  const reach = (p) => programReach(p, d.cohorts, orgName);
  // تحرير الدفعة بالأقسام (CohortEditor.jsx): الرحلة من تعريفها، والحفظ بالإجراء الواحد وحارس النقل
  const editCohort = (c = {}) => setEditor(c);

  // أفعال الدفعة الواحدة: يقرؤها ملفها، وبنود «قبل الدفعة القادمة» في القائمة. plan: خطة المراحل في تبويب «الرحلة»
  // (القرار 23): بند الجاهزية وكل زر للمواعيد يفتحه، لا نافذة ثانية
  const cohortActions = (c) => {
    const prog = programs.find((p) => p.id === c.program_id);
    const people = `#/leaders/participants?cohort=${encodeURIComponent(c.id)}`;
    return {
      edit: () => editCohort(c), reload: load,
      team: () => setGroups(c), vis: () => setVis(c), plan: () => { window.location.hash = `#/leaders/programs/${encodeURIComponent(c.id)}?view=journey`; },
      journey: () => onEditJourney(c.program_id), upgrade: () => upgrade(c), pin: () => upgrade(c), lock: () => lockVersion(c),
      ident: () => setIdent(c), exports: () => setUx(c),
      cert: prog && (() => editCert(prog)), final: prog && (() => setFinalCfg({ ...prog, forCohort: c })), capstone: prog && (() => setCapCfg(prog)),
      org: c.organization_id && (() => navigate({ ctx: 'leaders', tab: 'orgs', id: c.organization_id })),
      other: (x) => onCohort(x.other), activities: () => { window.location.hash = `#/leaders/activities?cohort=${encodeURIComponent(c.id)}`; },
      participants: () => { window.location.hash = people; }, approve: () => { window.location.hash = `${people}&status=pending_approval`; },
      // صف في «المتابعة» يفتح ملف العضو
      person: (id) => (onPerson ? onPerson(id) : navigate({ ctx: 'leaders', tab: 'participants', id })),
    };
  };

  const shown = cohortId ? d.cohorts.find((c) => c.id === cohortId) : null;
  // النوافذ واحدة للجدول ولصفحة الدفعة
  // في الهاتف فُتح العرض من «المزيد» وقد طُويت: التركيز إلى زرها الظاهر
  const closeDemo = () => { setDemo(false); requestAnimationFrame(() => { if (document.activeElement === document.body) document.querySelector('.stg-links .stg-more')?.focus(); }); };
  const dialogs = (
    <>
      {demo && <Suspense fallback={null}><BuildDemo onClose={closeDemo} end={{ label: canWrite ? 'ابدأ برنامجك' : 'أغلق العرض', run: () => { if (canWrite) { setDemo(false); setFresh(true); } else closeDemo(); } }} /></Suspense>}
      {fresh && <NewProgram programs={programs.filter((p) => !p.archived_at)} onClose={() => setFresh(false)}
        onCreated={(id, sprints) => { setFresh(false); toast(sprints ? 'أُنشئ البرنامج' : 'أُنشئ البرنامج بنسخة من المراحل والمتطلبات'); editJourney({ id, ...(sprints && { sprints }) }); }} />}
      {editor && <CohortEditor cohort={editor} data={d} canWrite={canWrite} onClose={(saved) => { setEditor(null); if (saved) { toast('تم الحفظ'); load(); } }}
        onOpen={(k, at = {}) => { const c = editor; if (k === 'team') setGroups(c); else if (k === 'vis') setVis(c); else if (k === 'journey') onEditJourney(at.program_id || c.program_id);
          else if (k === 'timeline') window.location.hash = `#/leaders/programs/${encodeURIComponent(c.id)}?view=journey`;
          else if (k === 'activities') window.location.hash = `#/leaders/activities${at.req ? `?req=${encodeURIComponent(at.req)}` : ''}`; }} />}
      {capCfg && <CapstoneSettings program={capCfg} canWrite={canWrite} onClose={(saved) => { setCapCfg(null); if (saved) load(); }} />}
      {finalCfg && <FinalConfig program={finalCfg} onClose={(saved) => { setFinalCfg(null); if (saved) load(); }} />}
      {groups && <CohortTeam cohort={groups} canWrite={canWrite} onClose={(changed) => { setGroups(null); if (changed) load(); }} />}
      {vis && <CohortVisibility cohort={vis} canWrite={canWrite} onClose={() => setVis(null)} />}
      {ident && <CohortIdentity cohort={ident} canWrite={canWrite} onClose={() => setIdent(null)} />}
      {exp && <CohortExport cohort={exp} onClose={() => setExp(null)} />}
      {ux && <UnifiedExport start="cohort" canWrite={canWrite} targets={{ cohort: { id: ux.id, name: ux.name }, ...(ux.organization_id ? { organization: { id: ux.organization_id, name: orgName(ux.organization_id) } } : {}) }}
        onClose={() => setUx(null)} onBook={() => { setExp(ux); setUx(null); }} />}
      {/* الخطوة الرابعة من المعالج: بعد الإنشاء يفتح ملف الدفعة ومعه نافذة الفريق، والرابط ظاهر في رأس الملف */}
      {wizard && <CohortWizard preset={wizard} data={d} onClose={async (created) => { setWizard(null); if (created) { await load(); onCohort(created.id); setGroups(created); } }} />}
      {compare && (
        <div className="mid-ov" onMouseDown={(e) => e.target === e.currentTarget && setCompare(null)}>
          <div className="la-form mi-form dy-form" role="dialog" aria-modal="true" aria-label="الفرق">
            {!compare.r.success ? <div className="la-err">{compare.r.message}</div> : <>
              <h3>{compare.cohort ? `${compare.pin ? 'ربط' : 'ترقية'} «${compare.cohort.name}» ${compare.pin ? 'بالنسخة' : 'إلى النسخة'} ${compare.r.version.number}` : `النسخة ${compare.r.version.number} مقارنة بالبرنامج الحالي`}</h3>
              <p className="la-muted">{compare.cohort ? (compare.pin ? 'الفرق بين ما تمر به الدفعة الآن (البرنامج كما هو) وهذه النسخة. بعدها لا يصل إليها إلا ما يُنشر نسخةً.' : 'ما سيتغير على مشاركي الدفعة. تقدمهم فيما بقي من متطلبات محفوظ.') : 'ما تغيّر في البرنامج منذ هذه النسخة.'}</p>
              <DiffList diff={compare.r.diff} />
              {compare.cohort && <UpgradeImpact r={compare.r} />}
              {compare.cohort && compare.r.rubric_locked && <p className="la-muted small" data-testid="upgrade-rubric-locked"><span className="la-chip">{RUBRIC_ONE_AR.locked}</span> {RUBRIC_ONE_AR.lockedHint(10)}</p>}
              {compare.cohort && compare.r.rules_locked && <p className="la-note" role="note" data-testid="upgrade-rules-locked">{VERSION_HOLD_AR.rulesSuper()}.</p>}
            </>}
            <div className="la-row">
              {compare.cohort && !compare.r.blocked && <button className="btn-sm primary" onClick={async () => { const { cohort: c, pin } = compare; const to = compare.r.version.id; setCompare(null); await act('admin.cohort-upgrade', { id: c.id, confirm: true, ...(to ? { version_id: to } : {}) }, pin ? 'رُبطت الدفعة بالنسخة. تتلقى التحديث الآمن تلقائيًا' : 'رُقّيت الدفعة'); }}>{compare.pin ? `اربط الدفعة بالنسخة ${compare.r.version.number}` : 'رقِّ الدفعة'}</button>}
              <button className="btn-sm ghost" onClick={() => setCompare(null)}>إغلاق</button>
            </div>
          </div>
        </div>
      )}
      {cert && (
        <div className="mid-ov" onMouseDown={(e) => e.target === e.currentTarget && closeCert()}>
          <div className="la-form mi-form dy-form" role="dialog" aria-modal="true" aria-label={`شهادة ${cert.p.name}`}>
            <h3>شهادة «{cert.p.name}»</h3>
            <CertOverride cert={cert.value} onChange={(value) => setCert({ ...cert, value })} base={cert.base} what="البرنامج"
              hint="تُبنى الشهادة مرة في الإعداد العام. اكتب هنا ما يختلف في هذا البرنامج فقط، وتضيف كل جهة شعارها وتخصيصها فوقه."
              preview={{ program_id: cert.p.id, program_cert: cert.value }} />
            <div className="la-row">
              <button className="btn-sm primary" onClick={saveCert}>حفظ</button>
              <button className="btn-sm ghost" onClick={closeCert}>إلغاء</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
  if (cohortId && !shown) return (
    <div className="stg-page">
      <Stage title="البرامج والدفعات" say="الدفعة غير موجودة" sub="ربما حُذفت أو تغيّر رابطها." back={{ label: 'البرامج والدفعات', onClick: () => onCohort(null) }} />
    </div>
  );
  if (shown) {
    const on = cohortActions(shown);
    return (
      <>
        <CohortPage c={shown} hub={cohortHub({ cohort: shown, cohorts: d.cohorts, orgs: d.organizations, programs })} canWrite={canWrite}
          orgName={orgName} progName={progName} program={programs.find((p) => p.id === shown.program_id)} version={versionOf(shown)} onBack={() => onCohort(null)} on={on}
          notice={versionNotice({ cohort: shown, programs })} />
        {dialogs}
      </>
    );
  }

  const { active, archived } = splitArchived(programs);
  const drafts = draftCount(programs);
  const today = todayIso();
  const split = splitCohorts(d.cohorts, today);
  const pend = (c) => !onlyPending || c.deputy_pending === true;
  const hubOf = (c) => cohortHub({ cohort: c, cohorts: d.cohorts, orgs: d.organizations, programs });
  const lookup = { hub: hubOf, versionOf, latestOf, progName, orgName };
  const cohortOn = { open: (c) => onCohort(c.id), exports: setUx, upgrade };
  const cohortMenu = (c) => [
    ...(canWrite ? [
      { label: 'تحرير', run: () => editCohort(c) },
      { label: 'الرحلة والمدد', run: () => { window.location.hash = `#/leaders/programs/${encodeURIComponent(c.id)}?view=journey`; } },
      { label: 'الفريق والمجموعات', run: () => setGroups(c) },
      { label: VIS_AR, run: () => setVis(c) },
      { label: IDENT_AR, run: () => setIdent(c) },
    ] : []),
    // تصدير مبادرات الدفعة لكل أدوار اللوحة (اطلاع مسجَّل، admin.cohort-export)
    { label: 'صدّر مبادراتها', run: () => setExp(c) },
  ];
  const programOn = { edit: editJourney, save: saveVersion, compare: showCompare, restore, copy: newProgram };
  const programMenu = (p) => [
    { label: 'احفظ نسخة', run: () => saveVersion(p) },
    !p.archived_at && { label: 'أنشئ له دفعة', run: () => onWizard({ program_id: p.id }) },
    { label: 'التقييم الختامي', run: () => setFinalCfg(p) },
    { label: `وثيقة المبادرة${p.capstone_settings && Object.keys(p.capstone_settings).length ? ' (مخصصة)' : ''}`, run: () => setCapCfg(p) },
    { label: `الشهادة${p.cert && Object.keys(p.cert).length ? ' (مخصصة)' : ''}`, run: () => editCert(p) },
    { label: 'برنامج جديد من هذا', run: () => newProgram(p.id) },
    !p.is_default && { label: p.archived_at ? 'إعادة' : 'أرشفة', run: () => archive(p) },
  ];
  const programRows = (list) => <ProgramRows list={list} cohorts={d.cohorts} canWrite={canWrite} open={open} onOpen={setOpen} on={programOn} menu={programMenu} reach={reach} />;
  // شرح الخطوات خلف رابطه: مفتوح حين لا برامج، وإلا بتفضيل المدير اليدوي
  const how = howOpen(programs.length, howPref);
  const next = split.next && !onlyPending ? split.next : null;
  const nextActs = next && cohortActions(next);
  const notes = (drafts > 0 || pendingDeputies > 0) && <>
    {drafts > 0 && <span className="prog-drafts" role="status">{draftSummaryAr(drafts)}</span>}
    {drafts > 0 && pendingDeputies > 0 && '، '}
    {pendingDeputies > 0 && <span role="status" data-testid="deputy-pending-count">{DEPUTY_PENDING_AR.count(pendingDeputies)} <button type="button" className="stg-in-link is-late" aria-pressed={onlyPending} onClick={() => setOnlyPending((x) => !x)}>{onlyPending ? 'اعرض الكل' : 'اعرضها وحدها'}</button></span>}
  </>;

  return (
    <>
      <BoardHead programs={active.length} cohorts={d.cohorts.length} split={split} today={today} canWrite={canWrite} notes={notes || null}
        onCohort={() => onWizard({})} onProgram={() => setFresh(true)} onDemo={() => setDemo(true)} how={how}
        onHow={programs.length ? () => { writeHow(!how); setHowPref(how ? '0' : '1'); } : null} />
      <StagePage className="prog-page">
        {how && <HowItWorks />}
        <CohortColumns rows={split.current.filter(pend)} today={today} pulse={pulse} x={lookup} on={cohortOn} menu={cohortMenu} canWrite={canWrite}
          empty={d.cohorts.length ? <p className="stg-m">{onlyPending ? 'لا دفعة قائمة فيها نائب ينتظر الاعتماد.' : 'لا دفعة قائمة الآن.'}</p>
            : <Empty compact title="لا دفعات بعد" hint="الدفعة تجمع مشاركي جهة في برنامج بمواعيده ومستشاره. بلا دفعة لا قاعة حية ولا جلسات." />} />
        <div className={`stg-sec pg-two${next ? '' : ' is-one'}`}>
          <section aria-labelledby="pg-progs-h">
            <div className="stg-h"><h2 id="pg-progs-h">البرامج</h2>
              {archived.length > 0 && <button type="button" className="stg-act" aria-expanded={showOld} aria-controls="pg-old" onClick={() => setShowOld((x) => !x)}>المؤرشفة {archived.length}</button>}</div>
            {active.length ? programRows(active) : <NoPrograms onDemo={() => setDemo(true)} />}
            {showOld && archived.length > 0 && <div id="pg-old" className="prog-archived"><h3>المؤرشفة</h3>{programRows(archived)}</div>}
          </section>
          {next && <BeforeNext c={next} items={hubOf(next).items} act={(i) => (i.action && nextActs[i.action] && (canWrite || OPEN_TO_ALL.has(i.action)) ? { label: ACTION_LABEL[i.action], run: () => nextActs[i.action](i) } : null)} />}
        </div>
        <PastCohorts rows={split.past.filter(pend)} x={lookup} on={cohortOn} menu={cohortMenu} canWrite={canWrite} />
      </StagePage>
      {dialogs}
    </>
  );
}
