// «رحلة البريد» (طابور القرار، المرحلة ج): الفهرس الواحد مربوط بمصادره (سياسة البريد المركزية والمعرض)، وsendMail يكتب نوع
// كل رسالة في سجل البريد منه، والسجل قبل ترحيل النوع لا يفقد عمودي المركز، والعرض يعدّ سبعة أيام لكل نوع ويقول تعذّره
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
const { CONFIG, db, MAIL_GALLERY, MAIL_SEND_TOPICS, MAIL_TOPIC_POLICY, sendMail } = await import('./core.ts');
const { resetSettingsCache } = await import('./settings.ts');
const MJ = await import('./mail-journey.ts');
const { MAIL_TYPES, MAIL_TYPE_INDEX, TEST_MAIL_TYPE } = await import('./mail-catalog.js');
const { sendCounted } = await import('../_shared/mail.ts');

type Row = Record<string, any>;

Deno.test('الفهرس مربوط بمصادره: كل موضوع معروف، وكل موضوع «في المنصة» في نوعه، وكل قالب في المعرض لنوع واحد', () => {
  for (const t of MAIL_TYPES) for (const x of t.topics) assert(MAIL_SEND_TOPICS.includes(x) || x in MAIL_TOPIC_POLICY, `${t.key}: ${x}`);
  const platform = MAIL_TYPE_INDEX['platform-only'].topics;
  for (const x of Object.keys(MAIL_TOPIC_POLICY)) assert(platform.includes(x), `موضوع «في المنصة» بلا نوع: ${x}`);
  for (const x of MAIL_SEND_TOPICS) assert(MAIL_TYPES.some((t) => t.layer !== 'platform' && t.topics.includes(x)), `موضوع بريد بلا نوع: ${x}`);
  const keys = [...MAIL_GALLERY, ...MJ.JOURNEY_GALLERY].map((m) => m.key);
  assertEquals(new Set(keys).size, keys.length, 'مفتاح مكرر في المعرض');
  const owner: Record<string, string> = {};
  for (const t of MAIL_TYPES) for (const k of t.gallery) {
    assert(keys.includes(k), `${t.key}: قالب غير موجود ${k}`);
    assert(!owner[k], `${k} في نوعين: ${owner[k]} و${t.key}`);
    owner[k] = t.key;
  }
  for (const k of keys) assert(owner[k], `قالب بلا نوع في الفهرس: ${k}`);
});

// قاعدة بسيطة: صفوف بالجدول، وmail_events يرفض عمود النوع إن طُلب (قبل الترحيل)
function install(tables: Record<string, Row[]>, { noType = false, failCounts = false } = {}) {
  resetSettingsCache();
  const from = (table: string) => {
    const rows = tables[table] ||= [];
    const filters: ((r: Row) => boolean)[] = [];
    let insert: Row | null = null;
    let head = false;
    const run = () => {
      if (insert) {
        if (table === 'mail_events' && noType && 'mail_type' in insert) return { data: null, error: { message: 'column "mail_type" does not exist' } };
        rows.push({ created_at: new Date().toISOString(), ...insert });
        return { data: null, error: null };
      }
      if (table === 'mail_events' && failCounts && !head) return { data: null, error: { message: 'column "mail_type" does not exist' } };
      const out = rows.filter((r) => filters.every((f) => f(r)));
      return head ? { count: out.length, error: null } : { data: out, error: null };
    };
    const q: any = {
      select: (_c?: string, o?: Row) => { head = !!o?.head; return q; },
      insert: (x: Row) => { insert = x; return q; },
      eq: (c: string, v: unknown) => { filters.push((r) => r[c] === v); return q; },
      not: () => q, gte: () => q, is: () => q, order: () => q, limit: () => q, in: () => q,
      maybeSingle: () => q,
      then: (ok: (x: unknown) => unknown, bad: (e: unknown) => unknown) => Promise.resolve(run()).then(ok, bad),
    };
    return q;
  };
  const real = { from: (db as any).from, schema: (db as any).schema };
  Object.assign(db as any, { from, schema: () => ({ from }) });
  return () => { Object.assign(db as any, real); resetSettingsCache(); };
}
async function withResend<T>(fn: (mails: Row[]) => Promise<T>) {
  const real = globalThis.fetch;
  const mails: Row[] = [];
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    if (String(url).includes('resend.com')) { mails.push(JSON.parse(String(init?.body))); return new Response('{"id":"re_1"}'); }
    return new Response('ok');
  }) as typeof fetch;
  try { return await fn(mails); } finally { globalThis.fetch = real; }
}
const saved = { alertEmail: CONFIG.alertEmail, resendKey: CONFIG.resendKey, mailDailyCap: CONFIG.mailDailyCap };
const setEnv = () => Object.assign(CONFIG, { alertEmail: 'team@program.sa', resendKey: 're_test', mailDailyCap: 100 });
const resetEnv = () => Object.assign(CONFIG, saved);

