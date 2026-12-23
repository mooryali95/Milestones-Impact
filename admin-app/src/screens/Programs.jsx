// ════════════════════════════════════════════════════════════════
// البرامج والدفعات
// ════════════════════════════════════════════════════════════════
// البرنامج: ماذا يمر به القائد (المراحل والمتطلبات)، يُبنى مرة ويُحفظ بنسخ.
// الدفعة: الجهة والبرنامج ونسخته والتواريخ وطريقة تنفيذ كل نشاط.
// المشارك يتبع دفعة جهته الجارية تلقائيًا، ومن ليس له جهة يتبع الدفعة المفتوحة.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { date, dateOnly, L, LVL, STATUS } from '../leaders.js';
import { cohortStateAr } from '../methodology.js';
import { programReach } from '../program-reach.js';
import CohortEditor from './CohortEditor.jsx';
import DiffList from './ProgramDiff.jsx';
import NewProgram from './NewProgram.jsx';
import { CertOverride } from '../cert.jsx';
import { Empty, Spinner, StatusChip, useCopy, useEscape, useGuardedClose, useUI } from '../ui.jsx';
import { canSaveVersion, draftCount, draftSummaryAr, howOpen, readHow, splitArchived, versionState, writeHow } from '../program-state.js';
import CohortTeam from './CohortTeam.jsx';
import { teamCount } from '../team.js';
import CohortVisibility from './CohortVisibility.jsx';
import CohortIdentity from './CohortIdentity.jsx';
import CohortExport from './CohortExport.jsx';
import UnifiedExport from '../UnifiedExport.jsx';
import CohortWizard from './CohortWizard.jsx';
import { FinalConfig } from './FinalEval.jsx';
import CapstoneSettings, { withRubricReason } from './CapstoneSettings.jsx';
import { withRulesReason } from '../rubric-reason.js';
import { cohortHub, DEPUTY_PENDING_AR, deputyPendingCount, hubSummary, KIND_AR } from '../cohort-hub.js';
import { versionNotice } from '../../../supabase/functions/leaders-api/cohort-readiness.js';
import { navigate, readQuery, useRoute, writeQuery } from '../route.js';
import { VERSION_FLOW_AR, VERSION_HOLD_AR, VERSION_LOCK_AR, countAr, PROGRAM_VERSION_STATE, PROGRAM_VERSION_STATE_TONE, RUBRIC_ONE_AR } from '../../../supabase/functions/leaders-api/labels.js';
import CohortJourney from './CohortJourney.jsx';
import CohortRoster from './CohortRoster.jsx';
import CohortDemo from './CohortDemo.jsx';
import CohortPulse from './CohortPulse.jsx';
import { MoreMenu } from './PersonShell.jsx';
import { COHORT_TABS, cohortTab, followShow, followStage, tabQuery } from '../cohort-journey.js';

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

