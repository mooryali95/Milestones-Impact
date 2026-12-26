// ترتيب شاشات الفصل وأسئلتها (chapter-steps.js): منطق بلا عرض
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { chapterSteps, choicesOf, firstOpen, nextCode, orderFields, questionPos, readWriteView, rowGaps, rowParts, rowQuestion, rowStarted, saveWriteView, stepOf, unitOf, WRITE_VIEW_KEY } from './chapter-steps.js';

const RAID = { key: 'raid', type: 'table', label: 'البنود', required: true, min_rows: 3, columns: ['الرمز', 'النوع (خطر، افتراض، اعتمادية، مشكلة)', 'الوصف', 'الاحتمال (1 إلى 5)', 'شدة الأثر (1 إلى 5)', 'المالك', 'الاستجابة'] };
const WHY = { key: 'why', type: 'textarea', label: 'لماذا الآن؟', required: true };
const NOTE = { key: 'note', type: 'textarea', label: 'ملاحظة', required: false };
const steps = (answers, more = {}) => chapterSteps({ list: [WHY, RAID, NOTE], at: 2, answers, ...more });

describe('شاشات الفصل', () => {
  it('كل سؤال شاشة، والجدول صفًا صفًا بحده الأدنى، ثم التعمّق ثم المعاينة', () => {
    expect(steps({}).map((s) => s.id)).toEqual(['f:why', 'r:raid:0', 'r:raid:1', 'r:raid:2', 'deep', 'f:note', 'end']);
  });
  it('الصفوف المكتوبة فوق الحد الأدنى لها شاشاتها، والصف المضاف يظهر حين يُطلب', () => {
    const rows = Array.from({ length: 4 }, (_, i) => ['R' + i, 'خطر', 'وصف ' + i]);
    expect(steps({ raid: rows }).filter((s) => s.kind === 'row')).toHaveLength(4);
    expect(steps({ raid: rows }, { extra: { key: 'raid', ri: 4 } }).filter((s) => s.kind === 'row')).toHaveLength(5);
  });
  it('النطاق أول شاشة حين يلزم', () => { expect(steps({}, { scope: true })[0].id).toBe('scope'); });
  it('يُفتح على أول ما بقي، والمعاينة حين يكتمل المطلوب', () => {
    const filled = (f, v) => (f.type === 'table' ? (v || []).filter(rowStarted).length >= 3 : !!v);
    const open = (a) => firstOpen(steps(a), a, (f) => filled(f, a[f.key]));
    expect(open({})).toBe('f:why');
    expect(open({ why: 'سبب', raid: [['R1', 'خطر', 'تأخر الربط']] })).toBe('r:raid:1');
  });
  it('السؤال من مفتاح الحقل: أول صف لم يُكتب، وعدّ الأسئلة لا الصفوف', () => {
    const a = { raid: [['R1', 'خطر', 'تأخر الربط']] };
    expect(stepOf(steps(a), 'raid', a)).toBe('r:raid:1');
    expect(stepOf(steps(a), 'why', a)).toBe('f:why');
    expect(questionPos(steps(a), 'f:why')).toMatchObject({ n: 1 });
  });
  it('ما يعمّق الوثيقة ينتقل إلى أول «تعمّق»، والباقي بترتيبه، ولا يضيع حقل', () => {
    const o = orderFields([{ ...NOTE, deepen: true }, WHY, RAID]);
    expect(o.list.map((f) => f.key)).toEqual(['why', 'raid', 'note']);
    expect(o.at).toBe(2);
    expect(orderFields([NOTE, WHY]).at).toBe(-1);
  });
});

describe('صف الجدول', () => {
  it('موضوع الصف أولًا ثم بقية أجزائه، ولا يضيع عمود', () => {
    const { main, rest } = rowParts(RAID);
    expect(main.label).toBe('الوصف');
    expect([main, ...rest].map((p) => p.ci).sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(rest.filter((p) => p.scale).map((p) => p.ci)).toEqual([3, 4]);
  });
  it('السؤال بلفظ البند، والاختيارات من رأس العمود', () => {
    expect(unitOf(RAID)).toBe('البند');
    expect(rowQuestion(RAID, 0)).toBe('ما البند الأول؟');
    expect(rowQuestion(RAID, 1)).toBe('ما البند الثاني؟');
    expect(choicesOf(RAID.columns[1])).toEqual(['خطر', 'افتراض', 'اعتمادية', 'مشكلة']);
    expect(choicesOf('المالك')).toBeFalsy();
  });
  it('ما بقي في الصف يُسمّى', () => {
    expect(rowGaps(RAID, ['R1', 'خطر', 'تأخر الربط', '4']).map((p) => p.ci)).toEqual([4, 5, 6]);
  });
  it('الرمز يتبع ما قبله، والصف الفارغ لم يبدأ', () => {
    expect(nextCode(RAID, [], 0, 'raid')).toEqual({ ci: 0, value: 'R1' });
    expect(nextCode(RAID, [['R7', 'خطر', 'س']], 1, 'raid')).toEqual({ ci: 0, value: 'R8' });
    expect(rowStarted(['', '', ''])).toBe(false);
  });
});

describe('شكل الكتابة المحفوظ على الجهاز', () => {
  const store = {};
  beforeEach(() => { for (const k of Object.keys(store)) delete store[k]; vi.stubGlobal('localStorage', { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } }); });
  it('الأصل: سؤال سؤال على الهاتف والفصل كاملًا على الحاسوب، ثم ما يختاره', () => {
    expect([readWriteView(true), readWriteView(false)]).toEqual(['step', 'full']);
    saveWriteView('full'); expect(readWriteView(true)).toBe('full');
    store[WRITE_VIEW_KEY] = 'x'; expect(readWriteView(true)).toBe('step');
  });
});
