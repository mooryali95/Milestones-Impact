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
export const ORG_ASK_AR = Object.freeze({ title: 'المطلوب من جهتك', until: 'حتى', from: 'يبدأ', day: 'اليوم الحي' });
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
  const steps = org.stages.filter((s) => !planTrack(s) && (isSprint(s) || s.work || after.has(s.key)) && windows[s.key]?.from);
  const at = [...steps].reverse().find((s) => windows[s.key].from <= today && today <= windows[s.key].to)
    || steps.find((s) => windows[s.key].from > today && windows[s.key].from <= addDays(today, ASK_SOON));
  if (!at) return null;
  const w = windows[at.key];
  const state = w.from <= today ? 'now' : 'soon';
  // يوم الجميع وحده: بند سبرنت خاص، أو بند لمستوى بعينه، يومه لبعضهم فلا يُذكر
  const shown = new Set(org.stages.map((s) => s.key));
  const forAll = new Set(requirements.filter((r) => r.active !== false && r.kind === 'workshop' && shown.has(r.stage_key) && !r.dimension && !r.level).map((r) => r.id));
  const day = sessions.filter((s) => s.active !== false && !s.optional && forAll.has(s.requirement_id) && s.starts_at && (!s.cohort_id || s.cohort_id === cohort.id) && Date.parse(s.ends_at || s.starts_at) > new Date(now).getTime())
    .map((s) => riyadh(s.starts_at)).sort()[0] || null;
  const ask = isSprint(at) ? sprintRule(at)?.ask || '' : '';
  const need = day && day <= addDays(today, ASK_DAY_LEAD) ? `فرّغ مشاركيك يوم ${askDay(day)} لليوم الحي.`
    : at.work ? 'افتح لهم ما تحتاجه مبادراتهم منكم: بيانات، أو صاحب قرار يسمعهم.'
      : ask ? 'اسأل كل مشارك عن جوابه، وافتح له من يحتاج إليه في جهتك.'
        : 'أتح لهم وقتًا في أسبوع العمل لإنهاء ما عليهم.';
  return { state, title: at.work ? ORG_WORK_TITLE : at.title_ar, ask, from: w.from, to: w.to, day, need };
}

/** سطر الموضع كما يُقرأ في البطاقة والبريد @param {NonNullable<ReturnType<typeof orgAsk>>} a */
export const askLine = (a) => (a.state === 'soon' ? `${ORG_ASK_AR.from} «${a.title}» ${askDay(a.from)}.` : `«${a.title}» ${ORG_ASK_AR.until} ${askDay(a.to)}.`);
