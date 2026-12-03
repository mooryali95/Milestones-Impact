// القادة مصدر للعبور الذي تبدؤه الوجهة (المرحلة 5ب، eco-ask.js وeco-cross.js): طلب «#eco-ask=» يُمسح قبل أول رسم،
// وبجلسة المشارك وعضويته تصدر تذكرة مربوطة بالبصمة ويُوجَّه إلى عنوان الخادم، وما سوى ذلك إقلاع معتاد بلا كلمة.
// ولوحة الأدوات تسلك «#eco-go=leaders» لأداة أذن بها الخادم (hop) وحدها، وغيرها بالتذكرة كما كان.
import { beforeEach, describe, expect, it } from 'vitest';
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ECO_ASK_LEAVE_MS, ECO_ASK_TIMEOUT, _resetEcoAsk, consumeEcoAsk, stashEcoAsk, takeEcoAsk } from './eco-ask.js';
import { ECO_CROSS_PULSE, ECO_FROM, ecoCross, ecoDirect } from './eco-cross.js';
import { hubRows } from './eco.js';
import { ECO_CROSS_PULSE as TOOL_PULSE } from '../../SSPDF/src/lib/ecoHub.js';
import { ECO_LEAVE_MS, takeEcoHop } from '../../SSPDF/src/lib/ecoSso.js';

const C = 'c'.repeat(43), T = 'T'.repeat(43);
const MEMBER = { success: true, ready: true, member: true };
const OK = { success: true, ticket: T, url: 'https://sspdf.example' };

// نافذة بمستند حقيقي وعنوان يُسجَّل ما يُكتب فيه
function winOf(hash, { search = '' } = {}) {
  const dom = new JSDOM('<!doctype html><html><head></head><body><div id="root"></div></body></html>');
  const win = { document: dom.window.document, replaced: [], written: [],
    location: { pathname: '/', search, hash, replace: (u) => win.replaced.push(u) },
    history: { state: { k: 1 }, replaceState: (st, _t, u) => { win.written.push([st, u]); const i = u.indexOf('#'); win.location.hash = i < 0 ? '' : u.slice(i); } } };
  return win;
}
function asker(answers) {
  const calls = [];
  const ask = async (action, body, opts) => {
    calls.push({ action, body, net: opts?.net });
    const a = answers[action];
    if (typeof a === 'function') return a();
    return a;
  };
  return { ask, calls };
}
const frame = (win) => win.document.querySelector('.eco-frame');
const yes = () => 'tok-1', no = () => null;
const never = () => new Promise(() => {});

beforeEach(() => { _resetEcoAsk(); });

