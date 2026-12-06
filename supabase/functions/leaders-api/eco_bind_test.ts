// ربط تذكرة العبور بمتصفح الوجهة (المرحلة 5أ، eco.ts): الإصدار ببصمة السر (challenge)، والاستبدال بالسر نفسه (verifier)،
// وغير المربوطة كما كانت، وعنوان الأداة من سجل المنظومة (eco.origin). بقاعدة في الذاكرة وبلا شبكة.
// النسخة نفسها في vitest: leaders-app/src/sspdf-eco-bind.test.js.
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { SITES } from '../_shared/sites.js';

const { db } = await import('./core.ts');
const ECO = await import('./eco.ts');
const { ecoHopOpen } = await import('./eco.js');

type Row = Record<string, any>;
const mem: { tickets: Map<string, Row>; apps: Record<string, Row>; appsError: Row | null; gate: string; granted: string[] | null; owner: boolean } = { tickets: new Map(), apps: {}, appsError: null, gate: 'free', granted: null, owner: true };

// التذاكر ببصمتها كما تحفظها eco_ticket_issue، وتُحرق عند أول استبدال كما تفعل eco_ticket_redeem
function install() {
  mem.tickets.clear(); mem.appsError = null; mem.gate = 'free'; mem.granted = null; mem.owner = true;
  mem.apps = { leaders: { url: 'https://leaders.example', connected: true }, planner: { url: 'https://planner.example', connected: true }, sspdf: { url: 'https://sspdf.example', connected: true } };
  const rpc = (name: string, a: Row) => {
    if (name === 'eco_member_state') return Promise.resolve({ data: { member: true, apps: ['planner', 'sspdf'].map((key) => ({ key, gate: mem.gate, ...(mem.gate === 'free' ? {} : { sso: true }) })) }, error: null });
    // سجل المنح: قبل ترحيله لا توجد الدالة (granted: null) فيعود خطأ كما في القاعدة
    if (name === 'eco_granted' && mem.granted) return Promise.resolve({ data: mem.granted, error: null });
    if (name === 'eco_ticket_issue') { mem.tickets.set(a.p_hash, { app: a.p_app, email: a.p_email, entitled: a.p_entitled }); return Promise.resolve({ data: { ok: true, url: mem.apps[a.p_app]?.url }, error: null }); }
    if (name === 'eco_ticket_redeem') {
      const t = mem.tickets.get(a.p_hash);
      if (!t || t.app !== a.p_app) return Promise.resolve({ data: { ok: false }, error: null });
      mem.tickets.delete(a.p_hash);
      return Promise.resolve({ data: { ok: true, email: t.email, entitled: true }, error: null });
    }
    // لمن التذكرة: تقرأ ولا تحرق. قبل ترحيلها (owner: false) لا توجد الدالة فيعود خطأ
    if (name === 'eco_ticket_owner' && mem.owner) { const t = mem.tickets.get(a.p_hash); return Promise.resolve({ data: t && t.app === a.p_app ? t.email : null, error: null }); }
    if (name === 'eco_join') return Promise.resolve({ data: { member: true, apps: ['planner', 'sspdf'].map((key) => ({ key, gate: mem.gate, sso: true })) }, error: null });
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
    auth: { getUser: (tok: string) => Promise.resolve(tok.startsWith('good') ? { data: { user: tok.startsWith('goodother') ? { id: 'u2', email: 'B@x.sa', email_confirmed_at: 'now' } : { id: 'u1', email: 'A@x.sa', email_confirmed_at: 'now' } }, error: null } : { data: null, error: { message: 'bad' } }),
      admin: { generateLink: ({ email }: Row) => Promise.resolve({ data: { properties: { hashed_token: 'TH:' + email } }, error: null }), createUser: () => Promise.resolve({ error: null }) } } });
  return () => { Object.assign(db as any, real); };
}

