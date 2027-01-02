// جهة الشخص وجهة دفعته قرار واحد (تصور ربط الدفعة بالجهة، 2026-12-24): دخول دفعة جهة ينقل الجهة معها بسؤال واحد، ولا يتجاوز
// مقاعد عقدها، والرعاية السابقة تُسحب وطلبها يُغلق بلا بريد، ومن في المنصة العامة يدخل دفعة جهته بعد فعل الإدارة، وما أُنجز في
// جهة سابقة لا يظهر للجديدة. الدوال محاكاة بدلالتها (الحقيقية في single-cohort-sql وplatform-promotion-sql.test.js).
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake, withNet } from './_fake_db.ts';
const { assignOrg } = await import('./admin.ts');
const { adminDecide } = await import('./sponsor.ts');
const { adminOrgIntake } = await import('./cohort-intake.ts');
const { cohortEnroll, cohortSave } = await import('./programs.ts');
const { orgPrevious } = await import('./tracking.ts');
const { orgCohortState } = await import('./cohort-intake.js');
const { Fail } = await import('./core.ts');

type Row = Record<string, any>;
type T = Record<string, Row[]>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const A = U(1), B = U(2), CA = U(10), CB = U(11), CB2 = U(12), DEF = U(13), MIX = U(14), PROG = U(90);
const [P1, P2, P3, P4] = [U(21), U(22), U(23), U(24)];
const ADMIN = { email: 'a@x.sa', role: 'admin' as const, method: 'passkey' };
const person = (id: string, organization_id: string | null, x: Row = {}) => ({ id, full_name: `مشارك ${id.slice(-2)}`, email: `p${id.slice(-2)}@x.sa`, status: 'enrolled', organization_id, org_via: organization_id ? 'link' : null,
  is_demo: false, is_test: false, created_at: '2026-09-01T00:00:00Z', ...x });
const enr = (participant_id: string, cohort_id: string) => ({ id: `e-${participant_id}-${cohort_id}`, participant_id, cohort_id, status: 'active', created_at: '2026-09-02T00:00:00Z' });
const sponsored = (participant_id: string, organization_id: string) => ['assessment', 'program'].map((item) => ({ id: `s-${participant_id}-${organization_id}-${item}`, participant_id, item, source: 'sponsor', organization_id, revoked_at: null, created_at: '2026-09-02T00:00:00Z' }));
const request = (id: string, participant_id: string, organization_id: string | null, kind = 'seats') => ({ id, participant_id, organization_id, kind, status: 'pending', typed_name: 'جهة', created_at: '2026-09-03T00:00:00Z' });

function world(more: Partial<T> = {}): T {
  return {
    organizations: [{ id: A, name: 'أ', status: 'active', seats: null, contract_cents: 0 }, { id: B, name: 'ب', status: 'active', seats: null, contract_cents: 0 }],
    programs: [{ id: PROG, name: 'القادة' }],
    cohorts: [
      { id: CA, name: 'دفعة أ', organization_id: A, is_default: false, is_intake: false, status: 'running', program_id: PROG, created_at: '2026-09-01' },
      { id: CB, name: 'دفعة ب', organization_id: B, is_default: false, is_intake: false, status: 'running', program_id: PROG, created_at: '2026-09-01' },
      { id: CB2, name: 'دفعة ب الثانية', organization_id: B, is_default: false, is_intake: false, status: 'closed', program_id: PROG, created_at: '2026-08-01' },
      { id: DEF, name: 'المنصة العامة', organization_id: null, is_default: true, is_intake: false, status: 'open', program_id: PROG, created_at: '2026-01-01' },
      { id: MIX, name: 'مختلطة', organization_id: null, is_default: false, is_intake: false, status: 'running', program_id: PROG, created_at: '2026-09-01' },
    ],
    participants: [person(P1, A), person(P2, null), person(P3, B)],
    enrollments: [enr(P1, CA), enr(P2, DEF), enr(P3, CB)],
    payment_settings: [{ id: true, enabled: true, currency: 'USD', assessment_cents: 100, program_cents: 9900 }],
    entitlements: [...sponsored(P1, A), ...sponsored(P3, B)],
    sponsor_requests: [], cohort_group_members: [], cohort_roles: [], cohort_placements: [], audit_log: [], participant_observations: [], participant_requirements: [],
    capstones: [], capstone_resets: [], capstone_updates: [], model_submissions: [], final_evaluations: [], contact_requests: [], ...more,
  } as T;
}
const live = (t: T, pid: string) => t.enrollments.filter((e) => e.participant_id === pid && e.status !== 'withdrawn').map((e) => e.cohort_id);
const pays = (t: T, pid: string) => t.entitlements.filter((e) => e.participant_id === pid && e.source === 'sponsor' && !e.revoked_at).map((e) => e.organization_id);
const orgOf = (t: T, pid: string) => t.participants.find((p) => p.id === pid)!.organization_id;

