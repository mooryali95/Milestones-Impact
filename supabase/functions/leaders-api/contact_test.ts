// التواصل من ملف المشارك (المرحلة 3، H13/H11): النطاق والحد والتسجيل، واقتراح الجلسة بعد قبول الطلب
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
const { installFake } = await import('./_fake_db.ts');
const CT: any = await import('./contact.ts');
const L: any = await import('./contact.js');
const { CONFIG } = await import('./core.ts');
const { resetSettingsCache } = await import('./settings.ts');
async function withMail<T>(fn: (mail: { to: string; subject: string; html: string }[]) => Promise<T>) {
  const real = globalThis.fetch, saved = CONFIG.resendKey;
  const mail: { to: string; subject: string; html: string }[] = [];
  CONFIG.resendKey = 're_key';
  (await import('./settings.ts')).resetSettingsCache();
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    if (String(url).includes('resend.com')) { const b = JSON.parse(String(init?.body)); mail.push({ to: b.to[0], subject: b.subject, html: b.html }); return new Response(JSON.stringify({ id: `re_${mail.length}` })); }
    return new Response('ok');
  }) as typeof fetch;
  try { return await fn(mail); } finally { globalThis.fetch = real; CONFIG.resendKey = saved; }
}

const P = '00000000-0000-0000-0000-000000000001', Q = '00000000-0000-0000-0000-000000000002';
const X = '20000000-0000-0000-0000-000000000001', R = '30000000-0000-0000-0000-000000000001';
const e = { id: X, email: 'x@example.com', full_name: 'خبير تجريبي', status: 'active', roles: ['coach'] };
function world() {
  return {
    participants: [{ id: P, full_name: 'مشارك أول', email: 'p@example.com' }, { id: Q, full_name: 'غيره', email: 'q@example.com' }],
    expert_requests: [{ id: R, participant_id: P, expert_id: X, role: 'coach', status: 'accepted' }],
    cohorts: [], enrollments: [], audit_log: [], mail_queue: [], mail_log: [],
    // سقف الشخص اليومي واسع هنا: المقصود حد التواصل نفسه
    app_settings: [{ key: 'participant_alerts', value: { day_max: 10 } }],
  };
}

Deno.test('H13: راسله لمن في نطاقه وحده، ويُسجل النص، ويقف عند الحد اليومي', () => withMail(async (mail) => {
  const w: any = world();
  const t: any = installFake(w);
  const tables = t?.tables || w;
  await assertRejects(() => CT.message(e, { participant_id: Q, text: 'رسالة كافية الطول' }));
  await assertRejects(() => CT.message(e, { participant_id: P, text: 'قصير' }));
  for (let i = 0; i < L.CONTACT_LIMITS.message; i++) assert((await CT.message(e, { participant_id: P, text: 'رسالة كافية الطول' })).success);
  const rows = tables.audit_log.filter((a: any) => a.action === L.CONTACT_ACTIONS.message);
  assertEquals(rows.length, L.CONTACT_LIMITS.message);
  assertEquals(rows[0].after.text, undefined); // نص المراسلة لا يُحفظ في السجل
  assertEquals(rows[0].after.chars, 'رسالة كافية الطول'.length);
  await assertRejects(() => CT.message(e, { participant_id: P, text: 'رسالة كافية الطول' }), Error, 'حد');
  assertEquals(mail.length, L.CONTACT_LIMITS.message);
  assertEquals(mail[0].to, 'p@example.com');
}));

Deno.test('H11: اقتراح الجلسة بموعد أو رابط، مربوطًا بالطلب في التدقيق', () => withMail(async (mail) => {
  const w: any = world();
  const t: any = installFake(w);
  const tables = t?.tables || w;
  await assertRejects(() => CT.proposeSession(e, { participant_id: P }));
  await assertRejects(() => CT.proposeSession(e, { participant_id: P, link: 'http://x.example.com' }));
  const when = new Date(Date.now() + 3 * 86400e3).toISOString();
  assert((await CT.proposeSession(e, { participant_id: P, starts_at: when, request_id: R })).success);
  const a = tables.audit_log.find((x: any) => x.action === L.CONTACT_ACTIONS.session);
  assertEquals(a.after.request_id, R);
  assertEquals(a.after.starts_at, when);
  assert(mail[0].html.includes('بتوقيت الرياض'));
  assert((await CT.proposeSession(e, { participant_id: P, link: 'https://cal.example.com/me' })).success);
  assert(mail[1].html.includes('cal.example.com'), 'نطاق رابط الحجز ظاهر نصًا');
}));

Deno.test('H13: حجب وسائل التواصل بإعداد البرنامج يمنع التواصل من المنصة (403)', () => withMail(async (mail) => {
  const w: any = world();
  w.app_settings = [{ key: 'visibility', value: { asg_contact: false } }];
  installFake(w);
  resetSettingsCache();
  try {
    const err: any = await assertRejects(() => CT.message(e, { participant_id: P, text: 'رسالة كافية الطول' }));
    assertEquals(err.status, 403);
    await assertRejects(() => CT.proposeSession(e, { participant_id: P, link: 'https://cal.example.com/me' }));
    await assertRejects(() => CT.remind(e, { participant_id: P }));
    assertEquals(mail.length, 0);
  } finally { resetSettingsCache(); }
}));

