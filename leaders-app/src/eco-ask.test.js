// القادة مصدر للعبور الذي تبدؤه الوجهة (المرحلة 5ب، eco-ask.js وeco-cross.js): طلب «#eco-ask=» يُمسح قبل أول رسم،
// وبنيّة عبور كتبتها ضغطة في لوحته وبجلسة المشارك تصدر تذكرة مربوطة بالبصمة ويُوجَّه إلى عنوان الخادم. بلا نيّة صالحة إقلاع
// معتاد بلا طلب ولا كلمة، وبنيّة صالحة تعذّر إصدارها ينفتح الإطار ثم يُقال السبب.
// ولوحة الأدوات تسلك «#eco-go=leaders» لأداة أذن بها الخادم (hop) وحدها، وغيرها بالتذكرة كما كان.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ECO_ASK_LEAVE_MS, ECO_ASK_TIMEOUT, _resetEcoAsk, consumeEcoAsk, onEcoNotice, stashEcoAsk, takeEcoAsk, takeEcoNotice } from './eco-ask.js';
import { ECO_CROSS_FAIL, ECO_CROSS_PULSE, ECO_FROM, ECO_INTENT_KEY, ECO_INTENT_TTL, ecoCross, ecoDirect, saveEcoIntent, takeEcoIntent } from './eco-cross.js';
import { ECO_FRAME_OUT, ECO_FRAME_OUT_REDUCED, openEcoFrame, paintEcoFrame } from './eco-frame.js';
import * as sspdfFrame from '../../SSPDF/src/lib/ecoFrame.js';
import * as leadersFrame from './eco-frame.js';
import * as sspdfSso from '../../SSPDF/src/lib/ecoSso.js';
import { hubRows } from './eco.js';
import { ECO_CROSS_PULSE as TOOL_PULSE, ECO_GLINT_KEY as SSPDF_GLINT_KEY, ecoGlint as sspdfGlint } from '../../SSPDF/src/lib/ecoHub.js';
import { ECO_LEAVE_MS, takeEcoHop } from '../../SSPDF/src/lib/ecoSso.js';

const C = 'c'.repeat(43), T = 'T'.repeat(43);
const MEMBER = { success: true, ready: true, member: true };
const OK = { success: true, ticket: T, url: 'https://sspdf.example' };

