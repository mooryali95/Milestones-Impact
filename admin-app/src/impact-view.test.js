// قياس الأثر: الأعداد كما ردها الخادم، والأعمدة تطابقها أو لا تُرسم، والجمل سليمة عند 0 وواحد ومئات
import { describe, expect, it } from 'vitest';
import { barsSay, cautionSay, changeScale, frameSay, frames, MAX_BARS, MIN_SPAN, verdictBars, verdictCounts, verdictSay } from './impact-view.js';

const person = (key, change, i = 0) => ({ full_name: `مشارك ${i}`, overall: { change, verdict: { key } } });
const many = (spec) => { let i = 0; const list = spec.flatMap(([key, xs]) => xs.map((x) => person(key, x, i++))); return [list, { n: list.length, verdicts: Object.fromEntries(spec.map(([k, xs]) => [k, xs.length])) }]; };
const say = (verdicts, n, label, short) => verdictSay(verdictCounts(verdicts, n), label, short);

describe('الحكم في جملة', () => {
  it('كم تغيّرهم مؤكد من كم', () => {
    expect(say({ confirmed: 14, emerging: 5, none: 4, decline: 1 }, 24)).toBe('14 من 24 تغيّرهم مؤكد');
    expect(say({ confirmed: 1, none: 3 }, 4)).toBe('واحد من 4 تغيّره مؤكد');
    expect(say({ confirmed: 2, none: 3 }, 5)).toBe('اثنان من 5 تغيّرهما مؤكد');
    expect(say({ confirmed: 2 }, 2)).toBe('تغيّر المشاركَين مؤكد');
    expect(say({ confirmed: 1, none: 1 }, 2)).toBe('واحد من اثنين تغيّره مؤكد');
  });
  it('سطر الإطار يذكر من تراجع', () => {
    expect(say({ confirmed: 16, none: 7, decline: 1 }, 24, '', true)).toBe('16 من 24 تغيّرهم مؤكد، وواحد تراجع');
    expect(say({ confirmed: 8, none: 12, decline: 4 }, 24, '', true)).toBe('8 من 24 تغيّرهم مؤكد، و4 تراجعوا');
  });
  it('لا تغيّر مؤكد، ولا أحد، ومشارك وحيد', () => {
    expect(say({ emerging: 3 }, 3)).toBe('لا تغيّر مؤكد بين 3 مشاركين');
    expect(say({ decline: 3 }, 3)).toBe('لا تغيّر مؤكد، و3 من 3 تراجعوا');
    expect(say({ none: 1, decline: 1 }, 2)).toBe('لا تغيّر مؤكد، وواحد من اثنين تراجع');
    expect(say({ decline: 2 }, 2)).toBe('لا تغيّر مؤكد، وكلاهما تراجع');
    expect(say({ none: 5, decline: 2 }, 7)).toBe('لا تغيّر مؤكد، واثنان من 7 تراجعا');
    expect(say({}, 0)).toBe('لا حكم بعد');
    expect(say({ confirmed: 1 }, 1, 'تغير مؤكد')).toBe('تغيّر المشارك الوحيد مؤكد');
    expect(say({ none: 1 }, 1, 'لا دليل كافٍ')).toBe('المشارك الوحيد: لا دليل كافٍ');
  });
  it('أعداد لا تكتمل بعدد من قيسوا لا يُقال فيها «من كم»', () => {
    expect(verdictCounts({ confirmed: 14 }, 24).whole).toBe(false);
    expect(say({ confirmed: 14 }, 24)).toBe('تغيّر مؤكد عند 14 مشاركًا');
    expect(say({ none: 2 }, 24)).toBe('لا تغيّر مؤكد بعد');
    // حكم لا تعرفه الواجهة يُعد في المجموع، فلا تكذب الجملة
    expect(verdictCounts({ confirmed: 1, mystery: 1 }, 2)).toMatchObject({ sum: 2, whole: true, by: { confirmed: 1 } });
  });
});