describe('طلب العبور عند القادة: الشكل والمسح', () => {
  it('الصحيح يُفصل عن بقية جزء #، وبقواعد الأدوات نفسها', () => {
    expect(takeEcoAsk(`#eco-ask=sspdf&c=${C}`)).toEqual({ app: 'sspdf', challenge: C, found: true, rest: '' });
    expect(takeEcoAsk(`#a=1&eco-ask=planner&c=${C}&b=2`)).toEqual({ app: 'planner', challenge: C, found: true, rest: 'a=1&b=2' });
    // ما تقبله الأداة مصدرًا يقبله القادة، والعكس
    for (const h of [`#eco-ask=planner&c=${C}`, '#eco-ask=planner&c=short', `#eco-ask=BAD&c=${C}`, `#eco-ask=planner&c=${C}&eco-go=planner`]) {
      const tool = takeEcoHop(h), here = takeEcoAsk(h);
      expect([here.app, here.challenge, here.rest], h).toEqual([tool.ask, tool.challenge, tool.rest]);
    }
  });
  it('الفاسد يُمسح ولا يُستعمل: مفتاح فاسد، بصمة فاسدة أو غائبة أو مكررة، طلب مكرر، القادة نفسه، مع eco-go', () => {
    const bad = ['#eco-ask=&c=' + C, `#eco-ask=Planner&c=${C}`, `#eco-ask=a&c=${C}`, `#eco-ask=leaders&c=${C}`, '#eco-ask=sspdf', '#eco-ask=sspdf&c=', `#eco-ask=sspdf&c=${C}x`,
      `#eco-ask=sspdf&c=${'c'.repeat(42)}%2B`, `#eco-ask=sspdf&c=${C}&c=${C}`, `#eco-ask=sspdf&eco-ask=planner&c=${C}`, `#eco-ask=sspdf&c=${C}&eco-go=sspdf`, `#eco-ask=%E0%A4%A&c=${C}`,
      `#eco-ask=https://evil.example&c=${C}`];
    for (const h of bad) expect(takeEcoAsk(h), h).toMatchObject({ app: null, challenge: null, found: true, rest: '' });
  });
  it('بلا طلب لا يُمس الرابط، وeco-go وحده و«c» وحدها ليسا للقادة', () => {
    for (const h of ['', '#', '#tab=book', `#c=${C}`, '#eco-go=sspdf', `#eco=${T}`]) {
      expect(takeEcoAsk(h)).toEqual({ app: null, challenge: null, found: false, rest: h.replace(/^#/, '') });
      const win = winOf(h);
      expect(stashEcoAsk(win, { token: yes })).toBe(false);
      expect(win.written).toEqual([]);
      expect(frame(win)).toBeNull();
    }
  });
  it('الفاسد يُمسح من العنوان بصمت: لا إطار ولا طلب ولا توجيه', async () => {
    const win = winOf(`#eco-ask=sspdf&c=bad&keep=1`, { search: '?tab=book' });
    expect(stashEcoAsk(win, { token: yes })).toBe(false);
    expect(win.written).toEqual([[{ k: 1 }, '/?tab=book#keep=1']]);
    expect(frame(win)).toBeNull();
    const a = asker({ 'eco.state': MEMBER, 'eco.ticket': OK });
    expect(await consumeEcoAsk({ win, ...a, token: yes })).toBe('none');
    expect([a.calls, win.replaced]).toEqual([[], []]);
  });
});

describe('طلب العبور عند القادة: الإصدار والتوجيه', () => {
  it('بجلسة وعضوية: إطار قبل أول رسم، ثم تذكرة مربوطة بالبصمة بمحاولة واحدة ومهلة 4 ثوانٍ، وتوجيه إلى عنوان الخادم', async () => {
    const win = winOf(`#eco-ask=sspdf&c=${C}`);
    expect(stashEcoAsk(win, { token: yes })).toBe(true);
    expect(win.written).toEqual([[{ k: 1 }, '/']]);
    expect(frame(win).getAttribute('aria-hidden')).toBe('true');
    const a = asker({ 'eco.state': MEMBER, 'eco.ticket': OK });
    expect(await consumeEcoAsk({ win, ...a, token: yes, sleep: never })).toBe('left');
    expect(ECO_ASK_TIMEOUT).toBe(4000);
    expect(a.calls).toEqual([
      { action: 'eco.state', body: {}, net: { timeout: 4000, budget: 0 } },
      { action: 'eco.ticket', body: { app: 'sspdf', challenge: C }, net: { timeout: 4000, budget: 0 } }]);
    expect(win.replaced).toEqual([`https://sspdf.example#eco=${T}`]);
    // الإطار يبقى إلى أن تغادر الصفحة
    expect(frame(win)).toBeTruthy();
  });
  it('العنوان عنوان الخادم دائمًا: ما في الرابط لا يصل التوجيه، وجزء # في عنوان الخادم يُقص', async () => {
    const win = winOf(`#eco-ask=sspdf&c=${C}&url=https://evil.example&to=https://evil.example`);
    stashEcoAsk(win, { token: yes });
    const a = asker({ 'eco.state': MEMBER, 'eco.ticket': { ...OK, url: 'https://sspdf.example/#x=1' } });
    expect(await consumeEcoAsk({ win, ...a, token: yes, sleep: never })).toBe('left');
    expect(win.replaced).toEqual([`https://sspdf.example/#eco=${T}`]);
  });
  it('بلا جلسة: لا إطار ولا طلب ولا توجيه، والطلب مُسح', async () => {
    const win = winOf(`#eco-ask=sspdf&c=${C}`);
    expect(stashEcoAsk(win, { token: no })).toBe(true);
    expect(win.location.hash).toBe('');
    expect(frame(win)).toBeNull();
    const a = asker({ 'eco.state': MEMBER, 'eco.ticket': OK });
    expect(await consumeEcoAsk({ win, ...a, token: no })).toBe('stay');
    expect([a.calls, win.replaced]).toEqual([[], []]);
  });
  it('الحساب التجريبي وغير العضو وما قبل الترحيل: لا تُطلب تذكرة، ويُزال الإطار', async () => {
    for (const st of [{ success: true, ready: false, member: false }, { success: true, ready: true, member: false }, { success: false, code: 'session' }, { success: false, code: 'network' }, null]) {
      _resetEcoAsk();
      const win = winOf(`#eco-ask=sspdf&c=${C}`);
      stashEcoAsk(win, { token: yes });
      expect(frame(win)).toBeTruthy();
      const a = asker({ 'eco.state': st, 'eco.ticket': OK });
      expect(await consumeEcoAsk({ win, ...a, token: yes })).toBe('stay');
      expect(a.calls.map((c) => c.action)).toEqual(['eco.state']);
      expect(win.replaced).toEqual([]);
      expect(frame(win)).toBeNull();
    }
  });
  it('تعذّر الإصدار: رفض، أو رد بلا تذكرة صالحة، أو عنوان غير https، أو انقطاع. محاولة واحدة ثم إقلاع معتاد', async () => {
    const fails = [{ success: false, message: 'هذه الأداة ليست مفتوحة لك بعد', code: 'eco_not_entitled' }, { success: true, url: 'https://sspdf.example' }, { success: true, ticket: 'short', url: 'https://sspdf.example' },
      { ...OK, url: 'http://sspdf.example' }, { ...OK, url: 'javascript:alert(1)' }, { ...OK, url: null }, { success: false, code: 'network' }, () => { throw new TypeError('Failed to fetch'); }];
    for (const t of fails) {
      _resetEcoAsk();
      const win = winOf(`#eco-ask=sspdf&c=${C}`);
      stashEcoAsk(win, { token: yes });
      const a = asker({ 'eco.state': MEMBER, 'eco.ticket': t });
      expect(await consumeEcoAsk({ win, ...a, token: yes })).toBe('stay');
      expect(a.calls.map((c) => c.action)).toEqual(['eco.state', 'eco.ticket']);
      expect(win.replaced).toEqual([]);
      expect(frame(win)).toBeNull();
    }
  });
  it('لا حلقة: توجيه واحد في تحميل الصفحة، وطلب ثانٍ بعده لا يوجّه ولا يطلب', async () => {
    const win = winOf(`#eco-ask=sspdf&c=${C}`);
    stashEcoAsk(win, { token: yes });
    const a = asker({ 'eco.state': MEMBER, 'eco.ticket': OK });
    expect(await consumeEcoAsk({ win, ...a, token: yes, sleep: never })).toBe('left');
    expect(await consumeEcoAsk({ win, ...a, token: yes })).toBe('none');
    win.location.hash = `#eco-ask=planner&c=${C}`;
    expect(stashEcoAsk(win, { token: yes })).toBe(false);
    expect(win.location.hash).toBe('');
    expect(await consumeEcoAsk({ win, ...a, token: yes })).toBe('none');
    expect([a.calls.length, win.replaced.length]).toEqual([2, 1]);
  });
  it('متصفح منع التوجيه: يُزال الإطار بعد مهلة المغادرة ويبقى القادة كما هو', async () => {
    expect(ECO_ASK_LEAVE_MS).toBe(ECO_LEAVE_MS);
    const win = winOf(`#eco-ask=sspdf&c=${C}`);
    stashEcoAsk(win, { token: yes });
    let wake, waited;
    const sleep = (ms) => { waited = ms; return new Promise((ok) => { wake = ok; }); };
    const a = asker({ 'eco.state': MEMBER, 'eco.ticket': OK });
    expect(await consumeEcoAsk({ win, ...a, token: yes, sleep })).toBe('left');
    await Promise.resolve();
    expect([waited, !!frame(win)]).toEqual([6000, true]);
    wake();
    await new Promise((ok) => setTimeout(ok, 0));
    expect(frame(win)).toBeNull();
  });
  it('الإقلاع: الطلب يُلتقط في main.jsx قبل الرسم وقبل قراءة الرابط، ولا رسالة للمشارك في الوحدة', () => {
    const main = readFileSync(join(process.cwd(), 'leaders-app/src/main.jsx'), 'utf8');
    const at = main.indexOf('if (stashEcoAsk(window)) consumeEcoAsk();');
    expect(at).toBeGreaterThan(0);
    expect(at).toBeLessThan(main.indexOf('captureAttribution();'));
    expect(at).toBeLessThan(main.indexOf('createRoot('));
    const src = readFileSync(join(process.cwd(), 'leaders-app/src/eco-ask.js'), 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[^]*?\*\//g, '');
    expect(src).not.toMatch(/[؀-ۿ]/);
    expect(src).not.toContain('location.hash +');
  });
});

describe('لوحة الأدوات: العبور المباشر بإذن الخادم وحده', () => {
  const tabOf = () => { const tab = { document: new JSDOM('<!doctype html><html><head></head><body></body></html>').window.document, opener: {}, closed: 0, replaced: [], close() { tab.closed += 1; }, location: { replace: (u) => tab.replaced.push(u) } }; return tab; };
  it('hop false أو غائب، أو عنوان غير https: العبور بالتذكرة كما كان', async () => {
    for (const tool of [{ key: 'planner', url: 'https://planner.example', hop: false }, { key: 'planner', url: 'https://planner.example' }, { key: 'planner', url: 'https://planner.example', hop: 'true' },
      { key: 'planner', url: 'http://planner.example', hop: true }, { key: 'planner', hop: true }]) {
      expect(ecoDirect(tool)).toBeNull();
      const tab = tabOf(), opened = [], calls = [];
      const win = { open: (u, t) => { opened.push([u, t]); return tab; }, location: { assign() { throw new Error('لا يُوجَّه التطبيق نفسه'); } } };
      const ask = async (action, body) => { calls.push([action, body]); return { success: true, ticket: T, url: 'https://planner.example' }; };
      expect(await ecoCross(tool, { win, ask, pulse: () => { throw new Error('لا نبض في العبور القديم'); } })).toEqual({ ok: true });
      expect(opened).toEqual([['', '_blank']]);
      expect(calls).toEqual([['eco.ticket', { app: 'planner' }]]);
      expect(tab.document.querySelector('.eco-frame')).toBeTruthy();
      expect(tab.replaced).toEqual([`https://planner.example/#eco=${T}`]);
    }
  });
  it('hop true وعنوان https: يُفتح التبويب على «#eco-go=leaders» بلا تذكرة ولا إطار، والنبض يبقى لحظة', async () => {
    expect([ECO_FROM, ECO_CROSS_PULSE]).toEqual(['leaders', TOOL_PULSE]);
    const tab = { opener: {} }, opened = [], pulses = [], calls = [];
    const win = { open: (u, t) => { opened.push([u, t]); return tab; }, location: { assign() { throw new Error('لا يُوجَّه التطبيق نفسه'); } } };
    const r = await ecoCross({ key: 'sspdf', url: 'https://sspdf.example/#old', hop: true }, { win, ask: async (...x) => { calls.push(x); }, pulse: async (ms) => { pulses.push(ms); } });
    expect(r).toEqual({ ok: true });
    expect(opened).toEqual([['https://sspdf.example/#eco-go=leaders', '_blank']]);
    expect([calls, pulses, tab.opener]).toEqual([[], [900], null]);
    // الأداة تفهم الطلب كما يكتبه القادة
    expect(takeEcoHop('#eco-go=leaders')).toMatchObject({ go: 'leaders', found: true });
  });
  it('تبويب محجوب في العبور المباشر: يُوجَّه التطبيق نفسه إلى الطلب', async () => {
    const assigned = [];
    const win = { open: () => null, location: { assign: (u) => assigned.push(u) } };
    expect(await ecoCross({ key: 'sspdf', url: 'https://sspdf.example', hop: true }, { win, pulse: async () => {} })).toEqual({ ok: true });
    expect(assigned).toEqual(['https://sspdf.example#eco-go=leaders']);
  });
  it('صفوف اللوحة تحمل hop وعنوان الأداة من حال الخادم كما هما، والقائمة المبنية بلا hop', () => {
    const apps = [{ key: 'leaders', name: 'القادة', gate: 'home', url: 'https://l', hop: false }, { key: 'sspdf', name: 'SSPDF', gate: 'free', sso: true, url: 'https://s', hop: true }];
    const row = hubRows({ member: true, apps, links: [] }).find((t) => t.key === 'sspdf');
    expect([row.hop, row.url, ecoDirect(row)]).toEqual([true, 'https://s', 'https://s']);
    for (const t of hubRows({ member: true, links: [] })) expect(ecoDirect(t)).toBeNull();
  });
});
