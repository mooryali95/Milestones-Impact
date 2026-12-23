// شاشة المراجعة: القرار المتأخر يُرفض قبل فعله، وبلا بند صندوق لا يتغير شيء، وتعذّر القراءة لا يُعامل كأنه ينتظر
import './_test_env.ts';
import { assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const { guardedKinds, stillWaiting } = await import('./queue-guard.ts');
const { INBOX_KINDS } = await import('./inbox.js');

const world = (o: Record<string, any[]>, fail = false) => installFake(o, { fail: () => (fail ? { code: '57014', message: 'timeout' } : null) });
const go = (action: string, kind: string, id: string) => stillWaiting(action, { queue: { kind, id } });

Deno.test('ينتظر: يمر، وقُرّر أو حُذف: يُرفض', async () => {
  const req = { participant_id: 'p1', requirement_id: 'r1', status: 'submitted' };
  world({ participant_requirements: [req, { ...req, requirement_id: 'r2', status: 'done' }] });
  await go('admin.review', 'requirement', 'p1:r1');
  await assertRejects(() => go('admin.review', 'requirement', 'p1:r2'), Error, 'من مكان آخر');
  await assertRejects(() => go('admin.review', 'requirement', 'p1:r3'), Error, 'من مكان آخر');
});
Deno.test('خبير رُفض طلبه لا يُقبل من شاشة قديمة، ومتطوع بمعرّف مركّب', async () => {
  world({ experts: [{ id: 'e1', status: 'rejected' }], panel_members: [{ cohort_id: 'c1', expert_id: 'e2', status: 'volunteered' }] });
  await assertRejects(() => go('admin.expert-set-status', 'expert_application', 'e1'), Error, 'من مكان آخر');
  await go('admin.panel-member', 'panel_volunteers_pending', 'c1:e2');
});
Deno.test('بلا بند، أو بفعل أو نوع آخر: لا فحص', async () => {
  world({ experts: [] });
  await stillWaiting('admin.expert-set-status', {});
  await go('admin.review', 'expert_application', 'e1');
  await go('admin.review', 'constructor', 'e1');
});
Deno.test('تعذّر القراءة يُرد ولا يُكتب القرار', async () => {
  world({ experts: [{ id: 'e1', status: 'applied' }] }, true);
  const real = console.error; console.error = () => {};
  try { await assertRejects(() => go('admin.expert-set-status', 'expert_application', 'e1'), Error, 'تعذّر التحقق'); } finally { console.error = real; }
});
Deno.test('كل نوع محروس من أنواع الصندوق', () => assertEquals(guardedKinds().filter((k) => !(k in INBOX_KINDS)), []));
