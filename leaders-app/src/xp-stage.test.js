import { describe, expect, it } from 'vitest';
import { gemSize, goldPart, orgSel, stageFull, stageOrgs, stageTitle } from './xp-stage.js';
import { inboxScopes, narrowPanel, narrowQueue, narrowReviews } from './xp-scope.js';
import { parseXpRoute, scopeOfRoute, scopePatch } from './xp-route.js';
import { inCohort, scopeCounts } from '../../supabase/functions/leaders-api/person-scope.js';
import { XP_STAGE_AR as T } from '../../supabase/functions/leaders-api/labels.js';

const card = (id, org_id, org_name, cohort_id) => ({ id, status: 'submitted', participant_id: id, org_id, org_name, cohort_id, cohort_name: 'دفعة' });
const ITEMS = [card('a', 'o1', 'هيئة', 'c1'), card('b', 'o1', 'هيئة', 'c2'), card('c', 'o2', 'شركة', 'c2'), card('d', null, null, 'c2')];
const REV = { success: true, items: ITEMS, capstones: [], gates_counted: 4, scopes: scopeCounts(ITEMS.map((x) => ({ ...x, kind: 'card' }))) };

describe('شاشة البداية: الجملة الكبيرة', () => {
  it('العدد بالحروف حتى العشرة وبصيغته العربية، والمطابقة في الفعل', () => {
    expect(T.waiting(1)).toEqual(['قرار واحد', 'ينتظرك اليوم']);
    expect(T.waiting(2)).toEqual(['قراران', 'ينتظرانك اليوم']);
    expect(T.waiting(8)).toEqual(['ثمانية قرارات', 'تنتظرك اليوم']);
    expect(T.waiting(10, false)).toEqual(['عشرة بنود', 'تنتظرك اليوم']);
    expect(T.waiting(13, false)).toEqual(['13 بندًا', 'ينتظرك اليوم']);
    expect(T.waiting(100)[0]).toBe('100 قرار');
    expect(T.waiting(101)[0]).toBe('101 قرار');
  });
  it('لا يُقال عدد ولا اكتمال قبل أن يُعرف، ولا عند التعذّر', () => {
    expect(stageTitle({ counted: false, done: true })[0]).toBe(T.counting);
    expect(stageTitle({ failed: true, total: 4 })).toEqual([T.failed, '']);
    expect(stageTitle({ done: true })[0]).toBe(T.done);
    expect(stageTitle({ isNew: true, done: true })[0]).toBe(T.hello);
    expect(stageTitle({ org: 'هيئة', total: 5 })).toEqual(['هيئة', 'خمسة قرارات تنتظرك اليوم']);
  });
  it('الذهب: من القاعدة، ويزيد بما أُنجز، ويكتمل حين يفرغ الصندوق', () => {
    expect(goldPart(8, 8)).toBeCloseTo(0.24);
    expect(goldPart(4, 8)).toBeCloseTo(0.62);
    expect(goldPart(0, 8)).toBe(1.1);
    // لا قرار ينتظر وبقي غيره: لا تكتمل
    expect(goldPart(0, 8, false)).toBeLessThan(1);
    expect(gemSize(1)).toBe(84);
    expect(gemSize(9)).toBeGreaterThan(gemSize(4));
    expect(gemSize(500)).toBeLessThanOrEqual(168);
  });
});

describe('الهاتف: الشاشة الكاملة لليوم المكتمل والأول وحدهما', () => {
  it('شريط ما دام عمل ينتظر أو لم يُعرف العدد، وتحت مرشح، وفي يوم جلسة', () => {
    expect(stageFull({ done: true, counted: true })).toBe(true);
    expect(stageFull({ done: false, counted: true })).toBe(false);
    expect(stageFull({ done: true, counted: false })).toBe(false);
    expect(stageFull({ done: true, counted: true, scoped: true })).toBe(false);
    expect(stageFull({ done: true, counted: true, live: true })).toBe(false);
    expect(stageFull()).toBe(false);
  });
});

describe('صف الجهات ومرشحه', () => {
  it('توزيع العدد نفسه: مجموع الجهات هو الإجمالي، والأكثر أولًا، والمستقل آخرًا بلا مرشح', () => {
    const orgs = stageOrgs(inboxScopes({ reviews: REV, offers: 1 }));
    expect(orgs.reduce((s, x) => s + x.n, 0)).toBe(5);
    expect(orgs[0]).toMatchObject({ name: 'هيئة', n: 2, sel: 'org:o1' });
    expect(orgs.find((x) => x.key === 'none').sel).toBe('org:none');
    expect(orgs.at(-1)).toMatchObject({ key: 'independent', sel: null });
  });
  it('الجهة تقصر العمل عليها وحدها، و«none» من لا جهة له، وما لا تُعرف جهته خارجها', () => {
    expect(narrowReviews(REV, orgSel('o1')).items.map((x) => x.id)).toEqual(['a', 'b']);
    expect(narrowReviews(REV, orgSel('o1')).gates_counted).toBe(2);
    expect(narrowReviews(REV, orgSel(null)).items.map((x) => x.id)).toEqual(['d']);
    expect(inCohort({ independent: true }, 'org:none')).toBe(false);
    expect(inCohort({}, 'org:none')).toBe(false);
    expect(narrowPanel({ n: 3, by_cohort: { c1: 3 } }, 'org:o1').n).toBe(0);
    expect(narrowQueue({ items: [], raters: 4 }, 'org:o1').raters).toBe(0);
  });
  it('العنوان: الجهة والدفعة لا تجتمعان، والقيمة الغريبة تُهمل', () => {
    expect(scopeOfRoute(parseXpRoute('/x', '?by_org=o1'))).toBe('org:o1');
    expect(scopeOfRoute(parseXpRoute('/x', '?cohort=c1'))).toBe('c1');
    expect(parseXpRoute('/x', '?by_org=a:b').org).toBe('');
    expect(scopePatch('org:o1')).toEqual({ by_org: 'o1', cohort: null });
    expect(scopePatch('c1')).toEqual({ cohort: 'c1', by_org: null });
    expect(scopePatch('')).toEqual({ cohort: '', by_org: null });
  });
});
