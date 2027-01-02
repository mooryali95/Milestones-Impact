// ════════════════════════════════════════════════════════════════
// جهة الشخص وجهة دفعته قرار واحد (تصور ربط الدفعة بالجهة، 2026-12-24)
// ════════════════════════════════════════════════════════════════
// ما تشترك فيه مسارات الإدارة كلها (نقل الجهة، النقل إلى دفعة، قبول طلب الرعاية): فحص مقاعد العقد قبل أي كتابة، والرعاية بعد
// تغيّر الجهة، وإدخال من في المنصة العامة إلى دفعة جهته، وأثر الانتقال الفعلي، ونتيجته كما وقعت. الربط بالرمز والرابط على مساره
// (placeQuietly)، ونطاق البريد يربط ولا ينقل: ليس طلبًا من المشارك ولا قرارًا من الإدارة، فيظهر في قائمة انتظار جهته.
import { allFor, audit, auditMany, closeParticipantWaiting, db, Fail, must } from './core.ts';
import type { Admin } from './admin.ts';
import { missingFunction } from './rpc-missing.ts';
import { holdsSeat, ITEMS, ORG_DECISIONS, type PinResult, pinSponsorResult, recordOrgDecisions, SEAT_BLOCKED, seatsUsed, tookSeat } from './entitlements.ts';
import { placeParticipant } from './cohort-intake.ts';
import { orgCohortState } from './cohort-intake.js';
import { inProgram } from './logic.js';
import { cohortMoved } from './notice-rules.js';
import { localDay } from './org-sponsor.js';

export type MoveOrg = { id: string; name: string; status: string | null; seats: number | null; contract_starts?: string | null; contract_ends?: string | null };
export const orgForMove = async (id: string) => must(await db.from('organizations').select('id, name, status, seats, contract_starts, contract_ends').eq('id', id).maybeSingle()) as MoveOrg | null;

export function refuseInactive(org: MoveOrg) {
  if (org.status === 'inactive') throw new Fail(`الجهة «${org.name}» موقوفة، فلا يُنقل إليها أحد. فعّلها من ملفها أولًا.`, 409, 'org_inactive');
}

// ── مقاعد العقد قبل أي كتابة ──
// دفعة الجهة سعتها مقاعد عقدها وحدها (قرار المالك 2026-12-12)، والنقل اليدوي لا يتجاوزها (قرار المالك 2026-12-24).
// entering: من يدخل دفعتها فيشغل مقعدًا بإلحاقه ولو كان حقه من غيرها. وما سواهم يُربطون بها وحسب، فيحتاج المقعدَ من تُثبَّت رعايته.
// من يشغل مقعدًا سلفًا بالتعريف الواحد (holdsSeat) وحساب الاختبار لا يحتاجان. يعيد المطلوب والمتاح (null: عقد بلا حد مقاعد)
export async function seatRoom(org: MoveOrg, ids: string[], entering: Set<string>): Promise<{ need: number; room: number } | null> {
  if (org.seats == null || !ids.length) return null;
  const room = Math.max(0, org.seats - await seatsUsed(org.id));
  // counting-exempt: صفوف معرّفات اختارها المدير لفحص حاجتها إلى مقعد، لا عدّ
  const people = await allFor(ids, () => db.from('participants').select('id, status, is_test, is_demo').order('id'), 'id');
  const may = people.filter((p: any) => !p.is_test && !p.is_demo && (entering.has(p.id) || inProgram(p.status)));
  // من يُربط بها وحسب: لا يحتاج مقعدًا من له إعفاء منها، أو من غطت بندَيه حقوق تبقى بعد النقل (دفع أو منحة). ورعاية جهة أخرى
  // لا تُعد غطاء: هذا النقل نفسه يسحبها، وإلا سُحبت رعايته ثم رده العقد الممتلئ
  const linked = may.filter((p: any) => !entering.has(p.id)).map((p: any) => p.id);
  const live = linked.length ? await allFor(linked, () => db.from('entitlements').select('id, participant_id, item, source, organization_id').is('revoked_at', null).order('id')) : [];
  const covered = (pid: string) => {
    const mine = live.filter((e: any) => e.participant_id === pid && (e.source !== 'sponsor' || e.organization_id === org.id));
    return mine.some((e: any) => e.source === 'sponsor') || ITEMS.every((x) => mine.some((e: any) => e.item === x));
  };
  const asks = may.filter((p: any) => entering.has(p.id) || !covered(p.id));
  let need = 0;
  for (let i = 0; i < asks.length; i += 20) {
    need += (await Promise.all(asks.slice(i, i + 20).map(async (p: any) => !(await holdsSeat(p.id, org.id))))).filter(Boolean).length;
  }
  return { need, room };
}
export async function refuseNoSeats(org: MoveOrg, ids: string[], entering: Set<string>) {
  const s = await seatRoom(org, ids, entering);
  if (s && s.need > s.room) throw seatsFull(org, s);
  return s;
}
const seatsFull = (org: MoveOrg, s: { need: number; room: number }) =>
  new Fail(`مقاعد عقد «${org.name}» لا تكفي: المطلوب ${s.need} والمتاح ${s.room}. زد المقاعد من ملف الجهة ثم أعد النقل.`, 409, 'seats_full', { ...s, organization: org.name });

