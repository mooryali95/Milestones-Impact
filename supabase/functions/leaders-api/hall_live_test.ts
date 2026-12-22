// xp.dashboard يقول أفي إحدى دفعاته قاعة قائمة (hall_live)، فلا تسأل الواجهة xp.hall سؤالًا دوريًا بلا قاعة.
import './_test_env.ts';
import { assertEquals } from 'jsr:@std/assert@1.0.19';

const urls: string[] = [];
let rows: unknown[] = [];
Deno.test('liveCohort: one query limited to the expert cohorts and to open halls', async () => {
  const real = globalThis.fetch;
  globalThis.fetch = ((input: any) => {
    urls.push(decodeURIComponent(String(input?.url || input)));
    return Promise.resolve(new Response(JSON.stringify(rows), { status: 200, headers: { 'Content-Type': 'application/json' } }));
  }) as typeof fetch;
  try {
    const { liveCohort } = await import('./hall.ts');
    assertEquals(await liveCohort([]), null);
    assertEquals(urls.length, 0, 'بلا دفعات لا قراءة');
    assertEquals(await liveCohort(['c1', 'c2']), null);
    rows = [{ cohort_id: 'c2' }];
    assertEquals(await liveCohort(['c1', 'c2']), 'c2');
    assertEquals(urls.length, 2);
    for (const u of urls) for (const s of ['/hall_sessions', 'cohort_id=in.(c1,c2)', 'stage=neq.closed']) assertEquals(u.includes(s), true, `${s} في ${u}`);
  } finally { globalThis.fetch = real; }
});
