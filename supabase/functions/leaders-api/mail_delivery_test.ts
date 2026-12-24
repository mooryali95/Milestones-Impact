// تسليم البريد (تصور التنبيهات، المرحلة ج): المرتد يتوقف بريده ويبقى إشعاره، والسقف اليومي، والمهلة الساعية، وإعادة المحاولة
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
const { CONFIG, mailsIdle, sendMail } = await import('./core.ts');
const { installFake } = await import('./_fake_db.ts');
const MD = await import('./mail-delivery.ts');
const { cappedCount, capApplies, stoppedBy, storedDelivery } = await import('./mail-delivery.js');
const { CONTACT_AR, messagedAr } = await import('./contact.js');
const BC = await import('./broadcast.ts');
const ST = await import('./settings.ts');
const { addressHash } = await import('../_shared/mail.ts');

type Row = Record<string, any>;
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ADMIN = { email: 'boss@x.test', role: 'admin', method: 'passkey' } as any;
const TO = 'p1@company.test';
const ago = (h: number) => new Date(Date.now() - h * 36e5).toISOString();
const person = (n: number): Row => ({ id: id(n), full_name: `شخص ${n}`, email: `p${n}@company.test`, status: 'active', is_demo: false, is_test: false, merged_into: null });
let seq = 0;
const event = async (to: string, x: Row = {}): Promise<Row> => ({ id: ++seq, created_at: ago(1), kind: 'notify', source: 'leaders-api', status: 'sent', resend_id: `re_${seq}`, to_hash: await addressHash(to), to_domain: 'company.test', subject: 'رسالة', ref: null, mail_type: 'journey-other', delivery: null, delivery_at: null, delivery_cleared_at: null, ...x });

async function world(fn: (t: Record<string, Row[]>, mails: Row[], last: Record<string, unknown>) => Promise<void>, seed: Record<string, Row[]> = {}, opts: Row = {}) {
  const t: Record<string, Row[]> = { participants: [person(1), person(2)], experts: [], participant_mail_prefs: [], participant_notifications: [], admin_broadcasts: [], admin_broadcast_recipients: [], audit_log: [], mail_events: [], mail_queue: [], app_settings: [], ...seed };
  installFake(t, opts);
  const real = { fetch: globalThis.fetch, key: CONFIG.resendKey, cap: CONFIG.mailDailyCap };
  const mails: Row[] = []; const last: Record<string, unknown> = {};
  Object.assign(CONFIG, { resendKey: 're_test', mailDailyCap: 100 });
  globalThis.fetch = (async (u: string | URL, i?: RequestInit) => {
    const got = String(u).match(/resend\.com\/emails\/(.+)$/);
    if (got) { const v = last[got[1]]; return typeof v === 'number' ? new Response('{}', { status: v }) : new Response(JSON.stringify({ last_event: v })); }
    if (String(u).includes('resend.com')) { mails.push(JSON.parse(String(i?.body))); return new Response('{"id":"re_new"}'); }
    return new Response('ok');
  }) as typeof fetch;
  ST.resetSettingsCache();
  try { await fn(t, mails, last); } finally {
    await mailsIdle(); globalThis.fetch = real.fetch; Object.assign(CONFIG, { resendKey: real.key, mailDailyCap: real.cap }); ST.resetSettingsCache();
  }
}
const journey = (subject = 'تحديث', x: Row = {}) => sendMail(TO, subject, '<p>نص</p>', [], { category: 'journey', ref: `participant:${id(1)}`, ...x });

Deno.test('القواعد: الفتح لا يُحفظ، والحكم لآخر رسالة حُسمت، وما لا يشمله السقف لا يُحسب', () => {
  assertEquals(['opened', 'clicked', 'bounced', undefined].map((x) => storedDelivery(x)), ['delivered', 'delivered', 'bounced', null]);
  const e = (h: number, delivery: string | null, c: string | null = null) => ({ created_at: ago(h), delivery, delivery_cleared_at: c });
  assert(stoppedBy([e(2, 'delivered'), e(1, 'bounced')]));
  assert(stoppedBy([e(2, 'bounced'), e(1, null)]));
  assertEquals([stoppedBy([e(2, 'bounced'), e(1, 'delivered')]), stoppedBy([e(1, 'bounced', ago(0))]), stoppedBy([e(1, 'delivery_delayed')]), stoppedBy([])], [null, null, null, null]);
  assertEquals([capApplies({ mailType: 'reminders' }), capApplies({ mailType: 'closing' }), capApplies({ mailType: 'reminders', expiresAt: 'x' }), capApplies({ mailType: 'x', attachments: [1] })], [true, false, false, false]);
  assertEquals(cappedCount([{ mail_type: 'payment' }, { mail_type: 'reminders' }], [{ expires_at: 'x' }, { expires_at: null }]), 2);
});

