// ════════════════════════════════════════════════════════════════
// ما يلزم رحلة السبرنتات من مواعيد: كل يوم حي وكل جلسة توجيه مطلوبة في نسخة الدفعة المثبتة، وهل لها موعد أو طريق حجز
// ════════════════════════════════════════════════════════════════
// منطق خالص بلا قاعدة. رحلة السبرنتات فيها ورشة أو جلسة توجيه في كل سبرنت، فجلسة واحدة في الدفعة لا تعني أن رحلتها مرتبة
// (كان بند «الجلسات» يكتمل بها). النتيجة تُحمل على صف الدفعة (session_plan) فيقرؤها cohortSetup في كل موضع يعرض الجاهزية.
// والبرنامج بلا سبرنتات، والدفعة بصيغة الكتاب، وغير المثبتة على نسخة: بلا خطة (null)، فقاعدتها كما كانت (sessionsFor).
import { cohortDefinition } from './logic.js';
import { usesHandbook, workshopOf } from './cohort-setup.js';
import { renderJourneyText, stageRules } from './journey.js';
import { isSprint } from './sprint.js';
import { countedDef } from './optional.js';

const needOf = (r) => Math.max(1, Number(r.config?.sessions_required) || 1);
/** البنود المطلوبة من الورش وجلسات التوجيه في رحلة الدفعة بترتيبها، أو null لما لا خطة له @param {any} cohort @param {any} version صف program_versions بـdata */
export function plannedItems(cohort, version) {
  if (!cohort?.program_version_id || !version?.data || usesHandbook(cohort)) return null;
  const def = cohortDefinition({ live: null, version, cohort });
  if (!def.stages.some(isSprint)) return null;
  const hidden = new Set(cohort.hidden_requirements || []);
  // المسار المستمر والخدمة لمن يريد لا يُطلب لهما موعد قبل بدء الدفعة، وكذلك المرحلة غير الإلزامية
  const stages = def.stages.filter((s) => stageRules(s).mode === 'required' && !['track', 'service'].includes(stageRules(s).lane || '')).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  return stages.flatMap((s) => def.requirements.filter((r) => r.stage_key === s.key && ['workshop', 'coaching'].includes(r.kind) && countedDef(r) && !hidden.has(r.code))
    .sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
    .map((r) => ({ ...r, name: `${renderJourneyText(r.title_ar || '', { reqs: def.requirements })} في «${s.title_ar}»` })));
}
/** جلسة التوجيه يصل المشارك إليها بنفسه: رابط حجز أو غرفة فورية (غرفة تُضاف على الصف الحي تكفي كما في رحلته) @param {any} r @param {any} [live] */
export const coachingPath = (r, live = null) => !!(r.config?.booking_url || (r.config?.mode !== 'in_person' && (r.config?.instant_url || (live?.instant_until && live?.instant_url))));

// ورش البند المؤرخة للدفعة. يوم لكل مجموعة يُعد يومًا واحدًا لا بعدد المجموعات: أقل مجموعة أيامًا هي الحكم
function datedDays(rows) {
  const all = rows.filter((w) => w.starts_at);
  const groups = new Map();
  for (const w of all) if (w.group_id) groups.set(w.group_id, (groups.get(w.group_id) || 0) + 1);
  return all.filter((w) => !w.group_id).length + (groups.size ? Math.min(...groups.values()) : 0);
}
/** خطة مواعيد الدفعة. workshops صفوف workshop_sessions بـrequirement_id، وcoaching صفوف coaching_sessions لبنودها، وexpected لكل بند
 * توجيه من يُتوقع أن يتلقاه، وlive إعدادات بنود التوجيه الحية بمعرّفها
 * @param {{ cohort: any, version: any, workshops?: any[], coaching?: any[], expected?: Record<string, string[]>, live?: Record<string, any> }} d
 * @returns {{ total: number, set: number, later: string[], missing: string[], coaching_missing: string[] } | null} */
export function sessionPlan({ cohort, version, workshops = [], coaching = [], expected = {}, live = {} }) {
  const items = plannedItems(cohort, version);
  // optional-exempt: البنود من plannedItems بعد countedDef، والورش بـworkshopOf بلا الاختيارية
  if (!items?.length) return null;
  // optional-exempt: المقام نفسه، بعد countedDef في plannedItems
  const out = { total: items.length, set: 0, later: /** @type {string[]} */ ([]), missing: /** @type {string[]} */ ([]), coaching_missing: /** @type {string[]} */ ([]) };
  for (const r of items) {
    if (r.kind === 'workshop') {
      const rows = workshops.filter((w) => w.requirement_id === r.id && workshopOf(cohort, w));
      const days = datedDays(rows), need = needOf(r);
      if (days >= need) out.set += 1;
      // «يُحدد لاحقًا» قرار مسجل لا يمنع الإطلاق (J1): يُسمّى وحده ولا يُحسب ناقصًا ولا محددًا
      else if (days + rows.filter((w) => !w.starts_at).length >= need) out.later.push(r.name);
      else out.missing.push(days ? `${r.name} (${days} من ${need})` : r.name);
      continue;
    }
    if (coachingPath(r, live[r.id])) { out.set += 1; continue; }
    // بلا طريق حجز: مرتبة إن كان لكل من يتلقاها جلسة قائمة أو منعقدة رتبها الفريق أو الخبير
    const who = expected[r.id] || [];
    const has = new Set(coaching.filter((s) => s.requirement_id === r.id && s.status !== 'cancelled').map((s) => s.participant_id));
    const got = who.filter((id) => has.has(id)).length;
    if (who.length && got === who.length) { out.set += 1; continue; }
    out.missing.push(got ? `${r.name} (${got} من ${who.length} مشاركين)` : r.name);
    out.coaching_missing.push(r.id);
  }
  return out;
}
