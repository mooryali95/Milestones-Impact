// المنظومة من داخل SSPDF (SSPDF/src/lib/ecoHub.js): المعيّن للعضو ولصاحب حساب القادة وحدهما، والإثبات جلسة الدخول،
// والعبور بتذكرة في جزء الرابط بعد #. الاختبار هنا لأن مجلد SSPDF بلا مشغّل اختبارات.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ECO_CROSS_PULSE, hubCross, hubJoin, hubState, hubVisible, toolNote } from '../../SSPDF/src/lib/ecoHub.js';

const T = 'A'.repeat(43);
function env(reply, { session = { access_token: 'tok.en.jwt' } } = {}) {
  const log = { fetched: [], opened: [], replaced: [], closed: 0, assigned: [] };
  const client = { auth: { getSession: async () => ({ data: { session } }) } };
  const fetchImpl = async (u, o) => { log.fetched.push({ u, o, body: JSON.parse(o.body) }); return { json: async () => reply }; };
  const tab = { opener: {}, close: () => { log.closed += 1; }, location: { replace: (u) => log.replaced.push(u) } };
  // نيّة العبور تُكتب في localStorage قبل فتح التبويب: يُسجَّل ما كان فيه لحظة الفتح
  const local = new Map();
  const win = { open: (...a) => { log.opened.push(a); log.intentAtOpen = local.get('eco.intent') || null; return tab; }, location: { assign: (u) => log.assigned.push(u) },
    localStorage: { getItem: (k) => (local.has(k) ? local.get(k) : null), setItem: (k, v) => { local.set(k, String(v)); }, removeItem: (k) => { local.delete(k); } } };
  return { log, client, tab, opts: { fetchImpl, url: 'https://proj.supabase.co/', key: 'ANON', win, pulse: async (ms) => { log.pulsed = ms; } } };
}

