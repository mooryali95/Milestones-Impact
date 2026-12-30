// روابط لوحة الجهة: كل عرض بعنوانه، والروابط القديمة وروابط الرسائل تصل إلى مكانها
import { describe, expect, it } from 'vitest';
import { ORG_VIEWS, orgHref, orgUrl, orgViewPatch, mergeSearch, parseOrgRoute, sameSearch } from './org-route.js';
import { ORG_VIEW_AR } from '../../supabase/functions/leaders-api/org-view-text.js';

describe('عنوان العرض', () => {
  it('لكل عرض اسم، ورابطه يُقرأ إليه بدفعته', () => {
    expect(Object.keys(ORG_VIEW_AR.tab)).toEqual([...ORG_VIEWS]);
    for (const v of ORG_VIEWS) { const u = new URL(orgHref(v, 'c1'), 'https://x'); expect(parseOrgRoute(u.search)).toMatchObject({ view: v, cohort: 'c1', msgs: false }); }
    expect(orgHref('')).toBe('/org');
  });
  it('ما لا يُعرف يُهمل: عرض أو ترتيب أو معرّف غريب', () => {
    expect(parseOrgRoute('?view=x&sort=z&cohort=%3Cb%3E')).toMatchObject({ view: '', sort: 'name', cohort: null });
  });
  it('التصفية تُقرأ، ومشارك مفتوح يفتح «المشاركون»', () => {
    expect(parseOrgRoute('?view=people&q=%D8%B3&stage=%40pre&sort=recent')).toMatchObject({ view: 'people', q: 'س', stage: '@pre', sort: 'recent' });
    expect(parseOrgRoute('?person=p1')).toMatchObject({ view: 'people', person: 'p1' });
    expect(parseOrgRoute('?view=impact&person=p1').person).toBeNull();
  });
  it('فتح عرض يُبقي الدفعة ويترك تصفية غيره', () => {
    expect(mergeSearch('?view=people&cohort=c1&q=x&person=p1', orgViewPatch('impact'))).toBe('?view=impact&cohort=c1');
  });
});

describe('الإغلاق', () => {
  it('رجوع حين يكون المدخل السابق هو القائمة نفسها، مهما كان ترتيب المفاتيح', () => {
    expect(sameSearch('?view=people&cohort=c1', '?cohort=c1&view=people')).toBe(true);
    expect(sameSearch('', '')).toBe(true);
    expect(sameSearch('?view=people', '?view=people&q=x')).toBe(false);
    expect(sameSearch(undefined, '')).toBe(false);
  });
});

describe('الروابط القديمة', () => {
  it('ذيل الملخص الأسبوعي إلى بريد الجهة، ورابط المقيّمين إلى «اليوم» بمرساته', () => {
    expect(parseOrgRoute('?tab=messages&prefs=coord_digest').msgs).toBe(true);
    expect(orgUrl('/org', '?tab=messages&prefs=coord_digest', '')).toBe('/org?tab=messages&prefs=coord_digest');
    expect(parseOrgRoute('', '#ra-h').view).toBe('');
    expect(orgUrl('/org', '', '#ra-h')).toBe('/org#ra-h');
  });
  it('مراسي الصفحة الواحدة تُكتب بعروضها', () => {
    expect(orgUrl('/org', '', '#op-people-h')).toBe('/org?view=people');
    expect(orgUrl('/org', '', '#op-init-h')).toBe('/org?view=initiatives');
    expect(orgUrl('/org', '', '#op-dl-h')).toBe('/org?view=impact');
    expect(orgUrl('/org', '?tab=people', '')).toBe('/org?view=people');
    expect(orgUrl('/org', '?view=people&q=x', '')).toBe('/org?view=people&q=x');
  });
});
