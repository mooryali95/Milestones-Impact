// صف نتائج الدفعة وقائمة التعثر وطابور الخبراء (تصور لوحة الإدارة 2026-12-14، المراحل 2 و3 و4): المنطق الخالص (scorecard.js
// وbacklogOf في expert-counts.js)، ومسار الخادم بقاعدة في الذاكرة: «لم يُقس بعد» null لا صفر، والتذكير الجماعي لما على المشارك
// وحده، والمنسق في دفعات جهته وحدها بإيقاف الإدارة وحد الجهة اليومي. البريد لنطاق العرض فلا يُرسل شيء.
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
import { attendanceOf, cohortScorecard, dominantStage, impactOf, onTrackOf, remindCounts, remindTargets, stuckOf, stuckRows } from './scorecard.js';
import { backlogOf } from './expert-counts.js';
import { STUCK_NEXT_AR, STUCK_OWNER_AR, STUCK_REASON_AR } from './labels.js';

const { DEMO_MAIL_DOMAIN } = await import('./core.ts');
const SCD = await import('./scorecard.ts');
const NU = await import('./nudges.ts');

const NOW = Date.parse('2026-12-14T12:00:00Z');
const ago = (d: number) => new Date(NOW - d * 864e5).toISOString();

Deno.test('stuckOf: السبب ومنذ متى من تواريخ قائمة، ومالك الخطوة', () => {
  assertEquals(stuckOf({ status: 'registered', created_at: ago(9), onboarding: { step: 'profile' } }), { reason: 'profile', since: ago(9) });
  assertEquals(stuckOf({ status: 'profiled', created_at: ago(9), profile_completed_at: ago(5), onboarding: { step: 'assessment_todo' } })?.since, ago(5));
  assertEquals(stuckOf({ status: 'assessing', created_at: ago(9), onboarding: { step: 'assessment_doing' } }, { progress: { started_at: ago(3) } })?.since, ago(3));
  assertEquals(stuckOf({ status: 'pending_approval', onboarding: { step: 'approval' } }, { progress: { submitted_at: ago(2) } }), { reason: 'approval', since: ago(2) });
  assertEquals(stuckOf({ status: 'enrolled', program_state: 'in_program' }, { capstone: { status: 'submitted', submitted_at: ago(4) } }), { reason: 'capstone', since: ago(4) });
  assertEquals(stuckOf({ status: 'enrolled', program_state: 'in_program' }, { capstone: { status: 'approved' } }), null);
  assertEquals(stuckOf({ status: 'withdrawn', onboarding: { step: 'profile' } }), null);
  for (const k of ['profile', 'assessment_todo', 'assessment_doing', 'approval', 'capstone']) {
    assert((STUCK_REASON_AR as any)[k] && (STUCK_NEXT_AR as any)[k], k);
  }
  assertEquals(Object.keys(STUCK_OWNER_AR).sort(), ['admin', 'expert', 'participant']);
});

Deno.test('stuckRows: الأقدم أولًا، وما على المشارك وحده يُذكَّر، والاختيار بالدفعة والسبب والدفعات المسموحة', () => {
  const rows = [
    { id: 'a', full_name: 'أ', status: 'registered', created_at: ago(2), onboarding: { step: 'profile' } },
    { id: 'b', full_name: 'ب', status: 'pending_approval', created_at: ago(30), onboarding: { step: 'approval' } },
    { id: 'c', full_name: 'ج', status: 'registered', created_at: ago(10), onboarding: { step: 'profile' } },
  ];
  const cohortOf = (p: any) => (p.id === 'c' ? { key: 'c2', name: 'ثانية' } : { key: 'c1', name: 'أولى' });
  const s = stuckRows({ rows, cohortOf, now: NOW });
  assertEquals(s.map((x: any) => [x.participant_id, x.days, x.owner, x.remindable]), [['b', 30, 'admin', false], ['c', 10, 'participant', true], ['a', 2, 'participant', true]]);
  assertEquals(remindTargets(s, {}), ['c', 'a'], 'من ينتظر الإدارة لا يُذكَّر');
  assertEquals(remindTargets(s, { cohort_id: 'c1' }), ['a']);
  assertEquals(remindTargets(s, { reason: 'approval' }), []);
  assertEquals(remindTargets(s, { allowed: new Set(['c2']) }), ['c']);
});

