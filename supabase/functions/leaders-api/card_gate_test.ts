// بوابة بطاقة المبادرة لكل دفعة (قرار المالك 2026-11-30): acceptOf المصدر الواحد، وإجراء الفريق بعد يومي عمل
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
const { acceptOf, cardGateOf, modelStatus } = await import('./logic.js');
const { cardTeamActionOpen, staleCards } = await import('./capstone.js');
const { cardActionBlock } = await import('./admin.ts');

const CARD = { model_key: 'initiative-charter', accept: 'reviewed' };

Deno.test('acceptOf: إعداد الدفعة يحسم البطاقة ويلغي config.accept', () => {
  assertEquals(acceptOf(CARD, cardGateOf({ card_gate: 'provisional' })), 'submitted');
  assertEquals(acceptOf({ ...CARD, accept: 'submitted' }, cardGateOf({ card_gate: 'approval' })), 'reviewed');
  assertEquals(cardGateOf({ card_gate: 'approval', is_default: true }), 'provisional');
});

Deno.test('returnSuspended لا يسري على البطاقة', () => {
  const st = modelStatus(CARD, { 'initiative-charter': { status: 'returned', return_counts: false } }, 'provisional');
  assert(st.done);
});

Deno.test('cardActionBlock: الاعتماد نيابةً بسبب مكتوب في أي وقت، وإعادة الإسناد بعد يومي عمل', () => {
  const sub = { status: 'submitted', submitted_at: '2026-11-26T08:00:00Z', learning_models: { key: 'initiative-charter' } };
  const now = Date.parse('2026-12-01T08:00:00Z');
  assertEquals(cardActionBlock(sub, 'approve', 'تأخر المستشار بلا رد', now), null);
  assertEquals(cardActionBlock(sub, 'reassign', 'قصير', now), 'اكتب سبب الإجراء (عشرة أحرف على الأقل)');
  // الاعتماد نيابةً بلا مهلة (قرار المالك 2026-11-30)، والسبب باقٍ؛ وإعادة الإسناد بعد المهلة وحدها
  assertEquals(cardActionBlock({ ...sub, submitted_at: '2026-11-30T08:00:00Z' }, 'approve', 'قرار الإدارة المباشر', now), null);
  assertEquals(cardActionBlock({ ...sub, submitted_at: '2026-11-30T08:00:00Z' }, 'approve', 'قصير', now), 'اكتب سبب الإجراء (عشرة أحرف على الأقل)');
  assertEquals(cardActionBlock({ ...sub, submitted_at: '2026-11-30T08:00:00Z' }, 'reassign', 'تأخر المستشار بلا رد', now), 'لم تنقضِ مهلة المراجعة (يوما عمل) بعد');
  assertEquals(cardActionBlock({ ...sub, learning_models: { key: 'raid' } }, 'approve', 'تأخر المستشار بلا رد', now), 'الإجراء لبطاقة المبادرة وحدها');
  assertEquals(cardActionBlock(sub, 'delete', 'تأخر المستشار بلا رد', now), 'إجراء غير معروف');
  assert(cardTeamActionOpen(sub, now));
  assertEquals(staleCards([sub], now), 1);
  // ما أُسند إلى الفريق (review_owner) لا يُعد تأخرًا عند المستشار
  assertEquals(staleCards([{ ...sub, review_owner: 'team' }], now), 0);
});
