// ════════════════════════════════════════════════════════════════
// رحلة البرنامج: مراحله وأنشطته ومعالمه (تصميم اعتمده المالك في 2026-12-26)
// ════════════════════════════════════════════════════════════════
// المشهد يقول من يصله التعديل قبل أي شيء، وتحته أيام كل محور. والورقة أعمدة المحاور بمراحلها المرقمة.
// التحرير هو الصفحة نفسها ومعها أفعالها (?mode=build)، لصاحب صلاحية الكتابة وحده. والخادم صاحب القرار في كل حفظ.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DIM, L, LVL } from '../leaders.js';
import { ASSESSMENT_MISSING_AR, journeyCoherence, journeyCtx, renderJourneyText, stageRuleSummary, stageRules } from '../../../supabase/functions/leaders-api/logic.js';
import { READY_MIN } from '../../../supabase/functions/leaders-api/capstone.js';
import { ACTIVITY_AR, ACTIVITY_KIND_AR, JOURNEY_ISSUE_AR, JOURNEY_KEY_AR, PARALLEL_SERVICE_AR, PARALLEL_SERVICE_NOTE_AR, TRACK_ONLY_AR, VERSION_FLOW_AR } from '../../../supabase/functions/leaders-api/labels.js';
import {
  durationNote, foldMilestones, formToReq, formToStage, isSystemCode, journeyBoard, journeyModeOf, KIND_DEFAULT_CONFIG, kindChoiceField, lockReqCode, MODE, moveFields, movedAr,
  newStageFields, NO_AXIS_NOTE_AR, reorderIds, reqFields, reqPanelFields, reqPanelGroups, reqToForm, stageFields, stagePanelFields, stagePanelGroups, stageToForm, suggestCode,
  SYSTEM_CODE_AR, withMode,
} from '../methodology.js';
import { axisDays, activityLineAr, axisCols, dayUnitAr, issueShortAr, issuesAr, issuesByOwner, joinAr, journeyLeadAr, journeyRule, ruleAr, stageDaysAr } from '../program-journey.js';
import { audienceRowAr, journeyAudience, journeySceneAr } from '../program-reach.js';
import { publishLine } from '../program-state.js';
import { peopleAr } from '../team.js';
import { date as fmtDate } from '../dates.js';
import { keepSpot } from '../review-queue.js';
import { navigate, readQuery, writeQuery } from '../route.js';
import { LoadError, useUI } from '../ui.jsx';
import { Icon } from '../nav-icons.jsx';
import { Stage, StagePage } from '../Stage.jsx';
import { MoreMenu } from './PersonShell.jsx';
import { ProgramMilestones } from './Milestones.jsx';
import { del, KeyRow, save, SPOT_SCOPE, useEditor, useSpot } from './methodology-kit.jsx';
import JourneyTimeline from '../../../shared/ui/JourneyTimeline.jsx';
import Ico, { ACTIVITY_KIND_ICO } from '../../../shared/ui/Ico.jsx';
import { journeyTimeline } from '../../../supabase/functions/leaders-api/journey-timeline.js';
import '../program-journey.css';

const NONE = Object.freeze([]);
const smooth = (el, block) => el.scrollIntoView?.({ block, behavior: 'smooth' });

// نص الرحلة كما يُعرض للمحرر: مدة القياس بلا قيمة تظهر تنبيهًا لا رمزًا خامًا (الرمز يُرى في حقل التحرير وحده)
const MISSING_TOKEN = '{assessment_minutes}';
function JourneyText({ text }) {
  if (typeof text !== 'string' || !text.includes(MISSING_TOKEN)) return text ?? null;
  return text.split(MISSING_TOKEN).flatMap((part, i) => (i ? [<span key={i} className="jp-warn">{ASSESSMENT_MISSING_AR}</span>, part] : [part]));
}
// أجزاء سطر تفصلها فاصلة، وقد يكون منها عنصر لا نص
const Parts = ({ of }) => of.filter(Boolean).map((x, i) => <React.Fragment key={i}>{i > 0 && '، '}{x}</React.Fragment>);

// اسم البرنامج في المشهد، ويصير اختيارًا حين يوجد برنامجان فأكثر: قائمة أصلية فوق الاسم، فتعمل بلوحة المفاتيح وبقارئ الشاشة
function ProgramPicker({ current, onProgram, programs }) {
  const list = (programs || []).filter((p) => !p.archived_at || p.id === current);
  const now = list.find((p) => p.id === current);
  if (!onProgram || list.length < 2) return <p className="jp-prog">{now?.name}{now?.archived_at ? ' (مؤرشف)' : ''}</p>;
  return (
    <span className="jp-prog">
      <span aria-hidden="true">{now?.name}{now?.archived_at ? ' (مؤرشف)' : ''}</span><Icon name="chevron" />
      <select value={current || ''} onChange={(e) => onProgram(e.target.value)} aria-label="البرنامج">
        {list.map((p) => <option key={p.id} value={p.id}>{p.name}{p.is_default ? ' (الافتراضي)' : ''}{p.archived_at ? ' (مؤرشف)' : ''}</option>)}
      </select>
    </span>
  );
}

