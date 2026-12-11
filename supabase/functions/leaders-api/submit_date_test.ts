// البند 3 (2026-12-11): تاريخ لا يُعقل لا يُسلَّم، في حقل تاريخ أو خلية جدول، والنص الحر لا يُمس
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { hasImplausibleDate, implausibleDateFields } from './submit-quality.js';

Deno.test('hasImplausibleDate', () => {
  assertEquals(hasImplausibleDate('0208-05-01'), true);
  assertEquals(hasImplausibleDate('2026-13-01'), true);
  assertEquals(hasImplausibleDate('2026-05-01'), false);
  assertEquals(hasImplausibleDate('الربع الثاني 2026'), false);
  assertEquals(hasImplausibleDate('من 2026-01-10 إلى 3026-02-01'), true);
});

Deno.test('implausibleDateFields: حقل التاريخ وخلية الجدول', () => {
  const fields = [{ key: 'd', type: 'date', label: 'موعد' }, { key: 't', type: 'table', label: 'المخرجات' }, { key: 'x', type: 'text', label: 'نص' }];
  assertEquals(implausibleDateFields(fields, { d: '0208-01-01', t: [['تقرير', '2026-06-01']], x: '0208-01-01' }), ['موعد', 'نص']);
  assertEquals(implausibleDateFields(fields, { d: '2026-01-01', t: [['تقرير', '0208-06-01']] }), ['المخرجات']);
  assertEquals(implausibleDateFields(fields, { d: '', t: [] }), []);
});

Deno.test('implausibleDateFields: الحقل النصي القصير (تاريخ البدء في البطاقة) يُفحص، والنص الطويل لا', () => {
  const fields = [{ key: 'start', type: 'text', label: 'تاريخ البدء' }, { key: 'why', type: 'textarea', label: 'المبرر' }];
  assertEquals(implausibleDateFields(fields, { start: '0208-03-15', why: 'منذ 1990-01-01' }), ['تاريخ البدء']);
  assertEquals(implausibleDateFields(fields, { start: '2026-03-15' }), []);
  assertEquals(implausibleDateFields(fields, { start: 'الأسبوع الثالث' }), []);
});

Deno.test('hasImplausibleDate: ما ليس تاريخًا رباعي السنة لا يُرفض (أرقام مراجع ونطاقات)', () => {
  for (const s of ['5-3-26', '1-2-3', 'المرحلة 2-1-4', 'من 3 إلى 5', '12-2026', 'رقم 123-45-6']) assertEquals(hasImplausibleDate(s), false, s);
});
Deno.test('implausibleDateFields: خلية جدول نصها غير تاريخي لا تُرفض', () => {
  const fields = [{ key: 't', type: 'table', label: 'المخرجات' }];
  assertEquals(implausibleDateFields(fields, { t: [['تقرير 1-2-3', 'الأسبوع 5-3-26']] }), []);
});

Deno.test('implausibleDateFields: نص غير تاريخي بشرطات في حقل نصي لا يُرفض، و0208 يُرفض في الأنواع الثلاثة', () => {
  const text = [{ key: 'ref', type: 'text', label: 'المرجع' }];
  for (const v of ['PRJ-12-3-4', '10-15-20', 'الإصدار 2-1-1', '15-03-26']) assertEquals(implausibleDateFields(text, { ref: v }), [], v);
  const all = [{ key: 'd', type: 'date', label: 'تاريخ' }, { key: 's', type: 'text', label: 'نص' }, { key: 't', type: 'table', label: 'جدول' }];
  assertEquals(implausibleDateFields(all, { d: '0208-01-01', s: '0208-01-01', t: [['0208-01-01']] }), ['تاريخ', 'نص', 'جدول']);
});