Deno.test('أعمدة الصف: «لم يُقس بعد» null لا صفر، والحضور من الجلسات المنعقدة، و«في موعدهم» من اللقطة', () => {
  assertEquals(impactOf(['x'], {}), { impact: null, rater: null });
  const cmp = {
    x: { overall: { composite_pre: 50, composite_post: 60 }, dimensions: [{ rater: { before: 40, now: 50 } }, { rater: { before: 60, now: 64 } }] },
    y: { overall: { composite_pre: 70, composite_post: 72 }, dimensions: [{ rater: null }] },
  };
  assertEquals(impactOf(['x', 'y'], cmp), { impact: { delta: 6, n: 2 }, rater: { delta: 7, n: 1 } });
  const ses = [{ id: 's1', starts_at: ago(3) }, { id: 's2', starts_at: ago(1), status: 'cancelled' }, { id: 's3', starts_at: ago(-2) }];
  assertEquals(attendanceOf(ses, new Set(['s1|a']), ['a', 'b'], NOW), { pct: 50, held: 1 });
  assertEquals(attendanceOf([{ id: 's3', starts_at: ago(-2) }], new Set(), ['a'], NOW), null);
  // من انضم بعد الجلسة لا يُعد غائبًا عنها
  assertEquals(attendanceOf(ses, new Set(['s1|a']), [{ id: 'a', since: ago(10) }, { id: 'b', since: ago(2) }], NOW), { pct: 100, held: 1 });
  assertEquals(onTrackOf(null), null);
  assertEquals(onTrackOf({ members: 8, late: 2, taken_at: ago(0) }), { pct: 75, late: 2, members: 8, at: ago(0) });
  assertEquals(dominantStage({ profile: 2, enrolled: 2, out: 9 }), 'enrolled');
  assertEquals(dominantStage({}), null);
});

Deno.test('cohortScorecard: صف لكل دفعة غير مغلقة بأعضائها ومبادراتها وعدد متعثريها', () => {
  const rows = [
    { id: 'a', status: 'enrolled', program_state: 'in_program' },
    { id: 'b', status: 'enrolled', program_state: 'in_program' },
    { id: 'c', status: 'registered', onboarding: { step: 'profile' } },
    { id: 'z', status: 'enrolled', program_state: 'in_program' },
  ];
  const cohorts = [{ id: 'c1', name: 'أولى', starts_on: '2026-10-01', status: 'running' }, { id: 'cz', name: 'مغلقة', status: 'closed' }];
  const of: Record<string, string> = { a: 'c1', b: 'c1', c: 'c1', z: 'cz' };
  const out = cohortScorecard({
    rows, cohorts, cohortOfRow: (p: any) => cohorts.find((c) => c.id === of[p.id]),
    capstones: new Map([['a', { status: 'approved' }], ['b', { status: 'returned' }]]),
    stuck: [{ cohort_id: 'c1' }], now: NOW,
  });
  assertEquals(out.length, 1, 'المغلقة لا تُعرض');
  const r = out[0];
  assertEquals([r.members, r.stage, r.stuck], [3, 'enrolled', 1]);
  assertEquals(r.initiatives, { submitted: 2, approved: 1 });
  assertEquals([r.impact, r.rater, r.attendance, r.completion], [null, null, null, null]);
});

Deno.test('backlogOf: لكل محكّم الحابس وحده، وأقدم بند، والمتجاوز بمهلة نوعه، الأقدم أولًا', () => {
  const people = [{ id: 'p1', judge_id: 'e1', judge: 'خبير أ' }, { id: 'p2', judge_id: 'e2', judge: 'خبير ب' }, { id: 'p3', judge_id: null }];
  const items = [
    { kind: 'capstone', participant_id: 'p1', at: ago(1) },
    { kind: 'model_gate', participant_id: 'p1', at: ago(20) },
    { kind: 'model', participant_id: 'p1', at: ago(40) },   // للقراءة: لا يدخل الطابور
    { kind: 'final', participant_id: 'p2', at: ago(5) },     // حابس بلا مهلة: لا يتجاوز
    { kind: 'capstone', participant_id: 'p3', at: ago(9) },  // بلا محكّم: لا صف
  ];
  assertEquals(backlogOf(items, people, NOW), [
    { id: 'e1', name: 'خبير أ', open: 2, overdue: 1, oldest_days: 20 },
    { id: 'e2', name: 'خبير ب', open: 1, overdue: 0, oldest_days: 5 },
  ]);
});

// ── مسار الخادم ──
const ORG = '00000000-0000-4000-8000-0000000000a1';
const OTHER = '00000000-0000-4000-8000-0000000000a2';
const C1 = '00000000-0000-4000-8000-0000000000c1';
const C2 = '00000000-0000-4000-8000-0000000000c2';
const COTHER = '00000000-0000-4000-8000-0000000000c3';
const pid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = (n: number, extra: Record<string, unknown> = {}) => ({ id: pid(n), full_name: `مشارك ${n}`, email: `p${n}@${DEMO_MAIL_DOMAIN}`, status: 'registered', is_demo: false, is_test: false, merged_into: null,
  organization_id: ORG, created_at: ago(20), last_login_at: ago(20), reminded_at: null, ...extra });
