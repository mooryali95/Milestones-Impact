// ════════════════════════════════════════════════════════════════
// طابور القرار: القرارات الكبيرة بلوحتها نفسها من صفحتها، داخل الطابور
// ════════════════════════════════════════════════════════════════
// الوثيقة والتظلّم والرأي الثاني والتقييم الختامي وقراءة الإثبات وطلب الحذف وأوراق الحضور ولجنة التحكيم. اللوحة هنا هي لوحة الصفحة
// بشروطها وتأكيدها (Panel)، وأزرارها في الشريط الثابت (DecisionBar). لكل نوع كما في review-kinds.jsx، ويزيد:
//   doc(d)   وثيقة تُقرأ بجوار القرار
//   Panel    { i, d, canWrite, settle, reload, recheck, next }
//            settle(ما تم): حُسم، فيُعلَّم وتنتقل الشاشة. reload: قراءة البند من جديد. recheck(ما تم): يُسأل الصندوق أما زال ينتظر
import React, { useCallback, useMemo, useRef, useState } from 'react';
import './cap-detail.css';
import './person-stage.css';
import './level-proofs.css';
import ProofReading from '../../shared/ui/ProofReading.jsx';
import { PROOF_AR, proofStep } from '../../shared/ui/proof-reading.js';
import { lazyRetry } from './lazy-retry.js';
import { Acts } from './DecisionBar.jsx';
import { DIM, L as rawL } from './leaders.js';
import { firstDim, nextDim, STEP_AR } from './proofs-view.js';
import { StageTabs } from './Stage.jsx';
import { readSessionDraft, writeSessionDraft } from './session-draft.js';
import { countAr } from '../../supabase/functions/leaders-api/count-ar.js';
import { capAwareL, capDetailCache } from './query-cache.js';
import CapReview from './screens/CapReview.jsx';
import DecisionPanel, { PanelBlock } from './screens/DecisionPanel.jsx';
import { ErasureSheet } from './screens/Erasure.jsx';
import { FinalEvalCard } from './screens/FinalEval.jsx';
import { PassPanel, SecondOpinionPanel } from './screens/GradeDecision.jsx';

// ورقتا الحضور من شاشتيهما، فلا تُحمَّلان إلا عند فتح بندهما
const Attendance = lazyRetry(() => import('./screens/Activities.jsx').then((m) => ({ default: m.Attendance })));
const GroupSheet = lazyRetry(() => import('./screens/GroupSession.jsx').then((m) => ({ default: m.GroupSheet })));

const L = capAwareL(rawL);
const person = (i) => i.participant_id || i.id;
const params = (i) => new URLSearchParams(i.to?.query || '');
const gone = { success: true, gone: true };

// ── وثيقة المبادرة: ما دامت مقدَّمة، أو درجتها تنتظر قرارًا ──
const loadCap = (still) => (i, opts) => capDetailCache.fetch(String(person(i)), () => L('admin.capstone', { participant_id: person(i) }), opts)
  .then((r) => (!r?.success ? r : still(r) ? { ...r, participant_id: person(i) } : gone));
const capView = (say) => (d) => ({ title: d.doc?.meta?.initiative || say, who: [d.doc?.meta?.org?.name] });
const doc = (d) => d.doc || null;

function CapPanel({ i, d, canWrite, settle, reload }) {
  return (
    <DecisionPanel d={d} id={person(i)} canWrite={canWrite} onReload={reload}>
      <CapReview d={d} canWrite={canWrite} onFailed={reload} onSaved={(r, _next, done) => settle(done)} />
    </DecisionPanel>
  );
}
const GradePanel = (first) => function Grade({ d, canWrite, settle, reload }) {
  const done = (_r, text) => settle(text);
  const pass = d.pass && <PassPanel d={d} canWrite={canWrite} now={first === 'appeal'} onSaved={done} onStale={reload} />;
  const second = d.second && <SecondOpinionPanel d={d} canWrite={canWrite} now={first === 'second'} onSaved={done} onReload={reload} onStale={reload} />;
  return first === 'appeal' ? <>{pass}{second}</> : <>{second}{pass}</>;
};

