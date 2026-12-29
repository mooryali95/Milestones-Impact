// @vitest-environment jsdom
// دليل مسؤول الجهة في لوحته: عنوانه في الرابط، وأقسامه من نصه، والموضع على الجهاز وحده
import { describe, expect, it } from 'vitest';
import { ORG_GROUPS, orgGuide } from './org-library.js';
import { orgUrl, parseOrgRoute } from './org-route.js';

describe('دليل مسؤول الجهة', () => {
  it('كتاب واحد بأقسامه ومقدمته وصورته', () => {
    const t = orgGuide();
    expect(Object.keys(ORG_GROUPS)).toEqual([t.group]);
    expect(t).toMatchObject({ id: 'oguide', title: 'دليل مسؤول الجهة' });
    expect(t.art).toBeTruthy();
    const d = document.createElement('div'); d.innerHTML = t.html;
    const heads = [...d.querySelectorAll('h3')].map((x) => x.textContent);
    expect(heads.length).toBeGreaterThanOrEqual(8);
    expect(heads[0]).toBe('ادخل وابدأ من «نظرة عامة»');
    expect(t.html).not.toMatch(/###|\*\*|undefined/);
  });
  it('الرابط: ‎?tab=guide‎ يفتحه ويبقى كما كُتب، والعرض الذي تحته محفوظ', () => {
    expect(parseOrgRoute('?view=people&tab=guide')).toMatchObject({ view: 'people', guide: true, msgs: false });
    expect(parseOrgRoute('?view=people')).toMatchObject({ guide: false });
    expect(parseOrgRoute('?tab=messages')).toMatchObject({ guide: false, msgs: true });
    expect(orgUrl('/org', '?tab=guide', '')).toBe('/org?tab=guide');
  });
});