function world() {
  const tables: Record<string, any[]> = {
    participants: [P(1), P(2), P(3, { status: 'pending_approval' }), P(4, { organization_id: OTHER }), P(5, { is_test: true })],
    organizations: [{ id: ORG, name: 'هيئة التطوير', coord_nudges: true }, { id: OTHER, name: 'جهة أخرى' }],
    cohorts: [
      { id: C1, name: 'الأولى', organization_id: ORG, status: 'running', starts_on: '2026-10-01' },
      { id: C2, name: 'الثانية', organization_id: ORG, status: 'open', starts_on: '2027-01-01' },
      { id: COTHER, name: 'دفعة الأخرى', organization_id: OTHER, status: 'running', starts_on: '2026-10-01' },
    ],
    enrollments: [
      { participant_id: pid(1), cohort_id: C1, status: 'active', created_at: ago(20) },
      { participant_id: pid(2), cohort_id: C2, status: 'active', created_at: ago(20) },
      { participant_id: pid(3), cohort_id: C1, status: 'active', created_at: ago(20) },
      { participant_id: pid(4), cohort_id: COTHER, status: 'active', created_at: ago(20) },
    ],
    programs: [{ id: 'prog', is_default: true, name: 'البرنامج' }],
    nudges: [], audit_log: [], assessments: [], capstones: [], final_evaluations: [], workshop_sessions: [], workshop_attendance: [], cohort_snapshots: [],
  };
  return { tables, fake: installFake(tables) };
}
const coord = (perms: Record<string, unknown> = { list: true }) => ({ email: 'c@x', organization_id: ORG, permissions: perms, template: 'program' });

Deno.test('admin.scorecard: صف لكل دفعة بعدد متعثريها، والأثر غير المقيس null، وقائمة التعثر بلا حساب الاختبار', async () => {
  const { fake } = world();
  try {
    const r: any = await SCD.adminScorecard(null, {});
    assertEquals(r.success, true);
    const c1 = r.cohorts.find((c: any) => c.cohort_id === C1);
    // المتوقف بالحكم الواحد: من خطوته عليه ولا نشاط له منذ أكثر من عشرة أيام. من ينتظر الإدارة في القائمة بلا وسم ولا يُعد متوقفًا
    assertEquals([c1.members, c1.stuck, c1.impact, c1.rater], [2, 1, null, null]);
    assertEquals(r.stuck_total, r.stuck.filter((s: any) => s.stopped).length);
    assertEquals(r.listed_total, r.stuck.length);
    assertEquals(r.stuck.find((s: any) => s.participant_id === pid(3)).stopped, false);
    assert(!r.stuck.some((s: any) => s.participant_id === pid(5)), 'حساب الاختبار خارج القائمة');
    assertEquals(r.stuck.find((s: any) => s.participant_id === pid(3)).owner, 'admin');
    assertEquals(fake.writes.length, 0, 'قراءة فقط');
  } finally { fake.restore(); }
});

Deno.test('admin.remind-stuck بالسبب: ما على المشارك وحده، وبالمعرّفات كما كان', async () => {
  const { tables, fake } = world();
  try {
    await assertRejects(() => NU.adminSend({ email: 'o@x' }, {}), Error, 'اختر الدفعة أو السبب');
    const r: any = await NU.adminSend({ email: 'o@x' }, { cohort_id: C1 });
    assertEquals([r.matched, r.sent], [1, 1], 'من ينتظر اعتماد الإدارة في الدفعة نفسها لا يُذكَّر');
    assertEquals(tables.nudges.map((n) => [n.participant_id, n.sender]), [[pid(1), 'admin']]);
    const ids: any = await NU.adminSend({ email: 'o@x' }, { participant_ids: [pid(2)] });
    assertEquals(ids.sent, 1);
  } finally { fake.restore(); }
});