// دوال القاعدة بدلالتها: المقعد الواحد، والنقل الذري، والإلحاق، والترقية من المنصة العامة، والتثبيت
type Opt = { differs?: string[]; stopAt?: string; steal?: string; roomError?: string; onTransfer?: (pid: string) => void; fail?: (table: string, op: any) => any };
function db(t: T, o: Opt = {}) {
  const holders = (org: string) => new Set([...t.entitlements.filter((e) => e.source === 'sponsor' && !e.revoked_at && e.organization_id === org).map((e) => e.participant_id),
    ...t.enrollments.filter((e) => e.status !== 'withdrawn' && t.cohorts.some((c) => c.id === e.cohort_id && c.organization_id === org && c.status !== 'closed')).map((e) => e.participant_id)]
    .filter((id) => !t.participants.find((p) => p.id === id)?.is_test));
  const room = (org: string | null, pid: string) => {
    const x = t.organizations.find((y) => y.id === org);
    return !x || x.seats == null || t.participants.find((p) => p.id === pid)?.is_test || holders(x.id).has(pid) || holders(x.id).size < x.seats;
  };
  const put = (pid: string, cid: string) => {
    for (const e of t.enrollments) if (e.participant_id === pid && e.cohort_id !== cid) e.status = 'withdrawn';
    const had = t.enrollments.find((e) => e.participant_id === pid && e.cohort_id === cid);
    if (had) had.status = 'active'; else t.enrollments.push(enr(pid, cid));
  };
  const current = (org: string | null) => t.cohorts.find((c) => c.organization_id === org && !c.is_default && c.status !== 'closed');
  const ok = (data: unknown) => ({ data, error: null });
  return installFake(t, { ...(o.fail ? { fail: o.fail } : {}), rpc: (name: string, x: any) => {
    if (name === 'org_seats_used') return ok(holders(x.p_org).size);
    if (name === 'holds_seat') return ok(holders(x.p_org).has(x.p_participant));
    if (name === 'cohort_has_room') { if (o.roomError === x.p_participant) return { data: null, error: { code: '57014', message: 'timeout' } }; if (o.steal === x.p_participant) { t.entitlements.push(...sponsored(U(77), B)); o.steal = ''; } return ok(room(t.cohorts.find((c) => c.id === x.p_cohort)?.organization_id ?? null, x.p_participant)); }
    if (name === 'transfer_participant') {
      if (o.stopAt === x.p_participant) return { data: null, error: { code: '40001', message: 'conflict' } };
      const p = t.participants.find((y) => y.id === x.p_participant)!;
      if (x.p_set_org) { p.organization_id = x.p_org; p.org_via = x.p_org ? 'admin' : null; }
      const cid = x.p_cohort || current(p.organization_id)?.id || DEF;
      put(p.id, cid);
      o.onTransfer?.(p.id);
      return ok([{ cohort_id: cid, outcome: 'placed' }]);
    }
    if (name === 'place_participant') return ok([{ cohort_id: live(t, x.p_participant)[0], outcome: 'already' }]);
    if (name === 'promote_from_platform') {
      const p = t.participants.find((y) => y.id === x.p_participant)!, c = current(p.organization_id);
      const stay = (reason: string) => { t.cohort_placements.push({ participant_id: p.id, organization_id: p.organization_id, outcome: 'overflow', reason, created_at: new Date().toISOString() }); return ok([{ cohort_id: DEF, outcome: 'overflow' }]); };
      if (live(t, p.id)[0] !== DEF || p.is_test) return ok([{ cohort_id: live(t, p.id)[0], outcome: 'already' }]);
      if (!c) return stay('closed');
      if (o.differs?.includes(p.id)) return stay('program_differs');
      if (!room(c.organization_id, p.id)) return stay('full');
      put(p.id, c.id);
      return ok([{ cohort_id: c.id, outcome: 'moved' }]);
    }
    if (name === 'pin_sponsor_seat') {
      const org = t.organizations.find((y) => y.id === x.p_org)!;
      if (org.status !== 'active') return ok('inactive');
      if (org.contract_ends && org.contract_ends < '2026-12-24') return ok('after');
      if (!room(org.id, x.p_participant)) return ok('full');
      for (const item of ['assessment', 'program']) {
        // فهرس entitlements_one_live: إعفاء حي واحد للبند، فمن بقي عليه إعفاء جهة سابقة لا تُثبَّت له الجديدة
        if (t.entitlements.some((e) => e.participant_id === x.p_participant && e.item === item && !e.revoked_at)) continue;
        t.entitlements.push({ id: `n-${t.entitlements.length}`, participant_id: x.p_participant, item, source: 'sponsor', organization_id: org.id, revoked_at: null, created_at: new Date().toISOString() });
      }
      return ok('granted');
    }
    return null;
  } });
}
async function run<R>(t: T, fn: () => Promise<R>, o: Opt = {}): Promise<{ r: R; mails: number }> {
  const f = db(t, o);
  try { return await withNet(async (calls) => { const r = await fn(); await new Promise((ok) => setTimeout(ok, 0)); return { r, mails: calls.length }; }); } finally { f.restore(); }
}
const refused = (t: T, fn: () => Promise<unknown>, o: Opt = {}) => run(t, () => assertRejects(fn, Fail), o).then((x) => x.r as any);
const snap = (t: T) => structuredClone([t.participants, t.enrollments, t.entitlements, t.sponsor_requests, t.audit_log]);

