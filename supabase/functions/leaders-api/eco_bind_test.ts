// ربط تذكرة العبور بمتصفح الوجهة (المرحلة 5أ، eco.ts): الإصدار ببصمة السر (challenge)، والاستبدال بالسر نفسه (verifier)،
// وغير المربوطة كما كانت، وعنوان الأداة من سجل المنظومة (eco.origin). بقاعدة في الذاكرة وبلا شبكة.
// النسخة نفسها في vitest: leaders-app/src/sspdf-eco-bind.test.js.
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { SITES } from '../_shared/sites.js';

const { db } = await import('./core.ts');
const ECO = await import('./eco.ts');

type Row = Record<string, any>;
const mem: { tickets: Map<string, Row>; apps: Record<string, Row>; appsError: Row | null } = { tickets: new Map(), apps: {}, appsError: null };

// التذاكر ببصمتها كما تحفظها eco_ticket_issue، وتُحرق عند أول استبدال كما تفعل eco_ticket_redeem
function install() {
  mem.tickets.clear(); mem.appsError = null;
  mem.apps = { leaders: { url: 'https://leaders.example', connected: true }, planner: { url: 'https://planner.example', connected: true }, sspdf: { url: 'https://sspdf.example', connected: true } };
  const rpc = (name: string, a: Row) => {
    if (name === 'eco_member_state') return Promise.resolve({ data: { member: true, apps: [{ key: 'planner', gate: 'free' }, { key: 'sspdf', gate: 'free' }] }, error: null });
    if (name === 'eco_ticket_issue') { mem.tickets.set(a.p_hash, { app: a.p_app, email: a.p_email }); return Promise.resolve({ data: { ok: true, url: mem.apps[a.p_app]?.url }, error: null }); }
    if (name === 'eco_ticket_redeem') {
      const t = mem.tickets.get(a.p_hash);
      if (!t || t.app !== a.p_app) return Promise.resolve({ data: { ok: false }, error: null });
      mem.tickets.delete(a.p_hash);
      return Promise.resolve({ data: { ok: true, email: t.email, entitled: true }, error: null });
    }
    if (name === 'eco_auth_account' || name === 'eco_planner_account') return Promise.resolve({ data: 'exists', error: null });
    return Promise.resolve({ data: null, error: { message: 'unknown rpc ' + name } });
  };
  // سلسلة استعلام تقبل أي مرشح وتعيد فارغًا، إلا قراءة سجل المنظومة بمفتاح الأداة
  const from = (table: string) => {
    let key: unknown = null;
    const empty = { data: [], error: null };
    const q: any = new Proxy({}, {
      get: (_t, k: string) => {
        if (k === 'then') return (ok: any, bad: any) => Promise.resolve(empty).then(ok, bad);
        if (k === 'maybeSingle') return () => Promise.resolve(table === 'eco_apps' ? (mem.appsError ? { data: null, error: mem.appsError } : { data: mem.apps[String(key)] || null, error: null }) : { data: null, error: null });
        if (k === 'eq') return (_c: string, v: unknown) => { key = v; return q; };
        return () => q;
      },
    });
    return q;
  };
  const real = { from: (db as any).from, schema: (db as any).schema, rpc: (db as any).rpc, auth: (db as any).auth };
  Object.assign(db as any, { from, rpc, schema: () => ({ from, rpc }),
    auth: { getUser: (tok: string) => Promise.resolve(tok.startsWith('good') ? { data: { user: { id: 'u1', email: 'A@x.sa', email_confirmed_at: 'now' } }, error: null } : { data: null, error: { message: 'bad' } }),
      admin: { generateLink: ({ email }: Row) => Promise.resolve({ data: { properties: { hashed_token: 'TH:' + email } }, error: null }), createUser: () => Promise.resolve({ error: null }) } } });
  return () => { Object.assign(db as any, real); };
}

