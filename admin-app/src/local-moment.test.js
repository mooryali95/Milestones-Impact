import { describe, expect, it } from 'vitest';
import { localMoment } from './dates.js';

describe('localMoment: لحظة الحدث بتوقيت المشاهد وتلميح الرياض', () => {
  const at = '2026-12-15T12:40:00Z';
  it('كوالالمبور: الوقت المحلي بالتاريخ والوقت وأرقام لاتينية، وتلميح بتوقيت الرياض', () => {
    const m = localMoment(at, 'Asia/Kuala_Lumpur');
    expect(m.iso).toBe('2026-12-15T12:40:00.000Z');
    expect(m.text).toMatch(/^15 ديسمبر 2026، 8:40\s?م$/);
    expect(m.text).toContain('8:40');
    expect(m.text).toMatch(/م/);
    expect(m.text).not.toMatch(/[٠-٩]/);
    expect(m.riyadh).toContain('بتوقيت الرياض:');
    expect(m.riyadh).toContain('3:40');
  });
  it('الرياض أو منطقة بإزاحتها: بلا تلميح', () => {
    expect(localMoment(at, 'Asia/Riyadh')).toMatchObject({ riyadh: null });
    expect(localMoment(at, 'Asia/Riyadh').text).toContain('3:40');
    expect(localMoment(at, 'Asia/Kuwait').riyadh).toBeNull();
  });
  it('يوم مختلف: 22:30Z في كوالالمبور يوم تالٍ', () => {
    expect(localMoment('2026-10-05T22:30:00Z', 'Asia/Kuala_Lumpur').text).toContain('6 أكتوبر 2026');
    expect(localMoment('2026-10-05T22:30:00Z', 'UTC').text).toContain('5 أكتوبر 2026');
  });
  it('قيمة فارغة أو غير صالحة', () => {
    expect(localMoment(null)).toBeNull();
    expect(localMoment('x')).toBeNull();
  });
});