Deno.test('المرتد: يتوقف بريده ويبقى إشعاره، ورسالة الحساب والرمز لا يتوقفان، وعنوان جديد لا يتأثر', async () => {
  const bad = await event(TO, { delivery: 'bounced' });
  await world(async (t, mails) => {
    assertEquals(await journey(), 'bounced');
    assertEquals([mails.length, t.participant_notifications.length, t.participant_notifications[0].emailed], [0, 1, false]);
    await sendMail(TO, 'وصلنا دفعك', '<p>x</p>', [], { category: 'essential' });
    await sendMail(TO, 'رمزك', '<p>x</p>', [], { kind: 'code' });
    assertEquals(mails.length, 2);
    t.participants[0].email = 'new@company.test';
    assertEquals(await sendMail('new@company.test', 'تحديث آخر', '<p>x</p>', [], { category: 'journey' }), undefined);
    assertEquals(mails.length, 3);
  }, { mail_events: [bad] });
});

Deno.test('إن تعذّر حفظ الإشعار لا يُوقف البريد فتضيع الرسالة', async () => {
  const bad = await event(TO, { delivery: 'bounced' });
  await world(async (_t, mails) => { assertEquals([await journey(), mails.length], [undefined, 1]); },
    { mail_events: [bad] }, { fail: (table: string, op: Row) => (table === 'participant_notifications' && op.kind === 'insert' ? { message: 'x' } : null) });
});

Deno.test('السقف: الثالثة في اليوم في المنصة وحدها، والجلسة والشهادة والدفع تخرج، وما ضبطته الإدارة يسري', async () => {
  await world(async (t, mails) => {
    assertEquals([await journey('أ'), await journey('ب'), await journey('ج')], [undefined, undefined, 'capped']);
    assertEquals([mails.length, t.participant_notifications.length], [2, 3]);
    await sendMail(TO, 'جلستك غدًا', '<p>x</p>', [], { category: 'sessions' });
    await journey('صدرت شهادتك');
    await journey('تذكير مؤرخ', { expiresAt: new Date(Date.now() + 36e5).toISOString() });
    assertEquals(mails.length, 5);
  });
  assertEquals([messagedAr('capped').includes('حد رسائله'), messagedAr('bounced').includes('لا يستقبل'), messagedAr(undefined)], [true, true, CONTACT_AR.sent]);
  await world(async (_t, mails) => { assertEquals([await journey('أ'), await journey('ب'), mails.length], [undefined, 'capped', 1]); }, { app_settings: [{ key: 'participant_alerts', value: { day_max: 1 } }] });
});

Deno.test('المهمة الساعية: تكتب الحالة وتعيد قراءة ما لم يُحسم، وتقف عند حد المزوّد أو مفتاح لا يقرأ', async () => {
  const seed = async () => ({ mail_events: [await event(TO, { resend_id: 'a' }), await event(TO, { resend_id: 'b', delivery: 'delivery_delayed', delivery_at: ago(1) }), await event(TO, { resend_id: 'c', delivery: 'delivered' }), await event(TO, { resend_id: 'd', created_at: ago(100) })] });
  await world(async (t, _m, last) => {
    Object.assign(last, { a: 'opened', b: 'bounced', c: 'bounced', d: 'bounced' });
    assertEquals(await MD.deliverySweep({ gap: 0 }), { checked: 2, bounced: 1 });
    assertEquals(t.mail_events.map((e) => e.delivery), ['delivered', 'bounced', 'delivered', null]);
  }, await seed());
  await world(async (t, _m, last) => {
    Object.assign(last, { a: 401 });
    assertEquals((await MD.deliverySweep({ gap: 0 }) as Row).unreadable, true);
    last.a = 429; assertEquals((await MD.deliverySweep({ gap: 0 })).checked, 0);
    assertEquals(t.mail_events[0].delivery_at, null);
  }, await seed());
});

