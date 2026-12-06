// SSPDF يستقبل تذكرة العبور من المنظومة (SSPDF/src/lib/ecoSso.js): تُمسح من العنوان قبل الطلب، وتُستبدل مرة واحدة عند
// دالة المشروع نفسه، وأي فشل لا يرمي ولا يدخل. الاختبار هنا لأن مجلد SSPDF بلا مشغّل اختبارات.
import { beforeEach, describe, expect, it } from 'vitest';
import { webcrypto } from 'node:crypto';
import { ECO_HOP_FAIL, ECO_SWITCH_FAIL, ecoChoice, resolveEcoChoice, ECO_INTENT_KEY, ECO_INTENT_TTL, ECO_PKCE_KEY, ECO_PKCE_TTL, _resetEcoHop, clearEcoVerifier, consumeEcoHop, consumeEcoSso, ecoChallenge, ecoLinger, ecoOutcome, ecoRedeeming,
  newEcoVerifier, saveEcoVerifier, saveEcoIntent, stashEcoHop, stashEcoTicket, takeEcoHop, takeEcoIntent, takeEcoNotice, takeEcoTicket, takeEcoVerifier } from '../../SSPDF/src/lib/ecoSso.js';

const T = 'A'.repeat(43);
function env(hash, { redeem, verify, session = null } = {}) {
  const log = { replaced: [], fetched: [], verified: [] };
  const win = { location: { hash, pathname: '/', search: '' },
    history: { state: null, replaceState: (_s, _t, u) => { log.replaced.push(u); win.location.hash = u.includes('#') ? '#' + u.split('#')[1] : ''; } } };
  const client = { auth: { getSession: async () => ({ data: { session } }), verifyOtp: async (a) => { log.verified.push(a); return verify || { data: { session: { user: {} } }, error: null }; } } };
  const fetchImpl = async (u, o) => { log.fetched.push({ u, o, body: JSON.parse(o.body), hashAtFetch: win.location.hash }); return { json: async () => redeem || { success: true, ok: true, token_hash: 'TH' } }; };
  return { log, client, opts: { win, fetchImpl, url: 'https://proj.supabase.co/', key: 'ANON' } };
}

