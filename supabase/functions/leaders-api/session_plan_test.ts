// جاهزية رحلة السبرنتات: كل يوم حي وجلسة توجيه مطلوبة في نسخة الدفعة المثبتة لها موعد أو طريق حجز، لا «جلسة واحدة في الدفعة».
// والبرنامج الكلاسيكي وصيغة الكتاب والدفعة غير المثبتة على قاعدتها القائمة
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const { withSessionPlans } = await import('./cohort-sessions.ts');
const { cohortSetup, setupMissing } = await import('./cohort-setup.js');
const { cohortReadiness, hubSummary } = await import('./cohort-readiness.js');
const { sessionPlan } = await import('./session-plan.js');
const { resetOptionalReady } = await import('./workshop-optional.ts');
const { resetDaysReady } = await import('./nadwa-days.ts');
const { unscheduledCoaching } = await import('./journey-map.js');
const { launchReadiness } = await import('./readiness.js');
const { deskOf } = await import('./today-desk.js');
const { orgReadinessOf, readinessSummary } = await import('./org-readiness.js');
const { trackKey } = await import('./logic.js');

type Row = Record<string, any>;
const NOW = Date.now(), DAY = 864e5;
const iso = (d: number) => new Date(NOW + d * DAY).toISOString();
const stage = (key: string, sort: number, rules: Row = { sprint: { ask: '' } }): Row => ({ key, title_ar: `الوحدة ${sort}`, sort, active: true, phase: 'qualification', rules });
const req = (id: string, stage_key: string, kind: string, config: Row = {}, extra: Row = {}): Row => ({ id, code: id.toUpperCase(), stage_key, kind, title_ar: kind === 'workshop' ? 'اليوم الحي' : 'جلسات التوجيه', required: true, active: true, sort: 1, config, ...extra });
const VERSION = {
  id: 'v1', data: {
    stages: [stage('s1', 1), stage('s2', 2), stage('svc', 3, { lane: 'service' })],
    requirements: [req('w1', 's1', 'workshop', { sessions_required: 1 }), req('c1', 's1', 'coaching', { sessions_required: 1 }), req('w2', 's2', 'workshop', { sessions_required: 2 }),
      req('c2', 's2', 'coaching', { booking_url: 'https://cal.com/x' }), req('c3', 's2', 'coaching', {}, { required: false }), req('c4', 'svc', 'coaching')],
  },
};
// البرنامج نفسه بلا سبرنتات
const CLASSIC = { id: 'v2', data: { ...VERSION.data, stages: VERSION.data.stages.map((x) => ({ ...x, rules: {} })) } };
const COHORT = { id: 'k1', name: 'دفعة', status: 'running', program_version_id: 'v1', delivery: {}, schedule: {}, hidden_requirements: [], starts_on: '2026-12-01' };
const ws = (id: string, requirement_id: string, d: number | null, extra: Row = {}): Row => ({ id, requirement_id, cohort_id: 'k1', active: true, optional: false, starts_at: d == null ? null : iso(d), ends_at: d == null ? null : iso(d), ...extra });
const sessionsItem = (cohort: Row, upcoming = 1) => cohortSetup({ cohort, upcomingSessions: upcoming }).find((x: Row) => x.key === 'sessions')!;

Deno.test('جلسة واحدة لا تكفي: X من Y بأسماء ما ينقص، والاختياري والخدمة خارج المقام', () => {
  const plan = sessionPlan({ cohort: COHORT, version: VERSION, workshops: [ws('a', 'w1', 3)] })!;
  assertEquals([plan.set, plan.total], [2, 4]);
  assertEquals(plan.missing, ['جلسات التوجيه في «الوحدة 1»', 'اليوم الحي في «الوحدة 2»']);
  const item = sessionsItem({ ...COHORT, session_plan: plan });
  assertEquals(item.ok, false);
  assertEquals(item.detail, '2 من 4 من الورش وجلسات التوجيه المطلوبة لها موعد أو طريق حجز. ينقصها: جلسات التوجيه في «الوحدة 1»، اليوم الحي في «الوحدة 2»');
  // قبل هذا كان البند مكتملًا بالجلسة نفسها
  assertEquals(sessionsItem(COHORT).ok, true);
  // وملف الدفعة يعدّه نقصًا
  const ready = (c: Row) => cohortReadiness({ cohort: { ...c, upcoming_sessions: 1 }, cohorts: [c], programs: [] });
  assertEquals(ready({ ...COHORT, session_plan: plan }).missing, ready(COHORT).missing + 1);
});

