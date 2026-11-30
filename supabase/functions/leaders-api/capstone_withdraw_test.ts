// سحب التقديم للتعديل قبل بدء المراجعة (تصور تعديل الوثيقة بعد التقديم، المرحلة 1، قرار المالك 2026-11-30)
// بقاعدة في الذاكرة (_fake_db.ts)
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const X = await import('./capstone.ts');
const { canWithdraw, reviewStarted } = await import('./capstone.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(930001);
const SUB = '2026-11-20T10:00:00Z';

function world(cap: Row) {
  const tables: Record<string, Row[]> = {
    participants: [{ id: P, full_name: 'قائد', email: 'w1@example.sa', is_demo: false, is_test: false, status: 'enrolled' }],
    capstones: [{ id: P, participant_id: P, revisions: 1, submitted_at: SUB, ...cap }],
    model_submissions: [{ id: U(930100), participant_id: P, reviewed_at: '2026-11-01T00:00:00Z' }],
    audit_log: [],
  };
  installFake(tables);
  return tables;
}
const p = { id: P, email: 'w1@example.sa', status: 'enrolled' };

Deno.test('بدء المراجعة: ملاحظة أو قرار بعد التقديم الحالي، لا قبله', () => {
  assertEquals(reviewStarted({ status: 'submitted', submitted_at: SUB }, []), false);
  assertEquals(reviewStarted({ status: 'submitted', submitted_at: SUB, reviewed_at: '2026-11-10T00:00:00Z' }, [{ reviewed_at: '2026-11-01T00:00:00Z' }]), false);
  assertEquals(reviewStarted({ status: 'submitted', submitted_at: SUB, reviewed_at: '2026-11-21T00:00:00Z' }, []), true);
  assertEquals(reviewStarted({ status: 'submitted', submitted_at: SUB }, [{ reviewed_at: '2026-11-21T00:00:00Z' }]), true);
  assertEquals(canWithdraw({ status: 'returned', submitted_at: SUB }, []), false);
  assertEquals(canWithdraw({ status: 'approved', submitted_at: SUB }, []), false);
});

Deno.test('إعداد البرنامج (المرحلة 5): الافتراض يبقي السلوك، وwithdraw_before_review = false يغلق السحب', async () => {
  const C = await import('./capstone.js');
  const cfg = C.capstoneConfig(null);
  assertEquals([cfg.withdraw_before_review, cfg.post_approval_edits, cfg.max_post_approval_revisions], [true, 'revision_request', 1]);
  assertEquals(C.capstoneSettingsDiff({ withdraw_before_review: true, post_approval_edits: 'revision_request', max_post_approval_revisions: 1 }), {});
  assertEquals(C.capstoneSettingsDiff({ withdraw_before_review: false, post_approval_edits: 'off', max_post_approval_revisions: 9 }), { withdraw_before_review: false, post_approval_edits: 'off', max_post_approval_revisions: 5 });
  assertEquals(C.capstoneConfig({ post_approval_edits: 'x' }).post_approval_edits, 'revision_request');
  assertEquals(canWithdraw({ status: 'submitted', submitted_at: SUB }, [], {}), true);
  assertEquals(canWithdraw({ status: 'submitted', submitted_at: SUB }, [], { withdraw_before_review: false }), false);
  const k = C.CLOSING_CHAPTERS[0];
  assertEquals(C.closingEditable(k, 'beginner', 'approved'), true);
  assertEquals(C.closingEditable(k, 'beginner', 'approved', { post_approval_edits: 'closing_only' }), true);
  assertEquals(C.closingEditable(k, 'beginner', 'approved', { post_approval_edits: 'off' }), false);
});

Deno.test('السحب قبل البدء: مسودة، والتحسينات كما هي، ومسجل في التدقيق', async () => {
  const t = world({ status: 'submitted', reviewed_at: '2026-11-01T00:00:00Z' });
  assertEquals((await X.withdrawSubmission(p)).success, true);
  assertEquals(t.capstones[0].status, 'draft');
  assertEquals(t.capstones[0].revisions, 1);
  const a = t.audit_log.find((r) => r.action === 'capstone.withdraw');
  assert(a, 'سطر التدقيق');
  assertEquals(a.entity_id, P);
});

Deno.test('ملاحظة فصل بعد التقديم تغلق السحب', async () => {
  const t = world({ status: 'submitted' });
  t.model_submissions[0].reviewed_at = '2026-11-21T00:00:00Z';
  await assertRejects(() => X.withdrawSubmission(p));
  assertEquals(t.capstones[0].status, 'submitted');
});

Deno.test('السحب بعد البدء مرفوض ولا يمس الحالة', async () => {
  const t = world({ status: 'submitted', reviewed_at: '2026-11-22T00:00:00Z' });
  await assertRejects(() => X.withdrawSubmission(p));
  assertEquals(t.capstones[0].status, 'submitted');
  assertEquals(t.audit_log.length, 0);
});
