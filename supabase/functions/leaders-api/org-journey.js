// ════════════════════════════════════════════════════════════════
// رحلة الموظف كما تراها جهته في برنامج السبرنتات (تصور 2026-12-23، الدفعة أ): المصدر الواحد للوحة والخريطة وصفحة الموظف والسجل
// والتصدير والتذكير والمعاينة
// ════════════════════════════════════════════════════════════════
// عدد سبرنتات الموظف من مستواه، والمستوى لا يخرج للجهة إلا بصلاحيته. فلا يكفي إخفاء اسم السبرنت الخاص: عدد البنود، وموضع من أنهى
// المشترك وينتظر الختام، والتأخر، والنسبة، والحضور، كلها تكشفه. القاعدة هنا: صاحب ثلاثة سبرنتات وصاحب خمسة إن أنجزا المشترك نفسه
// خرج عنهما الشيء نفسه.
//   السبرنت المشترك   باسمه وموعده وحالة واحدة، بلا بنود ولا أعداد
//   الخاصة المتتالية  محطة واحدة باسم عام («العمل على المبادرات»)، فيها من يعمل على سبرنت خاص ومن أنهى المشترك وينتظر ما بعده
//   ما بعدها          يُدخل بتاريخه للجميع معًا، وبلا تاريخ لا يُسمى موضعًا حتى يكتمل
// خالص بلا قاعدة. برنامج بلا سبرنتات: orgView يعيد null، فيبقى كل مستدعٍ على ما كان.
import { currentStages, groupAt, handedIn, lastDayOf, stageEntry, stageNow } from './journey-map.js';
import { addDays, daysBetween } from './milestones.js';
import { stagePhase, stageRules } from './journey.js';
import { cohortPlan, participantWindows, personalCohort, planOff, planSchedule } from './stage-windows.js';
import { isSprint, sprintRule } from './sprint.js';
import { riyadhDay } from './labels.js';
import { journeyProgress } from './logic.js';
import { countedItems } from './optional.js';

export const ORG_WORK_TITLE = 'العمل على المبادرات';
export const ORG_WORK_KEY = 'org-work';
const bySort = (a, b) => (a.sort ?? 0) - (b.sort ?? 0);
const own = (s) => isSprint(s) && !!sprintRule(s)?.for;
const side = (s) => ['track', 'service'].includes(s.lane || stageRules(s).lane || '');
const isoDay = (d) => new Date(d).toISOString().slice(0, 10);

/** مراحل البرنامج كما تُسمّى للجهة: كل سبرنتات خاصة متتالية محطة واحدة، وruns ما في كل محطة وما يليها. بلا سبرنتات: null
 * @param {any[]} all مراحل البرنامج كلها @param {any} [cohort] الموقوف في خطتها خارج العد
 * @returns {{ stages: any[], runs: { key: string, own: any[], next: any | null }[], full: any[] } | null} */
export function orgStages(all, cohort = null) {
  const sched = planSchedule(cohort || {});
  const full = (all || []).filter((s) => s.active !== false && !planOff(sched[s.key])).sort(bySort);
  if (!full.some(isSprint)) return null;
  const stages = [], runs = [];
  let run = null;
  for (const s of full) {
    if (own(s)) {
      if (!run) {
        run = { key: runs.length ? `${ORG_WORK_KEY}-${runs.length + 1}` : ORG_WORK_KEY, own: [], next: null };
        runs.push(run);
        stages.push({ key: run.key, title_ar: ORG_WORK_TITLE, phase: stagePhase(s), sort: s.sort, rules: {}, active: true, work: true });
      }
      run.own.push(s);
      continue;
    }
    if (run && !side(s)) { run.next = s; run = null; }
    stages.push(s);
  }
  return { stages, runs, full };
}

/** خطة الدفعة بمحطات الجهة: التواريخ والمدد من البرنامج كله، ثم تُجمع الخاصة، فلا يقصّر إخفاء سبرنت موعد ما بعده
 * @param {NonNullable<ReturnType<typeof orgStages>>} org @param {any} cohort */
