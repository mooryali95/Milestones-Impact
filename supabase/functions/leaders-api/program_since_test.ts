// قياس كل برنامج له وحده (المرحلة 1 من «الرحلة وما بعدها»، 2027-01-02): بعدي برنامج أنهاه لا يُحسب لبرنامجه الجديد، وتقدير مديره كذلك
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const S = await import('./program-since.ts');
const I = await import('./impact.ts');
const { resetSettingsCache } = await import('./settings.ts');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(1), Q = U(2), A = U(11), B = U(12), CA = U(21), CB = U(22), BASE = U(31), POST = U(32), POST2 = U(33);
const END = '2026-06-01T00:00:00.000Z';
const DIMS = ['milestone', 'impact', 'leadership'];
const inst: Record<string, Row> = { [BASE]: { id: BASE, key: 'baseline-v4', kind: 'baseline' }, [POST]: { id: POST, key: 'post-v2', kind: 'post', pairs_with: 'baseline-v4' }, [POST2]: { id: POST2, key: 'post-v3', kind: 'post', pairs_with: 'baseline-v4' } };
const sit = (id: string, instrument_id: string, submitted_at: string, pct: number, x: Row = {}) => ({ row: { id, participant_id: P, instrument_id, status: 'submitted', submitted_at, form: null, post_form: null, served_count: null, ...x }, pct });

function world({ sits = [] as ReturnType<typeof sit>[], moved = true, raters = [] as Row[], column = true } = {}) {
  const t: Record<string, Row[]> = {
    programs: [{ id: A, name: 'أ', is_default: true }, { id: B, name: 'ب' }],
    cohorts: [{ id: CA, name: 'أ', program_id: A }, { id: CB, name: 'ب', program_id: B }],
    participants: [P, Q].map((id) => ({ id, full_name: 'سارة', email: `${id.slice(-1)}@x.test`, organization_id: null, is_demo: false, is_test: false, status: 'enrolled' })),
    enrollments: [{ id: 'e1', participant_id: P, cohort_id: CA, status: moved ? 'withdrawn' : 'active', created_at: '2026-01-01T00:00:00Z' }, ...(moved ? [{ id: 'e2', participant_id: P, cohort_id: CB, status: 'active', created_at: '2026-06-10T00:00:00Z' }] : []), { id: 'e3', participant_id: Q, cohort_id: CA, status: 'active', created_at: '2026-01-01T00:00:00Z' }],
    final_evaluations: [{ participant_id: P, program_id: A, status: 'approved', decision: 'pass', decided_at: END }],
    instruments: Object.values(inst), assessments: sits.map((s) => s.row), questions: [], stage_requirements: [], placement_model: [{ id: 1 }], app_settings: [], assessment_answers: [], audit_log: [], organizations: [],
    assessment_results: sits.flatMap((s) => DIMS.map((dimension) => ({ assessment_id: s.row.id, dimension, knowledge_pct: s.pct, skill_pct: s.pct, behavior_pct: s.pct, composite_pct: s.pct, level: 'beginner' }))),
    raters: raters.map((r, i) => ({ id: `r${i}`, participant_id: P, email: 'boss@x.test', relation: 'manager', phase: 'post', status: 'submitted', instrument_id: POST, answers: {}, cycle_id: null, token_hashes: [], ...r })),
  };
  installFake(t, { embed: (n, r, all) => (n === 'assessments' ? { instruments: inst[r.instrument_id], participants: all.participants.find((p) => p.id === r.participant_id) } : null),
    fail: (table, op) => (!column && table === 'raters' && op.kind === 'update' && 'superseded_at' in (op.value || {}) ? { code: 'PGRST204', message: 'no column' } : null) });
  resetSettingsCache();
  return t;
}