/**
 * متسع الدفعة لهذا المشارك قبيل نقله (cohort_has_room): يوقف نقلًا سبقه آخر إلى المقعد بعد الفحص. قراءة بلا قفل، فنقلان في
 * اللحظة نفسها قد يمران معًا بمقعد زائد يظهر في ملف الجهة؛ وإحكامه في transfer_participant نفسها بترحيل لاحق
 */
export async function hasRoomNow(cohortId: string, participantId: string) {
  const { data, error } = await db.rpc('cohort_has_room', { p_cohort: cohortId, p_participant: participantId });
  if (error) { if (missingFunction(error)) return true; throw error; }
  return data !== false;
}

// ── الرعاية بعد تغيّر الجهة ──
// بالترتيب: القرار في سجل كل مشارك (P1-06)، ثم إغلاق الطلب المعلق بلا بريد (كان يحجب طلب الجهة الجديدة، وقد يعيده قبوله إلى جهة
// غادرها)، ثم سحب رعاية غير الجهة الحالية، ثم تثبيت الجديدة (فهرس entitlements_one_live يمنع إعفاءين حيين للبند). والسحب بعد
// ما قد يتعذّر: يبقى أثر النقل المنقطع (unsettled) حتى يُسوّى.
// ids من تغيّرت جهته الآن، وdecided من سُجّل قراره لحظة نقله، وstale من بقي عليه أثر نقل سابق لم يكتمل: قراره مسجل فيُثبَّت بحكمه (auto)
export type Settled = { revoked: number; closed: number; pins: Map<string, PinResult | null> };
export async function settleOrgChange(actor: string, ids: string[], before: Map<string, string | null>, to: string | null, { stale = [], decided = new Set() }: { stale?: string[]; decided?: Set<string> } = {}): Promise<Settled> {
  const every = [...ids, ...stale];
  const undecided = ids.filter((id) => !decided.has(id));
  if (undecided.length) await recordOrgDecisions(actor, undecided, before, to);
  const closed = await closeFormerRequests(actor, every, to);
  let revoked = 0;
  for (let i = 0; i < every.length; i += 150) {
    let q = db.from('entitlements').update({ revoked_at: new Date().toISOString(), revoked_by: actor })
      .in('participant_id', every.slice(i, i + 150)).eq('source', 'sponsor').is('revoked_at', null);
    if (to) q = q.neq('organization_id', to);
    revoked += (must(await q.select('id')) ?? []).length;
  }
  const pins = new Map<string, PinResult | null>();
  if (to) {
    for (const id of ids) pins.set(id, await pinSponsorResult(id));
    for (const id of stale) pins.set(id, await pinSponsorResult(id, { auto: true }));
  }
  return { revoked, closed, pins };
}
// طلبات غير الجهة الحالية، ومعها طلب من كتب اسم جهته ولم تُحدد بعد (organization_id فارغ): حدّدتها الإدارة بهذا النقل، وبقاؤه
// معلقًا يمنع طلب مقعده في جهته (طلب معلق واحد للمشارك). والفك (to فارغة) لا يمس ما لم تُحدد جهته
const formerRequest = (r: any, to: string | null) => (r.organization_id ? r.organization_id !== to : !!to);
async function formerRequests(ids: string[], to: string | null) {
  return (await allFor(ids, () => db.from('sponsor_requests').select('id, participant_id, organization_id').eq('status', 'pending').order('id'))).filter((r: any) => formerRequest(r, to));
}
async function closeFormerRequests(actor: string, ids: string[], to: string | null) {
  const open = (await formerRequests(ids, to)).map((r: any) => String(r.id));
  let n = 0;
  for (let i = 0; i < open.length; i += 150) {
    const rows = (must(await db.from('sponsor_requests').update({ status: 'cancelled', decided_by: actor, decided_at: new Date().toISOString(), reason: 'org_changed' })
      .in('id', open.slice(i, i + 150)).eq('status', 'pending').select('id, participant_id, organization_id')) ?? []) as any[];
    for (const r of rows) await audit('admin', actor, 'sponsor.auto_close', 'participants', r.participant_id, null, { org: r.organization_id, why: 'org_changed', requests: [r.id] });
    n += rows.length;
  }
  return n;
}
type Ties = { sponsored: Set<string>; requests: number; from: Map<string, string> };
/** عليه أثر من جهة غير الجهة الهدف: إعفاء حي منها، أو طلب معلق. sponsored وrequests لنص السؤال، وfrom جهة الأثر لكل منهم */
export async function formerTies(ids: string[], orgId: string): Promise<Ties> {
  const out: Ties = { sponsored: new Set(), requests: 0, from: new Map() };
  if (!ids.length) return out;
  const [ents, reqs] = await Promise.all([
    allFor(ids, () => db.from('entitlements').select('id, participant_id, organization_id').eq('source', 'sponsor').is('revoked_at', null).neq('organization_id', orgId).order('id')),
    formerRequests(ids, orgId),
  ]);
  for (const r of [...reqs, ...ents] as any[]) if (r.organization_id) out.from.set(r.participant_id, r.organization_id);
  return { ...out, sponsored: new Set(ents.map((r: any) => String(r.participant_id))), requests: reqs.length };
}
/**
 * من هو من الجهة سلفًا ولم يكتمل نقله إليها. stale: عليه أثر جهة سابقة وقراره مسجل (أو لم تنقله الإدارة)، فيُثبَّت بحكمه.
 * وmissing: نقلته الإدارة وانقطع نقله قبل تسجيل قراره، فيُسجَّل الآن من جهته السابقة ويُثبَّت كمن انتقل للتو. يُعرف بأثر الجهة
 * السابقة، أو بإلحاق يدوي بها أحدث من كل قرار جهة وكل رعاية منها؛ ومن سُحبت رعايته بعد إلحاقه لا تعود إليه
 */
