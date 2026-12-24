// leaders-hooks (حجوزات Cal.com وCalendly): فحص الصحة، والمزود المجهول 404، والتوقيع قبل أي كتابة، وتوقيع Calendly
// القديم (أكثر من 5 دقائق) يُرفض، والحدث المتكرر لا يكرر الجلسة. المعالج الحقيقي على قاعدة في الذاكرة
import '../leaders-api/_test_env.ts';
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { captureServe } from '../_shared/_fake_rest.ts';

Deno.env.set('LEADERS_CALCOM_SECRET', 'cal-secret');
Deno.env.set('LEADERS_CALENDLY_KEY', 'calendly-secret');
const { installFake, withNet } = await import('../leaders-api/_fake_db.ts');
const { CONFIG } = await import('../leaders-api/core.ts');
const { unsubToken } = await import('../leaders-api/mail-prefs.js');
const handle = await captureServe(() => import('./index.ts'));
const base = 'https://x.test/functions/v1/leaders-hooks';

async function hmac(key: string, raw: string) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(raw))), (b) => b.toString(16).padStart(2, '0')).join('');
}
async function call(req: Request, tables: Record<string, any[]> = {}) {
  const fake = installFake(tables);
  try {
    return await withNet(async () => { const r = await handle(req); return { status: r.status, body: await r.json(), writes: fake.writes }; });
  } finally { fake.restore(); }
}
const req = (p: string, raw: string, headers: Record<string, string> = {}) => new Request(`${base}?p=${p}`, { method: 'POST', body: raw, headers });

Deno.test('GET فحص صحة بمزود أو بلا مزود، وغير POST 405', async () => {
  for (const u of [base, `${base}?p=calcom`]) {
    const r = await call(new Request(u));
    assertEquals([r.status, r.body], [200, { success: true, fn: 'leaders-hooks' }]);
  }
  assertEquals((await call(new Request(base, { method: 'DELETE' }))).status, 405);
});

Deno.test('مزود مجهول أو غائب: 404 قبل قراءة الجسم', async () => {
  for (const p of ['', 'zoom']) {
    const r = await call(req(p, '{}'));
    assertEquals([r.status, r.body.message], [404, 'unknown provider']);
  }
});

Deno.test('Cal.com: توقيع غائب أو خاطئ 401 signature ولا كتابة', async () => {
  const raw = JSON.stringify({ triggerEvent: 'BOOKING_CREATED', payload: { uid: 'b1' } });
  for (const h of [{}, { 'x-cal-signature-256': await hmac('other', raw) }] as Record<string, string>[]) {
    const r = await call(req('calcom', raw, h));
    assertEquals([r.status, r.body], [401, { success: false, code: 'signature' }]);
    assertEquals(r.writes, []);
  }
});

Deno.test('Cal.com: موقّع لكن جسم غير JSON 400، وحدث غير معني يُتجاهل', async () => {
  const bad = 'not json';
  const r = await call(req('calcom', bad, { 'x-cal-signature-256': await hmac('cal-secret', bad) }));
  assertEquals(r.status, 400);
  const raw = JSON.stringify({ triggerEvent: 'MEETING_ENDED', payload: {} });
  const ok = await call(req('calcom', raw, { 'x-cal-signature-256': await hmac('cal-secret', raw) }));
  assertEquals([ok.status, ok.body.success], [200, true]);
  assertEquals(ok.writes, []);
});

Deno.test('Calendly: توقيع صحيح لكن أقدم من 5 دقائق يُرفض (منع الإعادة)، والحديث يُقبل', async () => {
  const raw = JSON.stringify({ event: 'invitee.created', payload: {} });
  const old = Math.floor(Date.now() / 1000) - 600;
  const stale = await call(req('calendly', raw, { 'calendly-webhook-signature': `t=${old},v1=${await hmac('calendly-secret', `${old}.${raw}`)}` }));
  assertEquals([stale.status, stale.body], [401, { success: false, code: 'signature' }]);
  assertEquals(stale.writes, []);
  const now = Math.floor(Date.now() / 1000);
  const fresh = await call(req('calendly', raw, { 'calendly-webhook-signature': `t=${now},v1=${await hmac('calendly-secret', `${now}.${raw}`)}` }));
  assertEquals([fresh.status, fresh.body.success], [200, true]);
});