// تخزين في الذاكرة بواجهة localStorage
function storage() {
  const m = new Map();
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } };
}
// مؤقّت محقون: انفتاح الإطار يُقدَّم باليد
function clock() {
  let t = 0, id = 0;
  const q = new Map();
  return { setTimer: (fn, ms) => { id += 1; q.set(id, { fn, at: t + ms }); return id; }, tick(ms) { t += ms; for (const [i, x] of [...q]) if (x.at <= t && q.delete(i)) x.fn(); }, pending: () => q.size };
}
// نافذة بمستند حقيقي وعنوان يُسجَّل ما يُكتب فيه. intent: نيّة العبور المكتوبة قبل الطلب (مفتاح الأداة، أو null بلا نيّة)
function winOf(hash, { search = '', intent = 'sspdf' } = {}) {
  const dom = new JSDOM('<!doctype html><html><head></head><body><div id="root"></div></body></html>');
  const localStorage = storage();
  if (intent) localStorage.setItem(ECO_INTENT_KEY, JSON.stringify({ app: intent, t: Date.now() }));
  const win = { document: dom.window.document, replaced: [], written: [], localStorage,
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
  it('بنيّة وجلسة: إطار قبل أول رسم، ثم تذكرة مربوطة بالبصمة بطلب واحد ومهلة 4 ثوانٍ، وتوجيه إلى عنوان الخادم', async () => {
    const win = winOf(`#eco-ask=sspdf&c=${C}`);
    expect(stashEcoAsk(win, { token: yes })).toBe(true);
    expect(win.written).toEqual([[{ k: 1 }, '/']]);
    expect(frame(win).getAttribute('aria-hidden')).toBe('true');
    // النيّة أُخذت وحُذفت قبل أي طلب
    expect(win.localStorage.m.size).toBe(0);
    const a = asker({ 'eco.state': MEMBER, 'eco.ticket': OK });
    expect(await consumeEcoAsk({ win, ...a, token: yes, sleep: never })).toBe('left');
    expect(ECO_ASK_TIMEOUT).toBe(4000);
    // لا يُسأل عن الحال قبل التذكرة: الخادم يفحص الحساب التجريبي والعضوية في إصدارها نفسه
    expect(a.calls).toEqual([{ action: 'eco.ticket', body: { app: 'sspdf', challenge: C }, net: { timeout: 4000, budget: 0 } }]);
    expect(win.replaced).toEqual([`https://sspdf.example#eco=${T}`]);
    // الإطار يبقى إلى أن تغادر الصفحة، ولا سطر
    expect([!!frame(win), takeEcoNotice()]).toEqual([true, null]);
  });
  it('العنوان عنوان الخادم دائمًا: ما في الرابط لا يصل التوجيه، وجزء # في عنوان الخادم يُقص', async () => {
    const win = winOf(`#eco-ask=sspdf&c=${C}&url=https://evil.example&to=https://evil.example`);
    stashEcoAsk(win, { token: yes });
    const a = asker({ 'eco.ticket': { ...OK, url: 'https://sspdf.example/#x=1' } });
    expect(await consumeEcoAsk({ win, ...a, token: yes, sleep: never })).toBe('left');
    expect(win.replaced).toEqual([`https://sspdf.example/#eco=${T}`]);
  });
  it('بلا جلسة: لا إطار ولا طلب ولا توجيه ولا سطر، والطلب مُسح والنيّة حُذفت', async () => {
    const win = winOf(`#eco-ask=sspdf&c=${C}`);
    expect(stashEcoAsk(win, { token: no })).toBe(true);
    expect([win.location.hash, win.localStorage.m.size]).toEqual(['', 0]);
    expect(frame(win)).toBeNull();
    const a = asker({ 'eco.ticket': OK });
    expect(await consumeEcoAsk({ win, ...a, token: no })).toBe('stay');
    expect([a.calls, win.replaced, takeEcoNotice()]).toEqual([[], [], null]);
  });
  it('بلا نيّة صالحة (غائبة، لأداة أخرى، قديمة، من المستقبل، فاسدة، تخزين محجوب): لا إطار ولا طلب من الخادم ولا توجيه ولا سطر', async () => {
    const now = Date.now();
    const raws = [null, JSON.stringify({ app: 'planner', t: now }), JSON.stringify({ app: 'sspdf', t: now - ECO_INTENT_TTL - 1 }), JSON.stringify({ app: 'sspdf', t: now + 5000 }), 'junk', 'blocked'];
    for (const raw of raws) {
      _resetEcoAsk();
      const win = winOf(`#a=1&eco-ask=sspdf&c=${C}`, { intent: null });
      if (raw === 'blocked') Object.defineProperty(win, 'localStorage', { get() { throw new Error('blocked'); } });
      else if (raw) win.localStorage.setItem(ECO_INTENT_KEY, raw);
      const heard = vi.fn();
      onEcoNotice(heard);
      expect(stashEcoAsk(win, { token: yes }), String(raw)).toBe(true);
      expect([win.location.hash, frame(win)]).toEqual(['#a=1', null]);
      if (raw !== 'blocked') expect(win.localStorage.m.size).toBe(0);
      const a = asker({ 'eco.state': MEMBER, 'eco.ticket': OK });
      expect(await consumeEcoAsk({ win, ...a, token: yes })).toBe('stay');
      expect([a.calls, win.replaced, takeEcoNotice(), heard.mock.calls.length]).toEqual([[], [], null, 0]);
    }
  });
  it('النيّة لمرة واحدة: طلب ثانٍ بالرابط نفسه بلا ضغطة جديدة لا يصدر شيئًا، والطلب الفاسد لا يمسها', async () => {
    const win = winOf(`#eco-ask=sspdf&c=bad`);
    expect(stashEcoAsk(win, { token: yes })).toBe(false);
    expect(win.localStorage.m.size).toBe(1);
    win.location.hash = `#eco-ask=sspdf&c=${C}`;
    stashEcoAsk(win, { token: yes });
    const a = asker({ 'eco.ticket': { success: false, message: 'ادخل المنظومة أولًا', code: 'eco_not_member' } });
    const c = clock();
    expect(await consumeEcoAsk({ win, ...a, token: yes, setTimer: c.setTimer })).toBe('stay');
    win.location.hash = `#eco-ask=sspdf&c=${C}`;
    stashEcoAsk(win, { token: yes });
    expect(frame(win).classList.contains('is-open')).toBe(true);
    expect(await consumeEcoAsk({ win, ...a, token: yes, setTimer: c.setTimer })).toBe('stay');
    expect(a.calls.length).toBe(1);
  });
  it('تعذّر الإصدار بنيّة صالحة: طلب واحد، ثم ينفتح الإطار بحركته المعتادة لا بقطع، وبعد زواله يُقال السبب مرة واحدة', async () => {
    const said = 'هذه الأداة ليست مفتوحة لك بعد';
    const long = 'س'.repeat(300);
    const fails = [[{ success: false, message: said, code: 'eco_not_entitled' }, said], [{ success: false, message: 'الحساب التجريبي لا يعبر إلى الأدوات', code: 'demo' }, 'الحساب التجريبي لا يعبر إلى الأدوات'],
      [{ success: false, message: `  ${said}  `, code: 'x' }, said], [{ success: false, message: long, code: 'x' }, long.slice(0, 200)], [{ success: false, message: '  ', code: 'x' }, ECO_CROSS_FAIL],
      [{ success: true, url: 'https://sspdf.example' }, ECO_CROSS_FAIL], [{ success: true, ticket: 'short', url: 'https://sspdf.example', message: 'لا تُعرض' }, ECO_CROSS_FAIL],
      [{ ...OK, url: 'http://sspdf.example' }, ECO_CROSS_FAIL], [{ ...OK, url: 'javascript:alert(1)' }, ECO_CROSS_FAIL], [{ ...OK, url: null }, ECO_CROSS_FAIL],
      [{ success: false, message: 'تعذّر الاتصال', code: 'network' }, ECO_CROSS_FAIL], [null, ECO_CROSS_FAIL], [() => { throw new TypeError('Failed to fetch'); }, ECO_CROSS_FAIL]];
    for (const [t, line] of fails) {
      _resetEcoAsk();
      const win = winOf(`#eco-ask=sspdf&c=${C}`);
      stashEcoAsk(win, { token: yes });
      const heard = [];
      const off = onEcoNotice(() => heard.push(takeEcoNotice()));
      const a = asker({ 'eco.state': MEMBER, 'eco.ticket': t });
      const c = clock();
      expect(await consumeEcoAsk({ win, ...a, token: yes, setTimer: c.setTimer })).toBe('stay');
      expect(a.calls.map((x) => x.action)).toEqual(['eco.ticket']);
      expect(win.replaced).toEqual([]);
      // الإطار ما زال في المستند وهو ينفتح، والسطر لا يُقال تحته
      expect([frame(win).classList.contains('is-open'), heard, takeEcoNotice()]).toEqual([true, [], null]);
      c.tick(ECO_FRAME_OUT - 1);
      expect([!!frame(win), heard.length]).toEqual([true, 0]);
      c.tick(1);
      expect([frame(win), heard, takeEcoNotice()], JSON.stringify(line)).toEqual([null, [line], null]);
      off();
    }
    expect(ECO_CROSS_FAIL).toBe('لم يكتمل العبور، أعد المحاولة بعد لحظة');
    expect(ECO_CROSS_FAIL).toBe(sspdfSso.ECO_HOP_FAIL);
  });
  it('السطر يُحفظ لمن يسأل بعد زوال الإطار ولو لم يكن مستمع، ومستمع يرمي لا يُسقط الإقلاع', async () => {
    const win = winOf(`#eco-ask=sspdf&c=${C}`);
    stashEcoAsk(win, { token: yes });
    onEcoNotice(() => { throw new Error('boom'); });
    const c = clock();
    expect(await consumeEcoAsk({ win, ask: async () => ({ success: false, message: 'ادخل المنظومة أولًا', code: 'eco_not_member' }), token: yes, setTimer: c.setTimer })).toBe('stay');
    expect(takeEcoNotice()).toBeNull();
    c.tick(ECO_FRAME_OUT);
    expect([takeEcoNotice(), takeEcoNotice()]).toEqual(['ادخل المنظومة أولًا', null]);
  });
  it('نيّة العبور والانفتاح بمواصفة الأدوات: المفتاح والمدة والمدتان هي نفسها، والنيّة تُكتب وتُقرأ بين التطبيقين', () => {
    expect([ECO_INTENT_KEY, ECO_INTENT_TTL]).toEqual([sspdfSso.ECO_INTENT_KEY, sspdfSso.ECO_INTENT_TTL]);
    expect([ECO_INTENT_KEY, ECO_INTENT_TTL]).toEqual(['eco.intent', 60000]);
    expect([ECO_FRAME_OUT, ECO_FRAME_OUT_REDUCED]).toEqual([sspdfFrame.ECO_FRAME_OUT, sspdfFrame.ECO_FRAME_OUT_REDUCED]);
    const win = { localStorage: storage() };
    expect(saveEcoIntent(win, 'sspdf', 1000)).toBe(true);
    expect(JSON.parse(win.localStorage.m.get('eco.intent'))).toEqual({ app: 'sspdf', t: 1000 });
    expect([sspdfSso.takeEcoIntent(win, 'sspdf', 1001), win.localStorage.m.size]).toEqual([true, 0]);
    sspdfSso.saveEcoIntent(win, 'planner', 1000);
    expect([takeEcoIntent(win, 'sspdf', 1001), win.localStorage.m.size]).toEqual([false, 0]);
    saveEcoIntent(win, 'sspdf', 1000);
    expect([takeEcoIntent(win, 'sspdf', 61000), takeEcoIntent(win, 'sspdf', 1001)]).toEqual([false, false]);
    saveEcoIntent(win, 'sspdf', 1000);
    expect(takeEcoIntent(win, 'sspdf', 60999)).toBe(true);
    const blocked = { get localStorage() { throw new Error('blocked'); } };
    expect([saveEcoIntent(blocked, 'sspdf'), takeEcoIntent(blocked, 'sspdf')]).toEqual([false, false]);
  });
  it('انفتاح الإطار: الفئة ثم الإزالة بعد 520، أو 200 بحركة مخففة، وafter بعد الإزالة، وبلا طبقة فورًا', () => {
    for (const [reduce, ms] of [[false, 520], [true, 200]]) {
      const win = winOf('');
      win.matchMedia = () => ({ matches: reduce });
      const c = clock();
      const after = vi.fn();
      const layer = paintEcoFrame(win.document);
      openEcoFrame(layer, { win, setTimer: c.setTimer, after });
      expect(layer.classList.contains('is-open')).toBe(true);
      c.tick(ms - 1);
      expect([!!frame(win), after.mock.calls.length]).toEqual([true, 0]);
      c.tick(1);
      expect([frame(win), after.mock.calls.length]).toEqual([null, 1]);
    }
    const now = vi.fn();
    openEcoFrame(null, { after: now });
    expect(now).toHaveBeenCalledTimes(1);
  });
  it('لا حلقة: توجيه واحد في تحميل الصفحة، وطلب ثانٍ بعده لا يوجّه ولا يطلب', async () => {
    const win = winOf(`#eco-ask=sspdf&c=${C}`);
    stashEcoAsk(win, { token: yes });
    const a = asker({ 'eco.state': MEMBER, 'eco.ticket': OK });
    expect(await consumeEcoAsk({ win, ...a, token: yes, sleep: never })).toBe('left');
    expect(await consumeEcoAsk({ win, ...a, token: yes })).toBe('none');
    win.location.hash = `#eco-ask=planner&c=${C}`;
    saveEcoIntent(win, 'planner');
    expect(stashEcoAsk(win, { token: yes })).toBe(false);
    expect(win.location.hash).toBe('');
    expect(await consumeEcoAsk({ win, ...a, token: yes })).toBe('none');
    expect([a.calls.length, win.replaced.length]).toEqual([1, 1]);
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
  it('الإقلاع: الطلب يُلتقط في main.jsx قبل الرسم وقبل قراءة الرابط، ولا نص للمشارك في الوحدة، والسطر بإشعار المنصة العابر', () => {
    const app = readFileSync(join(process.cwd(), 'leaders-app/src/App.jsx'), 'utf8');
    expect(app).toContain("const show = () => { const m = takeEcoNotice(); if (m) setEcoNote(m); };");
    expect(app).toContain('return onEcoNotice(show);');
    expect(app).toContain('{ecoNote && <div className="toast" role="status">{ecoNote}</div>}');
    // لا سؤال عن الحال قبل التذكرة
    expect(readFileSync(join(process.cwd(), 'leaders-app/src/eco-ask.js'), 'utf8').replace(/\/\/.*$/gm, '')).not.toContain('eco.state');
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
    const localStorage = storage();
    let atOpen = null;
    const win = { localStorage, open: (u, t) => { opened.push([u, t]); atOpen = localStorage.getItem(ECO_INTENT_KEY); return tab; }, location: { assign() { throw new Error('لا يُوجَّه التطبيق نفسه'); } } };
    const r = await ecoCross({ key: 'sspdf', url: 'https://sspdf.example/#old', hop: true }, { win, ask: async (...x) => { calls.push(x); }, pulse: async (ms) => { pulses.push(ms); } });
    expect(r).toEqual({ ok: true });
    expect(opened).toEqual([['https://sspdf.example/#eco-go=leaders', '_blank']]);
    // النيّة كُتبت قبل فتح التبويب، لهذه الأداة وبوقتها
    const intent = JSON.parse(atOpen);
    expect([intent.app, Object.keys(intent).sort(), Date.now() - intent.t < 5000]).toEqual(['sspdf', ['app', 't'], true]);
    expect([calls, pulses, tab.opener]).toEqual([[], [600], null]);
    // الأداة تفهم الطلب كما يكتبه القادة
    expect(takeEcoHop('#eco-go=leaders')).toMatchObject({ go: 'leaders', found: true });
  });
  it('تبويب محجوب في العبور المباشر: يُوجَّه التطبيق نفسه إلى الطلب', async () => {
    const assigned = [];
    const win = { localStorage: storage(), open: () => null, location: { assign: (u) => assigned.push(u) } };
    expect(await ecoCross({ key: 'sspdf', url: 'https://sspdf.example', hop: true }, { win, pulse: async () => {} })).toEqual({ ok: true });
    expect(assigned).toEqual(['https://sspdf.example#eco-go=leaders']);
  });
  it('تخزين محجوب: لا نيّة فلا مسار مباشر، ويجري العبور بالتذكرة كما كان', async () => {
    for (const localStorage of [undefined, { setItem() { throw new Error('blocked'); } }]) {
      const tab = tabOf(), opened = [], calls = [];
      const win = { localStorage, open: (u, t) => { opened.push([u, t]); return tab; }, location: { assign() { throw new Error('لا يُوجَّه التطبيق نفسه'); } } };
      const ask = async (action, body) => { calls.push([action, body]); return { success: true, ticket: T, url: 'https://sspdf.example' }; };
      expect(await ecoCross({ key: 'sspdf', url: 'https://sspdf.example', hop: true }, { win, ask, pulse: () => { throw new Error('لا نبض في العبور القديم'); } })).toEqual({ ok: true });
      expect([opened, calls, tab.replaced]).toEqual([[['', '_blank']], [['eco.ticket', { app: 'sspdf' }]], [`https://sspdf.example/#eco=${T}`]]);
    }
  });
  it('صفوف اللوحة تحمل hop وعنوان الأداة من حال الخادم كما هما، والقائمة المبنية بلا hop', () => {
    const apps = [{ key: 'leaders', name: 'القادة', gate: 'home', url: 'https://l', hop: false }, { key: 'sspdf', name: 'SSPDF', gate: 'free', sso: true, url: 'https://s', hop: true }];
    const row = hubRows({ member: true, apps, links: [] }).find((t) => t.key === 'sspdf');
    expect([row.hop, row.url, ecoDirect(row)]).toEqual([true, 'https://s', 'https://s']);
    for (const t of hubRows({ member: true, links: [] })) expect(ecoDirect(t)).toBeNull();
  });
});

// التهذيب (قرار المالك 2026-12-03): القادة بمواصفة الأدوات في طور التنفس ولون شريط المتصفح واللمعة الأولى
describe('القادة: طور التنفس ولون الشريط واللمعة الأولى بمواصفة الأدوات', () => {
  it('الدوال هي دوال الأدوات، والمدد مددها', () => {
    const norm = (f) => String(f).replace(/"/g, "'").replace(/\s+/g, ' ');
    for (const k of ['ecoPhase', 'holdEcoTheme', 'restoreEcoTheme']) expect(norm(leadersFrame[k]), k).toBe(norm(sspdfFrame[k]));
    expect(norm(leadersFrame.ecoGlint)).toBe(norm(sspdfGlint));
    expect([leadersFrame.ECO_BREATH_MS, leadersFrame.ECO_GLINT_KEY, ECO_FRAME_OUT, ECO_CROSS_PULSE]).toEqual([sspdfFrame.ECO_BREATH_MS, SSPDF_GLINT_KEY, sspdfFrame.ECO_FRAME_OUT, TOOL_PULSE]);
    expect([ECO_FRAME_OUT, ECO_CROSS_PULSE, sspdfFrame.ECO_FRAME_MIN, sspdfFrame.ECO_FRAME_MAX]).toEqual([520, 600, 240, 8000]);
    const main = readFileSync(join(process.cwd(), 'leaders-app/src/main.jsx'), 'utf8');
    expect(main.indexOf('ecoPhase(document.documentElement);')).toBeGreaterThan(-1);
    expect(main.indexOf('ecoPhase(document.documentElement);')).toBeLessThan(main.indexOf('createRoot('));
    const app = readFileSync(join(process.cwd(), 'leaders-app/src/App.jsx'), 'utf8');
    expect(app).toContain("ecoPhase(n);\n    if (ecoGlint(window)) n.classList.add('is-glint');");
  });
  it('لون الشريط: إطار طلب العبور يحجزه، ويعود بقيمته الأصلية عند انفتاحه أو إزالته', () => {
    const themed = () => {
      const win = new JSDOM('<!doctype html><html><head><meta name="theme-color" content="#0B272F"></head><body></body></html>').window;
      return { win, meta: win.document.querySelector('meta[name="theme-color"]') };
    };
    const a = themed();
    const layer = paintEcoFrame(a.win.document);
    leadersFrame.holdEcoTheme(a.win.document);
    expect(a.meta.getAttribute('content')).toBe('#061318');
    let fire = null;
    openEcoFrame(layer, { win: a.win, setTimer: (fn, ms) => { fire = { fn, ms }; } });
    expect([a.meta.getAttribute('content'), fire.ms]).toEqual(['#061318', 520]);
    fire.fn();
    expect([a.meta.getAttribute('content'), a.meta.hasAttribute('data-eco-was')]).toEqual(['#0B272F', false]);
    const src = readFileSync(join(process.cwd(), 'leaders-app/src/eco-ask.js'), 'utf8');
    expect(src).toContain('_frame = paintEcoFrame(win.document); if (_frame) holdEcoTheme(win.document);');
    expect(src).toContain('if (layer) restoreEcoTheme(layer.ownerDocument); layer?.remove();');
  });
});