describe('SSPDF: الدخول من المنظومة', () => {
  it('التذكرة تُفصل وحدها وتبقى بقية العنوان', () => {
    expect(takeEcoTicket('#p=1&eco=' + T)).toEqual({ ticket: T, found: true, rest: 'p=1' });
    expect(takeEcoTicket('#eco=short')).toEqual({ ticket: null, found: true, rest: '' });
    expect(takeEcoTicket('#p=1').found).toBe(false);
    expect(takeEcoTicket(undefined).found).toBe(false);
  });
  it('دخول ناجح: تُمسح التذكرة قبل الطلب، والطلب eco.redeem لـsspdf بلا كوكيز، ثم magiclink', async () => {
    const { log, client, opts } = env('#p=1&eco=' + T);
    expect(await consumeEcoSso(client, opts)).toBe(true);
    expect(log.replaced).toEqual(['/#p=1']);
    expect(log.fetched[0].hashAtFetch).toBe('#p=1');
    expect(log.fetched[0].u).toBe('https://proj.supabase.co/functions/v1/leaders-api');
    expect(log.fetched[0].body).toEqual({ action: 'eco.redeem', app: 'sspdf', ticket: T });
    expect(log.fetched[0].o.credentials).toBe('omit');
    expect(log.verified).toEqual([{ token_hash: 'TH', type: 'magiclink' }]);
  });
  it('الرفض والتذكرة الفاسدة وانقطاع الشبكة وغياب العميل: لا دخول ولا رمي', async () => {
    let e = env('#eco=' + T, { redeem: { success: true, ok: false } });
    expect(await consumeEcoSso(e.client, e.opts)).toBe(false);
    expect(e.log.verified).toEqual([]);
    e = env('#eco=bad');
    expect(await consumeEcoSso(e.client, e.opts)).toBe(false);
    expect([e.log.replaced.length, e.log.fetched.length]).toEqual([1, 0]);
    e = env('#eco=' + T);
    expect(await consumeEcoSso(e.client, { ...e.opts, fetchImpl: async () => { throw new TypeError('x'); } })).toBe(false);
    e = env('#eco=' + T);
    expect(await consumeEcoSso(null, e.opts)).toBe(false);
    expect([e.log.replaced.length, e.log.fetched.length]).toEqual([1, 0]);
    e = env('#eco=' + T, { verify: { data: null, error: { message: 'x' } } });
    expect(await consumeEcoSso(e.client, e.opts)).toBe(false);
  });
  it('بلا تذكرة لا يمس العنوان ولا يطلب شيئًا', async () => {
    const e = env('#p=1');
    expect(await consumeEcoSso(e.client, e.opts)).toBe(false);
    expect([e.log.replaced.length, e.log.fetched.length]).toEqual([0, 0]);
  });
  it('الجلسة القائمة: تُمسح التذكرة ولا تُستبدل، ويُسأل الخادم لمن هي بالتذكرة والجلسة، والحساب نفسه يبقى بلا خيار', async () => {
    const e = env('#p=1&eco=' + T, { session: { access_token: 'tok.en.jwt', user: { id: 'u1', email: 'A@x.sa' } }, redeem: { success: true, known: true, same: true } });
    expect(await consumeEcoSso(e.client, e.opts)).toBe(false);
    expect(e.log.replaced).toEqual(['/#p=1']);
    expect(e.log.fetched.map((f) => f.body)).toEqual([{ action: 'eco.whose', app: 'sspdf', ticket: T, access_token: 'tok.en.jwt' }]);
    expect([e.log.fetched[0].hashAtFetch, e.log.fetched[0].o.credentials, e.log.verified.length, ecoOutcome(), ecoChoice()]).toEqual(['#p=1', 'omit', 0, 'kept', null]);
  });
  it('الجلسة القائمة: السؤال الذي لم يُجب أو أجيب بغير اختلاف صريح يبقي الحساب كما هو بلا خيار', async () => {
    const session = { access_token: 'tok.en.jwt', user: { id: 'u1', email: 'a@x.sa' } };
    for (const redeem of [{ success: true, known: false }, { success: false }, { success: true, known: true, same: false }, { success: true, known: true, same: false, email: 'A@X.sa' }, { success: true, known: true, same: 'no', email: 'b@x.sa' }]) {
      _resetEcoHop();
      const e = env('#eco=' + T, { session, redeem });
      expect(await consumeEcoSso(e.client, e.opts)).toBe(false);
      expect([ecoOutcome(), ecoChoice(), e.log.verified.length], JSON.stringify(redeem)).toEqual(['kept', null, 0]);
    }
    _resetEcoHop();
    const e = env('#eco=' + T, { session });
    expect(await consumeEcoSso(e.client, { ...e.opts, fetchImpl: async () => { throw new TypeError('x'); } })).toBe(false);
    expect([ecoOutcome(), ecoChoice()]).toEqual(['kept', null]);
  });
  it('الالتقاط قبل أول رسم: تُمسح التذكرة فورًا وتُستهلك المحفوظة مرة واحدة', async () => {
    const e = env('#p=1&eco=' + T);
    expect(stashEcoTicket(e.opts.win)).toBe(true);
    expect(e.log.replaced).toEqual(['/#p=1']);
    expect(e.opts.win.location.hash).toBe('#p=1');
    expect(e.log.fetched.length).toBe(0);
    expect(await consumeEcoSso(e.client, { ...e.opts, stashed: true })).toBe(true);
    expect(e.log.fetched[0].body).toEqual({ action: 'eco.redeem', app: 'sspdf', ticket: T });
    expect(e.log.replaced.length).toBe(1);
    expect(await consumeEcoSso(e.client, { ...e.opts, stashed: true })).toBe(false);
    expect(e.log.fetched.length).toBe(1);
    const n = env('#p=1');
    expect(stashEcoTicket(n.opts.win)).toBe(false);
    expect(await consumeEcoSso(n.client, { ...n.opts, stashed: true })).toBe(false);
    expect([n.log.replaced.length, n.log.fetched.length]).toEqual([0, 0]);
  });
  it('المحفوظة مع جلسة قائمة لا تُستبدل', async () => {
    const e = env('#eco=' + T, { session: { user: { id: 'u1' } } });
    stashEcoTicket(e.opts.win);
    expect(await consumeEcoSso(e.client, { ...e.opts, stashed: true })).toBe(false);
    expect([e.log.replaced.length, e.log.fetched.map((f) => f.body.action), e.log.verified.length]).toEqual([1, ['eco.whose'], 0]);
  });
  it('الاستبدال بمهلة وبلا إعادة محاولة: الخطأ والمهلة يُرسلان مرة واحدة', async () => {
    for (const status of [500, 503]) {
      const e = env('#eco=' + T);
      let n = 0;
      const fetchImpl = async () => { n += 1; return { status, json: async () => ({ ok: false }) }; };
      expect(await consumeEcoSso(e.client, { ...e.opts, fetchImpl })).toBe(false);
      expect(n).toBe(1);
    }
    const e = env('#eco=' + T);
    let n = 0, signal = null;
    const fetchImpl = (_u, o) => { n += 1; signal = o.signal; return new Promise(() => {}); };
    expect(await consumeEcoSso(e.client, { ...e.opts, fetchImpl, timeoutMs: 15 })).toBe(false);
    expect(n).toBe(1);
    expect(signal.aborted).toBe(true);
    expect(e.log.verified).toEqual([]);
  });
});

