// تأكيد المدير لاتفاق التعلم (L-13 المرحلة 2): الرمز لمرة واحدة وبمهلة، ولا يكشف إلا الملخص، والنقاط مرة واحدة،
// والإرسال مرتان على الأكثر، ولا شيء منه يمس حالة البند أو نقاط التسليم.
import './_test_env.ts';
const { installFake, withNet } = await import('./_fake_db.ts');
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
const { hash, CONFIG } = await import('./core.ts');
const AG = await import('./agreement-confirm.ts');
const { resetSettingsCache } = await import('./settings.ts');

const PID = '00000000-0000-4000-8000-0000000000a1';
const SID = '00000000-0000-4000-8000-0000000000b1';
const P = { id: PID, email: 'leader@x.sa', full_name: 'سارة', is_demo: false };
const ANSWERS = { behaviors: 'أفوض بوضوح', manager: 'لقاء شهري', review: '2027-01-10', project: 'سر لا يُكشف', private_note: 'سر آخر' };

function setup(status = 'submitted') {
  const tables: Record<string, any[]> = {
    participants: [{ id: PID, email: P.email, full_name: P.full_name }],
    model_submissions: [{ id: SID, participant_id: PID, model_id: 'm1', status, answers: ANSWERS }],
    learning_models: [{ id: 'm1', key: 'learning-agreement' }],
    agreement_confirmations: [], points_ledger: [], raters: [], app_settings: [], mail_queue: [], audit_log: [],
  };
  installFake(tables, {
    embed: (t, r, all) => (t === 'model_submissions' ? { learning_models: all.learning_models.find((m) => m.id === r.model_id) || null } : null),
    // القيد الفريد في سجل النقاط (participant_id, source, ref_id)
    fail: (t, op) => (t === 'points_ledger' && op.kind === 'insert' && tables.points_ledger.some((x) => x.participant_id === op.value.participant_id && x.source === op.value.source && x.ref_id === op.value.ref_id)
      ? { code: '23505', message: 'duplicate' } : null)
      // المفتاح الأساسي في جدول التأكيد (participant_id): إدراج ثانٍ يُرفض كما في PostgreSQL
      ?? (t === 'agreement_confirmations' && op.kind === 'insert' && tables.agreement_confirmations.some((x) => x.participant_id === op.value.participant_id)
        ? { code: '23505', message: 'duplicate' } : null),
  });
  resetSettingsCache();
  return tables;
}

// الرمز من الرابط في البريد المرسل أو المحفوظ في الطابور
// مفتاح بريد وهمي طوال الاختبار (الشبكة مزيفة بـwithNet)، ويُعاد كما كان
async function mailing<T>(fn: (calls: any[]) => Promise<T>) {
  const was = CONFIG.resendKey;
  (CONFIG as any).resendKey = 're_test';
  try { return await withNet(fn); } finally { (CONFIG as any).resendKey = was; }
}

function noMail() {
  const was = CONFIG.resendKey;
  (CONFIG as any).resendKey = '';
  return { restore: () => { (CONFIG as any).resendKey = was; } };
}

function tokenFrom(calls: any[], tables: Record<string, any[]>) {
  const texts = [...calls.map((c) => JSON.stringify(c.body)), ...tables.mail_queue.map((m) => JSON.stringify(m))];
  for (const s of texts.reverse()) { const m = /agree\?t=([A-Za-z0-9_%-]+)/.exec(s); if (m) return decodeURIComponent(m[1]); }
  throw new Error('no link');
}

Deno.test('agreement confirm: invite needs a submitted agreement, a valid email not the participant\'s own', async () => {
  setup('draft');
  assertEquals((await assertRejects(() => AG.invite(P, { email: 'boss@x.sa' })) as any).code, 'not_submitted');
  setup();
  assertEquals((await assertRejects(() => AG.invite(P, { email: 'nope' })) as any).code, 'email');
  assertEquals((await assertRejects(() => AG.invite(P, { email: 'LEADER@x.sa' })) as any).code, 'self');
});

