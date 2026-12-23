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
import { currentStages, handedIn, STAGE_GRACE_DAYS, stageNow } from './journey-map.js';
import { addDays, daysBetween } from './milestones.js';
import { stagePhase, stageRules } from './journey.js';
import { cohortPlan, participantWindows, personalCohort, planOff, planSchedule } from './stage-windows.js';
import { isSprint, sprintRule } from './sprint.js';
import { effectiveDue } from './due-extensions.js';
import { journeyProgress } from './logic.js';
import { countedProgress } from './optional.js';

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

/** بنود السبرنت لا تخرج للجهة: يبقى تاريخ ما اكتمل وحده، ومنه «منذ متى» في الخريطة */
const stamps = (s) => (s?.items || []).filter((x) => x.status === 'done' && x.completed_at).map((x) => ({ status: 'done', completed_at: x.completed_at }));

/**
 * رحلة المشارك بمحطات الجهة. journey بالشكل الذي تقرؤه journeyMap وstageNow، وrows ما يعرضه ملفه، وstage موضعه، وprogress نسبته
 * من المشترك وحده. null لبرنامج بلا سبرنتات.
 * @param {any} j ناتج journeyFor (وفيه plan_stages مراحل البرنامج كلها) @param {{ joined?: string | null, today?: any }} [o]
 */
export function orgView(j, { joined = null, today = new Date() } = {}) {
  const cohort = j?.def?.cohort || null;
  const org = orgStages(j?.plan_stages || [], cohort);
  if (!org) return null;
  const t = isoDay(today), now = new Date(today);
  const mine = personalCohort(cohort || {}, joined);
  const windows = orgPlan(org, cohort)(org.stages, mine).windows;
  const real = new Map((j.journey || []).map((s) => [s.key, s]));
  const began = (k) => (windows[k]?.from ? windows[k].from <= t : null);
  const cur = currentStages(j.journey || [], now).stage;
  const orderOf = new Map(org.full.map((s, i) => [s.key, i]));

  // الموضع: الخاص وما بعده يصيران محطة واحدة حتى يحل موعد ما بعدها
  let at = cur ? cur.key : null;
  for (const r of org.runs) {
    const next = r.next?.key || null;
    const inRun = r.own.some((s) => s.key === at);
    // آخر مشترك قبلها سلّم ما عليه وقد فُتحت المحطة: يدخلها كمن فُتح له سبرنت خاص، ولو بقيت مراجعة مستشاره
    const before = org.full[(orderOf.get(r.own[0].key) ?? 0) - 1];
    const handed = !!before && at === before.key && isSprint(before) && began(r.key) === true && !!real.get(before.key) && handedIn(real.get(before.key), now);
    if (!inRun && !handed && !(next && at === next)) continue;
    at = next && began(next) === true ? next : r.key;
  }
  const pos = at ? org.stages.findIndex((s) => s.key === at) : -1;
  const runOf = new Map(org.runs.map((r) => [r.key, r]));
  const nexts = new Map(org.runs.filter((r) => r.next).map((r) => [r.next.key, r]));

  const journey = org.stages.map((s, i) => {
    const mineStage = real.get(s.key) || null;
    if (!isSprint(s) && !runOf.has(s.key) && !nexts.has(s.key)) return mineStage;
    const past = pos < 0 || i < pos;
    const open = i === pos && (runOf.has(s.key) || nexts.has(s.key) ? began(s.key) !== false : mineStage?.status !== 'locked');
    const items = runOf.has(s.key)
      // من دخل ما بعدها دخله يوم بدأ للجميع
      ? (() => { const n = runOf.get(s.key)?.next; const from = n && at === n.key ? windows[n.key]?.from : null; return from ? [{ status: 'done', completed_at: `${from}T00:00:00.000Z` }] : []; })()
      : stamps(mineStage);
    return {
      key: s.key, title_ar: s.title_ar, phase: s.phase, sort: s.sort, rules: isSprint(s) ? { sprint: { ...s.rules.sprint } } : {},
      stage_mode: 'required', status: past ? 'done' : open ? 'active' : 'locked', lock_reason: null, items, step: true,
      ...(windows[s.key] ? { window: windows[s.key] } : {}), ...(mineStage?.due_ext ? { due_ext: mineStage.due_ext } : {}),
    };
  }).filter(Boolean);

  const rows = journey.map((s) => {
    if (!s.step) return s;
    const i = org.stages.findIndex((x) => x.key === s.key);
    const to = s.window?.to ? effectiveDue(s.window.to, s.due_ext || null) : null;
    const state = s.status === 'done' ? (runOf.has(s.key) && at === runOf.get(s.key)?.next?.key ? 'past' : 'done')
      : i !== pos ? 'next' : to && t > addDays(to, STAGE_GRACE_DAYS) ? 'late' : s.status === 'locked' ? 'next' : 'current';
    return { ...s, state };
  });
  const now_ = stageNow(journey);
  return { journey, rows, now: now_, stage: now_.stage, progress: orgProgress(j.journey || [], org), attended: (j.journey || []).filter((s) => !own(s)), hidden: new Set(org.full.filter((s) => own(s)).map((s) => s.key)), steps: new Set(journey.filter((s) => s.step).map((s) => s.key)) };
}

/** نسبة الإنجاز من المراحل المشتركة وبنودها الأصلية: السبرنت الخاص وما انطوى في المشترك لا يرفعانها ولا يخفضانها */
function orgProgress(journey, org) {
  const have = new Map(journey.map((s) => [s.key, s]));
  const list = org.stages.filter((s) => !s.work).map((s) => {
    const m = have.get(s.key);
    if (!isSprint(s)) return m || null;
    // سبرنت مشترك خرج من رحلته بقرار مستشاره يُعد بما عند غيره، فلا يكشف غيابه من النسبة
    if (!m) return { key: s.key, status: 'done' };
    if (m.status === 'done') return m;
    const n = countedProgress((m.items || []).filter((x) => !x.folded_from));
    return { ...m, status: m.status === 'active' && n.total && n.done === n.total ? 'done' : m.status, done: n.done, total: n.total };
  }).filter(Boolean);
  return journeyProgress(list);
}

/** ما يُسقط من سجل الرحلة عند الجهة: مراجعات بنود السبرنتات ويوم الختام والتدخل فيها وتمديدها، فأسماؤها وعددها يكشفان المستوى
 * @param {any} j @param {any} view ناتج orgView @returns {{ req: (r: any) => boolean, stage: (key: any) => boolean } | null} */
export function orgMute(j, view) {
  if (!view) return null;
  const out = new Set([...view.steps, ...view.hidden]);
  const shown = new Set((j?.journey || []).filter((s) => !out.has(s.key)).flatMap((s) => (s.items || []).map((x) => String(x.id))));
  return { req: (r) => !shown.has(String(r?.requirement_id)), stage: (key) => out.has(key) };
}

/** خريطة الجهة لدفعة: المراحل بمحطاتها، ومخطط تواريخها. بلا سبرنتات: المراحل كما هي بلا مخطط @param {any[]} all @param {any} cohort */
export function orgMap(all, cohort) {
  const org = orgStages(all, cohort);
  return org ? { stages: org.stages, planner: orgPlan(org, cohort) } : { stages: (all || []).filter((s) => s.active !== false).sort(bySort), planner: null };
}