Deno.test('إلغاء موقّع يكرر بلا أثر ثانٍ: الجلسة الملغاة لا تُلغى مرة أخرى', async () => {
  const tables: Record<string, any[]> = { coaching_sessions: [{ id: 's1', external_id: 'calcom:b1', status: 'booked' }] };
  const raw = JSON.stringify({ triggerEvent: 'BOOKING_CANCELLED', payload: { uid: 'b1' } });
  const h = { 'x-cal-signature-256': await hmac('cal-secret', raw) };
  const a = await call(req('calcom', raw, h), tables);
  assertEquals(a.status, 200);
  assertEquals(tables.coaching_sessions[0].status, 'cancelled');
  tables.coaching_sessions[0].updated_at = '2000-01-01T00:00:00.000Z';
  const b = await call(req('calcom', raw, h), tables);
  assertEquals(b.status, 200);
  assertEquals(tables.coaching_sessions[0].updated_at, '2000-01-01T00:00:00.000Z');
  assertEquals(b.writes.filter((w: any) => w.kind === 'update' && w.ids?.length), []);
});

Deno.test('الإلغاء بنقرة من برنامج البريد: POST بلا توكن يكتم الفئة ويكرر بلا أثر، وGET يحوّل بلا كتابة، والمزوّر 400', async () => {
  const PID = '0b6f2a52-6a3e-4c1e-9d55-1f1e2a3b4c5d';
  const tables: Record<string, any[]> = { participants: [{ id: PID }], participant_mail_prefs: [], audit_log: [] };
  const fake = installFake(tables);
  try {
    await withNet(async () => {
      const tok = await unsubToken(CONFIG.pepper, PID, 'journey');
      const post = (t: string) => handle(new Request(`${base}?unsubscribe=${encodeURIComponent(t)}`, { method: 'POST', body: 'List-Unsubscribe=One-Click', headers: { 'content-type': 'application/x-www-form-urlencoded' } }));
      const g = await handle(new Request(`${base}?unsubscribe=${encodeURIComponent(tok)}`));
      assertEquals([g.status, String(g.headers.get('location')).includes('tab=messages&prefs=journey')], [303, true]);
      for (const t of ['', 'a.b.c', tok.slice(0, -3) + 'abc']) assertEquals((await post(t)).status, 400);
      assertEquals(fake.writes, []);
      for (let i = 0; i < 2; i++) assertEquals((await post(tok)).status, 200);
      assertEquals(tables.participant_mail_prefs.map((r) => [r.participant_id, r.muted]), [[PID, ['journey']]]);
    });
  } finally { fake.restore(); }
});

// ── حالة تسليم البريد من Resend (mail-delivery.ts) ──
const RS = btoa('resend-signing-secret');
async function svix(raw: string, { key = RS, at = Date.now(), extra = '' } = {}): Promise<Record<string, string>> {
  const t = String(Math.floor(at / 1000));
  const k = await crypto.subtle.importKey('raw', Uint8Array.from(atob(key), (c) => c.charCodeAt(0)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const s = new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(`msg_1.${t}.${raw}`)));
  return { 'svix-id': 'msg_1', 'svix-timestamp': t, 'svix-signature': `${extra}v1,${btoa(String.fromCharCode(...s))}` };
}
const event = (type: string, email_id: unknown = 're_1', more = {}) => JSON.stringify({ type, created_at: new Date().toISOString(), data: { email_id, to: ['someone@other.test'], subject: 'سرّي', ...more } });
const mail = (delivery: string | null = null) => ({ mail_events: [{ id: 1, resend_id: 're_1', status: 'sent', delivery, delivery_at: null }] as any[] });
const { HOOK_WAIT } = await import('../leaders-api/mail-delivery.ts');
HOOK_WAIT.ms = 0;
async function withSecret(v: string | null, fn: () => Promise<void>) {
  if (v) Deno.env.set('LEADERS_RESEND_WEBHOOK_SECRET', v); else Deno.env.delete('LEADERS_RESEND_WEBHOOK_SECRET');
  try { await fn(); } finally { Deno.env.delete('LEADERS_RESEND_WEBHOOK_SECRET'); }
}
const mailWrites = (w: any[]) => w.filter((x) => x.table === 'mail_events' && x.ids?.length);