Deno.test('sendMail يكتب نوع الرسالة من الفهرس، والنوع الصريح يسبقه، والتجربة لا تُعد', async () => {
  const t: Record<string, Row[]> = { mail_events: [], participant_mail_prefs: [], participant_notifications: [], app_settings: [] };
  const undo = install(t); setEnv();
  try {
    await withResend(async (mails) => {
      await sendMail('a@x.sa', 'وصلنا دفعك', '<p>x</p>', [], { category: 'essential', ref: 'participant:p1' });
      await sendMail('team@program.sa', 'تنبيه', '<p>x</p>', [], { kind: 'alert' });
      await sendMail('team@program.sa', 'وثيقة بلا مستشار', '<p>x</p>', [], { category: 'ops', type: 'admin-initiative' });
      await sendMail('team@program.sa', '[تجربة] x', '<p>x</p>', [], { category: 'ops', type: TEST_MAIL_TYPE });
      assertEquals(mails.length, 4);
    });
    assertEquals(t.mail_events.map((e) => e.mail_type), ['payment', 'ops-alert', 'admin-initiative', 'test']);
    // السجل يحمل النوع ولا متنًا ولا عنوانًا كاملًا
    assert(t.mail_events.every((e) => !('to' in e) && !('html' in e)));
  } finally { undo(); resetEnv(); }
});

Deno.test('قبل ترحيل النوع: يسقط العمود وحده ويبقى عمودا المركز (بصمة العنوان والعنوان)', async () => {
  const rows: Row[] = [];
  const client = {
    from: () => {
      let ins: Row | null = null;
      const q: any = {
        select: () => q, eq: () => q, gte: () => q, not: () => q,
        insert: (x: Row) => { ins = x; return q; },
        then: (ok: (x: unknown) => unknown) => {
          if (!ins) return Promise.resolve({ count: 0, error: null }).then(ok);
          if ('mail_type' in ins) return Promise.resolve({ error: { message: 'column "mail_type" does not exist' } }).then(ok);
          rows.push(ins);
          return Promise.resolve({ error: null }).then(ok);
        },
      };
      return q;
    },
  };
  await withResend(async () => {
    const r = await sendCounted(client, 'a@x.sa', 'وصلنا دفعك', '<p>x</p>', { kind: 'notify', source: 'leaders-api', cap: 100, key: 're_test', mailType: 'payment' });
    assert(r.ok);
  });
  assertEquals(rows.length, 1);
  assert(rows[0].to_hash && rows[0].subject === 'وصلنا دفعك' && !('mail_type' in rows[0]));
});

Deno.test('العرض: عدّ سبعة أيام لكل نوع من السجل، وغير المصنّف سطر، والتجربة خارجه، وتعذّر العدّ يُقال', async () => {
  const ev = (mail_type: string | null, status = 'sent', source = 'leaders-api') => ({ mail_type, status, source });
  const t: Record<string, Row[]> = {
    mail_events: [ev('decision-queue'), ev('decision-queue'), ev('decision-queue', 'blocked'), ev('payment'), ev(null), ev('test'), ev('payment', 'sent', 'user-api')],
    app_settings: [{ key: 'decision_queue', value: { experts: ['00000000-0000-4000-8000-000000960050'] } }],
  };
  let undo = install(t);
  try {
    const v = await MJ.mailJourney({} as any);
    const by = Object.fromEntries(v.types.map((x: Row) => [x.key, x]));
    assertEquals([by['decision-queue'].sent7, by['decision-queue'].lost7, by.payment.sent7, by.retake.sent7], [2, 1, 1, 0]);
    assertEquals(v.unclassified7, 1);
    assert(v.counts_ready);
    assertEquals(by['decision-queue'].switch.state, 'partial');
    assertEquals(by['decision-queue'].samples.map((s: Row) => s.key), ['decision-queue']);
    assertEquals(by['platform-only'].switch.state, 'off');
  } finally { undo(); }
  undo = install({ mail_events: [], app_settings: [] }, { failCounts: true });
  try {
    const v = await MJ.mailJourney({} as any);
    assertEquals(v.counts_ready, false);
    assertEquals(v.types[0].sent7, null);
  } finally { undo(); }
});

Deno.test('العيّنة: قالب واحد بمفتاحه من المعرض نفسه، وغير المعروف يُرفض، والنسخة إلى بريد المدير وحده بنوع التجربة', async () => {
  const one = MJ.gallery({ key: 'decision-queue' });
  assertEquals(one.mails.length, 1);
  assert(one.mails[0].html.includes('ينتظرك') || one.mails[0].html.length > 200);
  assert(MJ.gallery().mails.length === MAIL_GALLERY.length + MJ.JOURNEY_GALLERY.length);
  await assertRejects(async () => { MJ.gallery({ key: 'nope' }); });
  const t: Record<string, Row[]> = { mail_events: [], participant_mail_prefs: [], participant_notifications: [], app_settings: [], audit_log: [] };
  const undo = install(t); setEnv();
  try {
    await withResend(async (mails) => {
      const r = await MJ.sendTest({ email: 'admin@program.sa', role: 'super_admin', method: 'passkey' } as any, { key: 'model-digest' });
      assertEquals(r.to, 'admin@program.sa');
      assertEquals([mails[0].to].flat()[0], 'admin@program.sa');
      assert(String(mails[0].subject).startsWith('[تجربة]'));
    });
    assertEquals(t.mail_events[0].mail_type, 'test');
  } finally { undo(); resetEnv(); }
});
