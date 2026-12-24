// ════════════════════════════════════════════════════════════════
// ما يلزم رحلة السبرنتات من مواعيد: كل يوم حي وكل جلسة توجيه مطلوبة في نسخة الدفعة المثبتة، وهل لها موعد أو طريق حجز
// ════════════════════════════════════════════════════════════════
// منطق خالص بلا قاعدة. رحلة السبرنتات فيها ورشة أو جلسة توجيه في كل سبرنت، فجلسة واحدة في الدفعة لا تعني أن رحلتها مرتبة
// (كان بند «الجلسات» يكتمل بها). النتيجة تُحمل على صف الدفعة (session_plan) فيقرؤها cohortSetup في كل موضع يعرض الجاهزية.
// والبرنامج بلا سبرنتات، والدفعة بصيغة الكتاب، وغير المثبتة على نسخة: بلا خطة (null)، فقاعدتها كما كانت (sessionsFor).
// من يتلقى كل بند وكم جلسة يلزمه: من رحلة العضو نفسه (personalSprints)، كما يراها، فلا قاعدة ثانية هنا.
import { approvalOf, cohortDefinition, inProgram, requirementApplies, trackKey } from './logic.js';
import { usesHandbook, workshopOf } from './cohort-setup.js';
import { renderJourneyText, stageRules } from './journey.js';
import { isSprint, personalSprints } from './sprint.js';
import { countedDef } from './optional.js';
import { contentLevels } from './groups.js';

const needOf = (r) => Math.max(1, Number(r.config?.sessions_required) || 1);
// تعريف رحلة الدفعة بلا ما أخفته، كما يُبنى للمشارك (journeyDefinition): بند مخفي لا تنطوي جلساته في غيره
function definitionOf(cohort, version) {
  const hidden = new Set(cohort.hidden_requirements || []);
  const def = cohortDefinition({ live: null, version, cohort });
  return { ...def, requirements: def.requirements.filter((r) => !hidden.has(r.code)) };
}
function itemsOf(def) {
  // المسار المستمر والخدمة لمن يريد لا يُطلب لهما موعد قبل بدء الدفعة، وكذلك المرحلة غير الإلزامية
  const stages = def.stages.filter((s) => stageRules(s).mode === 'required' && !['track', 'service'].includes(stageRules(s).lane || '')).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  return stages.flatMap((s) => def.requirements.filter((r) => r.stage_key === s.key && ['workshop', 'coaching'].includes(r.kind) && countedDef(r))
    .sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
    .map((r) => ({ ...r, name: `${renderJourneyText(r.title_ar || '', { reqs: def.requirements })} في «${s.title_ar}»` })));
}
/** البنود المطلوبة من الورش وجلسات التوجيه في رحلة الدفعة بترتيبها، أو null لما لا خطة له @param {any} cohort @param {any} version صف program_versions بـdata */
export function plannedItems(cohort, version) {
  if (!cohort?.program_version_id || !version?.data || usesHandbook(cohort)) return null;
  const def = definitionOf(cohort, version);
  return def.stages.some(isSprint) ? itemsOf(def) : null;
}
/** جلسة التوجيه يصل المشارك إليها بنفسه: رابط حجز وحده. الغرفة الفورية لا تُحسب: لا يدخلها أحد حتى يفتحها الموجّه، ورحلة
 * المشارك تقول حينها إن الفريق يحدد الموعد (unscheduledCoaching)، ولو حُسبت وهي مفتوحة لتغيّر الحكم كل ساعة @param {any} r */
export const coachingPath = (r) => !!r.config?.booking_url;

/** ما يلزم كل عضو في كل بند من رحلته هو: { معرّف البند: { معرّف العضو: عدد الجلسات } }. وsettled: اعتُمدت مستويات الأعضاء كلهم،
 * فما لا يتلقاه أحد منهم لن يتلقاه أحد @param {any} def @param {any} cohort @param {any[]} members */
