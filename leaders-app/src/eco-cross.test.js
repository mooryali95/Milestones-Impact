// عبور القادة إلى الأدوات بمواصفة الأدوات (eco-cross.js وeco-frame.js): مهلة 4 ثوانٍ وإعادة حتى ثلاث محاولات بتراجع 300 ثم 900،
// وجملة الخادم عند رفضه والجملة العامة عند تعذّر الوصول إليه، وإغلاق التبويب عند الفشل، وإطار العبور في التبويب المغادر بنص الأدوات حرفًا بحرف.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';
import { ECO_CROSS_FAIL, ECO_CROSSING, ECO_TICKET_BACKOFF, ECO_TICKET_TIMEOUT, ECO_TICKET_TRIES, ecoCross, ecoTicket } from './eco-cross.js';
import { ECO_FRAME_BG, ECO_FRAME_CSS, paintEcoTab } from './eco-frame.js';
import { session } from './api.js';
import { _resetTelemetry } from './telemetry.js';
import * as sspdfFrame from '../../SSPDF/src/lib/ecoFrame.js';
import { ECO_TEXT } from '../../SSPDF/src/lib/ecoHub.js';
import { BRAND } from '../../shared/js/brand.js';

const T = 'A'.repeat(43);
const OK = { success: true, ticket: T, url: 'https://planner.example/' };
// ask محقون: كل جواب جسم، أو { status, body }، أو دالة ترمي
function asker(answers) {
  const calls = [], slept = [];
  const ask = async (action, body, opts) => {
    calls.push({ action, body, net: opts?.net });
    const a = answers[Math.min(calls.length - 1, answers.length - 1)];
    if (typeof a === 'function') return a();
    if (a && 'status' in a) { opts?.seen?.(a.status); return a.body; }
    opts?.seen?.(200);
    return a;
  };
  return { ask, calls, slept, sleep: async (ms) => { slept.push(ms); } };
}
const BUSY = { success: false, message: 'الخادم مشغول لحظيًا، حاول بعد ثوانٍ', code: 'busy' };
const NET = { status: 0, body: { success: false, message: 'تعذّر الاتصال', code: 'network' } };
const tabOf = () => {
  const win = new JSDOM('<!doctype html><html><head></head><body></body></html>').window;
  const tab = { document: win.document, opener: {}, closed: 0, replaced: [], close() { tab.closed += 1; }, location: { replace: (u) => tab.replaced.push(u) } };
  return tab;
};

describe('تذكرة العبور من القادة: مهلة وإعادة', () => {
  it('الثوابت ثوابت الأدوات: 4000 للمحاولة، وثلاث محاولات، وتراجع 300 ثم 900', () => {
    expect([ECO_TICKET_TIMEOUT, ECO_TICKET_TRIES, ECO_TICKET_BACKOFF]).toEqual([4000, 3, [300, 900]]);
  });
  it('الطلب من عميل التطبيق بجلسته، بمهلة 4 ثوانٍ وبلا إعادة داخلية تضاعف المحاولات', async () => {
    const a = asker([OK]);
    expect(await ecoTicket('planner', a)).toEqual(OK);
    expect(a.calls).toEqual([{ action: 'eco.ticket', body: { app: 'planner' }, net: { timeout: 4000, budget: 0 } }]);
    expect(a.slept).toEqual([]);
  });
  it('انقطاع الشبكة أو المهلة: تُعاد بتراجع 300 ثم 900 وتنجح الثالثة', async () => {
    const a = asker([NET, () => { throw new TypeError('Failed to fetch'); }, OK]);
    expect(await ecoTicket('planner', a)).toEqual(OK);
    expect(a.calls.length).toBe(3);
    expect(a.slept).toEqual([300, 900]);
  });
  it('500 و502 و503 تُعاد، وبعد ثلاث محاولات تتوقف', async () => {
    for (const status of [500, 502, 503]) {
      const a = asker([{ status, body: BUSY }]);
      expect(await ecoTicket('planner', a), status).toBeNull();
      expect(a.calls.length, status).toBe(3);
      expect(a.slept, status).toEqual([300, 900]);
    }
    // 500 بجسم من الدالة نفسها يُعاد أيضًا كما في الأدوات
    const b = asker([{ status: 500, body: { success: false, message: 'خطأ' } }, OK]);
    expect(await ecoTicket('planner', b)).toEqual(OK);
    expect(b.slept).toEqual([300]);
  });
  it('رفض الخادم بجوابه ليس عطلًا: لا يُعاد', async () => {
    for (const ans of [{ status: 200, body: { success: false, message: 'غير مستحق' } }, { status: 401, body: { success: false, code: 'session' } }, { status: 504, body: BUSY }, { status: 200, body: { success: true } }]) {
      const a = asker([ans]);
      expect(await ecoTicket('planner', a)).toBeNull();
      expect(a.calls.length).toBe(1);
    }
  });
});