describe('SSPDF: المنظومة من داخل الأداة', () => {
  it('المعيّن للعضو ولمن له حساب في القادة وحدهما', () => {
    expect(hubVisible({ success: true, ready: true, member: true })).toBe(true);
    expect(hubVisible({ success: true, ready: true, member: false, invite: true })).toBe(true);
    for (const s of [null, undefined, { success: true, ready: false }, { success: true, ready: true, member: false, invite: false }, { success: false, ready: true, member: true }])
      expect(hubVisible(s)).toBe(false);
  });
  it('الطلب يحمل جلسة الدخول واسم الأداة، بلا بريد وبلا كوكيز', async () => {
    const { log, client, opts } = env({ success: true, ready: true, member: true, apps: [] });
    await hubState(client, opts); await hubJoin(client, opts);
    expect(log.fetched.map((f) => f.body)).toEqual([
      { action: 'eco.tool.state', from: 'sspdf', access_token: 'tok.en.jwt' }, { action: 'eco.tool.join', from: 'sspdf', access_token: 'tok.en.jwt' }]);
    expect(log.fetched[0].u).toBe('https://proj.supabase.co/functions/v1/leaders-api');
    expect(log.fetched[0].o.credentials).toBe('omit');
    expect(JSON.stringify(log.fetched[0].body)).not.toMatch(/email/);
  });
  it('بلا جلسة أو بلا إعداد لا يُرسل طلب', async () => {
    const a = env({}, { session: null });
    expect(await hubState(a.client, a.opts)).toBe(null);
    const b = env({});
    expect(await hubState(b.client, { ...b.opts, url: '' })).toBe(null);
    expect(await hubState(null, b.opts)).toBe(null);
    expect(a.log.fetched.length + b.log.fetched.length).toBe(0);
  });
  it('العبور (5أ): يُفتح التبويب على الوجهة مباشرة بطلب العبور، بلا تذكرة وبلا طلب، ويُقطع عنه opener', async () => {
    const { log, client, tab, opts } = env({ success: true, ticket: T, url: 'https://planner.example/' });
    expect(await hubCross(client, { key: 'planner', hop: true, url: 'https://planner.example/#old' }, opts)).toEqual({ ok: true });
    expect(log.opened).toEqual([['https://planner.example/#eco-go=sspdf', '_blank']]);
    expect([log.fetched.length, log.replaced.length, log.closed, log.pulsed]).toEqual([0, 0, 0, ECO_CROSS_PULSE]);
    expect(tab.opener).toBe(null);
    expect(JSON.stringify(log.opened)).not.toContain(T);
    // النيّة كُتبت قبل فتح التبويب، لهذه الوجهة وبوقتها
    const intent = JSON.parse(log.intentAtOpen);
    expect([intent.app, Object.keys(intent).sort(), Date.now() - intent.t < 5000]).toEqual(['planner', ['app', 't'], true]);
  });
  it('العبور (5أ) بتخزين محجوب: لا نيّة فلا مسار مباشر، ويجري العبور القديم بالتذكرة', async () => {
    for (const block of [(w) => { w.localStorage.setItem = () => { throw new Error('blocked'); }; }, (w) => { Object.defineProperty(w, 'localStorage', { get() { throw new Error('denied'); } }); }, (w) => { delete w.localStorage; }]) {
      const e = env({ success: true, ticket: T, url: 'https://planner.example/' });
      block(e.opts.win);
      expect(await hubCross(e.client, { key: 'planner', hop: true, url: 'https://planner.example/' }, e.opts)).toEqual({ ok: true });
      expect(e.log.opened).toEqual([['', '_blank']]);
      expect(e.log.fetched.map((f) => f.body.action)).toEqual(['eco.tool.ticket']);
      expect(e.log.replaced).toEqual(['https://planner.example/#eco=' + T]);
      expect([e.log.assigned, JSON.stringify(e.log.opened).includes('eco-go')]).toEqual([[], false]);
    }
  });
  it('العبور (5أ): تبويب محجوب يوجّه الصفحة نفسها، وعنوان غير https يجري العبور القديم', async () => {
    const a = env({});
    a.opts.win.open = () => null;
    expect(await hubCross(a.client, { key: 'planner', hop: true, url: 'https://planner.example' }, a.opts)).toEqual({ ok: true });
    expect(a.log.assigned).toEqual(['https://planner.example#eco-go=sspdf']);
    for (const url of ['http://planner.example/', 'javascript:alert(1)', '', null, undefined, 7]) {
      const b = env({ success: true, ticket: T, url: 'https://planner.example/' });
      expect(await hubCross(b.client, { key: 'planner', hop: true, url }, b.opts)).toEqual({ ok: true });
      expect(b.log.opened).toEqual([['', '_blank']]);
      expect(b.log.fetched[0].body.action).toBe('eco.tool.ticket');
      expect(b.log.replaced).toEqual(['https://planner.example/#eco=' + T]);
    }
  });
  it('العبور (5أ) بإذن الخادم وحده: عنوان https بلا hop: true يجري العبور القديم بالتذكرة', async () => {
    for (const hop of [undefined, false, null, 'true', 1]) {
      const e = env({ success: true, ticket: T, url: 'https://planner.example/' });
      expect(await hubCross(e.client, { key: 'planner', url: 'https://planner.example/', hop }, e.opts)).toEqual({ ok: true });
      expect(e.log.opened).toEqual([['', '_blank']]);
      expect(e.log.fetched.map((f) => f.body.action)).toEqual(['eco.tool.ticket']);
      expect(e.log.replaced).toEqual(['https://planner.example/#eco=' + T]);
      expect(e.log.assigned).toEqual([]);
      expect(JSON.stringify(e.log.opened)).not.toContain('eco-go');
    }
  });
  it('العبور القديم (بلا عنوان في الحال): التبويب يُفتح قبل الطلب، ثم يُوجَّه إلى الأداة والتذكرة بعد #، ويُقطع عنه opener', async () => {
    const { log, client, tab, opts } = env({ success: true, ticket: T, url: 'https://planner.example/#old' });
    expect(await hubCross(client, { key: 'planner' }, opts)).toEqual({ ok: true });
    expect(log.opened).toEqual([['', '_blank']]);
    expect(log.fetched[0].body).toEqual({ action: 'eco.tool.ticket', from: 'sspdf', access_token: 'tok.en.jwt', app: 'planner' });
    expect(log.replaced).toEqual(['https://planner.example/#eco=' + T]);
    expect(tab.opener).toBe(null);
  });
  it('فشل العبور يغلق التبويب ويعيد رسالة الخادم', async () => {
    const { log, client, opts } = env({ success: false, message: 'هذه الأداة ليست مفتوحة لك بعد' });
    expect(await hubCross(client, { key: 'planner' }, opts)).toEqual({ ok: false, message: 'هذه الأداة ليست مفتوحة لك بعد' });
    expect(log.closed).toBe(1); expect(log.replaced).toEqual([]);
  });
  // ردود متتالية: دالة ترمي، أو رقم حالة HTTP، أو جسم الرد
  function seq(steps, extra) {
    const e = env({}, extra);
    e.slept = [];
    e.opts.sleep = async (ms) => { e.slept.push(ms); };
    e.opts.fetchImpl = async (u, o) => {
      e.log.fetched.push({ u, o, body: JSON.parse(o.body) });
      const s = steps[Math.min(e.log.fetched.length - 1, steps.length - 1)];
      if (typeof s === 'function') return s();
      if (typeof s === 'number') return { status: s, json: async () => ({ success: false, message: 'عطل' }) };
      return { status: 200, json: async () => s };
    };
    return e;
  }
  const down = () => { throw new TypeError('Failed to fetch'); };
  it('العبور: يعاد طلب التذكرة عند الانقطاع أو 503 ثم ينجح، بتراجع 300 ثم 900', async () => {
    const e = seq([down, 503, { success: true, ticket: T, url: 'https://planner.example/' }]);
    expect(await hubCross(e.client, { key: 'planner' }, e.opts)).toEqual({ ok: true });
    expect(e.log.fetched.length).toBe(3);
    expect(e.slept).toEqual([300, 900]);
    expect(e.log.opened.length).toBe(1);
    expect(e.log.replaced).toEqual(['https://planner.example/#eco=' + T]);
    expect(e.log.closed).toBe(0);
  });
  it('العبور: ثلاث إخفاقات تغلق التبويب وتعيد الرسالة المعتادة، ولا محاولة رابعة', async () => {
    const e = seq([down]);
    expect(await hubCross(e.client, { key: 'planner' }, e.opts)).toEqual({ ok: false, message: 'لم يكتمل العبور، أعد المحاولة بعد لحظة' });
    expect(e.log.fetched.length).toBe(3);
    expect([e.log.closed, e.log.replaced.length]).toEqual([1, 0]);
    const h = seq([500, 502, 503]);
    expect((await hubCross(h.client, { key: 'planner' }, h.opts)).ok).toBe(false);
    expect([h.log.fetched.length, h.log.closed]).toEqual([3, 1]);
  });
  it('العبور: رفض الخادم (غير 500/502/503) لا يعاد', async () => {
    const e = seq([{ success: false, message: 'هذه الأداة ليست مفتوحة لك بعد' }]);
    expect((await hubCross(e.client, { key: 'planner' }, e.opts)).message).toBe('هذه الأداة ليست مفتوحة لك بعد');
    expect(e.log.fetched.length).toBe(1);
  });
  it('المهلة: الطلب المعلّق يُقطع ويعاد', async () => {
    let signal = null;
    const e = seq([(() => new Promise(() => {})), { success: true, ticket: T, url: 'https://planner.example/' }]);
    const inner = e.opts.fetchImpl;
    e.opts.fetchImpl = (u, o) => { if (!signal) signal = o.signal; return inner(u, o); };
    expect(await hubCross(e.client, { key: 'planner' }, { ...e.opts, timeoutMs: 15 })).toEqual({ ok: true });
    expect(signal.aborted).toBe(true);
    expect(e.log.fetched.length).toBe(2);
  });
  it('الحال تعاد مرة واحدة، والانضمام لا يعاد أبدًا', async () => {
    const ok = { success: true, ready: true, member: true, apps: [] };
    let e = seq([down, ok]);
    expect(await hubState(e.client, e.opts)).toEqual(ok);
    expect(e.log.fetched.length).toBe(2);
    e = seq([down]);
    expect(await hubState(e.client, e.opts)).toBe(null);
    expect(e.log.fetched.length).toBe(2);
    e = seq([down, ok]);
    expect(await hubJoin(e.client, e.opts)).toBe(null);
    expect(e.log.fetched.length).toBe(1);
    e = seq([503, ok]);
    expect(hubVisible(await hubJoin(e.client, e.opts))).toBe(false);
    expect(e.log.fetched.length).toBe(1);
    expect(e.slept).toEqual([]);
  });
  it('حال كل أداة بسطر: المفتوح والمدفوع والمؤجل', () => {
    expect(toolNote({ open: true, cross: true })).toBe('مفتوح لك');
    expect(toolNote({ open: true, cross: false })).toBe('مفتوح لك');
    expect(toolNote({ open: false, gate: 'subscription' })).toBe('بعضوية المصفوفة');
    expect(toolNote({ open: false, gate: 'program' })).toBe('يُفتح لك عند اعتماد مسارك');
  });
  it('الخادم: الدعوة لكل صاحب جلسة موثقة في الأداة ليس عضوًا بعد، بلا شرط حساب في القادة (قرار المالك 2026-12-05)', () => {
    const eco = readFileSync(join(process.cwd(), 'supabase/functions/leaders-api/eco.ts'), 'utf8');
    expect(eco).toContain("invite: s?.member !== true, apps:");
    expect(eco).not.toContain('eco_unknown');
    expect(eco).toContain("if (error || !u?.id || !u.email || !u.email_confirmed_at) return null;");
    const app = readFileSync(join(process.cwd(), 'SSPDF/src/App.jsx'), 'utf8');
    expect(app).toContain('<EcoHub client={supabase} active={authState === "ready"} />');
    const css = readFileSync(join(process.cwd(), 'SSPDF/src/index.css'), 'utf8');
    expect(css).toMatch(/\.eco-door\{[^}]*width:44px;height:44px/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: no-preference\)\{\s*\.eco-door::before\{animation:eco-breath/);
  });
});
