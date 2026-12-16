// الميزة 2: المشرف الافتراضي مستوى ثالث في advisorOf وadvisorsOf وmyParticipantIds، والتعذّر المؤقت يبقى مجهولًا (503)
// لا احتياطيًا، والخادم يرفض تعيينه محكّمًا صريحًا.
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
const { db, Fail } = await import('./core.ts');
const { advisorOf, advisorsOf, myParticipantIds, fallbackCoverage } = await import('./advisor.ts');
const { resetFallbackCache } = await import('./fallback-advisor.ts');

type Row = Record<string, any>;
const FB = '00000000-0000-0000-0000-0000000000fb';
const ADV = '00000000-0000-0000-0000-0000000000a1';

function install(tables: Record<string, Row[]>, fail: (t: string) => boolean = () => false) {
  const from = (table: string) => {
    const filters: ((r: Row) => boolean)[] = [];
    let range: [number, number] | null = null;
    let single = false;
    const run = () => {
      if (fail(table)) return { data: null, error: { code: 'XX000', message: 'boom' } };
      let rows = (tables[table] || []).filter((r) => filters.every((f) => f(r)));
      if (table === 'cohort_group_members') {
        rows = rows.map((r) => ({ ...r, cohort_groups: { advisor_expert_id: (tables.cohort_groups || []).find((g) => g.id === r.group_id)?.advisor_expert_id ?? null } }));
      }
      if (range) rows = rows.slice(range[0], range[1] + 1);
      return { data: single ? rows[0] ?? null : rows, error: null };
    };
    const q: any = {
      select: () => q, order: () => q,
      eq: (c: string, v: unknown) => { filters.push((r) => (r[c] ?? null) === v || (v === false && !r[c])); return q; },
      in: (c: string, vs: unknown[]) => { filters.push((r) => vs.includes(r[c])); return q; },
      not: (c: string, op: string, v: unknown) => { if (op === 'is' && v === null) filters.push((r) => r[c] != null); return q; },
      range: (f: number, t: number) => { range = [f, t]; return q; },
      maybeSingle: () => { single = true; return q; },
      then: (ok: (x: unknown) => unknown, bad: (e: unknown) => unknown) => Promise.resolve(run()).then(ok, bad),
    };
    return q;
  };
  Object.assign(db as any, { from });
  resetFallbackCache();
  return { restore: () => { delete (db as any).from; resetFallbackCache(); } };
}

function world(fallback: string | null = FB): Record<string, Row[]> {
  return {
    app_settings: fallback ? [{ key: 'fallback_advisor', value: { expert_id: fallback } }] : [],
    experts: [
      { id: FB, full_name: 'المشرف', email: 'fb@example.test', status: 'active', roles: ['advisor'] },
      { id: ADV, full_name: 'محكّم', email: 'a@example.test', status: 'active', roles: ['advisor'] },
    ],
    cohorts: [
      { id: 'open', is_default: true, organization_id: null, status: 'running', advisor_expert_id: null, created_at: '2026-10-01' },
      { id: 'cA', is_default: false, organization_id: 'A', status: 'running', advisor_expert_id: ADV, starts_on: '2026-11-01' },
    ],
    participants: [
      { id: 'p1', organization_id: null, is_demo: false },
      { id: 'p2', organization_id: 'A', is_demo: false },
      { id: 'p3', organization_id: null, is_demo: true },
    ],
    enrollments: [{ id: 'e1', participant_id: 'p2', cohort_id: 'cA', status: 'active', created_at: '2026-11-05' }], cohort_groups: [], cohort_group_members: [],
  };
}

Deno.test('advisorOf: بلا محكّم يعود المشرف الافتراضي، ومع محكّم يغلب المحكّم', async () => {
  const f = install(world());
  try {
    const a = await advisorOf({ id: 'p1', organization_id: null });
    assertEquals(a?.id, FB);
    assertEquals(a?.via, 'fallback');
    assertEquals((await advisorOf({ id: 'p2', organization_id: 'A' }))?.id, ADV);
    assertEquals(await advisorOf({ id: 'p3', organization_id: null, is_demo: true }), null);
  } finally { f.restore(); }
});

Deno.test('advisorOf: الاحتياطي غير المعتمد أو غير المضبوط لا يغطي أحدًا', async () => {
  const w = world(); w.experts[0].status = 'suspended';
  let f = install(w);
  try { assertEquals(await advisorOf({ id: 'p1', organization_id: null }), null); } finally { f.restore(); }
  f = install(world(null));
  try { assertEquals(await advisorOf({ id: 'p1', organization_id: null }), null); } finally { f.restore(); }
});

