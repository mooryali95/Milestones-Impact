// الحالة المحسوبة (فجوة الحالة 2026-12-01، المرحلتان 2 و3): النظرة العامة وأين توقفوا ورد المشارك تقرأ programState
// وtoolsEligible من logic.js، ولا يُكتب شيء ولا تتغير حالة مخزنة.
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';

const A = await import('./admin.ts');
const IN = await import('./insight.ts');
const P = await import('./participant.ts');

const past = '2026-01-01', future = '2099-01-01';
function world() {
  const participants = [
    { id: 'p1', status: 'placed', full_name: 'أ', created_at: past, is_demo: false, is_test: false },      // في دفعة بدأت
    { id: 'p2', status: 'placed', full_name: 'ب', created_at: past, is_demo: false, is_test: false },      // في دفعة لم تبدأ
    { id: 'p3', status: 'placed', full_name: 'ج', created_at: past, is_demo: false, is_test: false },      // بلا إلحاق
    { id: 'p4', status: 'enrolled', full_name: 'د', created_at: past, is_demo: false, is_test: false },    // في دفعة بدأت واجتاز الختامي
    { id: 'p5', status: 'suspended', full_name: 'ه', created_at: past, is_demo: false, is_test: false },   // في دفعة بدأت لكنه موقوف
    { id: 'p6', status: 'profiled', full_name: 'و', created_at: past, is_demo: false, is_test: false },    // قبل الاعتماد
  ];
  const tables: Record<string, any[]> = {
    participants,
    cohorts: [{ id: 'c1', name: 'بدأت', starts_on: past, status: 'running' }, { id: 'c2', name: 'قادمة', starts_on: future, status: 'open' }],
    enrollments: [
      { participant_id: 'p1', cohort_id: 'c1', status: 'active', created_at: past, is_demo: false, is_test: false },
      { participant_id: 'p2', cohort_id: 'c2', status: 'active', created_at: past, is_demo: false, is_test: false },
      { participant_id: 'p4', cohort_id: 'c1', status: 'active', created_at: past, is_demo: false, is_test: false },
      { participant_id: 'p5', cohort_id: 'c1', status: 'active', created_at: past, is_demo: false, is_test: false },
    ],
    programs: [{ id: 'prog', is_default: true, name: 'البرنامج' }],
    final_evaluations: [{ participant_id: 'p4', status: 'approved', decision: 'pass' }],
  };
  return { tables, fake: installFake(tables) };
}

Deno.test('النظرة العامة: by_program من الحالة المحسوبة، وby_status المخزنة كما هي، ولا كتابة', async () => {
  const { tables, fake } = world();
  const before = JSON.stringify(tables.participants);
  const o: any = await A.overview({});
  assertEquals(o.by_program, { before: 1, approved: 2, in_program: 1, completed: 1, out: 1 });
  assertEquals(o.by_status, { placed: 3, enrolled: 1, suspended: 1, profiled: 1 });
  assertEquals(JSON.stringify(tables.participants), before);
  assertEquals(fake.writes.length, 0, 'لا كتابة');
  fake.restore();
});

Deno.test('أين توقفوا: المرحلة من الحالة المحسوبة، فالمعتمد في دفعة بدأت «في البرنامج» والمجتاز «أتمّ»', async () => {
  const { tables, fake } = world();
  const before = JSON.stringify(tables.participants);
  const r: any = await IN.adminInsight();
  const st = r.by_org.total.stages;
  assertEquals([st.placed, st.enrolled, st.completed, st.out], [2, 1, 1, 1]);
  assertEquals(JSON.stringify(tables.participants), before);
  assertEquals(fake.writes.length, 0, 'لا كتابة');
  fake.restore();
});

Deno.test('رد المشارك يحمل tools_eligible من toolsEligible', async () => {
  const { tables } = world();
  const me = async (id: string) => (await P.mePayload(tables.participants.find((p) => p.id === id))) as any;
  assertEquals((await me('p1')).tools_eligible, true);
  assertEquals((await me('p2')).tools_eligible, false);
  assertEquals((await me('p3')).tools_eligible, false);
  assertEquals((await me('p5')).tools_eligible, false);
  assert(tables.participants.every((p) => p.status !== 'in_program'));
});
