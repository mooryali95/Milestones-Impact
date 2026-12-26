// خطة مواعيد الدفعات من القاعدة (session-plan.js، المنطق الخالص): تُحمل على صف كل دفعة رحلتها سبرنتات (session_plan)، فتقرؤها
// كل شاشة تعرض جاهزية الدفعة من مصدر واحد. دفعة بلا خطة تعود كما هي فتسري قاعدتها القائمة، وما تعذّرت قراءته يحمل
// session_plan_failed فيُعرض «لم يُفحص»، لا مكتملًا ولا ناقصًا
import { allFor, db, must } from './core.ts';
import { counted } from './counting.ts';
import { sessionCols } from './workshop-optional.ts';
import { daysReady } from './nadwa-days.ts';
import { PLACEMENT_COLS } from './logic.js';
import { usesHandbook } from './cohort-setup.js';
import { plannedItems, sessionPlans } from './session-plan.js';

type Row = Record<string, any>;
/** الدفعات نفسها بترتيبها، ومعها session_plan لمن له خطة. المغلقة لا تُحسب لها خطة.
 * كل جدول يُقرأ مرة للدفعات كلها، فعدد الاستعلامات لا يزيد بعدد الدفعات ولا بعدد السبرنتات */
export async function withSessionPlans<T extends Row>(cohorts: T[]): Promise<T[]> {
  const live = (cohorts || []).filter((c) => c && c.program_version_id && c.status !== 'closed' && !usesHandbook(c));
  if (!live.length) return cohorts;
  // من تعذّر فحصه إن فشلت قراءة: قبل قراءة النسخ لا يُعرف أيها رحلته سبرنتات، وبعدها هي وحدها
  let asked: Row[] = live;
  try {
    const ids = [...new Set(live.map((c) => c.program_version_id))];
    const versions = (must(await db.from('program_versions').select('id, program_id, data').in('id', ids)) ?? []) as Row[];
    const byId = new Map(versions.map((v) => [v.id, v]));
    // optional-exempt: البنود من plannedItems بعد countedDef، فلا اختياري فيها
    const planned = live.map((c) => ({ c, items: plannedItems(c, byId.get(c.program_version_id)) })).filter((x) => x.items?.length) as { c: T; items: Row[] }[];
    asked = planned.map((x) => x.c);
    if (!planned.length) return cohorts;
    const of = (kind: string) => [...new Set(planned.flatMap((x) => x.items.filter((r) => r.kind === kind).map((r) => r.id as string)))];
    const cohortIds = asked.map((c) => c.id as string);
    // العمود optional معه من sessionCols: العد في sessionPlan بـworkshopOf التي تُخرج الورشة الاختيارية
    const cols = `${await sessionCols('id, requirement_id, cohort_id, active, starts_at')}${await daysReady() ? ', group_id' : ''}`;
    const [workshops, coaching, enrollments] = await Promise.all([
      // optional-exempt: الأعمدة من sessionCols أعلاه، والاختيارية تُستبعد في sessionPlan
      allFor(of('workshop'), () => db.from('workshop_sessions').select(cols).eq('active', true).order('id'), 'requirement_id'),
      // group-once-exempt: هل لكل مشارك جلساته في بنده؟ صف لكل مشارك لا جمع لخبير
      allFor(of('coaching'), () => db.from('coaching_sessions').select('id, participant_id, requirement_id, status').neq('status', 'cancelled').order('id'), 'requirement_id'),
      allFor(cohortIds, () => db.from('enrollments').select('participant_id, cohort_id, status').neq('status', 'withdrawn').order('id'), 'cohort_id'),
    ]);
    const people = [...new Set(enrollments.map((e: Row) => e.participant_id as string))];
    const perGroup = workshops.some((w: Row) => w.group_id);
    const [participants, placements, overrides, groups, groupMembers] = await Promise.all([
      // من يتلقى الجلسات فعلًا: الملحقون داخل البرنامج، بلا حساب العرض ولا الاختبار
      allFor(people, () => counted(db.from('participants').select('id, status')).order('id'), 'id'),
      allFor(people, () => db.from('placements').select(`participant_id, ${PLACEMENT_COLS}`).order('participant_id').order('dimension')),
      allFor(people, () => db.from('participant_stage_overrides').select('participant_id, program_id, stage_key, action').order('participant_id').order('program_id').order('stage_key')),
      perGroup ? allFor(cohortIds, () => db.from('cohort_groups').select('id, cohort_id, name').order('sort').order('id'), 'cohort_id') : [],
      perGroup ? allFor(cohortIds, () => db.from('cohort_group_members').select('cohort_id, group_id, participant_id').order('cohort_id').order('participant_id'), 'cohort_id') : [],
    ]);
    const plans = sessionPlans({ cohorts: asked, versions, workshops, coaching, enrollments, participants, placements, overrides, groups, groupMembers });
    return cohorts.map((c) => (plans.has(c?.id) ? { ...c, session_plan: plans.get(c.id) } : c));
  } catch (e) {
    console.error('session plans', (e as Error)?.message || e);
    const failed = new Set(asked.map((c) => c.id));
    return cohorts.map((c) => (failed.has(c?.id) ? { ...c, session_plan_failed: true } : c));
  }
}
