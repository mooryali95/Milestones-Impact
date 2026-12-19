// «ينتظرك» للمشارك (participant-waiting.js): بريد الإعادة القائم يكتب العنصر بمهلته ومرجعه، ويُغلقه resolveNotes بالمرجع،
// ويعيده مركز الرسائل بالمرجع والمهلة. قاعدة في الذاكرة وشبكة محاكاة (_fake_db.ts)، ولا يخرج طلب حقيقي
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake, resendCalls, withNet } from './_fake_db.ts';
import { cardPendingRef, cardStageDue, docResubmitUntil, docReturnRef, endOfDay } from './participant-waiting.js';
import { effectiveDue } from './due-extensions.js';
const { CONFIG, sendMail, resolveNotes } = await import('./core.ts');
const MS = await import('./messages.ts');

type Row = Record<string, any>;
const PID = '0b6f2a52-6a3e-4c1e-9d55-1f1e2a3b4c6e';
const UNTIL = '2099-01-31T23:59:59.000Z';
const base = (): Record<string, Row[]> => ({ participants: [{ id: PID, email: 'sara@x.sa', is_demo: false }], participant_mail_prefs: [], participant_notifications: [], mail_events: [], mail_queue: [], audit_log: [] });
function withMail<T>(fn: () => Promise<T>) {
  const saved = { resendKey: CONFIG.resendKey, mailDailyCap: CONFIG.mailDailyCap, alertEmail: CONFIG.alertEmail };
  Object.assign(CONFIG, { resendKey: 're_test', mailDailyCap: 80, alertEmail: '' });
  return fn().finally(() => Object.assign(CONFIG, saved));
}
const HTML = '<html><body><p>ملاحظات</p></body></html>';

Deno.test('إعادة الوثيقة: بريد واحد كما كان، وإشعاره عنصر ينتظر بالمهلة والمرجع، ويُغلقه التقديم', async () => {
  const t = base();
  const w = installFake(t);
  try {
    await withMail(() => withNet(async (calls) => {
      await sendMail('sara@x.sa', 'ملاحظات المستشار على وثيقة مبادرتك', HTML, [], { category: 'journey', topic: 'capstone-notes', noteRef: docReturnRef(PID), actionUntil: UNTIL });
      assertEquals(resendCalls(calls).length, 1);
      assertEquals(t.participant_notifications.map((n) => [n.ref, n.action_until, n.resolved_at ?? null]), [[docReturnRef(PID), UNTIL, null]]);
      const l: any = await MS.list({ id: PID, email: 'sara@x.sa' });
      assertEquals([l.items[0].ref, l.items[0].action_until], [docReturnRef(PID), UNTIL]);
      await resolveNotes(docReturnRef(PID));
      assert(t.participant_notifications[0].resolved_at);
    }));
  } finally { w.restore(); }
});

Deno.test('البطاقة المعادة: عنصر «بانتظار إكمالها» بمرجع البطاقة، وإغلاق الوثيقة لا يمسه', async () => {
  const t = base();
  const w = installFake(t);
  try {
    await withMail(() => withNet(async () => {
      await sendMail('sara@x.sa', 'بطاقة مبادرتك تحتاج تعديلًا', HTML, [], { category: 'journey', topic: 'model-returned', noteRef: cardPendingRef(PID), actionUntil: UNTIL });
      await resolveNotes(docReturnRef(PID));
      assertEquals(t.participant_notifications[0].resolved_at ?? null, null);
      await resolveNotes(cardPendingRef(PID));
      assert(t.participant_notifications[0].resolved_at);
    }));
  } finally { w.restore(); }
});

Deno.test('مهلة إعادة التقديم: موعد الطلب، ثم إعادة التقديم الواحدة، ثم مهلة الدفعة، ثم الاحتياط', () => {
  const fb = 'FB';
  assertEquals(docResubmitUntil({ request: { due_date: '2027-01-05' }, resubmission: { used: true, until: '2027-02-01' }, fallback: fb }), '2027-01-05T23:59:59.000Z');
  assertEquals(docResubmitUntil({ resubmission: { used: true, until: '2027-02-01' }, fallback: fb }), '2027-02-01T23:59:59.000Z');
  assertEquals(docResubmitUntil({ resubmission: { used: true, until: '2027-02-01', submitted_at: 'x' }, projectUntil: '2027-03-01', fallback: fb }), '2027-03-01T23:59:59.000Z');
  assertEquals(docResubmitUntil({ fallback: fb }), fb);
  assertEquals(endOfDay('bad'), null);
});

Deno.test('موعد مرحلة البطاقة: نهاية نافذتها، والتمديد الأبعد يُقدَّم، وبلا نافذة الاحتياط', () => {
  const requirements = [{ kind: 'model', stage_key: 's2', config: { model_key: 'initiative-charter' } }];
  const o = { requirements, charterKey: 'initiative-charter', effectiveDue, fallback: 'FB' };
  assertEquals(cardStageDue({ ...o, journey: [{ key: 's2', window: { to: '2027-01-10' } }] }), '2027-01-10T23:59:59.000Z');
  assertEquals(cardStageDue({ ...o, journey: [{ key: 's2', window: { to: '2027-01-10' }, due_ext: '2027-01-20' }] }), '2027-01-20T23:59:59.000Z');
  assertEquals(cardStageDue({ ...o, journey: [{ key: 's2', window: { to: '2027-01-10' }, due_ext: '2027-01-01' }] }), '2027-01-10T23:59:59.000Z');
  assertEquals(cardStageDue({ ...o, journey: [{ key: 's2' }] }), 'FB');
  assertEquals(cardStageDue({ ...o, requirements: [], journey: [{ key: 's2', window: { to: '2027-01-10' } }] }), 'FB');
});

// الوثيقة المغلقة (انتهت مهلة إعادة التقديم بعد الدفعة، capstoneEndState «zero»): submit يرفضها، فيُغلق العنصر عند قراءة المركز
Deno.test('الوثيقة المغلقة: «ينتظرك» الوثيقة والبطاقة يُغلقان عند قراءة المركز، والمفتوحة لا تُمس', async () => {
  for (const [ends, closed] of [['2020-01-01', true], ['2099-12-31', false]] as const) {
    const t: Record<string, Row[]> = { ...base(), capstones: [{ id: PID, participant_id: PID, status: 'returned' }],
      programs: [{ id: 'prog', is_default: true, final_eval: null }],
      cohorts: [{ id: 'c1', name: 'العامة', is_default: true, organization_id: null, program_id: 'prog', starts_on: '2019-01-01', ends_on: ends }], enrollments: [] };
    t.participant_notifications.push({ id: 'n1', participant_id: PID, ref: docReturnRef(PID), action_until: UNTIL, resolved_at: null, created_at: '2026-01-01T00:00:00Z' },
      { id: 'n2', participant_id: PID, ref: cardPendingRef(PID), action_until: UNTIL, resolved_at: null, created_at: '2026-01-02T00:00:00Z' });
    const w = installFake(t);
    try {
      const l: any = await MS.list({ id: PID, email: 'sara@x.sa' });
      assertEquals(t.participant_notifications.map((n) => !!n.resolved_at), [closed, closed], ends);
      assertEquals(l.items.filter((i: any) => i.action_until && !i.resolved_at).length, closed ? 0 : 2, ends);
    } finally { w.restore(); }
  }
});
