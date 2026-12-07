// T-27 على قاعدة مزيفة بلا شبكة: تنبيه سقف الدقيقة مرة في اليوم، وتنبيه سقف اليوم منفصل، وتعذّر القراءة لا يرمي
import './_test_env.ts';
Deno.env.set('LEADERS_ALERT_WEBHOOK', 'https://hooks.example/alert');
import { assertEquals } from 'jsr:@std/assert@1.0.19';
const { db } = await import('./core.ts');
const { edgeCapAlert, EDGE_DAY_CAP } = await import('./edge-cap.ts');

type Op = { k: string; args: unknown[] };
type Res = { data?: unknown; error?: unknown; count?: number | null };
const has = (ops: Op[], k: string, ...args: unknown[]) => ops.some((o) => o.k === k && args.every((a, i) => JSON.stringify(o.args[i]) === JSON.stringify(a)));
const arg = (ops: Op[], k: string, i = 1) => ops.find((o) => o.k === k)?.args[i];

function install(route: (table: string, ops: Op[]) => Res) {
  const from = (table: string) => {
    const ops: Op[] = [];
    const q: any = new Proxy({}, {
      get(_t, k: string) {
        if (k === 'then') return (ok: (x: Res) => unknown, bad: (e: unknown) => unknown) => Promise.resolve().then(() => route(table, ops)).then(ok, bad);
        return (...args: unknown[]) => { ops.push({ k, args }); return q; };
      },
    });
    return q;
  };
  const saved = (db as any).schema;
  Object.assign(db as any, { from, schema: () => ({ from }) });
  return () => { delete (db as any).from; (db as any).schema = saved; };
}
async function withFetch<T>(fn: (calls: { url: string; body: any }[]) => Promise<T>) {
  const real = globalThis.fetch;
  const calls: { url: string; body: any }[] = [];
  globalThis.fetch = ((url: string | URL, init?: RequestInit) => {
    calls.push({ url: String(url), body: init?.body ? JSON.parse(String(init.body)) : null });
    return Promise.resolve(new Response(String(url).includes('resend.com') ? '{"id":"re_1"}' : 'ok', { status: 200 }));
  }) as typeof fetch;
  try { return await fn(calls); } finally { globalThis.fetch = real; }
}
const hooks = (calls: { url: string; body: any }[]) => calls.filter((c) => c.url.includes('hooks.example'));

// قاعدة مزيفة: over_cap للساعة، وعداد اليوم، وسجل التنبيهات للتهدئة بين النسخ
function world({ overCap = [] as number[], dayN = 0 as number | null, fail = false } = {}) {
  const alerts: string[] = [];
  const stamps: number[] = [];
  const reads: { table: string; ops: Op[] }[] = [];
  const restore = install((t, ops) => {
    if (fail && (t === 'analytics_rejections' || t === 'page_views_edge_budget')) throw new Error('boom');
    if (t === 'analytics_rejections') { reads.push({ table: t, ops }); return { data: overCap.map((n) => ({ n })), error: null }; }
    if (t === 'page_views_edge_budget') { reads.push({ table: t, ops }); return { data: dayN == null ? null : { n: dayN }, error: null }; }
    if (t === 'audit_log' && has(ops, 'insert')) { const r = arg(ops, 'insert', 0) as any; if (r?.action === 'system.alert') { alerts.push(r.entity_id); stamps.push(Date.now()); } return { error: null }; }
    if (t === 'audit_log' && has(ops, 'eq', 'action', 'system.alert')) { const k = ops.filter((o) => o.k === 'eq')[1]?.args[1] as string; const since = Date.parse(String(arg(ops, 'gte', 1))); return { count: alerts.filter((a, i) => a === k && stamps[i] >= since).length, error: null }; }
    return { data: [], count: 0, error: null };
  });
  return { alerts, reads, restore };
}
// كل اختبار بيوم مختلف، فلا تتسرب تهدئة الذاكرة بينها
const at = (d: string, h = 12) => Date.parse(`${d}T00:00:00Z`) + (h - 3) * 36e5;

Deno.test('edge_cap: over_cap في الساعة الأخيرة ينبّه مرة بأعداد وحدها، بمفتاح يوم الرياض', async () => {
  const w = world({ overCap: [3, 4] });
  try {
    await withFetch(async (calls) => {
      const r = await edgeCapAlert(at('2031-01-01'));
      assertEquals(r, { over_cap_hour: 7, day_count: 0, minute_alert: true, day_alert: false });
      assertEquals(hooks(calls).length, 1);
      assertEquals(hooks(calls)[0].body.kind, 'edge_cap');
      assertEquals(hooks(calls)[0].body.detail, { over_cap_last_hour: 7 });
      assertEquals(w.alerts, ['edge_cap:2031-01-01']);
      const rej = w.reads.find((x) => x.table === 'analytics_rejections')!.ops;
      assertEquals(has(rej, 'eq', 'reason', 'over_cap'), true);
      assertEquals(arg(rej, 'gte', 1), new Date(at('2031-01-01') - 65 * 6e4).toISOString());
      // لا بريد مشارك في أي حمولة
      assertEquals(JSON.stringify(calls).includes('@example.org'), false);
    });
  } finally { w.restore(); }
});

