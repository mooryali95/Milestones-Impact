// لا يراجع أحد عمل نفسه: الخبير أو المدير الذي هو مشارك بالبريد نفسه (الأساسي أو البديل) لا يُحسب محكّمًا لنفسه، ولا يُقبل منه قرار على عمله.
// الفصل عند المصدر (advisor.ts): يُتخطى إلى المستوى التالي (خبير المجموعة، ثم قائد الفريق، ثم المشرف العام)، فيصل العمل غيره ولا يعلق.
// وrefuseOwn حارس ثانٍ عند كل كتابة قرار، مهما كان الطريق إليها
import { allFor, db, Fail } from './core.ts';
import { missingTable } from './missing-column.ts';
import { normalizeEmail } from './logic.js';

export const OWN_WORK_AR = 'هذا عملك أنت، فلا تراجعه بنفسك. يراجعه غيرك من الفريق.';

/** حسابات المشاركة لأصحاب هذه العناوين: بريد ← معرّفات المشاركين. تعذّر القراءة يرمي، فلا يُحسم قرار بتخمين */
async function accountsOf(emails: (string | null | undefined)[]): Promise<Map<string, Set<string>>> {
  const want = [...new Set(emails.map((x) => normalizeEmail(x || '')).filter(Boolean))] as string[];
  const out = new Map<string, Set<string>>();
  if (!want.length) return out;
  const [main, alt] = await Promise.all([
    // counting-exempt: هل صاحب البريد مشارك كذلك، لا عدّ. وحساب الاختبار خارج القاعدة: لا يُحسب عمله، وبه تُجرَّب الشاشات
    allFor(want, () => db.from('participants').select('id, email, is_test').order('id'), 'email'),
    allFor(want, () => db.from('participant_emails').select('participant_id, email, participants(is_test)').order('participant_id'), 'email').catch((e) => { if (missingTable(e)) return [] as any[]; throw e; }),
  ]);
  const add = (email: string, id: string) => { const k = normalizeEmail(email); (out.get(k) || out.set(k, new Set()).get(k)!).add(id); };
  for (const r of main as any[]) if (r.email && !r.is_test) add(r.email, r.id);
  for (const r of alt as any[]) if (r.email && !r.participants?.is_test) add(r.email, r.participant_id);
  return out;
}

// الحسم (من محكّم هذا المشارك) يمر من هنا في كل قائمة، فيُحفظ دقيقة كالمشرف الافتراضي. وحارس القرار نفسه (refuseOwn) يقرأ القاعدة دائمًا
const TTL = 60_000;
const memo = new Map<string, { at: number; ids: Set<string> }>();
export const resetOwnWork = () => memo.clear();
async function knownAccounts(emails: (string | null | undefined)[]) {
  const want = [...new Set(emails.map((x) => normalizeEmail(x || '')).filter(Boolean))] as string[];
  const fresh = want.filter((e) => { const m = memo.get(e); return !m || Date.now() - m.at >= TTL || Date.now() < m.at; });
  if (fresh.length) { const acc = await accountsOf(fresh); for (const e of fresh) memo.set(e, { at: Date.now(), ids: acc.get(e) || new Set() }); }
  return new Map(want.map((e) => [e, memo.get(e)!.ids]));
}

/** من هؤلاء الخبراء هو المشارك نفسه: own(معرّف الخبير، معرّف المشارك) */
export async function ownPairs(experts: { id: string; email?: string | null }[]): Promise<(expertId: string | null | undefined, participantId: string) => boolean> {
  const acc = await knownAccounts(experts.map((e) => e.email)).catch((e) => { console.error('own work:', (e as Error)?.message || e); throw new Fail('تعذّر تحديد مستشار المشارك الآن، حاول بعد قليل', 503, 'busy'); });
  const by = new Map(experts.map((e) => [e.id, acc.get(normalizeEmail(e.email || '')) || null]));
  return (expertId, participantId) => !!expertId && !!by.get(expertId)?.has(participantId);
}

/** حارس القرار: صاحب هذا البريد هو صاحب العمل */
export async function refuseOwn(email: string | null | undefined, participantId: string | (string | null | undefined)[] | null | undefined) {
  const ids = (Array.isArray(participantId) ? participantId : [participantId]).filter(Boolean) as string[];
  if (!email || !ids.length) return;
  const acc = await accountsOf([email]).catch((e) => { console.error('own work:', (e as Error)?.message || e); throw new Fail('تعذّر التحقق الآن، حاول بعد قليل', 503, 'busy'); });
  const mine = acc.get(normalizeEmail(email));
  if (mine && ids.some((id) => mine.has(id))) throw new Fail(OWN_WORK_AR, 403, 'own_work');
}

/** قرار الإدارة على مشارك بعينه يمر بالحارس قبل تنفيذه: who يستخرج صاحب العمل من الطلب */
export const notOwn = <A extends { email: string }, B extends Record<string, any>, R>(run: (a: A, b: B) => Promise<R>, who: (b: B) => unknown = (b) => b.participant_id) => async (a: A, b: B): Promise<R> => {
  await refuseOwn(a.email, await who(b) as string | string[] | null);
  return await run(a, b);
};
/** الاعتماد الجماعي: ما يخصه يُستبقى بسببه ويمضي غيره، فلا تُرد القائمة كلها لأجله */
export const ownHeld = <A extends { email: string }>(run: (a: A, b: Record<string, any>) => Promise<any>) => async (a: A, b: Record<string, any>) => {
  const ids = (Array.isArray(b.participant_ids) ? b.participant_ids : []).map(String);
  const own = ids.length && a.email ? [...((await accountsOf([a.email])).get(normalizeEmail(a.email)) || [])].filter((id) => ids.includes(id)) : [];
  if (!own.length) return await run(a, b);
  const rest = ids.filter((id) => !own.includes(id));
  if (!rest.length) throw new Fail(OWN_WORK_AR, 403, 'own_work');
  const out = await run(a, { ...b, participant_ids: rest });
  // counting-exempt: اسم صاحب الطلب نفسه ليُذكر في المستبقى، لا عدّ
  const { data } = await db.from('participants').select('id, full_name').in('id', own);
  return { ...out, held: [...(out.held || []), ...((data || []) as any[]).map((p) => ({ id: p.id, full_name: p.full_name, holds: [{ key: 'own_work', text: OWN_WORK_AR }] }))] };
};
/** صاحب نموذج مُسلَّم */
export const submissionOwner = async (b: Record<string, any>) => {
  if (!b.id) return null;
  const { data } = await db.from('model_submissions').select('participant_id').eq('id', String(b.id)).maybeSingle();
  return (data as { participant_id?: string } | null)?.participant_id || null;
};
