// دوال شاشة المستويات والتسكين: التجربة من evaluate المشتركة، والمقياس لا يناقض المستوى، والأوزان تصدق أي مجموع
import { describe, expect, it } from 'vitest';
import { evaluate, MODEL_DEFAULT } from './methodology.js';
import { clearErrors, firstBad, isDirty, limitsOf, modelErrors, MODEL_GROUPS, ORDER_ERR, ruleSay, savedModel, trial, TRIAL_START, weightShares } from './levels-view.js';

const M = { ...MODEL_DEFAULT };
const P = (knowledge, skill, behavior) => ({ knowledge, skill, behavior });

describe('المعيار المحفوظ وجملته', () => {
  it('الغائب لم يصل، والقائمة الفارغة افتراضي الخادم، والصف يغلب', () => {
    expect(savedModel({ success: true })).toBeNull();
    expect(savedModel(undefined)).toBeNull();
    expect(savedModel({ placement_model: [] })).toEqual(M);
    expect(savedModel({ placement_model: [{ min_advanced: 90 }] })).toEqual({ ...M, min_advanced: 90 });
  });
  it('الجملة تذكر الحد الأدنى حين يوجد وحده', () => {
    expect(ruleSay(M)).toEqual({ line: `المتوسط من ${M.min_intermediate}، والاحترافي من ${M.min_advanced}`, sub: 'من 100، وبحد أدنى للمعرفة والمواقف' });
    expect(ruleSay({ ...M, floor_intermediate: 0, floor_advanced: 0 }).sub).toBe('من 100');
  });
  it('أسماء الحقول لقارئ الشاشة لا تتكرر، وكل حقل للمعيار له مكان عدا ما تحرره إعدادات الحكم', () => {
    const fs = MODEL_GROUPS.flatMap((g) => g.fields);
    expect(new Set(fs.map((f) => f.name)).size).toBe(fs.length);
    expect(Object.keys(M).filter((k) => !fs.some((f) => f.k === k))).toEqual(['min_behavior_items']);
  });
});

describe('أخطاء المعيار', () => {
  it('الترتيب والفراغ والمدى وأوزان كلها صفر، وأولها بترتيب الشاشة', () => {
    expect(modelErrors(M)).toEqual({});
    expect(modelErrors({ ...M, min_advanced: M.min_intermediate })).toEqual({ min_advanced: ORDER_ERR });
    expect(modelErrors({ ...M, borderline: 31, floor_advanced: '' })).toEqual({ borderline: 'اكتب رقمًا من 0 إلى 30', floor_advanced: 'اكتب رقمًا من 0 إلى 100' });
    expect(firstBad(modelErrors({ ...M, w_skill: 0, w_knowledge: 0, w_behavior: 0, min_advanced: 1 }))).toBe('w_skill');
    expect(modelErrors({ ...M, w_skill: 70 })).toEqual({});   // المجموع لا يُفرض 100
  });
  it('خطأ الترتيب يزول مع أي من الحدين، وخطأ غيرهما يبقى', () => {
    const e = { min_advanced: ORDER_ERR, borderline: 'x', w_skill: 'y' };
    expect(clearErrors(e, 'min_intermediate')).toEqual({ borderline: 'x', w_skill: 'y' });
    expect(clearErrors(e, 'w_behavior')).toEqual({ min_advanced: ORDER_ERR, borderline: 'x' });
    expect(clearErrors(e, 'borderline')).toEqual({ min_advanced: ORDER_ERR, w_skill: 'y' });
  });
  it('55 و55.0 واحد، والفراغ تعديل', () => {
    expect(isDirty({ ...M, min_intermediate: Number('55.0') }, M)).toBe(false);
    expect(isDirty({ ...M, borderline: '' }, M)).toBe(true);
  });
});

