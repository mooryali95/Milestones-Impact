// طابور البريد بلا ترك أعمى (ترحيل 20261116150000): ما لا موعد له ينتظر يومًا بعد يوم حتى يُرسل، والمؤرخ يُترك حين يمضي
// موعده، والإشعار قبل الجماعي، والتوقف عند الحصة، والممسَك ممسَك، والعمل قبل الترحيل، وسطر الترحيل اليومي مرة في اليوم.
// قاعدة في الذاكرة وشبكة محاكاة (_fake_db.ts)، ولا يخرج طلب حقيقي.
import './_test_env.ts';
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { hoursAgo, installFake, resendCalls, withNet } from './_fake_db.ts';
const { CONFIG, carryoverAlert, CARRYOVER_HOUR_RIYADH, drainMailQueue, enqueueMail, sendMail, stuckQueueAlert } = await import('./core.ts');
const core = await import('./core.ts');

type Row = Record<string, any>;
// الحصة تُعد بيوم المزوّد (00:00 UTC) وتفريغ المساء من 19:00 UTC: ساعة الملف تُثبَّت على الثامنة صباحًا UTC من اليوم
// (وتمضي معه)، فلا تتغير النتيجة بساعة التشغيل. inFlush وmailDayStart يقرآن Date.now
const realNow = Date.now;
const DAY = 864e5;
const morning = Math.floor(realNow() / DAY) * DAY + 8 * 36e5;
const offset = morning - realNow();
Date.now = () => realNow() + offset;
// تشغيل fn والساعة عند ms (ثم تعود إلى ساعة الملف)
async function at<T>(ms: number, fn: () => Promise<T>) {
  const saved = Date.now;
  const shift = ms - Date.now();
  Date.now = () => saved() + shift;
  try { return await fn(); } finally { Date.now = saved; }
}
const cap = 80;   // السقف الساري (LEADERS_MAIL_DAILY_CAP غير مضبوط)، ونصيب غير الرموز 40
// n رسالة غير رمز أُرسلت قبل h ساعة: تملأ نصيب الإشعارات في يوم المزوّد
const sentNonCode = (n: number, h: number) => Array.from({ length: n }, () => ({ id: crypto.randomUUID(), kind: 'notify', status: 'sent', source: 'leaders-api', created_at: hoursAgo(h) }));
const q = (id: string, o: Row = {}) => ({ id, kind: 'notify', to_email: `${id}@x.sa`, subject: `رسالة ${id}`, html: '<p>x</p>', ref: null, attempts: 0, last_error: null, sent_at: null, gave_up_at: null, reason: 'mail_share', expires_at: null, created_at: hoursAgo(1), ...o });

function withMail<T>(fn: () => Promise<T>) {
  const saved = { resendKey: CONFIG.resendKey, mailDailyCap: CONFIG.mailDailyCap, alertEmail: CONFIG.alertEmail };
  Object.assign(CONFIG, { resendKey: 're_test', mailDailyCap: cap, alertEmail: '' });
  return fn().finally(() => Object.assign(CONFIG, saved));
}
const state = (r: Row) => (r.sent_at ? 'sent' : r.gave_up_at ? `gave_up:${r.last_error}` : 'waiting');

Deno.test('الطابور: إشعار بلا موعد انتظر 72 ساعة لا يُترك، ويُرحَّل يومًا بعد يوم، ويخرج حين تتحرر الحصة', async () => {
  const tables: Record<string, Row[]> = { mail_queue: [q('a1', { created_at: hoursAgo(72) })], mail_events: sentNonCode(40, 2), audit_log: [] };
  const w = installFake(tables);
  try {
    await withMail(() => withNet(async (calls) => {
      // اليوم ممتلئ: لا إرسال ولا ترك، ويبقى منتظرًا
      assertEquals((await drainMailQueue()).sent, 0);
      assertEquals(state(tables.mail_queue[0]), 'waiting');
      assertEquals(resendCalls(calls).length, 0);
      // الغد: ما ملأ الحصة في يوم مزوّد مضى، فيخرج في التشغيلة التالية
      for (const e of tables.mail_events) e.created_at = hoursAgo(25);
      assertEquals((await drainMailQueue()).sent, 1);
      assertEquals(state(tables.mail_queue[0]), 'sent');
      assertEquals(resendCalls(calls).length, 1);
    }));
  } finally { w.restore(); }
});

