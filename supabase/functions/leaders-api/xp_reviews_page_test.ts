// قائمة «راجع» في بوابة الخبير، المرحلة 3 (الخادم) من تصور لوحة الخبير المعتمد:
// 1 سقفان منفصلان (البطاقة لا تسقط تحت سقف القراءة)، 2 صفحات الطابور بترتيب late|due|oldest كمقارن الواجهة، 3 الدفعة وحساب
// الاختبار، 4 ما أسنده الفريق لنفسه يخرج داخل الاستعلام قبل السقف، 5 الوثائق بعددها الدقيق، 7 قائمة خفيفة والتسليم عند فتحه،
// 8 بند مستقل للبطاقة في صندوق الخبير. قاعدة في الذاكرة (installFake)، بلا شبكة.
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const { db, Fail } = await import('./core.ts');
const V = await import('./advisor.ts');
const { resetFallbackCache } = await import('./fallback-advisor.ts');
const { READ_CAP } = await import('./model-review.js');
const { mergeQueuePage, QUEUE_ORDERS, QUEUE_SLA, XP_QUEUE_FETCH } = await import('./queue-order.js');
const { expertQueue, queueItemsFor, QUEUE_TYPES } = await import('./peer.js');

type Row = Record<string, any>;
const XA = 'xA', XB = 'xB';
const NOW = Date.now();
const ago = (days: number, extraMin = 0) => new Date(NOW - days * 864e5 - extraMin * 6e4).toISOString();
const expert = (id: string) => ({ id, full_name: `خبير ${id}`, email: `${id}@example.test`, status: 'active', roles: ['advisor'] });

function world(n = 6, { test = [] as string[] } = {}) {
  const people = Array.from({ length: n }, (_, i) => `p${i}`);
  const tables: Record<string, Row[]> = {
    experts: [expert(XA), expert(XB)],
    cohorts: [
      { id: 'cA', name: 'دفعة أ', status: 'running', is_default: false, organization_id: null, advisor_expert_id: XA },
      { id: 'cA2', name: 'دفعة ب', status: 'running', is_default: false, organization_id: null, advisor_expert_id: XA },
      { id: 'cB', name: 'دفعة غيره', status: 'running', is_default: false, organization_id: null, advisor_expert_id: XB },
    ],
    participants: [...people, 'q0'].map((id) => ({ id, full_name: `قائد ${id}`, organization_name: `جهة ${id}`, organization_id: null, is_demo: false, is_test: test.includes(id), status: 'active' })),
    // النصف الثاني في دفعته الثانية، وq0 لخبير آخر
    enrollments: [...people.map((id, i) => ({ participant_id: id, cohort_id: i % 2 ? 'cA2' : 'cA', status: 'active', created_at: '2026-10-01T00:00:00Z' })),
      { participant_id: 'q0', cohort_id: 'cB', status: 'active', created_at: '2026-10-01T00:00:00Z' }],
    learning_models: [
      { id: 'm-card', key: 'initiative-charter', title_ar: 'بطاقة المبادرة', fields: [{ key: 'goal', label: 'الهدف' }] },
      { id: 'm-reg', key: 'milestone-register', title_ar: 'سجل المعالم', fields: [{ key: 'x', label: 'س' }] },
    ],
    model_submissions: [], capstones: [], cohort_groups: [], cohort_group_members: [], cohort_experts: [], app_settings: [], audit_log: [],
    final_evaluations: [], programs: [{ id: 'prog', is_default: true, name: 'البرنامج' }], organizations: [],
  };
  const selects: { table: string; cols: string }[] = [];
  const fake = installFake(tables, {
    embed: (t, r, all) => (t === 'model_submissions'
      ? { participants: all.participants.find((p) => p.id === r.participant_id) || null, learning_models: all.learning_models.find((m) => m.id === r.model_id) || null }
      : t === 'capstones' ? { participants: all.participants.find((p) => p.id === r.participant_id) || null }
      : t === 'cohort_group_members' ? { cohort_groups: all.cohort_groups.find((g) => g.id === r.group_id) || null } : null),
    fail: (t, op) => { if (op.kind === 'select') selects.push({ table: t, cols: String(op.cols) }); return null; },
  });
  resetFallbackCache?.();
  let k = 0;
  const sub = (pid: string, model: string, at: string, extra: Row = {}) => { const row = { id: `s${++k}`, participant_id: pid, model_id: model, status: 'submitted', submitted_at: at, answers: { goal: 'نص' }, ...extra }; tables.model_submissions.push(row); return row; };
  const cap = (pid: string, at: string) => tables.capstones.push({ participant_id: pid, status: 'submitted', submitted_at: at, revisions: 0 });
  return { tables, fake, selects, sub, cap, people, ex: (id: string) => tables.experts.find((x) => x.id === id)! };
}

