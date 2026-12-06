// حقل السعر في إعداد الدفع: الفارغ وغير الرقمي والسالب وما زاد على سنتين لا يصير صفرًا صامتًا (كان Math.round(Number('') * 100) = 0)
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { priceInputCents } from '../../supabase/functions/leaders-api/payments-ledger.js';

describe('priceInputCents', () => {
  it.each([['', null], ['   ', null], ['abc', null], ['-5', null], ['1,000', null], ['1.2.3', null], ['1.005', null], ['$10', null], [null, null], [undefined, null]])('%j ليس سعرًا', (v, want) => {
    expect(priceInputCents(v)).toBe(want);
  });
  it.each([['0', 0], ['1', 100], ['99', 9900], [' 12.5 ', 1250], ['١٢٫٥', 1250], ['٩٩', 9900], ['12,5', 1250]])('%j = %i سنتًا', (v, want) => {
    expect(priceInputCents(v)).toBe(want);
  });
});

describe('Payments.jsx يمر بالمحلل الواحد ولا يرسل Number() للسعر', () => {
  const src = readFileSync(join(process.cwd(), 'admin-app/src/screens/Payments.jsx'), 'utf8');
  it('لا تحويل Number(v.assessment) ولا Number(v.program) في الإرسال', () => {
    expect(src).not.toMatch(/Number\(v\.(assessment|program)\)/);
    expect(src).toMatch(/priceInputCents\(v\.assessment\)/);
    expect(src).toMatch(/priceInputCents\(v\.program\)/);
  });
});
