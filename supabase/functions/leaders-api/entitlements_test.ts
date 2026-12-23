// ما لا يمنح شيئًا عند العطل: إعداد الدفع غير المقروء لا يجعل البندين مجانيين، وتعذّر فحص المقعد (D20)
// لا يثبّت إعفاءً، وتعذّر تعليق الشهادة لا يصير إلغاءً (D05). قاعدة مزيفة مكان العميل، بلا شبكة.
import './_test_env.ts';
import { assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
const { db, Fail } = await import('./core.ts');
const { countSeats, pinSponsor, pinSponsorFor, seatsUsed, seatsUsedByOrg, settings } = await import('./entitlements.ts');
const { access } = await import('./payments.ts');
const { suspendForReopen } = await import('./certificates.ts');

type Res = { data?: unknown; error?: unknown; count?: number | null };
type Op = [string, unknown[]];
const WRITES = ['insert', 'update', 'upsert', 'delete'];

// كل استعلام سلسلة تُسجَّل عملياتها، ونتيجتها من route بحسب الجدول والعمليات
function install(route: (table: string, ops: Op[]) => Res, rpc: () => Res = () => ({ data: null, error: null })) {
  const writes: { table: string; op: string; row: unknown }[] = [];
  const from = (table: string) => {
    const ops: Op[] = [];
    const q: any = new Proxy({}, {
      get(_t, k: string) {
        if (k === 'then') return (ok: (x: Res) => unknown, bad: (e: unknown) => unknown) => Promise.resolve(route(table, ops)).then(ok, bad);
        return (...args: unknown[]) => {
          ops.push([k, args]);
          if (WRITES.includes(k)) writes.push({ table, op: k, row: args[0] });
          return q;
        };
      },
    });
    return q;
  };
  Object.assign(db as any, { from, rpc: () => Promise.resolve(rpc()) });
  return { writes, restore: () => { delete (db as any).from; delete (db as any).rpc; } };
}
const failOf = async (fn: () => Promise<unknown>) => (await assertRejects(fn, Fail)) as InstanceType<typeof Fail>;
const ON = { id: true, enabled: true, currency: 'USD', assessment_cents: 100, program_cents: 9900 };
const ORG = { id: 'o1', name: 'جهة', short_name: null, status: 'active', contract_cents: null, show_value: true };

Deno.test('إعداد الدفع غير المقروء يرمي، ولا يعود access بالبندين مجانيين', async () => {
  const f = install(() => ({ data: null, error: { code: 'XX000', message: 'boom' } }));
  try {
    assertEquals((await failOf(() => settings())).code, 'db_error');
    assertEquals((await failOf(() => access({ id: 'p1', is_demo: false }))).code, 'db_error');
  } finally { f.restore(); }
});

Deno.test('صف الإعداد الغائب حقًا وحده يعني الدفع مطفأ', async () => {
  const f = install(() => ({ data: null, error: null }));
  try {
    assertEquals((await settings() as any).enabled, false);
  } finally { f.restore(); }
});

// المشارك مرتبط بجهة نشطة ولا حق له بعد، ودالة المقاعد لا تجيب
const seatDown = (t: string): Res => t === 'payment_settings' ? { data: ON, error: null }
  : t === 'participants' ? { data: { id: 'p1', organization_id: 'o1', is_demo: false }, error: null }
  : t === 'organizations' ? { data: ORG, error: null }
  : t === 'entitlements' ? { data: [], error: null }
  : t === 'audit_log' ? { data: null, error: null, count: 0 }
  : { data: null, error: null };
const rpcDown = () => ({ data: null, error: { code: 'PGRST202', message: 'Could not find the function leaders.pin_sponsor_seat' } });

Deno.test('تعذّر فحص المقعد (D20): 503 بلا أي إعفاء مدرج، ومسارات الربط لا ترمي', async () => {
  const f = install(seatDown, rpcDown);
  try {
    const e = await failOf(() => pinSponsor({ id: 'p1' }, ORG));
    assertEquals([e.status, e.code], [503, 'seat_check_unavailable']);
    assertEquals(await pinSponsorFor('p1'), false);
    assertEquals(f.writes.filter((w) => w.table === 'entitlements').length, 0);
    // التنبيه أُثبت في السجل مرة (والتهدئة تمنع تكراره)
    assertEquals(f.writes.filter((w) => w.table === 'audit_log' && (w.row as any).action === 'system.alert').length, 1);
  } finally { f.restore(); }
});

Deno.test('access مع تعذّر فحص المقعد: لا إعفاء ولا مجانية، ويُعاد التثبيت في القراءة التالية', async () => {
  const f = install(seatDown, rpcDown);
  try {
    const a: any = await access({ id: 'p1', organization_id: 'o1', is_demo: false });
    assertEquals([a.enabled, a.assessment, a.program], [true, null, null]);
    assertEquals(f.writes.filter((w) => w.table === 'entitlements').length, 0);
  } finally { f.restore(); }
});

Deno.test('تعذّر تعليق الشهادة (قيد الحالة) يرمي، ولا تُكتب «ملغاة» مكانه (D05)', async () => {
  const f = install((t, ops) => {
    if (t === 'certificates' && ops.some(([o]) => o === 'update')) return { data: null, error: { code: '23514', message: 'certificates_status_check' } };
    if (t === 'certificates') return { data: [{ id: 'c1' }], error: null };
    return { data: null, error: null };
  });
  try {
    assertEquals((await failOf(() => suspendForReopen('p1', 'admin@x.sa', 'سبب', 'pr1'))).code, 'db_error');
    const ups = f.writes.filter((w) => w.table === 'certificates');
    assertEquals(ups.map((w) => (w.row as any).status), ['suspended']);
    assertEquals(f.writes.filter((w) => w.table === 'audit_log').length, 0);
  } finally { f.restore(); }
});

// P3: عدّ المقاعد قاعدة واحدة. seatsUsedByOrg يعد الجهات كلها بقراءة واحدة ويطابق seatsUsed لكل جهة:
// مشاركون مميزون بإعفاء رعاية حي، والمسحوب لا يُعد، ولا يُعد بندا المشارك الواحد مقعدين
Deno.test('seatsUsedByOrg يطابق seatsUsed لكل جهة', async () => {
  const ents = [
    { participant_id: 'p1', organization_id: 'o1', source: 'sponsor', revoked_at: null, item: 'assessment' },
    { participant_id: 'p1', organization_id: 'o1', source: 'sponsor', revoked_at: null, item: 'program' },
    { participant_id: 'p2', organization_id: 'o1', source: 'sponsor', revoked_at: null, item: 'program' },
    { participant_id: 'p3', organization_id: 'o1', source: 'sponsor', revoked_at: '2026-11-01', item: 'program' },
    { participant_id: 'p4', organization_id: 'o2', source: 'sponsor', revoked_at: null, item: 'program' },
    { participant_id: 'p5', organization_id: 'o2', source: 'payment', revoked_at: null, item: 'program' },
  ];
  // المرشحات كما يرسلها الاستعلام: eq وis على صفوف الذاكرة
  const f = install((table, ops) => {
    if (table !== 'entitlements') return { data: [], error: null };
    const rows = ents.filter((r: any) => ops.every(([k, a]) => (k === 'eq' || k === 'is') ? (r[a[0] as string] ?? null) === a[1] : true));
    return { data: rows, error: null };
  });
  try {
    const all = await seatsUsedByOrg();
    assertEquals(all, { o1: 2, o2: 1 });
    for (const o of ['o1', 'o2', 'o3']) assertEquals(all[o] || 0, await seatsUsed(o));
    assertEquals(countSeats([{ participant_id: 'x', organization_id: null }]), {});
  } finally { f.restore(); }
});

// القراءة الواحدة تقف عند max_rows (1000) بلا خطأ: العد يقرأ بصفحات range مرتبة فلا يخرج أقل من حقيقته
Deno.test('seatsUsedByOrg يعد ما بعد الألف صف الأولى', async () => {
  const ents = Array.from({ length: 1200 }, (_, i) => ['assessment', 'program'].map((item) => ({ id: `e${i}${item}`, participant_id: `p${i}`, organization_id: i % 3 ? 'o1' : 'o2', source: 'sponsor', item }))).flat();
  const f = install((table, ops) => {
    if (table !== 'entitlements') return { data: [], error: null };
    const range = ops.find(([k]) => k === 'range')?.[1] as number[] | undefined;
    const rows = ents.filter((r: any) => ops.every(([k, a]) => k === 'eq' ? r[a[0] as string] === a[1] : true));
    const [from, to] = range || [0, rows.length];
    return { data: rows.slice(from, Math.min(to + 1, from + 1000)), error: null };
  });
  try {
    assertEquals(await seatsUsedByOrg(), { o1: 800, o2: 400 });
    assertEquals(await seatsUsed('o1'), 800);
  } finally { f.restore(); }
});

// دوال المقعد الواحد (20261212160000): غيابها وحده يعيد العدّ إلى الإعفاءات، وأي خطأ آخر يُرمى ولا يُبتلع (المراجعة المستقلة 2026-12-12)
Deno.test('seatsUsed: غياب الدالة يعود إلى العدّ السابق، وخطؤها الحقيقي يُرمى', async () => {
  const ents = [{ participant_id: 'p1', organization_id: 'o1', source: 'sponsor', revoked_at: null, item: 'program' }];
  const route = (table: string) => (table === 'entitlements' ? { data: ents, error: null } : { data: [], error: null });
  const missing = install(route, () => ({ data: null, error: { code: 'PGRST202', message: 'Could not find the function leaders.org_seats_used' } }));
  try { assertEquals(await seatsUsed('o1'), 1); } finally { missing.restore(); }
  const live = install(route, () => ({ data: 7, error: null }));
  try { assertEquals(await seatsUsed('o1'), 7); } finally { live.restore(); }
  const boom = install(route, () => ({ data: null, error: { code: '57014', message: 'canceling statement due to statement timeout' } }));
  try {
    let threw = false;
    try { await seatsUsed('o1'); } catch { threw = true; }
    assertEquals(threw, true);
  } finally { boom.restore(); }
});

Deno.test('closeSeatRequests: يغلق طلبات المقعد المعلقة للجهة نفسها بقيد في السجل، ولا يمس غيرها', async () => {
  const { installFake } = await import('./_fake_db.ts');
  const { closeSeatRequests } = await import('./entitlements.ts');
  const f = installFake({
    sponsor_requests: [
      { id: 'r1', participant_id: 'p1', organization_id: 'o1', status: 'pending', kind: 'seats' },
      { id: 'r2', participant_id: 'p1', organization_id: 'o2', status: 'pending', kind: 'contract' },
      { id: 'r3', participant_id: 'p1', organization_id: 'o1', status: 'pending', kind: 'claim' },
    ],
    audit_log: [],
  });
  try {
    assertEquals(await closeSeatRequests('p1', 'o1', 'exists'), 1);
    assertEquals(f.tables.sponsor_requests.map((r: any) => r.status), ['approved', 'pending', 'pending']);
    assertEquals(f.writes.filter((w) => w.table === 'audit_log').length, 1);
    assertEquals(await closeSeatRequests('p1', 'o1', 'exists'), 0);
  } finally { f.restore(); }
});

Deno.test('closeSeatRequests covered: يُغلق ملغى بسبب covered لا مقبولًا، لأن الجهة لم تمنح مقعدًا', async () => {
  const { installFake } = await import('./_fake_db.ts');
  const { closeSeatRequests } = await import('./entitlements.ts');
  const f = installFake({
    sponsor_requests: [{ id: 'r1', participant_id: 'p1', organization_id: 'o1', status: 'pending', kind: 'seats' }],
    audit_log: [],
  });
  try {
    assertEquals(await closeSeatRequests('p1', 'o1', 'covered'), 1);
    const r: any = f.tables.sponsor_requests[0];
    assertEquals([r.status, r.reason, r.decided_by], ['cancelled', 'covered', 'seats']);
  } finally { f.restore(); }
});
