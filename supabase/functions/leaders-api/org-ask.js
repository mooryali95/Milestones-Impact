// ════════════════════════════════════════════════════════════════
// «المطلوب من جهتك»: أين البرنامج هذا الأسبوع وما ينفع مشاركيها منها. بطاقة في لوحة الجهة وسطران في بريدها الأسبوعي
// ════════════════════════════════════════════════════════════════
// من تقويم الدفعة لا من مواضع أصحابها: لا اسم ولا عدد ولا موضع أحد، فلا تكشف شيئًا مهما صغرت الدفعة. والمحطات بأسماء الجهة
// (org-journey.js): بعد آخر سبرنت مشترك «العمل على المبادرات» للجميع، ويوم سبرنت خاص لا يُذكر. خالص بلا قاعدة.
import { ORG_WORK_TITLE, orgPlan, orgStages } from './org-journey.js';
import { addDays } from './milestones.js';
import { isSprint, sprintRule } from './sprint.js';
import { planTrack } from './stage-windows.js';

export const ASK_DAY_LEAD = 10;   // اليوم الحي يُطلب تفريغه قبل عشرة أيام
export const ASK_SOON = 14;       // قبل أول سبرنت بأسبوعين
export const ORG_ASK_AR = Object.freeze({ title: 'المطلوب من جهتك', until: 'حتى', from: 'يبدأ', day: 'اليوم الحي',
  failed: 'تعذّرت قراءة المطلوب من جهتك الآن.', failedRest: 'تعذّرت قراءة المطلوب لبقية الدفعات الآن.', retry: 'أعد المحاولة', trying: 'جارٍ القراءة…' });
const RIYADH_MS = 3 * 36e5;
const riyadh = (d) => new Date(new Date(d).getTime() + RIYADH_MS).toISOString().slice(0, 10);
export const askDay = (d) => new Date(`${String(d).slice(0, 10)}T00:00:00Z`).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

/**
 * @param {{ stages: any[], requirements?: any[], cohort: any, sessions?: any[], now?: any }} src مراحل البرنامج كلها، وجلسات الدفعة المؤرخة
 * @returns {{ state: 'now' | 'soon', title: string, ask: string, from: string, to: string, day: string | null, need: string } | null}
 */
export function orgAsk({ stages, requirements = [], cohort, sessions = [], now = new Date() }) {
  const org = orgStages(stages, cohort);
  if (!org || !cohort?.starts_on || cohort.is_default) return null;
  const today = riyadh(now);
  const { windows } = orgPlan(org, cohort)(org.stages);
  const after = new Set(org.runs.map((r) => r.next?.key).filter(Boolean));
  const closes = (/** @type {any} */ s) => after.has(s.key) && !isSprint(s);
  const steps = org.stages.filter((s) => !planTrack(s) && (isSprint(s) || s.work || after.has(s.key)) && windows[s.key]?.from);
  const at = [...steps].reverse().find((s) => windows[s.key].from <= today && today <= windows[s.key].to)
    || steps.find((s) => windows[s.key].from > today && windows[s.key].from <= addDays(today, ASK_SOON));
  if (!at) return null;
  const w = windows[at.key];
  const state = w.from <= today ? 'now' : 'soon';
  // يوم الجميع وحده: بند سبرنت خاص، أو بند لمستوى بعينه، يومه لبعضهم فلا يُذكر
  const shown = new Set(org.stages.map((s) => s.key));
  const forAll = new Set(requirements.filter((r) => r.active !== false && r.kind === 'workshop' && shown.has(r.stage_key) && !r.dimension && !r.level).map((r) => r.id));
  const stageOf = new Map(requirements.map((r) => [r.id, r.stage_key]));
  const dated = sessions.filter((s) => s.active !== false && !s.optional && forAll.has(s.requirement_id) && s.starts_at && (!s.cohort_id || s.cohort_id === cohort.id))
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  const lead = addDays(today, ASK_DAY_LEAD);
  const coming = dated.filter((s) => Date.parse(s.ends_at || s.starts_at) > new Date(now).getTime());
  // يوم الختام: من جلسته، وإلا من خطة الدفعة. وبعد انتهائه لا طلب
  const end = steps.find(closes);
  if (end) {
    const held = dated.filter((s) => stageOf.get(s.requirement_id) === end.key), left = held.filter((s) => coming.includes(s));
    if (at === end && held.length && !left.length) return null;
    const on = left[0] ? riyadh(left[0].starts_at) : held.length ? null : windows[end.key].from >= today || at === end ? windows[end.key].from : null;
    const first = coming[0] && stageOf.get(coming[0].requirement_id) !== end.key ? riyadh(coming[0].starts_at) : null;
    if (on && on <= lead && !(first && first < on)) return { state, title: at.work ? ORG_WORK_TITLE : at.title_ar, ask: '', from: w.from, to: w.to, day: null, need: `${end.title_ar} ${askDay(on)}: فرّغ مشاركيك لعرض مبادراتهم.` };
  }
  const next = coming[0] || null;
  const day = next ? riyadh(next.starts_at) : null;
  // لكل مجموعة يومها: إن اختلفت أيام اليوم الحي نفسه فلا يُطلب يوم واحد للجميع
  const twins = next ? dated.filter((s) => s.requirement_id === next.requirement_id && (s.day_key || null) === (next.day_key || null) && s.group_id).map((s) => riyadh(s.starts_at)) : [];
  const last = next?.group_id ? twins.at(-1) || day : day;
  const split = !!day && !!next.group_id && twins[0] !== last;
  // قبل البدء لا يُسأل أحد عن سؤال لم يُفتح له
  const ask = state === 'now' && isSprint(at) ? sprintRule(at)?.ask || '' : '';
  const need = split && day <= lead ? `اليوم الحي بين ${askDay(twins[0])} و${askDay(last)} بحسب المجموعة. فرّغ كل مشارك في يومه.`
    : day && day <= lead ? `فرّغ مشاركيك يوم ${askDay(day)} لليوم الحي.`
    : state === 'soon' ? 'أخبر مشاركيك بموعد البدء، وأتح لهم وقتًا في أسبوع العمل من ذلك اليوم.'
    : at.work ? 'افتح لهم ما تحتاجه مبادراتهم منكم: بيانات، أو صاحب قرار يسمعهم.'
      : ask ? 'اسأل كل مشارك عن جوابه، وافتح له من يحتاج إليه في جهتك.'
        : 'أتح لهم وقتًا في أسبوع العمل لإنهاء ما عليهم.';
  return { state, title: at.work ? ORG_WORK_TITLE : at.title_ar, ask, from: w.from, to: w.to, day: split ? null : day, need };
}

/** سطر الموضع كما يُقرأ في البطاقة والبريد @param {NonNullable<ReturnType<typeof orgAsk>>} a */
export const askLine = (a) => (a.state === 'soon' ? `${ORG_ASK_AR.from} «${a.title}» ${askDay(a.from)}.` : `«${a.title}» ${ORG_ASK_AR.until} ${askDay(a.to)}.`);
