import { describe, it, expect } from 'vitest';
import { mergeProgressCols, mergedSortKey, progressPct, PROGRESS_PARTS } from './cap-progress.js';
import { WIDE_TABS, wideBody } from './leaders-tabs.js';

const C = (...keys) => keys.map((key) => ({ key }));
const keys = (cols) => cols.map((c) => c.key);

describe('mergeProgressCols: عمود «التقدم» الواحد', () => {
  it('يجمع المحاور الظاهرة في موضع أولها ويحفظ ترتيب الباقي', () => {
    const out = mergeProgressCols(C('name', 'status', 'ready', 'completeness', 'score', 'at', 'doc'));
    expect(keys(out)).toEqual(['name', 'status', 'progress', 'at', 'doc']);
    expect(keys(out[2].parts)).toEqual(PROGRESS_PARTS);
  });
  it('يقبل محورًا واحدًا أو محورين بعد الطي، ولا يغير ما بلا محاور', () => {
    expect(keys(mergeProgressCols(C('name', 'ready', 'doc')))).toEqual(['name', 'progress', 'doc']);
    expect(keys(mergeProgressCols(C('name', 'score', 'at'))[1].parts)).toEqual(['score']);
    const plain = C('name', 'doc');
    expect(mergeProgressCols(plain)).toBe(plain);
  });
  it('make يبني العمود المدمج', () => {
    expect(mergeProgressCols(C('a', 'ready'), (parts) => ({ key: 'x', n: parts.length }))[1]).toEqual({ key: 'x', n: 1 });
  });
});

describe('mergedSortKey', () => {
  const sk = (c) => (['ready', 'completeness'].includes(c.key) ? null : c.key);
  it('أول محور قابل للترتيب، والعمود العادي بمفتاحه', () => {
    expect(mergedSortKey({ parts: C('ready', 'completeness', 'score') }, sk)).toBe('score');
    expect(mergedSortKey({ parts: C('ready', 'score') }, (c) => c.key)).toBe('ready');
    expect(mergedSortKey({ parts: C('completeness') }, sk)).toBeNull();
    expect(mergedSortKey({ key: 'at' }, sk)).toBe('at');
  });
});

describe('progressPct', () => {
  it('الجاهزية متى عُرضت، وإلا نسبة الاكتمال، وإلا لا شريط', () => {
    expect(progressPct({ readiness: 94.4 }, true)).toBe(94);
    expect(progressPct({ readiness: 94, completeness: { done: 6, total: 12 } }, false)).toBe(50);
    expect(progressPct({ readiness: null, completeness: { done: 0, total: 0 } }, true)).toBeNull();
    expect(progressPct({ readiness: 140 }, true)).toBe(100);
  });
});

describe('WIDE_TABS: الجسم الأعرض لقوائم البيانات وحدها', () => {
  it('القوائم المسماة عريضة، وصفحة السجل المفتوح وصفحات القراءة لا', () => {
    for (const t of ['capstones', 'participants', 'orgs', 'progress']) expect(wideBody(t, null)).toBe(true);
    expect(wideBody('capstones', 'p1')).toBe(false);
    expect(wideBody('overview', null)).toBe(false);
    expect(wideBody('handbook', null)).toBe(false);
    expect(Object.isFrozen(WIDE_TABS)).toBe(true);
  });
});