// ── 2أ: حارس النقل ──
Deno.test('نقل من ليس من جهة الدفعة يسأل مرة واحدة لكل المحددين بالأثر، ولا يُكتب شيء قبل الجواب', async () => {
  const t = world({ sponsor_requests: [request('r1', P1, A), request('r2', P2, null, 'claim')] });
  const was = snap(t);
  const e = await refused(t, () => cohortEnroll(ADMIN, { cohort_id: CB, participant_ids: [P1, P2, P3] }));
  assertEquals([e.status, e.code], [409, 'confirm_org']);
  const o = e.extra.org;
  assertEquals([o.name, o.cohort, o.joining, o.total, o.none, o.from, o.sponsored, o.requests, o.term], ['ب', 'دفعة ب', 2, 3, 1, [{ id: A, name: 'أ', n: 1 }], 1, 2, null]);
  assert(e.message.includes('2 من 3 ليسوا منها'));
  assertEquals(snap(t), was);
});

Deno.test('بعد الموافقة: الجهة والدفعة والرعاية معًا بلا إعفاء مزدوج، وطلب الجهة السابقة يُغلق بلا بريد، وسطر واحد داخل المنصة', async () => {
  const t = world({ sponsor_requests: [request('r1', P1, A), request('r2', P2, null, 'claim')] });
  const { r, mails } = await run(t, () => cohortEnroll(ADMIN, { cohort_id: CB, participant_ids: [P1, P2, P3], confirm_org: true })) as any;
  assertEquals([r.enrolled, r.joined_org, r.organization, r.held], [3, 2, 'ب', 0]);
  for (const p of [P1, P2, P3]) assertEquals([orgOf(t, p), live(t, p), pays(t, p)], [B, [CB], [B, B]]);
  // ومن كتب جهته ولم تُحدد: حددها هذا النقل، وبقاء طلبه يحجب طلب مقعده في جهته
  assertEquals(t.sponsor_requests.map((x) => [x.id, x.status, x.reason ?? null]), [['r1', 'cancelled', 'org_changed'], ['r2', 'cancelled', 'org_changed']]);
  assertEquals(t.audit_log.filter((x) => x.action === 'participant.org' && x.entity === 'participants').map((x) => [x.entity_id, x.before.org, x.after.org]), [[P1, A, B], [P2, null, B]]);
  assertEquals(t.participant_observations.map((x) => [x.participant_id, x.code, x.visible]), [[P1, 'cohort_moved', true], [P2, 'cohort_moved', true]]);
  assertEquals(mails, 0);
});

Deno.test('مقاعد العقد لا يتجاوزها النقل اليدوي: يُمنع قبل أي كتابة بالمطلوب والمتاح، ومن يشغل مقعدًا وحساب الاختبار لا يحتاجان', async () => {
  const t = world({ participants: [person(P1, A), person(P2, null), person(P3, B), person(P4, null, { is_test: true })], enrollments: [enr(P1, CA), enr(P2, DEF), enr(P3, CB), enr(P4, DEF)] });
  t.organizations[1].seats = 2;
  const was = snap(t);
  const e = await refused(t, () => cohortEnroll(ADMIN, { cohort_id: CB, participant_ids: [P1, P2, P3, P4], confirm_org: true }));
  assertEquals([e.code, e.extra.need, e.extra.room], ['seats_full', 2, 1]);
  assertEquals(snap(t), was);
  t.organizations[1].seats = 3;
  await run(t, () => cohortEnroll(ADMIN, { cohort_id: CB, participant_ids: [P1, P2, P3, P4], confirm_org: true }));
  assertEquals([P1, P2, P4].map((p) => [orgOf(t, p), live(t, p)[0]]), [[B, CB], [B, CB], [B, CB]]);
});