// ملف الدفعة برابطه (#/leaders/programs/<id>): المكان الواحد لكل ما يخص الدفعة. نوعها وكيف يدخلها المشاركون،
// وجاهزيتها بندًا بندًا مع زر الضبط لكل بند (cohort-hub.js)، ثم كل إعداداتها في لوحة واحدة. النوافذ نفسها التي في
// الجدول وفي صفحة الجهة، فلا مدخل ثانٍ لأي إعداد.
const ACTION_LABEL = {
  edit: 'تحرير الدفعة', plan: 'افتح الرحلة', team: 'الفريق والمجموعات', participants: 'المشاركون', approve: 'اعتمدهم',
  org: 'افتح الجهة', other: 'افتح الدفعة الأحدث', journey: 'حرّر الرحلة', upgrade: 'رقِّ النسخة', pin: 'اربطها بنسخة', activities: 'أضف جلسة',
};
function CohortPage({ c, hub, canWrite, orgName, progName, version, onBack, on: given, notice = null }) {
  const copy = useCopy();
  // تبويبات الملف: «الملف» (الجاهزية والإعدادات) و«الرحلة» (R1) و«المتابعة» (صف لكل عضو)، والمختار في العنوان ?view= فيُفتح الرابط عليه
  const route = useRoute();
  const [tab, setTab] = useState(() => cohortTab(readQuery()));
  // مرحلة الخريطة التي ضُغطت: يُفتح «المتابعة» مفلترًا بها (من الرابط أو من زر الخريطة)، ونقرة التبويب نفسه تفتحه بفلاتره المحفوظة
  const [stage, setStage] = useState(() => followStage(readQuery()));
  // والعرض السريع الذي يحمله الرابط (?show=late من تنبيه المتأخرين): يُقرأ مرة عند الفتح، ونقرة أي تبويب تسقطه
  const [show, setShow] = useState(() => followShow(readQuery()));
  useEffect(() => { setTab(cohortTab(readQuery())); setStage(followStage(readQuery())); setShow(followShow(readQuery())); }, [route, c.id]);
  const tabsRef = useRef(null);
  const openTab = (k, focus = false, st = '') => {
    setTab(k); setStage(k === 'follow' ? st : ''); setShow('');
    writeQuery(tabQuery(k, st));
    if (focus) tabsRef.current?.querySelector(`#cohort-tab-${k}`)?.focus();
  };
  const tabKey = (e) => {
    const i = COHORT_TABS.findIndex(([k]) => k === tab);
    const to = { ArrowLeft: i + 1, ArrowRight: i - 1, Home: 0, End: COHORT_TABS.length - 1 }[e.key];
    if (to == null) return;
    e.preventDefault();
    openTab(COHORT_TABS[(to + COHORT_TABS.length) % COHORT_TABS.length][0], true);
  };
  // خطة المراحل في تبويب «الرحلة» (القرار 23): بند الجاهزية وزر المواعيد يفتحانه، لا نافذة ثانية
  const on = { ...given, plan: () => openTab('journey', true), follow: (st) => { openTab('follow', true, st || ''); window.scrollTo({ top: 0 }); } };
  const { items, missing, link, kind } = hub;
  const people = `#/leaders/participants?cohort=${encodeURIComponent(c.id)}`;
  // كل إعدادات الدفعة وما تتبعه في مكان واحد: ما يُضبط للدفعة نفسها، وما يُضبط في برنامجها أو جهتها ويسري عليها
  const tiles = [
    ['الأساسيات', 'الاسم والجهة والبرنامج والمدة والحالة، والرحلة بندًا بندًا (الظاهر والمخفي)، وصيغة كل نشاط، والنسخة والمستويات', on.edit, true],
    ['الرحلة', 'المراحل بتواريخها ومددها في هذه الدفعة، وتعديل المدة بمعاينة أثرها، والخط الزمني، ومن في كل مرحلة', () => openTab('journey', true), false],
    ['المتابعة', 'صف لكل عضو: مرحلته الحالية وسبب توقفه وعلى من الدور، ببحث بالاسم أو الجوال وتصدير', () => openTab('follow', true), false],
    ['الفريق والمجموعات', 'مستشار الدفعة وفريق الخبراء ومجموعات المشاركين', on.team, true],
    ['الرؤية', 'ما يراه مستشار الدفعة والخبير المسند من مشاركيها', on.vis, true],
    ['رحلة البرنامج', `مراحل «${progName(c.program_id)}» ومتطلباته. ${c.program_version_id ? 'تعديلها مسودة لا تصل هذه الدفعة حتى تُنشر نسخة.' : 'تعديلها يصل إلى هذه الدفعة فورًا لأنها غير مثبتة على نسخة'}`, on.journey, false],
    // الأصل: التحديث الآمن يصل تلقائيًا (قرار المالك 2026-11-23)، وهذا خيار الدفعة أن تبقى على نسختها
    ...(c.program_version_id && c.status !== 'closed' && 'version_locked' in c ? [[c.version_locked ? VERSION_LOCK_AR.unlock : VERSION_LOCK_AR.title, c.version_locked ? VERSION_LOCK_AR.on : VERSION_LOCK_AR.off, on.lock, true]] : []),
    ['الشهادة', 'شهادة البرنامج، وتضيف الجهة شعارها فوقها', on.cert, true],
    ['التقييم الختامي', 'معايير الحكم على المشروع والاجتياز في البرنامج', on.final, true],
    ['وثيقة المبادرة', 'حد الجاهزية والتحسينات والراعي والفحوص المانعة والمهلة في البرنامج، والوقت المحسوب لكل مستوى', on.capstone, true],
    ...(kind === 'org' ? [['الجهة', `بيانات «${orgName(c.organization_id)}» ورابطها ومسؤولها وعقدها`, on.org, false]] : []),
    ['الجلسات والحضور', 'الورش والجلسات المجدولة وإثبات الحضور', on.activities, false],
  ];
  return (
    <>
      <button className="la-link" onClick={onBack}>→ كل البرامج والدفعات</button>
      <section className="la-card cohort-page">
        <div className="la-row between">
          <div>
            <div className="la-muted">ملف الدفعة</div>
            <h2>{c.name}{c.is_default && <> <small className="la-chip">المفتوحة</small></>}</h2>
            <p className="la-muted">{c.is_default ? 'من ليس له جهة' : orgName(c.organization_id) || 'أفراد'} · {progName(c.program_id)} · {version ? `النسخة ${version.number}` : <span className="la-chip warn">غير مثبتة</span>}{c.version_locked && <> <small className="la-chip" data-testid="version-locked">{VERSION_LOCK_AR.chip}</small></>} · {cohortStateAr(c)}
              {(c.starts_on || c.ends_on) && <> · {[dateOnly(c.starts_on), dateOnly(c.ends_on)].filter(Boolean).join(' إلى ')}</>}</p>
            <p className="cohort-kind">{KIND_AR[kind]}</p>
          </div>
          {canWrite && <button className="btn-sm primary" onClick={on.edit}>تحرير الدفعة</button>}
        </div>
        {notice && (
          <div className={`la-note version-note ${notice.kind}`} role="status" data-version-notice={notice.kind}>
            <span>{notice.text}</span>
            {canWrite && on[notice.action] && <button type="button" className="btn-sm primary" onClick={on[notice.action]}>{notice.button}</button>}
          </div>
        )}

        <div ref={tabsRef} className="cohort-tabs" role="tablist" aria-label="أقسام ملف الدفعة" onKeyDown={tabKey}>
          {COHORT_TABS.map(([k, l]) => (
            <button key={k} id={`cohort-tab-${k}`} type="button" role="tab" aria-selected={tab === k} aria-controls={tab === k ? `cohort-panel-${k}` : undefined} tabIndex={tab === k ? 0 : -1}
              onClick={() => openTab(k)}>{l}</button>
          ))}
        </div>

        {tab === 'journey' ? (
          <div role="tabpanel" id="cohort-panel-journey" aria-labelledby="cohort-tab-journey">
            <CohortJourney c={c} canWrite={canWrite} on={on} onSaved={on.reload} />
          </div>
        ) : tab === 'follow' ? (
          <div role="tabpanel" id="cohort-panel-follow" aria-labelledby="cohort-tab-follow">
            <CohortRoster key={`${c.id}:${stage}:${show}`} c={c} canWrite={canWrite} stage={stage} show={show} onPerson={on.person} onJourney={() => openTab('journey', true)} />
          </div>
        ) : (
        <div role="tabpanel" id="cohort-panel-overview" aria-labelledby="cohort-tab-overview">
        {link && (
          <div className="cohort-link">
            <div><b>رابط التسجيل</b><span>من يسجّل به يدخل هذه الدفعة تلقائيًا. لا حاجة لإلحاقه يدويًا.</span></div>
            <code dir="ltr">{link}</code>
            <button className="btn-sm ghost" onClick={() => copy(link, 'نُسخ رابط التسجيل')}>نسخ</button>
          </div>
        )}

        <div className="stats-grid">
          <div className="stat-card"><div className="stat-label">الأعضاء</div><div className="stat-value">{c.members ?? 0}{Number(c.capacity) > 0 && <small> / {c.capacity}</small>}</div><div className="stat-sub">{c.enrolled ? `${c.enrolled} بإلحاق يدوي، والباقي تلقائيًا` : kind === 'individuals' ? 'بالإلحاق اليدوي' : 'كلهم تلقائيًا'}</div></div>
          <div className="stat-card"><div className="stat-label">{STATUS.pending_approval}</div><div className={`stat-value ${c.pending_approval ? 's-new' : ''}`}>{c.pending_approval || 0}</div><div className="stat-sub">{c.pending_approval ? <a href={`${people}&status=pending_approval`}>اعتمدهم</a> : 'لا أحد'}</div></div>
          <div className="stat-card"><div className="stat-label">فريق الخبراء</div><div className="stat-value">{teamCount(c)}</div><div className="stat-sub">{c.advisor_name || (c.advisor_expert_id ? 'بمستشار' : 'بلا مستشار')}{c.deputy_pending === true && <> <small className="la-chip warn" data-testid="deputy-pending-chip">{DEPUTY_PENDING_AR.chip}</small></>}</div></div>
          <div className="stat-card"><div className="stat-label">الجاهزية</div><div className={`stat-value ${missing || hub.unchecked ? 's-new' : 's-replied'}`}>{items.filter((x) => x.ok).length}<small> من {items.length}</small></div><div className="stat-sub">{hubSummary(hub)}</div></div>
        </div>
        {hub.deputyNote && <p className="la-note warn small" role="note" data-testid="deputy-pending-note">{hub.deputyNote} {on.team && <button type="button" className="la-link" onClick={on.team}>افتح الفريق</button>}</p>}
        {/* اتفاق التعلم مع المدير (المرحلة 3): أعداد الدفعة من admin.programs، بلا نص من الاتفاق. تعذّر العد يخفي السطر */}
        {c.agreements && Number(c.agreements.of) > 0 && (
          <p className="la-muted small" data-testid="cohort-agreements">اتفاق التعلم مع المدير: سلّمه <b>{c.agreements.submitted}</b> من {c.agreements.of}، وأكّده المدير لـ<b>{c.agreements.confirmed}</b>.</p>
        )}

        <h3 className="la-phase">الجاهزية</h3>
        <ol className="cohort-setup">
          {items.map((x, i) => (
            <li key={x.key} className={x.ok ? 'ok' : 'no'}>
              <span className="cs-n" aria-hidden="true">{x.ok ? '✓' : i + 1}</span>
              <b>{x.title}</b><span>{x.detail}</span>
              {x.action && on[x.action] && (canWrite || ['participants', 'approve', 'org', 'other', 'journey', 'activities'].includes(x.action)) &&
                <button className={`btn-sm ${x.ok ? 'ghost' : 'primary'}`} onClick={() => on[x.action](x)}>{ACTION_LABEL[x.action]}</button>}
            </li>
          ))}
        </ol>

        <h3 className="la-phase">كل ما يخص الدفعة</h3>
        <div className="cohort-tiles">
          {tiles.filter(([, , fn, write]) => fn && (canWrite || !write)).map(([t, d, fn]) => (
            <button key={t} type="button" className="cohort-tile" onClick={fn}><b>{t}</b><span>{d}</span></button>
          ))}
          <a className="cohort-tile" href={people}><b>المشاركون ({c.members ?? 0})</b><span>قائمة أعضاء الدفعة وحالاتهم، ومنها الاعتماد والنقل</span></a>
          <a className="cohort-tile" href={`#/leaders/insight?cohort=${encodeURIComponent(c.id)}`}><b>أين توقفوا</b><span>الرؤية الشاملة لتقدم المشاركين</span></a>
        </div>

        {canWrite && <><h3 className="la-phase">الحساب التجريبي</h3><CohortDemo key={c.id} c={c} canWrite={canWrite} /></>}
        </div>
        )}
      </section>
    </>
  );
}