Deno.test('تفريغ المساء: من 22:00 بالرياض يأخذ الطابور ما بقي من حصة اليوم إلا عشرة للرموز، والإرسال المباشر لا', async () => {
  const evening = morning + 12 * 36e5;   // 20:00 UTC، 23:00 بالرياض
  const tables: Record<string, Row[]> = { mail_queue: Array.from({ length: 35 }, (_, i) => q(`e${i}`, { created_at: hoursAgo(5 - i * 0.01) })), mail_events: sentNonCode(40, 2), audit_log: [] };
  const w = installFake(tables);
  try {
    await withMail(() => withNet(async (calls) => {
      // صباحًا: النصيب ممتلئ فلا شيء
      assertEquals((await drainMailQueue()).sent, 0);
      // مساءً: من 40 إلى 70، فيخرج ثلاثون ويبقى خمسة للغد
      const r: any = await at(evening, () => drainMailQueue());
      assertEquals([r.sent, r.pending], [30, 5]);
      assertEquals(resendCalls(calls).length, 30);
      // الإشعار المباشر في الساعة نفسها لا يمرر flush: يُحجب بالنصيب ويدخل الطابور
      await at(evening, () => sendMail('d@x.sa', 'إشعار', '<p>x</p>', [], { kind: 'notify' }).catch(() => null));
      assertEquals(resendCalls(calls).length, 30);
      // ورمز الدخول يجد العشرة الباقية
      await at(evening, () => sendMail('c@x.sa', 'رمز', '<p>x</p>', [], { kind: 'code' }));
      assertEquals(resendCalls(calls).length, 31);
    }));
  } finally { w.restore(); }
});

Deno.test('الطابور: المؤرخ الذي مضى موعده يُترك «فات أوانه»، والمؤرخ الذي لم يمض يخرج', async () => {
  const tables: Record<string, Row[]> = {
    mail_queue: [
      q('old', { kind: 'bulk', subject: 'جلستك التدريبية بعد ساعة', expires_at: hoursAgo(0.5), created_at: hoursAgo(2) }),
      q('ok', { kind: 'bulk', subject: 'جلستك التدريبية غدًا', expires_at: hoursAgo(-20), created_at: hoursAgo(3) }),
    ],
    mail_events: [], audit_log: [],
  };
  const w = installFake(tables);
  try {
    await withMail(() => withNet(async (calls) => {
      const r: any = await drainMailQueue();
      assertEquals([r.sent, r.expired], [1, 1]);
      assertEquals(tables.mail_queue.map((m) => [m.id, state(m)]), [['old', 'gave_up:stale'], ['ok', 'sent']]);
      assertEquals(resendCalls(calls).map((c) => c.body.subject), ['جلستك التدريبية غدًا']);
    }));
  } finally { w.restore(); }
});

Deno.test('الطابور: الإشعار الفردي قبل الجماعي ولو كان أحدث، ثم الأقدم', async () => {
  const tables: Record<string, Row[]> = {
    mail_queue: [q('bulk-old', { kind: 'bulk', created_at: hoursAgo(10) }), q('n-new', { created_at: hoursAgo(1) }), q('n-old', { created_at: hoursAgo(5) })],
    mail_events: sentNonCode(38, 2), audit_log: [],   // بقي مكانان
  };
  const w = installFake(tables);
  try {
    await withMail(() => withNet(async () => {
      assertEquals((await drainMailQueue()).sent, 2);
      assertEquals(Object.fromEntries(tables.mail_queue.map((m) => [m.id, state(m)])), { 'bulk-old': 'waiting', 'n-new': 'sent', 'n-old': 'sent' });
    }));
  } finally { w.restore(); }
});

