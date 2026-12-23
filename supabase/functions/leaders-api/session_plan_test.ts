// جاهزية رحلة السبرنتات: كل يوم حي وجلسة توجيه مطلوبة في نسخة الدفعة المثبتة لها موعد أو طريق حجز، لا «جلسة واحدة في الدفعة».
// والبرنامج الكلاسيكي وصيغة الكتاب والدفعة غير المثبتة على قاعدتها القائمة
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const { withSessionPlans } = await import('./cohort-sessions.ts');
const { cohortSetup } = await import('./cohort-setup.js');
const { cohortReadiness } = await import('./cohort-readiness.js');
const { sessionPlan } = await import('./session-plan.js');
const { resetOptionalReady } = await import('./workshop-optional.ts');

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

Deno.test('المغلقة بلا خطة، وتعذّر القراءة يترك الدفعة على قاعدتها بلا رقم خاطئ', async () => {
  installFake(world());
  const closed = { ...COHORT, id: 'k2', status: 'closed' };
  const [open, shut] = await withSessionPlans([COHORT, closed] as Row[]);
  assert(open.session_plan); assertEquals(shut, closed);
  installFake(world(), { fail: (t: string) => (t === 'workshop_sessions' ? { message: 'down' } : null) });
  assertEquals(await withSessionPlans([COHORT] as Row[]), [COHORT]);
});
