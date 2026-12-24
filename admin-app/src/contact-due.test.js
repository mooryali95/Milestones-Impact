// مهلة الرد على طلبات التواصل: ساعات العمل وحدها، والتذكير قبل المهلة بساعة، والنص يطابق العدد
import { describe, expect, it } from 'vitest';
import { workingHoursAfter, workingHoursSince } from '../../supabase/functions/_shared/hours.js';
import { awaitingAr, dueLineAr, replyBy, replyDue, replyLate } from '../../supabase/functions/_shared/contact-due.js';

const t = (s) => Date.parse(s);
describe('ساعات العمل المنقضية', () => {
  it('داخل اليوم، وبين يومين، وعبر نهاية الأسبوع، وخارج الدوام', () => {
    // 2026-11-24 ثلاثاء، والرياض +3
    expect(workingHoursSince('2026-11-24T07:00:00Z', t('2026-11-24T10:30:00Z'))).toBe(3.5);
    expect(workingHoursSince('2026-11-24T13:00:00Z', t('2026-11-25T08:00:00Z'))).toBe(3);        // 16:00 إلى 17:00 ثم 9:00 إلى 11:00
    expect(workingHoursSince('2026-11-26T13:00:00Z', t('2026-11-29T07:00:00Z'))).toBe(2);        // الخميس 16:00 إلى الأحد 10:00
    expect(workingHoursSince('2026-11-27T08:00:00Z', t('2026-11-28T20:00:00Z'))).toBe(0);        // جمعة وسبت
    expect(workingHoursSince('2026-11-24T20:00:00Z', t('2026-11-24T21:00:00Z'))).toBe(0);
    expect(workingHoursSince('خطأ', t('2026-11-24T10:00:00Z'))).toBe(0);
    expect(workingHoursSince('2026-11-25T10:00:00Z', t('2026-11-24T10:00:00Z'))).toBe(0);
  });
  it('التذكير بعد ساعتين ونصف والتأخر بعد 4، ولا شيء لما رُد عليه', () => {
    const now = t('2026-11-24T10:00:00Z');   // 13:00
    const r = (at, status = 'new') => ({ created_at: at, status });
    expect([replyDue(r('2026-11-24T07:00:00Z'), now), replyLate(r('2026-11-24T07:00:00Z'), now)]).toEqual([true, false]);
    expect([replyDue(r('2026-11-24T07:31:00Z'), now), replyLate(r('2026-11-24T06:00:00Z'), now)]).toEqual([false, true]);
    expect([replyDue(r('2026-11-20T06:00:00Z', 'replied'), now), replyLate(r('2026-11-20T06:00:00Z', 'archived'), now)]).toEqual([false, false]);
  });
  it('النص بصيغة العدد', () => {
    expect(awaitingAr(1)).toBe('طلب تواصل ينتظر الرد');
    expect(awaitingAr(2)).toBe('طلبا تواصل ينتظران الرد');
    expect(awaitingAr(5)).toBe('5 طلبات تواصل تنتظر الرد');
    expect(awaitingAr(11)).toBe('11 طلب تواصل ينتظر الرد');
    expect(dueLineAr(1, 0)).toBe('طلب تواصل ينتظر الرد، وبقي على مهلته نحو ساعة');
    expect(dueLineAr(1, 1)).toBe('طلب تواصل تأخر الرد عليه');
    expect(dueLineAr(3, 1)).toBe('3 طلبات تواصل تنتظر الرد، تأخر واحد منها، والباقي يقترب من مهلته');
  });
});
describe('مهلة الرد كساعة', () => {
  it('عكس العدّ: داخل اليوم، وما يبقى يكمل في يوم العمل التالي، وما وصل خارج الدوام يبدأ من فتحه', () => {
    const iso = (ms) => new Date(ms).toISOString();
    expect(iso(workingHoursAfter('2026-11-24T07:00:00Z', 4))).toBe('2026-11-24T11:00:00.000Z');
    expect(iso(workingHoursAfter('2026-11-24T12:00:00Z', 4))).toBe('2026-11-25T08:00:00.000Z');   // 15:00 ثلاثاء إلى 11:00 الأربعاء
    expect(iso(workingHoursAfter('2026-11-26T13:00:00Z', 4))).toBe('2026-11-29T09:00:00.000Z');   // الخميس 16:00 إلى الأحد 12:00
    expect(iso(workingHoursAfter('2026-11-27T10:00:00Z', 4))).toBe('2026-11-29T10:00:00.000Z');   // الجمعة تبدأ من الأحد 9:00
    expect(workingHoursAfter('', 4)).toBe(null);
  });
  it('عند المهلة نفسها يصير الطلب متأخرًا لا قبلها، وما رُد عليه بلا مهلة', () => {
    const r = { status: 'read', created_at: '2026-11-26T13:00:00Z' };
    expect([replyLate(r, replyBy(r) - 6e4), replyLate(r, replyBy(r))]).toEqual([false, true]);
    expect(replyBy({ ...r, status: 'replied' })).toBe(null);
  });
});
