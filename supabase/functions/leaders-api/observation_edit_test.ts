// ملاحظة الملف: كاتبها من المستشارين وحده يعدّلها ويحذفها، وما قبلها يُحفظ في سجل التدقيق (المرحلة 3، M8)
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
const { installFake } = await import('./_fake_db.ts');
const OB: any = await import('./observations.ts');

const P = '00000000-0000-0000-0000-000000000001';
const N1 = '10000000-0000-0000-0000-000000000001', N2 = '10000000-0000-0000-0000-000000000002', N3 = '10000000-0000-0000-0000-000000000003';
function world() {
  return {
    participants: [{ id: P, full_name: 'مشارك', email: 'p@example.com', is_demo: false }],
    participant_observations: [
      { id: N1, participant_id: P, kind: 'note', source: 'advisor', author: 'Adv@Example.com', title: null, body: 'نص أول', visible: false, created_at: '2026-11-20T00:00:00Z' },
      { id: N2, participant_id: P, kind: 'warning', source: 'advisor', author: 'other@example.com', title: null, body: 'لغيره', visible: false, created_at: '2026-11-20T00:00:00Z' },
      { id: N3, participant_id: P, kind: 'warning', source: 'system', author: 'النظام', code: 'x', ref: '1', title: 't', body: 'واقعة', visible: true, created_at: '2026-11-20T00:00:00Z' },
    ],
    audit_log: [],
  };
}
const me = { email: 'adv@example.com' };

Deno.test('M8: الكاتب يعدّل ملاحظته، والنص السابق في التدقيق، والرؤية لا تتغير', async () => {
  const w: any = world();
  const t = installFake(w) as any;
  const r = await OB.advisorEdit(me, { id: N1, kind: 'commendation', body: 'نص معدّل', visible: true });
  assert(r.success);
  const row = (t?.tables || w).participant_observations.find((o: any) => o.id === N1);
  assertEquals(row.body, 'نص معدّل');
  assertEquals(row.kind, 'commendation');
  assertEquals(row.visible, false);
  assert(row.edited_at, 'edited_at');
  const a = (t?.tables || w).audit_log.find((x: any) => x.action === 'observation.edit');
  assert(a, 'audit');
  assertEquals(a.before.body, 'نص أول');
});

Deno.test('M8: لا يُعدَّل ولا يُحذف ما كتبه غيره ولا ملاحظة النظام', async () => {
  installFake(world());
  await assertRejects(() => OB.advisorEdit(me, { id: N2, body: 'محاولة' }));
  await assertRejects(() => OB.advisorRemove(me, { id: N2 }));
  await assertRejects(() => OB.advisorRemove(me, { id: N3 }));
  await assertRejects(() => OB.advisorEdit(me, { id: N1, body: 'x' }));   // أقصر من الحد
});

Deno.test('M8: الكاتب يحذف ملاحظته ويبقى نصها في التدقيق، وlistFor تعيد edited_at', async () => {
  const w: any = world();
  const t = installFake(w) as any;
  assert((await OB.advisorRemove(me, { id: N1 })).success);
  const tables = t?.tables || w;
  assertEquals(tables.participant_observations.some((o: any) => o.id === N1), false);
  assertEquals(tables.audit_log.find((x: any) => x.action === 'observation.remove').before.body, 'نص أول');
  const list = await OB.listFor(P);
  assertEquals(list.length, 2);
  assert('edited_at' in list[0]);
  assertEquals(await OB.participantOf(N2), P);
});