Deno.test('عضو من الجهة نفسها يحتاج مقعدًا كذلك، والجهة الموقوفة لا يُنقل إليها أحد', async () => {
  const t = world({ participants: [person(P2, B), person(P3, B)], enrollments: [enr(P2, DEF), enr(P3, CB)] });
  t.organizations[1].seats = 1;
  assertEquals((await refused(t, () => cohortEnroll(ADMIN, { cohort_id: CB, participant_ids: [P2] }))).code, 'seats_full');
  const w = world();
  w.organizations[1].status = 'inactive';
  assertEquals((await refused(w, () => cohortEnroll(ADMIN, { cohort_id: CB, participant_ids: [P1], confirm_org: true }))).code, 'org_inactive');
  assertEquals((await refused(w, () => assignOrg(ADMIN, { participant_ids: [P2], organization_id: B }))).code, 'org_inactive');
});

Deno.test('مقعد أُخذ بعد الفحص: يتوقف النقل عنده، ومن انتقل اكتملت رعايته، ويُقال كم انتقل', async () => {
  const t = world();
  t.organizations[1].seats = 3;
  const e = await refused(t, () => cohortEnroll(ADMIN, { cohort_id: CB, participant_ids: [P1, P2], confirm_org: true }), { steal: P2 });
  assertEquals([e.code, e.extra], ['partial_move', { moved: 1, total: 2 }]);
  assertEquals([orgOf(t, P1), pays(t, P1), orgOf(t, P2), live(t, P2)], [B, [B, B], null, [DEF]]);
});

Deno.test('نقل انقطع في منتصفه يُسوّى لمن انتقل، وإعادته تكمل الباقي', async () => {
  const t = world({ participants: [person(P1, A), person(P4, A)], enrollments: [enr(P1, CA), enr(P4, CA)], entitlements: [...sponsored(P1, A), ...sponsored(P4, A)] });
  const e = await refused(t, () => assignOrg(ADMIN, { participant_ids: [P1, P4], organization_id: B, confirm_move: true }), { stopAt: P4 });
  assertEquals([e.code, e.extra], ['partial_move', { moved: 1, total: 2 }]);
  assertEquals([orgOf(t, P1), pays(t, P1), orgOf(t, P4), pays(t, P4)], [B, [B, B], A, [A, A]]);
  const { r } = await run(t, () => assignOrg(ADMIN, { participant_ids: [P1, P4], organization_id: B, confirm_move: true })) as any;
  assertEquals([r.success, orgOf(t, P4), live(t, P4), pays(t, P4), r.result], [true, B, [CB], [B, B], { joined: 2, stayed: 0, held: 0, reasons: {} }]);
});

Deno.test('إعفاء جهة سابقة بقي من نقل لم يكتمل: إعادة النقل تسحبه وتثبت الحالية بلا قرار جديد في السجل', async () => {
  const t = world({ participants: [person(P1, B)], enrollments: [enr(P1, CA)], entitlements: sponsored(P1, A) });
  await run(t, () => cohortEnroll(ADMIN, { cohort_id: CB, participant_ids: [P1] }));
  assertEquals([pays(t, P1), t.audit_log.filter((x) => x.action === 'participant.org').length], [[B, B], 0]);
});

Deno.test('دفعة بلا جهة تجمع جهات مختلفة: لا سؤال ولا تتغير جهة أحد', async () => {
  const t = world();
  await run(t, () => cohortEnroll(ADMIN, { cohort_id: MIX, participant_ids: [P1, P2] }));
  assertEquals([orgOf(t, P1), orgOf(t, P2), live(t, P1), pays(t, P1)], [A, null, [MIX], [A, A]]);
});

Deno.test('نقل الجهة إلى عقد ممتلئ يُمنع قبل سحب الرعاية السابقة', async () => {
  const t = world();
  t.organizations[1].seats = 1;
  const was = snap(t);
  assertEquals((await refused(t, () => assignOrg(ADMIN, { participant_ids: [P1], organization_id: B, confirm_move: true }))).code, 'seats_full');
  assertEquals(snap(t), was);
});

Deno.test('جهة الدفعة لا تتغير وفيها من ليس من الجديدة، ولا جهة دفعة الاستقبال، وتصحيح جهة دفعة أعضاؤها منها مسموح', async () => {
  const t = world();
  let e = await refused(t, () => cohortSave(ADMIN, { id: CA, organization_id: B }));
  assertEquals([e.code, e.extra.affected], ['org_locked', 1]);
  assertEquals((await refused(t, () => cohortSave(ADMIN, { id: CA, organization_id: null }))).code, 'org_locked');
  t.cohorts[0].is_intake = true;
  e = await refused(t, () => cohortSave(ADMIN, { id: CA, organization_id: B }));
  assert(e.message.includes('دفعة الاستقبال'));
  const w = world({ participants: [person(P1, B)], enrollments: [enr(P1, CA)] });
  w.organizations[1].seats = 0;
  assertEquals((await refused(w, () => cohortSave(ADMIN, { id: CA, organization_id: B }))).code, 'seats_full');
});