function needsOf(def, cohort, members) {
  /** @type {Record<string, Record<string, number>>} */
  const needs = {};
  const seen = new Map();
  let settled = members.length > 0;
  for (const m of members) {
    const { levels, opened, approved } = approvalOf(m.placements || []);
    // المبدئي يتلقى جلسات مستواه المبدئي، وقد يتغير بعد إثباته: فلا تُعد خطة دفعته مستقرة
    if (!approved) settled = false;
    const mine = contentLevels(opened ? levels : {}, cohort), key = opened ? trackKey(mine) : null;
    // الأعضاء على مسار واحد وبلا تدخل يخصهم رحلتهم واحدة، فتُحسب مرة
    const sig = JSON.stringify([key, Object.entries(m.overrides || {}).sort()]);
    if (!seen.has(sig)) seen.set(sig, personalSprints(def, key, { overrides: m.overrides || {} }).requirements);
    for (const r of seen.get(sig)) if (['workshop', 'coaching'].includes(r.kind) && requirementApplies(r, mine)) (needs[r.id] ||= {})[m.id] = needOf(r);
  }
  return { needs, settled };
}

const NAMED_GROUPS = 3;
const groupsAr = (list) => `${list.slice(0, NAMED_GROUPS).join('، ')}${list.length > NAMED_GROUPS ? ' وغيرها' : ''}`;
// حال ورش البند. يوم لكل مجموعة يُعد يومًا واحدًا لا بعدد المجموعات: أقل مجموعة أيامًا هي الحكم، ومجموعة لها أعضاء يتلقون البند
// وبلا يوم لها ناقصة ولو رُتب لغيرها. groups: مجموعات الدفعة التي فيها من يتلقى البند، وبلاها ما في الصفوف من مجموعات
function workshopState(rows, need, groups) {
  const own = rows.some((w) => w.group_id);
  const units = !own ? [null] : groups.length ? groups : [...new Set(rows.map((w) => w.group_id).filter(Boolean))].map((id) => ({ id, name: '' }));
  const tally = units.map((g) => {
    const mine = rows.filter((w) => !w.group_id || w.group_id === g?.id), dated = mine.filter((w) => w.starts_at).length;
    return { name: g?.name || '', dated, state: dated >= need ? 'set' : mine.length >= need ? 'later' : 'missing' };
  });
  const state = ['missing', 'later', 'set'].find((s) => tally.some((t) => t.state === s)) || 'set';
  const at = tally.filter((t) => t.state === state), names = at.map((t) => t.name).filter(Boolean);
  // المجموعات تُسمّى حين يكون غيرها قد رُتب، وإلا فالبند كله ناقص
  return { state, days: Math.min(...at.map((t) => t.dated)), only: at.length < tally.length ? groupsAr(names) : '' };
}
const workshopNote = ({ state, days, only }, need) => {
  if (state === 'later') return only;
  const said = days ? `${days} من ${need}` : only ? 'بلا موعد' : '';
  return `${said}${only ? `: ${only}` : ''}`;
};
/** خطة مواعيد الدفعة. workshops صفوف workshop_sessions بـrequirement_id، وcoaching صفوف coaching_sessions لبنودها، وmembers من يتلقى
 * الجلسات بتسكيناته وتدخلاته في سبرنتاته، وgroups مجموعات الدفعة بأعضائها
 * @param {{ cohort: any, version: any, workshops?: any[], coaching?: any[], members?: { id: string, placements?: any[], overrides?: Record<string, string> }[],
 *   groups?: { id: string, name?: string, members: string[] }[] }} d
 * @returns {{ total: number, set: number, later: string[], missing: string[] } | null} */
