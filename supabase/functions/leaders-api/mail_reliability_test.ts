// موثوقية البريد الآلي (تقرير جاهزية الإطلاق، البند 3): التعذّر العابر عند المزوّد يدخل الطابور ولا يضيع، والتذكيرات لا تُعلَّم
// مرسلة إلا بعد أن يُرسل البريد أو يدخل الطابور، والبريد غير المنتظر يُسلَّم إلى waitUntil، ونداء Resend بمهلة.
// قرار المالك باقٍ كما هو: الحصة اليومية والتجميع وتفريغ المساء لا تتغير هنا.
// قاعدة في الذاكرة وشبكة محاكاة (_fake_db.ts)، ولا يخرج طلب حقيقي.
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake, resendCalls, withNet } from './_fake_db.ts';
const { CONFIG, drainMailQueue, Fail, mailLater, mailsIdle, sendMail } = await import('./core.ts');
const { deliverResult, MAIL_TIMEOUT_MS, transientStatus } = await import('../_shared/mail.ts');
const V = await import('./activities.ts');
const PAY = await import('./payments.ts');
const CO = await import('./coordinator.ts');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const DAY = 864e5;
const iso = (ms: number) => new Date(Date.now() + ms).toISOString();

async function withMail<T>(fn: () => Promise<T>) {
  const saved = { resendKey: CONFIG.resendKey, mailDailyCap: CONFIG.mailDailyCap, alertEmail: CONFIG.alertEmail };
  Object.assign(CONFIG, { resendKey: 're_test', mailDailyCap: 100, alertEmail: '' });
  try { return await fn(); } finally { Object.assign(CONFIG, saved); }
}
const base = (): Record<string, Row[]> => ({ mail_queue: [], mail_events: [], audit_log: [], participants: [], participant_notifications: [], participant_mail_prefs: [] });
const waiting = (t: Record<string, Row[]>) => t.mail_queue.filter((m) => !m.sent_at && !m.gave_up_at);

Deno.test('العابر: انقطاع أو مهلة (0) و429 و5xx، والرفض وأخطاء الطلب ليست عابرة', () => {
  for (const s of [0, 429, 500, 502, 503, 504]) assert(transientStatus(s), String(s));
  for (const s of [400, 401, 403, 404, 422]) assert(!transientStatus(s), String(s));
  assert(MAIL_TIMEOUT_MS > 0 && MAIL_TIMEOUT_MS <= 30_000);
});

Deno.test('تعذّر عابر عند المزوّد: الإشعار يدخل الطابور بسبب mail_failed وبموعده، ويخرج في التفريغ التالي', async () => {
  const t = base();
  const w = installFake(t);
  try {
    await withMail(async () => {
      const until = iso(DAY);
      const r = await withNet(() => sendMail('a@x.sa', 'إشعار', '<p>x</p>', [], { kind: 'notify', expiresAt: until }), { resendStatus: 503 });
      assertEquals(r, 'queued');
      assertEquals(waiting(t).map((m) => [m.to_email, m.kind, m.reason, m.expires_at]), [['a@x.sa', 'notify', 'mail_failed', until]]);
      // المزوّد عاد: التفريغ الساعي يرسلها
      await withNet(async (calls) => {
        assertEquals((await drainMailQueue()).sent, 1);
        assertEquals(resendCalls(calls).length, 1);
      });
      assertEquals(waiting(t).length, 0);
      // والجماعي كذلك
      assertEquals(await withNet(() => sendMail('b@x.sa', 'دعوة', '<p>x</p>', [], { kind: 'bulk' }), { resendStatus: 429 }), 'queued');
      assertEquals(waiting(t).map((m) => [m.kind, m.reason]), [['bulk', 'mail_failed']]);
    });
  } finally { w.restore(); }
});

Deno.test('انقطاع الشبكة أو تجاوز المهلة: نداء Resend يحمل مهلة، وتجاوزها تعذّر عابر يدخل به الإشعار الطابور', async () => {
  const t = base();
  const w = installFake(t);
  const real = globalThis.fetch;
  let signal: unknown = null;
  globalThis.fetch = ((url: string | URL, init?: RequestInit) => {
    if (String(url).includes('resend.com')) { signal = init?.signal; return Promise.reject(new DOMException('timed out', 'TimeoutError')); }
    return Promise.resolve(new Response('ok'));
  }) as typeof fetch;
  try {
    const d = await deliverResult('a@x.sa', 's', '<p>x</p>', { key: 're_test' });
    assertEquals([d.ok, d.status], [false, 0]);
    assert(signal instanceof AbortSignal, 'نداء Resend بلا مهلة');
    signal = null;
    assertEquals(await withMail(() => sendMail('a@x.sa', 'إشعار', '<p>x</p>', [], { kind: 'notify' })), 'queued');
    assert(signal instanceof AbortSignal);
    assertEquals(waiting(t).length, 1);
  } finally { globalThis.fetch = real; w.restore(); }
});