// ── 2ب: ربط واحد ──
Deno.test('ربط الإدارة يدخل من في المنصة العامة دفعة جهته، ومن له إنجاز على برنامج آخر يبقى بسببه', async () => {
  const t = world({ participants: [person(P1, null), person(P2, null)], enrollments: [enr(P1, DEF), enr(P2, DEF)], entitlements: [] });
  const { r, mails } = await run(t, () => assignOrg(ADMIN, { participant_ids: [P1, P2], organization_id: B }), { differs: [P2] }) as any;
  assertEquals([live(t, P1), live(t, P2), pays(t, P2)], [[CB], [DEF], [B, B]]);
  assertEquals([r.organization, r.result], ['ب', { joined: 1, stayed: 1, held: 0, reasons: { program_differs: 1 } }]);
  assertEquals([t.participant_observations.map((x) => x.participant_id), mails], [[P1], 0]);
});

Deno.test('عقد خارج مدته: يُربط، ورعايته تنتظر القرار، فلا يدخل الدفعة قبلها', async () => {
  const t = world({ participants: [person(P2, null)], enrollments: [enr(P2, DEF)], entitlements: [] });
  t.organizations[1].contract_ends = '2026-01-01';
  const { r } = await run(t, () => assignOrg(ADMIN, { participant_ids: [P2], organization_id: B })) as any;
  assertEquals([orgOf(t, P2), live(t, P2), r.result], [B, [DEF], { joined: 0, stayed: 1, held: 0, reasons: { held: 1 } }]);
});

Deno.test('قبول طلب الرعاية يدخله دفعة جهته، والقبول قائم إن بقي خارجها', async () => {
  const make = () => world({ participants: [person(P2, null)], enrollments: [enr(P2, DEF)], entitlements: [], sponsor_requests: [{ ...request('r', P2, null, 'claim'), participants: person(P2, null) }] });
  let t = make();
  let { r } = await run(t, () => adminDecide(ADMIN, { id: 'r', approve: true, organization_id: B })) as any;
  assertEquals([r.success, r.result.joined, orgOf(t, P2), live(t, P2), pays(t, P2)], [true, 1, B, [CB], [B, B]]);
  t = make();
  ({ r } = await run(t, () => adminDecide(ADMIN, { id: 'r', approve: true, organization_id: B }), { differs: [P2] }) as any);
  assertEquals([r.success, r.result.reasons, live(t, P2), t.sponsor_requests[0].status], [true, { program_differs: 1 }, [DEF], 'approved']);
});

Deno.test('قائمة انتظار الجهة بالحكم الواحد: من رُبط بنطاق بريده بسببه، ومن في دفعة بلا جهة أو دفعة جهة أخرى بوضعه', async () => {
  const t = world({ participants: [person(P1, B, { org_via: 'domain' }), person(P2, B), person(P3, B), person(P4, B)], enrollments: [enr(P1, DEF), enr(P2, MIX), enr(P3, CB), enr(P4, CA)] });
  const { r } = await run(t, () => adminOrgIntake({ org_id: B })) as any;
  assertEquals(Object.fromEntries(r.waiting.map((w: any) => [w.participant_id, [w.state, w.reason_ar]])),
    { [P1]: ['waiting', 'رُبط بنطاق بريده: يحتاج قرارًا'], [P2]: ['private', 'في دفعة بلا جهة'], [P4]: ['mismatch', 'في دفعة جهة أخرى'] });
});

Deno.test('الحكم الواحد: كل حالات الجهة والدفعة', () => {
  const org = { organization_id: A }, pub = { is_default: true, organization_id: null }, mix = { organization_id: null };
  assertEquals([[A, org], [B, org], [null, org], [A, pub], [null, pub], [A, mix], [null, mix], [A, null]].map(([o, c]: any) => orgCohortState(o, c)), ['match', 'mismatch', 'mismatch', 'waiting', '', 'private', '', '']);
});

