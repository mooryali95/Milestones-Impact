// لوحة الجهة بعروضها (المراحل O1 وO2 وO4): قائمة واحدة لمن توقف ومصدر واحد لعددهم ولمن يُذكَّر، وأرقام كل دفعة بالحساب نفسه الذي
// تُحسب به أرقام الجهة كلها، والأرقام المجمّعة وحدها لمن لا يرى القائمة. قاعدة في الذاكرة ونطاق بريد العرض، فلا يُرسل شيء.
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
import { stuckCounts, withIdle } from './scorecard.js';
import { stageOf } from './participant-stage.js';
import { exportRows } from './participants-export.js';
import { PARTICIPANT_STATUS } from './labels.js';

const { DEMO_MAIL_DOMAIN } = await import('./core.ts');
const SCD = await import('./scorecard.ts');
const NU = await import('./nudges.ts');
const CO = await import('./coordinator.ts');

const DAY = 864e5;
const ago = (d: number) => new Date(Date.now() - d * DAY).toISOString();
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ORG = U(9001), OTHER = U(9002), C1 = U(9011), OPEN = U(9012), COTHER = U(9013), CEMPTY = U(9014);
const P = (n: number, x: Record<string, unknown> = {}) => ({ id: U(n), full_name: `مشارك ${n}`, email: `p${n}@${DEMO_MAIL_DOMAIN}`, status: 'registered', is_demo: false, is_test: false, merged_into: null,
  organization_id: ORG, org_via: 'link', created_at: ago(40), last_login_at: ago(1), ...x });
function world() {
  const tables: Record<string, any[]> = {
    participants: [
      P(1), P(2, { status: 'enrolled', last_login_at: ago(30) }), P(3, { status: 'enrolled' }), P(4, { last_login_at: ago(20) }),
      P(5, { status: 'enrolled', last_login_at: ago(25) }), P(6, { status: 'withdrawn', last_login_at: ago(90) }), P(7, { organization_id: OTHER, last_login_at: ago(60) }),
    ],
    organizations: [{ id: ORG, name: 'هيئة المثال', status: 'active', coord_nudges: true }, { id: OTHER, name: 'جهة أخرى', status: 'active' }],
    cohorts: [
      { id: C1, name: 'دفعة الجهة', organization_id: ORG, status: 'running', starts_on: '2026-10-01', created_at: ago(60) },
      { id: CEMPTY, name: 'دفعة بلا أعضاء', organization_id: ORG, status: 'open', created_at: ago(10) },
      { id: OPEN, name: 'المفتوحة العامة', organization_id: null, is_default: true, status: 'open', created_at: ago(90) },
      { id: COTHER, name: 'دفعة سرية لجهة أخرى', organization_id: OTHER, status: 'running', created_at: ago(60) },
    ],
    enrollments: [[1, C1], [2, C1], [3, C1], [4, OPEN], [5, COTHER], [6, C1], [7, COTHER]].map(([n, c]) => ({ participant_id: U(n as number), cohort_id: c, status: 'active', created_at: ago(30) })),
    programs: [{ id: 'prog', is_default: true, name: 'البرنامج', archived_at: null }], journey_stages: [], stage_requirements: [],
    nudges: [], audit_log: [], assessments: [], capstones: [], final_evaluations: [], workshop_sessions: [], workshop_attendance: [], cohort_snapshots: [], sponsor_requests: [], placements: [], raters: [],
    model_submissions: [],
  };
  return { tables, fake: installFake(tables) };
}
const coord = (permissions: Record<string, unknown> = { list: true, activity: true }, template = 'program') => ({ id: U(9100), email: 'c@x', organization_id: ORG, permissions, template });

Deno.test('قائمة من توقف: مشاركو الجهة في كل دفعاتهم، و«توقف عن الدخول» لصلاحية النشاط وحدها، ولا أحد مرتين', async () => {
  const { fake } = world();
  try {
    const r: any = await SCD.coordScorecard(coord(), {});
    const got = Object.fromEntries(r.stuck.map((s: any) => [s.participant_id, [s.reason, s.cohort_id]]));
    assertEquals(got, { [U(1)]: ['profile', C1], [U(2)]: ['idle', C1], [U(4)]: ['profile', OPEN], [U(5)]: ['idle', null] });
    assertEquals(r.stuck_total, 4);
    assertEquals(r.stuck_counts.reduce((a: number, x: any) => a + x.n, 0), r.stuck_total, 'العدد من القائمة نفسها');
    assert(!JSON.stringify(r).includes('سرية'), 'اسم دفعة الجهة الأخرى لا يخرج');
    const noAct: any = await SCD.coordScorecard(coord({ list: true, activity: false }), {});
    assertEquals(noAct.stuck.map((s: any) => s.reason), ['profile', 'profile']);
    const open: any = await SCD.coordScorecard(coord(), { cohort_id: OPEN });
    assertEquals([open.stuck.length, open.cohorts.length], [1, 0], 'صف النتائج لدفعات الجهة وحدها');
    await assertRejects(() => SCD.coordScorecard(coord(), { cohort_id: COTHER }), Error, 'دفعات جهتك وحدها');
  } finally { fake.restore(); }
});