// ── حسابان مختلفان عند الوصول (قرار المالك 2026-12-06) ──
describe('SSPDF: تذكرة لحساب آخر والأداة مفتوحة بحساب', () => {
  beforeEach(() => _resetEcoHop());
  const session = { access_token: 'tok.en.jwt', user: { id: 'u1', email: 'Mine@x.sa' } };
  // replies: رد كل فعل. يسجل الخروج والدخول بترتيبهما
  function two({ replies = {}, verify } = {}) {
    const e = env('#eco=' + T, { session, verify });
    e.log.order = [];
    e.client.auth.signOut = async (a) => { e.log.order.push(['signOut', a]); return { error: null }; };
    const v = e.client.auth.verifyOtp;
    e.client.auth.verifyOtp = async (a) => { e.log.order.push(['verifyOtp', a.token_hash]); return v(a); };
    e.opts.fetchImpl = async (_u, o) => { const body = JSON.parse(o.body); e.log.fetched.push({ body }); e.log.order.push([body.action]);
      const r = replies[body.action] ?? (body.action === 'eco.whose' ? { success: true, known: true, same: false, email: 'Other@x.sa' } : { success: true, ok: true, token_hash: 'TH' });
      if (r instanceof Error) throw r;
      return { status: 200, json: async () => r }; };
    return e;
  }
  it('الخيار يُعلَّق بالحسابين ولا يُستبدل شيء ولا يخرج أحد', async () => {
    const e = two();
    expect(await consumeEcoSso(e.client, e.opts)).toBe(false);
    expect([ecoOutcome(), ecoChoice(), e.log.order]).toEqual(['choice', { email: 'other@x.sa', mine: 'mine@x.sa' }, [['eco.whose']]]);
  });
  it('البقاء: لا طلب ولا خروج، والخيار يزول', async () => {
    const e = two();
    await consumeEcoSso(e.client, e.opts);
    expect(await resolveEcoChoice(e.client, 'stay', e.opts)).toBe('kept');
    expect([ecoOutcome(), ecoChoice(), e.log.order.length]).toEqual(['kept', null, 1]);
    // ولا خيار بعده: نداء ثانٍ لا يفعل شيئًا
    expect(await resolveEcoChoice(e.client, 'switch', e.opts)).toBe('kept');
    expect(e.log.order.length).toBe(1);
  });
  it('الإكمال بحساب المصدر: تُستبدل التذكرة أولًا، ثم خروج محلي، ثم دخول بها مرة واحدة', async () => {
    const e = two();
    await consumeEcoSso(e.client, e.opts);
    expect(await resolveEcoChoice(e.client, 'switch', e.opts)).toBe('ok');
    expect(e.log.order).toEqual([['eco.whose'], ['eco.redeem'], ['signOut', { scope: 'local' }], ['verifyOtp', 'TH']]);
    expect(e.log.fetched[1].body).toEqual({ action: 'eco.redeem', app: 'sspdf', ticket: T });
    expect([ecoOutcome(), ecoChoice(), ecoRedeeming()]).toEqual(['ok', null, false]);
  });
  it('تذكرة لم تعد صالحة: يبقى في حسابه ولا يخرج، والجملة بلا شرطة', async () => {
    for (const bad of [{ success: true, ok: false }, new TypeError('x')]) {
      _resetEcoHop();
      const e = two({ replies: { 'eco.redeem': bad } });
      await consumeEcoSso(e.client, e.opts);
      expect(await resolveEcoChoice(e.client, 'switch', e.opts)).toBe('stale');
      expect([e.log.order.map((o) => o[0]), ecoOutcome(), ecoRedeeming()]).toEqual([['eco.whose', 'eco.redeem'], 'kept', false]);
    }
    expect(ECO_SWITCH_FAIL).not.toMatch(/[—–-]/);
  });
  it('خرج ولم يدخل: الحال failed لتُعرض شاشة الدخول بسطرها', async () => {
    const e = two({ verify: { data: null, error: { message: 'x' } } });
    await consumeEcoSso(e.client, e.opts);
    expect(await resolveEcoChoice(e.client, 'switch', e.opts)).toBe('out');
    expect([ecoOutcome(), ecoRedeeming()]).toEqual(['failed', false]);
  });
  it('المربوطة: السؤال والاستبدال بسرها نفسه', async () => {
    const e = two();
    const store = new Map();
    e.opts.win.sessionStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); } };
    saveEcoVerifier(e.opts.win, 'v'.repeat(43), 'planner', Date.now());
    await consumeEcoSso(e.client, e.opts);
    await resolveEcoChoice(e.client, 'switch', e.opts);
    expect(e.log.fetched.map((f) => [f.body.action, f.body.verifier])).toEqual([['eco.whose', 'v'.repeat(43)], ['eco.redeem', 'v'.repeat(43)]]);
  });
});