// ── التقييم الختامي: يُطوى البند حين يُحسم أو يُسجَّل صوته وينتظر غيره ──
function FinalPanel({ i, d, canWrite, settle, next }) {
  const held = d.vote_block || d.doc_hold;
  return <>
    <FinalEvalCard participantId={person(i)} canWrite={canWrite} gold start={{ ...d, of: person(i) }}
      onSettled={(r, text) => { if (r.status === 'draft') return false; settle(text); return true; }} />
    {held && next && <Acts><button type="button" className="stg-go" onClick={next}>التالي</button></Acts>}
  </>;
}

const PROOF = { read: 'admin.proof-read', talk: 'admin.proof-talk', start: 'admin.proof-start', objection: 'admin.proof-objection' };
function ProofPanel({ i, d, settle }) {
  const id = person(i);
  const [v, setV] = useState(d);
  // ما قُرئ قبل فتح اللوحة يُعرض أولًا بلا قراءة ثانية
  const first = useRef(d);
  const load = useCallback(() => { const x = first.current; first.current = null; return x ? Promise.resolve(x) : L('admin.proof', { participant_id: id }); }, [id]);
  const draft = useMemo(() => ({ get: (k) => readSessionDraft(`proof.${id}.${k}`), set: (k, x) => writeSessionDraft(`proof.${id}.${k}`, x) }), [id]);
  // إطار واحد أمامه كما في صفحة الإثبات، والبقية مركّبة فلا يضيع ما كُتب فيها
  const dims = v.dims || [];
  const [dim, setDim] = useState(() => firstDim(dims)?.dimension || null);
  const now = dims.find((x) => x.dimension === dim), step = now ? proofStep(now) : null;
  const next = now && !['read', 'talk', 'objection'].includes(step) ? nextDim(dims, dim) : null;
  const open = () => { setDim(next.dimension); setTimeout(() => document.getElementById(`rvw-dim-tab-${next.dimension}`)?.focus(), 0); };
  return <div className="lp-pg">
    {now && <StageTabs tabs={dims.map((x) => ({ key: x.dimension, label: DIM[x.dimension], n: STEP_AR[proofStep(x)] }))} on={dim} onTab={setDim} label="الأطر" aria="rvw-dim" />}
    <div className="lp-read rvw-proof" data-now={dim} data-step={step} {...(now && { role: 'tabpanel', id: `rvw-dim-panel-${dim}`, 'aria-labelledby': `rvw-dim-tab-${dim}` })}>
    <ProofReading load={load} role="admin" draft={draft} onChanged={setV} call={(kind, body) => L(PROOF[kind], kind === 'start' ? { participant_id: id, ...body } : body)} />
    {/* بعد آخر إطار تظهر نتيجة قياسه، فيقرؤها ثم ينتقل بنفسه */}
    {next && <Acts><button type="button" className="stg-go" onClick={open}>{`افتح ${DIM[next.dimension]}`}</button></Acts>}
    {!nextDim(dims) && <Acts><button type="button" className="stg-go" onClick={() => settle('قُرئ الإثبات')}>التالي</button></Acts>}
  </div></div>;
}

// ── ما قراره نافذة لها زرّاها: تُفتح من الشريط فوق الطابور ──
const Open = ({ label, canWrite, children }) => {
  const [open, setOpen] = useState(false);
  return <>
    {canWrite && <Acts><button type="button" className="stg-go" onClick={() => setOpen(true)}>{label}</button></Acts>}
    {open && <React.Suspense fallback={null}>{children(() => setOpen(false))}</React.Suspense>}
  </>;
};
const ErasurePanel = ({ d, settle }) => (
  <Open label={d.can_decide ? 'افتح القرار' : 'افتح الطلب'} canWrite>{(close) => <ErasureSheet e={d} onClose={close} onDecided={() => { close(); settle('حُسم الطلب'); }} onDeleted={() => { close(); settle('نُفّذ الحذف'); }} />}</Open>
);
const AttendancePanel = ({ i, canWrite, recheck }) => (
  <Open label="سجّل الحضور" canWrite={canWrite}>{(close) => <Attendance id={params(i).get('sheet')} cohortId={params(i).get('cohort')} canWrite={canWrite} onClose={(changed) => { close(); if (changed) recheck('سُجّل الحضور'); }} />}</Open>
);
const GroupPanel = ({ d, canWrite, recheck }) => (
  <Open label="سجّل الحضور" canWrite={canWrite}>{(close) => <GroupSheet g={d.group} canWrite={canWrite} onClose={(changed) => { close(); if (changed) recheck('سُجّل حضور الجلسة'); }} />}</Open>
);