Deno.test('التذكير من القائمة نفسها: العدد المعروض هو من يُطابَق، وسبب مجهول يُرفض ولا يصير «كل الأسباب»', async () => {
  const { tables, fake } = world();
  try {
    const n = async (b: any) => ((await SCD.coordScorecard(coord(), b)) as any).remind_counts.reduce((a: number, x: any) => a + x.n, 0);
    for (const b of [{}, { cohort_id: C1 }, { cohort_id: OPEN }]) assertEquals((await SCD.stuckTargets(b, coord())).length, await n(b));
    assertEquals(await SCD.stuckTargets({ reason: 'idle' }, coord()), [U(2), U(5)]);
    assertEquals(await SCD.stuckTargets({ reason: 'idle' }, coord({ list: true, activity: false })), []);
    await assertRejects(() => SCD.stuckTargets({ reason: 'zz' }, coord()), Error, 'السبب غير صحيح');
    await assertRejects(() => NU.coordRemindStuck(coord(), { cohort_id: COTHER }), Error, 'دفعات جهتك وحدها');
    const r: any = await NU.coordRemindStuck(coord(), { cohort_id: C1, reason: 'profile' });
    assertEquals([r.matched, r.sent, tables.nudges.map((x) => x.participant_id)], [1, 1, [U(1)]]);
  } finally { fake.restore(); }
});

Deno.test('الأرقام المجمّعة وحدها: العدد نفسه بلا اسم ولا صف، ودفعة دون الحد الأدنى لا يُفصل عددها', async () => {
  const { fake } = world();
  try {
    const c = coord({ list: false, activity: true }, 'executive');
    await assertRejects(() => SCD.coordScorecard(c, {}), Error, 'قائمة المشاركين');
    const r: any = await SCD.coordOverview(c);
    assertEquals([r.aggregate, r.stuck, r.cohorts, r.stuck_total], [true, [], [], 4]);
    assert(r.stuck_counts.every((x: any) => x.cohort_id === null));
    assert(!JSON.stringify(r).includes('مشارك '), 'لا اسم');
    const d: any = await CO.dashboard(c);
    assertEquals([d.by_cohort, d.participants], [[], []]);
  } finally { fake.restore(); }
});

Deno.test('أرقام كل دفعة بالحساب نفسه: مجموعها مع من لا دفعة ظاهرة له هو رقم الجهة، والصفوف تحمل دفعتها', async () => {
  const { fake } = world();
  try {
    const d: any = await CO.dashboard(coord());
    assertEquals(d.by_cohort.map((g: any) => [g.cohort_id, g.members]), [[C1, 4], [OPEN, 1]], 'الأكبر أولًا، ولا دفعة بلا أعضاء ولا دفعة جهة أخرى');
    const hidden = d.participants.filter((p: any) => !p.cohort_id);
    assertEquals(hidden.map((p: any) => p.id), [U(5)]);
    for (const k of ['total', 'active_week', 'approved']) {
      const rest = CO.numbersOf([{ status: 'enrolled', progress: 0, last_login_at: ago(25), created_at: ago(40) }]).kpis as any;
      assertEquals(d.by_cohort.reduce((a: number, g: any) => a + g.kpis[k], 0) + rest[k], d.kpis[k], k);
    }
    assertEquals(d.by_cohort[0].kpis.total, d.participants.filter((p: any) => p.cohort_id === C1).length);
    assertEquals([d.kpis.initiatives_approved, d.by_cohort[0].kpis.initiatives_approved], [0, 0]);
    assert(!('cohort_of' in JSON.parse(JSON.stringify(d))) && !JSON.stringify(d).includes('سرية'));
  } finally { fake.restore(); }
});