// ── 2ج: حفظ السابق ──
Deno.test('مبادرة أُرشفت في جهة سابقة لا تظهر للجديدة، ومن أتمها بلا جهة تبقى', async () => {
  const row = (id: string, context: Row) => ({ id, participant_id: P3, created_at: '2026-12-01T00:00:00Z', participants: person(P3, B), context: { reason: 'new_program', ...context }, updates: [],
    capstone: { status: 'approved', approved_at: '2026-11-01T00:00:00Z', snapshot: { meta: { initiative: id }, sections: [], cost: {} } }, 'archived->context->>reason': 'new_program', 'archived->capstone->>status': 'approved' });
  const t = world({ capstone_resets: [row('من دفعة أ', { cohort_id: CA }), row('وجهته أ', { cohort_id: MIX, organization_id: A }), row('من دفعة ب', { cohort_id: CB }), row('من العامة', { cohort_id: DEF, organization_id: null })] });
  const { NEW_PROGRAM } = await import('./initiative-archive.ts') as any;
  for (const x of t.capstone_resets) { x.archived = { context: { ...x.context, reason: NEW_PROGRAM ?? x.context.reason }, capstone: x.capstone, capstone_updates: [] }; }
  const { r } = await run(t, () => orgPrevious(B)) as any;
  assertEquals(r.map((x: any) => x.initiative).sort(), ['من العامة', 'من دفعة ب']);
});

// ── ما كشفته مراجعة الخبراء ──
Deno.test('مرعي جهته السابقة وهو في المنصة العامة: عقد ممتلئ يمنع نقله قبل سحب رعايته، ومن دفع لنفسه يُربط بلا مقعد', async () => {
  const t = world({ participants: [person(P1, A), person(P3, B)], enrollments: [enr(P1, DEF), enr(P3, CB)] });
  t.organizations[1].seats = 1;
  const was = snap(t);
  assertEquals((await refused(t, () => assignOrg(ADMIN, { participant_ids: [P1], organization_id: B }))).extra, { need: 1, room: 0, organization: 'ب' });
  assertEquals(snap(t), was);
  t.entitlements = [...sponsored(P3, B), ...sponsored(P1, A).map((e) => ({ ...e, source: 'paid', organization_id: null }))];
  await run(t, () => assignOrg(ADMIN, { participant_ids: [P1], organization_id: B }));
  assertEquals([orgOf(t, P1), pays(t, P1), live(t, P1)], [B, [], [DEF]]);
});

const pair = (more: Partial<T> = {}) => world({ participants: [person(P1, A), person(P4, A)], enrollments: [enr(P1, CA), enr(P4, CA)], entitlements: [...sponsored(P1, A), ...sponsored(P4, A)], ...more });
Deno.test('تعذّر فحص المقعد في منتصف النقل، أو تغيّرت جهة أحدهم في الأثناء: من انتقل اكتملت رعايته وقراره، والباقي كما هو', async () => {
  for (const o of [{ roomError: P4 }, { onTransfer: () => {} }] as Opt[]) {
    const t = pair();
    t.organizations[1].seats = 10;
    if (!o.roomError) {
      // المشارك الحادي والعشرون يُقرأ في دفعة تالية: يغيّر مدير آخر جهته بعد نقل الأول
      const more = Array.from({ length: 19 }, (_, i) => U(300 + i));
      t.participants.splice(1, 0, ...more.map((id) => person(id, A)));
      t.enrollments.push(...more.map((id) => enr(id, CA)));
      t.organizations[1].seats = null;
      const C = U(3);
      o.onTransfer = () => { t.participants.find((p) => p.id === P4)!.organization_id = C; };
    }
    const ids = t.participants.map((p) => p.id);
    const e = await refused(t, () => cohortEnroll(ADMIN, { cohort_id: CB, participant_ids: ids, confirm_org: true }), o);
    assertEquals([e.code, e.extra], ['partial_move', { moved: ids.length - 1, total: ids.length }]);
    assertEquals([orgOf(t, P1), pays(t, P1), live(t, P4)], [B, [B, B], [CA]]);
    assertEquals(t.audit_log.filter((x) => x.action === 'participant.org' && x.entity_id === P1).length, 1);
  }
});

Deno.test('تعذّر سجل التسوية بعد النقل: أثر الجهة السابقة باقٍ، والإعادة تكمله', async () => {
  const t = pair({ sponsor_requests: [request('r1', P1, A)] });
  let bad = true;
  const fail = (table: string, op: any) => (bad && table === 'sponsor_requests' && op.kind === 'update' ? { code: '57014', message: 'timeout' } : null);
  await run(t, () => assertRejects(() => cohortEnroll(ADMIN, { cohort_id: CB, participant_ids: [P1], confirm_org: true })), { fail });
  assertEquals([orgOf(t, P1), pays(t, P1), t.sponsor_requests[0].status], [B, [A, A], 'pending']);
  bad = false;
  const { r } = await run(t, () => cohortEnroll(ADMIN, { cohort_id: CB, participant_ids: [P1] }), { fail }) as any;
  // انقطع قبل تسجيل قراره: يُسجَّل عند الإعادة من جهة أثره
  const cut = world({ participants: [person(P1, B, { org_via: 'admin' })], enrollments: [enr(P1, CB)], entitlements: sponsored(P1, A) });
  await run(cut, () => cohortEnroll(ADMIN, { cohort_id: CB, participant_ids: [P1] }));
  assertEquals([pays(cut, P1), cut.audit_log.filter((x) => x.action === 'participant.org').map((x) => [x.before.org, x.after.org])], [[B, B], [[A, B]]]);
  assertEquals([r.success, pays(t, P1), t.sponsor_requests[0].status, t.audit_log.filter((x) => x.action === 'participant.org').length], [true, [B, B], 'cancelled', 1]);
});