Deno.test('الورشة: ما انعقد يُعد، والاختيارية وورشة دفعة أخرى لا تُعد، ويوم لكل مجموعة يوم واحد', () => {
  const miss = (workshops: Row[]) => sessionPlan({ cohort: COHORT, version: VERSION, workshops })!.missing.filter((x: string) => x.startsWith('اليوم'));
  assertEquals(miss([ws('a', 'w1', -40), ws('b', 'w2', -30), ws('c', 'w2', 5)]), []);
  assertEquals(miss([ws('a', 'w1', 3, { optional: true }), ws('b', 'w2', 1), ws('c', 'w2', 5, { cohort_id: 'other' })]), ['اليوم الحي في «الوحدة 1»', 'اليوم الحي في «الوحدة 2» (1 من 2)']);
  assertEquals(miss([ws('a', 'w1', 3), ws('b', 'w2', 1, { group_id: 'g1' }), ws('c', 'w2', 1, { group_id: 'g2' })]), ['اليوم الحي في «الوحدة 2» (1 من 2)']);
});

Deno.test('«يُحدد لاحقًا» لا يمنع الجاهزية ولا يُحسب محددًا: يُسمّى وحده', () => {
  const plan = sessionPlan({ cohort: { ...COHORT, hidden_requirements: ['C1'] }, version: VERSION, workshops: [ws('a', 'w1', null), ws('b', 'w2', 1), ws('c', 'w2', 2)] })!;
  assertEquals([plan.set, plan.total, plan.missing.length], [2, 3, 0]);
  const item = sessionsItem({ ...COHORT, session_plan: plan });
  assertEquals(item.ok, true);
  assert(item.detail.endsWith('وموعدها يُحدد لاحقًا: اليوم الحي في «الوحدة 1»'), item.detail);
});

Deno.test('لا خطة للبرنامج الكلاسيكي ولا لصيغة الكتاب ولا للدفعة غير المثبتة: قاعدتها كما كانت', () => {
  const classic = { id: 'v1', data: { ...VERSION.data, stages: VERSION.data.stages.map((s) => ({ ...s, rules: {} })) } };
  assertEquals(sessionPlan({ cohort: COHORT, version: classic }), null);
  assertEquals(sessionPlan({ cohort: { ...COHORT, delivery: { W1: { format: 'handbook' } } }, version: VERSION }), null);
  assertEquals(sessionPlan({ cohort: { ...COHORT, program_version_id: null }, version: VERSION }), null);
  assertEquals(sessionsItem({ ...COHORT, delivery: { W1: { format: 'handbook' } } }, 0).ok, true);
  assertEquals(sessionsItem(COHORT, 0).detail, 'لا جلسة قادمة ولا حديثة: تُضاف من «الحضور والجلسات»');
});

const world = (extra: Record<string, Row[]> = {}) => {
  resetOptionalReady();
  const who = (id: string, o: Row = {}) => ({ id, status: 'enrolled', is_demo: false, is_test: false, ...o });
  return {
    program_versions: [VERSION], programs: [], stage_requirements: [{ id: 'c1', config: {} }, { id: 'c2', config: {} }], journey_stages: [],
    workshop_sessions: [ws('a', 'w1', 3), ws('b', 'w2', 4), ws('c', 'w2', 5)],
    participants: [who('p1'), who('p2'), who('demo', { is_demo: true, is_test: true }), who('gone', { status: 'withdrawn' })],
    enrollments: ['p1', 'p2', 'demo', 'gone'].map((participant_id) => ({ participant_id, cohort_id: 'k1', status: 'active' })),
    coaching_sessions: [], ...extra,
  };
};
const talk = (id: string, participant_id: string, status = 'booked') => ({ id, participant_id, requirement_id: 'c1', status });

