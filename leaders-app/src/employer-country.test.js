// جهة العمل الفعلية والدولة (H4/H5/R6، تصور المرحلة 4، الترحيل 20261130300000)
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { COUNTRY_CODES, countryName, countryOptions, employerGaps, employerOf, normCountry } from '../../supabase/functions/leaders-api/countries.js';
import { filterRoster, groupRoster, NO_COUNTRY, rosterFacets } from './roster-facets.js';
import { placeRow } from '../../src/lib/brand/capstone.js';

const MIG = 'supabase/migrations/20261130300000_leaders_participant_employer_country.sql';

describe('الدولة: رمز ISO 3166-1 alpha-2 وحده', () => {
  it('249 رمزًا رسميًا بلا تكرار ولا رموز محجوزة', () => {
    expect(COUNTRY_CODES).toHaveLength(249);
    expect(new Set(COUNTRY_CODES).size).toBe(249);
    for (const c of ['UK', 'EU', 'XK', 'AN', 'SU']) expect(COUNTRY_CODES).not.toContain(c);
  });
  it('normCountry ينظّف ويرفض ما ليس رمزًا معيَّنًا', () => {
    expect(normCountry(' sa ')).toBe('SA');
    expect(normCountry('UK')).toBeNull();
    expect(normCountry('السعودية')).toBeNull();
    expect(normCountry('')).toBeNull();
  });
  it('الاسم العربي، والمنطقة أولًا في القائمة', () => {
    expect(countryName('SA')).toBe('السعودية');
    expect(countryName('xx')).toBe('');
    const opts = countryOptions();
    expect(opts).toHaveLength(249);
    expect(opts[0]).toEqual({ code: 'SA', name: 'السعودية' });
  });
});

describe('جهة العمل: employer_name، ثم ما كتبه غير المرتبط بجهة راعية', () => {
  it('المرتبط بجهة راعية لا تُعد جهتها جهة عمله', () => {
    expect(employerOf({ employer_name: 'جمعية السعادة', organization_id: 'o', organization_name: 'سفراء' })).toBe('جمعية السعادة');
    expect(employerOf({ organization_id: 'o', organization_name: 'سفراء' })).toBeNull();
    expect(employerOf({ organization_id: null, organization_name: 'شركة أ' })).toBe('شركة أ');
  });
  it('ما ينقص للتقرير', () => {
    expect(employerGaps({ organization_id: 'o', organization_name: 'سفراء' })).toEqual(['employer', 'country']);
    expect(employerGaps({ employer_name: 'ج', country: 'AE' })).toEqual([]);
  });
});

describe('الترحيل: العمودان خارج مشغّل اسم الجهة', () => {
  it('عمودان بقيدين، بلا تعبئة، ومسجّلان في migrations.js', () => {
    const sql = readFileSync(MIG, 'utf8');
    expect(sql).toMatch(/add column if not exists employer_name text/);
    expect(sql).toMatch(/country ~ '\^\[A-Z\]\{2\}\$'/);
    expect(sql).not.toMatch(/\bupdate\s+leaders\./i);
    expect(sql).toMatch(/deploy-gate: tolerant/);
    const list = readFileSync('supabase/functions/leaders-api/migrations.js', 'utf8');
    expect(list).toContain("'20261130300000_leaders_participant_employer_country'");
    expect(readFileSync('supabase/schema/baseline.sql', 'utf8')).toMatch(/participants_country_iso2/);
  });
  it('المشغّل participants_org_name لا يذكر العمودين', () => {
    const base = readFileSync('supabase/schema/baseline.sql', 'utf8');
    const fn = base.match(/FUNCTION leaders\.sync_participant_org_name\(\)[\s\S]*?\$function\$[\s\S]*?\$function\$/i)?.[0]
      || base.match(/sync_participant_org_name\(\)[\s\S]{0,800}/)[0];
    expect(fn).not.toMatch(/employer_name|country/);
  });
});

describe('وثيقة المبادرة: الجهة المستضيفة ثم جهة العمل، لا الجهة الراعية ولا الدفعة', () => {
  it('placeRow', () => {
    expect(placeRow({ host: 'جمعية', employer: 'ج', org: { name: 'سفراء' } })).toEqual([['الجهة المستضيفة', 'جمعية']]);
    expect(placeRow({ employer: 'جمعية السعادة', context: 'س', org: { name: 'سفراء' }, cohort: 'سفراء' })).toEqual([['جهة العمل', 'جمعية السعادة']]);
    expect(placeRow({ cohort: 'سفراء', org: { name: 'سفراء' } })).toEqual([]);
  });
  it('الخادم يرسل employer من employerOf', () => {
    expect(readFileSync('supabase/functions/leaders-api/capstone.ts', 'utf8')).toMatch(/employer: employerOf\(p\)/);
  });
});

describe('قائمة الخبير: تصفية وتجميع بالدولة وجهة العمل', () => {
  const items = [
    { id: 1, country: 'SA', employer: 'أ' }, { id: 2, country: 'AE', employer: 'ب' },
    { id: 3, country: 'SA', employer: 'ب' }, { id: 4, country: null, employer: '' },
  ];
  it('القيم بعددها', () => {
    const f = rosterFacets(items);
    expect(f.countries[0]).toEqual({ key: 'SA', label: 'السعودية', n: 2 });
    expect(f.employers.map((x) => x.key)).toEqual(['ب', 'أ']);
    expect(rosterFacets([{ id: 1 }])).toEqual({ countries: [], employers: [] });
  });
  it('التصفية', () => {
    expect(filterRoster(items, { country: 'SA' }).map((x) => x.id)).toEqual([1, 3]);
    expect(filterRoster(items, { country: 'SA', employer: 'ب' }).map((x) => x.id)).toEqual([3]);
    expect(filterRoster(items, {})).toHaveLength(4);
  });
  it('التجميع بعناوين، و«بلا دولة» آخرًا', () => {
    const g = groupRoster(items, 'country');
    expect(g[0]).toMatchObject({ head: true, key: 'SA', n: 2 });
    expect(g.at(-2)).toMatchObject({ head: true, label: NO_COUNTRY });
    expect(groupRoster(items, '')).toBe(items);
  });
});

describe('الواجهات تكتب الحقلين', () => {
  it('الملف الشخصي والإدارة والتقرير', () => {
    const prof = readFileSync('leaders-app/src/screens/Profile.jsx', 'utf8');
    expect(prof).toMatch(/need\('employer_name'\)/);
    expect(prof).toMatch(/name="country"/);
    const adm = readFileSync('admin-app/src/screens/Participants.jsx', 'utf8');
    expect(adm).toMatch(/name: 'employer_name'/);
    expect(adm).toMatch(/name: 'country', label: 'الدولة', type: 'select'/);
    expect(readFileSync('supabase/functions/leaders-api/index.ts', 'utf8')).toMatch(/'admin\.employer-gaps': \(_a, b\) => A\.employerGapsReport\(b\)/);
  });
});