// الترتيب المتوقع من الجداول كلها بالمقارن نفسه، لموازنة صفحات الخادم به
function expected(w: ReturnType<typeof world>, order: string, mine = (_r: Row) => true) {
  const pend = w.tables.model_submissions.filter((s) => s.status === 'submitted' && s.model_id === 'm-card' && s.review_owner !== 'team' && w.people.includes(s.participant_id) && mine(s));
  const caps = w.tables.capstones.filter((c) => c.status === 'submitted' && w.people.includes(c.participant_id));
  return mergeQueuePage([
    { kind: 'gate', rows: pend.map((s) => ({ key: `gate:${s.id}`, at: s.submitted_at, name: `قائد ${s.participant_id}` })) },
    { kind: 'doc', rows: caps.map((c) => ({ key: `doc:${c.participant_id}`, at: c.submitted_at, name: `قائد ${c.participant_id}` })) },
  ], { order, offset: 0, limit: 1e6, now: Date.now() }).map((r: any) => r.key);
}
const keysOf = (r: any) => {
  const gates = (r.items || []).filter((x: any) => x.status === 'submitted' && x.model_id === 'm-card').map((x: any) => ({ key: `gate:${x.id}`, at: x.submitted_at, name: x.participants?.full_name || '' }));
  const docs = (r.capstones || []).map((x: any) => ({ key: `doc:${x.participant_id}`, at: x.submitted_at, name: x.participants?.full_name || '' }));
  return mergeQueuePage([{ kind: 'gate', rows: gates }, { kind: 'doc', rows: docs }], { order: r.queue_order, offset: 0, limit: 1e6, now: Date.now() }).map((x: any) => x.key);
};

Deno.test('1: سقفان منفصلان: البطاقة الأحدث تظهر ولو زاد ما للقراءة على سقفه، والأعداد لكل قائمة', async () => {
  const w = world(4);
  try {
    for (let i = 0; i < READ_CAP + 15; i++) w.sub(w.people[i % 4], 'm-reg', ago(40, i));
    const late = [w.sub('p1', 'm-card', ago(0, 1)), w.sub('p2', 'm-card', ago(0, 2)), w.sub('p3', 'm-card', ago(0, 3))];
    const r: any = await V.reviews(w.ex(XA));
    const read = r.items.filter((x: any) => x.status === 'submitted' && x.model_id === 'm-reg');
    assertEquals([read.length, r.read_total, r.read_shown], [READ_CAP, READ_CAP + 15, READ_CAP]);
    assertEquals(r.gates_total, 3);
    for (const c of late) assert(r.items.some((x: any) => x.id === c.id), `البطاقة ${c.id} سقطت تحت السقف`);
    assertEquals(r.pending_total, READ_CAP + 15 + 3);
    assertEquals(r.queue_total, 3);
    assertEquals(r.queue_next, null);
  } finally { w.fake.restore(); }
});

