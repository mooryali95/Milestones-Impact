// ذاكرة القراءة (query-cache.js): المدة، والإسقاط بعد الكتابة، وطلب واحد لكل مفتاح، ورد قديم لا يكتب بعد الإسقاط، والتأخير
import { describe, expect, it, vi } from 'vitest';
import { capDetailCache, capListCache, capWritten, createQueryCache, debounced } from './query-cache.js';

const ok = (v) => ({ success: true, v });

describe('createQueryCache', () => {
  it('يعيد المحفوظ الحديث بلا طلب، ويطلب بعد انقضاء المدة مع بقاء القديم ظاهرًا', async () => {
    let t = 0;
    const c = createQueryCache({ ttl: 60_000, now: () => t });
    const fn = vi.fn(async () => ok(fn.mock.calls.length));
    expect(await c.fetch('a', fn)).toEqual(ok(1));
    t = 59_999;
    expect(await c.fetch('a', fn)).toEqual(ok(1));
    expect(fn).toHaveBeenCalledTimes(1);
    t = 60_000;
    expect(c.isFresh('a')).toBe(false);
    expect(c.peek('a')).toEqual(ok(1));
    expect(await c.fetch('a', fn)).toEqual(ok(2));
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('طلبان متزامنان للمفتاح نفسه طلب واحد، وforce يتجاوز الحديث', async () => {
    const c = createQueryCache();
    let release;
    const fn = vi.fn(() => new Promise((r) => { release = () => r(ok(1)); }));
    const a = c.fetch('k', fn);
    const b = c.fetch('k', fn);
    await Promise.resolve(); await Promise.resolve();
    release();
    expect(await a).toEqual(await b);
    expect(fn).toHaveBeenCalledTimes(1);
    await c.fetch('k', async () => ok(2), { force: true });
    expect(c.peek('k')).toEqual(ok(2));
  });

  it('لا يحفظ الرد الفاشل', async () => {
    const c = createQueryCache();
    await c.fetch('k', async () => ({ success: false, message: 'x' }));
    expect(c.peek('k')).toBeUndefined();
  });

  it('الإسقاط بالبادئة أو بالدالة، ورد طلب بدأ قبل الإسقاط لا يُكتب في الذاكرة', async () => {
    const c = createQueryCache();
    c.set('list:1', ok(1)); c.set('list:2', ok(2)); c.set('cap:9', ok(9));
    c.invalidate('list:');
    expect(c.peek('list:1')).toBeUndefined();
    expect(c.peek('cap:9')).toEqual(ok(9));
    c.invalidate((k) => k === 'cap:9');
    expect(c.peek('cap:9')).toBeUndefined();
    let release;
    const p = c.fetch('x', () => new Promise((r) => { release = () => r(ok('old')); }));
    await Promise.resolve();
    c.invalidate('x');
    release();
    expect(await p).toEqual(ok('old'));      // من طلبه يأخذه
    expect(c.peek('x')).toBeUndefined();     // ولا يُحفظ فوق ما بعد الكتابة
  });

  it('capWritten يُسقط القوائم كلها ومبادرتها وحدها', () => {
    capListCache.set('{"page":1}', ok(1));
    capDetailCache.set('p1', ok('p1')); capDetailCache.set('p2', ok('p2'));
    capWritten('p1');
    expect(capListCache.peek('{"page":1}')).toBeUndefined();
    expect(capDetailCache.peek('p1')).toBeUndefined();
    expect(capDetailCache.peek('p2')).toEqual(ok('p2'));
  });

  it('الحد الأعلى يُسقط الأقدم', () => {
    const c = createQueryCache({ max: 2 });
    c.set('a', ok(1)); c.set('b', ok(2)); c.set('c', ok(3));
    expect(c.peek('a')).toBeUndefined();
    expect(c.peek('c')).toEqual(ok(3));
  });
});

describe('debounced', () => {
  it('ينفذ الأخير وحده بعد السكون', () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const d = debounced(fn, 150);
    d(1); vi.advanceTimersByTime(100); d(2); vi.advanceTimersByTime(100); d(3);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(150);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith(3);
    vi.useRealTimers();
  });
});

describe('إصلاحات المراجعة', () => {
  it('إسقاط مفتاح لا يمنع حفظ رد مفتاح آخر جارٍ، ولا يُشارك طلبه القديم', async () => {
    const c = createQueryCache();
    let relB; const pb = c.fetch('b', () => new Promise((r) => { relB = () => r(ok('b')); }));
    let relA; const pa = c.fetch('a', () => new Promise((r) => { relA = () => r(ok('old')); }));
    await Promise.resolve();
    c.invalidate((k) => k === 'a');
    const fn2 = vi.fn(async () => ok('new'));
    const pa2 = c.fetch('a', fn2);
    expect(fn2).not.toHaveBeenCalled(); await pa2; expect(fn2).toHaveBeenCalledTimes(1);
    relA(); relB(); await pa; await pb;
    expect(c.peek('a')).toEqual(ok('new'));
    expect(c.peek('b')).toEqual(ok('b'));
  });
  it('clear يمنع حفظ ردود بدأت قبله، وclearCapCaches يفرغ الذاكرتين', async () => {
    const { clearCapCaches } = await import('./query-cache.js');
    const c = createQueryCache();
    let rel; const p = c.fetch('k', () => new Promise((r) => { rel = () => r(ok(1)); }));
    await Promise.resolve(); c.clear(); rel(); await p;
    expect(c.peek('k')).toBeUndefined();
    capListCache.set('x', ok(1)); capDetailCache.set('1', ok(1));
    clearCapCaches();
    expect(capListCache.peek('x')).toBeUndefined(); expect(capDetailCache.peek('1')).toBeUndefined();
  });
  it('capAwareL يُسقط بعد كتابة ولا يُسقط بعد قراءة', async () => {
    const { capAwareL, isCapWrite } = await import('./query-cache.js');
    const L = capAwareL(async () => ok(1));
    capListCache.set('x', ok(1)); capDetailCache.set('7', ok(1));
    await L('admin.capstone', { participant_id: 7 });
    await L('admin.capstone-journey', { participant_id: 7 });
    await L('admin.capstone-approve-pending', { dry: true });
    expect(capDetailCache.peek('7')).toEqual(ok(1));
    await L('admin.capstone-update', { participant_id: 7, decision: 'x' });
    expect(capDetailCache.peek('7')).toBeUndefined(); expect(capListCache.peek('x')).toBeUndefined();
    expect(isCapWrite('admin.capstone-journey', { participant_id: 7, chapter: 'a' })).toBe(true);
  });
  it('قرار رمز التحقق: القائمة تبقى ظاهرة معلَّمة قديمة، والمبادرة تُسقط؛ وأي خيار آخر يُسقط القائمة', async () => {
    const { capAwareL, keepsListRow } = await import('./query-cache.js');
    const L = capAwareL(async () => ok(1));
    capListCache.set('x', ok(1)); capDetailCache.set('7', ok(1));
    await L('admin.capstone-options', { participant_id: 7, qr: 'show', reason: '' });
    expect(capListCache.peek('x')).toEqual(ok(1)); expect(capListCache.isFresh('x')).toBe(false);
    expect(capDetailCache.peek('7')).toBeUndefined();
    expect(keepsListRow('admin.capstone-options', { participant_id: 7, qr: 'show', lang: 'en' })).toBe(false);
    await L('admin.capstone-options', { participant_id: 7, lang: 'en' });
    expect(capListCache.peek('x')).toBeUndefined();
  });
});
