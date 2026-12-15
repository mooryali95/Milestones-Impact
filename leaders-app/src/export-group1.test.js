import { trackFallbackAr } from '../../supabase/functions/leaders-api/labels.js';
import { describe, expect, it } from 'vitest';
import { icsFileName, sessionEvent } from './ics.js';
import { sessionIcs } from './screens/Journey.jsx';
import { rosterFileName } from './screens/CohortMap.jsx';
import { myDataFileName } from './screens/MyData.jsx';
import { rosterCsvRows, CSV_HEAD_AR } from '../../supabase/functions/leaders-api/cohort-map.js';
import { EXPORT_DAILY_LIMIT_AR, riyadhDay, ROSTER_CSV_HEAD_AR } from '../../supabase/functions/leaders-api/labels.js';
import { exportFileName } from '../../supabase/functions/leaders-api/participants-export.js';

// 00:30 بتوقيت الرياض = 21:30 UTC من اليوم السابق
const lateNight = new Date('2026-12-14T21:30:00Z');

describe('تواريخ أسماء الملفات بتوقيت الرياض', () => {
  it('riyadhDay لا يرجع اليوم السابق بعد منتصف الليل', () => { expect(riyadhDay(lateNight)).toBe('2026-12-15'); });
  it('قائمة الدفعة: الاسم والدفعة والتاريخ', () => {
    expect(rosterFileName('دفعة نوفمبر', lateNight)).toBe('قائمة الدفعة - دفعة نوفمبر - 2026-12-15');
    expect(rosterFileName('', lateNight)).toBe('قائمة الدفعة - 2026-12-15');
  });
  it('بياناتي: اسم عربي بتاريخ الرياض', () => { expect(myDataFileName(lateNight)).toBe('بياناتي-Milestone-Impact-2026-12-15.json'); });
  it('تنزيل المشاركين بتاريخ الرياض', () => { expect(exportFileName('Cohort', '', lateNight)).toBe('Cohort_2026-12-15'); });
  it('نص الحد اليومي يقول 24 ساعة كالخادم، لا «غدًا»', () => {
    expect(EXPORT_DAILY_LIMIT_AR.none).toContain('24 ساعة');
    expect(EXPORT_DAILY_LIMIT_AR.none).not.toContain('غد');
  });
});

describe('CSV قائمة الدفعة', () => {
  it('العناوين من labels.js والمسار بصيغته العربية', () => {
    expect(CSV_HEAD_AR).toBe(ROSTER_CSV_HEAD_AR);
    const [row] = rosterCsvRows([{ name: 'س', level: 'M2I1L3', counted: true }]);
    expect(row[9]).toBe('مسار M2I1L3');
    expect(row[9]).toBe(trackFallbackAr('M2I1L3'));
    expect(rosterCsvRows([{ name: 'س', counted: true }])[0][9]).toBe('');
  });
});

describe('تقويم الرحلة من ics.js المشترك', () => {
  const x = { id: 's9', title: 'ورشة '.repeat(30), starts_at: '2026-12-20T15:00:00Z', ends_at: '2026-12-20T17:00:00Z', mode: 'online' };
  const ics = sessionIcs(x);
  it('معرّف واحد وتذكيران وطي وMETHOD', () => {
    expect(ics).toContain('UID:s9@sunkvalue.com');
    expect(ics).toContain('TRIGGER:-P1D');
    expect(ics).toContain('TRIGGER:-PT1H');
    expect(ics).not.toContain('PT30M');
    expect(ics).toContain('METHOD:PUBLISH');
    expect(ics.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
  });
  it('عن بعد ووصف باسم البرنامج', () => {
    expect(sessionEvent(x).location).toBe('عن بعد');
    expect(ics).toContain('برنامج القادة');
  });
  it('اسم الملف باسم البرنامج والجلسة والتاريخ', () => {
    expect(icsFileName('ورشة المعالم', '2026-12-20T22:00:00Z')).toBe('برنامج القادة - ورشة المعالم - 2026-12-21.ics');
  });
});