Deno.test('edge_cap: تكرار اليوم نفسه بعد 5 ساعات (أبعد من المهلة الافتراضية) لا ينبّه ثانية، واليوم التالي ينبّه، والصفر لا ينبّه', async () => {
  // الساعة مزيفة وسجل التنبيهات يحترم created_at >= since، فلا تخفي التكرار مهلة الذاكرة القصيرة
  const realNow = Date.now;
  let clock = 0;
  Date.now = () => clock;
  const w = world({ overCap: [1] });
  const tick = (t: number) => { clock = t; return t; };
  try {
    await withFetch(async (calls) => {
      assertEquals((await edgeCapAlert(tick(at('2031-01-02', 10)))).minute_alert, true);
      assertEquals((await edgeCapAlert(tick(at('2031-01-02', 15)))).minute_alert, false);
      assertEquals((await edgeCapAlert(tick(at('2031-01-02', 23)))).minute_alert, false);
      assertEquals((await edgeCapAlert(tick(at('2031-01-03', 1)))).minute_alert, true);
      assertEquals(hooks(calls).length, 2);
      assertEquals(w.alerts, ['edge_cap:2031-01-02', 'edge_cap:2031-01-03']);
    });
  } finally { w.restore(); Date.now = realNow; }
  const z = world({ overCap: [0], dayN: 100 });
  try {
    await withFetch(async (calls) => {
      assertEquals(await edgeCapAlert(at('2031-01-13')), { over_cap_hour: 0, day_count: 100, minute_alert: false, day_alert: false });
      assertEquals(hooks(calls).length, 0);
    });
  } finally { z.restore(); }
});

Deno.test('edge_cap_day: بلوغ سقف اليوم بعد تنبيه الدقيقة ينبّه تنبيهًا ثانيًا منفصلًا', async () => {
  const w = world({ overCap: [5], dayN: 10 });
  try {
    await withFetch(async (calls) => {
      assertEquals((await edgeCapAlert(at('2031-01-04', 9))).minute_alert, true);
      const restoreDay = w.restore; restoreDay();
      const w2 = world({ overCap: [5], dayN: EDGE_DAY_CAP });
      w2.alerts.push(...w.alerts);
      try {
        const r = await edgeCapAlert(at('2031-01-04', 20));
        assertEquals(r.minute_alert, false);
        assertEquals(r.day_alert, true);
        assertEquals(hooks(calls).map((c) => c.body.kind), ['edge_cap', 'edge_cap_day']);
        assertEquals(hooks(calls)[1].body.detail, { day_count: EDGE_DAY_CAP, day_cap: EDGE_DAY_CAP });
        assertEquals(arg(w2.reads.find((x) => x.table === 'page_views_edge_budget')!.ops, 'eq', 1), 'd20310104');
      } finally { w2.restore(); }
    });
  } finally { /* أُعيد */ }
});

Deno.test('تعذّر القراءة لا يرمي من المسح ولا ينبّه', async () => {
  const w = world({ fail: true });
  try {
    await withFetch(async (calls) => {
      assertEquals(await edgeCapAlert(at('2031-01-05')), { over_cap_hour: null, day_count: null, minute_alert: false, day_alert: false });
      assertEquals(hooks(calls).length, 0);
    });
  } finally { w.restore(); }
});

Deno.test('المسح الساعي يستدعي edgeCapAlert بحارسه', async () => {
  const src = await Deno.readTextFile(new URL('./index.ts', import.meta.url));
  assertEquals(/edge_cap: await \(await import\('\.\/edge-cap\.ts'\)\)\.edgeCapAlert\(\)\.catch\(/.test(src), true);
});

Deno.test('edge_cap: رفض كُتب في دقيقة المسح السابق بعد قراءته لا يسقط بين مسحين (نافذة من رأس الدقيقة)', async () => {
  const w = world({ overCap: [] });
  try {
    // مسح عند 10:17:02 ثم صفوف رفض في الدقيقة 10:17، والمسح التالي عند 11:17:02 يجب أن يقرأ صف 10:17:00
    const now = Date.parse('2026-01-09T11:17:02Z');
    await withFetch(async () => { await edgeCapAlert(now); });
    const gte = w.reads.find((r) => r.table === 'analytics_rejections')!.ops.find((o) => o.k === 'gte')!.args[1] as string;
    assertEquals(Date.parse(gte) <= Date.parse('2026-01-09T10:17:00Z'), true, `نافذة الساعة تبدأ ${gte}`);
  } finally { w.restore(); }
});
