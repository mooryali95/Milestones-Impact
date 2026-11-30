// H17: المقتطف بلا سطر المعاينة ولا رموز خام، و«ينتظرك» بلا مرجع يُرفض، ومرجع وثيقة المبادرة يُغلق بعمله
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const { sendMail, resolveNotes, ACTION_NEEDS_REF } = await import('./core.ts');
const { capstoneNoteRef } = await import('./capstone.ts');
const gateNoteRef = (p: string, m: string) => `model:${p}:${m}`;
const { excerptOf, mailShell, mailText, plainText } = await import('../_shared/mail.ts');

Deno.test('H17: المقتطف من النص المصدر بلا سطر المعاينة ولا &zwnj;، ويُقص عند حد كلمة', () => {
  const t = plainText(mailShell('أهلًا', mailText('سلّم أحمد «بطاقة المبادرة».'), { preheader: 'بطاقة مبادرة بانتظار اعتمادك' }));
  assert(!t.includes('بانتظار اعتمادك'), t);
  assert(!/&[a-z#0-9]+;/i.test(t), t);
  const e = excerptOf('ألف باء '.repeat(200));
  assert(e.length <= 600 && e.endsWith('…') && /(ألف|باء)…$/.test(e), e.slice(-20));
});

Deno.test('H17: بريد «ينتظرك» بلا noteRef خطأ برمجي لا يُرسل', async () => {
  await assertRejects(() => sendMail('x@y.sa', 's', '<p>h</p>', [], { category: 'expert_work', actionUntil: new Date().toISOString() }), Error, ACTION_NEEDS_REF);
});

Deno.test('H17: قرار وثيقة المبادرة يغلق «ينتظرك» بمرجعها وحده', async () => {
  const P = '11111111-1111-1111-1111-111111111111';
  const w = installFake({ participant_notifications: [
    { id: 'a', ref: capstoneNoteRef(P), action_until: '2099-01-01', resolved_at: null },
    { id: 'b', ref: gateNoteRef(P, 'm1'), action_until: '2099-01-01', resolved_at: null },
  ] });
  try {
    await resolveNotes(capstoneNoteRef(P));
    const rows = w.tables.participant_notifications;
    assert(rows.find((r: any) => r.id === 'a')?.resolved_at);
    assertEquals(rows.find((r: any) => r.id === 'b')?.resolved_at, null);
  } finally { w.restore(); }
});
