import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { cellPeople, cohortMatrix, cohortsOf, countedIn, CSV_HEAD_AR, lastActivityAt, riskOf, rosterCsvRows, STUCK_MIN_DAYS } from '../../supabase/functions/leaders-api/cohort-map.js';
import { csv } from './coord.js';
import { NO_COUNTRY, NO_EMPLOYER } from './roster-facets.js';

const P = [
  { id: 1, name: 'سارة', cohort_id: 'c1', cohort: 'الأولى', stage: 'التأهيل', progress: 20, country: 'SA', employer: 'جمعية أ', stuck_days: 0 },
  { id: 2, name: 'عمر', cohort_id: 'c1', cohort: 'الأولى', stage: 'التأهيل', progress: 30, country: 'SA', employer: 'جمعية ب', stuck_days: 5 },
  { id: 3, name: 'هند', cohort_id: 'c2', cohort: 'الثانية', stage: 'التطبيق', progress: 70, country: 'KW', employer: '', stuck_days: STUCK_MIN_DAYS },
  { id: 4, name: 'خالد', cohort_id: 'c2', cohort: 'الثانية', stage: null, progress: 0, country: null, employer: 'جمعية أ', stuck_days: 0 },
  { id: 5, name: 'اختبار', cohort_id: 'c1', cohort: 'الأولى', stage: 'التأهيل', progress: 0, is_test: true, stuck_days: 40 },
  { id: 6, name: '=HYPERLINK("x")', cohort_id: 'c1', cohort: 'الأولى', stage: 'التأهيل', progress: 0, is_demo: true },
];

describe('خريطة الدفعة (H14)', () => {
  it('الخطر من stuck_days وحده (delayOf)', () => {
    expect(riskOf({ stuck_days: 0, late: 3 })).toBe('ok');
    expect(riskOf({ stuck_days: 1 })).toBe('late');
    expect(riskOf({ stuck_days: STUCK_MIN_DAYS })).toBe('stuck');
  });
  it('حساب الاختبار والعرض خارج الخريطة والتصدير', () => {
    expect(countedIn(P).map((x) => x.id)).toEqual([1, 2, 3, 4]);
    expect(countedIn(P, 'c1').map((x) => x.id)).toEqual([1, 2]);
    expect(rosterCsvRows(P)).toHaveLength(4);
  });
  it('مبدّل الدفعات من القائمة نفسها', () => {
    expect(cohortsOf(P).map((c) => c.id)).toEqual(['c1', 'c2']);
  });
  it('المصفوفة بالدول: «لم تبدأ بعد» أولًا، و«بلا دولة» آخرًا، والخلية بأسوأ خطر', () => {
    const m = cohortMatrix(countedIn(P), 'country');
    expect(m.rows.map((r) => r.label)).toEqual(['لم تبدأ بعد', 'التأهيل', 'التطبيق']);
    expect(m.cols[0].key).toBe('SA');
    expect(m.cols.at(-1).label).toBe(NO_COUNTRY);
    expect(m.cells['التأهيل|SA']).toMatchObject({ n: 2, late: 1, stuck: 0, risk: 'late' });
    expect(m.cells['التطبيق|KW'].risk).toBe('stuck');
    expect(m.total).toBe(4);
  });
  it('المصفوفة بالجهات، والنقر يصفّي من في الخلية', () => {
    const items = countedIn(P);
    const m = cohortMatrix(items, 'employer');
    expect(m.cols.map((c) => c.label)).toEqual(['جمعية أ', 'جمعية ب', NO_EMPLOYER]);
    expect(cellPeople(items, 'employer', 'التأهيل', 'جمعية أ').map((x) => x.id)).toEqual([1]);
    expect(cellPeople(items, 'employer', '', 'جمعية أ').map((x) => x.id)).toEqual([4]);
  });
  it('آخر نشاط أحدث طابع صالح', () => {
    expect(lastActivityAt(null, '2026-11-01T00:00:00Z', ['2026-11-20', 'x'], [undefined])).toBe('2026-11-20T00:00:00.000Z');
    expect(lastActivityAt(null, [])).toBeNull();
  });
  it('CSV بعناوين عربية وBOM، ولا يُقرأ معادلة', () => {
    const rows = rosterCsvRows([{ ...P[0], name: '=1+1', last_activity_at: '2026-11-20T10:00:00Z' }]);
    expect(rows[0][0]).toBe("'=1+1");
    expect(rows[0][6]).not.toBe('SA');
    expect(rows[0].at(-1)).toBe('2026-11-20');
    const out = csv(CSV_HEAD_AR, rows);
    expect(out.charCodeAt(0)).toBe(0xfeff);
    expect(out).toContain('الاسم');
  });
  it('مركّب في «مشاركوك» بسطر إضافي', () => {
    const src = readFileSync('leaders-app/src/screens/ExpertPortal.jsx', 'utf8');
    expect(src).toContain('<CohortMap items={d.items} onOpen={onOpen} head={!phone} />');
  });
});