Deno.test('الحد: قرار ختامي برنامج آخر، ولا حد لمن في برنامجه نفسه أو مُدّد له، واعتماد أُعيد بعد انتقاله لا يُسقط ما قدّمه', async () => {
  const f = { status: 'approved', decision: 'pass', program_id: A, decided_at: END };
  assertEquals([S.sinceFor(B, [f], []), S.sinceFor(A, [f], []), S.sinceFor(B, [{ ...f, decision: 'extend' }], []), S.sinceFor(B, [{ ...f, status: 'pending' }], []), S.sinceFor(null, [f], [])], [END, null, null, null, null]);
  // ما عُمل بين اعتماد الأول وبدء الثاني للأول. ومن عاد إلى دفعة كان فيها قبل الأول فصفه القديم ليس بداية
  assertEquals(S.sinceFor(B, [f], ['2026-06-10T00:00:00Z'], ['2026-01-01T00:00:00Z']), '2026-06-10T00:00:00.000Z');
  assertEquals(S.sinceFor(B, [f], ['2025-10-01T00:00:00Z'], ['2026-01-01T00:00:00Z']), END);
  assertEquals(S.sinceFor(B, [{ ...f, decided_at: '2026-09-01T00:00:00Z' }], ['2026-06-10T00:00:00Z']), '2026-06-10T00:00:00.000Z');
  assertEquals([S.ofProgram('2026-05-01', null), S.ofProgram('2026-05-01', END), S.ofProgram('2026-07-01', END)], [true, false, true]);
  world();
  assertEquals([...(await S.programSince(null))], [[P, '2026-06-10T00:00:00.000Z']]);
  assertEquals([await S.programSinceOf(P), await S.programSinceOf(Q)], ['2026-06-10T00:00:00.000Z', null]);
  world({ moved: false });
  assertEquals(await S.programSinceOf(P), null);
});

const base = sit('a0', BASE, '2026-01-05T00:00:00Z', 40), first = sit('a1', POST, '2026-05-20T00:00:00Z', 60);
Deno.test('بعدي البرنامج الأول لا يظهر في الثاني، ويبقى في تقرير الأثر العام حتى يُقاس من جديد', async () => {
  world({ sits: [base, first] });
  const now = (await I.compareFor([P])).rows[P];
  assertEquals([now.post_at, now.dimensions], [null, null]);
  const all = (await I.compareFor(null, { current: false })).rows[P];
  assertEquals(all.post_at, '2026-05-20T00:00:00Z');
  assert(all.dimensions);
  // ومن لم ينتقل كما كان
  world({ sits: [base, first], moved: false });
  assertEquals((await I.compareFor([P])).rows[P].post_at, '2026-05-20T00:00:00Z');
});

Deno.test('بعديه الجديد يُقارن ببعدي برنامجه السابق لا بالمبدئي، وبنسخة أخرى لا مقارنة', async () => {
  world({ sits: [base, first, sit('a2', POST, '2026-09-01T00:00:00Z', 70)] });
  for (const current of [true, false]) {
    const r = (await I.compareFor([P], { current })).rows[P];
    assertEquals([r.baseline_at, r.post_at, r.dimensions[0].composite_pre, r.dimensions[0].composite_post], ['2026-05-20T00:00:00Z', '2026-09-01T00:00:00Z', 60, 70]);
  }
  for (const other of [sit('a2', POST2, '2026-09-01T00:00:00Z', 70), sit('a2', POST, '2026-09-01T00:00:00Z', 70, { post_form: 'short' })]) {
    world({ sits: [base, first, other] });
    const r = (await I.compareFor([P])).rows[P];
    assertEquals([r.comparable, r.dimensions], [false, null]);
    assert(r.reason);
  }
});

Deno.test('تقدير المدير: السابق لا يُقرأ في الجديد', async () => {
  world({ sits: [base, first], raters: [{ invited_at: '2026-05-15T00:00:00Z', submitted_at: '2026-05-18T00:00:00Z' }] });
  assertEquals(((await I.mine({ id: P, organization_id: null })) as any).raters, []);
  world({ sits: [base, first], moved: false, raters: [{ invited_at: '2026-05-15T00:00:00Z', submitted_at: '2026-05-18T00:00:00Z' }] });
  assertEquals(((await I.mine({ id: P, organization_id: null })) as any).raters.length, 1);
});

