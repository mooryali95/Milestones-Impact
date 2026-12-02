// المرحلة 2 من صفحة المبادرات: سياق القائمة في الرابط (الفلاتر وحدها، بلا بحث ولا صفحة)، وطابور المبادرات منفصل عن طابور
// المشاركين، والتالية بعد قرار أخرج المبادرة من القائمة
import { beforeEach, describe, expect, it } from 'vitest';
import { ctxParam, nextAfter, readCtx, readQueue, saveQueue, staleQueue } from './review-queue.js';
import { formatRoute, parseRoute } from './route.js';

const store = new Map();
globalThis.sessionStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) };
const KEYS = ['q', 'view', 'org', 'scope', 'cohort', 'reviewer', 'waited', 'decided', 'sort', 'page'];

describe('سياق القائمة في الرابط (ctxParam/readCtx)', () => {
  beforeEach(() => store.clear());
  it('ذهاب وإياب: الفلاتر نفسها، والبحث والصفحة لا يدخلان الرابط', () => {
    const f = { q: 'سارة الأحمد', view: 'submitted', org: 'o1', reviewer: 'none', waited: 'gt7', sort: '-at', page: '3', scope: '', cohort: '', decided: '' };
    const qs = ctxParam(f);
    expect(qs.startsWith('ctx=')).toBe(true);
    expect(decodeURIComponent(qs)).not.toContain('سارة');
    expect(qs).not.toContain('page');
    expect(readCtx(qs, KEYS)).toEqual({ ...f, q: '', page: '' });
  });
  it('قائمة بلا فلاتر سياق صالح فارغ، وبلا ctx فُتحت من خارج أي قائمة', () => {
    expect(readCtx(ctxParam({ view: '' }), KEYS)).toEqual(Object.fromEntries(KEYS.map((k) => [k, ''])));
    expect(readCtx('', KEYS)).toBeNull();
    expect(readCtx('view=submitted', KEYS)).toBeNull();
  });
  it('المسار بسؤاله: parseRoute يتجاهل السؤال، وformatRoute يحمله', () => {
    const h = formatRoute({ ctx: 'leaders', tab: 'capstones', id: 'p1', query: ctxParam({ view: 'submitted' }) });
    expect(h).toBe('#/leaders/capstones/p1?ctx=view%3Dsubmitted');
    expect(parseRoute(h)).toEqual({ ctx: 'leaders', tab: 'capstones', id: 'p1' });
    expect(readCtx(h.split('?')[1], KEYS).view).toBe('submitted');
  });
});

describe('طابور المبادرات', () => {
  beforeEach(() => store.clear());
  it('منفصل عن طابور المشاركين، ويحمل سياقه، وstaleQueue يعلّمه قديمًا', () => {
    saveQueue(['a', 'b'], 'ملفات');
    saveQueue(['x', 'y', 'z'], 'مقدَّمة', { scope: 'capstones', ctx: 'view=submitted' });
    expect(readQueue()).toEqual({ ids: ['a', 'b'], label: 'ملفات' });
    expect(readQueue('capstones')).toEqual({ ids: ['x', 'y', 'z'], label: 'مقدَّمة', ctx: 'view=submitted' });
    staleQueue('capstones');
    expect(readQueue('capstones')).toMatchObject({ ids: ['x', 'y', 'z'], ctx: 'view=submitted', stale: true });
    expect(readQueue().stale).toBeUndefined();
  });
  it('بعد قرار أخرجها: التالية أول ما بعدها وما زال في القائمة', () => {
    expect(nextAfter(['a', 'b', 'c', 'd'], ['a', 'c', 'd'], 'b')).toBe('c');
    expect(nextAfter(['a', 'b', 'c', 'd'], ['a', 'd'], 'b')).toBe('d');
    expect(nextAfter(['a', 'b'], ['a'], 'b')).toBeNull();
    // لم تكن في الطابور القديم (تبويب جديد): أول القائمة
    expect(nextAfter([], ['k', 'l'], 'b')).toBe('k');
  });
});