Deno.test('الطابور: حجب الحصة يوقف التفريغ عند أول رسالة (النوعان حصة واحدة)، بلا محاولة تُعد ولا ترك', async () => {
  const tables: Record<string, Row[]> = { mail_queue: [q('n1'), q('n2'), q('b1', { kind: 'bulk' })], mail_events: sentNonCode(40, 1), audit_log: [] };
  const w = installFake(tables);
  try {
    await withMail(() => withNet(async () => {
      const r: any = await drainMailQueue();
      assertEquals([r.sent, r.pending], [0, 3]);
      // محاولة واحدة حُجبت وسُجّلت، والرسالة التي طولب بها عادت إلى الانتظار بلا محاولة تُعد.
      // المطالبة علامة في last_error لا sent_at (sent_at بعد تأكيد المزوّد وحده)، والإعادة ترفع العلامة
      assertEquals(w.writes.filter((x) => x.table === 'mail_events').length, 1);
      const qw = w.writes.filter((x) => x.table === 'mail_queue');
      assertEquals([qw.length, /^sending@\d{13}$/.test(qw[0].value.last_error), 'sent_at' in qw[0].value, qw[1].value], [2, true, false, { last_error: null }]);
      assertEquals(tables.mail_queue.map((m) => [m.attempts, m.sent_at]), [[0, null], [0, null], [0, null]]);
    }));
  } finally { w.restore(); }
});

Deno.test('الطابور: بريد 360 الممسَك يبقى ممسَكًا ولا يحجب ما بعده، ولا يُعد في سطر الترحيل', async () => {
  const tables: Record<string, Row[]> = { mail_queue: [q('held', { created_at: hoursAgo(9), reason: 'f360_off', kind: 'bulk' }), q('free', { created_at: hoursAgo(1) })], mail_events: [], audit_log: [] };
  const w = installFake(tables);
  try {
    await withMail(() => withNet(async () => {
      const r: any = await drainMailQueue(40, new Set(['held']));
      assertEquals([r.sent, r.held], [1, 1]);
      assertEquals(Object.fromEntries(tables.mail_queue.map((m) => [m.id, state(m)])), { held: 'waiting', free: 'sent' });
      assertEquals(tables.mail_queue[0].attempts, 0);
      assertEquals(await stuckQueueAlert(new Set(['held'])), { stuck: 0, alerted: 0 });
    }));
  } finally { w.restore(); }
});

Deno.test('الطابور قبل ترحيل الموعد: القراءة بلا expires_at، وقاعدة اليومين القديمة للإشعار كما كانت، والإدراج يعاد بلا العمود', async () => {
  const noCol = (_t: string, op: { kind: string; cols?: string; value?: any }) =>
    (op.kind === 'select' && op.cols?.includes('expires_at')) || (op.kind === 'insert' && op.value && 'expires_at' in op.value) ? { code: '42703', message: 'column mail_queue.expires_at does not exist' } : null;
  const tables: Record<string, Row[]> = { mail_queue: [q('a', { created_at: hoursAgo(80) }), q('n', { created_at: hoursAgo(5) }), q('c', { kind: 'bulk', created_at: hoursAgo(80) })], mail_events: [], audit_log: [] };
  const w = installFake(tables, { fail: (t, op) => (t === 'mail_queue' ? noCol(t, op) : null) });
  try {
    await withMail(() => withNet(async () => {
      // سلوك الإنتاج قبل الترحيل لا يتغير: الإشعار بعد يومين يُترك، والأحدث والجماعي يخرجان
      const r: any = await drainMailQueue();
      assertEquals([r.sent, r.expired], [2, 1]);
      assertEquals(Object.fromEntries(tables.mail_queue.map((m) => [m.id, state(m)])), { a: 'gave_up:stale', n: 'sent', c: 'sent' });
      assertEquals(await enqueueMail('b@x.sa', 'تذكير', '<p>x</p>', null, 'bulk', 'mail_share', hoursAgo(-5)), true);
      const row = tables.mail_queue.find((m) => m.to_email === 'b@x.sa')!;
      assertEquals([row.reason, 'expires_at' in row], ['mail_share', false]);
    }));
  } finally { w.restore(); }
});