export function sessionPlan({ cohort, version, workshops = [], coaching = [], members = [], groups = [] }) {
  const all = plannedItems(cohort, version);
  if (!all?.length) return null;
  const { needs, settled } = needsOf(definitionOf(cohort, version), cohort, members);
  // سبرنت لا يتلقاه أحد من أعضاء اعتُمدت مستوياتهم كلهم لا يُطلب له موعد. وما بقي عضو بلا اعتماد يبقى البند: قد يتلقاه
  const items = settled ? all.filter((r) => needs[r.id]) : all;
  // optional-exempt: المقام نفسه، بعد countedDef في plannedItems
  const out = { total: items.length, set: 0, later: /** @type {string[]} */ ([]), missing: /** @type {string[]} */ ([]) };
  const named = (r, note) => (note ? `${r.name} (${note})` : r.name);
  for (const r of items) {
    const who = needs[r.id] || {};
    if (r.kind === 'workshop') {
      const rows = workshops.filter((w) => w.requirement_id === r.id && workshopOf(cohort, w)), need = needOf(r);
      const got = workshopState(rows, need, groups.filter((g) => g.members.some((id) => who[id])));
      if (got.state === 'set') out.set += 1;
      // «يُحدد لاحقًا» قرار مسجل لا يمنع الإطلاق (J1): يُسمّى وحده ولا يُحسب ناقصًا ولا محددًا
      else out[got.state].push(named(r, workshopNote(got, need)));
      continue;
    }
    if (coachingPath(r)) { out.set += 1; continue; }
    // بلا طريق حجز: مرتبة إن كان لكل من يتلقاها عدد جلساته هو، قائمة أو منعقدة. من غاب عن جلسته ينتظر موعدًا بدلها فلا تُحسب له
    const have = new Map();
    for (const s of coaching) if (s.requirement_id === r.id && who[s.participant_id] && !['cancelled', 'no_show'].includes(s.status)) have.set(s.participant_id, (have.get(s.participant_id) || 0) + 1);
    const ids = Object.keys(who), done = ids.filter((id) => (have.get(id) || 0) >= who[id]).length;
    if (ids.length && done === ids.length) out.set += 1;
    else out.missing.push(named(r, have.size ? `${done} من ${ids.length} مشاركين` : ''));
  }
  return out;
}

/** خطط الدفعات من صفوف القاعدة: مصدر واحد للخادم (cohort-sessions.ts) وبوابات المراحل (scripts/ops/stage-gates.mjs)، كلٌّ بقراءته.
 * participants: من يُعد من أصحاب الإلحاقات (بلا حساب العرض ولا الاختبار)، وgroupMembers صفوف cohort_group_members
 * @param {{ cohorts: any[], versions: any[], workshops?: any[], coaching?: any[], enrollments?: any[], participants?: any[], placements?: any[], overrides?: any[],
 *   groups?: any[], groupMembers?: any[] }} d @returns {Map<string, NonNullable<ReturnType<typeof sessionPlan>>>} */
export function sessionPlans({ cohorts, versions, workshops = [], coaching = [], enrollments = [], participants = [], placements = [], overrides = [], groups = [], groupMembers = [] }) {
  const by = (rows, k) => { const out = new Map(); for (const r of rows) { const l = out.get(r[k]); if (l) l.push(r); else out.set(r[k], [r]); } return out; };
  const version = new Map(versions.map((v) => [v.id, v]));
  const inside = new Set(participants.filter((p) => !p.status || inProgram(p.status)).map((p) => p.id));
  const [enrolled, levels, moves, grouped] = [by(enrollments, 'cohort_id'), by(placements, 'participant_id'), by(overrides, 'participant_id'), by(groupMembers, 'group_id')];
  const plans = new Map();
  for (const cohort of cohorts) {
    const v = version.get(cohort.program_version_id), program = cohort.program_id || v?.program_id;
    const ids = [...new Set((enrolled.get(cohort.id) || []).filter((e) => e.status !== 'withdrawn' && inside.has(e.participant_id)).map((e) => e.participant_id))];
    const plan = sessionPlan({ cohort, version: v, workshops, coaching,
      members: ids.map((id) => ({ id, placements: levels.get(id) || [], overrides: Object.fromEntries((moves.get(id) || []).filter((o) => o.program_id === program).map((o) => [o.stage_key, o.action])) })),
      groups: groups.filter((g) => g.cohort_id === cohort.id).map((g) => ({ id: g.id, name: g.name, members: (grouped.get(g.id) || []).map((m) => m.participant_id) })) });
    if (plan) plans.set(cohort.id, plan);
  }
  return plans;
}
