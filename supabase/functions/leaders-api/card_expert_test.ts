// ما يراه الخبير من بطاقة المبادرة (تصور البطاقة والوثيقة 2026-12-12، المرحلة 4): حالتها، ولما اعتُمدت متى ومن بصفته
// من خطوة البطاقة في capstonePath (cardStatusFor في capstone.ts، يقرؤها file.ts لصفحة القرار وملف المشارك)، بلا بريد في الرد
import './_test_env.ts';
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const X = await import('./capstone.ts');
const { cardApprovedAr, cardStateLineAr, CARD_ON_BEHALF_AR, XP_QUEUE_AR } = await import('./labels.js');

const CHARTER = { key: 'initiative-charter' };
const embed = { embed: (t: string, r: any) => (t === 'model_submissions' ? { learning_models: r.learning_models || CHARTER } : null) };
const sub = (pid: string, status: string, extra: Record<string, unknown> = {}) => ({ id: `s-${pid}`, participant_id: pid, status, submitted_at: '2026-12-01T08:00:00Z', ...extra });

Deno.test('cardStatusFor: معتمدة بتاريخها وصفة من اعتمدها، والإدارة نيابةً «الإدارة»، وما لم يُعتمد حالته وحدها، وبلا بطاقة null', async () => {
  installFake({
    model_submissions: [sub('a', 'reviewed', { reviewed_at: '2026-12-05T10:00:00Z' }), sub('b', 'reviewed', { reviewed_at: '2026-12-06T10:00:00Z' }), sub('c', 'submitted'), sub('r', 'returned')],
    audit_log: [
      { action: 'submission.review', entity_id: 's-a', created_at: '2026-12-05T10:00:00Z', actor_type: 'system', actor: 'mona@x.sa', after: { status: 'reviewed', as: 'advisor' } },
      { action: 'submission.review', entity_id: 's-b', created_at: '2026-12-06T10:00:00Z', actor_type: 'admin', actor: 'admin@x.sa', after: { status: 'reviewed', as: 'admin' } },
    ],
  }, embed);
  assertEquals(await X.cardStatusFor('a'), { state: 'approved', at: '2026-12-05T10:00:00Z', by_role: 'المستشار' });
  assertEquals(await X.cardStatusFor('b'), { state: 'approved', at: '2026-12-06T10:00:00Z', by_role: 'الإدارة' });
  assertEquals(await X.cardStatusFor('c'), { state: 'waiting', at: null, by_role: null });
  assertEquals((await X.cardStatusFor('r'))?.state, 'returned');
  assertEquals(await X.cardStatusFor('n'), null);
  // لا بريد فاعل في الرد
  assertEquals(JSON.stringify(await X.cardStatusFor('b')).includes('@'), false);
});

Deno.test('نصوص الخبير من مصدر واحد: سطر الاعتماد، وحالة البطاقة، وإشعار الاعتماد نيابةً، وتلميح نوع الشارة', () => {
  assertEquals(cardApprovedAr({ date: '5 ديسمبر 2026', role: 'الإدارة' }), 'بطاقة المبادرة معتمدة في 5 ديسمبر 2026 من الإدارة');
  assertEquals(cardApprovedAr({}), 'بطاقة المبادرة معتمدة');
  assertEquals(cardStateLineAr('waiting'), 'بطاقة المبادرة: بانتظار الاعتماد');
  assertEquals(cardStateLineAr('x'), '');
  assertEquals(CARD_ON_BEHALF_AR.subject('سارة'), 'اعتمدت الإدارة بطاقة المبادرة لـسارة');
  assertEquals(CARD_ON_BEHALF_AR.body('سارة').includes('الخبير'), false);
  assertEquals(Object.keys(XP_QUEUE_AR.kindHint).sort(), Object.keys(XP_QUEUE_AR.kind).sort());
});
