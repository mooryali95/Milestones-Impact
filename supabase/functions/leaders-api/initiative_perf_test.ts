// أداء الاكتمال (بعد #810): لوحة الجهة تبني كل وثيقة معتمدة مرة واحدة للسجل والإحصاء معًا، والتنزيلات تبني بتوازٍ محدود
// (FACTS_CONCURRENCY)، وتعذّر بناء صف واحد يجعل اكتماله null ولا يُسقط التنزيل. والقيم المعروضة نفسها قبل المشاركة وبعدها
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const X = await import('./capstone.ts');
const C = await import('./coordinator.ts');
const IL = await import('./initiative-list.ts');
const { CHARTER_KEY } = await import('./capstone.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ORG = U(995001);
const charter = (pid: string, status: string | null, title = 'مبادرة') => ({ participant_id: pid, status, answers: { title }, learning_models: { key: CHARTER_KEY } });
const embed = { embed: (t: string, row: any) => (t === 'model_submissions' ? row : null) };
const full = { done: 6, total: 6, pct: 100, closing_left: 0 }, part = { done: 4, total: 6, pct: 67, closing_left: 2 };

// جهة بثلاث معتمدة (واحدة ناقصة)، ومقدَّمة، وبطاقة بلا صف، ومشارك لم يبدأ
function org(fail?: (table: string, op: { kind: string; cols?: string }) => { message: string } | null) {
  const ids = ['a1', 'a2', 'a3', 's1', 'c1', 'n1'];
  installFake({
    participants: ids.map((id) => ({ id, full_name: id, organization_id: ORG, is_demo: false, is_test: false })),
    capstones: [
      { participant_id: 'a1', status: 'approved', readiness: 90, doc_options: {} },
      { participant_id: 'a2', status: 'approved', readiness: 95, doc_options: {} },
      { participant_id: 'a3', status: 'approved', readiness: 80, doc_options: {} },
      { participant_id: 's1', status: 'submitted', readiness: 70, doc_options: {} },
    ],
    model_submissions: [charter('a1', 'reviewed'), charter('a2', 'reviewed'), charter('a3', 'reviewed'), charter('s1', 'reviewed'), charter('c1', 'submitted')],
    tracking: [], capstone_updates: [], cohorts: [],
  }, { ...embed, fail });
}
const counting = () => {
  const calls: Record<string, number> = {};
  X._completenessBuilder(async (p: any) => { calls[p.id] = (calls[p.id] || 0) + 1; return p.id === 'a2' ? part : full; });
  return calls;
};

Deno.test('لوحة الجهة (orgInitiativesFor): السجل والإحصاء معًا يبنيان كل وثيقة معتمدة مرة واحدة، والقيم كما لو حُسب كل منهما وحده', async () => {
  org();
  const c = { organization_id: ORG, permissions: { list: true, initiatives: true, initiative_stats: true } };
  try {
    // المرجع: كل منهما وحده كما كان قبل المشاركة (بناءان لكل معتمدة)
    let calls = counting();
    const list0 = await X.orgList(ORG);
    const stats0 = await X.orgInitiativeStats(ORG);
    assertEquals(calls, { a1: 2, a2: 2, a3: 2 });
    calls = counting();
    const got = await C.orgInitiativesFor(c, { coord_initiatives: true });
    assertEquals(calls, { a1: 1, a2: 1, a3: 1 });
    assertEquals(got.list, list0);
    assertEquals(got.stats, stats0);
    assertEquals([got.stats.total, got.stats.approved, got.stats.complete], [6, 3, 2]);
    // بلا إذن الإحصاء: السجل وحده ببناء واحد، ولا إحصاء
    calls = counting();
    const noStats = await C.orgInitiativesFor({ ...c, permissions: { list: true, initiatives: true } }, { coord_initiatives: true });
    assertEquals([noStats.stats, noStats.list], [null, list0]);
    assertEquals(calls, { a1: 1, a2: 1, a3: 1 });
    // بحجب رؤية المبادرات: لا قراءة ولا بناء
    calls = counting();
    assertEquals(await C.orgInitiativesFor(c, { coord_initiatives: false }), { list: [], stats: null });
    assertEquals(calls, {});
  } finally { X._completenessBuilder(null); }
});

Deno.test('orgList بأعمدة محسوبة سلفًا ناقصة: يحسب الناقص وحده بالقاعدة نفسها', async () => {
  org();
  try {
    const calls = counting();
    const pre = await X.initiativeStatusFor(['a1'], { live: false });
    assertEquals(calls, { a1: 1 });
    const list = await X.orgList(ORG, pre);
    assertEquals(calls, { a1: 1, a2: 1, a3: 1 });
    assertEquals(list.map((x: any) => [x.participant_id, x.stage.key, x.fully_complete]).sort(),
      [['a1', 'approved', true], ['a2', 'approved', false], ['a3', 'approved', true], ['c1', 'card', false], ['s1', 'submitted', false]]);
  } finally { X._completenessBuilder(null); }
});

Deno.test('تعذّر بناء صف واحد: اكتماله null و«مكتملة» لا، والبقية كما هي، ولا يسقط الحساب (initiativeStatusFor لتنزيل المشاركين)', async () => {
  org();
  X._completenessBuilder(async (p: any) => { if (p.id === 'a2') throw new Error('boom'); return full; });
  try {
    const x = await X.initiativeStatusFor(['a1', 'a2', 'a3', 's1', 'c1', 'n1']);
    assertEquals([x.a2.completeness, x.a2.completion, x.a2.fully_complete, x.a2.doc_done], [null, null, false, false]);
    assertEquals([x.a1.completion, x.a1.fully_complete, x.a3.fully_complete], [100, true, true]);
    assertEquals([x.s1.completion, x.c1.completion], [100, 100]);
  } finally { X._completenessBuilder(null); }
});

// التنزيل من قائمة المبادرات (exportInitiatives) على قاعدة أكبر من صفحة إثراء
function world(n: number) {
  const people: Row[] = [], caps: Row[] = [], subs: Row[] = [];
  const M = U(996000);
  for (let i = 1; i <= n; i++) {
    const id = U(996100 + i);
    people.push({ id, full_name: `قائد ${i}`, email: `p${i}@example.sa`, organization_id: ORG, organization_name: 'جهة', work_scope: 'project', is_demo: false, is_test: false, status: 'enrolled' });
    subs.push({ id: U(996500 + i), participant_id: id, model_id: M, answers: { title: `مبادرة ${i}` }, status: 'submitted' });
    caps.push({ id, participant_id: id, status: i % 2 ? 'approved' : 'draft', readiness: 50, revisions: 0, submitted_at: null, reviewed_at: null, score: i % 2 ? 70 : null, sponsor_status: null, doc_options: {} });
  }
  const tables: Record<string, Row[]> = {
    participants: people, capstones: caps, model_submissions: subs,
    learning_models: [{ id: M, key: CHARTER_KEY, title_ar: 'بطاقة المبادرة' }],
    cohorts: [], experts: [], enrollments: [], cohort_group_members: [], cohort_groups: [], app_settings: [], audit_log: [], placements: [],
    tracking: [], capstone_updates: [], final_evaluations: [],
  };
  installFake(tables, { embed: (t, r, all) => (t === 'model_submissions' ? { learning_models: all.learning_models.find((x) => x.id === r.model_id) || null } : null) });
  return people.map((p) => p.id);
}

Deno.test('تنزيل المبادرات: التوازي لا يتجاوز FACTS_CONCURRENCY ويُستعمل فعلًا، وتعذّر بناء صف لا يسقط التنزيل، والترتيب كالقائمة', async () => {
  const ids = world(40);
  const bad = ids[4];
  let inFlight = 0, peak = 0;
  const builds: string[] = [];
  X._readinessBuilder(async () => 50);
  X._completenessBuilder(async (p: any) => {
    builds.push(p.id);
    inFlight++; peak = Math.max(peak, inFlight);
    await new Promise((r) => setTimeout(r, 2));
    inFlight--;
    if (p.id === bad) throw new Error('build failed');
    return full;
  });
  try {
    const admin = { email: 'w@x.sa', role: 'admin', id: 'a1' } as any;
    const out: any = await IL.exportInitiatives({ kind: 'admin', admin }, { sort: 'name' });
    assertEquals(out.rows.length, 40);
    assert(peak <= X.FACTS_CONCURRENCY, `peak ${peak}`);
    assert(peak > 1, 'البناء متوازٍ');
    // كل صف بُني مرة واحدة
    assertEquals(builds.length, 40);
    assertEquals(new Set(builds).size, 40);
    const row = out.rows.find((r: Row) => r.participant_id === bad);
    assertEquals([row.completeness, row.fully_complete], [null, false]);
    assert(out.rows.filter((r: Row) => r.participant_id !== bad).every((r: Row) => r.completeness?.pct === 100));
    // الترتيب نفسه الذي تعرضه القائمة بالفرز ذاته
    const listed: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 100, sort: 'name' });
    assertEquals(out.rows.map((r: Row) => r.participant_id), listed.rows.map((r: Row) => r.participant_id));
  } finally { X._readinessBuilder(null); X._completenessBuilder(null); }
});

