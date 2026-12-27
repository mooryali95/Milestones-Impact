// ════════════════════════════════════════════════════════════════
// مراجع كل مشارك وهل يغطيه المشرف العام: قراءة سلّم الملكية لصندوق الإدارة (inbox-ladder.js)
// ════════════════════════════════════════════════════════════════
// المراجع من resolveAdvisors نفسه الذي تقرؤه نظرة المشرف (supervisor.ts collect) وصندوق الخبير، فلا يختلف صاحب البند بين الشاشات:
// من يغطيه المشرف العام (via fallback) بلا مراجع، والمشرف من fallbackExpert (المضبوط والمعتمد). وحساب الاختبار خارج نظرة
// المشرف (isCounted)، فلا يُقال عن بنده إنه عنده.
import { allFor, db } from './core.ts';
import { resolveAdvisors } from './advisor.ts';
import { fallbackExpert } from './fallback-advisor.ts';
import { isCounted, listed } from './counting.ts';

// البريدان للمقارنة بمن أعدّ التقييم الختامي أو عدّله (editedBy) وحدها، ولا يخرجان في رد
export type ReviewOwner = { reviewer_id: string | null; reviewer: string; supervisor: boolean; reviewer_email: string | null; supervisor_email: string | null };

/** names: أسماء المعروضين منهم (بلا حساب العرض)، وnull إن تعذّرت قراءتهم. who: من عُرف مراجعه وحده، والغائب مجهول */
export async function reviewOwners(pids: string[]): Promise<{ names: Map<string, string> | null; who: Map<string, ReviewOwner> }> {
  const ids = [...new Set(pids.filter(Boolean))];
  const who = new Map<string, ReviewOwner>();
  if (!ids.length) return { names: new Map(), who };
  let people: any[];
  try {
    people = await allFor(ids, () => listed(db.from('participants').select('id, full_name, organization_id, is_demo, is_test')).order('id'), 'id');
  } catch (e) { console.error('review owners people:', (e as Error)?.message || e); return { names: null, who }; }
  const names = new Map(people.map((p) => [p.id, p.full_name || '']));
  try {
    const [adv, sup] = await Promise.all([resolveAdvisors(people), fallbackExpert()]);
    for (const p of people) {
      const a = adv.get(p.id);
      if (!a) continue;
      const x = a.expert && a.expert.via !== 'fallback' ? a.expert : null;
      who.set(p.id, { reviewer_id: x?.id || null, reviewer: x?.full_name || '', supervisor: !!sup && isCounted(p), reviewer_email: x?.email || null, supervisor_email: sup?.email || null });
    }
  } catch (e) { console.error('review owners:', (e as Error)?.message || e); who.clear(); }
  return { names, who };
}

/** من كل ما ينتظر المراجعة منه عند مراجعه أو المشرف ولا بند له عند الإدارة، من صندوقها نفسه (admin.inbox): به يُقرأ الدور في صفوف
 *  «المتابعة» وفي اللقطة اليومية معًا (heldTurns في cohort-changes.js)، فيتفق البريد والشاشة. تعذّره null: يبقى الدور كما كان. الحضور الناقص خارجه: لا ينقل وثيقة عند خبيرها إلى الإدارة */
export async function heldElsewhere(): Promise<Set<string> | null> {
  try {
    const box: any = await (await import('./admin.ts')).inbox({}, { max: Infinity, attendance: false });
    const pid = (i: any) => i.participant_id || i.id;
    const mine = new Set(box.items.map(pid));
    return new Set(box.elsewhere.items.map(pid).filter((id: string) => !mine.has(id)));
  } catch (e) { console.error('held elsewhere:', (e as Error)?.message || e); return null; }
}
