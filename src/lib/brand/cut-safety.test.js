// سلامة حد الصفحة في البديل المصور (2026-12-15): الحد لا يمر في حبر، ويُرفع إلى أقرب صف أبيض، وهامش أمان قبل الباب الإجباري،
// وإعادة التخطيط من الحد الجديد بالقواعد نفسها
import { describe, expect, it } from 'vitest';
import { cleanAt, CUT_CLEAR, cutFromInk, forcedCut, FORCED_PAD, headAt, planPages, safeCut, snapAboveInk } from './pdf.js';

// صفوف حبر من y0: [من، إلى) لكل كتلة
const ink = (y0, n, blocks) => { const a = new Uint8Array(n); for (const [f, t] of blocks) for (let y = f; y < t; y++) if (y - y0 >= 0 && y - y0 < n) a[y - y0] = 1; return a; };

describe('cutFromInk: الحد في صفوف بيضاء', () => {
  it('حد في فراغ يبقى كما هو', () => {
    const rows = ink(976, 48, [[960, 990], [1010, 1030]]);
    expect(cutFromInk(rows, 976, 1000)).toBe(1000);
    expect(cleanAt(rows, 976, 1000)).toBe(true);
  });
  it('حد يقطع عنوانًا يُرفع إلى أقرب صف أبيض فوقه، والباقي للتالية', () => {
    // عنوان باب انزاح فوق الحد: حبره 992..1012 والحد 1000
    const rows = ink(976, 48, [[992, 1012]]);
    expect(cleanAt(rows, 976, 1000)).toBe(false);
    const y = cutFromInk(rows, 976, 1000, { max: 1000 });
    expect(y).toBe(992 - CUT_CLEAR);
    expect(cleanAt(rows, 976, y)).toBe(true);
  });
  it('لا يرتفع فوق الحد الأدنى، ولا صف أبيض في الشريط: الحد كما هو', () => {
    const full = ink(976, 48, [[900, 1100]]);
    expect(cutFromInk(full, 976, 1000)).toBe(1000);
    const rows = ink(976, 48, [[980, 1012]]);
    expect(cutFromInk(rows, 976, 1000, { min: 990, max: 1000 })).toBe(1000);
  });
  it('حبر يلمس الحد من أسفل (أعلى الصفحة التالية) يرفع الحد كذلك', () => {
    const rows = ink(976, 48, [[1000, 1020], [960, 970]]);
    const y = cutFromInk(rows, 976, 1000, { max: 1000 });
    expect(y).toBeLessThan(1000 - CUT_CLEAR + 1);
    expect(cleanAt(rows, 976, y)).toBe(true);
  });
});

describe('cutFromInk عند الكسر الإجباري: ينزل أولًا إلى الفراغ فوق الباب', () => {
  it('آخر سطر الباب السابق يمر بالحد والفراغ تحته قبل خط الباب: ينزل الحد إليه لا يرفع السطر إلى صفحة الباب', () => {
    // آخر سطر قبل الباب 990..1003، وخط الباب المرسوم من 1018
    const rows = ink(960, 96, [[990, 1003], [1018, 1030]]);
    const y = cutFromInk(rows, 960, 1000, { down: true, max: 1100 });
    expect(y).toBeGreaterThan(1003);
    expect(y).toBeLessThan(1018);
    expect(cleanAt(rows, 960, y)).toBe(true);
    // بلا down: أقرب صف أبيض في أي جهة ضمن المساحة، وفوقه حين لا يتسع المتن لما تحته
    expect(cleanAt(rows, 960, cutFromInk(rows, 960, 1000, { max: 1100 }))).toBe(true);
    expect(cutFromInk(rows, 960, 1000, { max: 1000 })).toBeLessThan(990);
  });
  it('لا ينزل عن مساحة المتن (max)', () => {
    const rows = ink(960, 96, [[990, 1003], [1018, 1030]]);
    expect(cutFromInk(rows, 960, 1000, { down: true, max: 1002 })).toBeLessThan(990);
  });
});

describe('forcedCut: هامش أمان عند الباب الإجباري', () => {
  it('فوق أعلى الباب بالهامش حين يخلو ما فوقه', () => {
    expect(forcedCut(1000, [{ top: 900, bottom: 950 }])).toBe(1000 - FORCED_PAD);
  });
  it('لا يعلو آخر حبر قبله', () => {
    expect(forcedCut(1000, [{ top: 980, bottom: 997.2 }])).toBe(998);
    // صندوق الباب نفسه (يبدأ عند الحد) لا يُحسب
    expect(forcedCut(1000, [{ top: 1000, bottom: 1080 }])).toBe(1000 - FORCED_PAD);
  });
});