// جهة بمجموعات بأحجام مختارة: دفعتان لها، ومن لا إلحاق له (المفتوحة العامة)، ومن إلحاقه في دفعة جهة أخرى
function sized(a: number, b: number, none = 0, foreign = 0) {
  const w = world();
  const at = [...Array(a).fill(C1), ...Array(b).fill(CEMPTY), ...Array(none).fill(null), ...Array(foreign).fill(COTHER)];
  w.tables.participants = at.map((_, i) => P(i + 1));
  w.tables.enrollments = at.flatMap((c, i) => (c ? [{ participant_id: U(i + 1), cohort_id: c, status: 'active', created_at: ago(30) }] : []));
  return w;
}
Deno.test('الأرقام المجمّعة: مجموعة صغيرة واحدة تُسقط التفصيل بالدفعة كله، فلا تُعرف بالطرح (10 و8 و2)', async () => {
  const c = coord({ list: false, scores: true, activity: true }, 'executive');
  const read = async (w: ReturnType<typeof sized>, who = c) => { try { return [await CO.dashboard(who), await SCD.coordOverview(who)] as any[]; } finally { w.fake.restore(); } };
  // الصغيرة: من لا إلحاق له، أو دفعة للجهة، أو من إلحاقه في دفعة جهة أخرى (لا دفعة ظاهرة له)
  for (const w of [() => sized(10, 8, 2), () => sized(10, 2, 8), () => sized(10, 8, 0, 2)]) {
    const [d, o] = await read(w());
    assertEquals([d.kpis.total, d.by_cohort, d.journey_map, d.journey_maps], [20, [], null, null]);
    assertEquals(o.stuck_counts, [{ cohort_id: null, reason: 'profile', n: 20 }], 'عدد كل سبب بلا دفعة');
  }
  // كل مجموعة بلغت الحد الأدنى: التفصيل كما هو، والمجموعات كلها ظاهرة
  const [d, o] = await read(sized(10, 8, 5));
  assertEquals(d.by_cohort.map((g: any) => [g.cohort_id, g.members]), [[C1, 10], [CEMPTY, 8], [OPEN, 5]]);
  assertEquals(d.journey_maps.length, 3);
  assertEquals(o.stuck_counts.map((x: any) => [x.cohort_id, x.n]), [[C1, 10], [CEMPTY, 8], [OPEN, 5]]);
  // دفعة واحدة تضم الجميع ليست تفصيلًا: خريطتها تبقى
  assert((await read(sized(3, 0)))[0].journey_map);
  // ومن يرى القائمة يرى كل دفعة ولو صغرت
  assertEquals((await read(sized(10, 8, 2), coord()))[0].by_cohort.length, 3);
});

Deno.test('المبدّل والخرائط بعضوية واحدة: من لا إلحاق له له خريطة المفتوحة العامة، ولا دفعة تُختار بلا خريطة', async () => {
  for (const w of [() => sized(5, 0, 2), () => sized(3, 4, 1, 1)]) {
    const x = w();
    try {
      const d: any = await CO.dashboard(coord());
      const key = (g: any) => `${g.cohort_id}|${g.members}`;
      assertEquals(d.journey_maps.map(key).sort(), d.by_cohort.map(key).sort());
      for (const m of d.journey_maps) assertEquals(m.map.totals.total, m.members);
    } finally { x.fake.restore(); }
  }
});

Deno.test('own_cohorts: المفتوحة العامة ليست دفعة للجهة، ودفعتها المغلقة تُعدّ فلا يُقال «لا دفعة لجهتك بعد»', async () => {
  const { tables, fake } = sized(0, 0, 3);
  try {
    tables.cohorts = tables.cohorts.filter((x) => x.organization_id !== ORG);
    const d: any = await CO.dashboard(coord());
    assertEquals([d.own_cohorts, d.kpis.total, d.by_cohort.map((g: any) => g.cohort_id)], [0, 3, [OPEN]]);
    tables.cohorts.push({ id: C1, name: 'دفعة الجهة', organization_id: ORG, status: 'closed', created_at: ago(60) });
    assertEquals(((await CO.dashboard(coord())) as any).own_cohorts, 1);
  } finally { fake.restore(); }
});