export const orgPlan = (org, cohort) => (/** @type {any} */ _stages, /** @type {any} */ mine = cohort) => {
  const plan = cohortPlan(org.full, mine || {});
  const windows = { ...(mine?.starts_on && !mine?.is_default ? participantWindows(org.full, cohort || {}, mine) : plan.windows) };
  const byKey = { ...plan.byKey };
  for (const r of org.runs) {
    const wins = r.own.map((s) => windows[s.key]).filter((w) => w?.from);
    const next = r.next ? windows[r.next.key] : null;
    const days = r.own.reduce((n, s) => n + (byKey[s.key]?.days || 0), 0);
    if (wins.length) {
      const from = wins.map((w) => w.from).sort()[0];
      const last = wins.map((w) => w.to).sort().at(-1);
      // المحطة مفتوحة حتى يبدأ ما بعدها، فمن أنهى المشترك وينتظر لا يُحسب متأخرًا
      const eve = next?.from ? addDays(next.from, -1) : last;
      const to = eve > last ? eve : last;
      windows[r.key] = { from, to };
      byKey[r.key] = { key: r.key, days: daysBetween(from, to) + 1, source: 'program', from, to };
    } else {
      // بلا تواريخ يُقاس من يعمل فيها ومن ينتظر ما بعدها بمدة واحدة تجمعهما
      byKey[r.key] = { key: r.key, days: days + (r.next ? byKey[r.next.key]?.days || 0 : 0), source: 'program', from: null, to: null };
    }
    for (const s of r.own) { delete windows[s.key]; delete byKey[s.key]; }
  }
  return { ...plan, windows, byKey };
};

/** بنود السبرنت لا تخرج للجهة: يبقى تاريخ ما اكتمل وحده، ومنه «منذ متى» في الخريطة. وما انطوى فيه من سبرنت خاص ليس منه */
const shared = (s) => (s?.items || []).filter((x) => !x.folded_from);
const stamps = (s) => shared(s).filter((x) => x.status === 'done' && x.completed_at).map((x) => ({ status: 'done', completed_at: x.completed_at }));
/** عمل المشارك في سبرنت مشترك بما يشترك فيه الجميع وحده: done أنجزه، handed سلّمه وينتظر غيره، open بيده @returns {'done'|'handed'|'open'} */
function workOf(m, now) {
  // سبرنت خرج من رحلته بقرار مستشاره لا يوقفه عند الجهة ولا يُذكر غيابه
  if (!m || m.status === 'done') return 'done';
  const req = countedItems(shared(m));
  if (!req.length) return 'open';
  return req.every((x) => x.status === 'done') ? 'done' : handedIn({ ...m, status: 'active', items: req }, now) ? 'handed' : 'open';
}

/**
 * رحلة المشارك بمحطات الجهة. journey بالشكل الذي تقرؤه journeyMap وstageNow، وrows ما يعرضه ملفه، وstage موضعه، وprogress نسبته
 * من المشترك وحده. null لبرنامج بلا سبرنتات.
 * الموضع والحالات تُحسب من عمله في المشترك ومن تقويم الدفعة، لا من مواضعه الحقيقية بعد آخر مشترك: كل ما يُقرأ من السبرنت الخاص
 * يفرّق مستوى عن مستوى.
 * @param {any} j ناتج journeyFor (وفيه plan_stages مراحل البرنامج كلها)
 * @param {{ joined?: string | null, today?: any, dates?: any[], created?: string | null }} [o] dates وcreated ليوم الدخول في دفعة بلا تاريخ
 */