Deno.test('sendMail: المؤرخ المحجوب يدخل الطابور بموعده، وqueue:false لا يدخله ويرمي، وforce يتجاوز حصة الإشعارات', async () => {
  const tables: Record<string, Row[]> = { mail_queue: [], mail_events: sentNonCode(40, 1), audit_log: [] };
  const w = installFake(tables);
  try {
    await withMail(() => withNet(async (calls) => {
      const at = hoursAgo(-6);
      await sendMail('r@x.sa', 'تذكير: تقديرك', '<p>x</p>', [], { kind: 'bulk', ref: 'rater:1', expiresAt: at });
      assertEquals(tables.mail_queue.map((m) => [m.to_email, m.kind, m.reason, m.expires_at]), [['r@x.sa', 'bulk', 'mail_share', at]]);
      let threw = false;
      await sendMail('gone@x.sa', 'نُفّذ', '<p>x</p>', [], { queue: false }).catch(() => { threw = true; });
      assertEquals([threw, tables.mail_queue.length], [true, 1]);
      await sendMail('gone@x.sa', 'نُفّذ', '<p>x</p>', [], { force: true, queue: false });
      assertEquals(resendCalls(calls).length, 1);
    }));
  } finally { w.restore(); }
});

Deno.test('سطر الترحيل اليومي: بعد الحادية عشرة مساءً بالرياض (بعد تفريغ المساء) مرة واحدة بعدد المنتظر بالحصة وموعد فراغه، وقبلها لا شيء', async () => {
  assertEquals(CARRYOVER_HOUR_RIYADH, 23);
  Deno.env.set('LEADERS_ALERT_WEBHOOK', 'https://hooks.example/alert');
  const day = Date.parse('2026-11-16T00:00:00Z');
  const evening = day + 20 * 36e5;   // 23:00 بالرياض
  const tables: Record<string, Row[]> = {
    mail_queue: [...Array.from({ length: 14 }, (_, i) => q(`ap${i}`, { created_at: new Date(day + 5 * 36e5).toISOString() })), q('held', { reason: 'f360_off' }), q('failed', { attempts: 2, reason: 'mail_share' })],
    mail_events: [], audit_log: [],
  };
  const w = installFake(tables);
  try {
    await withMail(() => withNet(async (calls) => {
      assertEquals(await carryoverAlert(new Set(), day + 10 * 36e5), { waiting: null, alerted: false });   // 13:00 بالرياض
      assertEquals(await carryoverAlert(new Set(), day + 19.5 * 36e5), { waiting: null, alerted: false });   // 22:30: تفريغ المساء لم ينته
      const r = await carryoverAlert(new Set(['held']), evening);
      assertEquals(r, { waiting: 14, alerted: true });
      const hook = calls.filter((c) => c.url.includes('hooks.example'));
      assertEquals(hook.length, 1);
      assertEquals([hook[0].body.kind, hook[0].body.detail.waiting], ['mail_queue_carryover', 14]);
      assertEquals(typeof hook[0].body.detail.expected_clear_day, 'string');
      // التشغيلة التالية في الليلة نفسها: مهلة النوع تكبحه
      assertEquals((await carryoverAlert(new Set(['held']), evening + 0.5 * 36e5)).alerted, false);
      assertEquals(calls.filter((c) => c.url.includes('hooks.example')).length, 1);
    }));
  } finally { w.restore(); Deno.env.delete('LEADERS_ALERT_WEBHOOK'); }
});

Deno.test('raiseAlert بمفتاح: طلبا حذف في عشر دقائق تنبيهان، والطلب نفسه مرة', async () => {
  Deno.env.set('LEADERS_ALERT_WEBHOOK', 'https://hooks.example/alert');
  const w = installFake({ audit_log: [] });
  try {
    await withNet(async (calls) => {
      assertEquals((await core.raiseAlert('erase_request', { request: 'r1' }, { key: 'r1' })).cooled, false);
      assertEquals((await core.raiseAlert('erase_request', { request: 'r2' }, { key: 'r2' })).cooled, false);
      assertEquals((await core.raiseAlert('erase_request', { request: 'r1' }, { key: 'r1' })).cooled, true);
      assertEquals(calls.filter((c) => c.url.includes('hooks.example')).length, 2);
      assertEquals(w.tables.audit_log.map((x) => x.entity_id), ['erase_request:r1', 'erase_request:r2']);
    });
  } finally { w.restore(); Deno.env.delete('LEADERS_ALERT_WEBHOOK'); }
});