Deno.test('مهلة بعد قبول المزوّد: النداء المباشر وكل إعادة من الطابور تحمل مفتاح منع التكرار نفسه، معرّف صف الطابور', async () => {
  const t = base();
  const w = installFake(t);
  const real = globalThis.fetch;
  const keys: (string | null)[] = [];
  let mode: 'timeout' | 'down' | 'ok' | 'busy' = 'timeout';
  globalThis.fetch = ((url: string | URL, init?: RequestInit) => {
    if (!String(url).includes('resend.com')) return Promise.resolve(new Response('ok'));
    keys.push(new Headers(init?.headers).get('Idempotency-Key'));
    if (mode === 'timeout') return Promise.reject(new DOMException('timed out', 'TimeoutError'));
    if (mode === 'busy') return Promise.resolve(new Response('{"name":"concurrent_idempotent_requests"}', { status: 409 }));
    return Promise.resolve(new Response(mode === 'ok' ? '{"id":"re_1"}' : '{"message":"down"}', { status: mode === 'ok' ? 200 : 503 }));
  }) as typeof fetch;
  try {
    await withMail(async () => {
      assertEquals(await sendMail('a@x.sa', 'إشعار', '<p>x</p>', [], { kind: 'notify' }), 'queued');
      const [row] = waiting(t);
      mode = 'down';
      await drainMailQueue();
      // طلب بالمفتاح نفسه ما زال قيد التنفيذ عند المزوّد: عابر يبقى في الطابور
      mode = 'busy';
      await drainMailQueue();
      assertEquals(waiting(t).length, 1);
      mode = 'ok';
      assertEquals((await drainMailQueue()).sent, 1);
      assertEquals(keys.length, 4);
      assert(keys.every((k) => k === row.id), JSON.stringify(keys));
      // رسالة أخرى: مفتاح آخر
      keys.length = 0;
      await sendMail('b@x.sa', 'إشعار', '<p>y</p>', [], { kind: 'notify' });
      assert(keys[0] && keys[0] !== row.id);
    });
  } finally { globalThis.fetch = real; w.restore(); }
});

Deno.test('مفتاح رسالة الطابور: معرّفها ما دام متنها كما خُزّن، ومفتاح مشتق ثابت إن أعيدت كتابته', async () => {
  const { queueMailKey } = await import('./core.ts');
  assertEquals(queueMailKey({ id: 'q1', html: '<p>a</p>' }, '<p>a</p>'), 'q1');
  assertEquals(queueMailKey({ id: 'q1', html: '<p>a</p>' }, '<p>b</p>'), 'q1:r');
});

Deno.test('ما لا يُعاد: الرفض وأخطاء الطلب، ورمز الدخول، وما طُلب خارج الطابور، كلها خطأ كما كانت ولا تدخل الطابور', async () => {
  const t = base();
  const w = installFake(t);
  try {
    await withMail(async () => {
      for (const [status, opts] of [[400, { kind: 'notify' }], [422, { kind: 'bulk' }], [503, { kind: 'code' }], [503, { kind: 'notify', queue: false }]] as const) {
        const e = await assertRejects(() => withNet(() => sendMail('a@x.sa', 's', '<p>x</p>', [], opts as any), { resendStatus: status }), Fail) as any;
        assertEquals(e.code, 'mail_failed', `${status} ${JSON.stringify(opts)}`);
      }
      assertEquals(t.mail_queue.length, 0);
    });
  } finally { w.restore(); }
});

Deno.test('البريد غير المنتظر: يُسلَّم إلى EdgeRuntime.waitUntil فلا يُقطع بانتهاء الطلب، وتعذّره سطر في السجل لا خطأ', async () => {
  const handed: Promise<unknown>[] = [];
  const g = globalThis as any;
  const saved = g.EdgeRuntime;
  g.EdgeRuntime = { waitUntil: (p: Promise<unknown>) => { handed.push(p); } };
  try {
    let done = false;
    mailLater(new Promise((r) => setTimeout(() => { done = true; r(null); }, 5)), 'ok');
    mailLater(Promise.reject(new Error('down')), 'bad');
    assertEquals(handed.length, 2);
    await mailsIdle();
    assert(done);
    assertEquals(await Promise.all(handed), [null, null]);
  } finally { g.EdgeRuntime = saved; }
});

