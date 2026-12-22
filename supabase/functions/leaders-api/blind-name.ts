// أسماء المشاركين المحايدة عند المحكّم والرأي الثاني من القاعدة (المنطق في blind-name.js). بلا ترحيل: الرقم يُحسب من صفوف
// الإسناد القائمة. تعذّر القراءة أو غياب الجدول: «مشارك» بلا رقم، ولا يرجع الاسم أبدًا.
import { all, db, Fail } from './core.ts';
import { missingColumn, missingTable } from './missing-column.ts';
import { blindLabel, blindNumbers } from './blind-name.js';
import { BLIND_AR, PANEL_AR } from './labels.js';

type Row = Record<string, any>;
const soft = async (what: string, read: () => Promise<Row[]>): Promise<Row[]> => { try { return await read(); } catch (e) { console.error(`blind names ${what}:`, (e as Error)?.message || e); return []; } };

/** أسماء بنود اللجان لدفعات بعينها: كل إسنادات الدفعة تُقرأ (لا إسنادات الخبير وحده)، فالرقم واحد عند كل اللجنة */
export async function panelNames(cohortIds: (string | null | undefined)[]): Promise<(cohortId: string | null | undefined, pid: string | null | undefined) => string> {
  const ids = [...new Set(cohortIds.filter(Boolean))] as string[];
  const rows = ids.length ? await soft('panel', () => all((f, t) => db.from('panel_assignments').select('id, participant_id, version_id, cohort_id, created_at').in('cohort_id', ids).order('created_at').order('id').range(f, t))) : [];
  const by = new Map(ids.map((id) => [id, blindNumbers(rows.filter((r) => r.cohort_id === id).map((r) => ({ ...r, participant_id: r.participant_id, seed: r.version_id })))]));
  return (cohortId, pid) => blindLabel(by.get(String(cohortId || ''))?.get(String(pid || '')));
}

/** اسم مشارك واحد في لجنة دفعته، للإشعار وفتح البند. بلا دفعة: دفعة أحدث إسناد له */
export async function panelNameOf(pid: string | null | undefined, cohortId: string | null = null): Promise<string> {
  if (!pid) return BLIND_AR.unknown;
  const c = cohortId || (await soft('cohort', async () => {
    const r: any = await db.from('panel_assignments').select('cohort_id, created_at').eq('participant_id', pid).order('created_at', { ascending: false }).limit(1);
    if (r.error) throw r.error;
    return r.data || [];
  }))[0]?.cohort_id;
  return c ? (await panelNames([c]))(c, pid) : BLIND_AR.unknown;
}

/** أسماء طلبات الرأي الثاني لخبير واحد، من كل طلباته (لا المفتوح وحده) فلا يتغير رقم بإغلاق غيره */
export async function secondNames(expertId: string): Promise<(pid: string | null | undefined) => string> {
  const rows = await soft('second', () => all((f, t) => db.from('capstone_second_opinions').select('id, participant_id, created_at').eq('expert_id', expertId).order('created_at').order('id').range(f, t)));
  const by = blindNumbers(rows.map((r) => ({ ...r, participant_id: r.participant_id, seed: r.id })));
  return (pid) => blindLabel(by.get(String(pid || '')));
}

// مفتاح صف المشارك المحجوب عن المحكّم في مسارات الفريق: معرّف بند من اللجنة أو الرأي الثاني لا معرّف المشارك، فلا يُطابَق الاسم
// المحايد بصاحبه من شاشة أخرى تحمل المعرّف والاسم معًا. يفتحه الخادم وحده (pidOfKey)
const KEY = /^item-([0-9a-f-]{36})$/i;
export const isBlindKey = (v: unknown) => KEY.test(String(v || ''));
const strict = (r: any): Row[] => { if (r.error) { if (missingTable(r.error) || missingColumn(r.error)) return []; throw new Fail(BLIND_AR.busy, 503, 'busy'); } return r.data || []; };

/** مفتاح كل مشارك محجوب عند هذا الخبير: بنده في اللجنة، وإلا طلب الرأي الثاني، وإلا أول بند له في لجنة (رئيسها بلا بند له). تعذّر القراءة يرمي */
export async function blindKeysFor(expertId: string, pids: string[]): Promise<Map<string, string>> {
  if (!pids.length) return new Map();
  const [pa, so]: any[] = await Promise.all([
    db.from('panel_assignments').select('id, participant_id, expert_id, status, created_at').in('participant_id', pids).order('created_at').order('id'),
    db.from('capstone_second_opinions').select('id, participant_id, created_at').eq('expert_id', expertId).in('participant_id', pids).order('created_at').order('id')]);
  const panel = strict(pa), out = new Map<string, string>();
  for (const r of [...panel.filter((x) => x.expert_id === expertId && x.status !== 'released'), ...strict(so), ...panel]) if (!out.has(r.participant_id)) out.set(r.participant_id, `item-${r.id}`);
  return out;
}
/** معرّف المشارك من مفتاح صفه المحجوب. ما سواه يعود كما هو */
export async function pidOfKey(expertId: string, key: unknown): Promise<string> {
  const m = KEY.exec(String(key || ''));
  if (!m) return String(key || '');
  const [pa, so]: any[] = await Promise.all([db.from('panel_assignments').select('participant_id').eq('id', m[1]).maybeSingle(), db.from('capstone_second_opinions').select('participant_id').eq('id', m[1]).eq('expert_id', expertId).maybeSingle()]);
  for (const r of [pa, so]) strict({ ...r, data: null });
  return String(pa.data?.participant_id || so.data?.participant_id || '');
}