Deno.test('القائمة و«أعد المحاولة»: الاسم لمن يكتب وحده، وبعدها يخرج البريد، والأثر يُسجَّل بلا عنوان', async () => {
  await world(async (t, mails) => {
    const v = await MD.bouncedView(true);
    assertEquals([v.items.length, v.items[0].who?.name, v.items[0].who?.email], [1, 'شخص 1', TO]);
    assert(!JSON.stringify(await MD.bouncedView(false)).includes('p1@'));
    await assertRejects(() => MD.retryBounced({ ...ADMIN, role: 'viewer' }, { id: v.items[0].id }));
    await MD.retryBounced(ADMIN, { id: v.items[0].id });
    assertEquals([(await MD.bouncedView(true)).items.length, await journey(), mails.length], [0, undefined, 1]);
    const log = t.audit_log.find((r) => r.action === 'mail.bounce-retry');
    assert(log && !JSON.stringify(log).includes('@company.test'));
  }, { mail_events: [await event(TO, { delivery: 'delivered', created_at: ago(5) }), await event(TO, { delivery: 'bounced' }), await event('p2@company.test', { delivery: 'bounced', created_at: ago(5) }), await event('p2@company.test', { delivery: 'delivered' })], app_settings: [{ key: 'participant_alerts', value: { day_max: 10 } }] });
});

Deno.test('سجل التنبيه: المرتد في المنصة وحدها ولو كان «البريد وحده»، وحالة تسليم من خرج بريده', async () => {
  await world(async (t, mails) => {
    const draft = { audience: { kind: 'people', ids: [id(1), id(2)] }, channel: 'email', title: 'تنبيه', body: 'نص', target: null, request_id: id(500) };
    const pv = await BC.preview(ADMIN, draft) as Row;
    assertEquals([pv.count, pv.bounced, pv.mails], [2, 1, 1]);
    await BC.send(ADMIN, { ...draft, expect: 2 }); await mailsIdle();
    assertEquals([mails.length, t.participant_notifications.length], [1, 1]);
    for (const e of t.mail_events) if (e.mail_type === 'broadcast') Object.assign(e, { delivery: 'delivered', created_at: e.created_at || new Date().toISOString() });
    const x = (await BC.log(ADMIN, { id: t.admin_broadcasts[0].id }) as Row).items[0];
    assertEquals([x.tally.sent, x.tally.bounced, x.delivery], [1, 1, { delivered: 1 }]);
    assertEquals(x.people.map((p: Row) => p.delivery?.[1] ?? null).sort(), [null, 'ok'].sort());
  }, { mail_events: [await event(TO, { delivery: 'bounced' })] });
});

Deno.test('قبل الترحيل: البريد كما كان، والقائمة تقول إنها تنتظر، و«capped» يُكتب «في المنصة»', async () => {
  const fail = (table: string, op: Row) => (table === 'mail_events' && /delivery/.test(String(op.cols)) ? { code: '42703', message: 'no column' }
    : table === 'admin_broadcast_recipients' && op.value?.result === 'capped' ? { code: '23514', message: 'check' } : null);
  await world(async (t, mails) => {
    assertEquals([await journey('أ'), (await MD.bouncedView(true)).ready, (await MD.deliverySweep({ gap: 0 }) as Row).deferred], [undefined, false, true]);
    await journey('ب');
    await BC.send(ADMIN, { audience: { kind: 'people', ids: [id(1)] }, channel: 'both', title: 'ت', body: 'ن', target: null, request_id: id(501), expect: 1 }); await mailsIdle();
    assertEquals([mails.length, t.admin_broadcast_recipients[0].result, !!t.admin_broadcasts[0].finished_at], [2, 'platform', true]);
  }, {}, { fail });
});

Deno.test('مركز البريد بمفتاح للإرسال وحده: الحالة من السجل، وحال التفعيل ورابطه بلا سر', async () => {
  const MC = await import('./mail-center.ts');
  const KEY = 'LEADERS_RESEND_WEBHOOK_SECRET', at = ago(0);
  await world(async (_t, _m, last) => {
    Object.assign(last, { x: 401, y: 401 });
    const off = await MC.trace(ADMIN, { email: TO }) as Row;
    assertEquals([off.delivery_readable, off.events.map((e: Row) => e.delivery?.event ?? null)], [false, ['bounced', null]]);
    assert(off.diagnosis.title.includes('ارتدّت') && !('to_hash' in off.events[0]) && !('stored' in off.events[0]));
    assertEquals((await MC.center(ADMIN) as Row).delivery.hook, false);
    Deno.env.set(KEY, 'whsec_c2VjcmV0');
    try {
      assertEquals((await MC.trace(ADMIN, { email: TO }) as Row).delivery_readable, true);
      const d = (await MC.center(ADMIN) as Row).delivery;
      assertEquals([d.hook, d.last_at, d.url.endsWith('/functions/v1/leaders-hooks?p=resend'), d.events.includes('email.bounced')], [true, at, true, true]);
      assert(!JSON.stringify(d).includes('c2VjcmV0'));
    } finally { Deno.env.delete(KEY); }
  }, { mail_events: [await event(TO, { resend_id: 'x', delivery: 'bounced', delivery_at: at }), await event(TO, { resend_id: 'y', created_at: ago(2) })], org_coordinators: [] });
});