// أيام كل محور، وتحتها مراحله بطول أيامها. من نموذج الخط الزمني نفسه، فلا حساب ثانٍ للمدد ولا للتداخل. الضغط على مرحلة ينقل إليها
function JourneyDays({ model, onStage }) {
  if (model.empty) return null;
  const by = new Map(model.stages.map((s) => [s.key, s]));
  const bar = (s, style) => (
    <button key={s.key} type="button" className={s.optional ? 'is-opt' : ''} style={style} title={joinAr([s.title, s.label, s.optional && 'لا تُشترط'])} aria-label={joinAr([s.title, s.label, s.optional && 'لا تُشترط'])} onClick={() => onStage(s.key)} />
  );
  return (
    <>
      <p className="sr-only" id="jp-fig-h">أيام الرحلة في كل محور</p>
      <ol className={`jp-fig${model.stages.length > 12 ? ' is-many' : ''}`} aria-labelledby="jp-fig-h">
        {axisDays(model).map((ph) => (
          <li key={ph.key} style={{ '--w': Math.max(1, ph.days) }}>
            {ph.days > 2 ? <b>{ph.days}<small> {dayUnitAr(ph.days)}</small></b> : <b className="is-word">{stageDaysAr(ph.days) || 'بلا أيام'}</b>}
            <span>{ph.title}</span>
            <div>{ph.slots.map((slot) => (
              <div key={slot.key} style={{ '--w': Math.max(1, slot.days) }}>
                {slot.stages.map((k) => by.get(k)).map((s) => bar(s, { marginInlineStart: `${Math.min(92, s.lane_at)}%`, inlineSize: `${s.lane_width}%` }))}
              </div>
            ))}</div>
          </li>
        ))}
      </ol>
      {model.tracks?.length > 0 && (
        <p className="jp-beside">وبجانبها <Parts of={model.tracks.map((t) => <button key={t.key} type="button" onClick={() => onStage(t.key)}>{t.title} {t.days >= model.total_days ? 'طوال الرحلة' : t.label}</button>)} /></p>
      )}
    </>
  );
}

// ما يُفتح من روابط الرأس فوق المراحل، واحد في المرة. Esc أو «أغلق» يعيد التركيز إلى ما فتحه
function Panel({ title, note, onClose, children }) {
  const head = useRef(null);
  useEffect(() => { smooth(head.current, 'center'); head.current.focus({ preventScroll: true }); }, [title]);
  return (
    <section className="jp-panel" aria-labelledby="jp-panel-h" onKeyDown={(e) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.stopPropagation(); onClose(); } }}>
      <div className="stg-h"><h2 id="jp-panel-h" tabIndex={-1} ref={head}>{title}</h2><button type="button" className="stg-act quiet" onClick={onClose}>أغلق</button></div>
      {note && <p className="stg-m">{note}</p>}
      {children}
    </section>
  );
}

// الدفعات القائمة كلها: من يصله التعديل فورًا أولًا، ثم المثبتة بنسختها
function Audience({ a }) {
  const rows = [...a.immediate, ...a.pinned];
  if (!rows.length) return <p className="stg-m">لا دفعة قائمة على هذا البرنامج.</p>;
  return (
    <ul className="stg-rows jp-who">{rows.map((r) => (
      <li key={r.id}>
        <p className="stg-n"><a href={`#/leaders/programs/${encodeURIComponent(r.id)}?view=setup`}>{r.name}</a><small>{audienceRowAr(r, a.latest)}</small></p>
        <p className={r.pinned || !r.members ? 'stg-m' : 'jp-warn'}>{r.members ? peopleAr(r.members) : 'بلا أعضاء بعد'}</p>
      </li>
    ))}</ul>
  );
}