Deno.test('عقد خارج مدته: السؤال يذكره، والنتيجة تقول إن الرعاية معلقة ولو دخل الدفعة', async () => {
  const t = pair();
  t.organizations[1].contract_ends = '2026-01-01';
  const e = await refused(t, () => assignOrg(ADMIN, { participant_ids: [P1, P4], organization_id: B }));
  assertEquals(e.code, 'confirm_move');
  assert(e.message.includes('انتهت مدته') && e.message.includes('ينقل مشاركَين'));
  const { r } = await run(t, () => assignOrg(ADMIN, { participant_ids: [P1, P4], organization_id: B, confirm_move: true })) as any;
  assertEquals(r.result, { joined: 2, stayed: 0, held: 2, reasons: {} });
});

Deno.test('نقل الجهة لا يبدّل برنامج من له تقدم بصمت: يُحال إلى النقل إلى دفعة، والبرنامج نفسه يمضي', async () => {
  const t = pair({ participant_requirements: [{ participant_id: P1, requirement_id: 'q' }] });
  t.cohorts.find((c) => c.id === CB)!.program_id = U(91);
  const was = snap(t);
  const e = await refused(t, () => assignOrg(ADMIN, { participant_ids: [P1, P4], organization_id: B, confirm_move: true }));
  assertEquals([e.code, e.extra.affected], ['other_program', 1]);
  assertEquals(snap(t), was);
  await run(t, () => assignOrg(ADMIN, { participant_ids: [P4], organization_id: B, confirm_move: true }));
  assertEquals([orgOf(t, P4), live(t, P4)], [B, [CB]]);
});

Deno.test('نقل الجهة ينبّه إلى من أتم برنامج الدفعة نفسه، ولا ينبّه إلى غيره، والنقل يمضي بالتأكيد', async () => {
  const final = (participant_id: string, decision: string, program_id = PROG) => ({ id: `f-${participant_id}`, participant_id, program_id, status: 'approved', decision });
  // في دفعة جهة أخرى: التنبيه في سؤال النقل نفسه
  const t = pair({ final_evaluations: [final(P1, 'complete')] });
  const was = snap(t);
  const e = await refused(t, () => assignOrg(ADMIN, { participant_ids: [P1, P4], organization_id: B }));
  assertEquals([e.code, e.extra.affected, e.extra.repeat], ['confirm_move', 2, 1]);
  assert(e.message.includes('ينقل مشاركَين') && e.message.includes('أتمّ هذا البرنامج من قبل'));
  assertEquals(snap(t), was);
  await run(t, () => assignOrg(ADMIN, { participant_ids: [P1, P4], organization_id: B, confirm_move: true }));
  assertEquals([orgOf(t, P1), live(t, P1)], [B, [CB]]);
  // في المنصة العامة: يُسأل وحده، ومن مُدّد له أو أتم برنامجًا آخر لا يُسأل عنه، ومن هو في جهته أصلًا كذلك
  const g = world({ final_evaluations: [final(P2, 'complete')] });
  const only = await refused(g, () => assignOrg(ADMIN, { participant_ids: [P2], organization_id: B }));
  assertEquals([only.code, only.extra.affected, only.extra.repeat], ['confirm_move', 0, 1]);
  assert(!only.message.includes('نقل الجهة ينقل'));
  await run(g, () => assignOrg(ADMIN, { participant_ids: [P2], organization_id: B, confirm_move: true }));
  assertEquals(orgOf(g, P2), B);
  await run(world({ final_evaluations: [final(P2, 'extend')] }), () => assignOrg(ADMIN, { participant_ids: [P2], organization_id: B }));
  await run(world({ final_evaluations: [final(P3, 'complete')] }), () => assignOrg(ADMIN, { participant_ids: [P3], organization_id: B }));
});

Deno.test('نقلان قبل أن يقرأ: سطر واحد أمام المشارك بالدفعة الأخيرة', async () => {
  const t = world();
  await run(t, () => cohortEnroll(ADMIN, { cohort_id: MIX, participant_ids: [P1] }));
  await run(t, () => cohortEnroll(ADMIN, { cohort_id: CB, participant_ids: [P1], confirm_org: true }));
  const open = t.participant_observations.filter((x) => x.participant_id === P1 && !x.acknowledged_at);
  assertEquals([t.participant_observations.length, open.length, open[0].body], [2, 1, 'دفعتك الآن «دفعة ب»، ورحلتك ومواعيدك فيها هنا.']);
});

