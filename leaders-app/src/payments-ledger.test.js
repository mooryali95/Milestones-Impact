// سجل المدفوعات: ما يُستخرج من إشعار Creem، ومفاتيح البريد المغلقة أصلًا، والخط الزمني، والتواصل
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  amountAr, cleanNotify, creemOrderUrl, ECO_DISCOUNT_ORIGINS, ecoDiscounted, ecoPct, heldNote, heldReasons, isAbandoned, isExpirable, keepOverpaid, ledgerFields, money, NOTIFY_KEYS, overpaidBy, overpaidNote, overpaidOf, paidTotal, paymentTimeline, refundFields, whatsappUrl,
} from '../../supabase/functions/leaders-api/payments-ledger.js';

const src = (p) => readFileSync(join(process.cwd(), p), 'utf8');
// صيغة حمولة checkout.completed الحقيقية (2026-11-13) بقيم مصطنعة
const paid = {
  customer: { id: 'cust_1', name: 'Sara A', email: 's@example.com', country: 'SA' },
  order: { id: 'ord_1', amount: 199, sub_total: 199, tax_amount: 0, amount_paid: 199, currency: 'USD', transaction: 'tran_1' },
  metadata: { item: 'assessment', payment_id: 'x' }, mode: 'prod',
};

describe('ما يُحفظ من الإشعار', () => {
  it('يقرأ المبلغ قبل الضريبة والضريبة والبلد والاسم ورقم المعاملة', () => {
    expect(ledgerFields(paid)).toEqual({ subtotal_cents: 199, tax_cents: 0, country: 'SA', customer_name: 'Sara A', transaction_id: 'tran_1' });
  });
  it('المعاملة قد تأتي كائنًا، والغائب null بلا تخمين', () => {
    expect(ledgerFields({ order: { transaction: { id: 'tran_9' } } }).transaction_id).toBe('tran_9');
    expect(ledgerFields(null)).toEqual({ subtotal_cents: null, tax_cents: null, country: null, customer_name: null, transaction_id: null });
    expect(ledgerFields({ order: { sub_total: '' } }).subtotal_cents).toBeNull();
  });
  it('الاسترداد: المبلغ والسبب، والنزاع يُسمّى', () => {
    expect(refundFields({ refund_amount: 199, reason: 'requested_by_customer' }, 'refund.created')).toEqual({ refund_cents: 199, refund_reason: 'requested_by_customer' });
    expect(refundFields({ amount: 150 }, 'refund.created').refund_cents).toBe(150);
    expect(refundFields({ amount: 150 }, 'dispute.created')).toEqual({ refund_cents: null, refund_reason: 'نزاع من حامل البطاقة' });
  });
});