export async function unsettled(ids: string[], orgId: string): Promise<{ stale: string[]; missing: Map<string, string | null> }> {
  const missing = new Map<string, string | null>();
  if (!ids.length) return { stale: [], missing };
  const [{ from }, people, log, placed, mine] = await Promise.all([
    formerTies(ids, orgId),
    // counting-exempt: صفوف معرّفات النقل نفسه، لا عدّ
    allFor(ids, () => db.from('participants').select('id, org_via').order('id'), 'id'),
    allFor(ids, () => db.from('audit_log').select('id, entity_id, after, created_at').eq('entity', 'participants').in('action', ORG_DECISIONS).order('id'), 'entity_id'),
    allFor(ids, () => db.from('cohort_placements').select('id, participant_id, created_at').eq('source', 'manual').eq('organization_id', orgId).order('id')),
    allFor(ids, () => db.from('entitlements').select('id, participant_id, created_at, revoked_at').eq('source', 'sponsor').eq('organization_id', orgId).order('id')),
  ]);
  const at = (x: unknown) => Date.parse(String(x || '')) || 0;
  const latest = (rows: any[], pid: string, key = 'participant_id') => rows.filter((r) => r[key] === pid).sort((a, b) => at(b.created_at) - at(a.created_at))[0];
  for (const p of people as any[]) {
    const last = latest(log, p.id, 'entity_id');
    if (p.org_via !== 'admin' || last?.after?.org === orgId) continue;
    const place = at(latest(placed, p.id)?.created_at);
    const own = mine.filter((e: any) => e.participant_id === p.id);
    const cut = place > at(last?.created_at) && own.every((e: any) => place > Math.max(at(e.created_at), at(e.revoked_at))) && (!!last || !own.length);
    if (from.has(p.id) || cut) missing.set(p.id, from.get(p.id) ?? last?.after?.org ?? null);
  }
  return { stale: [...from.keys()].filter((id) => !missing.has(id)), missing };
}