// ── العبور الذي تبدؤه الوجهة (المرحلة 5أ): السر في متصفح الوجهة، والتذكرة مربوطة ببصمته ──
const C = 'c'.repeat(43);
const V = 'v'.repeat(43);
const b64u = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const sha = async (v) => b64u(await webcrypto.subtle.digest('SHA-256', new TextEncoder().encode(v)));
// replies: رد كل فعل (جسم، أو دالة). session: جلسة هذه الأداة. origin: أصل الصفحة الحالية.
// intent: نيّة العبور المكتوبة في localStorage هذا الأصل قبل الطلب (مفتاح الأداة، أو null بلا نيّة)
function hop(hash, { session = null, replies = {}, origin = 'https://sspdf.example', intent = 'planner' } = {}) {
  const store = new Map();
  const local = new Map();
  if (intent) local.set(ECO_INTENT_KEY, JSON.stringify({ app: intent, t: Date.now() }));
  const log = { replaced: [], fetched: [], verified: [], went: [] };
  const win = { location: { hash, pathname: '/', search: '', origin, replace: (u) => log.went.push(u) },
    sessionStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); } },
    localStorage: { getItem: (k) => (local.has(k) ? local.get(k) : null), setItem: (k, v) => { local.set(k, String(v)); }, removeItem: (k) => { local.delete(k); } },
    history: { state: null, replaceState: (_s, _t, u) => { log.replaced.push(u); win.location.hash = u.includes('#') ? '#' + u.split('#')[1] : ''; } } };
  const client = { auth: { getSession: async () => ({ data: { session } }), verifyOtp: async (a) => { log.verified.push(a); return { data: { session: { user: {} } }, error: null }; } } };
  const fetchImpl = async (u, o) => {
    const body = JSON.parse(o.body);
    log.fetched.push({ u, o, body, hashAtFetch: win.location.hash, stored: store.get(ECO_PKCE_KEY) || null });
    const r = replies[body.action];
    if (typeof r === 'function') return r(body);
    return { status: 200, json: async () => r ?? { success: true, ok: true, token_hash: 'TH' } };
  };
  return { log, client, win, store, local, opts: { win, fetchImpl, url: 'https://proj.supabase.co/', key: 'ANON', cryptoImpl: webcrypto } };
}
const SESSION = { access_token: 'tok.en.jwt', user: { id: 'u1' } };