/** الاسم المحايد لمشارك في مسارات الفريق لمحكّم مستقل عليه: رقمه في اللجنة، وإلا رقمه في طلبات الرأي الثاني، وإلا رقمه في لجنة يرأسها */
export async function blindNamesFor(expertId: string, pids: string[]): Promise<Map<string, string>> {
  if (!pids.length) return new Map();
  const mine = await soft('mine', async () => {
    const r: any = await db.from('panel_assignments').select('participant_id, cohort_id').eq('expert_id', expertId).in('participant_id', pids).neq('status', 'released');
    if (r.error) throw r.error;
    return r.data || [];
  });
  const cohortOf = new Map(mine.map((r) => [r.participant_id as string, r.cohort_id as string]));
  const rest = pids.filter((id) => !cohortOf.has(id));
  const [second, chaired] = rest.length ? await Promise.all([secondNames(expertId), soft('chaired', async () => {
    const r: any = await db.from('panel_assignments').select('participant_id, cohort_id').in('participant_id', rest).order('created_at', { ascending: false });
    if (r.error) throw r.error;
    return r.data || [];
  })]) : [null, [] as Row[]];
  const chairedIn = new Map(chaired.map((r) => [r.participant_id as string, r.cohort_id as string]));
  const panel = await panelNames([...cohortOf.values(), ...chairedIn.values()]);
  return new Map(pids.map((id) => {
    if (cohortOf.has(id)) return [id, panel(cohortOf.get(id), id)];
    const own = second ? second(id) : BLIND_AR.unknown;
    return [id, own !== BLIND_AR.unknown ? own : panel(chairedIn.get(id), id)];
  }));
}

// عنوان حمل اسمًا قبل حجبه: يُعرف حدثه من أوله، ويُعاد باسمه المحايد. العنوان المحايد أو الذي بلا اسم يبقى كما هو
const NOTES = Object.values(PANEL_AR.notes) as { title: (n: string) => string }[];
const NEUTRAL = new RegExp(`${BLIND_AR.unknown}( \\d+)?$`);
const ITEM = /^panel:([as]):(.+)$/;
export const reTitle = (title: string, name: string): string => {
  const t = String(title || '');
  const hit = NOTES.map((n) => n.title('')).filter((head) => t.startsWith(head)).sort((a, b) => b.length - a.length)[0];
  const note = hit ? NOTES.find((n) => n.title('') === hit) : null;
  return note ? note.title(name) : PANEL_AR.title;
};

/** رسائل اللجنة المحفوظة قبل الحجب تُعرض باسمها المحايد عند القراءة، بلا كتابة على الصف */
export async function blindNoteTitles<T extends Row>(items: T[]): Promise<T[]> {
  const old = items.filter((i) => i.category === 'panel' && ITEM.test(String(i.ref || '')) && !NEUTRAL.test(String(i.title || '')));
  if (!old.length) return items;
  const key = (i: Row, kind: string) => { const m = ITEM.exec(String(i.ref)); return m && m[1] === kind ? m[2] : null; };
  const read = (col: string, ids: string[]) => (ids.length ? soft('notes', async () => {
    const r: any = await db.from('panel_assignments').select('id, version_id, participant_id, cohort_id').in(col, ids);
    if (r.error) throw r.error;
    return r.data || [];
  }) : Promise.resolve([] as Row[]));
  const pick = (kind: string) => [...new Set(old.map((i) => key(i, kind)).filter(Boolean))] as string[];
  const [byItem, byVersion] = await Promise.all([read('id', pick('a')), read('version_id', pick('s'))]);
  const names = await panelNames([...byItem, ...byVersion].map((r) => r.cohort_id));
  const at = new Map<string, Row>([...byItem.map((r) => [`a:${r.id}`, r] as [string, Row]), ...byVersion.map((r) => [`s:${r.version_id}`, r] as [string, Row])]);
  return items.map((i) => {
    if (!old.includes(i)) return i;
    const m = ITEM.exec(String(i.ref))!;
    const a = at.get(`${m[1]}:${m[2]}`);
    return { ...i, title: reTitle(i.title, a ? names(a.cohort_id, a.participant_id) : BLIND_AR.unknown) };
  });
}
