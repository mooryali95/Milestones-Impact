// التسليم من شاشة دخول المشارك إلى لوحة الخبير أو الجهة (role-handoff.ts): الإثبات نفسه يُتحقق منه من جديد ويُستهلك مرة واحدة،
// ولا جلسة بلا إثبات صحيح ولا لمن لا حساب له في الوجهة، والوجهة المرفوضة لا تستهلك التحدي.
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { SHORT_MS } from './session-life.js';
const { installFake } = await import('./_fake_db.ts');
const { roleHandoff } = await import('./role-handoff.ts');
const { hash, Fail } = await import('./core.ts');
const { GOOGLE_CLIENT_ID } = await import('../_shared/sites.js');

type Row = Record<string, any>;
const b64url = (b: Uint8Array | string) => btoa(typeof b === 'string' ? b : String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
globalThis.fetch = (() => Promise.resolve(new Response(JSON.stringify({ keys: [{ kty: jwk.kty, n: jwk.n, e: jwk.e, kid: 'k1', alg: 'RS256', use: 'sig' }] }),
  { headers: { 'cache-control': 'max-age=3600' } }))) as typeof fetch;
async function googleToken(email: string) {
  const h = b64url(JSON.stringify({ alg: 'RS256', kid: 'k1', typ: 'JWT' }));
  const p = b64url(JSON.stringify({ iss: 'https://accounts.google.com', aud: GOOGLE_CLIENT_ID, sub: '1', email, email_verified: true, name: 'X', exp: Math.floor(Date.now() / 1000) + 600 }));
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(`${h}.${p}`)));
  return `${h}.${p}.${b64url(sig)}`;
}

const XP = 'xp@example.test', CO = 'co@example.test', NONE = 'none@example.test';
function world() {
  return installFake({
    experts: [{ id: 'e1', email: XP, full_name: 'خبير', status: 'active' }],
    org_coordinators: [{ id: 'c1', email: CO, full_name: 'منسق', status: 'active', organization_id: 'o1', organizations: { id: 'o1', name: 'جهة', status: 'active' } }],
    email_challenges: [], expert_sessions: [], coordinator_sessions: [], audit_log: [],
  });
}
async function challenge(w: any, email: string) {
  const link = `link-${crypto.randomUUID()}`;
  const row: Row = { id: crypto.randomUUID(), email, purpose: 'register', code_hash: await hash('123456'), link_token_hash: await hash(link),
    pending_profile: null, attempts: 0, consumed_at: null, expires_at: new Date(Date.now() + 6e5).toISOString(), created_at: new Date().toISOString() };
  w.tables.email_challenges.push(row);
  return { link, row };
}
const ctx = { ip: null, ua: 'test' };
async function fails(p: Promise<unknown>) {
  try { await p; } catch (e) { assert(e instanceof Fail); return e as InstanceType<typeof Fail>; }
  throw new Error('expected failure');
}
const sessions = (w: any) => w.tables.expert_sessions.length + w.tables.coordinator_sessions.length;

Deno.test('الرمز: يفتح جلسة الخبير ويستهلك التحدي ويسجّل expert.login.handoff', async () => {
  const w = world(); const { row } = await challenge(w, XP);
  const r: any = await roleHandoff({ email: XP, code: '123456', role: 'expert' }, ctx);
  assert(r.success && r.token.length >= 20);
  assertEquals(w.tables.expert_sessions.length, 1);
  assertEquals(w.tables.expert_sessions[0].token_hash, await hash(r.token));
  assert(row.consumed_at);
  assert(w.tables.audit_log.some((a: Row) => a.action === 'expert.login.handoff'));
});

Deno.test('الرابط: يفتح جلسة المنسق ويسجّل coordinator.login.handoff', async () => {
  const w = world(); const { link, row } = await challenge(w, CO);
  const r: any = await roleHandoff({ email: CO, link, role: 'org' }, ctx);
  assert(r.success && r.token);
  assertEquals(w.tables.coordinator_sessions.length, 1);
  assertEquals(w.tables.coordinator_sessions[0].method, 'handoff');
  assert(row.consumed_at);
  assert(w.tables.audit_log.some((a: Row) => a.action === 'coordinator.login.handoff'));
});