Deno.test('2: صفحات الطابور بترتيب late|due|oldest كمقارن الواجهة، والإزاحة تكمل بلا تكرار ولا فجوة', async () => {
  const w = world(12);
  try {
    // أعمار متفرقة حول مهلتي البطاقة والوثيقة، ودقائق مختلفة فلا يتساوى تسليمان
    for (let i = 0; i < 130; i++) w.sub(w.people[i % 12], 'm-card', ago(i % (QUEUE_SLA.gate as number + 6), i));
    for (let i = 0; i < 12; i++) w.cap(w.people[i], ago(i % (QUEUE_SLA.doc as number + 5), 500 + i));
    for (const order of QUEUE_ORDERS) {
      const want = expected(w, order);
      assertEquals(want.length, 142);
      const first: any = await V.reviews(w.ex(XA), { order });
      assertEquals([first.queue_order, first.queue_offset, first.queue_shown, first.queue_total, first.queue_next], [order, 0, XP_QUEUE_FETCH, 142, XP_QUEUE_FETCH], order);
      assertEquals(keysOf(first), want.slice(0, XP_QUEUE_FETCH), `${order}: الصفحة الأولى`);
      const next: any = await V.reviews(w.ex(XA), { order, part: 'queue', offset: first.queue_next });
      assertEquals([next.part, next.queue_shown, next.queue_next], ['queue', 42, null], order);
      assertEquals(keysOf(next), want.slice(XP_QUEUE_FETCH), `${order}: الصفحة التالية`);
      // صفحة الطابور وحدها: لا قراءة ولا فريق
      assertEquals([next.read_total, next.to_read], [undefined, undefined]);
    }
    // الترتيب غير المعروف يعود إلى الافتراضي، والإزاحة والحد محصوران
    const odd: any = await V.reviews(w.ex(XA), { order: 'x', offset: -5, limit: 10_000, part: 'queue' });
    assertEquals([odd.queue_order, odd.queue_offset, odd.queue_shown], ['late', 0, XP_QUEUE_FETCH]);
    // المتأخر بعدده الدقيق لكل نوع
    const lateG = w.tables.model_submissions.filter((s) => Math.floor((Date.now() - Date.parse(s.submitted_at)) / 864e5) > (QUEUE_SLA.gate as number)).length;
    assertEquals(odd.gates_late, lateG);
  } finally { w.fake.restore(); }
});

Deno.test('2ب: ما بعد الإزاحة 900 يُقرأ كاملًا رغم حد صفوف الرد في PostgREST (max_rows = 1000)', async () => {
  const w = world(3);
  // القاعدة الحقيقية تقطع كل رد عند ألف صف صامتة: يُحاكى هنا على limit وrange
  const orig = (db as any).from;
  (db as any).from = (t: string) => {
    const q = orig(t);
    const lim = q.limit, rng = q.range;
    q.limit = (k: number) => lim(Math.min(k, 1000));
    q.range = (a: number, b: number) => rng(a, Math.min(b, a + 999));
    return q;
  };
  try {
    for (let i = 0; i < 1150; i++) w.sub(w.people[i % 3], 'm-card', ago(0, i + 1));
    const want = expected(w, 'oldest');
    const r: any = await V.reviews(w.ex(XA), { order: 'oldest', part: 'queue', offset: 1000 });
    assertEquals([r.queue_total, r.queue_shown, r.queue_next], [1150, 100, 1100]);
    assertEquals(keysOf(r), want.slice(1000, 1100));
    const last: any = await V.reviews(w.ex(XA), { order: 'oldest', part: 'queue', offset: 1100 });
    assertEquals([last.queue_shown, last.queue_next], [50, null]);
    assertEquals(keysOf(last), want.slice(1100));
  } finally { (db as any).from = orig; w.fake.restore(); }
});