Deno.test('agreement confirm: single use token, summary only, points once, item untouched', async () => {
  const tables = setup();
  await mailing(async (calls) => {
    const r: any = await AG.invite(P, { name: 'خالد', email: 'boss@x.sa' });
    assertEquals(r.confirm.status, 'pending');
    assertEquals(JSON.stringify(r.confirm).includes('boss@x.sa'), false);
    const row = tables.agreement_confirmations[0];
    const t = tokenFrom(calls, tables);
    // الرمز لا يُخزَّن، بصمته وحدها
    assertEquals(row.token_hash, await hash(t));
    assertEquals(JSON.stringify(row).includes(t), false);
    const g: any = await AG.publicGet({ t });
    // الموعد بتاريخ يقرؤه المدير، لا 2027-01-10 خامًا
    assertEquals(g.summary, { behaviors: 'أفوض بوضوح', manager: 'لقاء شهري', review: '10 يناير 2027' });
    const s = JSON.stringify(g);
    for (const leak of ['سر', 'leader@x.sa', 'boss@x.sa', PID, SID]) assertEquals(s.includes(leak), false, leak);
    // نقرتان متزامنتان: تكتب إحداهما وحدها. الأخرى «تم» إن قرأت قبل التأكيد، أو «غير صالح» إن قرأت بعده (مُحيت البصمة)
    const both = await Promise.allSettled([AG.publicConfirm({ t }), AG.publicConfirm({ t })]);
    assert(both.some((x) => x.status === 'fulfilled' && (x.value as any).done));
    for (const x of both) if (x.status === 'rejected') assertEquals((x.reason as any).code, 'invalid');
    assertEquals(tables.points_ledger.length, 1);
    assertEquals(tables.points_ledger[0].points, 10);
    assert(row.confirmed_at);
    // البريد والبصمة يُمحيان بالتأكيد: الرابط لا يقرأ الملخص بعده
    assertEquals(row.manager_email, null);
    assertEquals(row.token_hash, null);
    assertEquals((await assertRejects(() => AG.publicGet({ t })) as any).code, 'invalid');
    assertEquals((await assertRejects(() => AG.publicConfirm({ t })) as any).code, 'invalid');
    assertEquals(tables.points_ledger.length, 1);
    // البند لم يُمس: التسليم كما هو
    assertEquals(tables.model_submissions[0].status, 'submitted');
    assertEquals((await AG.confirmFor(P) as any).status, 'confirmed');
    assertEquals((await assertRejects(() => AG.invite(P, { email: 'boss@x.sa' })) as any).code, 'done');
  });
});

Deno.test('agreement confirm: bad, replaced and expired tokens are refused; at most two sends', async () => {
  const tables = setup();
  await mailing(async (calls) => {
    assertEquals((await assertRejects(() => AG.publicGet({ t: 'short' })) as any).code, 'invalid');
    assertEquals((await assertRejects(() => AG.publicGet({ t: 'x'.repeat(43) })) as any).code, 'invalid');
    await AG.invite(P, { email: 'boss@x.sa' });
    const first = tokenFrom(calls, tables);
    const r: any = await AG.invite(P, { email: 'boss2@x.sa' });
    assertEquals(r.confirm.can_resend, false);
    const second = tokenFrom(calls, tables);
    assert(first !== second);
    // الرابط الأول بطل بالإعادة
    assertEquals((await assertRejects(() => AG.publicConfirm({ t: first })) as any).code, 'invalid');
    assertEquals((await assertRejects(() => AG.invite(P, { email: 'boss3@x.sa' })) as any).code, 'resend_used');
    // انقضى الرابط: يُرفض ويُمحى البريد، ولا نقاط
    tables.agreement_confirmations[0].expires_at = new Date(Date.now() - 1000).toISOString();
    assertEquals((await assertRejects(() => AG.publicConfirm({ t: second })) as any).code, 'expired');
    assertEquals(tables.agreement_confirmations[0].manager_email, null);
    assertEquals(tables.agreement_confirmations[0].manager_name, null);
    assertEquals(tables.agreement_confirmations[0].token_hash, null);
    assertEquals(tables.points_ledger.length, 0);
    assertEquals((await AG.confirmFor(P) as any).status, 'expired');
  });
});