describe('نتيجة التجربة', () => {
  it('الرقم والمستوى من evaluate نفسها، والبعد عن الحد التالي', () => {
    const r = trial(TRIAL_START, M), e = evaluate(TRIAL_START, M);
    expect([r.composite, r.level]).toEqual([e.composite, e.level]);
    expect(r).toMatchObject({ composite: 49.1, label: 'تأسيسي', why: 'يبعد 5.9 عن حد المتوسط، وأضعف اختبار 25٪', flags: [] });
  });
  it('مؤشر بلغ الحد ومنعه الحد الأدنى: يُقال السبب، فلا يناقض الموضع المستوى', () => {
    const r = trial(P(100, 45, 100), M);
    expect(r.composite).toBeGreaterThan(M.min_intermediate);
    expect(r.label).toBe('تأسيسي');
    expect(r.why).toContain('يكفي لمستوى متوسط، لكن المواقف 45% دون الحد الأدنى 50%');
    expect(trial(P(100, 58, 100), { ...M, min_advanced: 75 })).toMatchObject({ label: 'متوسط', why: expect.stringContaining('يكفي لمستوى احترافي') });
  });
  it('علامة عند الاحترافي ومستوى تأسيسي: يُسمى ما بلغته وما منعها', () => {
    expect(trial(P(100, 30, 100), { ...M, min_advanced: 60 })).toMatchObject({ composite: 65, label: 'تأسيسي', why: 'المؤشر 65 بلغ حد الاحترافي، لكن المواقف 30٪ دون الحد الأدنى للمتوسط 50٪' });
  });
  it('اختبار وزنه صفر لا يُقال إنه أضعف اختبار', () => {
    expect(trial(P(10, 90, 90), { ...M, w_knowledge: 0 })).toMatchObject({ label: 'احترافي', why: 'بلغ حد الاحترافي، وأضعف اختبار 90٪' });
  });
  it('كل علامة تظهر، والحدّية تُقال، والاحترافي بلا حد بعده', () => {
    expect(trial(P(90, 90, 10), M).flags).toEqual(['اختبار مرتفع وممارسة ذاتية منخفضة']);
    expect(trial(P(52, 52, 52), M).why).toContain('حالة حدّية');
    expect(trial(P(90, 95, 90), M)).toMatchObject({ label: 'احترافي', why: 'بلغ حد الاحترافي، وأضعف اختبار 90٪' });
  });
  it('الممارسة وحدها لا يُقال إنها تبعد عن حد لا تبلغه', () => {
    expect(trial(P('', '', 90), M).why).toContain('من الممارسة وحدها');
    expect(trial(P(80, 80, 20), { ...M, w_knowledge: 0, w_skill: 0 }).why).toContain('من الممارسة وحدها');
  });
  it('غير الصالح برسالته: الفارغ، وما خرج عن 100، وما وزنه صفر، والمعيار الخطأ', () => {
    for (const p of [P('', '', ''), P(150, 50, 50), P(-1, 50, 50)]) expect(trial(p, M)).toEqual({ error: 'أدخل نسبًا صحيحة من 0 إلى 100' });
    expect(trial(P('', '', 60), { ...M, w_behavior: 0 })).toEqual({ error: 'ما أُدخل وزنه صفر في المعيار' });
    expect(trial(TRIAL_START, { ...M, min_advanced: 10 })).toEqual({ error: 'صحّح أرقام المعيار أولًا' });
    expect(trial(P(0, 0, 0), M)).toMatchObject({ composite: 0, label: 'تأسيسي' });
  });
});

describe('المقياس والأوزان', () => {
  it('الحدان كما كُتبا، وما لا يُقبل لا يحرك الرسم', () => {
    expect(limitsOf({ ...M, min_intermediate: 45 }, M)).toEqual({ mid: 45, top: 80 });
    for (const bad of [{ min_intermediate: '' }, { min_advanced: 20 }, { min_advanced: 500 }]) expect(limitsOf({ ...M, ...bad }, M)).toEqual({ mid: 55, top: 80 });
  });
  it('النصيب من المجموع أيًا كان', () => {
    expect(weightShares(M)).toMatchObject({ sum: 100, whole: true });
    const s = weightShares({ ...M, w_skill: 100, w_knowledge: 50, w_behavior: 50 });
    expect([s.sum, ...s.list.map((x) => x.pct)]).toEqual([200, 50, 25, 25]);
    expect(weightShares({ ...M, w_skill: 0, w_knowledge: 0, w_behavior: 0 }).sum).toBe(0);
    expect(weightShares({ ...M, w_skill: '' }).whole).toBe(false);
  });
});