Deno.test('من القاعدة: جلسة توجيه بلا رابط تكتمل حين تُرتَّب لكل من يتلقاها، والملغاة لا تُعد', async () => {
  const planOf = async (coaching_sessions: Row[]) => { installFake(world({ coaching_sessions })); return (await withSessionPlans([COHORT] as Row[]))[0].session_plan; };
  assertEquals((await planOf([])).missing, ['جلسات التوجيه في «الوحدة 1»']);
  assertEquals((await planOf([talk('x', 'p1'), talk('y', 'p2', 'cancelled')])).missing, ['جلسات التوجيه في «الوحدة 1» (1 من 2 مشاركين)']);
  const full = await planOf([talk('x', 'p1', 'completed'), talk('y', 'p2')]);
  assertEquals(full, { total: 4, set: 4, later: [], missing: [] });
});

Deno.test('المغلقة بلا خطة، وتعذّر أي قراءة يقول «لم يُفحص» لا مكتملة ولا ناقصة', async () => {
  installFake(world());
  const closed = { ...COHORT, id: 'k2', status: 'closed' }, book = { ...COHORT, id: 'k3', delivery: { W1: { format: 'handbook' } } };
  const [open, shut] = await withSessionPlans([COHORT, closed] as Row[]);
  assert(open.session_plan); assertEquals(shut, closed);
  const err = console.error; console.error = () => {};
  try {
    for (const t of ['program_versions', 'workshop_sessions', 'coaching_sessions', 'enrollments', 'participants', 'placements', 'participant_stage_overrides']) {
      installFake(world(), { fail: (x: string) => (x === t ? { message: 'down' } : null) });
      const [c, k, h] = await withSessionPlans([COHORT, closed, book] as Row[]);
      assertEquals([c, k, h], [{ ...COHORT, session_plan_failed: true }, closed, book], t);
      // جلسة واحدة قادمة كانت تجعل البند مكتملًا عند تعذّر القراءة
      const item: Row = sessionsItem(c);
      assertEquals([item.ok, item.unchecked, item.detail], [false, true, 'تعذّرت قراءة المواعيد الآن، فلم يُفحص هذا البند. حدّث الصفحة بعد قليل'], t);
    }
    // النسخ قُرئت فعُرف أن الكلاسيكية بلا خطة: تبقى على قاعدتها ولو تعذّر ما بعدها
    const w = world();
    installFake({ ...w, program_versions: [...w.program_versions, CLASSIC] }, { fail: (x: string) => (x === 'enrollments' ? { message: 'down' } : null) });
    const plain = { ...COHORT, id: 'k4', program_version_id: 'v2' };
    assertEquals(await withSessionPlans([COHORT, plain] as Row[]), [{ ...COHORT, session_plan_failed: true }, plain]);
  } finally { console.error = err; }
  // ملف الدفعة ومكتب اليوم: لا عدّ في النقص ولا «مكتملة»
  const hub = cohortReadiness({ cohort: { ...COHORT, session_plan_failed: true, upcoming_sessions: 1 }, cohorts: [], programs: [] });
  const known = cohortReadiness({ cohort: { ...COHORT, upcoming_sessions: 1 }, cohorts: [], programs: [] });
  assertEquals([hub.missing, hub.unchecked, hub.items.find((x: any) => x.key === 'sessions')!.action], [known.missing, 1, null]);
  assertEquals(hubSummary({ missing: 0, unchecked: 1 }), 'لم تُفحص الجلسات');
});

