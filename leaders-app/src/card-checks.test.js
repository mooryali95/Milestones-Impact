// فحوص بطاقة المبادرة عند الإرسال للاعتماد (N5 إلى N9، card-checks.js): المصدر الواحد للخادم والنموذج وقارئ الخبير
import { describe, expect, it } from 'vitest';
import { CARD_NAME_MAX, CARD_SEND_REQUIRED, cardProblems, cardWeekDatesAr, isSendRequired, sameAnswers, sendRequiredFields, sponsorHint, whenSpan } from '../../supabase/functions/leaders-api/card-checks.js';
import { CARD_CHECKS_AR } from '../../supabase/functions/leaders-api/labels.js';

const DL = { key: 'deliverables', type: 'table', columns: ['المخرج', 'معيار القبول', 'الموعد'], min_rows: 1 };
const F = [{ key: 'title', type: 'text' }, { key: 'start', type: 'text' }, { key: 'end', type: 'text' },
  { key: 'beneficiaries', type: 'textarea', required: false }, { key: 'out_scope', type: 'textarea', required: false }, { key: 'operator', type: 'text', required: false },
  { key: 'sponsor', type: 'text', required: false }, DL];
const FULL = { title: 'تسريع صرف المستحقات', start: 'الأسبوع 1', end: 'الأسبوع 4–8', beneficiaries: 'عشرون موردًا من المتعاملين مع الإدارة كل شهر', out_scope: 'لا يشمل العقود الإنشائية الكبيرة ولا الموردين الدوليين', operator: 'إدارة المشتريات',
  deliverables: [['دليل إجراءات', 'يعتمده المدير', 'الأسبوع 6']] };
const codes = (p) => p.map((x) => x.code);

describe('whenSpan', () => {
  it('يقرأ المدى بطرفيه، والأسبوع الواحد بأسبوعه', () => {
    const a = whenSpan('الأسبوع 4–8'), b = whenSpan('الأسبوع 5');
    expect(b.from).toBeGreaterThan(a.from);
    expect(a.to).toBeGreaterThan(b.to);
    expect(whenSpan('الأسبوع ٢-٣').week).toBe(true);
    expect(whenSpan('2027-01-04').week).toBe(false);
    expect(whenSpan('قريبًا')).toBe(null);
    expect(whenSpan('')).toBe(null);
  });
});