describe('SSPDF: العبور الذي تبدؤه الوجهة (5أ)', () => {
  beforeEach(() => _resetEcoHop());

  it('طلب العبور يُفصل وحده، والفاسد يُمسح ولا يُستعمل، و«c» لا تُمسح إلا مع eco-ask', () => {
    expect(takeEcoHop('#p=1&eco-go=planner')).toEqual({ go: 'planner', ask: null, challenge: null, found: true, rest: 'p=1' });
    expect(takeEcoHop('#eco-ask=planner&c=' + C + '&p=1')).toEqual({ go: null, ask: 'planner', challenge: C, found: true, rest: 'p=1' });
    expect(takeEcoHop('#c=' + C + '&eco-ask=planner')).toMatchObject({ ask: 'planner', challenge: C, rest: '' });
    expect(takeEcoHop('#p=1&c=keep')).toEqual({ go: null, ask: null, challenge: null, found: false, rest: 'p=1&c=keep' });
    for (const bad of ['#eco-go=', '#eco-go=Planner', '#eco-go=https://evil.example', '#eco-go=sspdf', '#eco-go=%E0%A4%A', '#eco-ask=planner', '#eco-ask=planner&c=short',
      '#eco-ask=planner&c=' + C + '=', '#eco-ask=sspdf&c=' + C, '#eco-ask=PLANNER&c=' + C, '#eco-go=planner&eco-ask=planner&c=' + C, '#eco-go=planner&eco-go=planner'])
      expect(takeEcoHop(bad), bad).toMatchObject({ go: null, ask: null, challenge: null, found: true, rest: '' });
    expect(takeEcoHop(undefined).found).toBe(false);
  });

  it('السر 32 بايت عشوائية، وبصمته SHA-256 بترميز base64url', async () => {
    const v = newEcoVerifier(webcrypto);
    expect(v).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(newEcoVerifier(webcrypto)).not.toBe(v);
    expect(await ecoChallenge(v, webcrypto)).toBe(await sha(v));
    expect(await ecoChallenge('abc', webcrypto)).toBe('ungWv48Bz-pBQUDeXa4iI7ADYaOWF3qctBD_YfIAFa0');
  });

  it('الوجهة (eco-go): تُمسح من العنوان، ويُحفظ السر، ويُسأل الخادم عن عنوان المصدر، ويُوجَّه إليه ببصمة السر', async () => {
    const e = hop('#p=1&eco-go=planner', { replies: { 'eco.origin': { success: true, url: 'https://planner.example/#x' } } });
    expect(await consumeEcoHop(e.client, { ...e.opts, now: () => 1000 })).toBe('left');
    expect(e.log.replaced).toEqual(['/#p=1']);
    expect(e.log.fetched.length).toBe(1);
    // الوجهة ترسل مفتاحها هي (to): الخادم لا يجيب عن عنوان المصدر إلا لوجهة أذن بعبورها
    expect(e.log.fetched[0].body).toEqual({ action: 'eco.origin', app: 'planner', to: 'sspdf' });
    expect([e.log.fetched[0].hashAtFetch, e.log.fetched[0].o.credentials, e.log.fetched[0].u]).toEqual(['#p=1', 'omit', 'https://proj.supabase.co/functions/v1/leaders-api']);
    const saved = JSON.parse(e.store.get(ECO_PKCE_KEY));
    expect([saved.from, saved.t, Object.keys(saved).sort()]).toEqual(['planner', 1000, ['from', 't', 'v']]);
    expect(saved.v).toMatch(/^[A-Za-z0-9_-]{43}$/);
    // البصمة في الرابط هي SHA-256 للسر المحفوظ، والسر نفسه لا يغادر المتصفح
    expect(e.log.went).toEqual(['https://planner.example/#eco-ask=sspdf&c=' + await sha(saved.v)]);
    expect(JSON.stringify([e.log.went, e.log.fetched.map((f) => f.body)])).not.toContain(saved.v);
    // الصفحة تغادر: شاشة الدخول لا تُعرض ما دامت المهلة قائمة
    expect(ecoRedeeming()).toBe(true);
    // وإن بقيت بعد المهلة: سطر التعذّر على شاشة الدخول وبلا سر محفوظ
    let slept = 0;
    await ecoLinger({ win: e.win, sleep: async (ms) => { slept = ms; } });
    expect([slept > 0, ecoRedeeming(), ecoOutcome(), e.store.has(ECO_PKCE_KEY)]).toEqual([true, false, 'failed', false]);
  });

  it('الوجهة بجلسة قائمة تكمل الدورة ليُسأل لمن التذكرة، وأي تعذّر يبقيها في حسابها بلا سطر', async () => {
    const e = hop('#eco-go=planner', { session: SESSION, replies: { 'eco.origin': { success: true, url: 'https://planner.example/' } } });
    expect(await consumeEcoHop(e.client, e.opts)).toBe('left');
    expect([e.log.fetched.map((f) => f.body.action), e.log.went.length, e.store.has(ECO_PKCE_KEY)]).toEqual([['eco.origin'], 1, true]);
    _resetEcoHop();
    const f = hop('#eco-go=planner', { session: SESSION, replies: { 'eco.origin': { success: true, url: null } } });
    expect(await consumeEcoHop(f.client, f.opts)).toBe('kept');
    expect([f.log.went.length, f.store.size, ecoRedeeming(), ecoOutcome()]).toEqual([0, 0, false, 'kept']);
  });

  it('الوجهة: أي تعذّر (بلا تشفير، بلا عنوان، عنوان غير https أو هذه الأداة نفسها، انقطاع، مهلة، تخزين محجوب) يمحو السر ويعرض الدخول بسطره', async () => {
    const cases = [
      { opts: { cryptoImpl: {} } },
      { opts: { cryptoImpl: null } },
      { replies: { 'eco.origin': { success: true, url: null } } },
      { replies: { 'eco.origin': { success: false, url: 'https://planner.example/' } } },
      { replies: { 'eco.origin': { success: true, url: 'http://planner.example/' } } },
      { replies: { 'eco.origin': { success: true, url: 'javascript:alert(1)' } } },
      { replies: { 'eco.origin': { success: true, url: 'https://sspdf.example/' } } },
      { replies: { 'eco.origin': () => { throw new TypeError('down'); } } },
      { replies: { 'eco.origin': () => new Promise(() => {}) }, opts: { timeoutMs: 15 } },
      { opts: { url: '' } },
      { client: null },
      { storage: 'blocked' },
    ];
    for (const c of cases) {
      _resetEcoHop();
      const e = hop('#eco-go=planner', { replies: c.replies });
      if (c.storage) e.win.sessionStorage.setItem = () => { throw new Error('blocked'); };
      expect(await consumeEcoHop('client' in c ? c.client : e.client, { ...e.opts, ...c.opts }), JSON.stringify(c)).toBe('failed');
      expect([e.log.went.length, e.store.has(ECO_PKCE_KEY), ecoRedeeming(), ecoOutcome(), e.log.replaced]).toEqual([0, false, false, 'failed', ['/']]);
    }
  });

  it('المصدر (eco-ask) بجلسة: تذكرة مربوطة بالبصمة، والتوجيه إلى عنوان الخادم لا إلى ما في الرابط', async () => {
    const e = hop('#p=1&eco-ask=planner&c=' + C + '&url=https://evil.example', { session: SESSION, replies: { 'eco.tool.ticket': { success: true, ticket: T, url: 'https://planner.example/#old' } } });
    expect(await consumeEcoHop(e.client, e.opts)).toBe('left');
    expect(e.log.replaced).toEqual(['/#p=1&url=https://evil.example']);
    expect(e.log.fetched.map((f) => f.body)).toEqual([{ action: 'eco.tool.ticket', from: 'sspdf', access_token: 'tok.en.jwt', app: 'planner', challenge: C }]);
    expect(e.log.fetched[0].hashAtFetch).not.toContain('eco-ask');
    expect(e.log.went).toEqual(['https://planner.example/#eco=' + T]);
    expect([e.store.size, e.local.size, takeEcoNotice()]).toEqual([0, 0, null]);
    // المصدر الذي بقي بعد المهلة يكمل كما هو، بلا سطر تعذّر
    await ecoLinger({ win: e.win, sleep: async () => {} });
    expect([ecoRedeeming(), ecoOutcome()]).toEqual([false, 'none']);
  });

  it('المصدر بلا جلسة، أو تعذّر الإصدار، أو رد بلا عنوان صالح: لا توجيه، ويكمل إقلاعه المعتاد', async () => {
    const cases = [
      { session: null },
      { session: SESSION, replies: { 'eco.tool.ticket': { success: false, message: 'هذه الأداة ليست مفتوحة لك بعد' } } },
      { session: SESSION, replies: { 'eco.tool.ticket': { success: true, ticket: 'bad', url: 'https://planner.example/' } } },
      { session: SESSION, replies: { 'eco.tool.ticket': { success: true, ticket: T, url: 'http://planner.example/' } } },
      { session: SESSION, replies: { 'eco.tool.ticket': { success: true, ticket: T } } },
      { session: SESSION, replies: { 'eco.tool.ticket': () => { throw new TypeError('down'); } } },
      { session: SESSION, replies: { 'eco.tool.ticket': () => new Promise(() => {}) }, opts: { timeoutMs: 15 } },
    ];
    for (const c of cases) {
      _resetEcoHop();
      const e = hop('#eco-ask=planner&c=' + C, c);
      expect(await consumeEcoHop(e.client, { ...e.opts, ...c.opts }), JSON.stringify(c)).toBe('stay');
      expect([e.log.went.length, e.log.fetched.length, ecoRedeeming(), ecoOutcome(), e.log.replaced]).toEqual([0, c.session ? 1 : 0, false, 'none', ['/']]);
      // النيّة لمرة واحدة أيًّا كانت النتيجة. وبلا جلسة لا سطر، وبتعذّر الإصدار سطر واحد: جملة الخادم إن أجاب بها، وإلا العامة
      const said = c.replies?.['eco.tool.ticket']?.message || ECO_HOP_FAIL;
      expect([e.local.size, takeEcoNotice(), takeEcoNotice()], JSON.stringify(c)).toEqual([0, c.session ? said : null, null]);
    }
  });

  it('نيّة العبور: تُكتب { app, t } بمفتاح واحد، وتُقرأ مرة واحدة، وللأداة نفسها، وفي دقيقة', () => {
    const e = hop('', { intent: null });
    expect([ECO_INTENT_KEY, ECO_INTENT_TTL]).toEqual(['eco.intent', 60000]);
    expect(saveEcoIntent(e.win, 'planner', 1000)).toBe(true);
    expect(JSON.parse(e.local.get('eco.intent'))).toEqual({ app: 'planner', t: 1000 });
    expect([takeEcoIntent(e.win, 'planner', 1001), e.local.size, takeEcoIntent(e.win, 'planner', 1001)]).toEqual([true, 0, false]);
    // لأداة أخرى، أو قديمة، أو من المستقبل، أو فاسدة: لا نيّة، وتُحذف في كل حال
    const bad = [['leaders', 1001], ['planner', 61000], ['planner', 999], [undefined, 1001]];
    for (const [app, now] of bad) { saveEcoIntent(e.win, 'planner', 1000); expect([takeEcoIntent(e.win, app, now), e.local.size], String(app) + now).toEqual([false, 0]); }
    expect(takeEcoIntent(e.win, 'planner', 60999 + 1)).toBe(false);
    saveEcoIntent(e.win, 'planner', 1000);
    expect(takeEcoIntent(e.win, 'planner', 60999)).toBe(true);
    for (const raw of ['x', 'null', '{}', '{"app":"planner"}', '{"app":"planner","t":"now"}', '[]']) { e.local.set('eco.intent', raw); expect([takeEcoIntent(e.win, 'planner', 1001), e.local.size], raw).toEqual([false, 0]); }
    // تخزين محجوب: الكتابة false فيجري العبور القديم، والقراءة بلا نيّة، ولا رمي
    const blocked = { get localStorage() { throw new Error('blocked'); } };
    expect([saveEcoIntent(blocked, 'planner'), takeEcoIntent(blocked, 'planner')]).toEqual([false, false]);
    expect(saveEcoIntent({ localStorage: { setItem() { throw new Error('full'); } } }, 'planner')).toBe(false);
  });

  it('المصدر بلا نيّة صالحة (غائبة، لأداة أخرى، قديمة): لا يُسأل الخادم ولا توجيه ولا سطر، ويُمسح الطلب وتُحذف النيّة', async () => {
    const TICKET = { 'eco.tool.ticket': { success: true, ticket: T, url: 'https://planner.example/' } };
    for (const raw of [null, JSON.stringify({ app: 'leaders', t: Date.now() }), JSON.stringify({ app: 'planner', t: Date.now() - 60001 }), JSON.stringify({ app: 'planner', t: Date.now() + 5000 }), 'junk']) {
      _resetEcoHop();
      const e = hop('#p=1&eco-ask=planner&c=' + C, { session: SESSION, replies: TICKET, intent: null });
      if (raw) e.local.set(ECO_INTENT_KEY, raw);
      expect(await consumeEcoHop(e.client, e.opts), String(raw)).toBe('stay');
      expect([e.log.fetched.length, e.log.went.length, e.local.size, e.log.replaced, takeEcoNotice(), ecoRedeeming(), ecoOutcome()]).toEqual([0, 0, 0, ['/#p=1'], null, false, 'none']);
    }
    // النيّة لمرة واحدة: طلب ثانٍ بالرابط نفسه بعد عبور ناجح لا يصدر شيئًا
    _resetEcoHop();
    const e = hop('#eco-ask=planner&c=' + C, { session: SESSION, replies: TICKET });
    expect(await consumeEcoHop(e.client, e.opts)).toBe('left');
    _resetEcoHop();
    e.win.location.hash = '#eco-ask=planner&c=' + C;
    expect(await consumeEcoHop(e.client, e.opts)).toBe('stay');
    expect([e.log.fetched.length, e.log.went.length, takeEcoNotice()]).toEqual([1, 1, null]);
  });

  it('سطر التعذّر: جملة الخادم مقصوصة الأطراف وبحد 200 حرف، والرد الناجح بلا تذكرة صالحة بالجملة العامة', async () => {
    const long = 'س'.repeat(300);
    const cases = [[{ success: false, message: '  محاولات كثيرة. انتظر قليلًا ثم حاول  ' }, 'محاولات كثيرة. انتظر قليلًا ثم حاول'], [{ success: false, message: long }, long.slice(0, 200)],
      [{ success: false, message: '   ' }, ECO_HOP_FAIL], [{ success: false, message: 5 }, ECO_HOP_FAIL], [{ success: true, message: 'لا تُعرض', ticket: 'bad' }, ECO_HOP_FAIL], [null, ECO_HOP_FAIL]];
    for (const [reply, said] of cases) {
      _resetEcoHop();
      const e = hop('#eco-ask=planner&c=' + C, { session: SESSION, replies: { 'eco.tool.ticket': () => ({ status: 400, json: async () => reply }) } });
      expect(await consumeEcoHop(e.client, e.opts)).toBe('stay');
      expect(takeEcoNotice(), JSON.stringify(reply)).toBe(said);
    }
    expect(ECO_HOP_FAIL).toBe('لم يكتمل العبور، أعد المحاولة بعد لحظة');
    expect(ECO_HOP_FAIL).not.toMatch(/[-–—]/);
  });

  it('الفاسد الشكل يُمسح ولا يُستعمل: لا طلب ولا توجيه ولا سطر تعذّر', async () => {
    for (const bad of ['#p=1&eco-go=https://evil.example', '#p=1&eco-go=sspdf', '#p=1&eco-ask=planner&c=short', '#p=1&eco-ask=planner', '#p=1&eco-go=planner&eco-ask=planner&c=' + C]) {
      _resetEcoHop();
      const e = hop(bad, { session: SESSION });
      expect(await consumeEcoHop(e.client, e.opts), bad).toBe('none');
      expect([e.log.replaced, e.log.fetched.length, e.log.went.length, e.store.size, ecoOutcome()]).toEqual([['/#p=1'], 0, 0, 0, 'none']);
    }
    const n = hop('#p=1');
    expect(await consumeEcoHop(n.client, n.opts)).toBe('none');
    expect(n.log.replaced.length).toBe(0);
  });

  it('لا حلقة: توجيه واحد على الأكثر في تحميل الصفحة، والتذكرة أولى من طلب العبور', async () => {
    const a = hop('#eco-go=planner', { replies: { 'eco.origin': { success: true, url: 'https://planner.example/' } } });
    expect(await consumeEcoHop(a.client, a.opts)).toBe('left');
    a.win.location.hash = '#eco-go=planner';
    expect(await consumeEcoHop(a.client, a.opts)).toBe('none');
    a.win.location.hash = '#eco-ask=planner&c=' + C;
    expect(await consumeEcoHop({ auth: { getSession: async () => ({ data: { session: SESSION } }) } }, a.opts)).toBe('none');
    expect([a.log.went.length, a.log.fetched.length]).toEqual([1, 1]);
    // رابط يحمل تذكرة وطلب عبور معًا: يُمسح الطلب وتُستبدل التذكرة وحدها
    _resetEcoHop();
    const b = hop('#eco=' + T + '&eco-go=planner');
    expect(stashEcoHop(b.win)).toBe(true);
    expect(stashEcoTicket(b.win)).toBe(true);
    expect(b.win.location.hash).toBe('');
    expect(await consumeEcoHop(b.client, { ...b.opts, stashed: true })).toBe('none');
    expect(await consumeEcoSso(b.client, { ...b.opts, stashed: true })).toBe(true);
    expect([b.log.went.length, b.log.fetched.map((f) => f.body.action)]).toEqual([0, ['eco.redeem']]);
  });

  it('الالتقاط قبل أول رسم: يُمسح الطلب فورًا ويُستهلك المحفوظ مرة واحدة', async () => {
    const e = hop('#p=1&eco-ask=planner&c=' + C, { session: SESSION, replies: { 'eco.tool.ticket': { success: true, ticket: T, url: 'https://planner.example' } } });
    expect(stashEcoHop(e.win)).toBe(true);
    expect([e.log.replaced, e.win.location.hash, e.log.fetched.length]).toEqual([['/#p=1'], '#p=1', 0]);
    expect(stashEcoTicket(e.win)).toBe(false);
    expect(await consumeEcoHop(e.client, { ...e.opts, stashed: true })).toBe('left');
    expect(e.log.went).toEqual(['https://planner.example#eco=' + T]);
    _resetEcoHop();
    expect(await consumeEcoHop(e.client, { ...e.opts, stashed: true })).toBe('none');
    const n = hop('#p=1');
    expect(stashEcoHop(n.win)).toBe(false);
  });

  it('الاستبدال: السر المحفوظ يُرسل مرة واحدة ويُحذف قبل الطلب', async () => {
    const e = hop('#eco=' + T);
    saveEcoVerifier(e.win, V, 'planner', Date.now());
    expect(await consumeEcoSso(e.client, e.opts)).toBe(true);
    expect(e.log.fetched[0].body).toEqual({ action: 'eco.redeem', app: 'sspdf', ticket: T, verifier: V });
    expect(e.log.fetched[0].stored).toBe(null);
    expect(e.store.has(ECO_PKCE_KEY)).toBe(false);
    // تذكرة ثانية في التبويب نفسه: بلا سر، كما كانت
    e.win.location.hash = '#eco=' + T;
    expect(await consumeEcoSso(e.client, e.opts)).toBe(true);
    expect(e.log.fetched[1].body).toEqual({ action: 'eco.redeem', app: 'sspdf', ticket: T });
  });

  it('الاستبدال: السر القديم أو الفاسد يُهمل ويُحذف، والجلسة القائمة تحذفه ولا تستبدل', async () => {
    const stale = hop('#eco=' + T);
    saveEcoVerifier(stale.win, V, 'planner', Date.now() - ECO_PKCE_TTL - 1);
    expect(await consumeEcoSso(stale.client, stale.opts)).toBe(true);
    expect(stale.log.fetched[0].body).toEqual({ action: 'eco.redeem', app: 'sspdf', ticket: T });
    expect(stale.store.size).toBe(0);
    for (const raw of ['{', '{"v":"short","t":' + Date.now() + '}', '{"v":"' + V + '"}', '{"v":"' + V + '","t":' + (Date.now() + 60000) + '}', 'null']) {
      const e = hop('#eco=' + T);
      e.store.set(ECO_PKCE_KEY, raw);
      expect(await consumeEcoSso(e.client, e.opts)).toBe(true);
      expect([e.log.fetched[0].body.verifier, e.store.size], raw).toEqual([undefined, 0]);
    }
    const kept = hop('#eco=' + T, { session: SESSION });
    saveEcoVerifier(kept.win, V, 'planner', Date.now());
    expect(await consumeEcoSso(kept.client, kept.opts)).toBe(false);
    // الجلسة القائمة تحذف السر ولا تستبدل: سؤالها «لمن التذكرة» يحمل السر، ولا يتبعه استبدال
    expect([kept.log.fetched.map((f) => [f.body.action, f.body.verifier]), kept.store.size, kept.log.verified?.length ?? 0]).toEqual([[['eco.whose', V]], 0, 0]);
    // القراءة تحذف، والحذف لا يرمي على تخزين محجوب
    const t = hop('');
    saveEcoVerifier(t.win, V, 'planner', 5);
    expect([takeEcoVerifier(t.win, 6), takeEcoVerifier(t.win, 6)]).toEqual([V, null]);
    expect(() => clearEcoVerifier({ get sessionStorage() { throw new Error('blocked'); } })).not.toThrow();
    expect(takeEcoVerifier({ get sessionStorage() { throw new Error('blocked'); } })).toBe(null);
  });

  it('الحلقة كاملة بين متصفح الوجهة والمصدر: البصمة التي تصل المصدر هي بصمة السر الذي يُرسل عند الاستبدال', async () => {
    const dest = hop('#eco-go=planner', { replies: { 'eco.origin': { success: true, url: 'https://planner.example/' } } });
    expect(await consumeEcoHop(dest.client, dest.opts)).toBe('left');
    const challenge = dest.log.went[0].split('&c=')[1];
    // التحميل الثاني للوجهة في التبويب نفسه: التذكرة تصل والسر ما زال في sessionStorage
    _resetEcoHop();
    dest.win.location.hash = '#eco=' + T;
    expect(await consumeEcoSso(dest.client, dest.opts)).toBe(true);
    const sent = dest.log.fetched[1].body;
    expect(sent.action).toBe('eco.redeem');
    expect(await sha(sent.verifier)).toBe(challenge);
    expect(dest.store.size).toBe(0);
  });
});