describe('planPages من موضع بعينه (إعادة التخطيط بعد رفع حد)', () => {
  it('يبدأ من start وصفحاته بارتفاع المتن، ويحترم الكسر الإجباري التالي', () => {
    const plan = planPages({ total: 3000, cands: [{ y: 1500 }, { y: 1900 }], forced: [2200], pageH: 1000, firstH: 1100, start: 994 });
    expect(plan[0].start).toBe(994);
    expect(plan.some((p) => p.end === 2200)).toBe(true);
    expect(plan.at(-1).end).toBe(3000);
    for (const p of plan) expect(p.end - p.start).toBeLessThanOrEqual(1000);
  });
});

describe('snapAboveInk: الباب يبدأ صفحته بلا فراغ مرسوم فوقه', () => {
  it('ينزل الحد في الفراغ إلى ما فوق أول حبر بالهامش، ولا يجاوز max', async () => {
    const { snapAboveInk } = await import('./pdf.js');
    const rows = ink(960, 96, [[970, 980], [1030, 1040]]);
    expect(snapAboveInk(rows, 960, 990)).toBe(1030 - FORCED_PAD);
    expect(snapAboveInk(rows, 960, 990, { max: 1000 })).toBe(990);
    expect(snapAboveInk(ink(960, 96, []), 960, 990)).toBe(990);
  });
});

describe('المحتوى الفاتح والملون لا يسقط ولا يُشطر (tintRows/safeCut)', () => {
  it('بعد الكسر الإجباري: خط ذهبي فاتح فوق عنوان الباب يبقى في صفحة الباب (التخطي بصفوف غير البيضاء)', () => {
    // الخط الذهبي 1010..1012 (غير داكن)، وعنوان الباب الداكن 1030..1050
    const dark = ink(990, 96, [[1030, 1050]]);
    const tint = ink(990, 96, [[1010, 1012], [1030, 1050]]);
    const byDark = snapAboveInk(dark, 990, 1000);
    const byTint = snapAboveInk(tint, 990, 1000);
    expect(byDark).toBeGreaterThan(1012); // بالداكن وحده يُتخطى الخط فيسقط من كل صفحة
    expect(byTint).toBeLessThan(1010);
    expect(byTint).toBeGreaterThanOrEqual(1000);
  });
  it('شريط ملون عند الحد: يُرفع الحد فوقه ولا يُشطر، ولو خلا من الحبر الداكن', () => {
    const dark = ink(976, 48, []);
    const tint = ink(976, 48, [[995, 1010]]);
    const y = safeCut(dark, tint, 976, 1000, { max: 1000 });
    expect(y).toBeLessThan(995);
    expect(cleanAt(tint, 976, y)).toBe(true);
  });
  it('خلفية ملونة تملأ الشريط كله: يُرجع إلى الحبر الداكن وحده', () => {
    const dark = ink(976, 48, [[992, 1004]]);
    const tint = ink(976, 48, [[900, 1100]]);
    const y = safeCut(dark, tint, 976, 1000, { max: 1000 });
    expect(cleanAt(dark, 976, y)).toBe(true);
  });
});

describe('إعادة التخطيط داخل جدول طويل تحفظ رأسه المكرر', () => {
  const thead = { top: 100, bottom: 130, end: 3000 };
  const cands = Array.from({ length: 80 }, (_, i) => ({ y: 130 + i * 36, head: thead }));
  it('headAt: الرأس الجاري داخل الجدول، ولا رأس بعد نهايته أو فوقه', () => {
    expect(headAt(cands, 1500)).toBe(thead);
    expect(headAt(cands, 120)).toBe(null);
    expect(headAt([...cands, { y: 3010, head: null }], 3020)).toBe(null);
    expect(headAt(cands, 2999.5 + 10)).toBe(null);
  });
  it('planPages من موضع داخل الجدول: الصفحة الأولى تحمل الرأس', () => {
    const plan = planPages({ total: 3000, cands, forced: [], start: 1500, startHead: headAt(cands, 1500) });
    expect(plan[0].head).toBe(thead);
    expect(plan[0].start).toBe(1500);
  });
});