Deno.test('eachLimit: لا يتجاوز السقف، ويمر على كل عنصر بفهرسه مرة، ويرفض برفض fn', async () => {
  let inFlight = 0, peak = 0;
  const seen: number[] = [];
  await X.eachLimit(Array.from({ length: 17 }, (_, i) => i), 4, async (x, i) => {
    assertEquals(x, i);
    inFlight++; peak = Math.max(peak, inFlight);
    await new Promise((r) => setTimeout(r, (x % 3) + 1));
    inFlight--; seen.push(x);
  });
  assertEquals(peak, 4);
  assertEquals(seen.sort((a, b) => a - b), Array.from({ length: 17 }, (_, i) => i));
  await X.eachLimit([], 4, async () => { throw new Error('never'); });
  await assertRejects(() => X.eachLimit([1, 2, 3], 2, async (x) => { if (x === 2) throw new Error('x'); }), Error, 'x');
});

Deno.test('لوحة الجهة: تعذّر الحساب المشترك لا يُسقط السجل (يحسب ما يحتاجه بنفسه بالقيم نفسها) والإحصاء null كما كان', async () => {
  org();
  const c = { organization_id: ORG, permissions: { list: true, initiatives: true, initiative_stats: true } };
  const err = console.error;
  try {
    counting();
    const list0 = await X.orgList(ORG);
    // قراءة الحساب المشترك وحدها (participants بعمود id) تفشل، وقراءة السجل تمر
    org((t, op) => (t === 'participants' && op.cols === 'id' ? { message: 'boom' } : null));
    const calls = counting();
    console.error = () => {};
    const got = await C.orgInitiativesFor(c, { coord_initiatives: true });
    assertEquals(got.stats, null);
    assertEquals(got.list, list0);
    assertEquals(calls, { a1: 1, a2: 1, a3: 1 });
  } finally { console.error = err; X._completenessBuilder(null); }
});