Deno.test('Resend: بلا سر 503، وتوقيع غائب أو مزوّر أو قديم أو بجسم معدّل 401، ولا كتابة', async () => {
  const raw = event('email.bounced');
  await withSecret(null, async () => { const t = mail(); const r = await call(req('resend', raw, await svix(raw)), t); assertEquals([r.status, r.body.code, t.mail_events[0].delivery], [503, 'config', null]); });
  await withSecret(`whsec_${RS}`, async () => {
    for (const h of [{}, await svix(raw, { key: btoa('other') }), await svix(raw, { at: Date.now() - 6e5 }), await svix(raw, { at: Date.now() + 6e5 }), await svix(event('email.delivered')), { ...await svix(raw), 'svix-signature': 'v1,%%%' }] as Record<string, string>[]) {
      const t = mail(); const r = await call(req('resend', raw, h), t);
      assertEquals([r.status, r.body, t.mail_events[0].delivery], [401, { success: false, code: 'signature' }, null]);
    }
    const big = 'x'.repeat(100_001);
    assertEquals((await call(req('resend', big, await svix(big)))).status, 413);
    assertEquals((await call(req('resend', 'not json', await svix('not json')))).status, 400);
  });
});

Deno.test('Resend: الحالة تُكتب، والتكرار بلا أثر، والتوقيعان أثناء تدوير السر يُقبلان', async () => {
  await withSecret(`whsec_${RS}`, async () => {
    const raw = event('email.bounced', 're_1', { bounce: { type: 'Permanent' } }); const t = mail();
    const h = await svix(raw, { extra: 'v1,AAAA ' });
    assertEquals((await call(req('resend', raw, h), t)).status, 200);
    assertEquals([t.mail_events[0].delivery, !!t.mail_events[0].delivery_at], ['bounced', true]);
    assertEquals(mailWrites((await call(req('resend', raw, h), t)).writes), []);
  });
});

Deno.test('Resend: الأقوى يغلب أيًّا كان ترتيب الوصول، والارتداد المؤقت لا يوقف العنوان', async () => {
  const cases: [string | null, string, Record<string, unknown>, string][] = [
    ['bounced', 'email.delivered', {}, 'bounced'], ['delivered', 'email.delivery_delayed', {}, 'delivered'], ['delivery_delayed', 'email.delivered', {}, 'delivered'],
    ['delivered', 'email.complained', {}, 'complained'], ['unknown', 'email.suppressed', {}, 'suppressed'], [null, 'email.bounced', { bounce: { type: 'Transient' } }, 'failed'],
  ];
  await withSecret(`whsec_${RS}`, async () => {
    for (const [was, type, more, want] of cases) {
      const raw = event(type, 're_1', more), t = mail(was);
      assertEquals((await call(req('resend', raw, await svix(raw)), t)).status, 200);
      assertEquals(t.mail_events[0].delivery, want, `${was} ثم ${type}`);
    }
  });
});

Deno.test('Resend: بريد مشروع آخر وحدث لا يعنينا يُردّ عليهما بالقبول بلا حفظ ولا أثر في السجل', async () => {
  const lines: string[] = []; const real = { log: console.log, error: console.error, warn: console.warn };
  for (const k of ['log', 'error', 'warn'] as const) console[k] = (...a: unknown[]) => { lines.push(a.join(' ')); };
  try {
    await withSecret(`whsec_${RS}`, async () => {
      for (const raw of [event('email.bounced', 're_foreign'), event('email.received'), event('email.opened'), event('email.bounced', { a: 1 }), 'null']) {
        const t = mail(); const r = await call(req('resend', raw, await svix(raw)), t);
        assertEquals([r.status, r.body, t.mail_events.length, t.mail_events[0].delivery], [200, { success: true }, 1, null]);
        assertEquals(r.writes.filter((w: any) => w.kind !== 'update' || w.ids?.length), []);
      }
    });
  } finally { Object.assign(console, real); }
  assertEquals(lines.filter((l) => l.includes('other.test') || l.includes('سرّي')), []);
});

Deno.test('Resend: إشعار سبق كتابة صف رسالته يُطبَّق بعد لحظة، وتعذّر القاعدة 500 فيعيد المزوّد', async () => {
  await withSecret(`whsec_${RS}`, async () => {
    const raw = event('email.delivered'); const t = { mail_events: [] as any[] };
    HOOK_WAIT.ms = 60;
    const timer = setTimeout(() => t.mail_events.push(mail().mail_events[0]), 20);
    try { assertEquals((await call(req('resend', raw, await svix(raw)), t)).status, 200); } finally { clearTimeout(timer); HOOK_WAIT.ms = 0; }
    assertEquals(t.mail_events[0].delivery, 'delivered');
    const fake = installFake(mail(), { fail: (table: string) => (table === 'mail_events' ? { message: 'down' } : null) });
    try { await withNet(async () => assertEquals((await handle(req('resend', raw, await svix(raw)))).status, 500)); } finally { fake.restore(); }
  });
});