Deno.test('إحصاء المبادرات لكل دفعة: المراحل بأعدادها، والنطاقات تُكتم في الكل إن كشف الطرح مجموعة صغيرة', () => {
  const st = (n: number, from: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`p${from + i}`, { stage: 'chapters', readiness: 50, fully_complete: false }]));
  const of = (pid: string) => (Number(pid.slice(1)) < 10 ? 'a' : 'b');
  const groups = [{ cohort_id: 'a', members: 6 }, { cohort_id: 'b', members: 9 }];
  const small: any = CO.cohortStats({ ...st(6, 0), ...st(2, 10) }, groups, of);
  assertEquals([small.a.by_stage.chapters, small.b.by_stage.chapters], [6, 2]);
  assertEquals([small.a.avg_readiness, small.a.ready_bands, small.a.avg_suppressed], [null, null, true]);
  const big: any = CO.cohortStats({ ...st(6, 0), ...st(5, 10) }, groups, of);
  assertEquals([big.a.avg_readiness, big.b.avg_readiness], [50, 50]);
});

Deno.test('withIdle وstuckCounts: خالصان، والموقوف والمنسحب خارجهما', () => {
  const rows = [{ id: 'a', status: 'enrolled', program_state: 'in_program', last_login_at: ago(30) }, { id: 'b', status: 'suspended', last_login_at: ago(30) }];
  const s = withIdle([{ participant_id: 'z', cohort_id: 'c', reason: 'approval', days: 2 }], { rows, cohortOf: () => ({ key: 'c', name: 'د' }) });
  assertEquals(s.map((x: any) => [x.participant_id, x.reason]), [['a', 'idle'], ['z', 'approval']]);
  assertEquals(stuckCounts(s), [{ cohort_id: 'c', reason: 'idle', n: 1 }, { cohort_id: 'c', reason: 'approval', n: 1 }]);
});

Deno.test('المرحلة واحدة في الشاشة والملف: stageOf لكل حالة، والخارج من البرنامج بحالته ولو بقيت له مرحلة محسوبة', () => {
  const key = [{ key: 'stage', label: 'المرحلة' }];
  for (const status of Object.keys(PARTICIPANT_STATUS)) for (const stage of ['التدريب', null]) {
    const shown = stageOf({ status, stage });
    const [row] = exportRows({ people: [{ id: 'p', full_name: 'س', status }], journeys: { p: { stage } } }, key, { consent: false, groups: ['status'] });
    assertEquals(row, [shown], `${status}/${stage}`);
  }
  assertEquals(stageOf({ status: 'withdrawn', stage: 'التدريب' }), PARTICIPANT_STATUS.withdrawn);
});

Deno.test('المبادرة المعتمدة لبرنامج سابق تبقى في سجل الجهة وأثرها وأرقام دفعتها، وتُحجب بمفتاح المبادرات، والاسم لمن يرى القائمة', async () => {
  const { tables, fake } = world();
  try {
    const capstone = { participant_id: U(2), status: 'approved', approved_at: ago(100), snapshot: { meta: { initiative: 'مكتب المشاريع' }, cost: { withContingency: 5000 }, benefits: [], plan: [] } };
    const archive = (id: string, n: number, context: Record<string, unknown>) => ({ id, participant_id: U(n), created_at: ago(5), context, capstone, updates: [], 'archived->context': context, 'archived->capstone': capstone,
      participants: tables.participants.find((p) => p.id === U(n)) });
    tables.capstone_resets = [archive('r1', 2, { reason: 'new_program', cohort_id: C1 }), archive('r2', 7, { reason: 'new_program', cohort_id: COTHER }), archive('r3', 3, {})];
    const d: any = await CO.dashboard(coord());
    const prev = d.initiatives.filter((x: any) => x.archive_id);
    assertEquals(prev.map((x: any) => [x.archive_id, x.participant_id, x.initiative, x.status, x.cohort_id, x.cost]), [['r1', U(2), 'مكتب المشاريع', 'approved', C1, 5000]]);
    assertEquals([d.kpis.initiatives_approved, d.by_cohort[0].kpis.initiatives_approved, d.outcomes.approved, d.by_cohort[0].outcomes.approved], [1, 1, 1, 1]);
    const anon: any = await CO.dashboard(coord({ list: false, activity: true }, 'executive'));
    assertEquals(anon.initiatives.map((x: any) => [x.archive_id, x.participant_id, x.full_name]), [['r1', null, null]]);
    // رؤية الجهة من أحدث دفعاتها (visibilityOfOrg)
    tables.cohorts.find((x) => x.id === CEMPTY)!.visibility = { coord_initiatives: false };
    const off: any = await CO.dashboard(coord());
    assertEquals([off.initiatives, off.kpis.initiatives_approved], [[], null]);
  } finally { fake.restore(); }
});