// ── التذكيرات: العلامة بعد الإرسال أو الطابور ──
const P1 = U(990001), E1 = U(990002), S1 = U(990003);
function sessionWorld() {
  const t = base();
  t.participants.push({ id: P1, full_name: 'سارة الأحمد', email: 'p1@example.sa', is_test: false, is_demo: false });
  t.experts = [{ id: E1, full_name: 'أ. خالد العتيبي' }];
  t.coaching_sessions = [{ id: S1, participant_id: P1, expert_id: E1, status: 'booked', kind: 'booked', starts_at: iso(DAY), ends_at: iso(DAY + 36e5), join_url: 'https://meet.example.sa/x', reminded_at: null, group_id: null }];
  const w = installFake(t, {
    embed: (table, r, tables) => (table === 'coaching_sessions'
      ? { participants: tables.participants.find((p) => p.id === r.participant_id) || null, experts: tables.experts.find((e) => e.id === r.expert_id) || null }
      : null),
  });
  return { t, w };
}

Deno.test('تذكير الجلسة: تعذّر نهائي يرفع الوسم فتعيده الساعة التالية، والعابر يدخل الطابور ويبقى الوسم، والنجاح مرة واحدة', async () => {
  const { t, w } = sessionWorld();
  try {
    await withMail(async () => {
      assertEquals(await withNet(() => V.sessionReminders(), { resendStatus: 400 }), 0);
      assertEquals(t.coaching_sessions[0].reminded_at, null);
      await withNet(async (calls) => {
        assertEquals(await V.sessionReminders(), 1);
        assertEquals(resendCalls(calls).map((c) => c.body.subject), ['جلستك غدًا']);
        assert(t.coaching_sessions[0].reminded_at);
        assertEquals(await V.sessionReminders(), 0);
        assertEquals(resendCalls(calls).length, 1);
      });
      // العابر: في الطابور بموعد الجلسة حدًّا له، والوسم باقٍ فلا يتكرر
      t.coaching_sessions[0].reminded_at = null;
      assertEquals(await withNet(() => V.sessionReminders(), { resendStatus: 503 }), 1);
      assert(t.coaching_sessions[0].reminded_at);
      assertEquals(waiting(t).map((m) => [m.reason, m.expires_at]), [['mail_failed', t.coaching_sessions[0].starts_at]]);
    });
  } finally { w.restore(); }
});

Deno.test('تذكير الدفع: علامته بعد الإرسال وحده؛ تعطل خدمة البريد يعيده التشغيل التالي، والرفض النهائي علامة تعذّر لا يُعاد بعدها', async () => {
  const t = base();
  t.payment_settings = [{ id: true, enabled: true, currency: 'USD', assessment_cents: 100, program_cents: 9900 }];
  t.participants.push({ id: P1, full_name: 'سارة الأحمد', email: 'p1@example.sa', status: 'placed', organization_id: null, is_test: false, is_demo: false });
  t.placements = [{ participant_id: P1, dimension: 'impact', approved_at: iso(-4 * DAY) }];
  t.entitlements = [];
  const w = installFake(t);
  const marks = (action: string) => t.audit_log.filter((a) => a.action === action).map((a) => [a.entity_id, a.after?.day]);
  try {
    await withMail(async () => {
      // خدمة البريد غير مهيأة: لا علامة، فيُعاد حين تعود
      CONFIG.resendKey = '';
      assertEquals(await withNet(() => PAY.payReminders()), { sent: 0 });
      assertEquals(marks('payment.reminder').length + marks('payment.reminder-failed').length, 0);
      CONFIG.resendKey = 're_test';
      await withNet(async (calls) => {
        assertEquals(await PAY.payReminders(), { sent: 1 });
        assertEquals(resendCalls(calls).length, 1);
      });
      // العلامة بيومها كما يقرؤها فحص التكرار (after->>day)
      assertEquals(marks('payment.reminder'), [[P1, 3]]);
      // اليوم السابع: المزوّد يرفض العنوان. علامة تعذّر بيومه، ولا يُعاد في كل ساعة بعدها
      t.placements[0].approved_at = iso(-8 * DAY);
      assertEquals(await withNet(() => PAY.payReminders(), { resendStatus: 422 }), { sent: 0 });
      assertEquals(marks('payment.reminder-failed'), [[P1, 7]]);
      await withNet(async (calls) => {
        assertEquals(await PAY.payReminders(), { sent: 0 });
        assertEquals(resendCalls(calls).length, 0);
      });
      assertEquals(marks('payment.reminder'), [[P1, 3]]);
    });
  } finally { w.restore(); }
});