// سجل التدقيق كما في الإنتاج: كل تعديل أو حذف فيه مرفوض
const frozen = (w: any) => { const f: any = installFake(w, { fail: (table: string, op: any) => (table === 'audit_log' && ['update', 'delete'].includes(op.kind) ? { code: '42501', message: 'frozen' } : null) }); resetSettingsCache(); return f?.tables || w; };
const send = () => CT.message(e, { participant_id: P, text: 'رسالة كافية الطول' });
const book = () => CT.proposeSession(e, { participant_id: P, link: 'https://cal.example.com/me' });

Deno.test('الحد الصارم: ما تعذّر إرساله يُلغى بسطر ثانٍ والسجل لا يُحذف منه، ولا يُحسب من الحد', async () => {
  for (const [kind, go] of [['message', send], ['session', book]] as const) {
    const t = frozen(world());
    const of = (a: string) => t.audit_log.filter((x: any) => x.action === a);
    const real = globalThis.fetch, saved = CONFIG.resendKey, err = console.error;
    CONFIG.resendKey = 're_key'; console.error = () => {};
    globalThis.fetch = (async () => new Response('{}', { status: 422 })) as typeof fetch;
    try { for (let i = 0; i < L.CONTACT_LIMITS[kind] + 1; i++) assertEquals((await assertRejects(go) as any).code, 'mail_failed'); }
    finally { globalThis.fetch = real; CONFIG.resendKey = saved; console.error = err; }
    const rows = of(L.CONTACT_ACTIONS[kind]), gone = of(L.CONTACT_FAILED_ACTIONS[kind]);
    assertEquals([rows.length, gone.length], [L.CONTACT_LIMITS[kind] + 1, L.CONTACT_LIMITS[kind] + 1]);
    assertEquals(gone.map((x: any) => x.after.claim).sort(), rows.map((x: any) => String(x.id)).sort());
    // بعد الأعطال يبقى الحد كاملًا لما يُرسل فعلًا
    await withMail(async (mail) => {
      for (let i = 0; i < L.CONTACT_LIMITS[kind]; i++) assert((await go()).success);
      assertEquals((await assertRejects(go) as any).code, 'limited');
      assertEquals(mail.length, L.CONTACT_LIMITS[kind]);
    });
  }
});

Deno.test('الحد الصارم: طلبات متزامنة: يمضي الأسبق بقدر الحد وحده ويُرفض ما بعده بلا بريد', () => withMail(async (mail) => {
  const t = frozen(world());
  const n = L.CONTACT_LIMITS.message;
  const r = await Promise.allSettled(Array.from({ length: n + 2 }, send));
  assertEquals(r.filter((x) => x.status === 'fulfilled').length, n);
  assert(r.filter((x) => x.status === 'rejected').every((x: any) => x.reason.code === 'limited'));
  assertEquals(mail.length, n);
  assertEquals(t.audit_log.filter((a: any) => a.action === L.CONTACT_FAILED_ACTIONS.message).length, 2);
  assertEquals((await assertRejects(send) as any).code, 'limited');
}));

// created_at وقت بدء المعاملة لا إتمامها: لاحقٌ قرأ قبل أن يُتم الأسبق ومضى، فالأسبق حين يقرأ يرى الزيادة ولا يرسل
Deno.test('الحد الصارم: الأسبق الذي أتم كتابته بعد أن مضى اللاحق يُرفض، ومن ألغى اللاحقُ سطره له يمضي', async () => {
  for (const released of [false, true]) await withMail(async (mail) => {
    const w: any = world();
    const row = (id: string, at: number, action = L.CONTACT_ACTIONS.message, after = {}) => ({ id, actor: e.email, action, entity: 'participants', entity_id: P, after, created_at: new Date(at).toISOString() });
    w.audit_log = Array.from({ length: L.CONTACT_LIMITS.message - 1 }, (_, i) => row(`z${i}`, Date.now() - 6e4));
    let t: any = null, came = false;
    t = installFake(w, { fail: (table: string, op: any) => {
      // إدراج سطرنا: معه يظهر سطر لاحق في الترتيب كان قد قرأ قبله
      if (table === 'audit_log' && op.kind === 'insert' && !came) {
        came = true;
        (t?.tables || w).audit_log.push(row('late', Date.now() + 1000));
        if (released) setTimeout(() => (t?.tables || w).audit_log.push(row('gone', Date.now(), L.CONTACT_FAILED_ACTIONS.message, { claim: 'late' })), 50);
      }
      return null;
    } }) as any;
    resetSettingsCache();
    if (released) assert((await send()).success); else assertEquals((await assertRejects(send) as any).code, 'limited');
    assert(came);
    assertEquals(mail.length, released ? 1 : 0);
  });
});

Deno.test('الحد لكل خبير على المشارك: ما أرسله غيره لا يُحسب عليه', () => withMail(async () => {
  const w: any = world();
  w.audit_log = Array.from({ length: L.CONTACT_LIMITS.message }, (_, i) => ({ id: `z${i}`, actor: 'other@example.com', action: L.CONTACT_ACTIONS.message, entity: 'participants', entity_id: P, created_at: new Date().toISOString() }));
  frozen(w);
  assert((await send()).success);
}));

Deno.test('contact.js: تنظيف الجلسة والرسالة', () => {
  const now = Date.parse('2026-11-30T10:00:00Z');
  assertEquals(L.cleanSession({}, now).ok, false);
  assertEquals(L.cleanSession({ starts_at: '2026-11-30T10:05:00Z' }, now).error, L.CONTACT_AR.sessionPast);
  assertEquals(L.cleanSession({ starts_at: '2027-06-01T10:00:00Z' }, now).error, L.CONTACT_AR.sessionFar);
  assertEquals(L.cleanSession({ link: 'https://cal.example.com/me' }, now).link, 'https://cal.example.com/me');
});
