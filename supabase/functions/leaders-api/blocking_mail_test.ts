// البريد الفوري للحابس وحده، وتجميع إعادات التسليم (تصور بريد الخبير وأرقامه، القسم 4): بريد واحد لكل بند وخبير في نافذة
// 24 ساعة بترويسات سلسلة واحدة، والإعادة داخلها تحدّث إشعار الصندوق بلا بريد، وبعدها بريد يرد على الأول. طابور القرار كما
// كان، وغير الحابس لا بريد فوري له، والسقف يدخل الطابور ويُحسب في النافذة. قاعدة في الذاكرة
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake, resendCalls, withNet } from './_fake_db.ts';
const { CONFIG, sendMail } = await import('./core.ts');
const { resetSettingsCache } = await import('./settings.ts');
const B = await import('./blocking-mail.js');
const { BLOCKING_MAIL_AR } = await import('./labels.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const E = U(960001), P = U(960011);
const UNTIL = '2099-01-01T00:00:00.000Z';
const REF = `model:${P}:${U(960031)}`;

function world(dq: Row | null = null, extra: Record<string, Row[]> = {}) {
  resetSettingsCache();
  const tables: Record<string, Row[]> = {
    app_settings: dq ? [{ key: 'decision_queue', value: dq }] : [],
    experts: [{ id: E, full_name: 'منى', email: 'mona@example.sa', status: 'active', roles: ['advisor'] }],
    participant_notifications: [], participant_mail_prefs: [], audit_log: [], mail_events: [], mail_queue: [], participant_emails: [],
    ...extra,
  };
  const w = installFake(tables);
  return { tables, restore: () => { w.restore(); resetSettingsCache(); } };
}
async function withMail<T>(fn: (calls: { url: string; body: any }[]) => Promise<T>, cap = 100) {
  const saved = { resendKey: CONFIG.resendKey, mailDailyCap: CONFIG.mailDailyCap, alertEmail: CONFIG.alertEmail };
  Object.assign(CONFIG, { resendKey: 're_test', mailDailyCap: cap, alertEmail: '' });
  try { return await withNet(fn); } finally { Object.assign(CONFIG, saved); }
}
const submit = (ref = REF) => sendMail('mona@example.sa', 'بطاقة مبادرة بانتظار اعتمادك: سارة', '<p>سلّمت سارة البطاقة</p>', [],
  { category: 'expert_work', recipient: { kind: 'expert', id: E }, about: P, actionUntil: UNTIL, noteRef: ref });
const mailedRows = (t: Record<string, Row[]>) => t.audit_log.filter((a) => a.action === B.BLOCKING_MAILED_ACTION);
const ago = (h: number) => new Date(Date.now() - h * 3600e3).toISOString();

Deno.test('التصنيف من أعداد الخبير: البطاقة والوثيقة وإعادة الفتح و360 حابسة، والتوجيه والعرض لا', () => {
  for (const r of [REF, `capstone:${P}`, `card-reopen:${P}`, 'f360:1']) assert(B.isBlockingRef(r), r);
  for (const r of ['peer:1', 'offer:1', `participant:${P}`, 'rater-confirm:1', null]) assert(!B.isBlockingRef(r), String(r));
});

Deno.test('التسليم الأول: بريد واحد بمعرّف السلسلة الثابت، وسطر إرسال بالمرجع والخبير وحدهما', async () => {
  const w = world();
  try {
    await withMail(async (calls) => {
      await submit();
      const sent = resendCalls(calls);
      assertEquals(sent.length, 1);
      const id = sent[0].body.headers['Message-ID'];
      assert(/^<xp\.[0-9a-f]{16}@[^>]+>$/.test(id), id);
      assertEquals(id.split('@')[0], B.threadRootId(REF, E).split('@')[0]);
      assert(!sent[0].body.headers['In-Reply-To']);
      const [a] = mailedRows(w.tables);
      assertEquals([a.entity_id, a.after], [B.blockingKey(REF, E), null]);
      assertEquals(w.tables.participant_notifications.length, 1);
    });
  } finally { w.restore(); }
});

Deno.test('الإعادة داخل 24 ساعة: لا بريد، والإشعار نفسه يأخذ وقت الإعادة وسطر «أعاد التسليم» ويعود غير مقروء', async () => {
  const w = world();
  try {
    await withMail(async (calls) => {
      await submit();
      const n = w.tables.participant_notifications[0];
      Object.assign(n, { created_at: ago(3), read_at: ago(2) });
      await submit();
      assertEquals(resendCalls(calls).length, 1);
      assertEquals(w.tables.participant_notifications.length, 1);
      assert(Date.parse(n.created_at) > Date.parse(ago(1)));
      assertEquals(n.read_at, null);
      assert(String(n.excerpt).startsWith(BLOCKING_MAIL_AR.resubmitted), n.excerpt);
      assertEquals(mailedRows(w.tables).length, 1);
    });
  } finally { w.restore(); }
});

Deno.test('الإعادة داخل النافذة بعد إغلاق الإشعار (طُلب تعديل): إشعار جديد بلا بريد', async () => {
  const w = world();
  try {
    await withMail(async (calls) => {
      await submit();
      w.tables.participant_notifications[0].resolved_at = ago(1);
      await submit();
      assertEquals(resendCalls(calls).length, 1);
      const open = w.tables.participant_notifications.filter((x) => !x.resolved_at);
      assertEquals(open.length, 1);
      assertEquals([open[0].emailed, open[0].ref, open[0].action_until], [false, REF, UNTIL]);
    });
  } finally { w.restore(); }
});

Deno.test('بعد النافذة: بريد واحد يرد على الأول (In-Reply-To وReferences)، ومعرّفه غير معرّف الأول', async () => {
  const w = world();
  try {
    await withMail(async (calls) => {
      await submit();
      mailedRows(w.tables)[0].created_at = ago(25);
      w.tables.participant_notifications[0].resolved_at = ago(24);
      await submit();
      const sent = resendCalls(calls);
      assertEquals(sent.length, 2);
      const root = sent[0].body.headers['Message-ID'];
      assertEquals([sent[1].body.headers['In-Reply-To'], sent[1].body.headers.References], [root, root]);
      assert(sent[1].body.headers['Message-ID'] !== root);
      assertEquals(mailedRows(w.tables).length, 2);
    });
  } finally { w.restore(); }
});

Deno.test('بند آخر أو خبير آخر: نافذة مستقلة', async () => {
  const w = world();
  try {
    await withMail(async (calls) => {
      await submit();
      await submit(`capstone:${P}`);
      assertEquals(resendCalls(calls).length, 2);
    });
  } finally { w.restore(); }
});

Deno.test('طابور القرار كما كان: من فُعّل له يُمسك بريده ولا سطر إرسال', async () => {
  const w = world({ experts: [E] });
  try {
    await withMail(async (calls) => {
      assertEquals(await submit(), 'held');
      assertEquals(await submit(), 'held');
      assertEquals(resendCalls(calls).length, 0);
      assertEquals(mailedRows(w.tables).length, 0);
    });
  } finally { w.restore(); }
});

Deno.test('غير الحابس: لا تجميع ولا ترويسة سلسلة (عرض الخدمة بمهلته)', async () => {
  const w = world();
  try {
    await withMail(async (calls) => {
      for (let i = 0; i < 2; i++) await sendMail('mona@example.sa', 'عرض', '<p>x</p>', [], { category: 'expert_work', recipient: { kind: 'expert', id: E }, actionUntil: UNTIL, noteRef: 'offer:1' });
      const sent = resendCalls(calls);
      assertEquals(sent.length, 2);
      assert(!sent[0].body.headers?.['Message-ID']);
      assertEquals(mailedRows(w.tables).length, 0);
    });
  } finally { w.restore(); }
});

Deno.test('السقف: البريد يدخل الطابور بترويسة السلسلة ويُحسب في النافذة، فالإعادة لا تضيف إليه', async () => {
  const w = world();
  try {
    await withMail(async (calls) => {
      assertEquals(await submit(), 'queued');
      await submit();
      assertEquals(resendCalls(calls).length, 0);
      assertEquals(w.tables.mail_queue.length, 1);
      assert(w.tables.mail_queue[0].headers['Message-ID']);
      assertEquals(mailedRows(w.tables).length, 1);
    }, 0);
  } finally { w.restore(); }
});

Deno.test('تعذّر قراءة السجل: البريد يمضي كما كان', async () => {
  resetSettingsCache();
  const tables: Record<string, Row[]> = { app_settings: [], participant_notifications: [], participant_mail_prefs: [], audit_log: [], mail_events: [], mail_queue: [], participant_emails: [] };
  const w = installFake(tables, { fail: (t, op) => (t === 'audit_log' && op.kind === 'select' ? { message: 'down' } : null) });
  try {
    await withMail(async (calls) => { await submit(); await submit(); assertEquals(resendCalls(calls).length, 2); });
  } finally { w.restore(); resetSettingsCache(); }
});
