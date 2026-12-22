// زمن كل فعل وقفل المهمة الدورية وسجلها (المرحلة 0، ترحيل 20261220100000): الكتابة في الخلفية بدالة واحدة، والقفل يتخطى
// التشغيل المتداخل، وخطوة بلغت فشلين متتاليين تُنبَّه مرة، وتعذّر السجل (قبل الترحيل) لا يوقف المهمة ولا الطلب.
import './_test_env.ts';
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';

const AT = await import('./action-timing.ts');
type Call = { name: string; args: any };
const world = (reply: (name: string, args: any) => { data: unknown; error: { message: string } | null } | null) => {
  const calls: Call[] = [];
  installFake({ audit_log: [], app_settings: [] }, { rpc: (name, args) => { calls.push({ name, args }); return reply(name, args); } });
  return calls;
};

Deno.test('العينة تُدفع في الخلفية صفًا مجمّعًا: الفعل وعدده وإقلاعه البارد، ولا شيء عن صاحب الطلب', async () => {
  const calls = world(() => ({ data: null, error: null }));
  AT.observe('me', 200, 120);
  await AT.settled();
  AT.observe(undefined, 200, 50);
  await AT.settled();
  const adds = calls.filter((c) => c.name === 'action_timings_add');
  assertEquals(adds.length, 1);
  const [row] = adds[0].args.p_rows;
  assertEquals([row.action, row.n, row.errors, row.cold, row.sum_ms], ['me', 1, 0, 1, 120]);
  assertEquals(Object.keys(row).sort(), ['action', 'cold', 'cold_ms', 'db_max', 'db_ms', 'db_n', 'errors', 'hour', 'max_ms', 'n', 'over_1500', 'over_3000', 'over_800', 'sum_ms']);
});

Deno.test('المهمة: تشغيل سابق جارٍ يُتخطى، والجسم لا يُستدعى', async () => {
  const calls = world((name) => (name === 'cron_run_begin' ? { data: null, error: null } : null));
  let ran = 0;
  const r = await AT.guarded('hourly', 'cron.test', async () => { ran++; return {}; });
  assertEquals(r, { skipped: 'busy' });
  assertEquals(ran, 0);
  assertEquals(calls.map((c) => c.name), ['cron_run_begin']);
});

Deno.test('المهمة: تُسجَّل النهاية بالخطوات الفاشلة، وما بلغ فشلين متتاليين يُنبَّه له', async () => {
  const calls = world((name) => {
    if (name === 'cron_run_begin') return { data: 7, error: null };
    if (name === 'cron_run_end') return { data: ['mail_queue'], error: null };
    return null;
  });
  const r: any = await AT.guarded('hourly', 'cron.test', async () => ({ mail_queue: { sent: 0, error: 'تعذّر' }, pay_reminders: { sent: 2 } }));
  assertEquals(r.failed_steps, ['mail_queue']);
  assertEquals(r.pay_reminders, { sent: 2 });
  const end = calls.find((c) => c.name === 'cron_run_end')!;
  assertEquals([end.args.p_id, end.args.p_failed, end.args.p_errors], [7, ['mail_queue'], { mail_queue: 'تعذّر' }]);
});

Deno.test('قبل الترحيل: تعذّر السجل لا يوقف المهمة، فتجري بلا سجل وتعيد نتيجتها', async () => {
  const calls = world(() => ({ data: null, error: { message: 'function not found' } }));
  const r: any = await AT.guarded('hourly', 'cron.test', async () => ({ daily_digest: { due: false } }));
  assertEquals(r, { daily_digest: { due: false }, failed_steps: [] });
  assertEquals(calls.map((c) => c.name), ['cron_run_begin']);
});

Deno.test('عدّ الاستعلامات: كل طلب بعدّاده، ولا يختلط طلبان متزامنان، وخارج النطاق لا عدّ', async () => {
  const DC = await import('./db-count.ts');
  const real = globalThis.fetch;
  const seen: string[] = [];
  globalThis.fetch = ((u: any) => { seen.push(String(u)); return new Promise((r) => setTimeout(() => r(new Response('[]')), 5)); }) as typeof fetch;
  try {
    const q = (path: string) => DC.countingFetch(`https://x.test${path}`);
    const [[, a], [, b]] = await Promise.all([
      DC.counted(async () => { await q('/rest/v1/cohorts'); await q('/rest/v1/enrollments'); await q('/storage/v1/object/x'); }),
      DC.counted(async () => { await q('/rest/v1/rpc/features'); }),
    ]);
    await q('/rest/v1/participants');
    assertEquals([a.n, b.n], [2, 1]);
    assertEquals(a.ms >= 8 && b.ms >= 4, true);
    assertEquals(seen.length, 5);
  } finally { globalThis.fetch = real; }
});