Deno.test('3: الدفعة لكل صف وأسماؤها، وحساب الاختبار يُعرض ولا يُعدّ فيتفق الإجمالي وما يُعدّ', async () => {
  const w = world(4, { test: ['p3'] });
  try {
    w.sub('p0', 'm-card', ago(1)); w.sub('p1', 'm-card', ago(5)); w.sub('p3', 'm-card', ago(9));
    w.sub('p0', 'm-reg', ago(2)); w.sub('p3', 'm-reg', ago(2));
    w.cap('p3', ago(20)); w.cap('p2', ago(1));
    const r: any = await V.reviews(w.ex(XA));
    assertEquals([r.gates_total, r.gates_counted], [3, 2]);
    assertEquals([r.read_total, r.read_counted], [2, 1]);
    assertEquals([r.capstones_total, r.capstones_counted, r.capstones_late, r.capstones_late_counted], [2, 1, 1, 0]);
    assertEquals([r.queue_total, r.queue_counted], [5, 3]);
    // حساب الاختبار في القائمة بوسمه
    assert(r.items.some((x: any) => x.participant_id === 'p3' && x.participants?.is_test === true));
    // الدفعة: p0 وp2 في دفعة أ، وp1 وp3 في دفعة ب
    const byP = new Map<string, string>([...r.items, ...r.capstones].map((x: any) => [x.participant_id, x.cohort_id]));
    assertEquals([byP.get('p0'), byP.get('p1'), byP.get('p2'), byP.get('p3')], ['cA', 'cA2', 'cA', 'cA2']);
    assertEquals(r.cohorts, [{ id: 'cA', name: 'دفعة أ' }, { id: 'cA2', name: 'دفعة ب' }]);
    // تعذّر قراءة الدفعات لا يُسقط القائمة: يغيب التجميع وحده
    const w2 = world(2);
    w2.sub('p0', 'm-card', ago(1));
    const real = (db as any).from;
    (db as any).from = (t: string) => { const q = real(t); if (t !== 'cohorts') return q; const sel = q.select; q.select = (c: string, o?: any) => { const out = sel(c, o); if (String(c).includes('name, is_default')) out.then = (ok: any, bad: any) => Promise.resolve({ data: null, error: { message: 'down' } }).then(ok, bad); return out; }; return q; };
    try {
      const r2: any = await V.reviews(w2.ex(XA));
      assertEquals([r2.success, r2.gates_total, r2.cohorts], [true, 1, []]);
      assertEquals(r2.items[0].cohort_id, null);
    } finally { (db as any).from = real; w2.fake.restore(); }
  } finally { w.fake.restore(); }
});

Deno.test('4: ما أسنده الفريق لنفسه يخرج داخل الاستعلام قبل السقف والعدّ، وقبل ترحيل العمود بلا مرشح', async () => {
  const w = world(3);
  try {
    // أقدم ما للقراءة مسند للفريق: لا يأخذ مكانًا تحت السقف ولا يُعدّ
    for (let i = 0; i < 5; i++) w.sub('p0', 'm-reg', ago(90, i), { review_owner: 'team' });
    for (let i = 0; i < READ_CAP; i++) w.sub(w.people[i % 3], 'm-reg', ago(30, i));
    w.sub('p1', 'm-card', ago(2), { review_owner: 'team' });
    const mine = w.sub('p2', 'm-card', ago(1), { review_owner: 'advisor' });
    const r: any = await V.reviews(w.ex(XA));
    const read = r.items.filter((x: any) => x.status === 'submitted' && x.model_id === 'm-reg');
    assertEquals([read.length, r.read_total], [READ_CAP, READ_CAP]);
    assert(!read.some((x: any) => x.review_owner === 'team'), 'مسند الفريق تحت السقف');
    assertEquals(r.gates_total, 1);
    assertEquals(r.items.filter((x: any) => x.model_id === 'm-card').map((x: any) => x.id), [mine.id]);
    // قبل الترحيل: مرشح العمود يُرفض (42703) فتُعاد القراءة بلا مرشح، ولا إسناد قبله
    const real = (db as any).from;
    (db as any).from = (t: string) => {
      const q = real(t); const or = q.or;
      q.or = (x: string) => { const out = or(x); if (x.includes('review_owner')) out.then = (ok: any, bad: any) => Promise.resolve({ data: null, count: null, error: { code: '42703', message: 'column model_submissions.review_owner does not exist' } }).then(ok, bad); return out; };
      return q;
    };
    try {
      for (const s of w.tables.model_submissions) delete s.review_owner;
      const r2: any = await V.reviews(w.ex(XA));
      assertEquals([r2.success, r2.gates_total, r2.read_total], [true, 2, READ_CAP + 5]);
    } finally { (db as any).from = real; }
  } finally { w.fake.restore(); }
});