const TOKEN = 'goodaaaaaaaa.bbbbbbbbbbbb.cccccccccccc';
const V = 'v'.repeat(43);
const NO = { success: true, ok: false };
const P = { id: 'p1', email: 'a@x.sa', status: 'enrolled' };
async function challengeOf(verifier: string): Promise<string> {
  const buf = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  return btoa(String.fromCharCode(...buf)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
const mint = (extra: Row = {}): Promise<any> => ECO.toolTicket({ from: 'planner', access_token: TOKEN, app: 'sspdf', ...extra });
const code = (p: Promise<unknown>) => p.then(() => null, (e: any) => [e.status, e.code]);
const opts = { sanitizeOps: false, sanitizeResources: false };

Deno.test('eco 5أ: مربوطة تُصدر ببصمة السر وتُستبدل بالسر نفسه مرة واحدة', opts, async () => {
  const restore = install();
  try {
    const t = await mint({ challenge: await challengeOf(V) });
    assertEquals(t.url, 'https://sspdf.example');
    assert(/^[A-Za-z0-9_-]{43}$/.test(t.ticket));
    assertEquals(await ECO.redeem({ app: 'sspdf', ticket: t.ticket, verifier: V }), { success: true, ok: true, token_hash: 'TH:a@x.sa' });
    assertEquals(await ECO.redeem({ app: 'sspdf', ticket: t.ticket, verifier: V }), NO);
  } finally { restore(); }
});

Deno.test('eco 5أ: مربوطة بلا سر أو بسر غير سرها لا تُستبدل، وتبقى لصاحب السر', opts, async () => {
  const restore = install();
  try {
    const t = await mint({ challenge: await challengeOf(V) });
    assertEquals(await ECO.redeem({ app: 'sspdf', ticket: t.ticket }), NO);
    assertEquals(await ECO.redeem({ app: 'sspdf', ticket: t.ticket, verifier: 'w'.repeat(43) }), NO);
    for (const bad of ['short', 'v'.repeat(129), 'v'.repeat(42) + '+', 7, '']) assertEquals(await ECO.redeem({ app: 'sspdf', ticket: t.ticket, verifier: bad }), NO);
    assertEquals(await ECO.redeem({ app: 'planner', ticket: t.ticket, verifier: V }), NO);
    assertEquals((await ECO.redeem({ app: 'sspdf', ticket: t.ticket, verifier: V }) as any).ok, true);
  } finally { restore(); }
});

Deno.test('eco 5أ: غير المربوطة كما كانت، من الأداة ومن القادة', opts, async () => {
  const restore = install();
  try {
    const a = await mint();
    assertEquals((await ECO.redeem({ app: 'sspdf', ticket: a.ticket }) as any).ok, true);
    const b = await mint();
    assertEquals(await ECO.redeem({ app: 'sspdf', ticket: b.ticket, verifier: V }), NO);
    const u: any = await ECO.ticket(P, { app: 'planner' });
    assertEquals((await ECO.redeem({ app: 'planner', ticket: u.ticket }) as any).ok, true);
    const k: any = await ECO.ticket(P, { app: 'planner', challenge: await challengeOf(V) });
    assertEquals(await ECO.redeem({ app: 'planner', ticket: k.ticket }), NO);
    assertEquals((await ECO.redeem({ app: 'planner', ticket: k.ticket, verifier: V }) as any).ok, true);
  } finally { restore(); }
});

Deno.test('eco 5أ: بصمة فاسدة الشكل تُرفض بـ400 ولا تُصدر تذكرة', opts, async () => {
  const restore = install();
  try {
    for (const bad of ['', 'short', 'A'.repeat(44), 'A'.repeat(42) + '=', 5, {}]) assertEquals(await code(mint({ challenge: bad })), [400, 'invalid']);
    assertEquals(await code(ECO.ticket(P, { app: 'sspdf', challenge: 'bad' })), [400, 'invalid']);
    assertEquals(mem.tickets.size, 0);
  } finally { restore(); }
});

Deno.test('eco.origin: عنوان الأداة المعروفة من السجل، وغيرها null، وتعذّر السجل يعيد العنوان الثابت', opts, async () => {
  const restore = install();
  try {
    assertEquals(await ECO.origin({ app: 'planner' }), { success: true, url: 'https://planner.example' });
    assertEquals(await ECO.origin({ app: 'sspdf' }), { success: true, url: 'https://sspdf.example' });
    for (const app of ['matrix', 'nope', '', undefined, 5]) assertEquals(await ECO.origin({ app }), { success: true, url: null });
    mem.apps.sspdf.connected = false;
    assertEquals(await ECO.origin({ app: 'sspdf' }), { success: true, url: null });
    mem.appsError = { message: 'down' };
    assertEquals(await ECO.origin({ app: 'planner' }), { success: true, url: 'https://planner.sunkvalue.com' });
    assertEquals(await ECO.origin({ app: 'nope' }), { success: true, url: null });
  } finally { restore(); }
});

Deno.test('eco.origin للقادة (5ب): عنوانه من السجل، وغير الموصول وغير https null، وتعذّر السجل يعيد عنوانه الثابت', opts, async () => {
  const restore = install();
  try {
    assertEquals(await ECO.origin({ app: 'leaders' }), { success: true, url: 'https://leaders.example' });
    mem.apps.leaders.url = 'http://leaders.example';
    assertEquals(await ECO.origin({ app: 'leaders' }), { success: true, url: null });
    mem.apps.leaders = { url: 'https://leaders.example', connected: false };
    assertEquals(await ECO.origin({ app: 'leaders' }), { success: true, url: null });
    delete mem.apps.leaders;
    assertEquals(await ECO.origin({ app: 'leaders' }), { success: true, url: null });
    mem.appsError = { message: 'down' };
    assertEquals(await ECO.origin({ app: 'leaders' }), { success: true, url: SITES.leaders });
  } finally { restore(); }
});

Deno.test('eco.state (5ب): كل أداة تحمل hop وهو false ما دامت قائمة الإذن فارغة', opts, async () => {
  const restore = install();
  try {
    const s: any = await ECO.state(P);
    assertEquals([s.success, s.ready, s.member], [true, true, true]);
    assertEquals(s.apps, [{ key: 'planner', gate: 'free', hop: false }, { key: 'sspdf', gate: 'free', hop: false }]);
    assertEquals(await ECO.state({ ...P, is_demo: true }), { success: true, ready: false, member: false });
  } finally { restore(); }
});

Deno.test('eco.tool.state: كل أداة تحمل hop، وهو false ما دامت قائمة الإذن فارغة', opts, async () => {
  const restore = install();
  try {
    for (const from of ['planner', 'sspdf']) {
      const s: any = await ECO.toolState({ from, access_token: TOKEN });
      assertEquals([s.success, s.ready, s.member], [true, true, true]);
      assert(s.apps.length > 0);
      for (const app of s.apps) assertEquals([app.key, app.hop], [app.key, false]);
    }
  } finally { restore(); }
});