describe('الأعمدة', () => {
  it('عمود لكل مشارك، والأعلى أولًا في كل حكم، والتراجع تحت الخط', () => {
    const [list, o] = many([['none', [3, 1]], ['confirmed', [20, 38]], ['decline', [-6]]]);
    const b = verdictBars(o, list);
    expect(b.groups.map((g) => [g.key, g.bars.map((x) => x.v)])).toEqual([['confirmed', [38, 20]], ['none', [3, 1]], ['decline', [-6]]]);
    expect(b).toMatchObject({ per: 1, up: 38, down: 6, span: 44, tall: 1 });
    expect(barsSay(b)).toBe('كل عمود مشارك، وطوله مقدار تغيّره');
  });
  it('قائمة لا تطابق أعداد الخادم لا تُرسم', () => {
    const [list, o] = many([['confirmed', [20, 21]], ['none', [1]]]);
    expect(verdictBars(o, list.slice(1))).toBeNull();
    expect(verdictBars({ n: 3, verdicts: { confirmed: 1, none: 2 } }, list)).toBeNull();
    expect(verdictBars({ n: 4, verdicts: o.verdicts }, list)).toBeNull();
    expect(verdictBars(o, [...list.slice(0, 2), person('mystery', 4)])).toBeNull();
    expect(verdictBars(o, [...list.slice(0, 2), person('none', null)])).toBeNull();
    expect(verdictBars(null, [])).toBeNull();
  });
  it('المئات: العمود عدة مشاركين ويُقال ذلك، ولا يضيع أحد، ولا يجتمع زيادة ونقص في عمود', () => {
    const [list, o] = many([['confirmed', Array.from({ length: 200 }, (_, i) => 60 - i / 5)], ['none', Array.from({ length: 187 }, (_, i) => 10 - i / 5)]]);
    const b = verdictBars(o, list), bars = b.groups.flatMap((g) => g.bars);
    expect(b.per).toBe(10);
    expect(bars.length).toBeLessThanOrEqual(MAX_BARS + 4);
    expect(bars.reduce((a, x) => a + x.n, 0)).toBe(387);
    expect(barsSay(b)).toBe('كل عمود 10 مشاركين أو أقل، وطوله متوسط تغيّرهم، والنازل تحت الخط نقص');
    const none = b.groups[1].bars.map((x) => x.v);
    expect(none.filter((v) => v < 0).length).toBeGreaterThan(0);
    expect(none).toEqual([...none].sort((x, y) => y - x));
  });
  it('حكم تراجع ومجموعه زاد: يُقال سببه، فلا يُقرأ العمود الصاعد زيادة بلا تنبيه', () => {
    const [list, o] = many([['confirmed', [20]], ['decline', [4, -6]]]);
    expect(barsSay(verdictBars(o, list))).toBe('كل عمود مشارك، وطوله مقدار تغيّره. والصاعد عند من تراجع: زاد مجموعه وتراجع في الاختبار أو تقدير المدير');
  });
  it('الكل بلا تغير: لا قسمة على صفر، والفرق الصغير لا يُكبَّر، زيادة كان أو نقصًا', () => {
    const at = (...xs) => { const [list, o] = many([['none', xs]]); return verdictBars(o, list); };
    expect(at(0, 0)).toMatchObject({ up: 0, down: 0, span: 1, tall: 0 });
    expect(at(3)).toMatchObject({ up: 3, down: 0, tall: 3 / MIN_SPAN });
    expect(at(-3)).toMatchObject({ up: 0, down: 3, tall: 3 / MIN_SPAN });
    expect(at(4, -2)).toMatchObject({ up: 4, down: 2, span: 6, tall: 6 / MIN_SPAN });
    const one = changeScale([{ overall: { composite_pre: 38, composite_post: 41 } }]);
    expect([one(38), one(41)]).toEqual([0, 0.15]);
  });
});

describe('الأطر والمشاركون والتنبيه', () => {
  it('الأكثر تغيرًا أولًا، وما لا مقارنة فيه وحده', () => {
    expect(frames({ a: { diff: 11 }, b: { diff: 25 }, c: { diff: null } }, ['a', 'b', 'c', 'd'])).toEqual({ rows: [{ d: 'b', c: { diff: 25 } }, { d: 'a', c: { diff: 11 } }], none: ['c', 'd'] });
    expect(frames(undefined, ['a'])).toEqual({ rows: [], none: ['a'] });
  });
  it('وصف الحجم من الخادم، والنقص تراجع', () => {
    expect(frameSay({ diff: 25, effect: 'كبير', level_up: 14 })).toBe('تغير كبير، و14 مشاركًا ارتقوا مستوى');
    expect(frameSay({ diff: -5, effect: 'متوسط', level_up: 0 })).toBe('تراجع متوسط، ولم يرتقِ أحد مستوى');
    expect(frameSay({ diff: 3 })).toBe('');
  });
  it('الشريط بين أدنى قيمة وأعلاها', () => {
    const at = changeScale([{ overall: { composite_pre: 40, composite_post: 80 } }, { overall: { composite_pre: 60, composite_post: 60 } }, {}]);
    expect([at(40), at(60), at(80)]).toEqual([0, 0.5, 1]);
    expect(changeScale([])(5)).toBe(0);
  });
  it('تنبيه قلة العدد يبقى، وأقصر حين يُعرف الحد، وإلا فنص الخادم', () => {
    const r = (paired, over) => ({ caution: 'نص الخادم', counts: { paired }, config: { min_n: 50 }, ...over });
    expect(cautionSay(r(24))).toBe('24 أقل من 50، فالنتيجة تصف هؤلاء وحدهم ولا تُعمَّم.');
    expect(cautionSay(r(1))).toBe('العدد أقل من 50، فالنتيجة تصف هذا المشارك وحده ولا تُعمَّم.');
    expect(cautionSay(r(60))).toBe('نص الخادم');
    expect(cautionSay(r(24, { config: {} }))).toBe('نص الخادم');
    expect(cautionSay(r(24, { caution: null }))).toBeNull();
  });
});