Deno.test('بند الدفعة في جاهزية الجهة ومكتب اليوم: خطة لم تُقرأ «لم تُفحص» ولا تُنبّه بنقص', () => {
  const setup = [{ key: 'members', title: 'الأعضاء', ok: true, detail: '' }, sessionsItem({ ...COHORT, session_plan_failed: true })];
  const org = { id: 'o1', name: 'ج', status: 'active', invite_code: 'x', seats: 10, seats_used: 1, contract_ends: '2099-01-01', cert_cobrand: false, access: { state: 'active', n: 1 },
    cohort_setup: { cohort: { id: 'k1', name: 'دفعة' }, setup, setup_missing: setupMissing(setup) } };
  const r = orgReadinessOf(org);
  assertEquals([r.missing, r.unchecked, readinessSummary(r)], [0, 1, 'لم تُفحص جلسات الدفعة']);
  assertEquals(r.items.find((x: any) => x.key === 'cohort')!.ok, false);
  assertEquals(deskOf({ orgs: [org], skipped: ['org_setups'] }).alerts.filter((a: any) => a.kind === 'org_readiness'), []);
});

// ── من يتلقى ماذا: مجموعات الدفعة، وعدد جلسات كل عضو، والسبرنتات التي لا يتلقاها أحد ──
const tier = (level: string) => ['milestone', 'impact', 'leadership'].map((dimension) => ({ dimension, level, approved_at: iso(-1) }));
const FULL = trackKey({ milestone: 'advanced', impact: 'advanced', leadership: 'advanced' });
const FOUR = {
  id: 'v4', program_id: 'pr', data: {
    stages: [stage('s1', 1), stage('s2', 2), stage('s3', 3, { sprint: { ask: '', for: [FULL] } }), stage('s4', 4, { sprint: { ask: '', for: [FULL] } })],
    requirements: [1, 2, 3, 4].flatMap((n) => [req(`w${n}`, `s${n}`, 'workshop'), req(`c${n}`, `s${n}`, 'coaching', { sessions_required: 1 }, { sort: 2 })]),
  },
};
const C4 = { ...COHORT, program_id: 'pr', program_version_id: 'v4' };
const met = (requirement_id: string, participant_id: string, status = 'booked') => ({ requirement_id, participant_id, status });
const W4 = (ns: number[]) => ns.map((n) => ws(`d${n}`, `w${n}`, n));

Deno.test('مجموعة بلا يوم تجعل البند ناقصًا باسمها، ويومها غير المؤرخ «لاحقًا» باسمها', () => {
  const groups = [{ id: 'g1', name: 'أ', members: ['p1'] }, { id: 'g2', name: 'ب', members: ['p2'] }, { id: 'g0', name: 'فارغة', members: [] }];
  const members = ['p1', 'p2'].map((id) => ({ id }));
  const plan = (workshops: Row[]) => { const p = sessionPlan({ cohort: { ...COHORT, hidden_requirements: ['C1'] }, version: VERSION, workshops, members, groups })!; return [p.set, p.missing, p.later]; };
  const w1 = ws('a', 'w1', 3, { group_id: 'g1' });
  const w2 = [ws('x', 'w2', 1), ws('y', 'w2', 2)];
  assertEquals(plan([w1, ...w2]), [2, ['اليوم الحي في «الوحدة 1» (بلا موعد: ب)'], []]);
  assertEquals(plan([w1, ws('b', 'w1', null, { group_id: 'g2' }), ...w2]), [2, [], ['اليوم الحي في «الوحدة 1» (ب)']]);
  assertEquals(plan([w1, ws('b', 'w1', 4, { group_id: 'g2' }), ...w2]), [3, [], []]);
  // يوم للدفعة كلها ويوم لمجموعة واحدة: الأخرى أقل من المطلوب
  assertEquals(plan([ws('a', 'w1', 3), ws('x', 'w2', 1), ws('y', 'w2', 2, { group_id: 'g1' })]), [2, ['اليوم الحي في «الوحدة 2» (1 من 2: ب)'], []]);
});