export function orgView(j, { joined = null, today = new Date(), dates = [], created = null } = {}) {
  // بلا المراحل كلها لا يُعرف الخاص من المشترك: يُرفض ولا يخرج اسم سبرنت خاص بصمت
  if (j && !Array.isArray(j.plan_stages)) throw new Error('orgView: plan_stages missing');
  const cohort = j?.def?.cohort || null;
  const org = orgStages(j?.plan_stages || [], cohort);
  if (!org) return null;
  // الفتح بيوم الرياض كما في الرحلة (resolveStages)، والتأخر بيوم UTC كما في الخريطة ولقطتها
  const t = isoDay(today), now = new Date(today), day = riyadhDay(now);
  const mine = personalCohort(cohort || {}, joined);
  const plan = orgPlan(org, cohort)(org.stages, mine), windows = plan.windows;
  const real = new Map((j.journey || []).map((s) => [s.key, s]));
  const began = (k) => (windows[k]?.from ? windows[k].from <= day : null);
  const runOf = new Map(org.runs.map((r) => [r.key, r]));
  const firstRun = org.stages.findIndex((s) => runOf.has(s.key));
  // المحطة تنتهي للجميع يوم يبدأ ما بعدها، وبلا تاريخ يوم يكتمل ما بعدها، وإن لم يكن بعدها شيء فبنهاية نافذتها
  const over = (r) => (r.next ? began(r.next.key) ?? real.get(r.next.key)?.status === 'done' : !!windows[r.key]?.to && windows[r.key].to < day);

  // ready: كل ما قبلها أُنجز أو سُلّم. held: فيه ما سُلّم وينتظر غيره
  let ready = true, held = false;
  /** @type {any[]} */
  const normal = [];
  for (const [i, s] of org.stages.entries()) {
    const m = real.get(s.key) || null;
    if (side(s)) { if (m) normal.push(m); continue; }
    const run = runOf.get(s.key);
    if (run) {
      const done = over(run);
      const open = !done && ready && (began(s.key) === true || (began(s.key) === null && !held));
      normal.push({ key: s.key, status: done ? 'done' : open ? 'active' : 'locked', items: [], work: true });
      if (!done) ready = false;
    } else if (isSprint(s)) {
      const w = workOf(m, now);
      normal.push({ key: s.key, sprint: true, status: w === 'done' ? 'done' : m.status, items: countedItems(shared(m)), missing: !m });
      if (w === 'open') ready = false; else if (w === 'handed') held = true;
    } else if (firstRun >= 0 && i > firstRun) {
      if (!m) continue;
      // ما بعد المحطة يُفتح بموضعه وتاريخه، لا بقفل يرفعه إتمام سبرنت خاص. ومن يسير معه في مجموعته يُفتح معه
      const beside = groupAt(org.stages, i).some((g) => normal.some((x) => x.key === g.key && x.status === 'active'));
      const open = (ready || beside) && began(s.key) !== false;
      normal.push({ ...m, lock_reason: null, status: m.status === 'done' ? 'done' : open ? 'active' : 'locked' });
      if (m.status !== 'done' && (m.stage_mode || 'required') === 'required') ready = false;
    } else if (m) {
      normal.push(m);
      if (m.status !== 'done' && (m.stage_mode || 'required') === 'required') ready = false;
    }
  }
  const at = currentStages(normal, now).stage?.key || null;
  const pos = at ? org.stages.findIndex((s) => s.key === at) : org.stages.length;
  const norm = new Map(normal.map((s) => [s.key, s]));
  const nexts = new Map(org.runs.filter((r) => r.next).map((r) => [r.next.key, r]));

  const journey = org.stages.map((s, i) => {
    const m = real.get(s.key) || null, n = norm.get(s.key) || null;
    if (!isSprint(s) && !runOf.has(s.key) && !nexts.has(s.key)) return n && !side(s) && firstRun >= 0 && i > firstRun ? n : m;
    const run = runOf.get(s.key);
    // من دخل ما بعد المحطة دخله يوم بدأ للجميع
    const from = run?.next && at === run.next.key ? windows[at]?.from : null;
    const status = i < pos ? 'done' : i === pos ? (n?.status === 'active' ? 'active' : 'locked') : n?.status === 'done' && !n.missing && !run ? 'done' : 'locked';
    return {
      key: s.key, title_ar: s.title_ar, phase: s.phase, sort: s.sort, rules: isSprint(s) ? { sprint: { ...s.rules.sprint } } : {},
      stage_mode: 'required', status, lock_reason: null, items: run ? (from ? [{ status: 'done', completed_at: `${from}T00:00:00.000Z` }] : []) : stamps(m), step: true,
      ...(windows[s.key] ? { window: windows[s.key] } : {}), ...(m?.due_ext ? { due_ext: m.due_ext } : {}),
    };
  }).filter(Boolean);

  const here = journey.findIndex((s) => s.key === at);
  const entry = here < 0 ? null : stageEntry(journey, here, dates) || created;
  const rows = journey.map((s, i) => {
    if (!s.step) return s;
    const last = i === here ? lastDayOf({ cohort, window: windows[s.key], plan: plan.byKey[s.key], entry: entry || t, ext: s.due_ext }) : null;
    const state = s.status === 'done' ? (runOf.has(s.key) ? 'past' : 'done') : i !== here ? 'next' : last && t > last ? 'late' : s.status === 'locked' ? 'waiting' : 'current';
    return { ...s, state };
  });
  const now_ = stageNow(journey);
  const spot = runOf.has(at) || nexts.has(at);
  return {
    journey, rows, now: now_, stage: now_.stage, progress: orgProgress(j.journey || [], org, journey, now),
    // لا يُذكَّر من الجهة من موضعه المحطة الجامعة أو ما يليها أو سلّم ما عليه: نتيجة التذكير تفرّق من له سبرنت خاص
    wait: spot || norm.get(at)?.sprint === true && workOf(real.get(at), now) !== 'open',
    attended: (j.journey || []).filter((s) => !own(s)), hidden: new Set(org.full.filter((s) => own(s)).map((s) => s.key)), steps: new Set(journey.filter((s) => s.step).map((s) => s.key)),
  };
}

