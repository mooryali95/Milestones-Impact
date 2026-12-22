// تنبيه العقد قبل نهايته: مرة لكل حد ولكل تاريخ نهاية، للمالك وحده، ولا يُعلَّم ما لم يصل
import './_test_env.ts';
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
import { contractEnding } from './org-sponsor.js';
const { contractSweep } = await import('./contract-alerts.ts');
const { CONFIG } = await import('./core.ts');

Deno.test('contractEnding: حدّا 30 و7، واليوم الأخير صفر، ولا شيء بعد النهاية ولا قبل البدء ولا بلا تاريخ', () => {
  const o = { contract_starts: '2026-01-01', contract_ends: '2026-12-31' };
  const at = (d: string) => { const e = contractEnding(o, d); return e && [e.left, e.stage]; };
  assertEquals([at('2026-11-30'), at('2026-12-01'), at('2026-12-23'), at('2026-12-24'), at('2026-12-31'), at('2027-01-01')], [null, [30, 30], [8, 30], [7, 7], [0, 7], null]);
  assertEquals([contractEnding({ contract_starts: '2026-12-20', contract_ends: '2026-12-31' }, '2026-12-10'), contractEnding({}, '2026-12-10')], [null, null]);
});

Deno.test('contractSweep: قبل التاسعة لا شيء، ثم مرة لكل حد، والتمديد يبدأ من جديد، والموقوفة لا تُنبَّه', async () => {
  const org = { id: 'o1', name: 'جهة', status: 'active', contract_starts: '2026-01-01', contract_ends: '2026-12-31' };
  const w: any = installFake({ organizations: [org, { ...org, id: 'o2', status: 'suspended' }, { ...org, id: 'o3', contract_ends: null }], audit_log: [], settings: [] });
  const mails: any[] = [], real = globalThis.fetch;
  globalThis.fetch = (async (_u: any, init: any) => { mails.push(JSON.parse(String(init?.body || '{}'))); return new Response(JSON.stringify({ id: 'm' }), { status: 200 }); }) as any;
  const old = { alertEmail: CONFIG.alertEmail, resendKey: CONFIG.resendKey };
  Object.assign(CONFIG, { alertEmail: 'owner@example.com', resendKey: 'k' });
  const marks = () => w.tables.audit_log.filter((x: any) => x.action === 'contract.alert').map((x: any) => `${x.entity_id}:${x.after.ends}:${x.after.stage}`);
  try {
    assertEquals(await contractSweep(Date.parse('2026-12-05T04:00:00Z')), { due: false, alerted: 0 });
    assertEquals((await contractSweep(Date.parse('2026-12-05T07:00:00Z'))).alerted, 1);
    assertEquals((await contractSweep(Date.parse('2026-12-05T08:00:00Z'))).alerted, 0);
    assertEquals((await contractSweep(Date.parse('2026-12-26T07:00:00Z'))).alerted, 1);
    w.tables.organizations[0].contract_ends = '2027-01-10';
    assertEquals((await contractSweep(Date.parse('2026-12-27T07:00:00Z'))).alerted, 1);
    assertEquals(marks(), ['o1:2026-12-31:30', 'o1:2026-12-31:7', 'o1:2027-01-10:30']);
  } finally { globalThis.fetch = real; Object.assign(CONFIG, old); w.restore(); }
});
