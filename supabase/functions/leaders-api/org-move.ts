// ════════════════════════════════════════════════════════════════
// جهة الشخص وجهة دفعته قرار واحد (تصور ربط الدفعة بالجهة، 2026-12-24)
// ════════════════════════════════════════════════════════════════
// ما تشترك فيه مسارات الإدارة كلها (نقل الجهة، النقل إلى دفعة، قبول طلب الرعاية): فحص مقاعد العقد قبل أي كتابة، والرعاية بعد
// تغيّر الجهة، وإدخال من في المنصة العامة إلى دفعة جهته، وأثر الانتقال الفعلي، ونتيجته كما وقعت. الربط بالرمز والرابط على مساره
// (placeQuietly)، ونطاق البريد يربط ولا ينقل: ليس طلبًا من المشارك ولا قرارًا من الإدارة، فيظهر في قائمة انتظار جهته.
import { allFor, audit, closeParticipantWaiting, db, Fail, must } from './core.ts';
import type { Admin } from './admin.ts';
import { missingFunction } from './rpc-missing.ts';
import { holdsSeat, needsSeat, type PinResult, pinSponsorResult, recordOrgDecisions, SEAT_BLOCKED, seatsUsed, tookSeat } from './entitlements.ts';
import { placeParticipant } from './cohort-intake.ts';
import { orgCohortState } from './cohort-intake.js';
import { inProgram } from './logic.js';
import { cohortMoved } from './notice-rules.js';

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
  let need = 0;
  for (let i = 0; i < may.length; i += 20) {
    need += (await Promise.all(may.slice(i, i + 20).map(async (p: any) => !(await holdsSeat(p.id, org.id)) && (entering.has(p.id) || await needsSeat(p.id, org.id))))).filter(Boolean).length;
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

/** متسع الدفعة لهذا المشارك لحظة نقله (cohort_has_room): نقل آخر سبق إلى المقعد بعد الفحص لا يُتجاوز به العقد */
export async function hasRoomNow(cohortId: string, participantId: string) {
  const { data, error } = await db.rpc('cohort_has_room', { p_cohort: cohortId, p_participant: participantId });
  if (error) { if (missingFunction(error)) return true; throw error; }
  return data !== false;
}

// ── الرعاية بعد تغيّر الجهة ──
// بالترتيب: سحب رعاية غير الجهة الحالية (فهرس entitlements_one_live يمنع إعفاءين حيين للبند)، ثم إغلاق طلبها المعلق بلا بريد
// (كان يبقى فيحجب طلب الجديدة، وقد يعيده قبوله إلى جهة غادرها)، ثم القرار في سجل كل مشارك (P1-06)، ثم تثبيت الجديدة.
// قابلة للإعادة بعد انقطاع: ids من تغيّرت جهته الآن، وstale من بقي عليه إعفاء جهة سابقة من نقل لم يكتمل، فلا يُسجَّل له قرار
// جديد ويُثبَّت بحكم القرار السابق (auto)
export type Settled = { revoked: number; closed: number; pins: Map<string, PinResult | null> };
export async function settleOrgChange(actor: string, ids: string[], before: Map<string, string | null>, to: string | null, stale: string[] = []): Promise<Settled> {
  const every = [...ids, ...stale];
  let revoked = 0;
  for (let i = 0; i < every.length; i += 150) {
    let q = db.from('entitlements').update({ revoked_at: new Date().toISOString(), revoked_by: actor })
      .in('participant_id', every.slice(i, i + 150)).eq('source', 'sponsor').is('revoked_at', null);
    if (to) q = q.neq('organization_id', to);
    revoked += (must(await q.select('id')) ?? []).length;
  }
  const closed = await closeFormerRequests(actor, every, to);
  if (ids.length) await recordOrgDecisions(actor, ids, before, to);
  const pins = new Map<string, PinResult | null>();
  if (to) {
    for (const id of ids) pins.set(id, await pinSponsorResult(id));
    for (const id of stale) pins.set(id, await pinSponsorResult(id, { auto: true }));
  }
  return { revoked, closed, pins };
}
async function closeFormerRequests(actor: string, ids: string[], to: string | null) {
  let n = 0;
  for (let i = 0; i < ids.length; i += 150) {
    let q = db.from('sponsor_requests').update({ status: 'cancelled', decided_by: actor, decided_at: new Date().toISOString(), reason: 'org_changed' })
      .in('participant_id', ids.slice(i, i + 150)).eq('status', 'pending').not('organization_id', 'is', null);
    if (to) q = q.neq('organization_id', to);
    const rows = (must(await q.select('id, participant_id, organization_id')) ?? []) as any[];
    for (const r of rows) await audit('admin', actor, 'sponsor.auto_close', 'participants', r.participant_id, null, { org: r.organization_id, why: 'org_changed', requests: [r.id] });
    n += rows.length;
  }
  return n;
}
/** من جهته الهدف سلفًا وعليه إعفاء حي من جهة أخرى: نقل سابق انقطع قبل تسوية رعايته */
export async function staleSponsored(ids: string[], orgId: string): Promise<string[]> {
  if (!ids.length) return [];
  const rows = await allFor(ids, () => db.from('entitlements').select('id, participant_id').eq('source', 'sponsor').is('revoked_at', null).neq('organization_id', orgId).order('id'));
  return [...new Set(rows.map((r: any) => String(r.participant_id)))] as string[];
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
export async function afterCohortMove(a: Pick<Admin, 'email'>, ids: string[], cohortId: string) {
  if (!ids.length) return;
  try {
    const c = must(await db.from('cohorts').select('id, name, program_id, organization_id').eq('id', cohortId).maybeSingle()) as any;
    if (!c) return;
    const { clearStageExtensions } = await import('./programs.ts');
    await clearStageExtensions(a as Admin, ids, c);
    const { record } = await import('./observations.ts');
    const at = new Date().toISOString();
    for (const id of ids) {
      await closeParticipantWaiting(id);
      await record(id, { code: 'cohort_moved', ref: `${c.id}:${at}`, ...cohortMoved(c.name) });
    }
  } catch (e) { console.error('after cohort move:', (e as Error)?.message || e); }
}

// ── النتيجة كما وقعت ──
// دفعة كل مشارك بعد الفعل: من دخل دفعة جهته، ومن بقي ولماذا (رموز STAY_REASON_AR في cohort-intake.js)
export type MoveResult = { joined: number; stayed: number; reasons: Record<string, number> };
export async function moveResult(ids: string[], orgId: string, pins: Map<string, PinResult | null>): Promise<MoveResult> {
  const out: MoveResult = { joined: 0, stayed: 0, reasons: {} };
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
    if (state === 'match') { out.joined += 1; continue; }
    out.stayed += 1;
    const pin = pins.get(p.id) ?? null;
    const code = state === 'private' ? 'private' : state === 'mismatch' ? 'other_org' : pin === 'out' ? 'out' : pin && SEAT_BLOCKED.includes(pin) ? 'held' : p.is_test ? 'test' : why.get(p.id) || 'pending';
    out.reasons[code] = (out.reasons[code] || 0) + 1;
  }
  return out;
}

export const pinned = (pins: Map<string, PinResult | null>) => [...pins.values()].filter((r) => tookSeat(r)).length;
export const heldPins = (pins: Map<string, PinResult | null>) => [...pins.values()].filter((r) => r && SEAT_BLOCKED.includes(r)).length;
/** نقل توقف في منتصفه: من انتقل تمت تسويته، والباقون كما كانوا */
export const partialMove = (done: number, total: number, full = false) => new Fail(
  `نُقل ${done} من ${total} ثم ${full ? 'امتلأت مقاعد العقد. زد المقاعد من ملف الجهة ثم انقل الباقين.' : 'تعذّر الباقي. أعد المحاولة للباقين.'}`, 409, 'partial_move', { moved: done, total });