Deno.test('agreement confirm: demo account sends no mail', async () => {
  setup();
  await mailing(async (calls) => {
    await AG.invite({ ...P, is_demo: true }, { email: 'boss@x.sa' });
    assertEquals(calls.filter((c) => c.url.includes('resend.com')).length, 0);
  });
});

Deno.test('agreement confirm: parallel invites reserve atomically, so one mail per counted send', async () => {
  const tables = setup();
  await mailing(async (calls) => {
    const first = await Promise.allSettled([AG.invite(P, { email: 'a@x.sa' }), AG.invite(P, { email: 'b@x.sa' }), AG.invite(P, { email: 'c@x.sa' })]);
    assertEquals(first.filter((r) => r.status === 'fulfilled').length, 1);
    for (const r of first) if (r.status === 'rejected') assertEquals((r.reason as any).code, 'busy');
    assertEquals(tables.agreement_confirmations.length, 1);
    assertEquals(tables.agreement_confirmations[0].sent_count, 1);
    const again = await Promise.allSettled([AG.invite(P, { email: 'd@x.sa' }), AG.invite(P, { email: 'e@x.sa' })]);
    assertEquals(again.filter((r) => r.status === 'fulfilled').length, 1);
    assertEquals(tables.agreement_confirmations[0].sent_count, 2);
    // بريد واحد لكل إرسال محسوب: اثنان لا خمسة
    const mails = calls.filter((c) => c.url.includes('resend.com')).length + tables.mail_queue.length;
    assertEquals(mails, 2);
  });
});

Deno.test('agreement confirm: a failed send restores the previous link, and a failed first send keeps no address', async () => {
  const tables = setup();
  // البريد معطّل (بلا مفتاح): يرمي sendMail فيُرد الحجز
  const failing = noMail();
  try {
    assertEquals((await assertRejects(() => AG.invite(P, { name: 'خالد', email: 'boss@x.sa' })) as any).code, 'mail');
    const r0 = tables.agreement_confirmations[0];
    assertEquals([r0.manager_name, r0.manager_email, r0.token_hash, r0.sent_count], [null, null, null, 0]);
    assertEquals((await AG.confirmFor(P) as any).status, 'none');
  } finally { failing.restore(); }
  await mailing(async (calls) => {
    await AG.invite(P, { name: 'خالد', email: 'boss@x.sa' });
    const t = tokenFrom(calls, tables);
    const before = { ...tables.agreement_confirmations[0] };
    const again = noMail();
    try {
      assertEquals((await assertRejects(() => AG.invite(P, { name: 'سالم', email: 'boss2@x.sa' })) as any).code, 'mail');
    } finally { again.restore(); }
    const after = tables.agreement_confirmations[0];
    for (const k of ['manager_name', 'manager_email', 'token_hash', 'sent_count', 'sent_at', 'expires_at']) assertEquals(after[k], before[k], k);
    // الرابط الأول ما زال صالحًا، والحالة «بانتظار» لا «انقضى»
    assertEquals((await AG.confirmFor(P) as any).status, 'pending');
    assertEquals((await AG.publicGet({ t }) as any).done, false);
  });
});

Deno.test('agreement confirm: each behaviour line is its own escaped paragraph in the mail', () => {
  const html = AG.confirmMail('', 'سارة', { behaviors: 'أفوض بوضوح\n<أستمع>', manager: '', review: '' }, 'https://x/agree?t=1');
  assert(html.includes('<bdi>أفوض بوضوح</bdi></p>'));
  assert(html.includes('<bdi>&lt;أستمع&gt;</bdi></p>'));
  assertEquals(html.includes('أفوض بوضوح\n'), false);
});
