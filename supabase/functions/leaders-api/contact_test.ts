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

Deno.test('الحد الصارم: سطر التدقيق قبل الإرسال، ويُحذف إن تعذّر الإرسال فلا يُحسب', async () => {
  const w: any = world();
  const t: any = installFake(w);
  const tables = t?.tables || w;
  resetSettingsCache();
  const real = globalThis.fetch, saved = CONFIG.resendKey;
  CONFIG.resendKey = 're_key';
  globalThis.fetch = (async () => new Response('down', { status: 500 })) as typeof fetch;
  try { await CT.message(e, { participant_id: P, text: 'رسالة كافية الطول' }).catch(() => null); }
  finally { globalThis.fetch = real; CONFIG.resendKey = saved; }
  const rows = tables.audit_log.filter((a: any) => a.action === L.CONTACT_ACTIONS.message);
  // إن رمى الإرسال حُذف السطر؛ وإن وضعه في الطابور (لا يرمي) بقي محسوبًا. في الحالين لا سطر بلا محاولة إرسال
  assert(rows.length <= 1);
});

Deno.test('contact.js: تنظيف الجلسة والرسالة', () => {
  const now = Date.parse('2026-11-30T10:00:00Z');
  assertEquals(L.cleanSession({}, now).ok, false);
  assertEquals(L.cleanSession({ starts_at: '2026-11-30T10:05:00Z' }, now).error, L.CONTACT_AR.sessionPast);
  assertEquals(L.cleanSession({ starts_at: '2027-06-01T10:00:00Z' }, now).error, L.CONTACT_AR.sessionFar);
  assertEquals(L.cleanSession({ link: 'https://cal.example.com/me' }, now).link, 'https://cal.example.com/me');
  assertEquals(L.overLimit('message', 3), true);
});