const TOKEN = 'goodaaaaaaaa.bbbbbbbbbbbb.cccccccccccc';
const V = 'v'.repeat(43);
const NO = { success: true, ok: false };
const P = { id: 'p1', email: 'a@x.sa', status: 'enrolled', email_verified_at: '2026-12-01T00:00:00Z' };
// قائمة الإذن في الإنتاج فارغة. الاختبار يمرر قائمة فيها الوجهة إلى الدالة نفسها، ولا يغيّر قائمة الخادم
const OPEN = new Set(['planner', 'sspdf']);
async function challengeOf(verifier: string): Promise<string> {
  const buf = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  return btoa(String.fromCharCode(...buf)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
const mint = (extra: Row = {}, hop?: Set<string>): Promise<any> => ECO.toolTicket({ from: 'planner', access_token: TOKEN, app: 'sspdf', ...extra }, hop);
const code = (p: Promise<unknown>) => p.then(() => null, (e: any) => [e.status, e.code]);
const opts = { sanitizeOps: false, sanitizeResources: false };

Deno.test('eco 5أ: مربوطة تُصدر ببصمة السر وتُستبدل بالسر نفسه مرة واحدة', opts, async () => {
  const restore = install();
  try {
    const t = await mint({ challenge: await challengeOf(V) }, OPEN);
    assertEquals(t.url, 'https://sspdf.example');
    assert(/^[A-Za-z0-9_-]{43}$/.test(t.ticket));
    assertEquals(await ECO.redeem({ app: 'sspdf', ticket: t.ticket, verifier: V }), { success: true, ok: true, token_hash: 'TH:a@x.sa' });
    assertEquals(await ECO.redeem({ app: 'sspdf', ticket: t.ticket, verifier: V }), NO);
  } finally { restore(); }
});

Deno.test('eco 5أ: مربوطة بلا سر أو بسر غير سرها لا تُستبدل، وتبقى لصاحب السر', opts, async () => {
  const restore = install();
  try {
    const t = await mint({ challenge: await challengeOf(V) }, OPEN);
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
    const k: any = await ECO.ticket(P, { app: 'planner', challenge: await challengeOf(V) }, OPEN);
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
    assertEquals(await ECO.origin({ app: 'planner', to: 'sspdf' }, OPEN), { success: true, url: 'https://planner.example' });
    assertEquals(await ECO.origin({ app: 'sspdf', to: 'planner' }, OPEN), { success: true, url: 'https://sspdf.example' });
    for (const app of ['matrix', 'nope', '', undefined, 5]) assertEquals(await ECO.origin({ app, to: 'sspdf' }, OPEN), { success: true, url: null });
    mem.apps.sspdf.connected = false;
    assertEquals(await ECO.origin({ app: 'sspdf', to: 'planner' }, OPEN), { success: true, url: null });
    mem.appsError = { message: 'down' };
    assertEquals(await ECO.origin({ app: 'planner', to: 'sspdf' }, OPEN), { success: true, url: 'https://planner.sunkvalue.com' });
    assertEquals(await ECO.origin({ app: 'nope', to: 'sspdf' }, OPEN), { success: true, url: null });
  } finally { restore(); }
});

Deno.test('eco.origin للقادة (5ب): عنوانه من السجل، وغير الموصول وغير https null، وتعذّر السجل يعيد عنوانه الثابت', opts, async () => {
  const restore = install();
  try {
    const q = { app: 'leaders', to: 'sspdf' };
    assertEquals(await ECO.origin(q, OPEN), { success: true, url: 'https://leaders.example' });
    mem.apps.leaders.url = 'http://leaders.example';
    assertEquals(await ECO.origin(q, OPEN), { success: true, url: null });
    mem.apps.leaders = { url: 'https://leaders.example', connected: false };
    assertEquals(await ECO.origin(q, OPEN), { success: true, url: null });
    delete mem.apps.leaders;
    assertEquals(await ECO.origin(q, OPEN), { success: true, url: null });
    mem.appsError = { message: 'down' };
    assertEquals(await ECO.origin(q, OPEN), { success: true, url: SITES.leaders });
  } finally { restore(); }
});

// ── الخادم يفرض قائمة الإذن (المراجعة الأمنية 2026-12-03) ──
Deno.test('قائمة الإذن: محضة، لا تفتح إلا لمفتاح مذكور في قائمة', () => {
  assertEquals(ecoHopOpen(new Set(), 'sspdf'), false);
  assertEquals(ecoHopOpen(new Set(['sspdf']), 'sspdf'), true);
  assertEquals(ecoHopOpen(new Set(['sspdf']), 'planner'), false);
  for (const bad of [undefined, null, '', 5, {}, ['sspdf']]) assertEquals(ecoHopOpen(new Set(['sspdf']), bad), false);
  for (const bad of [undefined, null, ['sspdf'], { has: () => true }]) assertEquals(ecoHopOpen(bad, 'sspdf'), false);
});

Deno.test('القائمة فارغة (حال الإنتاج): eco.origin يعيد null لكل أداة ولكل وجهة، ولو تعذّر السجل', opts, async () => {
  const restore = install();
  try {
    for (const app of ['leaders', 'planner', 'sspdf', 'matrix', 'nope', '', undefined])
      for (const to of ['leaders', 'planner', 'sspdf', 'matrix', '', undefined, 5, {}])
        assertEquals(await ECO.origin({ app, to }), { success: true, url: null });
    mem.appsError = { message: 'down' };
    assertEquals(await ECO.origin({ app: 'leaders', to: 'sspdf' }), { success: true, url: null });
    assertEquals(await ECO.origin({ app: 'planner' }), { success: true, url: null });
  } finally { restore(); }
});

Deno.test('القائمة فارغة (حال الإنتاج): التذكرة المربوطة تُرفض بالرفض العام ولا تُحفظ، وغير المربوطة كما كانت', opts, async () => {
  const restore = install();
  try {
    const challenge = await challengeOf(V);
    assertEquals(await code(mint({ challenge })), [400, 'eco_failed']);
    assertEquals(await code(ECO.ticket(P, { app: 'planner', challenge })), [400, 'eco_failed']);
    assertEquals(await code(ECO.ticket(P, { app: 'sspdf', challenge })), [400, 'eco_failed']);
    assertEquals(mem.tickets.size, 0);
    assertEquals((await ECO.redeem({ app: 'sspdf', ticket: (await mint()).ticket }) as any).ok, true);
    assertEquals((await ECO.redeem({ app: 'planner', ticket: ((await ECO.ticket(P, { app: 'planner' })) as any).ticket }) as any).ok, true);
  } finally { restore(); }
});

Deno.test('وجهة في القائمة: عنوان المصدر يُجاب لها وحدها، والتذكرة المربوطة تصدر إليها وحدها', opts, async () => {
  const restore = install();
  try {
    const only = new Set(['sspdf']);
    assertEquals(await ECO.origin({ app: 'leaders', to: 'sspdf' }, only), { success: true, url: 'https://leaders.example' });
    assertEquals(await ECO.origin({ app: 'planner', to: 'sspdf' }, only), { success: true, url: 'https://planner.example' });
    assertEquals(await ECO.origin({ app: 'leaders', to: 'planner' }, only), { success: true, url: null });
    assertEquals(await ECO.origin({ app: 'leaders' }, only), { success: true, url: null });
    assertEquals(await ECO.origin({ app: 'sspdf', to: 'sspdf' }, only), { success: true, url: null });
    const challenge = await challengeOf(V);
    const t = await mint({ challenge }, only);
    assertEquals((await ECO.redeem({ app: 'sspdf', ticket: t.ticket, verifier: V }) as any).ok, true);
    assertEquals(await code(ECO.ticket(P, { app: 'planner', challenge }, only)), [400, 'eco_failed']);
    const k: any = await ECO.ticket(P, { app: 'sspdf', challenge }, only);
    assertEquals((await ECO.redeem({ app: 'sspdf', ticket: k.ticket, verifier: V }) as any).ok, true);
  } finally { restore(); }
});

Deno.test('وجهة في القائمة (5ب): غير المربوطة لا تُصدر إليها ولا تُستبدل فيها، وغيرها من الوجهات كما كانت', opts, async () => {
  const restore = install();
  try {
    const only = new Set(['sspdf']);
    assertEquals(await code(mint({}, only)), [409, 'eco_refresh']);
    assertEquals(await code(ECO.ticket(P, { app: 'sspdf' }, only)), [409, 'eco_refresh']);
    assertEquals(mem.tickets.size, 0);
    // تذكرة غير مربوطة صدرت قبل الفتح بثوانٍ: لا تُستبدل بعده، ولا تُحرق، والرد هو الرد العام
    const old = await mint();
    assertEquals(await ECO.redeem({ app: 'sspdf', ticket: old.ticket }, only), NO);
    assertEquals(mem.tickets.size, 1);
    // إفراغ القائمة يعيد الطريق القديم في لحظة: التذكرة نفسها تُستبدل
    assertEquals((await ECO.redeem({ app: 'sspdf', ticket: old.ticket }, new Set()) as any).ok, true);
    // وجهة خارج القائمة لا يمسها شيء
    const u: any = await ECO.ticket(P, { app: 'planner' }, only);
    assertEquals((await ECO.redeem({ app: 'planner', ticket: u.ticket }, only) as any).ok, true);
    // والمربوطة إلى الوجهة المفتوحة تُستبدل بسرها
    const t = await mint({ challenge: await challengeOf(V) }, only);
    assertEquals((await ECO.redeem({ app: 'sspdf', ticket: t.ticket, verifier: V }, only) as any).ok, true);
  } finally { restore(); }
});

Deno.test('سجل التعذّر بلا هوية: الخطوة والأداة والسبب وحدها، ولا سطر عند النجاح', opts, async () => {
  const restore = install();
  const lines: string[] = [];
  const log = console.log; console.log = (...a: unknown[]) => { lines.push(a.join(' ')); };
  try {
    const t = await mint();
    assertEquals((await ECO.redeem({ app: 'sspdf', ticket: t.ticket }) as any).ok, true);
    assertEquals(lines.length, 0);
    await ECO.redeem({ app: 'sspdf', ticket: t.ticket });
    await ECO.redeem({ app: 'evil<script>', ticket: 'x' });
    await code(mint({ challenge: await challengeOf(V) }));
    assertEquals(lines.map((l) => JSON.parse(l)), [
      { eco: 'redeem', app: 'sspdf', ok: false, why: 'ticket' },
      { eco: 'redeem', app: 'other', ok: false, why: 'shape' },
      { eco: 'ticket', app: 'sspdf', ok: false, why: 'eco_failed' },
    ]);
    for (const l of lines) assert(!/a@x\.sa|u1|@/.test(l) && !l.includes(t.ticket));
  } finally { console.log = log; restore(); }
});

Deno.test('eco.ticket من القادة: البريد غير الموثق لا يعبر، مربوطة كانت التذكرة أو غير مربوطة', opts, async () => {
  const restore = install();
  try {
    for (const v of [null, undefined, '']) {
      const p = { ...P, email_verified_at: v };
      assertEquals(await code(ECO.ticket(p, { app: 'planner' })), [403, 'unverified']);
      assertEquals(await code(ECO.ticket(p, { app: 'planner', challenge: await challengeOf(V) }, OPEN)), [403, 'unverified']);
    }
    assertEquals(mem.tickets.size, 0);
    assertEquals(await code(ECO.ticket({ ...P, is_demo: true }, { app: 'planner' })), [400, 'demo']);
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

Deno.test('سجل المنح (6أ): المنحة تفتح أداتها وحدها لغير المستحق بالبرنامج، وغياب السجل لا يفتح شيئًا', opts, async () => {
  const restore = install();
  try {
    mem.gate = 'program';
    const entitledOf = async (app: string) => { mem.tickets.clear(); await ECO.toolTicket({ from: app === 'sspdf' ? 'planner' : 'sspdf', access_token: TOKEN, app }); return [...mem.tickets.values()][0].entitled; };
    // قبل الترحيل: الدالة غائبة، فلا استحقاق لمن ليس في البرنامج، ولا يفشل الإصدار
    assertEquals(await entitledOf('planner'), false);
    mem.granted = ['planner'];
    assertEquals(await entitledOf('planner'), true);
    assertEquals(await entitledOf('sspdf'), false);
    // وحال الأداة تعرضها مفتوحة بعبور، وغير الممنوحة مغلقة
    const st: any = await ECO.toolState({ from: 'sspdf', access_token: TOKEN });
    assertEquals(st.apps.find((a: any) => a.key === 'planner').open, true);
    const st2: any = await ECO.toolState({ from: 'planner', access_token: TOKEN });
    assertEquals(st2.apps.find((a: any) => a.key === 'sspdf').open, false);
    // ومن القادة: الحال تحمل الممنوحات، وما ليس نصًا يُسقط
    mem.granted = ['planner', 7 as any];
    const ls: any = await ECO.state(P);
    assertEquals(ls.granted, ['planner']);
  } finally { restore(); }
});

Deno.test('الهوية المفتوحة: صاحب جلسة في أداة بلا حساب في القادة تُعرض عليه المنظومة ويدخلها، وبلا جلسة لا شيء', opts, async () => {
  const restore = install();
  try {
    // الحال قبل الانضمام: العضوية من القاعدة، والدعوة لكل من ليس عضوًا. لا حساب قادة في هذه القاعدة الوهمية
    const real = (db as any).schema;
    const rpc0 = (db as any).rpc;
    (db as any).schema = () => ({ from: (db as any).from, rpc: (n: string, a: Row) => (n === 'eco_member_state' ? Promise.resolve({ data: { member: false, apps: [{ key: 'planner', gate: 'free', sso: true }, { key: 'sspdf', gate: 'free', sso: true }] }, error: null }) : rpc0(n, a)) });
    const before: any = await ECO.toolState({ from: 'planner', access_token: TOKEN });
    assertEquals([before.ready, before.member, before.invite], [true, false, true]);
    // المفتوحة لكل عضو تُعرض مفتوحة بعبور
    assertEquals(before.apps.find((a: any) => a.key === 'sspdf').open, true);
    (db as any).schema = real;
    const joined: any = await ECO.toolJoin({ from: 'planner', access_token: TOKEN });
    assertEquals([joined.member, joined.invite], [true, false]);
    assertEquals(await ECO.toolState({ from: 'planner', access_token: 'bad' }), { success: true, ready: false, member: false });
    let code = '';
    try { await ECO.toolJoin({ from: 'planner', access_token: 'bad' }); } catch (e: any) { code = e.code; }
    assertEquals(code, 'eco_auth');
  } finally { restore(); }
});

// ── لمن هذه التذكرة؟ (علاج التباس الهوية، قرار المالك 2026-12-06) ──
const OTHER = 'goodotheraaa.bbbbbbbbbbbb.cccccccccccc';
const UNKNOWN = { success: true, known: false };

Deno.test('eco.whose: التذكرة للحساب الداخل نفسه same، ولغيره يُعاد بريد صاحبها، ولا تُحرق في الحالين', opts, async () => {
  const restore = install();
  try {
    const t = await mint({});
    assertEquals(await ECO.whose({ app: 'sspdf', ticket: t.ticket, access_token: TOKEN }), { success: true, known: true, same: true });
    assertEquals(await ECO.whose({ app: 'sspdf', ticket: t.ticket, access_token: OTHER }), { success: true, known: true, same: false, email: 'a@x.sa' });
    // السؤال لم يحرقها: تُستبدل بعده مرة واحدة، ثم لا يُعرف عنها شيء
    assertEquals(await ECO.redeem({ app: 'sspdf', ticket: t.ticket }), { success: true, ok: true, token_hash: 'TH:a@x.sa' });
    assertEquals(await ECO.whose({ app: 'sspdf', ticket: t.ticket, access_token: OTHER }), UNKNOWN);
  } finally { restore(); }
});

Deno.test('eco.whose: بلا جلسة أو بتذكرة فاسدة أو لأداة أخرى أو قبل الترحيل جوابه واحد، ولا بريد فيه', opts, async () => {
  const restore = install();
  try {
    const t = await mint({});
    for (const b of [{ app: 'sspdf', ticket: t.ticket }, { app: 'sspdf', ticket: t.ticket, access_token: 'bad' }, { app: 'sspdf', ticket: 'x', access_token: OTHER },
      { app: 'planner', ticket: t.ticket, access_token: OTHER }, { app: 'leaders', ticket: t.ticket, access_token: OTHER }, { app: 'sspdf', ticket: t.ticket, access_token: OTHER, verifier: 7 }])
      assertEquals(await ECO.whose(b), UNKNOWN);
    mem.owner = false;
    assertEquals(await ECO.whose({ app: 'sspdf', ticket: t.ticket, access_token: OTHER }), UNKNOWN);
  } finally { restore(); }
});

Deno.test('eco.whose: المربوطة تُسأل بسرها وحده، ووجهة فُتح عبورها لا تُسأل عن غير المربوطة', opts, async () => {
  const restore = install();
  try {
    const t = await mint({ challenge: await challengeOf(V) }, OPEN);
    assertEquals(await ECO.whose({ app: 'sspdf', ticket: t.ticket, access_token: OTHER, verifier: V }, OPEN), { success: true, known: true, same: false, email: 'a@x.sa' });
    assertEquals(await ECO.whose({ app: 'sspdf', ticket: t.ticket, access_token: OTHER, verifier: 'w'.repeat(43) }, OPEN), UNKNOWN);
    assertEquals(await ECO.whose({ app: 'sspdf', ticket: t.ticket, access_token: OTHER }, OPEN), UNKNOWN);
  } finally { restore(); }
});

// ── القادة وجهة (المرحلة 3 من علاج التباس الهوية): إثبات معتم للمقارنة وتعبئة البريد وحدهما ──
Deno.test('eco.from: الإثبات معتم لا يُقرأ منه البريد، ويُفتح في مهلته وحدها، وأي عبث جوابه واحد', async () => {
  const { ECO_PROOF_RE, ECO_PROOF_TTL_MS } = await import('./eco.js');
  const now = Date.now();
  const pr = await ECO.sealProof('a@x.sa', 'sspdf', now);
  assert(ECO_PROOF_RE.test(pr));
  assert(!pr.includes('a@x') && !atob(pr.replace(/-/g, '+').replace(/_/g, '/')).includes('a@x.sa'), 'البريد لا يظهر في الإثبات');
  assert(pr !== await ECO.sealProof('a@x.sa', 'sspdf', now), 'كل إثبات فريد');
  assertEquals(await ECO.openProof(pr, now + 1000), { email: 'a@x.sa', from: 'sspdf' });
  assertEquals(await ECO.from({ proof: pr }), { success: true, known: true, email: 'a@x.sa', from: 'sspdf' });
  assertEquals(await ECO.openProof(pr, now + ECO_PROOF_TTL_MS + 1), null);
  const bent = pr.slice(0, -2) + (pr.endsWith('AA') ? 'BB' : 'AA');
  for (const bad of [bent, pr.slice(4), '', 'x', null, undefined, 7, pr + '=']) assertEquals(await ECO.from({ proof: bad }), UNKNOWN);
  // أداة غير معروفة أو القادة نفسه مصدرًا: لا يُفتح
  assertEquals(await ECO.openProof(await ECO.sealProof('a@x.sa', 'leaders', now), now), null);
  assertEquals(await ECO.openProof(await ECO.sealProof('a@x.sa', 'nope', now), now), null);
});

Deno.test('eco.from.me: الحساب نفسه same بلا بريد في الرد، ولغيره يُعاد بريد الإثبات، والفاسد جوابه واحد', opts, async () => {
  const restore = install();
  try {
    const pr = await ECO.sealProof('a@x.sa', 'planner');
    assertEquals(await ECO.fromMe({ id: 'p1', email: 'A@X.sa' }, { proof: pr }), { success: true, known: true, same: true });
    assertEquals(await ECO.fromMe({ id: 'demo', email: 'b@x.sa', is_demo: true }, { proof: pr }), { success: true, known: true, same: false, email: 'a@x.sa', from: 'planner' });
    assertEquals(await ECO.fromMe({ id: 'p1', email: 'a@x.sa' }, { proof: 'x' }), UNKNOWN);
  } finally { restore(); }
});

Deno.test('eco.tool.state: يحمل إثبات صاحب الجلسة لرابط القادة، وبلا جلسة لا إثبات', opts, async () => {
  const restore = install();
  try {
    const s: any = await ECO.toolState({ from: 'sspdf', access_token: TOKEN });
    assertEquals(await ECO.openProof(s.proof), { email: 'a@x.sa', from: 'sspdf' });
    assertEquals('proof' in (await ECO.toolState({ from: 'sspdf', access_token: 'x' }) as any), false);
  } finally { restore(); }
});