Deno.test('تقديرا برنامجين لا يُجمعان في مقارنة، ومادة حديث المستشار من البرنامج الحالي وحده', async () => {
  const before = { phase: 'post', invited_at: '2026-05-15T00:00:00Z', submitted_at: '2026-05-18T00:00:00Z', answers: {} };
  const t = world({ sits: [base, first], raters: [before, { phase: 'pre', invited_at: '2026-06-12T00:00:00Z', submitted_at: '2026-06-15T00:00:00Z', answers: {} }] });
  assertEquals(((await I.managerItemsFor(P)) as any[]).map((r) => r.phase), ['pre']);
  t.raters.pop();
  assertEquals(await I.managerItemsFor(P), null);
  world({ sits: [base, first], moved: false, raters: [before] });
  assertEquals(((await I.managerItemsFor(P)) as any[]).length, 1);
});

Deno.test('نُقل خطأ إلى الثاني ثم أُعيد فأنهى الأول: الحد آخر دخول في سجل الإلحاق لا صف الإلحاق القديم', async () => {
  const t = world();
  t.enrollments.find((e) => e.id === 'e2')!.created_at = '2026-01-05T00:00:00Z';
  const at = (d: string, from: string | null, to: string) => ({ id: d, participant_id: P, from_cohort_id: from, cohort_id: to, outcome: 'moved', created_at: `2026-${d}T00:00:00Z` });
  t.cohort_placements = [at('01-01', null, CA), at('01-05', CA, CB), at('01-06', CB, CA), at('06-10', CA, CB)];
  assertEquals(await S.programSinceOf(P), '2026-06-10T00:00:00.000Z');
  assertEquals(S.enteredAt('b', [], () => 'b'), null);
});

Deno.test('أنهى برنامجين وبدأ ثالثًا: تقرير الكل يبقي مكسب الثاني كما كان، ولا ينسب إليه مكسب الأول', async () => {
  const C3 = 'c3', P3 = 'p3', second = sit('a2', POST, '2026-08-20T00:00:00Z', 70);
  const t = world({ sits: [base, first, second] });
  const gain = async () => { const r = (await I.compareFor(null, { current: false })).rows[P]; return [r.baseline_at, r.post_at]; };
  const was = await gain();
  assertEquals(was, ['2026-05-20T00:00:00Z', '2026-08-20T00:00:00Z']);
  t.cohorts.push({ id: C3, name: 'ج', program_id: P3 });
  t.final_evaluations.push({ participant_id: P, program_id: B, status: 'approved', decision: 'pass', decided_at: '2026-09-01T00:00:00Z' });
  t.enrollments.find((e) => e.id === 'e2')!.status = 'withdrawn';
  t.enrollments.push({ id: 'e9', participant_id: P, cohort_id: C3, status: 'active', created_at: '2026-09-10T00:00:00Z' });
  assertEquals(await gain(), was);
});

Deno.test('أُعيد مبدئيه في برنامجه الحالي: زوجه منه، لا من بعدي البرنامج السابق', async () => {
  world({ sits: [sit('b0', BASE, '2026-06-20T00:00:00Z', 50), first, sit('b1', POST, '2026-08-20T00:00:00Z', 70)] });
  const r = (await I.compareFor([P])).rows[P];
  assertEquals([r.baseline_at, r.post_at, !!r.dimensions], ['2026-06-20T00:00:00Z', '2026-08-20T00:00:00Z', true]);
});

Deno.test('تقدير مدير البرنامج الأول لا يُقرن ببعدي الثاني، ودعوة السابق المنتظرة لا تُعرض ولا تُؤكَّد', async () => {
  const rated = { invited_at: '2026-05-15T00:00:00Z', submitted_at: '2026-05-18T00:00:00Z', answers: {} };
  world({ sits: [base, first, sit('b1', POST, '2026-08-20T00:00:00Z', 70)], raters: [rated] });
  assertEquals((await I.compareFor(null, { current: false })).rows[P].rater_change ?? null, null);
  const t = world({ raters: [{ status: 'awaiting', invited_at: '2026-05-15T00:00:00Z' }] });
  assertEquals((await I.awaitingFor([P])).length, 0);
  const e: any = await I.confirmRater({ kind: 'admin', email: 'boss@team.test' }, { id: 'r0', decision: 'confirm' }, async () => true).catch((x) => x);
  assertEquals([e.code, t.raters[0].invited_at], ['prior_program', '2026-05-15T00:00:00Z']);
});
