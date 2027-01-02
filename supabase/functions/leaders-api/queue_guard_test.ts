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
Deno.test('طلب خبير نقله المرور الآلي بين الحالتين ما زال ينتظر يدًا، والمُسند لا', async () => {
  world({ expert_requests: [{ id: 'a', status: 'unmatched' }, { id: 'b', status: 'open' }, { id: 'c', status: 'assigned' }] });
  await go('admin.expert-reassign', 'expert_unoffered', 'a');
  await go('admin.expert-request-cancel', 'expert_unmatched', 'b');
  await assertRejects(() => go('admin.expert-reassign', 'expert_unoffered', 'c'), Error, 'من مكان آخر');
});
Deno.test('تحديث الوثيقة: المرسل الذي قُرئ نفسه، لا مسودة لاحقة ولا إرسال أحدث', async () => {
  const at = '2026-12-01T00:00:00Z';
  world({ capstones: [
    { participant_id: 'p1', status: 'approved', pending_update: { sent_at: at } }, { participant_id: 'p2', status: 'approved', pending_update: { reason: 'x' } },
    { participant_id: 'p3', status: 'approved', pending_update: { sent_at: '2026-12-05T00:00:00Z' } }, { participant_id: 'p4', status: 'approved', pending_update: null }] });
  const cu = (id: string) => stillWaiting('admin.capstone-update', { queue: { kind: 'core_update', id, at } });
  await cu('p1');
  for (const id of ['p2', 'p3', 'p4']) await assertRejects(() => cu(id), Error, 'من مكان آخر');
});
Deno.test('تحديث الوثيقة: من أرسل رمز ما قرأه لا يُقاس بوقت بند الصندوق، وما لم يُرسل بعد يُرفض', async () => {
  world({ capstones: [{ participant_id: 'p1', status: 'approved', pending_update: { sent_at: '2026-12-05T00:00:00Z' } }, { participant_id: 'p2', status: 'approved', pending_update: { reason: 'x' } }] });
  const queue = (id: string) => ({ queue: { kind: 'core_update', id, at: '2026-12-01T00:00:00Z' }, seen: '2026-12-05T00:00:00Z' });
  await stillWaiting('admin.capstone-update', queue('p1'));
  await assertRejects(() => stillWaiting('admin.capstone-update', queue('p2')), Error, 'من مكان آخر');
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

Deno.test('كل فعل محروس اسمه من أفعال الخادم', async () => {
  const [src, guard] = await Promise.all(['./index.ts', './queue-guard.ts'].map((f) => Deno.readTextFile(new URL(f, import.meta.url))));
  const names = [...guard.matchAll(/'(admin\.[a-z-]+)'/g)].map((m) => m[1]);
  assertEquals(names.filter((n) => !src.includes(`'${n}'`)), []);
});
