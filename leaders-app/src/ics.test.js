import { describe, it, expect } from 'vitest';
import { icsFor } from './ics.js';

describe('icsFor', () => {
  const ics = icsFor({ uid: 's1', title: 'ورشة المعالم، الجلسة 1', start: '2026-11-02T15:00:00Z', end: '2026-11-02T17:00:00Z', location: 'الرياض; القاعة 3', description: 'سطر\nثانٍ' });
  it('حدث واحد بتوقيت UTC وتذكيرين', () => {
    expect(ics).toContain('DTSTART:20261102T150000Z');
    expect(ics).toContain('DTEND:20261102T170000Z');
    expect(ics.match(/BEGIN:VALARM/g)).toHaveLength(2);
    expect(ics).toContain('TRIGGER:-P1D');
    expect(ics).toContain('UID:s1@leaders.sunkvalue.com');
  });
  it('يهرّب الفواصل والسطور ويستعمل CRLF', () => {
    expect(ics).toContain('SUMMARY:ورشة المعالم، الجلسة 1');
    expect(ics).toContain('LOCATION:الرياض\\; القاعة 3');
    expect(ics).toContain('DESCRIPTION:سطر\\nثانٍ');
    expect(ics.split('\r\n').length).toBeGreaterThan(10);
  });
  it('يطوي السطور الطويلة دون كسر الحروف العربية', () => {
    const long = icsFor({ uid: 'x', title: 'عنوان طويل '.repeat(20), start: '2026-11-02T15:00:00Z' });
    const lines = long.split('\r\n');
    for (const l of lines) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
    expect(long).toContain('DTEND:20261102T160000Z');
  });
});

// نقل اليوم وإلغاؤه (المرحلة د): الملف بالمعرّف نفسه، والمنقول بتسلسل أعلى، والملغى ملف إلغاء بلا تذكير
describe('icsFor للنقل والإلغاء', () => {
  const ev = { uid: 's1', title: 'يوم 1', start: '2027-01-03T06:00:00Z', end: '2027-01-03T12:00:00Z' };
  it('بلا تسلسل: كما كان، بلا SEQUENCE', () => { expect(icsFor(ev)).not.toContain('SEQUENCE'); expect(icsFor(ev)).toContain('METHOD:PUBLISH'); });
  it('المنقول بتسلسل', () => { expect(icsFor({ ...ev, sequence: 1790000000 })).toContain('SEQUENCE:1790000000'); });
  it('الملغى: METHOD:CANCEL وSTATUS:CANCELLED بالمعرّف نفسه، بلا تذكير', () => {
    const t = icsFor({ ...ev, cancelled: true });
    expect(t).toContain('METHOD:CANCEL');
    expect(t).toContain('STATUS:CANCELLED');
    expect(t).toMatch(/SEQUENCE:\d+/);
    expect(t).toContain('UID:s1@leaders.sunkvalue.com');
    expect(t).not.toContain('VALARM');
  });
});

describe('icsFor uidDomain', () => {
  it('يأخذ نطاق المعرّف من المستدعي ويبقي الافتراضي', () => {
    const base = { uid: 's2', title: 't', start: '2026-11-02T15:00:00Z' };
    expect(icsFor({ ...base, uidDomain: 'sunkvalue.com' })).toContain('UID:s2@sunkvalue.com');
    expect(icsFor(base)).toContain('UID:s2@leaders.sunkvalue.com');
  });
});
