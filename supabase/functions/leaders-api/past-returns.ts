// «لماذا أُعيد من قبل»: الإعادات السابقة بسببها واسم من أعاد ووقتها، الأحدث أولًا، لشاشات المراجعة في الإدارة.
// المصدر ما كُتب يوم الإعادة وحده: سجل التقييمات للوثيقة، وسجل التدقيق للمتطلب والختامي. ولا يخرج منها بريد.
// تعذّر القراءة null لا قائمة فارغة، فلا يُقال «لم يُعد من قبل» بلا علم
import { allFor, db } from './core.ts';
import { mailKey } from './grade-wait.js';
import { JOURNEY_WHO_AR } from './labels.js';
import { programSinceOf, ofProgram } from './program-since.ts';
import { staffPeople } from './staff-people.ts';

export type PastReturn = { at: string | null; by: string; reason: string | null; version?: number };
type Raw = { at: string | null; who?: string | null; name?: string | null; reason: string | null; version?: number };
export const PAST_RETURNS_MAX = 5;

const failed = (e: unknown) => { console.error('past returns:', (e as Error)?.message || e); return null; };
const newest = (list: Raw[]) => [...list].sort((a, b) => (Date.parse(b.at || '') || 0) - (Date.parse(a.at || '') || 0)).slice(0, PAST_RETURNS_MAX);
const peopleOf = (list: Raw[]) => staffPeople([...new Set(list.map((x) => mailKey(x.who)).filter(Boolean))]);
const shape = (list: Raw[], people: Map<string, { name: string }>): PastReturn[] => list.map((x) => ({ at: x.at, by: x.name || people.get(mailKey(x.who))?.name || JOURNEY_WHO_AR.team, reason: x.reason || null,
  ...(x.version != null ? { version: x.version } : {}) }));
const rowsOf = async (q: PromiseLike<any>) => { const { data, error } = await q; if (error) throw error; return (data || []) as any[]; };

/** إعادات وثيقة المبادرة برقم النسخة التي أُعيدت، ومعها ملاحظة الراعي ما دامت قائمة @param c صف الوثيقة */
export async function capstoneReturns(c: any): Promise<PastReturn[] | null> {
  if (!c?.participant_id) return [];
  try {
    const rows = await rowsOf(db.from('capstone_assessments').select('note, author, version_id, created_at').eq('participant_id', c.participant_id).eq('kind', 'expert').in('decision', ['return', 'request'])
      .order('created_at', { ascending: false }).limit(PAST_RETURNS_MAX));
    const sponsor = c.sponsor_status === 'declined' && c.sponsor_note ? [{ at: c.sponsor_at || null, name: c.sponsor_name || 'راعي المبادرة', reason: c.sponsor_note }] : [];
    // إعادة محسوبة بلا صف لها (سبقت السجل أو تعذّر كتابتها): موجودة ولا يُعرف سببها
    if (!rows.length && !sponsor.length && Number(c.revisions) > 0) return null;
    const ids = [...new Set(rows.map((x) => x.version_id).filter(Boolean))];
    // تعذّر رقم النسخة لا يُسقط السبب
    const versions = ids.length ? await rowsOf(db.from('capstone_versions').select('id, version').in('id', ids)).catch(() => []) : [];
    const num = new Map(versions.map((v) => [v.id, v.version]));
    const list = newest([...rows.map((x) => ({ at: x.created_at, who: x.author, reason: x.note, version: num.get(x.version_id) })), ...sponsor]);
    return shape(list, await peopleOf(list));
  } catch (e) { return failed(e); }
}

const reqKey = (pid: unknown, rid: unknown) => `${pid}:${rid}`;
/** إعادات متطلبات قائمة المراجعة كلها بقراءة واحدة: يرد دالة الصف، وتعذّرها null لكل صف */
export async function requirementReturns(rows: any[]): Promise<(r: any) => PastReturn[] | null> {
  try {
    const want = new Set(rows.map((r) => reqKey(r.participant_id, r.requirement_id)));
    const ids = [...new Set(rows.map((r) => String(r.participant_id)))];
    const log: any[] = ids.length ? await allFor(ids, () => db.from('audit_log').select('id, entity_id, actor, after, created_at').eq('action', 'requirement.review').eq('after->>status', 'returned')
      .order('created_at', { ascending: false }).order('id'), 'entity_id') : [];
    const by = new Map<string, Raw[]>();
    for (const x of log) {
      const k = reqKey(x.entity_id, x.after?.requirement);
      if (want.has(k)) by.set(k, [...(by.get(k) || []), { at: x.created_at, who: x.actor, reason: x.after?.note || null }]);
    }
    for (const [k, list] of by) by.set(k, newest(list));
    const people = await peopleOf([...by.values()].flat());
    return (r) => shape(by.get(reqKey(r.participant_id, r.requirement_id)) || [], people);
  } catch (e) { failed(e); return () => null; }
}

/** إعادات التقييم الختامي في برنامجه الحالي: سببها لا يبقى إلا في السجل، فالرفع من جديد يُسقط الأصوات */
export async function finalReturns(participantId: string): Promise<PastReturn[] | null> {
  try {
    const rows = await rowsOf(db.from('audit_log').select('actor, after, created_at').eq('entity_id', participantId).eq('action', 'final.return').eq('after->>status', 'returned')
      .order('created_at', { ascending: false }).limit(PAST_RETURNS_MAX));
    const since = rows.length ? await programSinceOf(participantId) : null;
    const list = newest(rows.filter((x) => ofProgram(x.created_at, since)).map((x) => ({ at: x.created_at, who: x.actor, reason: x.after?.note || null })));
    return shape(list, await peopleOf(list));
  } catch (e) { return failed(e); }
}
