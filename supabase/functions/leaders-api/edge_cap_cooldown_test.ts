// T-27: تهدئة edge_cap وedge_cap_day في core.ts نفسها (لا تعتمد edge-cap.ts، فتُختبر على قاعدة main القائمة).
// الساعة مزيفة (Date.now) وسجل التنبيهات يحترم created_at >= since، فلا تخفي التكرارَ مهلةُ الذاكرة ولا الافتراضية (10 دقائق).
import './_test_env.ts';
Deno.env.set('LEADERS_ALERT_WEBHOOK', 'https://hooks.example/alert');
import { assertEquals } from 'jsr:@std/assert@1.0.19';
const { db, raiseAlert, alertCooldown } = await import('./core.ts');

type Op = { k: string; args: unknown[] };
function harness(startMs: number) {
  let clock = startMs;
  const realNow = Date.now;
  Date.now = () => clock;
  const alerts: { key: string; at: number }[] = [];
  const from = (table: string) => {
    const ops: Op[] = [];
    const q: any = new Proxy({}, {
      get(_t, k: string) {
        if (k === 'then') {
          return (ok: (x: unknown) => unknown, bad: (e: unknown) => unknown) => Promise.resolve().then(() => {
            const ins = ops.find((o) => o.k === 'insert')?.args[0] as any;
            if (table === 'audit_log' && ins) { if (ins.action === 'system.alert') alerts.push({ key: ins.entity_id, at: clock }); return { error: null }; }
            if (table === 'audit_log' && ops.some((o) => o.k === 'eq' && o.args[1] === 'system.alert')) {
              const key = ops.filter((o) => o.k === 'eq')[1]?.args[1];
              const since = Date.parse(String(ops.find((o) => o.k === 'gte')?.args[1]));
              return { count: alerts.filter((a) => a.key === key && a.at >= since).length, error: null };
            }
            return { data: [], count: 0, error: null };
          }).then(ok, bad);
        }
        return (...args: unknown[]) => { ops.push({ k, args }); return q; };
      },
    });
    return q;
  };
  const saved = (db as any).from;
  (db as any).from = from;
  const realFetch = globalThis.fetch;
  const hooks: string[] = [];
  globalThis.fetch = ((url: string | URL, init?: RequestInit) => {
    if (String(url).includes('hooks.example')) hooks.push(JSON.parse(String(init?.body)).kind);
    return Promise.resolve(new Response('ok', { status: 200 }));
  }) as typeof fetch;
  return {
    hooks, alerts,
    set: (ms: number) => { clock = ms; },
    restore: () => { Date.now = realNow; (db as any).from = saved; globalThis.fetch = realFetch; },
  };
}
// منتصف ليل الرياض = 21:00Z من اليوم السابق
const riyadh = (d: string, h: number, m = 0) => Date.parse(`${d}T00:00:00Z`) - 3 * 36e5 + h * 36e5 + m * 60e3;

Deno.test('مهلة edge_cap وedge_cap_day يوم كامل لا الافتراضية', () => {
  assertEquals(alertCooldown('edge_cap'), 24 * 36e5);
  assertEquals(alertCooldown('edge_cap_day'), 24 * 36e5);
});

for (const kind of ['edge_cap', 'edge_cap_day']) {
  Deno.test(`${kind}: المفتاح نفسه بعد 5 ساعات و23 ساعة (أبعد من المهلة الافتراضية) لا ينبّه ثانية، حتى من نسخة أخرى`, async () => {
    const h = harness(riyadh('2032-03-01', 0, 30));
    try {
      assertEquals((await raiseAlert(kind, { n: 1 }, { key: '2032-03-01' })).cooled, false);
      h.set(riyadh('2032-03-01', 5, 30));
      assertEquals((await raiseAlert(kind, { n: 2 }, { key: '2032-03-01' })).cooled, true);
      h.set(riyadh('2032-03-01', 23, 59));
      assertEquals((await raiseAlert(kind, { n: 3 }, { key: '2032-03-01' })).cooled, true);
      assertEquals(h.hooks, [kind]);
    } finally { h.restore(); }
  });
  Deno.test(`${kind}: عبور منتصف ليل الرياض بمفتاح اليوم الجديد ينبّه مرة واحدة فيه`, async () => {
    const h = harness(riyadh('2032-04-01', 23, 50));
    try {
      assertEquals((await raiseAlert(kind, { n: 1 }, { key: '2032-04-01' })).cooled, false);
      h.set(riyadh('2032-04-02', 0, 5));
      assertEquals((await raiseAlert(kind, { n: 1 }, { key: '2032-04-01' })).cooled, true);
      assertEquals((await raiseAlert(kind, { n: 2 }, { key: '2032-04-02' })).cooled, false);
      h.set(riyadh('2032-04-02', 20, 0));
      assertEquals((await raiseAlert(kind, { n: 3 }, { key: '2032-04-02' })).cooled, true);
      assertEquals(h.hooks, [kind, kind]);
    } finally { h.restore(); }
  });
}