describe('تذكرة العبور عبر عميل التطبيق الحقيقي (api.js)', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); _resetTelemetry(); });
  const tickets = (f) => f.mock.calls.filter(([, init]) => JSON.parse(init?.body || '{}').action === 'eco.ticket');
  it('طلب عالق يُقطع عند 4 ثوانٍ ويُعاد، وثلاث محاولات عالقة تنتهي بلا تذكرة', async () => {
    vi.useFakeTimers();
    const store = new Map([['mi_leaders_session', 'tok-1']]);
    vi.stubGlobal('localStorage', { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) });
    const f = vi.fn((url, init) => new Promise((ok, no) => {
      if (JSON.parse(init?.body || '{}').action !== 'eco.ticket') { ok({ status: 200, headers: { get: () => null }, json: async () => ({ success: true }), clone() { return this; } }); return; }
      init.signal?.addEventListener('abort', () => no(new DOMException('aborted', 'AbortError')));
    }));
    vi.stubGlobal('fetch', f);
    expect(session.get()).toBe('tok-1');
    const p = ecoTicket('planner');
    await vi.advanceTimersByTimeAsync(3999);
    expect(tickets(f).length).toBe(1);
    // الجلسة في الجسم كما في كل طلب: لا يُتجاوز دخول التطبيق
    expect(JSON.parse(tickets(f)[0][1].body)).toMatchObject({ action: 'eco.ticket', app: 'planner', token: 'tok-1' });
    await vi.advanceTimersByTimeAsync(1);
    await vi.advanceTimersByTimeAsync(300);
    expect(tickets(f).length).toBe(2);
    await vi.advanceTimersByTimeAsync(4000 + 900);
    expect(tickets(f).length).toBe(3);
    await vi.advanceTimersByTimeAsync(4000);
    expect(await p).toBeNull();
    expect(tickets(f).length).toBe(3);
  });
  it('502 من البوابة ثم نجاح: التذكرة تصل في المحاولة الثانية', async () => {
    const store = new Map([['mi_leaders_session', 'tok-1']]);
    vi.stubGlobal('localStorage', { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) });
    let n = 0;
    const res = (status, body) => ({ status, headers: { get: () => null }, json: async () => body, clone() { return this; } });
    const f = vi.fn(async (url, init) => {
      if (JSON.parse(init?.body || '{}').action !== 'eco.ticket') return res(200, { success: true });
      n += 1;
      return n === 1 ? res(502, null) : res(200, OK);
    });
    vi.stubGlobal('fetch', f);
    const slept = [];
    expect(await ecoTicket('planner', { sleep: async (ms) => { slept.push(ms); } })).toEqual(OK);
    expect([n, slept]).toEqual([2, [300]]);
  });
});

