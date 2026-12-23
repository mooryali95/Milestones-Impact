// خطة مواعيد الدفعات من القاعدة (session-plan.js، المنطق الخالص): تُحمل على صف كل دفعة رحلتها سبرنتات (session_plan)، فتقرؤها
// كل شاشة تعرض جاهزية الدفعة من مصدر واحد. دفعة بلا خطة وما تعذّرت قراءته يعودان كما هما، فتسري القاعدة القائمة بلا رقم خاطئ
import { allFor, db, must } from './core.ts';
import { counted } from './counting.ts';
import { sessionCols } from './workshop-optional.ts';
import { daysReady } from './nadwa-days.ts';
import { sprintAbsent } from './programs.ts';
import { inProgram } from './logic.js';
import { plannedItems, sessionPlan } from './session-plan.js';

type Row = Record<string, any>;
/** الدفعات نفسها بترتيبها، ومعها session_plan لمن له خطة. المغلقة لا تُحسب لها خطة */
export async function withSessionPlans<T extends Row>(cohorts: T[]): Promise<T[]> {
  const live = (cohorts || []).filter((c) => c && c.program_version_id && c.status !== 'closed');
  if (!live.length) return cohorts;
  try {
    const ids = [...new Set(live.map((c) => c.program_version_id))];
    const versions = new Map(((must(await db.from('program_versions').select('id, data').in('id', ids)) ?? []) as Row[]).map((v) => [v.id, v]));
    // optional-exempt: البنود من plannedItems بعد countedDef، فلا اختياري فيها
    const planned = live.map((c) => ({ c, items: plannedItems(c, versions.get(c.program_version_id)) })).filter((x) => x.items?.length) as { c: T; items: Row[] }[];
    if (!planned.length) return cohorts;
    const of = (kind: string) => [...new Set(planned.flatMap((x) => x.items.filter((r) => r.kind === kind).map((r) => r.id as string)))];
    const [days, talks] = [of('workshop'), of('coaching')];
    // العمود optional معه من sessionCols: العد في sessionPlan بـworkshopOf التي تُخرج الورشة الاختيارية
    const cols = `${await sessionCols('id, requirement_id, cohort_id, active, starts_at')}${await daysReady() ? ', group_id' : ''}`;
    const [workshops, live_, coaching] = await Promise.all([
      // optional-exempt: الأعمدة من sessionCols أعلاه، والاختيارية تُستبعد في sessionPlan
      allFor(days, () => db.from('workshop_sessions').select(cols).eq('active', true).order('id'), 'requirement_id'),
      talks.length ? db.from('stage_requirements').select('id, config').in('id', talks).then((r: any) => (must(r) ?? []) as Row[]) : Promise.resolve([] as Row[]),
      // group-once-exempt: هل لكل مشارك جلسة في بنده؟ صف لكل مشارك لا جمع لخبير
      allFor(talks, () => db.from('coaching_sessions').select('id, participant_id, requirement_id, status').neq('status', 'cancelled').order('id'), 'requirement_id'),
    ]);
    const conf = Object.fromEntries(live_.map((r) => [r.id, r.config || {}]));
    const plans = new Map<string, Row>();
    for (const { c } of planned) {
      const base = { cohort: c, version: versions.get(c.program_version_id), workshops, coaching, live: conf };
      let plan = sessionPlan(base) as Row | null;
      // الأعضاء يُقرؤون لمن بقيت له جلسة توجيه بلا طريق حجز وفي بندها جلسات مسجلة وحده: هل رُتبت لكل من يتلقاها؟
      const ask = (plan?.coaching_missing || []).filter((id: string) => coaching.some((s: Row) => s.requirement_id === id));
      if (ask.length) {
        const members = await membersOf(c.id);
        const expected: Record<string, string[]> = {};
        for (const id of ask) { const absent = await sprintAbsent(id, c, members); expected[id] = members.filter((m) => !absent.has(m)); }
        plan = sessionPlan({ ...base, expected });
      }
      if (plan) { const { coaching_missing: _ids, ...shown } = plan; plans.set(c.id, shown); }
    }
    return cohorts.map((c) => (plans.has(c?.id) ? { ...c, session_plan: plans.get(c.id) } : c));
  } catch (e) { console.error('session plans', (e as Error)?.message || e); return cohorts; }
}
/** من يتلقى الجلسات فعلًا: الملحقون بالدفعة داخل البرنامج، بلا حساب العرض ولا الاختبار */
async function membersOf(cohortId: string): Promise<string[]> {
  const enr = (must(await db.from('enrollments').select('participant_id, status').eq('cohort_id', cohortId)) ?? []) as Row[];
  const ids = [...new Set(enr.filter((e) => e.status !== 'withdrawn').map((e) => e.participant_id as string))];
  if (!ids.length) return [];
  const people = await allFor(ids, () => counted(db.from('participants').select('id, status')).order('id'), 'id') as Row[];
  return people.filter((p) => !p.status || inProgram(p.status)).map((p) => p.id);
}
