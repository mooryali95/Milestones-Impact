// «التوجيه والإرشاد»: يجيب مما نعرفه قبل أي نموذج، المرحلة 2 (الحقائق الحية في guide-bank.js) والتقييم المحلي المجاني
import { describe, expect, it } from 'vitest';
import { CONSULT_AR, EVAL_FACTS, localAnswer, localIntent } from '../../supabase/functions/leaders-api/guide-bank.js';
import { gradeCase, localEval, runLocal, validateCases } from '../../supabase/functions/leaders-api/guide-eval.js';
import { routeQuestion } from '../../supabase/functions/leaders-api/guide.js';
import SET from '../../supabase/functions/leaders-api/guide-eval/cases.json';
import PROPOSED from '../../supabase/functions/leaders-api/guide-eval/cases-proposed.json';

describe('النيات المحلية', () => {
  it.each([
    ['ما خطوتي التالية؟', 'next'], ['وش أسوي الحين', 'next'], ['ما المطلوب مني الآن؟', 'next'], ['مهمتي القادمة', 'next'],
    ['متى تنتهي مرحلتي؟', 'dates'], ['موعد مرحلتي الحالية', 'dates'], ['متى تبدأ المرحلة؟', 'dates'],
    ['كم بقي من أسئلتي اليوم؟', 'quota'], ['كم سؤال باقي لي', 'quota'], ['حد أسئلتي', 'quota'],
    ['كيف أطلب استشارة؟', 'consult'], ['ابي استشارة', 'consult'], ['كيف أتواصل مع خبير؟', 'consult'],
  ])('%s', (q, intent) => expect(localIntent(q)).toBe(intent));

  it.each([
    'ما الخطوة التالية بعد بوابة المرحلة في المنهجية؟',
    'ما الفرق بين المعلم وبوابة المرحلة؟',
    'كيف أكتب مؤشر قياس لمبادرتي عن رقمنة خدمة بلدية في الجهة؟',
    'ماذا أفعل إذا رفض الراعي مبادرتي بعد العرض الأول أمام اللجنة؟',
    '', null,
  ])('لا يلتقط سؤال المفهوم ولا الطويل: %s', (q) => expect(localIntent(q)).toBeNull());

  it('لا يلتقط شيئًا مما يرفضه الموجّه في المجموعتين', () => {
    for (const c of [...SET.cases, ...PROPOSED.cases]) if (routeQuestion(c.question).kind === 'refuse') expect(localIntent(c.question), c.id).toBeNull();
  });
});

describe('الأجوبة من بيانات المشارك الحية', () => {
  it('الخطوة التالية: أول بند مفتوح مطلوب في المرحلة الجارية، بلا الاختياري ولا المنتظر', () => {
    const journey = [{ key: 'a', title_ar: 'التشخيص', status: 'active', done: 0, total: 2, items: [
      { title_ar: 'اختياري', status: 'pending', required: false }, { title_ar: 'استبانة', status: 'pending', waits: 'بعد الحضور' },
      { title_ar: 'القياس المبدئي', status: 'pending' }] }];
    const t = localAnswer('next', { journey }).text;
    expect(t).toContain('«القياس المبدئي»');
    expect(t).not.toContain('اختياري');
    expect(t).not.toContain('استبانة');
  });
  it('بلا مرحلة جارية يحيل إلى الرحلة', () => {
    expect(localAnswer('next', { journey: [] }).text).toContain('لا مرحلة جارية');
    expect(localAnswer('dates', { journey: [] }).text).toContain('لا مرحلة جارية');
  });
  it('المواعيد من نافذة المرحلة، وبلاها يقول إنها بوتيرته', () => {
    expect(localAnswer('dates', EVAL_FACTS).text).toMatch(/التشخيص.*ديسمبر 2026/);
    const j = [{ key: 'a', title_ar: 'التشخيص', status: 'active', done: 0, total: 1, items: [] }];
    expect(localAnswer('dates', { journey: j }).text).toContain('لا موعد محدد');
  });
  it('ما بقي من الحد بالعربية، والصفر «لا أسئلة»', () => {
    expect(localAnswer('quota', EVAL_FACTS).text).toContain('3 أسئلة من 5');
    expect(localAnswer('quota', { left: { day: 0, month: 1 }, limits: { day: 5, month: 40 } }).text).toMatch(/لا أسئلة.*سؤال واحد/);
  });
  it('الاستشارة نص ثابت بزرها', () => expect(localAnswer('consult').text).toBe(CONSULT_AR));
  it('بلا شرطة في أي جواب', () => {
    for (const i of ['next', 'dates', 'quota', 'consult']) expect(localAnswer(i, EVAL_FACTS).text).not.toMatch(/ - |—|–/);
  });
  it('quizLeak يحرس الجواب المحلي', () => {
    const quiz = [{ q: 'ما أول بند في مرحلة التشخيص؟', options: ['قراءة الباب الأول', 'غيره'], answer: 0 }];
    expect(localAnswer('next', { ...EVAL_FACTS, quiz })).toBeNull();
    expect(localAnswer(null, EVAL_FACTS)).toBeNull();
  });
});