Deno.test('جلسات التوجيه بعدد ما يلزم كل عضو: اثنتان مطلوبتان، ومن غاب عن جلسته، وسبرنت انطوى في غيره', () => {
  const two = { ...VERSION, data: { ...VERSION.data, requirements: VERSION.data.requirements.map((r) => (r.id === 'c1' ? { ...r, config: { sessions_required: 2 } } : r)) } };
  const miss = (coaching: Row[], version: Row = two) => sessionPlan({ cohort: COHORT, version, coaching, members: [{ id: 'p1' }, { id: 'p2' }] })!.missing.filter((x: string) => x.startsWith('جلسات'));
  const NAME = 'جلسات التوجيه في «الوحدة 1»';
  assertEquals(miss([met('c1', 'p1', 'attended'), met('c1', 'p2')]), [`${NAME} (0 من 2 مشاركين)`]);
  assertEquals(miss([met('c1', 'p1', 'attended'), met('c1', 'p1', 'requested'), met('c1', 'p2')]), [`${NAME} (1 من 2 مشاركين)`]);
  assertEquals(miss([met('c1', 'p1'), met('c1', 'p1'), met('c1', 'p2'), met('c1', 'p2')]), []);
  assertEquals(miss([met('c1', 'p1', 'no_show'), met('c1', 'p2')], VERSION), [`${NAME} (1 من 2 مشاركين)`]);
  // p1 يتلقى سبرنتين فتنطوي جلستا الآخرَين فيهما (2 و2)، وp2 يتلقى الأربعة (1 في كل منها)
  const members = [{ id: 'p1', placements: tier('beginner') }, { id: 'p2', placements: tier('advanced') }];
  const one = ['c1', 'c2', 'c3', 'c4'].map((c) => met(c, 'p2'));
  const short = sessionPlan({ cohort: C4, version: FOUR, workshops: W4([1, 2, 3, 4]), members, coaching: [...one, met('c1', 'p1'), met('c2', 'p1')] })!;
  assertEquals([short.set, short.total, short.missing], [6, 8, [`${NAME} (1 من 2 مشاركين)`, 'جلسات التوجيه في «الوحدة 2» (1 من 2 مشاركين)']]);
  const full = sessionPlan({ cohort: C4, version: FOUR, workshops: W4([1, 2, 3, 4]), members, coaching: [...one, ...['c1', 'c1', 'c2', 'c2'].map((c) => met(c, 'p1'))] })!;
  assertEquals([full.set, full.total], [8, 8]);
});

Deno.test('سبرنت لا يتلقاه أحد من أعضاء اعتُمدت مستوياتهم خارج المقام، وقبل اعتماد أحدهم يبقى', () => {
  const coaching = ['p1', 'p2'].flatMap((p) => ['c1', 'c1', 'c2', 'c2'].map((c) => met(c, p)));
  const plan = (members: Row[]) => sessionPlan({ cohort: C4, version: FOUR, workshops: W4([1, 2]), coaching, members: members as any })!;
  const low = { id: 'p1', placements: tier('beginner') };
  assertEquals(plan([low, { id: 'p2', placements: tier('beginner') }]), { total: 4, set: 4, later: [], missing: [] });
  assertEquals(plan([low, { id: 'p2' }]).total, 8);
  assertEquals(plan([]).total, 8);
  // تدخل المستشار يعيد السبرنت لعضو واحد فيعود إلى المقام
  assertEquals(plan([low, { id: 'p2', placements: tier('beginner'), overrides: { s3: 'include' } }]).total, 6);
});

Deno.test('غرفة فورية بلا رابط حجز: الخطة ورحلة المشارك تقولان الشيء نفسه', () => {
  const config = { instant_url: 'https://meet.example/x' };
  const version = { ...VERSION, data: { ...VERSION.data, requirements: [req('c1', 's1', 'coaching', config)] } };
  const item = { status: 'open', config, activity: { type: 'coaching', can_book: true, sessions: [] } };
  assertEquals(unscheduledCoaching(item), true);
  assertEquals(sessionPlan({ cohort: COHORT, version })!.missing.length, 1);
  const book = { ...config, booking_url: 'https://cal.com/x' };
  assertEquals(unscheduledCoaching({ ...item, config: book }), false);
  assertEquals(sessionPlan({ cohort: COHORT, version: { ...version, data: { ...version.data, requirements: [req('c1', 's1', 'coaching', book)] } } })!.set, 1);
});

