// قياس كل برنامج له وحده: من أنهى برنامجًا ثم بدأ غيره، منذ متى يُحسب عمله لبرنامجه الحالي؟
// الحد تسجيله في البرنامج الجديد بعد أن أنهى السابق (ختامي معتمد بغير التمديد، المصدر نفسه الذي تقرأ منه finishedMovers)، وبلا تسجيل يُعرف فقرار
// ذلك الختامي. من لم ينه برنامجًا آخر ليس في الخريطة، فكل قراءته كما كانت حرفيًا
import { allFor, db, must } from './core.ts';
import { pickCohort } from './logic.js';

const ms = (v: unknown) => { const t = Date.parse(String(v || '')); return Number.isFinite(t) ? t : null; };

/**
 * الحد لبرنامجه programId من ختامياته وتسجيلاته فيه. earlier: تسجيلاته في البرنامج المنتهي. من عاد إلى دفعة كان فيها قبله يعود بصفه القديم وتاريخه
 * القديم، فتسجيل سبق البرنامج المنتهي لا يُعد بداية له. واعتماد يُعاد بعد انتقاله (تظلم) لا يُسقط ما قدّمه في الجديد
 */
export function sinceFor(programId: string | null | undefined, finals: any[], joins: (string | null | undefined)[], earlier: (string | null | undefined)[] = []): string | null {
  const ends = (finals || []).filter((f) => f.status === 'approved' && f.decision !== 'extend' && f.program_id !== programId).map((f) => ms(f.decided_at)).filter((x): x is number => x != null);
  if (!programId || !ends.length) return null;
  const end = Math.max(...ends);
  const old = Math.max(-Infinity, ...earlier.map(ms).filter((x): x is number => x != null));
  const first = joins.map(ms).filter((x): x is number => x != null && x > old).sort((a, b) => a - b)[0];
  return new Date(first ?? end).toISOString();
}
/** آخر دخول إلى programId من برنامج غيره في سجل الإلحاق (cohort_placements): من نُقل خطأ ثم أُعيد يعود بصف إلحاقه الأول وتاريخه، والسجل يحفظ كل دخول */
export function enteredAt(programId: string | null | undefined, placements: any[], programOf: (cohortId: string | null) => string | null | undefined): string | null {
  let last: string | null | undefined = null, at: string | null = null;
  for (const r of [...placements].sort((a, b) => (ms(a.created_at) ?? 0) - (ms(b.created_at) ?? 0))) {
    const to = programOf(r.cohort_id), from = r.from_cohort_id ? programOf(r.from_cohort_id) : last;
    if (to && to === programId && from && from !== programId) at = r.created_at;
    if (to) last = to;
  }
  return at;
}
/** أهذا من عمل برنامجه الحالي؟ بلا حد: نعم دائمًا */
export const ofProgram = (at: unknown, since: string | null | undefined) => !since || (ms(at) ?? Infinity) >= Date.parse(since);

/** ids فارغ (null): كل من أنهى برنامجًا. التعذّر يرمي، فلا يُنسب قياس برنامج إلى غيره بصمت. ends: قرارات ما أنهاه قبل الحالي بترتيبها */
export async function programTimes(ids: string[] | null): Promise<Map<string, { since: string; ends: number[] }>> {
  const out = new Map<string, { since: string; ends: number[] }>();
  const finals = ((ids && !ids.length) ? [] : await allFor(ids, () => db.from('final_evaluations').select('participant_id, program_id, decision, status, decided_at').eq('status', 'approved').order('participant_id').order('program_id')))
    .filter((f: any) => f.decision !== 'extend');
  if (!finals.length) return out;
  const pids = [...new Set(finals.map((f: any) => f.participant_id))] as string[];
  const [enrolled, placed] = await Promise.all([allFor(pids, () => db.from('enrollments').select('participant_id, cohort_id, status, created_at').order('id')),
    allFor(pids, () => db.from('cohort_placements').select('participant_id, cohort_id, from_cohort_id, created_at').in('outcome', ['placed', 'moved']).order('id'))]);
  const enr = enrolled.filter((e: any) => e.status !== 'withdrawn');
  const [cohorts, open] = await Promise.all([
    allFor([...new Set([...enrolled.map((e: any) => e.cohort_id), ...placed.flatMap((r: any) => [r.cohort_id, r.from_cohort_id])].filter(Boolean))] as string[], () => db.from('cohorts').select('id, name, program_id, is_default').order('id'), 'id'),
    db.from('cohorts').select('id, name, program_id, is_default').eq('is_default', true).then((r: any) => must(r) ?? []),
  ]);
  const all = [...cohorts, ...(open as any[])];
  const program = new Map(all.map((c: any) => [c.id, c.program_id]));
  for (const pid of pids) {
    const own = enr.filter((e: any) => e.participant_id === pid);
    const { cohort } = pickCohort({ enrollments: own, cohorts: all }) as any;
    const mine = finals.filter((f: any) => f.participant_id === pid), ended = new Set(mine.map((f: any) => f.program_id).filter((x: any) => x !== cohort?.program_id));
    const since = sinceFor(cohort?.program_id, mine, own.filter((e: any) => program.get(e.cohort_id) === cohort?.program_id).map((e: any) => e.created_at),
      enrolled.filter((e: any) => e.participant_id === pid && ended.has(program.get(e.cohort_id))).map((e: any) => e.created_at));
    if (!since) continue;
    const entered = enteredAt(cohort?.program_id, placed.filter((r: any) => r.participant_id === pid), (c) => (c ? program.get(c) : null));
    out.set(pid, { since: entered ? new Date(entered).toISOString() : since, ends: mine.filter((f: any) => ended.has(f.program_id)).map((f: any) => ms(f.decided_at)).filter((x: number | null): x is number => x != null).sort((a: number, b: number) => a - b) });
  }
  return out;
}
export const programSince = async (ids: string[] | null): Promise<Map<string, string>> => new Map([...(await programTimes(ids))].map(([pid, x]) => [pid, x.since]));
/** رقم البرنامج المنتهي الذي وقع فيه هذا التاريخ: عدد ما أنهاه قبله */
export const finishedIndex = (at: unknown, ends: number[]) => ends.filter((e) => e < (ms(at) ?? 0)).length;
export const programSinceOf = async (pid: string): Promise<string | null> => (await programSince([pid])).get(pid) || null;
