// قراءة «مبادرة بدأت في جهة سابقة» (prior-org.js) لمشاركين بأعينهم. يقرؤها كل ما تراه الجهة من المبادرات: السجل والإحصاء والوثيقة
// والتنزيل والأثر وصف الدفعة، جاريةً كانت أو مؤرشفة، فلا يُحكم بقاعدتين. تعذّر القراءة يحجب ولا يكشف
import { allFor, db, must } from './core.ts';
import { CHARTER_KEY } from './capstone.js';
import { initiativeStart, priorOrg } from './prior-org.js';

type Row = Record<string, any>;
type Move = { from: string | null; at: string };
export type Prior = Map<string, { done: boolean }>;
const uniq = (xs: unknown[]) => [...new Set(xs.filter(Boolean))] as string[];
const ms = (v: unknown) => Date.parse(String(v || ''));

// نقلات كل مشارك من سجل التغييرات، ومعها ما دُمج فيه من حسابات: النقل لا يُكتب عند الدمج، وجهة الحساب المدموج هي جهة ما جاء منه
async function historyOf(ids: string[]) {
  const logOf = async (who: string[]) => (await allFor(who, () => db.from('audit_log').select('id, entity_id, before, created_at').eq('entity', 'participants').in('action', ['participant.org', 'sponsor.approve']).order('id'), 'entity_id'))
    .filter((m: Row) => m.before?.org);
  // الغالب لم ينتقل ولم يُدمج: يُحسم بهاتين القراءتين وحدهما
  const mergedInto = async (who: string[]) => (await allFor(who, () => db.from('participant_merges').select('id, kept_id, merged_id, created_at, restored_at').order('id'), 'kept_id')).filter((m: Row) => !m.restored_at);
  const [log, direct] = await Promise.all([logOf(ids), mergedInto(ids)]);
  // وحساب مدموج قد دُمج فيه غيره قبله: يُتبع إلى آخره
  const live: Row[] = [...direct], seen = new Set<string>(ids);
  for (let next = uniq(direct.map((m: Row) => m.merged_id)).filter((id) => !seen.has(id)); next.length;) {
    next.forEach((id) => seen.add(id));
    const more = await mergedInto(next);
    live.push(...more);
    next = uniq(more.map((m: Row) => m.merged_id)).filter((id) => !seen.has(id));
  }
  const from = uniq(live.map((m: Row) => m.merged_id));
  const [older, accounts] = from.length ? await Promise.all([logOf(from),
    // counting-exempt: جهة الحسابات المدموجة بمعرّفاتها، لا عدّ
    allFor(from, () => db.from('participants').select('id, organization_id').order('id'), 'id')]) : [[], []];
  const rows = [...log, ...older];
  const moves = (id: string): Move[] => rows.filter((m: Row) => m.entity_id === id).map((m: Row) => ({ from: m.before.org, at: m.created_at }));
  return { who: uniq([...log.map((m: Row) => m.entity_id), ...direct.map((m: Row) => m.kept_id)]), moves, merges: live, orgOf: (id: string) => accounts.find((p: Row) => p.id === id)?.organization_id || null };
}

type Item = { key: string; pid: string; org: string | null; cap: Row | null; card: Row | null; after: number; before: number; ref: string };
/** الحكم على مبادرات بعينها، جارية أو مؤرشفة. after وbefore: بين أي تصفيرين عاشت، فنقاط بطاقة سبقتها ليست لها */
async function judge(items: Item[], h: Awaited<ReturnType<typeof historyOf>>): Promise<Prior> {
  const out: Prior = new Map();
  const cards = uniq(items.map((x) => x.card?.id)), pids = uniq(items.map((x) => x.pid)), mids = uniq(h.merges.map((m: Row) => m.id));
  const [reviews, points, brought] = await Promise.all([
    // أوقات البطاقة تُكتب من جديد مع كل حفظ، فيُقرأ معها ما لا يتغير: أول مراجعة لها، وأول نقاطها
    allFor(cards, () => db.from('audit_log').select('id, entity_id, created_at').eq('entity', 'model_submissions').eq('action', 'submission.review').order('id'), 'entity_id'),
    allFor(pids, () => db.from('points_ledger').select('participant_id, ref_id, created_at').eq('source', 'model').order('created_at')),
    allFor(mids, () => db.from('participant_merge_rows').select('id, merge_id, kind, tbl, ref').in('tbl', ['leaders.capstones', 'leaders.model_submissions', 'leaders.capstone_resets']).eq('col', 'participant_id').order('id'), 'merge_id'),
  ]);
  for (const x of items) {
    const first = [...reviews.filter((r: Row) => r.entity_id === x.card?.id), ...points.filter((r: Row) => r.participant_id === x.pid && x.card?.model_id && r.ref_id === x.card.model_id && ms(r.created_at) > x.after && ms(r.created_at) <= x.before)].map((r: Row) => r.created_at);
    // مبادرة ثانية لا نقاط لبطاقتها (النقاط مرة لكل نموذج) ولا مراجعة بعد: لا يُعرف من بدئها إلا أنه بعد تأريخ السابقة، فيُؤخذ به ولا يُكشف
    if (!first.length && x.card && x.after) first.push(new Date(x.after).toISOString());
    // المبادرة جاءت من حساب مدموج: جهته ونقلاته قبل الدمج هي تاريخها، لا نقلات الحساب الباقي. وما حُذف عند الدمج (kind deleted) لم يأت بشيء
    const from = (acc: string, until: number) => h.merges.filter((g: Row) => g.kept_id === acc && ms(g.created_at) < until && brought.some((r: Row) => r.merge_id === g.id && r.kind !== 'deleted'
      && (r.ref?.pk?.id === x.ref || (!!x.card?.id && r.ref?.pk?.id === x.card.id) || (r.tbl === 'leaders.capstones' && x.ref === x.pid && ms(g.created_at) > x.after)))).sort((a: Row, b: Row) => ms(b.created_at) - ms(a.created_at))[0];
    const trail = (acc: string, until: number): Move[] => {
      const m = from(acc, until), own = h.moves(acc).filter((v) => ms(v.at) < until);
      return m ? [...trail(m.merged_id, ms(m.created_at)), { from: h.orgOf(m.merged_id), at: m.created_at }, ...own.filter((v) => ms(v.at) > ms(m.created_at))] : own;
    };
    const moves = trail(x.pid, Infinity);
    const r = priorOrg({ org: x.org, approved_at: x.cap?.approved_at || null, start: initiativeStart(x.cap, x.card, first), moves });
    if (r) out.set(x.key, r);
  }
  return out;
}