Deno.test('التعذّر المؤقت يبقى مجهولًا: 503 في advisorOf وغياب عن خريطة advisorsOf، لا احتياطي', async () => {
  const f = install(world(), (t) => t === 'cohort_group_members');
  try {
    const e = await assertRejects(() => advisorOf({ id: 'p1', organization_id: null }), Fail);
    assertEquals((e as any).status, 503);
    const m = await advisorsOf([{ id: 'p1', organization_id: null }]);
    assertEquals(m.has('p1'), false);
  } finally { f.restore(); }
});

Deno.test('تعذّر قراءة الإعداد يرمي 503 ولا يُفترض «بلا أحد»', async () => {
  const f = install(world(), (t) => t === 'app_settings');
  try {
    const e = await assertRejects(() => advisorOf({ id: 'p1', organization_id: null }), Fail);
    assertEquals((e as any).status, 503);
  } finally { f.restore(); }
});

Deno.test('advisorsOf وmyParticipantIds والتغطية من المصدر نفسه', async () => {
  const f = install(world());
  try {
    const m = await advisorsOf([{ id: 'p1', organization_id: null }, { id: 'p2', organization_id: 'A' }]);
    assertEquals(m.get('p1')?.id, FB);
    assertEquals(m.get('p2')?.id, ADV);
    assertEquals((await myParticipantIds(FB)).sort(), ['p1']);
    assertEquals((await myParticipantIds(ADV)).sort(), ['p2']);
    const cov = await fallbackCoverage();
    assertEquals(cov.covered, ['p1']);
    assertEquals(cov.nobody, []);
    assertEquals(cov.byCohort.get('open'), 1);
  } finally { f.restore(); }
  const g = install(world(null));
  try {
    const cov = await fallbackCoverage();
    assertEquals(cov.nobody, ['p1']);
    assertEquals(cov.nobodyCounted, 1);
  } finally { g.restore(); }
  // حساب الاختبار يبقى في nobody (القوائم التشغيلية) ولا يُعدّ في «ويمس N مشاركًا»
  const wt = world(null); wt.participants.push({ id: 'p4', organization_id: null, is_demo: false, is_test: true });
  const h = install(wt);
  try {
    const cov = await fallbackCoverage();
    assertEquals(cov.nobody.sort(), ['p1', 'p4']);
    assertEquals(cov.nobodyCounted, 1);
  } finally { h.restore(); }
  const g2 = install(world(null));
  try {
    assert(!(await myParticipantIds(FB)).length);
  } finally { g.restore(); }
});

Deno.test('تعذّر قراءة الدفعات أو الإلحاقات أو الخبراء يرمي 503 ولا يوسّع نطاق المشرف الافتراضي', async () => {
  for (const t of ['cohorts', 'enrollments', 'experts']) {
    const f = install(world(), (x) => x === t);
    try {
      await assertRejects(() => myParticipantIds(FB), Fail);
      await assertRejects(() => fallbackCoverage(), Fail);
    } finally { f.restore(); }
  }
  const g = install(world(), (x) => x === 'experts');
  try { await assertRejects(() => advisorOf({ id: 'p2', organization_id: 'A' }), Fail); } finally { g.restore(); }
});

Deno.test('تأكيد تغيير المشرف الافتراضي أو إفراغه بعدد عربي صحيح', async () => {
  const { fallbackChangeWarning } = await import('./settings.ts');
  assertEquals(fallbackChangeWarning(1, false), 'إفراغ المشرف الافتراضي يترك مشارك واحد بلا أحد يتابعهم');
  assert(fallbackChangeWarning(3, true).includes('3 مشاركين'));
});

Deno.test('fallbackState: تعذّر قراءة الخبير مجهول (null) لا missing، والمحذوف missing', async () => {
  const { fallbackState } = await import('./fallback-advisor.ts');
  const f = install(world(), (x) => x === 'experts');
  try { assertEquals((await fallbackState()).state, null); } finally { f.restore(); }
  const w = world(); w.experts = w.experts.filter((e) => e.id !== FB);
  const g = install(w);
  try { assertEquals((await fallbackState()).state, 'missing'); } finally { g.restore(); }
});