export default function Programs({ canWrite, onEditJourney, onBoard = null, cohortId = null, onCohort = () => {}, onPerson = null }) {
  const { toast, confirm, prompt } = useUI();
  const [d, setD] = useState(null);
  const [wizard, setWizard] = useState(null);
  const [fresh, setFresh] = useState(false);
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
  if (!d) return <Spinner />;
  if (!d.success) return <div className="la-err" role="alert">{d.message}</div>;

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
    if (!r.success) { toast(r.message); return null; }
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
    if (!(await confirm(`استرجاع «${v.label}» إلى مسودة البرنامج؟ يُحفظ الوضع الحالي نسخةً أولًا، ولا يُحذف شيء من تقدم المشاركين. الدفعات باقية على نسخها الآن.`))) return;
    const r = await act('admin.program-restore', { version_id: v.id });
    // المسترجع يُحفظ نسخة أحدث من الاحتياطية، فالدفعة الجديدة وزر الترقية يقرآن ما رجعت إليه لا ما تراجعت عنه
    if (r) toast(r.restored_as
      ? `استُرجعت النسخة ${r.restored} وحُفظت باسم النسخة ${r.restored_as.number}، وحُفظ ما قبلها باسم النسخة ${r.backup.number}. الدفعات الجديدة تُثبَّت على ${r.restored_as.number}، والقائمة باقية على نسخها الآن: رقِّها من ملفها، أو تنتقل مع نسخة تنشرها لاحقًا إن كان التعديل آمنًا.`
      : `استُرجعت النسخة ${r.restored} إلى المسودة، وحُفظ ما قبلها باسم النسخة ${r.backup.number}. ${r.restored_note || ''} احفظ نسخة بعد إصلاحها، فأحدث نسخة الآن هي ${r.backup.number}.`);
  };
  const showCompare = async (v) => setCompare({ v, r: await L('admin.program-compare', { version_id: v.id }) });
  const archive = async (p) => {
    if (!(await confirm(p.archived_at ? `إعادة «${p.name}» للبرامج الفعالة؟` : `أرشفة «${p.name}»؟ تبقى نسخه محفوظة.`))) return;
    act('admin.program-archive', { id: p.id, archive: !p.archived_at }, 'تم');
  };
  const upgrade = async (c) => {
    const r = await L('admin.cohort-upgrade', { id: c.id });
    if (!r.success) return toast(r.message);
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

  const shown = cohortId ? d.cohorts.find((c) => c.id === cohortId) : null;
  // النوافذ واحدة للجدول ولصفحة الدفعة
  const dialogs = (
    <>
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
          <div className="la-form mi-form" role="dialog" aria-modal="true" aria-label="الفرق">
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
          <div className="la-form mi-form" role="dialog" aria-modal="true" aria-label={`شهادة ${cert.p.name}`}>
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
  if (cohortId && !shown) return <><button className="la-link" onClick={() => onCohort(null)}>→ كل البرامج والدفعات</button><Empty title="الدفعة غير موجودة" hint="ربما حُذفت أو تغيّر رابطها." /></>;
  if (shown) {
    const prog = programs.find((p) => p.id === shown.program_id);
    const people = `#/leaders/participants?cohort=${encodeURIComponent(shown.id)}`;
    const on = {
      // خطة المراحل في تبويب «الرحلة» (القرار 23): بند الجاهزية وكل زر للمواعيد يفتحه، لا نافذة ثانية
      edit: () => editCohort(shown), reload: load,
      team: () => setGroups(shown), vis: () => setVis(shown),
      journey: () => onEditJourney(shown.program_id), upgrade: () => upgrade(shown), pin: () => upgrade(shown), lock: () => lockVersion(shown),
      cert: prog && (() => editCert(prog)), final: prog && (() => setFinalCfg({ ...prog, forCohort: shown })), capstone: prog && (() => setCapCfg(prog)),
      org: shown.organization_id && (() => navigate({ ctx: 'leaders', tab: 'orgs', id: shown.organization_id })),
      other: (x) => onCohort(x.other), activities: () => { window.location.hash = `#/leaders/activities?cohort=${encodeURIComponent(shown.id)}`; },
      participants: () => { window.location.hash = people; }, approve: () => { window.location.hash = `${people}&status=pending_approval`; },
      // صف في «المتابعة» يفتح ملف العضو
      person: (id) => (onPerson ? onPerson(id) : navigate({ ctx: 'leaders', tab: 'participants', id })),
    };
    return (
      <>
        <CohortPage c={shown} hub={cohortHub({ cohort: shown, cohorts: d.cohorts, orgs: d.organizations, programs })} canWrite={canWrite}
          orgName={orgName} progName={progName} version={versionOf(shown)} onBack={() => onCohort(null)} on={on}
          notice={versionNotice({ cohort: shown, programs })} />
        {dialogs}
      </>
    );
  }

  const { active, archived } = splitArchived(programs);
  const drafts = draftCount(programs);
  // بطاقة البرنامج الواحدة للقسمين: الفعّال أعلى الصفحة والمؤرشف في «مؤرشفة (n)» آخرها، وينتقل بينهما بعد رد الأرشفة (load)
  const programCard = (p) => {
    const st = versionState(p);
    const last = p.versions[0];
    return (
      <section key={p.id} className={`la-card prog-card${p.archived_at ? ' off' : ''}`} data-program={p.id}>
        <div className="la-row between">
          <div>
            <b className="prog-name">{p.name}</b> {p.is_default && <small className="la-chip">الافتراضي</small>}{' '}
            <StatusChip status={st} labels={PROGRAM_VERSION_STATE} tones={PROGRAM_VERSION_STATE_TONE} className="ver-chip" />
            {canWrite && canSaveVersion(st) && <> <button type="button" className="btn-sm ghost" aria-label={`احفظ نسخة لبرنامج «${p.name}»`} aria-describedby={st === 'draft' ? `draft-note-${p.id}` : undefined} onClick={() => saveVersion(p)}>احفظ نسخة</button></>}
            {st === 'draft' && <p className="la-muted" id={`draft-note-${p.id}`}>في البرنامج تعديل لم يُنشر. {VERSION_FLOW_AR.draft}</p>}
            <dl className="prog-meta">
              <div><dt>المتطلبات</dt><dd>{p.requirements}</dd></div>
              <div><dt>آخر نسخة</dt><dd>{last ? <>{last.number}، {last.label} <span className="la-muted">· {date(last.created_at)}</span></> : (p.requirements ? 'تُحفظ مع أول دفعة' : 'لا نسخة ولا دفعة حتى تُبنى رحلته')}</dd></div>
              {p.unpinned_cohorts > 0 && <div><dt>الدفعات</dt><dd>{p.unpinned_cohorts === 1 ? 'دفعة غير مثبتة' : `${cohortsAr(p.unpinned_cohorts)} غير مثبتة`}</dd></div>}
            </dl>
            <div className={`la-reach${reach(p).on ? '' : ' none'}`}>{reach(p).text}</div>
            {p.description_ar && <p className="la-muted">{p.description_ar}</p>}
          </div>
          <div className="la-row">
            {/* فعل أساسي واحد (تدقيق 2026-11-23، كما في Stripe): «حرّر الرحلة»، و«سجل النسخ» يكشف قائمة تحت البطاقة فيبقى ظاهرًا
                بحالته (aria-expanded)، وبقية الأفعال في قائمة ⋯ نفسها التي في ملف المشارك */}
            <button className="btn-sm primary" onClick={() => editJourney(p)}>{p.sprints ? 'لوحة السبرنتات' : 'حرّر الرحلة'}</button>
            <button className="la-link" onClick={() => setOpen(open === p.id ? null : p.id)} aria-expanded={open === p.id} aria-label={`سجل النسخ (${p.versions.length}) لبرنامج «${p.name}»`}>سجل النسخ ({p.versions.length}) <span aria-hidden="true">{open === p.id ? '▴' : '▾'}</span></button>
            {canWrite && <MoreMenu label={`إجراءات أخرى لبرنامج «${p.name}»`} items={[
              { label: 'احفظ نسخة', run: () => saveVersion(p) },
              !p.archived_at && { label: 'أنشئ له دفعة', run: () => onWizard({ program_id: p.id }) },
              { label: 'التقييم الختامي', run: () => setFinalCfg(p) },
              { label: `وثيقة المبادرة${p.capstone_settings && Object.keys(p.capstone_settings).length ? ' (مخصصة)' : ''}`, run: () => setCapCfg(p) },
              { label: `الشهادة${p.cert && Object.keys(p.cert).length ? ' (مخصصة)' : ''}`, run: () => editCert(p) },
              { label: 'برنامج جديد من هذا', run: () => newProgram(p.id) },
              !p.is_default && { label: p.archived_at ? 'إعادة' : 'أرشفة', run: () => archive(p) },
            ]} />}
          </div>
        </div>
        {open === p.id && (
          p.versions.length ? (
            <ul className="la-reqs">
              {p.versions.map((v) => (
                <li key={v.id}>
                  <span><b>{v.number}.</b> {v.label} <small className="la-muted">{date(v.created_at)}{v.created_by ? ` · ${v.created_by}` : ''}{v.cohorts ? ` · ${cohortsAr(v.cohorts)}` : ''}</small>
                    {v.live_cohorts > 0 && <> <small className="la-chip ok">قيد الاستعمال</small></>}</span>
                  <span className="la-row">
                    <button className="la-link" onClick={() => showCompare(v)}>قارن بالحالي</button>
                    {canWrite && <button className="la-link" onClick={() => restore(v)}>استرجع</button>}
                    {canWrite && <button className="la-link" onClick={() => newProgram(p.id, v.id)}>برنامج جديد منها</button>}
                  </span>
                </li>
              ))}
            </ul>
          ) : <p className="la-muted">{p.requirements ? 'لا نسخة بعد. تُحفظ النسخة 1 مع أول دفعة على البرنامج، أو احفظها الآن.' : 'لا نسخة بعد. ابنِ رحلة البرنامج أولًا، ثم تُحفظ نسخته الأولى مع أول دفعة أو بـ«احفظ نسخة».'}</p>
        )}
      </section>
    );
  };

  return (
    <div className="prog-page">
      {/* شرح الخطوات مطوي (المرحلة 11): مفتوح حين لا برامج، وإلا بتفضيل المدير اليدوي */}
      <details className="la-more la-card how-it-works" open={howOpen(programs.length, howPref)}
        onToggle={(e) => { if (!programs.length) return; const o = e.currentTarget.open; if (o !== howOpen(programs.length, howPref)) { writeHow(o); setHowPref(o ? '1' : '0'); } }}>
        <summary>كيف تعمل المنظومة</summary>
        <ol>
          <li><b>البرنامج</b><span>ماذا يمر به القائد: المراحل والمتطلبات. يُبنى مرة ويُستعمل لأكثر من دفعة.</span></li>
          <li><b>الدفعة</b><span>لمن ومتى وكيف: الجهة، والمدة، والجدول، والمستشار والفريق. لكل دفعة ملف واحد فيه كل إعداداتها.</span></li>
          <li><b>المشاركون</b><span>يدخلون الدفعة <b>تلقائيًا</b>: من سجّل برابط جهة يدخل دفعتها المفتوحة أو الجارية، ومن سجّل بلا جهة يدخل الدفعة المفتوحة. الإلحاق اليدوي للاستثناءات فقط.</span></li>
        </ol>
      </details>

      <div className="la-row between"><h3 className="la-phase">البرامج</h3>{canWrite && <button className="btn-sm ghost" onClick={() => setFresh(true)}>+ برنامج جديد</button>}</div>
      {drafts > 0 && <p className="la-note prog-drafts" role="status">{draftSummaryAr(drafts)}</p>}
      {!active.length && <Empty compact title="لا برامج فعالة" hint="البرنامج يحدد المراحل والمتطلبات التي يمر بها القائد.">{canWrite && <button className="btn-sm primary" type="button" onClick={() => setFresh(true)}>+ برنامج جديد</button>}</Empty>}
      {active.map(programCard)}

      <CohortPulse />
      <div className="la-row between"><h3 className="la-phase">الدفعات</h3>{canWrite && <button className="btn-sm primary" onClick={() => onWizard({})}>+ دفعة جديدة</button>}</div>
      {pendingDeputies > 0 && <p className="la-note warn small" role="status" data-testid="deputy-pending-count">{DEPUTY_PENDING_AR.count(pendingDeputies)} <button type="button" className="la-link" aria-pressed={onlyPending} onClick={() => setOnlyPending((x) => !x)}>{onlyPending ? 'اعرض الكل' : 'اعرضها وحدها'}</button></p>}
      <div className="table-wrap prog-cohorts">
        <table className="data-table">
          <thead><tr><th>الدفعة</th><th>المدة</th><th>النسخة</th><th>الأعضاء</th><th>الجاهزية</th><th /></tr></thead>
          <tbody>
            {!d.cohorts.length && <tr><td colSpan={6}><Empty compact title="لا دفعات بعد" hint="الدفعة تجمع مشاركي جهة في برنامج بمواعيده ومستشاره. بلا دفعة لا قاعة حية ولا جلسات.">{canWrite && <button className="btn-sm primary" type="button" onClick={() => onWizard({})}>+ دفعة جديدة</button>}</Empty></td></tr>}
            {d.cohorts.filter((c) => !onlyPending || c.deputy_pending === true).map((c) => {
              const v = versionOf(c), latest = latestOf(c.program_id);
              return (
                <tr key={c.id}>
                  <td><button className="la-link" onClick={() => onCohort(c.id)}><b>{c.name}</b></button>{c.is_default && <> <small className="la-chip">المفتوحة</small></>}{c.level_mode === 'uniform' && <> <small className="la-chip">متجانس · {LVL[c.content_level]}</small></>}{c.project_mode === 'group' && <> <small className="la-chip">مشروع جماعي</small></>}{c.deputy_pending === true && <> <small className="la-chip warn">{DEPUTY_PENDING_AR.chip}</small></>}
                    <small className="la-muted cj-of">{c.is_default ? 'من ليس له جهة' : orgName(c.organization_id) || 'أفراد'} · {progName(c.program_id)}</small></td>
                  <td>{cohortStateAr(c)}{(c.starts_on || c.ends_on) && <small className="la-muted cj-dur">{[dateOnly(c.starts_on), dateOnly(c.ends_on)].filter(Boolean).join(' إلى ')}</small>}</td>
                  <td>{v ? `النسخة ${v.number}` : <small className="la-chip warn" title="تتبع البرنامج كما هو: كل تعديل على رحلته يصل إلى أعضائها فورًا">غير مثبتة</small>}
                    {latest && (!v || latest.id !== v.id) && canWrite && <> <button className="la-link" onClick={() => upgrade(c)}>{v ? 'رقِّ إلى' : 'اربط بالنسخة'} {latest.number}</button></>}</td>
                  <td title="من يتبع الدفعة فعلًا: المسجّل فيها صراحة ومن انضم بجهتها. هو العدد نفسه في المجموعات والقاعة.">{c.members ?? c.enrolled ?? 0}{c.enrolled > 0 && c.enrolled !== c.members && <> <small className="la-muted">({c.enrolled} بتسجيل صريح)</small></>}</td>
                  <td>{(() => { const h = cohortHub({ cohort: c, cohorts: d.cohorts, orgs: d.organizations, programs }); return <span className={`la-chip ${h.missing || h.unchecked ? 'warn' : 'ok'}`}>{hubSummary(h)}</span>; })()}</td>
                  {/* فعل أساسي واحد لكل صف (تدقيق 2026-11-23): «افتح ملف الدفعة»، والبقية في قائمة ⋯ */}
                  <td className="la-row-acts"><button className="btn-sm primary" onClick={() => onCohort(c.id)}>افتح ملف الدفعة</button> <button type="button" className="btn-sm ghost" aria-label={`تصدير مبادرات الدفعة «${c.name}»`} onClick={() => setUx(c)}>تصدير المبادرات</button> <MoreMenu layer label={`إجراءات أخرى للدفعة «${c.name}»`} items={[
                    ...(canWrite ? [
                      { label: 'تحرير', run: () => editCohort(c) },
                      { label: 'الرحلة والمدد', run: () => { window.location.hash = `#/leaders/programs/${encodeURIComponent(c.id)}?view=journey`; } },
                      { label: 'الفريق والمجموعات', run: () => setGroups(c) },
                      { label: 'الرؤية', run: () => setVis(c) },
                      { label: 'هويتها في الوثيقة', run: () => setIdent(c) },
                    ] : []),
                    // تصدير مبادرات الدفعة لكل أدوار اللوحة (اطلاع مسجَّل، admin.cohort-export)
                    { label: 'صدّر مبادراتها', run: () => setExp(c) },
                  ]} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {archived.length > 0 && (
        <details className="la-more prog-archived">
          <summary>مؤرشفة ({archived.length})</summary>
          {archived.map(programCard)}
        </details>
      )}

      {dialogs}
    </div>
  );
}