describe('العبور: التبويب والإطار', () => {
  it('النجاح: يُرسم الإطار في التبويب ثم يُوجَّه إلى التذكرة في جزء الرابط بعد #', async () => {
    const tab = tabOf(), a = asker([OK]);
    const win = { open: (u, t) => { expect([u, t]).toEqual(['', '_blank']); return tab; }, location: { assign() { throw new Error('لا يُوجَّه التطبيق نفسه'); } } };
    expect(await ecoCross({ key: 'planner', url: 'https://p' }, { win, ...a })).toEqual({ ok: true });
    expect(tab.document.querySelector('.eco-frame > i')).toBeTruthy();
    expect(tab.document.querySelector('.eco-frame').getAttribute('aria-hidden')).toBe('true');
    expect(tab.document.querySelector('.eco-frame').textContent).toBe('');
    expect(tab.document.querySelector('meta[name="theme-color"]').getAttribute('content')).toBe(ECO_FRAME_BG);
    expect(tab.document.querySelector('script')).toBeNull();
    expect(tab.replaced).toEqual([`https://planner.example/#eco=${T}`]);
    expect([tab.opener, tab.closed]).toEqual([null, 0]);
  });
  it('رفض الخادم بجملته: تُعرض جملته هو، ويُغلق التبويب، ولا يُعاد الطلب', async () => {
    const RATE = 'محاولات كثيرة. انتظر قليلًا ثم حاول';
    for (const [ans, want] of [[{ status: 429, body: { success: false, message: RATE, code: 'eco_rate' } }, RATE],
      [{ status: 403, body: { success: false, message: 'هذه الأداة ليست مفتوحة لك بعد', code: 'eco_not_entitled' } }, 'هذه الأداة ليست مفتوحة لك بعد'],
      // رفض بلا جملة، أو جملة فارغة، أو رد ناجح بلا تذكرة: الجملة العامة
      [{ status: 401, body: { success: false, code: 'session' } }, ECO_CROSS_FAIL], [{ status: 400, body: { success: false, message: '  ' } }, ECO_CROSS_FAIL],
      [{ status: 200, body: { success: true, message: 'ليست جملة رفض' } }, ECO_CROSS_FAIL]]) {
      const tab = tabOf(), a = asker([ans]);
      const r = await ecoCross({ key: 'planner', url: 'https://p' }, { win: { open: () => tab, location: { assign() { throw new Error('لا توجيه عند الفشل'); } } }, ...a });
      expect(r).toEqual({ ok: false, message: want });
      expect([tab.closed, tab.replaced, a.calls.length]).toEqual([1, [], 1]);
    }
    // والخادم يقول جملة الحد فعلًا
    expect(readFileSync(join(process.cwd(), 'supabase/functions/leaders-api/eco.ts'), 'utf8')).toContain(`rate: ['${RATE}', 429]`);
  });
  it('الفشل بلا جواب من الخادم (شبكة، مهلة، عطل): يُغلق التبويب المفتوح مسبقًا، والجملة العامة وحدها', async () => {
    for (const ans of [NET, { status: 503, body: BUSY }, { status: 500, body: { success: false, message: 'خطأ داخلي' } }]) {
      const tab = tabOf(), a = asker([ans]);
      const r = await ecoCross({ key: 'planner', url: 'https://p' }, { win: { open: () => tab, location: { assign() { throw new Error('لا توجيه عند الفشل'); } } }, ...a });
      expect(r).toEqual({ ok: false, message: 'لم يكتمل العبور، أعد المحاولة بعد لحظة' });
      expect([tab.closed, tab.replaced]).toEqual([1, []]);
    }
  });
  it('تبويب محجوب: الفشل لا يرمي، والنجاح يوجّه التطبيق نفسه', async () => {
    const assigned = [];
    const win = { open: () => null, location: { assign: (u) => assigned.push(u) } };
    expect((await ecoCross({ key: 'planner', url: 'https://p' }, { win, ...asker([NET]) })).ok).toBe(false);
    expect(assigned).toEqual([]);
    expect(await ecoCross({ key: 'planner', url: 'https://p/' }, { win, ...asker([{ success: true, ticket: T }]) })).toEqual({ ok: true });
    expect(assigned).toEqual([`https://p/#eco=${T}`]);
    expect(paintEcoTab(null)).toBeNull();
  });
  it('الإطار نص الأدوات حرفًا بحرف، والنصوص نصوصها', () => {
    expect(ECO_FRAME_CSS).toBe(sspdfFrame.ECO_FRAME_CSS);
    expect(ECO_FRAME_BG).toBe(sspdfFrame.ECO_FRAME_BG);
    expect(ECO_CROSSING).toBe(ECO_TEXT.crossing);
    expect(ECO_CROSS_FAIL).toBe('لم يكتمل العبور، أعد المحاولة بعد لحظة');
    expect(ECO_CROSS_FAIL).not.toMatch(/[-‐-―−]/);
    // الإطار يطابق إطار أدوات SSPDF حرفًا بحرف (ألوانه السابقة) حتى تتوحد هناك؛ والهوية هنا على ألوانها الرسمية
    expect([BRAND.ink.toUpperCase(), BRAND.copper.toUpperCase()]).toEqual(['#07131A', '#D9A85A']);
    expect(ECO_FRAME_CSS).toContain('background:#061318');
    expect(ECO_FRAME_CSS).toContain('background:#C79A4B');
  });
});