// ── من في المنصة العامة إلى دفعة جهته ──
// بشروط الترقية القائمة نفسها (promote_from_platform): متسع، ولا إنجاز على برنامج آخر. وبعد تثبيت الرعاية وحده: من رعايته معلقة
// (مقاعد أو مدة العقد) أو خارج البرنامج يبقى حيث هو. place_participant لا ترقّي بالمصدر manual، فتُنادى الترقية نفسها.
// لا يرمي: الربط تم، وتعذّر الإلحاق يُسجَّل ويظهر صاحبه في قائمة انتظار جهته
export async function placeAfterLink(id: string, actor: string, pin: PinResult | null): Promise<{ cohort_id: string | null; outcome: string }> {
  if (!tookSeat(pin) && pin !== 'covered') return { cohort_id: null, outcome: 'held' };
  try {
    const got = await placeParticipant(id, 'manual', null, actor);
    if (got?.outcome !== 'already') return got || { cohort_id: null, outcome: 'none' };
    const { data, error } = await db.rpc('promote_from_platform', { p_participant: id, p_source: 'manual', p_wanted: null, p_actor: actor });
    if (error) { if (missingFunction(error)) return got; throw error; }
    const r = Array.isArray(data) ? data[0] : data;
    return r ? { cohort_id: r.cohort_id || null, outcome: String(r.outcome || 'none') } : got;
  } catch (e) {
    console.error('place after link:', e);
    await audit('system', id, 'cohort.place-failed', 'participants', id, null, { source: 'manual', wanted: null, error: String((e as Error)?.message || e) }).catch(() => {});
    return { cohort_id: null, outcome: 'failed' };
  }
}

// ── أثر الانتقال الفعلي إلى دفعة أخرى، أيًا كان مساره ──
// تمديد مواعيد المراحل مُنح لنافذة الدفعة السابقة فيُلغى (قرار المالك 2026-12-17)، و«ينتظرك» القديم يُغلق، وسطر واحد للمشارك
// داخل المنصة بلا بريد. لا يرمي شيء منه: النقل تم
/** from: دفعة كل واحد قبل النقل إن عُرفت، لسطر السجل «من كذا إلى كذا» */
export async function afterCohortMove(a: Pick<Admin, 'email'>, ids: string[], cohortId: string, from: Map<string, string | null> = new Map()) {
  if (!ids.length) return;
  try {
    const c = must(await db.from('cohorts').select('id, name, program_id, organization_id').eq('id', cohortId).maybeSingle()) as any;
    if (!c) return;
    const { clearStageExtensions } = await import('./programs.ts');
    await clearStageExtensions(a as Admin, ids, c);
    // معرّفات وحدها في السجل، والاسم يُقرأ عند العرض
    await auditMany(ids.map((id) => ({ actorType: 'admin' as const, actor: a.email, action: 'participant.cohort', entity: 'participants', entityId: id, before: from.get(id) ? { cohort_id: from.get(id) } : null, after: { cohort_id: c.id } }))).catch((e) => console.error('cohort move audit:', (e as Error)?.message || e));
    const { record } = await import('./observations.ts');
    const at = new Date().toISOString();
    for (let i = 0; i < ids.length; i += 20) {
      await Promise.all(ids.slice(i, i + 20).map(async (id) => {
        await closeParticipantWaiting(id);
        // نقل ثانٍ قبل أن يقرأ الأول: يبقى الأخير وحده أمامه، فلا سطران يسميان دفعتين
        await db.from('participant_observations').update({ acknowledged_at: at }).eq('participant_id', id).eq('code', 'cohort_moved').is('acknowledged_at', null);
        await record(id, { code: 'cohort_moved', ref: `${c.id}:${at}`, ...cohortMoved(c.name) });
      }));
    }
  } catch (e) { console.error('after cohort move:', (e as Error)?.message || e); }
}

