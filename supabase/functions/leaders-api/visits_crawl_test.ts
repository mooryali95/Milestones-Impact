// admin.visits وقناة الزحف اليومية (ترحيل 20261207100000): analytics_crawl_report يُنادى للموقع والمدة وحدهما بجانب التقرير،
// ويخرج في crawl مشكلًا بقاعدة k، وغيابه (الترحيل لم يُطبق) أو خطؤه لا يوقف التقرير بل يجعل crawl null.
import './_test_env.ts';
import { assertEquals } from 'jsr:@std/assert@1.0.19';
const { publicDb } = await import('./core.ts');
const S = await import('./system.ts');

const REPORT = { totals: { visits: 10, views: 12 }, daily: [], pages: [], landing: [], dims: [], classes: [], bots: [], bot_pages: [], reasons: [] };
function stub(crawl: { data?: any; error?: any }) {
  const calls: [string, any][] = [];
  (publicDb as any).rpc = (fn: string, a: any) => {
    calls.push([fn, a]);
    if (fn === 'analytics_report') return Promise.resolve({ data: REPORT, error: null });
    if (fn === 'analytics_crawl_report') return Promise.resolve({ data: crawl.data ?? null, error: crawl.error ?? null });
    return Promise.resolve({ data: null, error: { message: `unexpected ${fn}` } });
  };
  return calls;
}

Deno.test('visits: قسم الزحف للموقع والمدة، مشكّلًا بقاعدة k', async () => {
  const calls = stub({ data: { bots: [{ class: 'ai_agent', label: 'GPTBot', requests: 9 }, { class: 'declared_bot', label: 'X', requests: 1 }], pages: [], daily: [{ day: '2026-12-05', requests: 10, ai: 9 }], since: '2026-12-05', last: '2026-12-05' } });
  const r: any = await S.visits({ site: 'mi-home', days: 7, class: 'human' });
  const c = calls.find(([fn]) => fn === 'analytics_crawl_report')![1];
  const main = calls.find(([fn]) => fn === 'analytics_report')![1];
  assertEquals(c, { p_from: main.p_from, p_to: main.p_to, p_site: 'mi-home' });
  assertEquals(r.success, true);
  assertEquals(r.crawl.bots.map((b: any) => b.label), ['GPTBot', '__other__']);
  assertEquals(r.crawl.since, '2026-12-05');
});

Deno.test('visits: غياب analytics_crawl_report لا يوقف التقرير (crawl null)', async () => {
  stub({ error: { message: 'Could not find the function public.analytics_crawl_report', code: 'PGRST202' } });
  const r: any = await S.visits({ days: 7 });
  assertEquals(r.success, true);
  assertEquals(r.crawl, null);
  assertEquals(r.totals.visits, 10);
});

Deno.test('visits: خطأ غير الغياب (مهلة أو صلاحية) يخرج { error: true } لا null', async () => {
  stub({ error: { message: 'canceling statement due to statement timeout', code: '57014' } });
  const r: any = await S.visits({ days: 7 });
  assertEquals(r.success, true);
  assertEquals(r.crawl, { error: true });
  stub({ error: { message: 'permission denied for function analytics_crawl_report', code: '42501' } });
  assertEquals(((await S.visits({ days: 7 })) as any).crawl, { error: true });
});