describe('مفاتيح البريد', () => {
  it('الأصل مغلق: الغائب والقيمة غير المنطقية false، والمفتاح المجهول يسقط', () => {
    expect(cleanNotify(undefined)).toEqual({ receipt: false, refund: false, owner: false });
    expect(cleanNotify({ receipt: true, refund: 'yes', other: true })).toEqual({ receipt: true, refund: false, owner: false });
    expect(NOTIFY_KEYS).toEqual(['receipt', 'refund', 'owner']);
  });
  it('لا بريد دفع آلي في الخادم إلا خلف مفتاحه', () => {
    const s = src('supabase/functions/leaders-api/payments.ts');
    // كل سطر يرسل بريد دفع آليًّا يبدأ بشرط مفتاحه
    const gate = { paymentReceiptMail: 'on.receipt', paymentRefundMail: 'on.refund' };
    for (const [mail, key] of Object.entries(gate)) {
      const lines = s.split('\n');
      const at = lines.map((l, i) => (l.includes(`${mail}(`) ? i : -1)).filter((i) => i >= 0);
      expect(at.length, mail).toBeGreaterThan(0);
      // الشرط في السطر نفسه أو في فاتحة كتلته قبله بسطرين على الأكثر
      for (const i of at) expect(lines.slice(Math.max(0, i - 2), i + 1).some((l) => l.trim().startsWith(`if (${key} &&`)), `${mail} سطر ${i + 1}`).toBe(true);
    }
    // بريد المالك بالدفعة انتقل إلى جدول التوجيه (payment_new وpayment_refund): يمر بـ ownerNoticeLater وحده، والمفتاح القديم
    // owner قراءته الاحتياطية (ownerSettings)، فلا بريد مالك يُرسل مباشرة
    const lines = s.split('\n');
    const owner = lines.map((l, i) => (l.includes('paymentOwnerMail(') ? i : -1)).filter((i) => i >= 0);
    expect(owner.length).toBe(2);
    for (const i of owner) {
      const block = lines.slice(Math.max(0, i - 3), i + 1).join('\n');
      expect(block, `paymentOwnerMail سطر ${i + 1}`).toMatch(/ownerNoticeLater\('payment_(new|refund)'/);
      expect(block).toContain('settings: await ownerSettings(on.owner)');
    }
    expect(s).not.toMatch(/sendMail\(CONFIG\.alertEmail/);
    // التذكير فعل يدوي من المدير وحده: لا يُستدعى من المهمة الدورية
    const expire = s.slice(s.indexOf('export async function expireAbandoned'));
    expect(expire.slice(0, expire.indexOf('\n}\n'))).not.toContain('paymentAbandonMail');
  });
});

describe('الصفحات المتروكة', () => {
  const now = Date.parse('2026-11-14T12:00:00Z');
  it('معلّقة أقدم من ساعة متروكة، وأقدم من ثلاثة أيام تنتهي', () => {
    expect(isAbandoned({ status: 'pending', created_at: '2026-11-14T11:30:00Z' }, now)).toBe(false);
    expect(isAbandoned({ status: 'pending', created_at: '2026-11-14T10:30:00Z' }, now)).toBe(true);
    expect(isAbandoned({ status: 'paid', created_at: '2026-11-10T10:30:00Z' }, now)).toBe(false);
    expect(isExpirable({ status: 'pending', created_at: '2026-11-12T10:30:00Z' }, now)).toBe(false);
    expect(isExpirable({ status: 'pending', created_at: '2026-11-10T10:30:00Z' }, now)).toBe(true);
  });
});

describe('الخط الزمني', () => {
  it('يرتب ما جرى زمنيًّا من الصف والإشعارات والحقوق والتدقيق', () => {
    const t = paymentTimeline(
      { created_at: '2026-11-13T19:00:00Z', paid_at: '2026-11-13T19:02:00Z', refunded_at: '2026-11-14T09:00:00Z', refund_reason: 'طلب العميل' },
      [{ type: 'checkout.completed', received_at: '2026-11-13T19:01:59Z', processed_at: '2026-11-13T19:02:00Z' }],
      [{ created_at: '2026-11-13T19:02:01Z', revoked_at: '2026-11-14T09:00:01Z', revoked_by: 'creem' }],
      [{ action: 'payment.remind', actor: 'a@x.com', created_at: '2026-11-13T19:01:00Z' }, { action: 'unknown.thing', created_at: '2026-11-13T19:01:30Z' }],
    );
    expect(t.map((r) => r.text)).toEqual(['فُتحت صفحة الدفع', 'ذُكِّر العميل بإكمال الدفع', 'إشعار Creem: اكتمل الدفع', 'تأكد الدفع', 'مُنح الحق', 'استُردّت العملية', 'سُحب الحق']);
    expect(t[5].detail).toBe('طلب العميل');
  });
  it('الإشعار المتعثر يظهر بخطئه', () => {
    const t = paymentTimeline({ created_at: '2026-11-13T19:00:00Z' }, [{ type: 'refund.created', received_at: '2026-11-13T20:00:00Z', error: 'boom' }]);
    expect(t[1]).toMatchObject({ tone: 'bad', text: 'إشعار Creem: استرداد', detail: 'تعذّرت معالجته: boom' });
  });
});

describe('التواصل والعرض', () => {
  it('واتساب: المحلي السعودي والدولي، وغير الصالح بلا رابط', () => {
    expect(whatsappUrl('0501234567')).toBe('https://wa.me/966501234567');
    expect(whatsappUrl('+966 50 123 4567')).toBe('https://wa.me/966501234567');
    expect(whatsappUrl('00201001234567')).toBe('https://wa.me/201001234567');
    expect(whatsappUrl('0500')).toBeNull();
    expect(whatsappUrl(null)).toBeNull();
  });
  it('المبلغ ورابط Creem', () => {
    expect(money(199, 'USD')).toBe('1.99 USD');
    expect(money(null)).toBe('');
    expect(creemOrderUrl({ order_id: 'ord_1' })).toContain('ord_1');
    expect(creemOrderUrl({})).toBeNull();
  });
});

describe('الدفع الزائد والمدفوع شامل الضريبة', () => {
  it('يُكتشف الأعلى وحده، والمطلوب والمدفوع يُقرآن من الملاحظة ولا تمحوهما ملاحظة لاحقة', () => {
    expect(overpaidBy({ amount_cents: 100 }, paid)).toEqual({ expected: 100, paid: 199 });
    expect(overpaidBy({ amount_cents: 199 }, paid)).toBe(null);
    expect(overpaidBy({ amount_cents: 500 }, paid)).toBe(null);
    expect(overpaidBy({ amount_cents: null }, paid)).toBe(null);
    const note = overpaidNote({ expected: 100, paid: 199 });
    expect(overpaidOf({ note })).toEqual({ expected: 100, paid: 199 });
    expect(overpaidOf({ note: 'held: x' })).toBe(null);
    expect(overpaidOf({ note: keepOverpaid(note, 'refund.created') })).toEqual({ expected: 100, paid: 199 });
    expect(keepOverpaid(null, 'refund.created')).toBe('refund.created');
  });
  it('المدفوع من amount_paid والضريبة من tax_amount، وبلا amount_paid لا رقم', () => {
    expect(paidTotal({ order: { amount: 1000, sub_total: 1000, tax_amount: 210, amount_paid: 1210 } })).toEqual({ total: 1210, tax: 210, sub: 1000 });
    expect(paidTotal(paid)).toEqual({ total: 199, tax: 0, sub: 199 });
    expect(paidTotal({ order: { amount: 1000, tax_amount: 210 } })).toBe(null);
    expect(paidTotal(null)).toBe(null);
  });
  it('الخط الزمني يذكر الدفع الزائد بمبلغيه', () => {
    const t = paymentTimeline({ created_at: '2026-11-23T09:00:00Z' }, [], [], [{ action: 'payment.overpaid', actor: 'creem', created_at: '2026-11-23T09:01:00Z', after: { expected_cents: 100, paid_cents: 199, currency: 'USD' } }]);
    const row = t.find((x) => x.text.includes('أعلى من المطلوب'));
    expect(row.tone).toBe('warn');
    expect(row.detail).toBe('المطلوب 1 دولار والمدفوع 1.99 دولارًا');
  });
  it('نص الإدارة بعملة عربية بلا أصفار، والمحفوظ وصيغة الفاتورة كما هما', () => {
    expect([100, 300, 9900, 10000, 1250000].map((c) => amountAr(c))).toEqual(['1 دولار', '3 دولارات', '99 دولارًا', '100 دولار', '12,500 دولار']);
    expect([amountAr(37500, 'SAR'), amountAr(1950, 'SAR'), amountAr(500, 'KWD'), amountAr(null)]).toEqual(['375 ريالًا', '19.5 ريالًا', '5 KWD', '']);
    const note = heldNote(['المبلغ 5000 أقل من 9900', 'العملة SAR لا USD']);
    expect(note).toBe('held: المبلغ 5000 أقل من 9900؛ العملة SAR لا USD');
    expect(heldReasons(note, 'USD')).toEqual(['المدفوع 50 والمطلوب 99 دولارًا', 'دُفع بعملة الريال والمطلوب الدولار']);
    expect(heldReasons(note)[0]).toBe('المدفوع 50 والمطلوب 99');
    expect(money(9900, 'USD')).toBe('99.00 USD');
  });
});

describe('خصم القادم من أداة', () => {
  it('النسبة عدد من 0 إلى 90، وغير الصحيح صفر', () => {
    expect([20, '15', 0, -5, 95, null, undefined, 'x', 12.4].map(ecoPct)).toEqual([20, 15, 0, 0, 90, 0, 0, 0, 12]);
  });
  it('المخصوم مقرَّب للوحدة الصغرى، ولا ينزل عن الحد الأدنى، وبلا نسبة يبقى السعر', () => {
    expect(ecoDiscounted(9900, 20)).toBe(7920);
    expect(ecoDiscounted(9999, 15)).toBe(8499);
    expect(ecoDiscounted(500, 90)).toBe(100);
    expect(ecoDiscounted(9900, 0)).toBe(9900);
    expect(ecoDiscounted(9900, null)).toBe(9900);
  });
  it('القادة ليست منشأ خصم', () => {
    expect(ECO_DISCOUNT_ORIGINS).toEqual(['planner', 'sspdf', 'matrix']);
  });
});