Deno.test('قائمة الانتظار والمرشح على الأشخاص أنفسهم: لا منسحب ولا حساب اختبار، ومن ينتظر طلبه قرارًا بسببه', async () => {
  const t = world({ participants: [person(P1, B), person(P2, B, { status: 'withdrawn' }), person(P4, B, { is_test: true })], enrollments: [enr(P1, DEF), enr(P2, DEF), enr(P4, DEF)], sponsor_requests: [request('r', P1, B, 'contract')] });
  const { r } = await run(t, () => adminOrgIntake({ org_id: B })) as any;
  assertEquals(r.waiting.map((w: any) => [w.participant_id, w.reason]), [[P1, 'held']]);
});

// ── المراجعة الثانية ──
const auditDown = (n: { left: number }) => (table: string, op: any) => (table === 'audit_log' && op.kind === 'insert' && [op.value].flat().some((x: any) => x?.action === 'participant.org') && n.left-- > 0 ? { code: '57014', message: 'timeout' } : null);
Deno.test('انقطع قبل قراره ولا جهة سابقة له: الإعادة تسجله وتثبته، ومن سُحبت رعايته بعد إلحاقه لا تعود إليه', async () => {
  const t = world({ participants: [person(P2, null)], enrollments: [enr(P2, DEF)] });
  const n = { left: 2 };
  await run(t, () => assertRejects(() => cohortEnroll(ADMIN, { cohort_id: CB, participant_ids: [P2], confirm_org: true })), { fail: auditDown(n) });
  assertEquals([orgOf(t, P2), pays(t, P2), t.participant_observations.length], [B, [], 1]);
  t.cohort_placements ||= [];
  if (!t.cohort_placements.length) t.cohort_placements.push({ id: 'cp', participant_id: P2, cohort_id: CB, organization_id: B, source: 'manual', outcome: 'placed', created_at: new Date().toISOString() });
  await run(t, () => cohortEnroll(ADMIN, { cohort_id: CB, participant_ids: [P2] }));
  assertEquals([pays(t, P2), t.audit_log.filter((x) => x.action === 'participant.org').map((x) => [x.before.org, x.after.org])], [[B, B], [[null, B]]]);
  const w = world({ participants: [person(P2, B, { org_via: 'admin' })], enrollments: [enr(P2, CB)], cohort_placements: [{ id: 'cp', participant_id: P2, cohort_id: CB, organization_id: B, source: 'manual', outcome: 'placed', created_at: '2026-02-01T00:00:00Z' }],
    entitlements: sponsored(P2, B).map((e) => ({ ...e, created_at: '2026-02-02T00:00:00Z', revoked_at: '2026-03-01T00:00:00Z', revoked_by: 'x' })) });
  await run(w, () => cohortEnroll(ADMIN, { cohort_id: CB, participant_ids: [P2] }));
  assertEquals([pays(w, P2), w.audit_log.filter((x) => x.action === 'participant.org').length], [[], 0]);
});

Deno.test('تعذّر القرار مرة ثم سُجّل في التسوية: انتقلوا كلهم فالنتيجة نجاح، وتغيّر الجهة قبل أول نقل يُقال بنصه', async () => {
  const t = pair();
  const { r } = await run(t, () => cohortEnroll(ADMIN, { cohort_id: CB, participant_ids: [P1, P4], confirm_org: true }), { fail: auditDown({ left: 1 }) }) as any;
  assertEquals([r.success, r.enrolled, pays(t, P1), t.audit_log.filter((x) => x.action === 'participant.org').length], [true, 2, [B, B], 2]);
});

Deno.test('جهة استقبالها مغلق: من له تقدم على برنامج غير المنصة لا يُنقل بصمت، والرسالة تطلب دفعة لها', async () => {
  const t = pair({ participant_requirements: [{ participant_id: P1, requirement_id: 'q' }] });
  const own = t.cohorts.find((c) => c.id === CB)!;
  Object.assign(own, { is_intake: true, status: 'closed' });
  t.cohorts.find((c) => c.id === DEF)!.program_id = U(92);
  const e = await refused(t, () => assignOrg(ADMIN, { participant_ids: [P1], organization_id: B, confirm_move: true }));
  assertEquals([e.code, e.message.includes('أنشئ دفعة لها')], ['other_program', true]);
  own.status = 'open';
  await run(t, () => assignOrg(ADMIN, { participant_ids: [P1], organization_id: B, confirm_move: true }));
  assertEquals(orgOf(t, P1), B);
});