const CARD = 'id, participant_id, model_id, submitted_at, reviewed_at, previous_at, updated_at, learning_models!inner(key)';
/** المبادرة الجارية لكل من ids التي بدأت في غير جهته الآن، وهل اعتُمدت قبل خروجه منها */
export async function priorOrgOf(ids: string[]): Promise<Prior> {
  const want = uniq(ids);
  if (!want.length) return new Map();
  let hide = want;
  try {
    const h = await historyOf(want);
    hide = h.who;
    if (!hide.length) return new Map();
    const [people, caps, cards, resets] = await Promise.all([
      // counting-exempt: جهة مشاركين قرأهم المستدعي بقاعدته، لا عدّ
      allFor(hide, () => db.from('participants').select('id, organization_id').order('id'), 'id'),
      allFor(hide, () => db.from('capstones').select('participant_id, created_at, submitted_at, approved_at').order('participant_id')),
      allFor(hide, () => db.from('model_submissions').select(CARD).eq('learning_models.key', CHARTER_KEY).order('participant_id')),
      allFor(hide, () => db.from('capstone_resets').select('participant_id, created_at').order('created_at')),
    ]);
    return await judge(hide.map((pid) => ({ key: pid, pid, ref: pid, org: people.find((p: Row) => p.id === pid)?.organization_id || null,
      cap: caps.find((c: Row) => c.participant_id === pid) || null, card: cards.find((c: Row) => c.participant_id === pid) || null,
      after: Math.max(0, ...resets.filter((r: Row) => r.participant_id === pid).map((r: Row) => ms(r.created_at))), before: Infinity })), h);
  } catch (e) {
    console.error('prior org:', (e as Error)?.message || e);
    return new Map(hide.map((id) => [id, { done: false }]));
  }
}

/** من مبادرات مؤرشفة (archive_id) لمشاركين في orgId: ما بدأ منها في جهة غيرها. المفتاح معرّف الأرشيف */
export async function priorArchives(rows: { archive_id: string; participant_id: string }[], orgId: string): Promise<Prior> {
  if (!rows.length) return new Map();
  let hide = rows;
  try {
    const h = await historyOf(uniq(rows.map((r) => r.participant_id)));
    hide = rows.filter((r) => h.who.includes(r.participant_id));
    if (!hide.length) return new Map();
    const [all, charter] = await Promise.all([
      allFor(uniq(hide.map((r) => r.participant_id)), () => db.from('capstone_resets').select('id, participant_id, created_at, capstone:archived->capstone, submissions:archived->submissions').order('created_at')),
      db.from('learning_models').select('id').eq('key', CHARTER_KEY).maybeSingle(),
    ]);
    const model = (must(charter) as Row | null)?.id || null;
    if (!model) throw new Error('no charter model');
    return await judge(hide.map((r) => {
      const a = all.find((x: Row) => x.id === r.archive_id) as Row;
      const earlier = all.filter((x: Row) => x.participant_id === r.participant_id && ms(x.created_at) < ms(a.created_at)).map((x: Row) => ms(x.created_at));
      return { key: r.archive_id, pid: r.participant_id, ref: r.archive_id, org: orgId, cap: a.capstone || null, card: (a.submissions || []).find((s: Row) => s.model_id === model) || null, after: Math.max(0, ...earlier), before: ms(a.created_at) };
    }), h);
  } catch (e) {
    console.error('prior archives:', (e as Error)?.message || e);
    return new Map(hide.map((r) => [r.archive_id, { done: false }]));
  }
}