Deno.test('ملخص المنسق الأسبوعي: تعذّر الإرسال يعيد الوسم إلى ما كان فيُعاد في الأسبوع نفسه، والنجاح مرة في الأسبوع', async () => {
  const ORG = U(990010), C1 = U(990011);
  const t = base();
  const lastWeek = iso(-8 * DAY);
  t.organizations = [{ id: ORG, name: 'جهة الاختبار', status: 'active' }];
  t.programs = [{ id: 'prog', name: 'برنامج القادة', is_default: true, archived_at: null }];
  t.journey_stages = [];
  t.stage_requirements = [];
  t.org_coordinators = [{ id: C1, organization_id: ORG, full_name: 'منسق الجهة', email: 'c1@example.sa', status: 'active', weekly_report: true, last_report_at: lastWeek, permissions: null, template: 'program', expires_at: null }];
  const w = installFake(t, { embed: (table, r, tables) => (table === 'org_coordinators' ? { organizations: tables.organizations.find((o) => o.id === r.organization_id) || null } : null) });
  try {
    await withMail(async () => {
      assertEquals(await withNet(() => CO.weeklyReports(), { resendStatus: 400 }), 0);
      assertEquals(t.org_coordinators[0].last_report_at, lastWeek);
      await withNet(async (calls) => {
        assertEquals(await CO.weeklyReports(), 1);
        assertEquals(resendCalls(calls).length, 1);
        assert(t.org_coordinators[0].last_report_at !== lastWeek);
        assertEquals(await CO.weeklyReports(), 0);
        assertEquals(resendCalls(calls).length, 1);
      });
    });
  } finally { w.restore(); }
});

Deno.test('تذكير الخبير في منتصف مهلة العرض: علامته بعد الإرسال وحده، فتعذّره يعيده المرور التالي ولا يتكرر بعد نجاحه', async () => {
  const EX = U(990020), R1 = U(990021);
  const t = base();
  t.experts = [{ id: EX, full_name: 'د. منى القحطاني', email: 'ex@example.sa', status: 'active' }];
  t.expert_requests = [{ id: R1, participant_id: P1, role: 'coach', status: 'offered', expert_id: EX, tried: [], expires_at: iso(36e5), updated_at: iso(-36e5) }];
  const w = installFake(t, { embed: (table, r, tables) => (table === 'expert_requests' ? { experts: tables.experts.find((e) => e.id === r.expert_id) || null } : null) });
  const EXP = await import('./experts.ts');
  const marks = () => t.audit_log.filter((a) => a.action === 'expert-request.reminded').length;
  const saved = CONFIG.cronSecret;
  (CONFIG as any).cronSecret = 'cron-test';
  try {
    await withMail(async () => {
      assertEquals((await withNet(() => EXP.sweepOffers({ secret: 'cron-test' }), { resendStatus: 400 }) as any).reminded, 0);
      assertEquals(marks(), 0);
      await withNet(async (calls) => {
        assertEquals((await EXP.sweepOffers({ secret: 'cron-test' }) as any).reminded, 1);
        assertEquals(marks(), 1);
        assertEquals((await EXP.sweepOffers({ secret: 'cron-test' }) as any).reminded, 0);
        assertEquals(resendCalls(calls).filter((c) => String(c.body.subject).startsWith('تذكير')).length, 1);
      });
    });
  } finally { (CONFIG as any).cronSecret = saved; w.restore(); }
});

// حارس: لا نداء sendMail بلا انتظار ولا waitUntil في دوال leaders-api. كل نداء إما منتظر (await) أو مُعاد (return وسهم) أو
// مسلَّم إلى mailLater، فلا يُقطع بريد بانتهاء الطلب قبل أن يُرسل أو يدخل الطابور
Deno.test('حارس: كل sendMail في leaders-api منتظر أو مُعاد أو عبر mailLater', async () => {
  const bare: string[] = [];
  for await (const f of Deno.readDir(new URL('.', import.meta.url))) {
    if (!f.isFile || !f.name.endsWith('.ts') || f.name.endsWith('_test.ts')) continue;
    const src = await Deno.readTextFile(new URL(f.name, import.meta.url));
    for (const m of src.matchAll(/(?<![\w.])sendMail\(/g)) {
      const before = src.slice(Math.max(0, m.index! - 40), m.index!).replace(/\s+/g, ' ');
      if (/(await|return|=>|mailLater\(|function|import \{[^}]*)\s*$/.test(before) || /\/\/[^\n]*$/.test(src.slice(src.lastIndexOf('\n', m.index!), m.index!))) continue;
      bare.push(`${f.name}:${src.slice(0, m.index!).split('\n').length}`);
    }
  }
  assertEquals(bare, []);
});
