import { describe, expect, it } from 'vitest';
import { amountAr, heldGap, heldSay, heldWhyAr, isOpenEnded, isRefunded, monthLine, monthSay, unitOf } from './payments-view.js';

const now = Date.parse('2026-12-24T09:00:00Z');
const pay = (at, c, x = {}) => ({ mode: 'live', status: 'paid', currency: 'USD', paid_at: at, amount_cents: c, ...x });

describe('إيراد الشهر', () => {
  const rows = [pay('2026-12-02T10:00:00Z', 9900), pay('2026-12-20T10:00:00Z', 9900, { refund_cents: 1900 }), pay('2026-11-10T10:00:00Z', 10000),
    pay('2026-12-03T10:00:00Z', 5000, { mode: 'test' }), pay('2026-12-03T10:00:00Z', 5000, { status: 'refunded' }), pay('2026-12-03T10:00:00Z', 5000, { currency: 'SAR' })];
  it('الحقيقي المؤكد وحده، صافيًا، متراكمًا حتى اليوم', () => {
    const m = monthLine(rows, now);
    expect([m.key, m.prev, m.cur.length, m.before.length, m.total, m.beforeTotal]).toEqual(['2026-12', '2026-11', 24, 30, 17900, 10000]);
    expect(m.cur[0]).toBe(0);
    expect(m.cur[1]).toBe(9900);
    expect(monthSay(m)).toBe('إيراد ديسمبر حتى اليوم، أعلى من نوفمبر كله بـ 79%');
  });
  it('اليوم بتوقيت الرياض: ما دُفع ليلة أول الشهر من الشهر الجديد', () => {
    expect(monthLine([pay('2026-11-30T22:00:00Z', 100)], now).cur[0]).toBe(100);
  });
  it('أقل من الشهر السابق يُقال بمبلغه، ويناير يسبقه ديسمبر', () => {
    expect(monthSay(monthLine([pay('2026-12-02T10:00:00Z', 100), pay('2026-11-10T10:00:00Z', 9900)], now))).toBe('إيراد ديسمبر حتى اليوم، ونوفمبر كله 99 دولارًا');
    expect(monthLine([], Date.parse('2027-01-05T09:00:00Z')).prev).toBe('2026-12');
    expect(monthSay(monthLine([], now))).toBe('إيراد ديسمبر حتى اليوم');
  });
});
describe('المعلّقة', () => {
  const short = { status: 'pending', note: 'held: المبلغ 5000 أقل من 9900', currency: 'USD' };
  it('النقص بأرقامه، وغيره بنصه', () => {
    expect(heldGap(short)).toMatchObject({ paid: 5000, need: 9900, short: 4900 });
    expect(heldWhyAr(short)).toBe('ينقص 49 دولارًا');
    expect(heldSay(short, 'القياس')).toBe('المدفوع أقل من سعر القياس');
    const cur = { status: 'pending', note: 'held: العملة SAR لا USD' };
    expect(heldGap(cur)).toBeNull();
    expect(heldSay(cur, 'القياس')).toBe('دُفع بعملة الريال والمطلوب الدولار');
    expect(heldGap({ note: 'held: المبلغ 5000 أقل من 9900؛ العملة SAR لا USD' })).toBeNull();
  });
  it('المعلّقة ليست «لم تكتمل»، والمستردة جزئيًا من المستردة', () => {
    expect([short, { status: 'expired' }, { status: 'pending', note: 'closed: بلا مبلغ' }, { status: 'paid' }].map(isOpenEnded)).toEqual([false, true, true, false]);
    expect([{ status: 'refunded' }, { status: 'paid', refund_cents: 5 }, { status: 'paid' }].map(isRefunded)).toEqual([true, true, false]);
  });
});
it('صيغة العدد مع الدولار', () => {
  expect([5, 50, 100, 1900, 1.99, 103].map((v) => unitOf(v * 100))).toEqual(['دولارات', 'دولارًا', 'دولار', 'دولار', 'دولارًا', 'دولارات']);
  expect(amountAr(190000)).toBe('1,900 دولار');
  expect(amountAr(37100, 'SAR')).toBe('371 SAR');
});

describe('حالة ترشيح محفوظة قبل التبويبات', () => {
  it('اسم العرض القديم صار علامة، وما رُشّح بلا تبويب يفتح الكل، والبداية بلا ترشيح تبقى بلا تبويب', async () => {
    const { payView } = await import('./screens/Payments.jsx');
    expect(payView({ view: 'overpaid' })).toEqual({ view: 'all', mark: 'overpaid' });
    expect(payView({ view: '', status: 'expired', mode: 'live' })).toEqual({ view: 'all', status: 'expired', mode: 'live' });
    expect(payView({ item: 'program' }).view).toBe('all');
    expect(payView({ view: 'paid', item: 'program' }).view).toBe('paid');
    expect(payView({ view: '', mode: 'live' })).toEqual({ view: '', mode: 'live' });
  });
});