function Guide() {
  const k = JOURNEY_KEY_AR;
  const words = [
    [k.required, 'لا تكتمل المرحلة بدونه. وهو الأصل، فلا يُكتب عند النشاط'], [k.optional, 'لا يمنع اكتمال المرحلة'], [k.auto, 'يحسمه النظام من حال المشارك'],
    ['يُكمل يدويًا', 'يؤكده المشارك أو من يراجعه. وما لا يُكتب عنده شيء يكتمل من مكانه بدليله'], [k.review, 'ينتظر مراجعة بعد أن يسلّمه المشارك'],
    [TRACK_ONLY_AR, 'مرحلة تسير بجانب غيرها ولا تؤخر ما بعدها'], ['الشريط الفاتح أعلى الصفحة', 'مرحلة لا تُشترط لإكمال الرحلة'],
  ];
  return (
    <>
      <dl className="stg-dl">{words.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl>
      <h3>أيقونات «الأنشطة على الزمن»</h3>
      <ul className="jp-kinds">{Object.entries(ACTIVITY_KIND_ICO).map(([kind, ico]) => <li key={kind} data-kind={kind}><Ico name={ico} />{ACTIVITY_KIND_AR[kind]}</li>)}</ul>
      <p className="stg-m">في التحرير: <span lang="en">Alt</span> مع السهم الأعلى أو الأسفل ينقل المرحلة أو النشاط الذي عليه التركيز.</p>
    </>
  );
}

// المنشور الآن: آخر نسخة وتاريخها، وما ينتظر النشر، والدفعات الباقية على نسخة أقدم
function Published({ data, prog, onRetry, onPublish }) {
  const pub = prog ? publishLine(prog, data.cohorts, fmtDate) : null;
  return (
    <section aria-labelledby="jp-pub-h">
      <h2 id="jp-pub-h">المنشور الآن</h2>
      {!data ? <p className="stg-m" role="status">نقرأ النسخة</p> : !data.success ? <LoadError message={data.message} onRetry={onRetry} /> : !pub ? <p className="stg-m">البرنامج ليس في قائمة البرامج.</p> : (
        <>
          <p className="jp-val">{pub.title}</p>
          {pub.text && <p className="stg-m">{pub.text}</p>}
          {pub.note && <p className={pub.state === 'archived' ? 'stg-m' : 'jp-warn'}>{pub.note}</p>}
          {pub.older > 0 && <p className="stg-m">{pub.older_ar}</p>}
          {onPublish && (pub.state === 'draft' || pub.state === 'no_version') && <button type="button" className="stg-act" aria-label={`إلى النشر: «${prog.name}» في «البرامج والدفعات»`} onClick={onPublish}>إلى النشر</button>}
        </>
      )}
    </section>
  );
}

export function Journey({ catalog, reload, canWrite, onProgram, onPatch }) {
  const [edit, editor] = useEditor(reload);
  const { toast, confirm } = useUI();
  const pid = catalog.program_id;
  const [mode, setModeRaw] = useState(() => journeyModeOf(readQuery(), canWrite));
  const build = canWrite && mode === 'build';
  // الزر الذي ضُغط يختفي ويحل محله مقابله، فينتقل التركيز إليه بدل أن يضيع
  const swapped = useRef(false);
  const setMode = (m) => { swapped.current = true; setModeRaw(m); writeQuery(withMode(readQuery(), m)); };
  useEffect(() => { if (!canWrite && mode === 'build') setModeRaw('view'); }, [canWrite, mode]);
  useEffect(() => {
    if (!swapped.current) return;
    swapped.current = false;
    document.querySelector(`.jp-scene [data-mode="${build ? 'view' : 'build'}"]`)?.focus({ preventScroll: true });
  }, [build]);
  // إعلان النقل والإخفاء وتبديل الوضع (aria-live)
  const [said, setSaid] = useState('');
  // حال النسخة والدفعات تُقرأ بعد كل حفظ أيضًا: التعديل يجعل المحفوظ مسودة، فلا تبقى الجملة على ما قبله
  const [pdata, setPdata] = useState(null);
  const asked = useRef(0);
  const loadPrograms = useCallback(async () => {
    const n = ++asked.current;
    const r = await L('admin.programs');
    if (n === asked.current) setPdata((was) => (r.success || !was?.success ? r : was));
  }, []);
  useEffect(() => { loadPrograms(); }, [loadPrograms, catalog]);
  // زر الإعادة يزول بعد القراءة، فينتقل التركيز إلى الفعل الذي حل محله
  const retry = async () => {
    setPdata(null);
    await loadPrograms();
    setTimeout(() => { if (typeof document !== 'undefined' && document.activeElement === document.body) document.querySelector('.jp-scene .stg-acts :is(button, a)')?.focus({ preventScroll: true }); }, 0);
  };
  // تحصين (نقطة التحقق 2026-11-27): رد ناجح بلا journey_stages أو stage_requirements يُعرض رحلة فارغة بدل الانهيار
  const stagesIn = Array.isArray(catalog.journey_stages) ? catalog.journey_stages : NONE;
  // برنامج بالسبرنتات تُبنى رحلته من لوحتها
  const sprintsOn = stagesIn.some((s) => s.active !== false && s.rules?.sprint);
  const stages = useMemo(() => [...stagesIn].sort((a, b) => a.sort - b.sort), [stagesIn]);
  const reqs = Array.isArray(catalog.stage_requirements) ? catalog.stage_requirements : NONE;
  // المعالم المخالفة للافتراض تُذكر عند مرحلتها (طي المعالم، 4.2 البند 2)
  const [msList, setMsList] = useState(NONE);
  const msOdd = useMemo(() => new Set(foldMilestones(msList, stages).shown.filter((m) => m.active !== false && m.stage_key).map((m) => m.stage_key)), [msList, stages]);
  const board = useMemo(() => journeyBoard(stagesIn), [stagesIn]);
  const rule = useMemo(() => journeyRule(stages, reqs), [stages, reqs]);
  useSpot(catalog);
  // سياق واحد (journeyCtx): مدة القياس من رد admin.catalog (baselineMinutes على الخادم)، لا قيمة ثابتة هنا
  const ctxOf = (s) => journeyCtx({ reqs, readyMin: READY_MIN, assessmentMinutes: catalog.assessment_minutes }, s);
  const shown = (t, s) => <JourneyText text={renderJourneyText(t, ctxOf(s))} />;
  const plain = (t, s) => String(renderJourneyText(t, ctxOf(s)) ?? '');
  // الخط الزمني لا يعرف مدة القياس، فيُملأ رمزها في وصف المدة قبل أن يصله
  const timeline = useMemo(() => journeyTimeline({
    stages: stagesIn.map((s) => (s.duration_label ? { ...s, duration_label: renderJourneyText(s.duration_label, { ...ctxOf(s), neutral: true }) } : s)), requirements: reqs,
  }, { title: 'رحلة البرنامج' }), [stagesIn, reqs, catalog.assessment_minutes]); // eslint-disable-line
  const issues = journeyCoherence(stages, reqs, { readyMin: READY_MIN, assessmentMinutes: catalog.assessment_minutes });
  const owned = issuesByOwner(issues);
  const [open, setOpen] = useState(() => new Set());   // المراحل المفتوح شرحها في العرض
  const [panel, setPanel] = useState(null);            // time | who | key | issues

  const togglePanel = (k) => setPanel((p) => (p === k ? null : k));
  const closePanel = () => {
    const from = document.querySelector(`[data-panel="${panel}"]`);
    setPanel(null);
    // رابط الرأس على الهاتف داخل قائمة مطوية لا يقبل التركيز، فيعود إلى زرها
    from?.focus();
    if (document.activeElement !== from) document.querySelector('.jp-scene .stg-more')?.focus();
  };
  const goto = (el, block = 'center') => { if (!el) return; smooth(el, block); (el.querySelector('button') || el).focus?.({ preventScroll: true }); };
  const openReq = (a) => goto(document.getElementById(`jreq-${a.requirement_id}`));
  const rowEl = (key) => [...document.querySelectorAll('[data-mt-row]')].find((e) => e.dataset.mtRow === key);
  const toStage = (key) => {
    const el = rowEl(key);
    if (!el) return;
    smooth(el, 'start');
    el.focus?.({ preventScroll: true });
    // فتح من المشهد: في وضع التحرير تُفتح لوحة المرحلة أيضًا
    const s = build && stages.find((x) => x.key === key);
    if (s) editStage(s);
  };
  // ملاحظة الاتساق: الرابط ينقل إلى نشاطها (برمزه) أو إلى مرحلتها، ويضع التركيز فيها
  const toIssue = (x) => {
    const r = x.req && reqs.find((q) => q.code === x.req);
    goto(r ? document.getElementById(`jreq-${r.id}`) : rowEl(x.stage));
  };
  // «إلى النشر» يفتح «البرامج والدفعات» على بطاقة هذا البرنامج (data-program)
  const toPublish = () => {
    navigate({ ctx: 'leaders', tab: 'programs' });
    const spot = (n) => {
      if (typeof document === 'undefined') return;   // زالت الصفحة قبل المحاولة المؤجلة
      const el = [...document.querySelectorAll('[data-program]')].find((x) => x.dataset.program === pid);
      if (el) { el.scrollIntoView({ block: 'start' }); el.setAttribute('tabindex', '-1'); el.focus({ preventScroll: true }); } else if (n) setTimeout(() => spot(n - 1), 150);
    };
    setTimeout(() => spot(20), 0);
  };

  // ── التحرير: اللوحات وقائمة «⋯» والنقل ──
  // نشاط جديد (المرحلة 22، 4.4): النوع أولًا بأسمائه، ثم لوحة النشاط بالاسم وإلزامي أو اختياري، والرمز مقترح في «متقدم»
  const reqDetails = (stageKey, kind) => ({
    title: `${ACTIVITY_AR} جديد`, panel: true, groups: reqPanelGroups(),
    fields: reqPanelFields(reqFields(stages, catalog.learning_models || [], catalog.lab_links || [])),
    values: reqToForm({ stage_key: stageKey, kind, required: true, active: true, code: suggestCode(kind, reqs), config: { ...(KIND_DEFAULT_CONFIG[kind] || {}) } }),
    onSave: (v) => save('stage_requirements', { program_id: pid, sort: reqs.filter((x) => x.stage_key === v.stage_key).length + 1 })(formToReq(v)),
  });
  const newReq = (stageKey, kind = null) => edit(kind ? reqDetails(stageKey, kind) : {
    title: `نوع ال${ACTIVITY_AR} الجديد`, panel: true, fields: [kindChoiceField()], values: {}, saveLabel: 'التالي',
    onSave: async (v) => ({ success: true, nextForm: reqDetails(stageKey, v.kind) }),
  });
  // الروابط المباشرة: ‎?stage=<المفتاح>‎ من صفحة المسار، و‎?req=<id>‎ و‎?add=workshop‎ من «الحضور والجلسات» (attendance-groups.js).
  // الإضافة نموذج النشاط نفسه بنوع الجلسات الجماعية، ويُحفظ بالمسار نفسه، فلا نسخة ثانية للنشاط
  useEffect(() => {
    const q = new URLSearchParams(readQuery());
    const add = q.get('add'), req = q.get('req'), stage = q.get('stage');
    if (!add && !req && !stage) return;
    writeQuery(withMode('', mode));
    if (stage) { setTimeout(() => toStage(stage), 0); return; }
    if (req) { setTimeout(() => openReq({ requirement_id: req }), 0); return; }
    const first = stages.find((s) => s.active) || stages[0];
    if (add === 'workshop' && canWrite && first) { setMode('build'); newReq(first.key, 'workshop'); }
  }, [pid]); // eslint-disable-line
  // ما يُحرَّر يبقى ظاهرًا بجانب اللوحة
  const beside = (key) => { const el = rowEl(key); if (el) smooth(el, 'center'); };
  const editStage = (s) => {
    beside(s.key);
    edit({ title: `مرحلة: ${s.title_ar}`, panel: true, groups: stagePanelGroups(stageRuleSummary(s, stages)), notes: durationNote,
      fields: stagePanelFields(stageFields(reqs, stages, s.key, catalog.assessment_minutes)), values: stageToForm(s),
      onSave: (v) => save('journey_stages', { key: s.key, program_id: pid })(formToStage(v)) });
  };
  const editReq = (r) => {
    beside(r.id);
    const sys = isSystemCode(r.code);
    edit({ title: `تحرير ${ACTIVITY_AR}`, panel: true, groups: reqPanelGroups(), lead: sys ? `${SYSTEM_CODE_AR}: ${r.code}` : null,
      fields: reqPanelFields(lockReqCode(reqFields(stages, catalog.learning_models || [], catalog.lab_links || []))).map((f) => (sys && f.name === 'code' ? { ...f, label: `الرمز (${SYSTEM_CODE_AR})` } : f)),
      values: reqToForm(r), onSave: (v) => save('stage_requirements', { id: r.id })(formToReq(v)), onDelete: del('stage_requirements', r.id) });
  };
  const newStage = (ph) => edit({
    title: 'مرحلة جديدة', panel: true, fields: newStageFields(), values: { phase: ph, mode: 'required', duration_days: '' }, saveLabel: 'أضف المرحلة',
    onSave: async (v) => {
      const r = await L('admin.stage-create', { program_id: pid, title_ar: v.title_ar, phase: v.phase, mode: v.mode, duration_days: v.duration_days });
      if (r.success) {
        const after = r.next && stages.find((x) => x.key === r.next);
        toast(after ? `أُضيفت آخر محورها، وصارت «${after.title_ar}» بعدها` : 'أُضيفت المرحلة آخر محورها');
      }
      return r;
    },
  });
  const firstStage = () => { if (!build) setMode('build'); newStage(board.phases[0].key); };
  // ما يعود من النقل: صفوف المرحلتين وحدهما تحل محل ما في الكتالوج، بلا إعادة تحميله كله
  const patchStages = (rows, keys) => {
    if (!onPatch) { reload(); return; }
    const touched = new Set(keys);
    onPatch((c) => ({ ...c, stage_requirements: [...(c.stage_requirements || []).filter((x) => !touched.has(x.stage_key)), ...rows] }));
  };
  const moveReqTo = async (r, stageKey, position) => {
    const ids = (key) => reqs.filter((x) => x.stage_key === key && x.id !== r.id).sort((a, b) => a.sort - b.sort).map((x) => x.id);
    const send = (ok) => L('admin.requirement-move', { id: r.id, program_id: pid, stage_key: stageKey, position, expect_stage: r.stage_key, expect_sort: r.sort, target_ids: ids(stageKey), source_ids: ids(r.stage_key), confirm: ok });
    let res = await send(undefined);
    if (!res.success && res.code === 'confirm') {
      if (!(await confirm(`${res.message} انقله؟`, { ok: 'انقله' }))) return { success: false, message: 'لم يُنقل شيء' };
      res = await send(true);
    }
    if (!res.success) {
      // تعارض كتابة من مدير آخر: رسالة لا تُتجاهل ثم إعادة تحميل
      if (res.code === 'conflict') { await confirm(res.message, { ok: 'حدّث الصفحة' }); reload(); }
      return res;
    }
    patchStages(res.rows || [], [res.from, res.to]);
    setSaid(movedAr(res.position, res.stage_title));
    return { ...res, silent: true };
  };
  const moveReq = async (r, dir) => {
    const list = reqs.filter((x) => x.stage_key === r.stage_key).sort((a, b) => a.sort - b.sort);
    const j = list.findIndex((x) => x.id === r.id) + dir;
    if (j < 0 || j >= list.length) return;
    const res = await moveReqTo(r, r.stage_key, j + 1);
    if (!res.success && res.message) toast(res.message, 'error');
  };
  const moveStage = async (s, dir) => {
    const ids = reorderIds(stagesIn, 'journey_stages', s.key, dir);
    if (!ids) return;
    const r = await L('admin.reorder', { entity: 'journey_stages', ids, program_id: pid });
    if (!r.success) { toast(r.message, 'error'); return; }
    setSaid(`«${s.title_ar}» صارت في الموضع ${ids.indexOf(s.key) + 1} من ${ids.length}`);
    keepSpot(typeof window === 'undefined' ? 0 : window.scrollY, s.key, SPOT_SCOPE);
    reload();
  };
  const moveTo = (r) => edit({
    title: `نقل ${ACTIVITY_AR} «${plain(r.title_ar)}»`, panel: true, fields: moveFields(stages), values: { stage_key: r.stage_key, position: '' }, saveLabel: 'انقل',
    onSave: (v) => moveReqTo(r, v.stage_key, v.position == null ? null : v.position),
  });
  // الإخفاء بدل الحذف: active=false عبر admin.save، فيبقى تقدم المشاركين والنسخ المحفوظة
  const toggle = async (entity, base, on, name) => {
    const r = await save(entity, base)({ active: on });
    if (!r.success) { toast(r.message, 'error'); return; }
    setSaid(on ? `أُظهر ${name}` : `أُخفي ${name}، ويبقى تقدم المشاركين محفوظًا`);
    reload();
  };
  const stageMenu = (s) => {
    const i = stages.findIndex((x) => x.key === s.key);
    return [
      { label: 'تحرير', run: () => editStage(s) },
      i > 0 && { label: 'أعلى', run: () => moveStage(s, -1) },
      i < stages.length - 1 && { label: 'أسفل', run: () => moveStage(s, 1) },
      { label: s.active ? 'إخفاء' : 'إظهار', run: () => toggle('journey_stages', { key: s.key, program_id: pid }, !s.active, `المرحلة «${s.title_ar}»`) },
    ];
  };
  const reqMenu = (r, i, n) => [
    { label: 'تحرير', run: () => editReq(r) },
    i > 0 && { label: 'أعلى', run: () => moveReq(r, -1) },
    i < n - 1 && { label: 'أسفل', run: () => moveReq(r, 1) },
    { label: 'نقل إلى…', run: () => moveTo(r) },
    { label: r.active ? 'إخفاء' : 'إظهار', run: () => toggle('stage_requirements', { id: r.id }, !r.active, `${ACTIVITY_AR} «${plain(r.title_ar)}»`) },
  ];

  // ── الرسم ──
  const flags = (list) => (list || []).map((x) => <small key={x.msg} title={x.msg} className={x.level === 'error' ? 'stg-late' : 'jp-warn'}>{issueShortAr(x.msg)}</small>);
  // في التحرير اسم النشاط يفتح لوحته، وفي العرض نص. الرمز التقني في title ولوحة التحرير وحدهما
  const activity = (r, i, n) => (
    <KeyRow key={r.id} rowId={r.id} id={`jreq-${r.id}`} tabIndex={-1} title={r.code} className={r.active ? '' : 'is-off'}>{(keys) => {
      keys.current = build ? (dir) => moveReq(r, dir) : null;   // الصف يبقى بعد «أنهِ التحرير»، فلا يبقى معه النقل
      const Tag = build ? 'button' : 'div';
      return (
        <>
          <Tag {...(build ? { type: 'button', onClick: () => editReq(r) } : {})} className="jp-act">
            <b>{shown(r.title_ar)}</b>
            <small><Parts of={[activityLineAr(r), !r.active && 'مخفي']} /></small>
            {r.dimension && <small><Parts of={[DIM[r.dimension], r.level && LVL[r.level]]} /></small>}
            {r.needs_review && <small className="jp-warn">{JOURNEY_KEY_AR.review}</small>}
            {r.active && flags(owned.reqs.get(r.code))}
          </Tag>
          {build && <MoreMenu label={`إجراءات ${ACTIVITY_AR} «${plain(r.title_ar)}»`} items={reqMenu(r, i, n)} />}
        </>
      );
    }}</KeyRow>
  );
  const stageItem = (s) => {
    const list = reqs.filter((r) => r.stage_key === s.key).sort((a, b) => a.sort - b.sort);
    const name = shown(s.title_ar, s);
    const odd = rule.odd.has(s.key);
    const more = !odd || !!s.description_ar;   // ما يُفتح باسم المرحلة في العرض: وصفها، وقاعدتها إن لم تُكتب تحته
    const isOpen = open.has(s.key);
    const flip = () => setOpen((o) => { const n = new Set(o); if (!n.delete(s.key)) n.add(s.key); return n; });
    return (
      <KeyRow as="section" key={s.key} rowId={s.key} tabIndex={-1} aria-labelledby={`j-st-${s.key}`} className={`jp-item${s.sort > 9 ? ' is-two' : ''}${s.active ? '' : ' is-off'}`}>{(keys) => {
        keys.current = build ? (dir) => moveStage(s, dir) : null;
        return (
          <>
            <div className="jp-head">
              <b>{s.sort}</b>
              <div>
                <h3 id={`j-st-${s.key}`}>{build ? <button type="button" onClick={() => editStage(s)}>{name}</button>
                  : more ? <button type="button" aria-expanded={isOpen} onClick={flip}>{name}<Icon name="chevron" /></button> : name}</h3>
                <small><Parts of={[s.duration_label ? shown(s.duration_label, s) : stageDaysAr(s.duration_days), s.mode && MODE[s.mode], !s.active && 'مخفية', stageRules(s).lane === 'track' && TRACK_ONLY_AR, msOdd.has(s.key) && 'مَعلم مخصص']} /></small>
              </div>
              {build && <MoreMenu label={`إجراءات المرحلة «${plain(s.title_ar, s)}»`} items={stageMenu(s)} />}
            </div>
            <div className="jp-body">
              {(odd || (isOpen && !build)) && <p className="stg-m">{ruleAr(s, stages)}</p>}
              {isOpen && !build && s.description_ar && <p className="stg-m">{shown(s.description_ar, s)}</p>}
              {s.active && flags(owned.stages.get(s.key))}
              {list.length > 0 ? <ul>{list.map((r, i) => activity(r, i, list.length))}</ul> : <p className="stg-m">لا نشاط فيها</p>}
              {build && <button type="button" className="stg-act" aria-label={`أضف نشاطًا إلى «${plain(s.title_ar, s)}»`} onClick={() => newReq(s.key)}>أضف نشاطًا</button>}
            </div>
          </>
        );
      }}</KeyRow>
    );
  };

  const fail = !!pdata && !pdata.success;
  const prog = pdata?.success ? (pdata.programs || []).find((p) => p.id === pid) : null;
  const pub = prog ? publishLine(prog, pdata.cohorts, fmtDate) : null;
  const audience = pdata?.success ? journeyAudience(pid, pdata.programs, pdata.cohorts) : null;
  const scene = !stages.length ? { say: 'الرحلة بلا مراحل بعد', sub: canWrite ? 'ابدأ بأول مرحلة، ثم أضف أنشطتها.' : '', pin: [] }
    : fail ? { say: 'تعذّرت قراءة من يصله التعديل', sub: canWrite ? 'المراحل أدناه كما هي، وأعد القراءة قبل أن تعدّل.' : 'المراحل أدناه كما هي.', pin: [] }
      : audience ? journeySceneAr(audience, { state: pub?.state, build, mine: canWrite }) : { say: 'نقرأ من يصله التعديل', sub: '', pin: [] };
  const pin = canWrite && scene.pin.length > 0;
  const phases = board.phases.filter((p) => !p.orphan && (p.stages.length || build));
  const orphan = board.phases.find((p) => p.orphan && p.stages.length);
  const go = (m, label, gold) => <button type="button" className={gold ? 'stg-go' : 'stg-go2'} data-mode={m} onClick={() => { setMode(m); setSaid(m === 'build' ? 'بدأ التحرير' : 'انتهى التحرير'); }}>{label}</button>;
  const publishNow = build && pub?.state === 'draft';
  const head = !canWrite ? [] : !stages.length && !build ? [<button key="a" type="button" className="stg-go" onClick={firstStage}>أضف أول مرحلة</button>]
    // من يصله التعديل مجهول: إعادة القراءة قبل التحرير
    : fail ? [<button key="r" type="button" className="stg-go" onClick={retry}>أعد القراءة</button>, build ? go('view', 'أنهِ التحرير') : go('build', 'حرّر الرحلة')]
    : !build ? [go('build', 'حرّر الرحلة', true)]
      : publishNow ? [<button key="p" type="button" className="stg-go" aria-label={`إلى النشر: «${prog.name}» في «البرامج والدفعات»`} onClick={toPublish}>إلى النشر</button>, go('view', 'أنهِ التحرير')]
        : [go('view', 'أنهِ التحرير', true)];
  const board_ = sprintsOn && <a key="b" className={build || fail ? '' : 'stg-go2'} href={`#/leaders/programs/board/${encodeURIComponent(pid)}`}>لوحة السبرنتات</a>;
  const link = (k, label) => <button type="button" data-panel={k} aria-expanded={panel === k} onClick={() => togglePanel(k)}>{label}</button>;
  return (
    <>
      <Stage className="jp-scene" title="الرحلة والمتطلبات" busy={!pdata && stages.length > 0} linksClose say={<>{scene.say}</>}
        nav={<div className="jp-nav"><button type="button" className="stg-back" onClick={() => navigate({ ctx: 'leaders', tab: 'programs' })}><Icon name="back" />البرامج والدفعات</button>
          <ProgramPicker current={pid} onProgram={onProgram} programs={pdata?.success ? pdata.programs : null} /></div>}
        links={<>{(build || fail) && board_}{!timeline.empty && link('time', 'الأنشطة على الزمن')}{link('who', 'من يصله التعديل')}{link('key', 'معنى الرموز')}</>}
        sub={(scene.sub || pin) && <>{scene.sub}{pin && <> <a href={scene.pin.length === 1 ? `#/leaders/programs/${encodeURIComponent(scene.pin[0].id)}?view=setup` : '#/leaders/programs'}>{scene.pin.length === 2 ? 'ثبّتهما أولًا' : 'ثبّتها أولًا'}</a></>}</>}
        act={head[0]} act2={<>{head[1]}{fail && !head.length ? <button type="button" className="stg-go2" onClick={retry}>أعد القراءة</button> : !build && !fail && board_}</>}
        fig={timeline.empty ? null : <JourneyDays model={timeline} onStage={toStage} />} />
      <p className="sr-only" aria-live="polite" data-testid="j-said">{said}</p>
      <StagePage className={`jp-pg${build ? ' is-build' : ''}`}>
        {panel === 'time' && <Panel title="الأنشطة على الزمن" onClose={closePanel}><JourneyTimeline key={pid} id="jt-program" model={timeline} onOpen={openReq} openLabel={() => 'افتحه في القائمة'} pop /></Panel>}
        {panel === 'who' && <Panel title="من يصله التعديل" note={VERSION_FLOW_AR.draft} onClose={closePanel}>
          {audience ? <Audience a={audience} /> : fail ? <LoadError message={pdata.message} onRetry={retry} /> : <p className="stg-m" role="status">نقرأ الدفعات</p>}
        </Panel>}
        {panel === 'key' && <Panel title="معنى الرموز" onClose={closePanel}><Guide /></Panel>}
        {stages.length > 0 && (
          <div className="jp-lead">
            <h2>{journeyLeadAr(timeline)}</h2>
            {rule.text && <p className="stg-m">{rule.text}</p>}
            {issues.length > 0 && <button type="button" className={`stg-act jp-issues-btn${issues.some((x) => x.level === 'error') ? ' is-bad' : ''}`} data-panel="issues" aria-expanded={panel === 'issues'} onClick={() => togglePanel('issues')}>{issuesAr(issues.length)}</button>}
          </div>
        )}
        {panel === 'issues' && issues.length > 0 && (
          <Panel title="ملاحظات الرحلة" onClose={closePanel}>
            <ul className="jp-issues">{issues.map((x, i) => (
              <li key={i}><span className={x.level === 'error' ? 'stg-late' : 'jp-warn'}>{JOURNEY_ISSUE_AR[x.level === 'error' ? 'error' : 'warn']}</span>
                {x.req || x.stage ? <button type="button" title={x.token || undefined} onClick={() => toIssue(x)}>{x.msg}</button> : <span title={x.token || undefined}>{x.msg}</span>}</li>
            ))}</ul>
          </Panel>
        )}
        {phases.length > 0 && (
          <div className="jp-cols" style={{ '--cols': axisCols(phases) }}>
            {phases.map(({ key: ph, title: phl, stages: list }) => (
              <section key={ph} className="jp-axis" aria-labelledby={`j-axis-${ph}`}>
                <h2 id={`j-axis-${ph}`}>{phl}</h2>
                <div className="jp-list">{list.map(stageItem)}</div>
                {build && <button type="button" className="stg-act quiet" data-add-stage={ph} aria-label={`أضف مرحلة إلى محور ${phl}`} onClick={() => newStage(ph)}>أضف مرحلة</button>}
              </section>
            ))}
          </div>
        )}
        {orphan && (
          <section className="jp-service" aria-labelledby={`j-axis-${orphan.key}`}>
            <h2 id={`j-axis-${orphan.key}`}>{orphan.title}</h2>
            <p className="jp-warn" role="note">{NO_AXIS_NOTE_AR}</p>
            <div className="jp-list">{orphan.stages.map(stageItem)}</div>
          </section>
        )}
        {board.services.length > 0 && (
          <section className="jp-service" aria-labelledby="j-service-h">
            <h2 id="j-service-h">{PARALLEL_SERVICE_AR}</h2>
            <p className="stg-m">{PARALLEL_SERVICE_NOTE_AR}</p>
            <div className="jp-list">{board.services.map(stageItem)}</div>
          </section>
        )}
        <div className="jp-foot">
          <ProgramMilestones pid={pid} stages={stages} canWrite={build} onList={setMsList} onSaved={loadPrograms} />
          <Published data={pdata} prog={prog} onRetry={retry} onPublish={canWrite && !publishNow ? toPublish : null} />
        </div>
      </StagePage>
      {editor}
    </>
  );
}