// ── النتيجة كما وقعت ──
// دفعة كل مشارك بعد الفعل: من دخل دفعة جهته، ومن بقي ولماذا (رموز STAY_REASON_AR في cohort-intake.js)
// held: من دخلها ورعايته تنتظر قرارًا (مدة العقد أو مقاعده)، فلا يُقرأ دخوله اكتمالًا
export type MoveResult = { joined: number; stayed: number; held: number; reasons: Record<string, number> };
export async function moveResult(ids: string[], orgId: string, pins: Map<string, PinResult | null>): Promise<MoveResult> {
  const out: MoveResult = { joined: 0, stayed: 0, held: 0, reasons: {} };
  if (!ids.length) return out;
  // counting-exempt: صفوف من شملهم الفعل نفسه
  const people = await allFor(ids, () => db.from('participants').select('id, is_test').order('id'), 'id');
  const enr = (await allFor(ids, () => db.from('enrollments').select('participant_id, cohort_id, status').order('participant_id').order('cohort_id'))).filter((e: any) => e.status !== 'withdrawn');
  const cohorts = await allFor([...new Set(enr.map((e: any) => e.cohort_id))] as string[], () => db.from('cohorts').select('id, organization_id, is_default').order('id'), 'id');
  // آخر سبب بقاء مسجل لكل منهم في هذه الجهة
  const log = await allFor(ids, () => db.from('cohort_placements').select('participant_id, reason, created_at').eq('organization_id', orgId).eq('outcome', 'overflow').order('created_at')).catch(() => []);
  const why = new Map(log.map((r: any) => [r.participant_id, r.reason]));
  for (const p of people as any[]) {
    const c = cohorts.find((x: any) => x.id === enr.find((e: any) => e.participant_id === p.id)?.cohort_id) || null;
    const state = orgCohortState(orgId, c);
    const pin = pins.get(p.id) ?? null;
    const held = !!pin && SEAT_BLOCKED.includes(pin);
    if (state === 'match') { out.joined += 1; if (held) out.held += 1; continue; }
    out.stayed += 1;
    const code = state === 'private' ? 'private' : state === 'mismatch' ? 'other_org' : pin === 'out' ? 'out' : held ? 'held' : p.is_test ? 'test' : why.get(p.id) || 'pending';
    out.reasons[code] = (out.reasons[code] || 0) + 1;
  }
  return out;
}

export const pinned = (pins: Map<string, PinResult | null>) => [...pins.values()].filter((r) => tookSeat(r)).length;
export const heldPins = (pins: Map<string, PinResult | null>) => [...pins.values()].filter((r) => r && SEAT_BLOCKED.includes(r)).length;
/** نقل توقف في منتصفه: من انتقل تمت تسويته، والباقون كما كانوا */
export const partialMove = (done: number, total: number, full = false) => new Fail(
  `نُقل ${done} من ${total} ثم ${full ? 'امتلأت مقاعد العقد. زد المقاعد من ملف الجهة ثم انقل الباقين.' : 'تعذّر الباقي. أعد المحاولة للباقين.'}`, 409, 'partial_move', { moved: done, total });

/** مدة العقد بيوم المنصة: before لم يبدأ، after انتهى. لا تمنع النقل، وتُذكر في سؤاله */
export function contractTerm(org: MoveOrg): 'before' | 'after' | null {
  const today = localDay() as string;
  return org.contract_starts && today < org.contract_starts ? 'before' : org.contract_ends && today > org.contract_ends ? 'after' : null;
}
