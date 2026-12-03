// ربط تذكرة العبور بمتصفح الوجهة (المرحلة 5أ، supabase/functions/leaders-api/eco.ts): الإصدار ببصمة السر، والاستبدال بالسر
// نفسه، وغير المربوطة كما كانت، وعنوان الأداة من سجل المنظومة. يُشغَّل الخادم نفسه على قاعدة في الذاكرة، بلا شبكة.
// النسخة التي تعمل في Deno مع الخادم: supabase/functions/leaders-api/eco_bind_test.ts.
import { webcrypto } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SITES } from '../../supabase/functions/_shared/sites.js';

const C = globalThis.crypto?.subtle ? globalThis.crypto : webcrypto;
const b64u = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const sha = async (s) => new Uint8Array(await C.subtle.digest('SHA-256', new TextEncoder().encode(s)));

// قاعدة في الذاكرة: التذاكر ببصمتها كما تحفظها eco_ticket_issue، وتُحرق عند أول استبدال كما تفعل eco_ticket_redeem
const mem = vi.hoisted(() => ({ tickets: new Map(), apps: {}, appsError: null, audits: [] }));
vi.mock('../../supabase/functions/leaders-api/core.ts', () => {
  const rpc = async (name, a) => {
    if (name === 'eco_member_state') return { data: { member: true, apps: [{ key: 'planner', gate: 'free' }, { key: 'sspdf', gate: 'free' }] }, error: null };
    if (name === 'eco_ticket_issue') { mem.tickets.set(a.p_hash, { app: a.p_app, email: a.p_email }); return { data: { ok: true, url: mem.apps[a.p_app]?.url }, error: null }; }
    if (name === 'eco_ticket_redeem') {
      const t = mem.tickets.get(a.p_hash);
      if (!t || t.app !== a.p_app) return { data: { ok: false }, error: null };
      mem.tickets.delete(a.p_hash);
      return { data: { ok: true, email: t.email, entitled: true }, error: null };
    }
    if (name === 'eco_auth_account' || name === 'eco_planner_account') return { data: 'exists', error: null };
    return { data: null, error: { message: 'unknown rpc ' + name } };
  };
  const from = (table) => {
    let key = null;
    const q = { select: () => q, eq: (_c, v) => { key = v; return q; }, limit: async () => ({ data: [], error: null }),
      maybeSingle: async () => (table === 'eco_apps' ? (mem.appsError ? { data: null, error: mem.appsError } : { data: mem.apps[key] || null, error: null }) : { data: null, error: null }) };
    return q;
  };
  const db = { from, schema: () => ({ rpc, from }),
    auth: { getUser: async (tok) => (tok.startsWith('good') ? { data: { user: { id: 'u1', email: 'A@x.sa', email_confirmed_at: 'now' } }, error: null } : { data: null, error: { message: 'bad' } }),
      admin: { generateLink: async ({ email }) => ({ data: { properties: { hashed_token: 'TH:' + email } }, error: null }), createUser: async () => ({ error: null }) } } };
  class Fail extends Error { constructor(m, status = 400, code = 'error') { super(m); this.status = status; this.code = code; } }
  const hash = async (v) => Buffer.from(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode('pepper:' + v))).toString('hex');
  const randomToken = () => Buffer.from(globalThis.crypto.getRandomValues(new Uint8Array(32))).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return { db, Fail, hash, randomToken, audit: async (...a) => { mem.audits.push(a); } };
});
const ECO = await import('../../supabase/functions/leaders-api/eco.ts');
const { ecoHopOpen } = await import('../../supabase/functions/leaders-api/eco.js');

const TOKEN = 'goodaaaaaaaa.bbbbbbbbbbbb.cccccccccccc';
const V = 'v'.repeat(43);
const NO = { success: true, ok: false };
const mint = (extra = {}, hop) => ECO.toolTicket({ from: 'planner', access_token: TOKEN, app: 'sspdf', ...extra }, hop);
const P = { id: 'p1', email: 'a@x.sa', status: 'enrolled', email_verified_at: '2026-12-01T00:00:00Z' };
// قائمة الإذن في الإنتاج فارغة. الاختبار يمرر قائمة فيها الوجهة إلى الدالة نفسها، ولا يغيّر قائمة الخادم
const OPEN = new Set(['planner', 'sspdf']);
const code = (p) => p.then(() => null, (e) => [e.status, e.code]);

