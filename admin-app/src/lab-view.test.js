import { describe, expect, it } from 'vitest';
import { byWeakest, cardsSay, cueSay, grantRows, labSay, masteryBar, openTo, toolLines, toolSub } from './lab-view.js';

const on = { id: 'a', title_ar: 'خريطة', active: true }, off = { id: 'b', title_ar: 'مخطط', active: false };
const org = (id, x) => ({ id: `g-${id}-${x?.item_id || 'all'}`, organization_id: id, item_id: null, live: true, ...x });
const person = (id, x) => ({ id: `p-${id}`, participant_id: id, item_id: null, live: true, ...x });
const say = (grants, items = [on, off]) => labSay({ items, grants });
const flat = (t) => t.replace(/\u00a0/g, ' ');

describe('جملة صدر المختبر', () => {
  it('المختبر كله غير أداة بعينها، ولكل منهما عدده', () => {
    const r = say([org(1), org(2), org(3), person(9, { item_id: 'a' })]);
    expect(flat(r.say)).toBe('المختبر كله مفتوح لـ3 جهات');
    expect(r.sub).toBe('وأداة واحدة لمشارك واحد. أداة واحدة من 2 مفعّلة');
    expect(say([org(1, { item_id: 'a' })]).say).toBe('أداة واحدة من المختبر مفتوحة لجهة واحدة');
  });
  it('من فُتح له كله لا يُعد مرة أخرى بأداة، والجهة الواحدة بمنحتين جهة واحدة', () => {
    expect(openTo({ items: [on], grants: [org(1), org(1, { item_id: 'a' })] })).toEqual({ whole: { orgs: 1, people: 0 }, some: { orgs: 0, people: 0 }, tools: 0 });
    expect(openTo({ items: [on, { ...on, id: 'c' }], grants: [org(1, { item_id: 'a' }), org(1, { item_id: 'c' })] })).toMatchObject({ some: { orgs: 1 }, tools: 2 });
  });
  it('المنتهية لا تُعد، ولا منحة أداة موقوفة', () => {
    for (const grants of [[org(1, { live: false })], [org(1, { item_id: 'b' })], []]) expect(say(grants).say).toBe('المختبر غير مفتوح الآن لجهة ولا لمشارك');
  });
  it('غياب المنح لا ينفي وصول الأدوات بالمستوى أو بمتطلب، إلا وكلها موقوفة', () => {
    expect(say([]).sub).toBe('أداة واحدة من 2 مفعّلة، وقد تصل أدواته بحسب المستوى أو بمتطلب في الرحلة');
    expect(say([], [off]).sub).toBe('كل أدواته موقوفة، فلا يظهر منها شيء');
    expect(say([], []).sub).toBe('لا أدوات فيه بعد');
  });
  it('الرد الناقص لا يُقال عنه مغلق', () => {
    expect(labSay({}).say).toBe('لم تصل قائمة من فُتح لهم المختبر');
  });
});

describe('المنح', () => {
  it('جهات ومشاركون، والقائم قبل المنتهي، والموقوف مقول', () => {
    const { orgs, people } = grantRows({ items: [on, off], orgs: [{ id: 1, name: 'جهة', short_name: '' }], grants: [
      org(1, { live: false, expires_at: '2026-12-10T20:59:59Z' }), org(1, { item_id: 'b' }), org(7), person(2, { participants: { full_name: 'ليان' }, item_id: 'x', expires_at: '2027-01-15T20:59:59Z' }),
    ] });
    expect(orgs.map((r) => [r.who, flat(r.line)])).toEqual([['جهة', 'مخطط، موقوفة الآن، بلا نهاية'], ['جهة محذوفة', 'المختبر كله، بلا نهاية'], ['جهة', expect.stringMatching(/^المختبر كله، انتهى 10 ديسمبر/)]]);
    expect(people.map((r) => [r.who, flat(r.line)])).toEqual([['ليان', expect.stringMatching(/^أداة محذوفة، حتى 15 يناير/)]]);
  });
  it('الرد الناقص قوائم فارغة', () => expect(grantRows({})).toEqual({ orgs: [], people: [] }));
});

describe('الأدوات', () => {
  it('الوصف بما وصل وحده، بلا undefined', () => {
    expect(toolLines({ kind: 'tool', dimension: 'milestone', min_level: 'beginner', minutes: 25, points: 60 })).toEqual(['أداة عمل، إدارة المشروعات', 'من المستوى التأسيسي، 25 دقيقة، 60 نقطة']);
    expect(toolLines({})).toEqual([]);
    expect(toolSub({ kind: 'tool', dimension: 'milestone', minutes: 25 })).toBe('أداة عمل في إدارة المشروعات، 25 دقيقة');
    expect(toolSub({})).toBe('');
  });
  it('بلا محاولات لا شريط، ومعها طوله من الأكثر تجربة', () => {
    const a = { stats: { people: 20, mastered: 5 } }, b = { stats: { people: 10, mastered: 5 } };
    expect(masteryBar({ stats: { people: 0 } }, [a])).toBeNull();
    expect(masteryBar({}, [a])).toBeNull();
    expect(masteryBar(b, [a, b, {}])).toEqual({ width: 50, done: 50 });
  });
  it('تنبيه طول الجواب بمعناه', () => expect([1, 2, 4].map(cueSay)).toEqual(['تُعرف إجابة خطوة واحدة من طولها', 'تُعرف إجابة خطوتين من طولها', 'تُعرف إجابة 4 خطوات من طولها']));
});

describe('البطاقات', () => {
  const c = (id, right_pct) => ({ id, right_pct });
  it('الأضعف أولًا، وما لم تُوضع آخرها لا صفرًا', () => expect(byWeakest([c(1, null), c(2, 80), c(3, 0)]).map((x) => x.id)).toEqual([3, 2, 1]));
  it('الصدر يعد ما دون النصف وحده', () => {
    expect(cardsSay([c(1, 49), c(2, 50)])).toBe('بطاقة واحدة صوابها أقل من النصف');
    expect(cardsSay([c(1, 10), c(2, 20), c(3, 30)])).toBe('3 بطاقات صوابها أقل من النصف');
    expect(cardsSay([c(1, 50)])).toBe('كل بطاقة وُضعت صوابها النصف فأكثر');
    expect(cardsSay([c(1, null)])).toBe('لم تُوضع بطاقة في مكان بعد');
  });
});