describe('cardProblems', () => {
  it('البطاقة السليمة بلا مشكلات', () => { expect(cardProblems(F, FULL)).toEqual([]); });
  it('البداية بعد النهاية (5 إلى 9 بعد 4 إلى 8)', () => {
    expect(codes(cardProblems(F, { ...FULL, start: 'الأسبوع 5–9' }))).toContain('start_after_end');
    expect(codes(cardProblems(F, { ...FULL, start: 'الأسبوع 4–8' }))).not.toContain('start_after_end');
  });
  it('لا إنذار كاذب: بداية داخل مدى النهاية، ومخرج في آخر يوم من المبادرة', () => {
    expect(codes(cardProblems(F, { ...FULL, start: 'الأسبوع 5', end: 'الأسبوع 4–8' }))).not.toContain('start_after_end');
    expect(codes(cardProblems(F, { ...FULL, start: 'الأسبوع 9', end: 'الأسبوع 4–8' }))).toContain('start_after_end');
    // الأسبوع 8 من دفعة تبدأ 4 يناير ينتهي 28 فبراير
    const a = { ...FULL, start: 'الأسبوع 1', end: 'الأسبوع 8', deliverables: [['أ', 'ب', '2027-02-28'], ['ج', 'د', '2027-03-01']] };
    expect(cardProblems(F, a, { cohortStart: '2027-01-04' }).map((x) => [x.code, x.row])).toEqual([['due_after_end', 2]]);
  });
  it('موعد المخرج بعد نهاية المبادرة، بصفه', () => {
    const p = cardProblems(F, { ...FULL, deliverables: [['أ', 'ب', 'الأسبوع 3'], ['ج', 'د', 'الأسبوع 9']] });
    expect(p).toEqual([expect.objectContaining({ key: 'deliverables', row: 2, code: 'due_after_end' })]);
  });
  it('تاريخ وأسبوع بلا مرساة لا يُقارنان، وبمرساة يُقارنان', () => {
    const a = { ...FULL, start: '2027-03-01', end: 'الأسبوع 2' };
    expect(codes(cardProblems(F, a))).not.toContain('start_after_end');
    expect(codes(cardProblems(F, a, { cohortStart: '2027-01-04' }))).toContain('start_after_end');
  });
  it('صف بلا معيار قبول، ولا يُطلب ممن لم يُسأل عن العمود (التأسيسي)', () => {
    const a = { ...FULL, deliverables: [['دليل', '', 'الأسبوع 2']] };
    expect(codes(cardProblems(F, a))).toEqual(['no_acceptance']);
    const beginner = F.map((f) => (f.key === 'deliverables' ? { ...f, cols_req: [0, 2] } : f));
    expect(cardProblems(beginner, a)).toEqual([]);
  });
  it('المطلوب للإرسال بحسب ما سُئل عنه: kept وdeepen وbind والغائب لا يُطلب', () => {
    const a = { ...FULL, beneficiaries: '', out_scope: '', operator: '' };
    expect(codes(cardProblems(F, a))).toEqual(['send_required', 'send_required', 'send_required']);
    const lvl = F.filter((f) => f.key !== 'operator').map((f) => (f.key === 'out_scope' ? { ...f, deepen: true } : f.key === 'beneficiaries' ? { ...f, kept: true } : f));
    expect(cardProblems(lvl, a)).toEqual([]);
    // المطلوب أصلًا يرده missingFields، فلا يتكرر هنا
    expect(cardProblems(F.map((f) => (f.key === 'beneficiaries' ? { ...f, required: true } : f)), { ...FULL, beneficiaries: '' })).toEqual([]);
  });
  it('الراعي لا يُلزَم (قرار المالك)، و«أو» تلميح لا منع', () => {
    expect(CARD_SEND_REQUIRED).not.toContain('sponsor');
    expect(cardProblems(F, { ...FULL, sponsor: 'المدير العام أو الوكيل' })).toEqual([]);
    expect(sponsorHint('المدير العام أو الوكيل')).toBe(CARD_CHECKS_AR.sponsorOr);
    expect(sponsorHint('مدير الأوقاف')).toBe(null);
  });
  it('حد الاسم 70 بالضبط', () => {
    expect(CARD_NAME_MAX).toBe(70);
    expect(cardProblems(F, { ...FULL, title: 'ا'.repeat(70) })).toEqual([]);
    expect(codes(cardProblems(F, { ...FULL, title: 'ا'.repeat(71) }))).toEqual(['name_too_long']);
  });
  it('isSendRequired وsendRequiredFields', () => {
    expect(isSendRequired({ key: 'operator', required: false })).toBe(true);
    expect(isSendRequired({ key: 'operator', required: false, kept: true })).toBe(false);
    expect(isSendRequired({ key: 'context', required: false })).toBe(false);
    expect(sendRequiredFields(F).map((f) => f.key)).toEqual(['beneficiaries', 'out_scope', 'operator']);
  });
});

describe('cardWeekDatesAr وsameAnswers', () => {
  it('المدى «من … إلى …» والأسبوع الواحد ببدايته، ولا شيء بلا بداية', () => {
    expect(cardWeekDatesAr('الأسبوع 1–8', '2027-01-04')).toBe('من 4 يناير 2027 إلى 28 فبراير 2027');
    expect(cardWeekDatesAr('الأسبوع 3', '2027-01-04')).toBe('يبدأ 18 يناير 2027');
    expect(cardWeekDatesAr('الأسبوع 3', null)).toBe(null);
    expect(cardWeekDatesAr('2027-01-04', '2027-01-04')).toBe(null);
  });
  it('لا شرطات في النصوص العربية', () => {
    const all = Object.values(CARD_CHECKS_AR).map((v) => (typeof v === 'function' ? v(3, 70) : v)).join(' ');
    expect(all).not.toMatch(/[–—]/);
  });
  it('الإجابات نفسها بعد تقليم الفراغ', () => {
    expect(sameAnswers({ a: 'x ', t: [['1', ''], ['', '']] }, { a: 'x', t: [['1']] })).toBe(true);
    expect(sameAnswers({ a: 'x' }, { a: 'y' })).toBe(false);
    expect(sameAnswers({ a: '' }, {})).toBe(true);
  });
});