Deno.test('المرسلون المؤرخون يمررون موعدهم، والمهمة الساعية تنبّه بالترحيل بعد التفريغ', async () => {
  const read = (f: string) => Deno.readTextFile(new URL(`./${f}`, import.meta.url));
  const [act, f360, exp, coord, index] = await Promise.all(['activities.ts', 'feedback360.ts', 'experts.ts', 'coordinator.ts', 'index.ts'].map(read));
  assertEquals(act.includes("{ category: 'sessions', kind: 'bulk', ref: s.id, expiresAt: s.starts_at }"), true);
  assertEquals(f360.includes('expiresAt: closes })'), true);
  assertEquals(f360.includes('expiresAt: c.closes_at })'), true);
  assertEquals(/\{ category: 'expert_work', [\s\S]{0,200}?, expiresAt: expires\.toISOString\(\) \}/.test(exp), true);
  assertEquals(/coordinator:\$\{c\.id\}`, recipient: \{ kind: 'coordinator', id: c\.id \}, expiresAt:/.test(coord), true);
  assertEquals(index.indexOf('drainMailQueue(40, hold, rewrite)') < index.indexOf('carryoverAlert(hold)'), true);
  // لا ترك بالعمر بعد اليوم
  assertEquals('QUEUE_STALE_HOURS' in core, false);
});

Deno.test('ترحيل 20261116150000: حاجب للنشر، ويحذف ما بقي لمحذوف، والإنقاذ للإشعار غير المؤرخ المتروك بقاعدة اليومين في الأسبوع الأخير وحده', async () => {
  const sql = await Deno.readTextFile(new URL('../../migrations/20261116150000_leaders_mail_queue_expiry.sql', import.meta.url));
  const rescue = sql.match(/update leaders\.mail_queue q set gave_up_at = null, last_error = null[\s\S]*?;/)?.[0] || '';
  for (const c of ["q.sent_at is null", "q.last_error = 'stale'", "q.kind = 'notify'", 'q.expires_at is null', "q.gave_up_at >= now() - interval '7 days'",
    "not like 'طلب خدمة:%'", "not like 'اتصال فوري:%'", "'دخول جديد إلى حسابك'", "'أُضيف مفتاح مرور إلى حسابك'", "'مسارك المعتمد بانتظارك'", "'دفعك لم يكتمل'",
    'exists (select 1 from leaders.participants p', 'exists (select 1 from leaders.raters r']) assertEquals([c, rescue.includes(c)], [c, true]);
  // ما بقي لمشارك أو مقيّم لم يعد موجودًا يُحذف قبل الإنقاذ
  const purge = sql.match(/delete from leaders\.mail_queue q[\s\S]*?;/)?.[0] || '';
  assertEquals([purge.includes("q.ref like 'participant:%' and not exists"), purge.includes("q.ref like 'rater:%' and not exists"), sql.indexOf(purge) < sql.indexOf(rescue)], [true, true, true]);
  assertEquals(sql.includes('add column if not exists expires_at timestamptz'), true);
  assertEquals(/^--\s*deploy-gate:/m.test(sql.split('\n').slice(0, 15).join('\n')), false);
});

Deno.test('الإشعار الذي لا معنى له متأخرًا يحمل موعده: الاتصال الفوري، والتنبيه الأمني، وتذكير الدفع', async () => {
  const read = (f: string) => Deno.readTextFile(new URL(`./${f}`, import.meta.url));
  const [act, pay, part, pk] = await Promise.all(['activities.ts', 'payments.ts', 'participant.ts', 'passkeys.ts'].map(read));
  assertEquals(/اتصال فوري[\s\S]{0,600}expiresAt: new Date\(now\.getTime\(\)/.test(act), true);
  assertEquals((pay.match(/expiresAt: expiresIn\(24\)/g) || []).length, 2);
  assertEquals(part.includes("newDeviceMail(p.full_name, deviceOf(ctx.ua), when), [], { category: 'essential', expiresAt: expiresIn(24) })"), true);
  assertEquals(pk.includes("[], { category: 'essential', expiresAt: expiresIn(24) })"), true);
});

Deno.test('المطالبة قبل الإرسال: ما أرسله المدير بعد قراءة الدفعة لا يرسله التفريغ ثانية، والمطالبة الثانية تُرفض', async () => {
  const tables: Record<string, Row[]> = { mail_queue: [q('x', { created_at: hoursAgo(3) }), q('y', { created_at: hoursAgo(2) })], mail_events: [], audit_log: [] };
  const w = installFake(tables);
  const fakeFrom = (core.db as any).from;
  // المدير يضغط «أرسل الآن» على x بعد أن قرأ التفريغ دفعته
  let read = false;
  (core.db as any).from = (t: string) => {
    const b = fakeFrom(t);
    if (t !== 'mail_queue' || read) return b;
    const then = b.then;
    b.then = (ok: any, bad: any) => then((r: any) => { if (Array.isArray(r?.data) && r.data.some((m: Row) => 'html' in m)) { read = true; tables.mail_queue[0].sent_at = new Date().toISOString(); } return ok(r); }, bad);
    return b;
  };
  try {
    await withMail(() => withNet(async (calls) => {
      assertEquals((await drainMailQueue()).sent, 1);
      assertEquals(resendCalls(calls).map((c) => c.body.subject), ['رسالة y']);
      assertEquals([await core.claimQueued('y'), await core.claimQueued('x')], [false, false]);
    }));
  } finally { w.restore(); }
});

Deno.test('المطالبة: تعذّر الإرسال يعيد الرسالة إلى الانتظار بمحاولتها', async () => {
  const tables: Record<string, Row[]> = { mail_queue: [q('f')], mail_events: [], audit_log: [] };
  const w = installFake(tables);
  try {
    await withMail(() => withNet(async () => {
      await drainMailQueue();
      assertEquals([tables.mail_queue[0].sent_at, tables.mail_queue[0].attempts, state(tables.mail_queue[0])], [null, 1, 'waiting']);
      assertEquals(await core.claimQueued('f'), true);
    }, { resendStatus: 500 }));
  } finally { w.restore(); }
});

// انقطاع التشغيلة بعد المطالبة وقبل تأكيد المزوّد (انتهاء مهلة الدالة أو سقوطها): كانت المطالبة تكتب sent_at فتبدو الرسالة
// مرسلة ولم تخرج، ولا يعيدها شيء. الآن sent_at لا يُكتب إلا بعد التأكيد، والمطالبة علامة مؤقتة تمنع المسار الثاني ما دامت
// حية، وتُستعاد بعد QUEUE_CLAIM_MINUTES بمفتاح منع التكرار نفسه (معرّف الرسالة)، فلا تضيع ولا تخرج مرتين
Deno.test('المطالبة: تشغيلة انقطعت بعد المطالبة تترك الرسالة منتظرة، ولا يرسلها مسار ثان ما دامت المطالبة حية، وتُعاد بعد مهلتها', async () => {
  const tables: Record<string, Row[]> = { mail_queue: [q('i', { last_error: 'mail_failed', attempts: 1 })], mail_events: [], audit_log: [] };
  const w = installFake(tables);
  try {
    await withMail(() => withNet(async (calls) => {
      // التشغيلة الأولى طالبت بها (بسبب تعذّرها كما قرأته الدفعة) ثم انقطعت قبل أن ترسل
      assertEquals(await core.claimQueued('i', 'mail_failed'), true);
      assertEquals([tables.mail_queue[0].sent_at, state(tables.mail_queue[0])], [null, 'waiting']);
      // مسار ثان (التفريغ التالي أو «أرسل الآن») والمطالبة حية: لا يأخذها
      assertEquals(await core.claimQueued('i'), false);
      assertEquals((await drainMailQueue()).sent, 0);
      assertEquals(resendCalls(calls).length, 0);
      // بعد المهلة: تُستعاد وتخرج مرة واحدة، ويعود سبب تعذّرها السابق كما كان
      const later = Date.now() + ((core as any).QUEUE_CLAIM_MINUTES + 1) * 6e4;
      assertEquals((await at(later, () => drainMailQueue())).sent, 1);
      assertEquals(resendCalls(calls).length, 1);
      assertEquals([state(tables.mail_queue[0]), tables.mail_queue[0].last_error, tables.mail_queue[0].attempts], ['sent', 'mail_failed', 1]);
      assertEquals((await at(later, () => drainMailQueue())).sent, 0);
    }));
  } finally { w.restore(); }
});

Deno.test('المطالبة: sent_at لا يُكتب إلا بعد تأكيد المزوّد، وتعذّر كتابته بعد الإرسال يترك المطالبة لتُستعاد بالمفتاح نفسه', async () => {
  const tables: Record<string, Row[]> = { mail_queue: [q('k')], mail_events: [], audit_log: [] };
  const w = installFake(tables);
  const fakeFrom = (core.db as any).from;
  // كل كتابة لـsent_at تُسجَّل مع عدد نداءات المزوّد عندها، والأولى تُقطع (سقوط الدالة بعد قبول المزوّد)
  const marks: number[] = [];
  let netCalls: { url: string; body: any }[] = [];
  let cut = true;
  (core.db as any).from = (t: string) => {
    const b = fakeFrom(t);
    if (t !== 'mail_queue') return b;
    const upd = b.update;
    b.update = (v: Row) => {
      if (v && v.sent_at) { marks.push(resendCalls(netCalls).length); if (cut) { cut = false; throw new Error('interrupted'); } }
      return upd(v);
    };
    return b;
  };
  try {
    await withMail(() => withNet(async (calls) => {
      netCalls = calls;
      await drainMailQueue().catch(() => null);
      assertEquals([marks, tables.mail_queue[0].sent_at], [[1], null]);
      const later = Date.now() + ((core as any).QUEUE_CLAIM_MINUTES + 1) * 6e4;
      assertEquals((await at(later, () => drainMailQueue())).sent, 1);
      assertEquals([marks, state(tables.mail_queue[0]), tables.mail_queue[0].last_error], [[1, 2], 'sent', null]);
    }));
  } finally { w.restore(); }
});

// إلغاء المدير (queueCancel) أو ترك الجلسة المستبدلة (dropQueued) والرسالة تُرسل: المطالبة لا تكتب sent_at، فيصل الإلغاء إلى
// الصف أثناء نداء المزوّد. إن تعذّر الإرسال بعدها فالإعادة إلى الانتظار لا تمحو سبب الترك ولا تجعله «تُركت بعد المحاولات»
Deno.test('المطالبة: ما أُلغي أو استُبدل أثناء إرساله ثم تعذّر يبقى بسببه، لا متروكًا بسبب التعذّر', async () => {
  for (const why of ['cancelled', 'superseded']) {
    const tables: Record<string, Row[]> = { mail_queue: [q('c')], mail_events: [], audit_log: [] };
    const w = installFake(tables);
    try {
      await withMail(() => withNet(async () => {
        const net = globalThis.fetch;
        globalThis.fetch = ((url: string | URL, init?: RequestInit) => {
          if (String(url).includes('resend.com')) Object.assign(tables.mail_queue[0], { gave_up_at: new Date().toISOString(), last_error: why });
          return net(url, init);
        }) as typeof fetch;
        await drainMailQueue();
        assertEquals([state(tables.mail_queue[0]), tables.mail_queue[0].attempts], [`gave_up:${why}`, 0]);
      }, { resendStatus: 500 }));
    } finally { w.restore(); }
  }
});

// ── مرفق صغير في الطابور (ترحيل 20261120100000): دعوة الورشة وإشعار تغيير موعدها يحملان دعوة تقويم ──
const ICS = { filename: 'session.ics', content: btoa('BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n'), content_type: 'text/calendar; charset=utf-8; method=PUBLISH' };

Deno.test('sendMail: الرسالة ذات دعوة التقويم تدخل الطابور بمرفقها عند امتلاء الحصة، وتخرج به حين تتسع', async () => {
  const tables: Record<string, Row[]> = { mail_queue: [], mail_events: sentNonCode(40, 1), audit_log: [] };
  const w = installFake(tables);
  try {
    await withMail(() => withNet(async (calls) => {
      const starts = hoursAgo(-48);
      await sendMail('m@x.sa', 'تغيّر موعد الورشة', '<p>x</p>', [ICS], { kind: 'bulk', ref: 's1', expiresAt: starts });
      assertEquals(resendCalls(calls).length, 0);
      assertEquals(tables.mail_queue.map((m) => [m.to_email, m.reason, m.expires_at, m.attachments?.[0]?.filename]), [['m@x.sa', 'mail_share', starts, 'session.ics']]);
      // الغد: الحصة اتسعت، فتخرج الرسالة ومعها دعوة التقويم نفسها
      for (const e of tables.mail_events) e.created_at = hoursAgo(25);
      assertEquals((await drainMailQueue()).sent, 1);
      const sent = resendCalls(calls);
      assertEquals(sent.length, 1);
      const body = typeof sent[0].body === 'string' ? JSON.parse(sent[0].body) : sent[0].body;
      assertEquals(body?.attachments?.[0]?.filename, 'session.ics');
    }));
  } finally { w.restore(); }
});

Deno.test('sendMail: مرفق أكبر من الحد لا يدخل الطابور ويُبلَّغ المرسل، والرسالة لا تُحفظ بلا مرفقها', async () => {
  const tables: Record<string, Row[]> = { mail_queue: [], mail_events: sentNonCode(40, 1), audit_log: [] };
  const w = installFake(tables);
  try {
    await withMail(() => withNet(async () => {
      const big = { filename: 'big.pdf', content: 'x'.repeat(core.QUEUE_ATTACH_MAX + 1) };
      let code = '';
      await sendMail('m@x.sa', 'ملف', '<p>x</p>', [big], { kind: 'bulk' }).catch((e) => { code = (e as any).code; });
      assertEquals([code, tables.mail_queue.length], ['mail_cap', 0]);
      assertEquals(core.queueableAttachments([ICS]), true);
      assertEquals(core.queueableAttachments([big]), false);
      assertEquals(core.queueableAttachments([]), true);
    }));
  } finally { w.restore(); }
});

// «رحلة البريد» (20261204160100): نوع الرسالة يُصنَّف في sendMail قبل الطابور ويُحفظ معها، فتُعدّ بنوعها حين تخرج لاحقًا.
// وقبل الترحيل يُعاد الإدراج بلا العمود، ويُستنتج النوع عند الإرسال كما كان
Deno.test('الطابور يحفظ نوع الرسالة فتُعدّ بنوعها حين تخرج، وقبل الترحيل يُدرج بلاه', async () => {
  for (const noType of [false, true]) {
    const tables: Record<string, Row[]> = { mail_queue: [], mail_events: sentNonCode(40, 2), audit_log: [], participant_mail_prefs: [], participant_notifications: [], app_settings: [] };
    const w = installFake(tables, { fail: (t, op) => (noType && t === 'mail_queue' && op.kind === 'insert' && op.value?.mail_type ? { code: 'PGRST204', message: "Could not find the 'mail_type' column" } : null) });
    try {
      await withMail(() => withNet(async (calls) => {
        assertEquals(await sendMail('a@x.sa', 'وصلنا دفعك', '<p>x</p>', [], { category: 'essential', ref: 'participant:p1' }), 'queued');
        assertEquals(tables.mail_queue.map((m) => m.mail_type ?? null), [noType ? null : 'payment'], `noType=${noType}`);
        for (const e of tables.mail_events) e.created_at = hoursAgo(25);
        assertEquals((await drainMailQueue()).sent, 1);
        assertEquals(resendCalls(calls).length, 1);
        const out = tables.mail_events.filter((e) => e.status === 'sent' && e.created_at > hoursAgo(1));
        assertEquals(out.map((e) => e.mail_type ?? null), [noType ? null : 'payment'], `noType=${noType}`);
      }));
    } finally { w.restore(); }
  }
});