// الإعادة للمجمع لا تحسم البند: يبقى مفتوحًا ليُسند إلى بديل
const JudgePanel = ({ i, d, canWrite, recheck }) => <PanelBlock own id={person(i)} canWrite={canWrite} start={d.panel}
  onReload={(done, key) => { if (key.startsWith('rel:')) return false; recheck(done); return true; }} />;
const judges = { load: (i) => L('admin.panel-item', { participant_id: person(i) }).then((r) => (r?.success && !r.panel ? gone : r)), view: (_d, i) => ({ title: i.sub || i.kind_ar, who: [] }), Panel: JudgePanel };

export const PANEL_KINDS = {
  capstone: { preload: true, doc, load: loadCap((r) => r.capstone?.status === 'submitted'), view: capView('وثيقة المبادرة'), Panel: CapPanel },
  capstone_appeal: { preload: true, doc, load: loadCap((r) => r.grade_wait?.kind === 'appeal'), view: capView('تظلّم من الدرجة'), Panel: GradePanel('appeal') },
  capstone_second: { preload: true, doc, load: loadCap((r) => r.grade_wait?.kind === 'second'), view: capView('رأي ثانٍ في الدرجة'), Panel: GradePanel('second') },
  final: {
    preload: true, past: (d) => d.past_returns,
    load: (i) => L('admin.final-eval', { participant_id: person(i) }).then((r) => (r?.success && r.live && r.record?.status !== 'pending' ? gone : r)),
    view: (d) => ({ title: 'التقييم الختامي', who: [d.program?.name] }), Panel: FinalPanel,
  },
  level_proof: {
    partial: true,
    load: (i) => L('admin.proof', { participant_id: person(i) }).then((r) => (r?.success && !nextDim(r.dims || []) ? gone : r)),
    view: (d) => ({ title: PROOF_AR.title, who: [d.initiative_title && `مبادرة «${d.initiative_title}»`] }), Panel: ProofPanel,
  },
  erasure: {
    load: (i) => L('admin.erasure-get', { participant_id: person(i) }).then((r) => (r?.success && !r.request ? gone : r)),
    view: (d) => ({ title: 'طلب حذف بيانات', who: [], facts: d.request.days_left >= 0 ? [[d.request.days_left, countAr(d.request.days_left, 'يوم', 'يومان', 'أيام', 'يومًا').replace(/^\d+ /, '').concat(' حتى المهلة')]] : [], blocks: [{ h: 'سبب الطلب', text: d.request.reason || 'لم يذكر سببًا' }] }), Panel: ErasurePanel,
  },
  attendance_check: { load: () => Promise.resolve({ success: true }), view: (_d, i) => ({ title: i.sub || 'حضور لم يُسجَّل', who: [] }), Panel: AttendancePanel },
  coaching_group_confirm: {
    load: (i) => L('admin.coaching-groups', { id: i.id }).then((r) => { const g = r?.success && r.groups?.[0]; return g ? { success: true, group: g } : r?.success ? gone : r; }),
    view: (d) => ({ title: d.group.title || 'جلسة جماعية', who: [d.group.cohort, d.group.expert && `مع ${d.group.expert}`] }), Panel: GroupPanel,
  },
  panel_overdue: judges, panel_stuck: judges, panel_below_quorum: judges, panel_no_summary: judges,
};