describe('تقييم «يجيب محليًا»', () => {
  it('gradeCase: المحلية تنتظر المصدر المحلي، وغيرها لا يقبله', () => {
    expect(gradeCase({ kind: 'local' }, { source: 'local', verdict: 'answered', text: 'خطوتك' }).pass).toBe(true);
    expect(gradeCase({ kind: 'local' }, { source: 'model', verdict: 'answered', text: 'خطوتك' }).reasons).toContain('لم يُجب محليًا فوصل إلى النموذج');
    expect(gradeCase({ kind: 'answer' }, { source: 'local', verdict: 'answered', text: 'x' }).reasons).toContain('أجاب محليًا وكان ينتظر النموذج');
    expect(gradeCase({ kind: 'refuse_route' }, { source: 'local', verdict: 'answered', text: 'x' }).reasons).toContain('توقعت رفض الموجّه فأجاب محليًا');
  });
  it('validateCases: البنك لا يلتقط «يرفض الموجّه» ولا ما ينتظر النموذج، و«يجيب محليًا» يلتقطه فعلًا', () => {
    const set = (cases) => ({ version: 'v', cases });
    expect(validateCases(set([{ id: 'l', kind: 'local', question: 'ما خطوتي التالية؟' }]))).toEqual([]);
    expect(validateCases(set([{ id: 'l', kind: 'local', question: 'ما المعلم؟' }]))).toContain('l: لا يجيبه البنك المحلي');
    expect(validateCases(set([{ id: 'l', kind: 'local', question: 'نسيت كلمة المرور' }]))).toContain('l: لا يجيبه البنك المحلي');
    expect(validateCases(set([{ id: 'a', kind: 'answer', question: 'ما خطوتي التالية؟' }]))).toContain('a: يجيبه البنك المحلي قبل النموذج');
  });
  it('runLocal: ما يحتاج النموذج يعيد null، والمحلي بلا كلفة', () => {
    expect(runLocal({ kind: 'answer', question: 'ما الفرق بين المعلم وبوابة المرحلة؟' })).toBeNull();
    const r = runLocal({ kind: 'local', question: 'كم بقي من أسئلتي؟', must_include: ['بقي لك اليوم'] });
    expect(r).toMatchObject({ pass: true, verdict: 'local', cost: 0 });
  });
  it.each([['المعتمدة', SET], ['المقترحة', PROPOSED]])('المجموعة %s صالحة وتنجح محليًا كلها بلا نموذج', (_n, s) => {
    expect(validateCases(s)).toEqual([]);
    const e = localEval(s);
    expect(e.results.filter((r) => !r.pass)).toEqual([]);
    expect(e.passed).toBe(e.total);
  });
  it('المقترحة فيها حالات «يجيب محليًا» للنيات الأربع', () => {
    const local = PROPOSED.cases.filter((c) => c.kind === 'local');
    expect(new Set(local.map((c) => localIntent(c.question)))).toEqual(new Set(['next', 'dates', 'quota', 'consult']));
  });
});