Deno.test('5: الوثائق بعددها الدقيق في صفحات الطابور، فلا قطع صامت عند المئتين', async () => {
  const w = world(230);
  try {
    for (let i = 0; i < 230; i++) w.cap(w.people[i], ago(i % 20, i));
    const r: any = await V.reviews(w.ex(XA));
    assertEquals([r.capstones_total, r.capstones.length, r.queue_next], [230, XP_QUEUE_FETCH, XP_QUEUE_FETCH]);
    const seen = new Set(r.capstones.map((x: any) => x.participant_id));
    let offset = r.queue_next;
    while (offset != null) {
      const p: any = await V.reviews(w.ex(XA), { part: 'queue', offset });
      for (const x of p.capstones) { assert(!seen.has(x.participant_id), `تكرار ${x.participant_id}`); seen.add(x.participant_id); }
      offset = p.queue_next;
    }
    assertEquals(seen.size, 230);
  } finally { w.fake.restore(); }
});

Deno.test('7: قائمة خفيفة بلا إجابات ولا أسئلة، والتسليم يُقرأ عند فتحه بتفويض التقييم نفسه', async () => {
  const w = world(2);
  try {
    const s = w.sub('p0', 'm-reg', ago(1));
    const owned = w.sub('p1', 'm-card', ago(1), { review_owner: 'team' });
    const other = w.sub('q0', 'm-reg', ago(1));
    w.selects.length = 0;
    await V.reviews(w.ex(XA));
    const lists = w.selects.filter((x) => x.table === 'model_submissions' && x.cols.includes('participants('));
    assert(lists.length > 0);
    for (const l of lists) { assert(!/\banswers\b/.test(l.cols), l.cols); assert(!/\bfields\b/.test(l.cols), l.cols); }
    const one: any = await V.reviewItem(w.ex(XA), { id: s.id });
    assertEquals(one, { success: true, item: { id: s.id, answers: { goal: 'نص' }, fields: [{ key: 'x', label: 'س' }] } });
    const code = (p: Promise<unknown>) => p.then(() => 'ok', (e) => (e instanceof Fail ? (e as any).status : 'throw'));
    assertEquals(await code(V.reviewItem(w.ex(XB), { id: s.id })), 403, 'خبير آخر');
    assertEquals(await code(V.reviewItem(w.ex(XA), { id: other.id })), 403, 'مشارك ليس من دفعته');
    assertEquals(await code(V.reviewItem(w.ex(XA), { id: owned.id })), 403, 'مسند للفريق');
    assertEquals(await code(V.reviewItem(w.ex(XA), { id: 'nope' })), 404);
    assertEquals(await code(V.reviewItem(w.ex(XA), {})), 400);
  } finally { w.fake.restore(); }
});

Deno.test('8: صندوق الخبير يعدّ البطاقة قرارًا مستقلًا (card) لا «تسليمًا بانتظار تقييمك»', () => {
  assert(QUEUE_TYPES.includes('card'));
  const items = queueItemsFor({ submissions: [
    { status: 'submitted', submitted_at: ago(4), gate: true },
    { status: 'submitted', submitted_at: ago(2), learning_models: { key: 'initiative-charter' } },
    { status: 'submitted', submitted_at: ago(1), gate: false },
    { status: 'reviewed', submitted_at: ago(1), gate: true },
  ] });
  assertEquals(items.map((x: any) => [x.type, x.n, !!x.gate]), [['card', 2, true], ['model', 1, false]]);
  assertEquals(items[0].text, 'بطاقة المبادرة بانتظار اعتمادك');
  assert(!items[0].text.includes('تسليم'));
  assertEquals(items[0].since, ago(4));
  const q: any = expertQueue({ people: [{ id: 'a', name: 'أ', src: { submissions: [{ status: 'submitted', gate: true }, { status: 'submitted' }] } }] });
  assertEquals([q.by_type.card, q.by_type.model, q.total], [1, 1, 2]);
});