Deno.test('coord.remind-stuck: دفعات جهته وحدها، والإيقاف بيد الإدارة، والحد اليومي، وصلاحية القائمة', async () => {
  const { tables, fake } = world();
  try {
    await assertRejects(() => NU.coordRemindStuck(coord(), { cohort_id: COTHER }), Error, 'دفعات جهتك وحدها');
    await assertRejects(() => NU.coordRemindStuck(coord({ list: false }), {}), Error, 'قائمة المشاركين');
    const r: any = await NU.coordRemindStuck(coord(), { reason: 'profile' });
    assertEquals(r.sent, 2, 'متعثرا جهته في دفعتيها، لا مشارك الجهة الأخرى');
    assert(tables.nudges.every((n) => n.participant_id !== pid(4) && n.sender === 'coordinator'));
    tables.organizations[0].coord_nudges = false;
    await assertRejects(() => NU.coordRemindStuck(coord(), {}), Error, 'موقوف');
    tables.organizations[0].coord_nudges = true;
    tables.nudges.push(...Array.from({ length: 60 }, (_, i) => ({ participant_id: pid(100 + i), sender: 'coordinator', sender_ref: ORG, created_at: new Date().toISOString(), snapshot: {} })));
    await assertRejects(() => NU.coordRemindStuck(coord(), {}), Error, 'حد التذكير اليومي');
  } finally { fake.restore(); }
});

Deno.test('coord.remind-one: متوقف واحد من جهته عليه الخطوة، وغيره لا يُذكَّر، وبالصلاحية والإيقاف والحد نفسها', async () => {
  const { tables, fake } = world();
  try {
    await assertRejects(async () => await NU.coordRemindOne(coord(), { participant_id: 'x' }), Error, 'غير صالح');
    await assertRejects(() => NU.coordRemindOne(coord({ list: false }), { participant_id: pid(1) }), Error, 'قائمة المشاركين');
    await assertRejects(() => NU.coordRemindOne(coord(), { participant_id: pid(4) }), Error, 'لا خطوة عليه', 'مشارك جهة أخرى');
    await assertRejects(() => NU.coordRemindOne(coord(), { participant_id: pid(3) }), Error, 'لا خطوة عليه', 'خطوته على الإدارة');
    const r: any = await NU.coordRemindOne(coord(), { participant_id: pid(1) });
    assertEquals([r.matched, r.sent, r.left], [1, 1, 59]);
    assertEquals(tables.nudges.map((n) => [n.participant_id, n.sender]), [[pid(1), 'coordinator']]);
    tables.organizations[0].coord_nudges = false;
    await assertRejects(() => NU.coordRemindOne(coord(), { participant_id: pid(2) }), Error, 'موقوف');
  } finally { fake.restore(); }
});

// ── المرحلة 5: صف دفعات الجهة للمنسق بالحساب نفسه، محصورًا في جهته ──
Deno.test('coord.scorecard: دفعات جهته وحدها بأرقام لوحة الإدارة نفسها، ودفعة جهة أخرى 403، وصلاحية القائمة', async () => {
  const { tables, fake } = world();
  try {
    await assertRejects(() => SCD.coordScorecard(coord(), { cohort_id: COTHER }), Error, 'دفعات جهتك وحدها');
    await assertRejects(() => SCD.coordScorecard(coord({ list: false }), {}), Error, 'قائمة المشاركين');
    const admin: any = await SCD.adminScorecard(null, {});
    const r: any = await SCD.coordScorecard(coord(), {});
    assertEquals(r.cohorts.map((c: any) => c.cohort_id).sort(), [C1, C2].sort(), 'لا دفعة الجهة الأخرى');
    for (const c of r.cohorts) {
      const a = admin.cohorts.find((x: any) => x.cohort_id === c.cohort_id);
      assertEquals([c.members, c.stage], [a.members, a.stage], 'لا يختلف رقم بين الشاشتين');
    }
    assert(r.stuck.every((s: any) => s.organization_id === ORG), 'متعثرو جهته وحدهم');
    assert(!r.stuck.some((s: any) => s.participant_id === pid(4)));
    assertEquals(r.remind, { enabled: true, left: 60 });
    const one: any = await SCD.coordScorecard(coord(), { cohort_id: C1 });
    assertEquals(one.cohorts.map((c: any) => c.cohort_id), [C1]);
    tables.organizations[0].coord_nudges = false;
    assertEquals(((await SCD.coordScorecard(coord(), {})) as any).remind, { enabled: false, left: 0 });
    assertEquals(fake.writes.length, 0, 'قراءة فقط');
  } finally { fake.restore(); }
});

Deno.test('remindCounts: من يُذكَّر لكل دفعة وسبب يطابق remindTargets', () => {
  const s = [
    { participant_id: 'a', cohort_id: 'c1', reason: 'idle', remindable: true },
    { participant_id: 'b', cohort_id: 'c1', reason: 'idle', remindable: true },
    { participant_id: 'c', cohort_id: 'c1', reason: 'approval', remindable: false },
    { participant_id: 'd', cohort_id: 'c2', reason: 'idle', remindable: true },
  ];
  const r = remindCounts(s);
  assertEquals(r.reduce((a: number, x: any) => a + x.n, 0), remindTargets(s, {}).length);
  assertEquals(r.find((x: any) => x.cohort_id === 'c1')?.n, 2);
});