Deno.test('عدد القراءات ثابت مهما زادت الدفعات، ومجموعاتها ومستوياتها تصل من القاعدة', async () => {
  const run = async (n: number) => {
    resetOptionalReady(); resetDaysReady();
    const ks = Array.from({ length: n }, (_, i) => `k${i + 1}`);
    const cohorts = ks.map((id) => ({ ...C4, id }));
    const { stats } = installFake({
      program_versions: [FOUR],
      workshop_sessions: ks.flatMap((k) => [ws(`${k}a`, 'w1', 3, { cohort_id: k, group_id: `${k}g1` }), ws(`${k}b`, 'w2', 4, { cohort_id: k })]),
      participants: ks.flatMap((k) => ['p', 'q'].map((x) => ({ id: k + x, status: 'enrolled', is_demo: false, is_test: false }))),
      enrollments: ks.flatMap((k) => ['p', 'q'].map((x) => ({ id: `e${k}${x}`, participant_id: k + x, cohort_id: k, status: 'active' }))),
      placements: ks.flatMap((k) => ['p', 'q'].flatMap((x) => tier('beginner').map((t) => ({ ...t, participant_id: k + x })))),
      participant_stage_overrides: [],
      coaching_sessions: ks.flatMap((k) => ['p', 'q'].flatMap((x) => ['c1', 'c1', 'c2', 'c2'].map((c, i) => ({ id: `${k}${x}${c}${i}`, ...met(c, k + x) })))),
      cohort_groups: ks.flatMap((k) => [{ id: `${k}g1`, cohort_id: k, name: 'أ', sort: 1 }, { id: `${k}g2`, cohort_id: k, name: 'ب', sort: 2 }]),
      cohort_group_members: ks.flatMap((k) => [{ cohort_id: k, group_id: `${k}g1`, participant_id: `${k}p` }, { cohort_id: k, group_id: `${k}g2`, participant_id: `${k}q` }]),
    });
    const out = await withSessionPlans(cohorts as Row[]);
    for (const c of out) assertEquals(c.session_plan, { total: 4, set: 3, later: [], missing: ['اليوم الحي في «الوحدة 1» (بلا موعد: ب)'] });
    return stats.trips;
  };
  const [one, many] = [await run(1), await run(25)];
  assertEquals(many, one);
  assert(one <= 11, `${one}`);
});

Deno.test('جاهزية الإطلاق وملف الدفعة: الحكم نفسه على الخطة نفسها', () => {
  const c = { ...COHORT, organization_id: 'o1' }, sessions = [ws('a', 'w1', 3)];
  const gate = (cohort: Row) => launchReadiness({ organizations: [{ id: 'o1', name: 'ج', status: 'active' }], cohorts: [cohort], sessions }).find((x: any) => x.key === 'sessions') as Row;
  const talks = [met('c1', 'p1')], members = [{ id: 'p1' }];
  const part = { ...c, session_plan: sessionPlan({ cohort: c, version: VERSION, workshops: sessions }) };
  const done = { ...c, session_plan: sessionPlan({ cohort: c, version: VERSION, workshops: [...sessions, ws('b', 'w2', 4), ws('d', 'w2', 5)], coaching: talks, members }) };
  for (const x of [c, part, done, { ...c, session_plan_failed: true }]) assertEquals([gate(x).ok, gate(x).unchecked], [sessionsItem(x).ok, (sessionsItem(x) as Row).unchecked]);
  assertEquals([gate(part).ok, gate(done).ok], [false, true]);
  assertEquals([gate(part).label, gate(part).refs], ['دفعات جهات لم تكتمل مواعيدها: دفعة (2 من 4)', [{ kind: 'cohort', id: 'k1', name: 'دفعة' }]]);
  assertEquals(gate({ ...c, session_plan_failed: true }).label, 'تعذّرت قراءة مواعيد هذه الدفعات، فلم يُفحص البند: دفعة');
});