Deno.test('Google: الهوية الموثقة تفتح لوحة صاحبها، ولا تفتح لوحة ليست له', async () => {
  const w = world();
  const r: any = await roleHandoff({ credential: await googleToken(XP), role: 'expert' }, ctx);
  assert(r.success && r.token);
  const f = await fails(roleHandoff({ credential: await googleToken(XP), role: 'org' }, ctx));
  assertEquals(f.status, 403);
  assertEquals(sessions(w), 1);
});

Deno.test('رمز خاطئ: لا جلسة وتُحسب المحاولة', async () => {
  const w = world(); const { row } = await challenge(w, XP);
  const f = await fails(roleHandoff({ email: XP, code: '000000', role: 'expert' }, ctx));
  assertEquals(f.code, 'code');
  assertEquals(row.attempts, 1);
  assertEquals(row.consumed_at, null);
  assertEquals(sessions(w), 0);
});

Deno.test('مرة واحدة: الإثبات المستهلك لا يفتح جلسة ثانية، ولا رابط لبريد آخر', async () => {
  const w = world(); const { link } = await challenge(w, XP);
  await roleHandoff({ email: XP, link, role: 'expert' }, ctx);
  assertEquals((await fails(roleHandoff({ email: XP, link, role: 'expert' }, ctx))).code, 'expired');
  assertEquals((await fails(roleHandoff({ email: XP, code: '123456', role: 'expert' }, ctx))).code, 'expired');
  const other = await challenge(w, CO);
  assertEquals((await fails(roleHandoff({ email: XP, link: other.link, role: 'expert' }, ctx))).code, 'expired');
  assertEquals(sessions(w), 1);
});

Deno.test('بلا دور: 403 بلا جلسة، والتحدي يبقى صالحًا للمشاركة', async () => {
  const w = world(); const { row } = await challenge(w, NONE);
  const f = await fails(roleHandoff({ email: NONE, code: '123456', role: 'expert' }, ctx));
  assertEquals([f.status, f.code], [403, 'no_role']);
  assertEquals((await fails(roleHandoff({ email: NONE, code: '123456', role: 'org' }, ctx))).status, 403);
  assertEquals(row.consumed_at, null);
  assertEquals(sessions(w), 0);
});

Deno.test('بلا إثبات أو بوجهة غير معروفة: لا جلسة', async () => {
  const w = world(); await challenge(w, XP);
  assertEquals((await fails(roleHandoff({ email: XP, role: 'expert' }, ctx))).code, 'expired');
  assertEquals((await fails(roleHandoff({ email: XP, code: '123456', role: 'participant' }, ctx))).status, 400);
  w.tables.experts[0].status = 'suspended';
  assertEquals((await fails(roleHandoff({ email: XP, code: '123456', role: 'expert' }, ctx))).status, 403);
  assertEquals(sessions(w), 0);
});

Deno.test('تحدي الدخول (رابط المدير اليدوي، purpose = login) لا يفتح لوحة أخرى ولا يُستهلك', async () => {
  const w = world(); const { link, row } = await challenge(w, XP);
  row.purpose = 'login';
  assertEquals((await fails(roleHandoff({ email: XP, link, role: 'expert' }, ctx))).code, 'expired');
  assertEquals((await fails(roleHandoff({ email: XP, code: '123456', role: 'expert' }, ctx))).code, 'expired');
  assertEquals(row.consumed_at, null);
  assertEquals(row.attempts, 0);
  assertEquals(sessions(w), 0);
});

Deno.test('من أزال «ابقني داخلًا» لا تطول جلسته حين ينتقل إلى لوحته، خبيرًا كان أو منسقًا', async () => {
  for (const [email, role, table] of [[XP, 'expert', 'expert_sessions'], [CO, 'org', 'coordinator_sessions']] as const) {
    const w = world();
    await challenge(w, email);
    await roleHandoff({ email, code: '123456', role }, { ...ctx, keep: false });
    const left = Date.parse(String(w.tables[table][0].expires_at)) - Date.now();
    assert(left > 0 && left <= SHORT_MS, role);
  }
});
