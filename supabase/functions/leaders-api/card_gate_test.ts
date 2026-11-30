// بوابة بطاقة المبادرة لكل دفعة (قرار المالك 2026-11-30): acceptOf المصدر الواحد، وإجراء الفريق بعد يومي عمل
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
const { acceptOf, cardGateOf, cleanCardGate, modelStatus, CARD_GATES, CARD_WITH_DOCUMENT } = await import('./logic.js');
const { canSubmit, cardGate, cardPasses, cardTeamActionOpen, staleCards, submitTasks, CARD_PENDING_MAIL_AR } = await import('./capstone.js');
const { submitReviewerMail } = await import('./capstone.ts');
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

// ── القيمة الثالثة with_document (قرار المالك 2026-11-30): اعتماد البطاقة ليس شرطًا لتقديم الوثيقة ──
Deno.test('with_document: الرحلة كما في provisional، والدفعة المفتوحة provisional دائمًا', () => {
  assertEquals([...CARD_GATES], ['provisional', 'approval', 'with_document']);
  assertEquals(cardGateOf({ card_gate: CARD_WITH_DOCUMENT }), 'with_document');
  assertEquals(cardGateOf({ card_gate: CARD_WITH_DOCUMENT, is_default: true }), 'provisional');
  assertEquals(cleanCardGate('with_document'), 'with_document');
  assertEquals(acceptOf(CARD, 'with_document'), 'submitted');
  for (const status of ['submitted', 'reviewed', 'returned', null]) {
    const m = { 'initiative-charter': { status, return_counts: false } };
    assertEquals(modelStatus(CARD, m, 'with_document'), modelStatus(CARD, m, 'provisional'));
  }
});

Deno.test('cardGate وcanSubmit: provisional وapproval كما كانتا، وwith_document تمر بالمسلَّمة وحدها', () => {
  const base = { status: 'draft', scope: 'project', initiative: 'م', sections: [], readiness: 100, checks: [] };
  for (const gate of [undefined, null, 'provisional', 'approval']) {
    assertEquals(cardGate('submitted', gate).ok, false);
    assertEquals(cardGate('reviewed', gate).ok, true);
    assertEquals(cardGate('returned', gate).ok, false);
    assertEquals(cardGate(null, gate).reason, 'قدّم بطاقة المبادرة ليعتمد المستشار اختيارها قبل تقديم الوثيقة.');
    assertEquals(canSubmit({ ...base, card: { status: 'submitted', gate } }).ok, false);
    assertEquals(submitTasks({ ...base, card: { status: 'submitted', gate } }).required.map((x: any) => x.key), ['card']);
  }
  assertEquals(cardGate('submitted', 'with_document'), { state: 'waiting', ok: true, reason: null });
  assertEquals(canSubmit({ ...base, card: { status: 'submitted', gate: 'with_document' } }), { ok: true });
  assertEquals(submitTasks({ ...base, card: { status: 'submitted', gate: 'with_document' } }).required, []);
  // المعادة بملاحظات وغير المسلَّمة تمنعان في كل دفعة
  assertEquals(canSubmit({ ...base, card: { status: 'returned', gate: 'with_document' } }).ok, false);
  assertEquals(canSubmit({ ...base, card: { status: null, gate: 'with_document' } }).ok, false);
  assertEquals(submitTasks({ ...base, card: { status: 'returned', gate: 'with_document', bound: [] } }).required.map((x: any) => x.key), ['card-review']);
  // الواجهة تقرأ ok من الحمولة، وخادم أقدم بلا ok يعني الاعتماد وحده
  assert(cardPasses({ state: 'waiting', ok: true }));
  assert(!cardPasses({ state: 'waiting' }));
});

Deno.test('بريد المراجع يقول إن البطاقة لم تُراجَع حين تُقدَّم الوثيقة معها، ولا يقوله في غير ذلك', () => {
  assert(submitReviewerMail('خالد', 'سارة', 'مبادرة', false, 'https://x.test/x', true).includes(CARD_PENDING_MAIL_AR));
  assert(!submitReviewerMail('خالد', 'سارة', 'مبادرة', false, 'https://x.test/x').includes(CARD_PENDING_MAIL_AR));
});
