import './_test_env.ts';
// أعداد الخبير من المصدر الواحد (تصور بريد الخبير وأرقامه، المرحلة 1): رأس اللوحة ونظرة المشرف يتفقان على الحابس للنطاق نفسه،
// والنموذج للقراءة لا يُعدّ متأخرًا في أي موضع، وقاعدة العد واحدة
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
const EC = await import('./expert-counts.js');
const { overviewOf, OVERVIEW_KINDS } = await import('./supervisor-view.js');
const { QUEUE_SLA, lateCutoff } = await import('./queue-order.js');
const { isCounted } = await import('./counting.ts');
const { XP_COUNTS_AR } = await import('./labels.js');

const NOW = Date.parse('2026-12-13T09:00:00Z');
const ago = (d: number) => new Date(NOW - d * 864e5).toISOString();

// نطاق خبير واحد: بطاقات ووثائق ونماذج للقراءة قديمة، وحساب اختبار لا يُعدّ
const people = [
  { id: 'p1', name: 'أ', judge_id: 'x', judge: 'خ' }, { id: 'p2', name: 'ب', judge_id: 'x', judge: 'خ' },
  { id: 'p3', name: 'ج', judge_id: 'x', judge: 'خ' }, { id: 't', name: 'اختبار', judge_id: 'x', judge: 'خ', is_test: true },
];
const gates = [{ pid: 'p1', at: ago(10) }, { pid: 'p2', at: ago(1) }, { pid: 't', at: ago(9) }];
const caps = [{ pid: 'p3', at: ago(8) }, { pid: 'p2', at: ago(2) }];
const models = Array.from({ length: 40 }, (_, i) => ({ pid: ['p1', 'p2', 'p3'][i % 3], at: ago(30 + i) }));
function fixture() {
  const counted = people.filter(isCounted).map((p) => p.id);
  const items = [
    ...gates.map((g, i) => ({ kind: 'model_gate', id: `g${i}`, participant_id: g.pid, at: g.at })),
    ...caps.map((c) => ({ kind: 'capstone', id: c.pid, participant_id: c.pid, at: c.at })),
    ...models.map((m, i) => ({ kind: 'model', id: `m${i}`, participant_id: m.pid, at: m.at })),
    { kind: 'guidance', id: 'q1', participant_id: 'p1', at: ago(5) },
  ].filter((x) => counted.includes(x.participant_id));
  // حمولة xp.reviews كما يحسبها الخادم (advisor.ts bucket): بلا الاختبار، والمتأخر بمهلة النوع (lateCutoff)
  const cnt = (rows: any[], sla: number) => {
    const c = rows.filter((r) => counted.includes(r.pid));
    return { n: c.length, late: c.filter((r) => r.at <= lateCutoff(sla, NOW)).length };
  };
  const g = cnt(gates, QUEUE_SLA.gate), d = cnt(caps, QUEUE_SLA.doc);
  const reviews = { success: true, advisor: true, items: [], capstones: [], gates_counted: g.n, gates_late_counted: g.late, capstones_counted: d.n, capstones_late_counted: d.late, read_counted: models.length };
  return { items, people: people.filter(isCounted), reviews };
}

Deno.test('المهل من جدول واحد: نظرة المشرف والطابور يأخذان من COUNT_KINDS، والقراءة بلا مهلة', () => {
  assertEquals(QUEUE_SLA.gate, EC.COUNT_KINDS.model_gate.sla);
  assertEquals(QUEUE_SLA.doc, EC.COUNT_KINDS.capstone.sla);
  for (const k of Object.keys(OVERVIEW_KINDS)) assertEquals((OVERVIEW_KINDS as any)[k].sla, (EC.COUNT_KINDS as any)[k].sla, k);
  assertEquals(EC.COUNT_KINDS.model.sla, null);
  assertEquals(EC.bucketOf('model'), 'reading');
});

Deno.test('قاعدة العد واحدة: isCounted في counting.ts هي قاعدة expert-counts.js', () => {
  for (const p of [{}, { is_test: true }, { is_demo: true }, null]) assertEquals(isCounted(p as any), EC.isCounted(p));
});

Deno.test('النموذج للقراءة لا يُعدّ متأخرًا أبدًا ولا يدخل الحابس', () => {
  assertEquals(EC.lateDays('model', ago(400), NOW), 0);
  assertEquals(EC.itemLate('model', ago(400), NOW), 0);
  const c = EC.countsOf([{ kind: 'model', participant_id: 'p', at: ago(400) }], { now: NOW });
  assertEquals([c.blocking, c.blocking_late, c.reading], [0, 0, 1]);
  const { items, people: ps } = fixture();
  const o = overviewOf({ items, people: ps, now: NOW });
  assert(o.items.filter((x: any) => x.kind === 'model').every((x: any) => x.late === 0 && !x.late_ar));
  assert(o.judges.every((j: any) => j.late <= j.pending));
});

Deno.test('نظرة المشرف: الحابس ومتأخره ومحبوسوه والقراءة وللعلم بأقسام مفصولة', () => {
  const { items, people: ps, reviews } = fixture();
  const o = overviewOf({ items, people: ps, now: NOW });
  assertEquals([o.blocking, o.blocking_late, o.blocking_people, o.reading, o.fyi], [4, 2, 3, 40, 1]);
  // وهو ما تحمله حمولة الرأس من الخادم للنطاق نفسه (وتطابق الرأس نفسه في leaders-app/src/expert-counts.test.js)
  assertEquals(reviews.gates_counted + reviews.capstones_counted, o.blocking);
  assertEquals(reviews.gates_late_counted + reviews.capstones_late_counted, o.blocking_late);
});

Deno.test('totalsReady: لا رقم قبل إجماليات الخادم', () => {
  assertEquals(EC.totalsReady(undefined), false);
  assertEquals(EC.totalsReady({ success: true, advisor: true, items: [] }), false);
  assertEquals(EC.totalsReady(fixture().reviews), true);
});

Deno.test('التعريفات بجانب الأرقام بلا شَرطات وبالمعدود العربي', () => {
  const all = [XP_COUNTS_AR.counting, XP_COUNTS_AR.blocking(4, 2), XP_COUNTS_AR.blocking(11, 1), XP_COUNTS_AR.reading(40), XP_COUNTS_AR.fyi(1),
    XP_COUNTS_AR.blockingDef(3, 7), XP_COUNTS_AR.readingDef, XP_COUNTS_AR.fyiDef];
  for (const s of all) assert(!/[-–—]/.test(s), s);
  assertEquals(XP_COUNTS_AR.blocking(4, 2), '4 بنود تحبس مشاركين، منها بندان تجاوزا المهلة');
  assertEquals(XP_COUNTS_AR.reading(40), '40 نموذجًا للقراءة');
  assert(XP_COUNTS_AR.readingDef.includes('احتُسبت لأصحابها عند التسليم ولا تحبس أحدًا'));
  assert(XP_COUNTS_AR.blockingDef(3, 7).includes('3 أيام للبطاقة'));
});