beforeEach(() => {
  mem.tickets.clear(); mem.audits.length = 0; mem.appsError = null;
  mem.apps = { leaders: { url: 'https://leaders.example', connected: true }, planner: { url: 'https://planner.example', connected: true }, sspdf: { url: 'https://sspdf.example', connected: true } };
});

describe('ربط التذكرة بمتصفح الوجهة (5أ)', () => {
  it('مربوطة تُصدر ببصمة السر وتُستبدل بالسر نفسه مرة واحدة', async () => {
    const challenge = b64u(await sha(V));
    const t = await mint({ challenge }, OPEN);
    expect(t).toMatchObject({ success: true, url: 'https://sspdf.example' });
    expect(t.ticket).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(await ECO.redeem({ app: 'sspdf', ticket: t.ticket, verifier: V })).toEqual({ success: true, ok: true, token_hash: 'TH:a@x.sa' });
    expect(await ECO.redeem({ app: 'sspdf', ticket: t.ticket, verifier: V })).toEqual(NO);
  });
  it('مربوطة بلا سر لا تُستبدل، وتبقى صالحة لصاحب السر', async () => {
    const t = await mint({ challenge: b64u(await sha(V)) }, OPEN);
    expect(await ECO.redeem({ app: 'sspdf', ticket: t.ticket })).toEqual(NO);
    expect((await ECO.redeem({ app: 'sspdf', ticket: t.ticket, verifier: V })).ok).toBe(true);
  });
  it('مربوطة بسر غير سرها أو بسر فاسد الشكل لا تُستبدل', async () => {
    const t = await mint({ challenge: b64u(await sha(V)) }, OPEN);
    expect(await ECO.redeem({ app: 'sspdf', ticket: t.ticket, verifier: 'w'.repeat(43) })).toEqual(NO);
    for (const bad of ['short', 'v'.repeat(129), 'v'.repeat(42) + '+', 7, '']) expect(await ECO.redeem({ app: 'sspdf', ticket: t.ticket, verifier: bad })).toEqual(NO);
    expect(await ECO.redeem({ app: 'planner', ticket: t.ticket, verifier: V })).toEqual(NO);
    expect((await ECO.redeem({ app: 'sspdf', ticket: t.ticket, verifier: V })).ok).toBe(true);
  });
  it('غير المربوطة كما كانت: تُستبدل بلا سر، ولا تُستبدل بسر', async () => {
    const a = await mint();
    expect((await ECO.redeem({ app: 'sspdf', ticket: a.ticket })).ok).toBe(true);
    const b = await mint();
    expect(await ECO.redeem({ app: 'sspdf', ticket: b.ticket, verifier: V })).toEqual(NO);
  });
  it('بصمة فاسدة الشكل تُرفض بـ400 ولا تُصدر تذكرة، من الأداة ومن القادة', async () => {
    for (const bad of ['', 'short', 'A'.repeat(44), 'A'.repeat(42) + '=', 5, {}]) expect(await code(mint({ challenge: bad }))).toEqual([400, 'invalid']);
    expect(await code(ECO.ticket(P, { app: 'sspdf', challenge: 'bad' }))).toEqual([400, 'invalid']);
    expect(mem.tickets.size).toBe(0);
  });
  it('تذكرة القادة تقبل البصمة نفسها', async () => {
    const t = await ECO.ticket(P, { app: 'planner', challenge: b64u(await sha(V)) }, OPEN);
    expect(await ECO.redeem({ app: 'planner', ticket: t.ticket })).toEqual(NO);
    expect((await ECO.redeem({ app: 'planner', ticket: t.ticket, verifier: V })).ok).toBe(true);
    const u = await ECO.ticket(P, { app: 'planner' });
    expect((await ECO.redeem({ app: 'planner', ticket: u.ticket })).ok).toBe(true);
  });
  it('eco.origin: عنوان الأداة المعروفة من السجل، وغير المعروفة وغير الموصولة null', async () => {
    expect(await ECO.origin({ app: 'planner', to: 'sspdf' }, OPEN)).toEqual({ success: true, url: 'https://planner.example' });
    expect(await ECO.origin({ app: 'sspdf', to: 'planner' }, OPEN)).toEqual({ success: true, url: 'https://sspdf.example' });
    for (const app of ['matrix', 'nope', '', undefined, 5]) expect(await ECO.origin({ app, to: 'sspdf' }, OPEN)).toEqual({ success: true, url: null });
    mem.apps.sspdf.connected = false;
    expect(await ECO.origin({ app: 'sspdf', to: 'planner' }, OPEN)).toEqual({ success: true, url: null });
    mem.apps.planner.url = 'javascript:alert(1)';
    expect(await ECO.origin({ app: 'planner', to: 'sspdf' }, OPEN)).toEqual({ success: true, url: null });
  });
  it('eco.origin: تعذّر قراءة السجل يعيد عنوان الأداة الثابت', async () => {
    mem.appsError = { message: 'down' };
    expect(await ECO.origin({ app: 'planner', to: 'sspdf' }, OPEN)).toEqual({ success: true, url: 'https://planner.sunkvalue.com' });
    expect(await ECO.origin({ app: 'nope', to: 'sspdf' }, OPEN)).toEqual({ success: true, url: null });
  });
  it('eco.origin للقادة (5ب): عنوانه من السجل، وغير الموصول وغير https null، وتعذّر السجل يعيد عنوانه الثابت', async () => {
    const q = { app: 'leaders', to: 'sspdf' };
    expect(await ECO.origin(q, OPEN)).toEqual({ success: true, url: 'https://leaders.example' });
    mem.apps.leaders.url = 'http://leaders.example';
    expect(await ECO.origin(q, OPEN)).toEqual({ success: true, url: null });
    mem.apps.leaders = { url: 'https://leaders.example', connected: false };
    expect(await ECO.origin(q, OPEN)).toEqual({ success: true, url: null });
    delete mem.apps.leaders;
    expect(await ECO.origin(q, OPEN)).toEqual({ success: true, url: null });
    mem.appsError = { message: 'down' };
    expect(await ECO.origin(q, OPEN)).toEqual({ success: true, url: SITES.leaders });
  });
  // ── الخادم يفرض قائمة الإذن (المراجعة الأمنية 2026-12-03) ──
  it('قائمة الإذن: محضة، لا تفتح إلا لمفتاح مذكور في قائمة', () => {
    expect(ecoHopOpen(new Set(), 'sspdf')).toBe(false);
    expect(ecoHopOpen(new Set(['sspdf']), 'sspdf')).toBe(true);
    expect(ecoHopOpen(new Set(['sspdf']), 'planner')).toBe(false);
    for (const bad of [undefined, null, '', 5, {}, ['sspdf']]) expect(ecoHopOpen(new Set(['sspdf']), bad)).toBe(false);
    for (const bad of [undefined, null, ['sspdf'], { has: () => true }]) expect(ecoHopOpen(bad, 'sspdf')).toBe(false);
  });
  it('القائمة فارغة (حال الإنتاج): eco.origin يعيد null لكل أداة ولكل وجهة، ولو تعذّر السجل', async () => {
    for (const app of ['leaders', 'planner', 'sspdf', 'matrix', 'nope', '', undefined])
      for (const to of ['leaders', 'planner', 'sspdf', 'matrix', '', undefined, 5, {}])
        expect(await ECO.origin({ app, to })).toEqual({ success: true, url: null });
    mem.appsError = { message: 'down' };
    expect(await ECO.origin({ app: 'leaders', to: 'sspdf' })).toEqual({ success: true, url: null });
    expect(await ECO.origin({ app: 'planner' })).toEqual({ success: true, url: null });
  });
  it('القائمة فارغة (حال الإنتاج): التذكرة المربوطة تُرفض بالرفض العام ولا تُحفظ، وغير المربوطة كما كانت', async () => {
    const challenge = b64u(await sha(V));
    expect(await code(mint({ challenge }))).toEqual([400, 'eco_failed']);
    expect(await code(ECO.ticket(P, { app: 'planner', challenge }))).toEqual([400, 'eco_failed']);
    expect(await code(ECO.ticket(P, { app: 'sspdf', challenge }))).toEqual([400, 'eco_failed']);
    expect([mem.tickets.size, mem.audits.length]).toEqual([0, 0]);
    expect((await ECO.redeem({ app: 'sspdf', ticket: (await mint()).ticket })).ok).toBe(true);
    expect((await ECO.redeem({ app: 'planner', ticket: (await ECO.ticket(P, { app: 'planner' })).ticket })).ok).toBe(true);
  });
  it('وجهة في القائمة: عنوان المصدر يُجاب لها وحدها، والتذكرة المربوطة تصدر إليها وحدها', async () => {
    const only = new Set(['sspdf']);
    expect(await ECO.origin({ app: 'leaders', to: 'sspdf' }, only)).toEqual({ success: true, url: 'https://leaders.example' });
    expect(await ECO.origin({ app: 'planner', to: 'sspdf' }, only)).toEqual({ success: true, url: 'https://planner.example' });
    expect(await ECO.origin({ app: 'leaders', to: 'planner' }, only)).toEqual({ success: true, url: null });
    expect(await ECO.origin({ app: 'leaders' }, only)).toEqual({ success: true, url: null });
    expect(await ECO.origin({ app: 'sspdf', to: 'sspdf' }, only)).toEqual({ success: true, url: null });
    const challenge = b64u(await sha(V));
    const t = await mint({ challenge }, only);
    expect((await ECO.redeem({ app: 'sspdf', ticket: t.ticket, verifier: V })).ok).toBe(true);
    expect(await code(ECO.ticket(P, { app: 'planner', challenge }, only))).toEqual([400, 'eco_failed']);
    const k = await ECO.ticket(P, { app: 'sspdf', challenge }, only);
    expect((await ECO.redeem({ app: 'sspdf', ticket: k.ticket, verifier: V })).ok).toBe(true);
  });
  it('eco.ticket من القادة: البريد غير الموثق لا يعبر، مربوطة كانت التذكرة أو غير مربوطة', async () => {
    for (const v of [null, undefined, '']) {
      const p = { ...P, email_verified_at: v };
      expect(await code(ECO.ticket(p, { app: 'planner' }))).toEqual([403, 'unverified']);
      expect(await code(ECO.ticket(p, { app: 'planner', challenge: b64u(await sha(V)) }, OPEN))).toEqual([403, 'unverified']);
    }
    expect(mem.tickets.size).toBe(0);
    expect(await code(ECO.ticket({ ...P, is_demo: true }, { app: 'planner' }))).toEqual([400, 'demo']);
  });
  it('قائمة الإذن في الخادم فارغة، والموزّع لا يمرر قائمة: الأفعال الثلاثة بمعاملاتها وحدها', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const root = join(__dirname, '../..');
    const eco = readFileSync(join(root, 'supabase/functions/leaders-api/eco.ts'), 'utf8');
    expect(eco).toContain('const ECO_HOP = new Set<string>();');
    expect(eco.match(/ECO_HOP\.(add|delete|clear)|export\s+(const|let|var)\s+ECO_HOP|export\s*\{[^}]*ECO_HOP/g)).toBeNull();
    const index = readFileSync(join(root, 'supabase/functions/leaders-api/index.ts'), 'utf8');
    for (const line of ["'eco.origin': (b) => ECO.origin(b),", "'eco.tool.ticket': (b) => ECO.toolTicket(b),", "'eco.ticket': (p, b) => ECO.ticket(p, b),"]) expect(index).toContain(line);
  });
  it('حال القادة (5ب): كل أداة تحمل hop وهو false ما دامت قائمة الإذن فارغة، وعنوانها كما في السجل بلا تكرار', async () => {
    const s = await ECO.state(P);
    expect(s).toMatchObject({ success: true, ready: true, member: true });
    expect(s.apps).toEqual([{ key: 'planner', gate: 'free', hop: false }, { key: 'sspdf', gate: 'free', hop: false }]);
    expect(await ECO.state({ id: 'p2', email: 'd@x.sa', status: 'enrolled', is_demo: true })).toEqual({ success: true, ready: false, member: false });
  });
  it('حال الأداة: كل أداة تحمل hop، وهو false ما دامت قائمة الإذن فارغة، فالعبور بالتذكرة كما كان', async () => {
    for (const from of ['planner', 'sspdf']) {
      const s = await ECO.toolState({ from, access_token: TOKEN });
      expect(s).toMatchObject({ success: true, ready: true, member: true });
      expect(s.apps.length).toBeGreaterThan(0);
      for (const app of s.apps) expect([app.key, app.hop]).toEqual([app.key, false]);
    }
  });
  it('الفعل مفتوح ومصنف قراءة', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const root = join(__dirname, '../..');
    expect(readFileSync(join(root, 'supabase/functions/leaders-api/index.ts'), 'utf8')).toContain("'eco.origin': (b) => ECO.origin(b),");
    const { LEADERS_READS, NO_REPLAY } = await import('../../supabase/functions/_shared/action-kinds.js');
    expect(LEADERS_READS.has('eco.origin')).toBe(true);
    expect(NO_REPLAY.has('eco.origin')).toBe(false);
  });
});