/** نسبة الإنجاز من المراحل المشتركة. السبرنت فيها منجز أو غير منجز: بنود السبرنت المشترك نفسه تختلف بالمستوى، فأي كسر منه يكشفه */
function orgProgress(journey, org, shown, now) {
  const have = new Map(journey.map((s) => [s.key, s])), row = new Map(shown.map((s) => [s.key, s]));
  const list = org.stages.filter((s) => !s.work).map((s) => {
    const m = have.get(s.key), r = row.get(s.key);
    if (isSprint(s)) return { key: s.key, status: (m ? workOf(m, now) : r?.status) === 'done' ? 'done' : 'locked' };
    return m && r && !r.step ? { ...m, status: r.status } : m || null;
  }).filter(Boolean);
  return journeyProgress(list);
}

/** ما يُسقط من سجل الرحلة عند الجهة: مراجعات بنود السبرنتات ويوم الختام والتدخل فيها وتمديدها، فأسماؤها وعددها يكشفان المستوى.
 * يبقى المعروف وحده (قائمة سماح): سبرنت أُوقف في الدفعة أو برنامج سابق لا يُعرض
 * @param {any} j @param {any} view ناتج orgView @returns {{ req: (r: any) => boolean, stage: (key: any) => boolean } | null} */
export function orgMute(j, view) {
  if (!view) return null;
  const out = new Set([...view.steps, ...view.hidden]);
  const open = (j?.journey || []).filter((s) => !out.has(s.key));
  const keys = new Set(open.map((s) => s.key)), shown = new Set(open.flatMap((s) => (s.items || []).map((x) => String(x.id))));
  return { req: (r) => !shown.has(String(r?.requirement_id)), stage: (key) => !!key && !keys.has(key) };
}

/** خريطة الجهة لدفعة: المراحل بمحطاتها، ومخطط تواريخها. بلا سبرنتات: المراحل كما هي بلا مخطط @param {any[]} all @param {any} cohort */
export function orgMap(all, cohort) {
  const org = orgStages(all, cohort);
  return org ? { stages: org.stages, planner: orgPlan(org, cohort) } : { stages: (all || []).filter((s) => s.active !== false).sort(bySort), planner: null };
}
