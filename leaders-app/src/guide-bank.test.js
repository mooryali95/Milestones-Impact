// «التوجيه والإرشاد»: يجيب مما نعرفه قبل أي نموذج، المرحلة 2 (الحقائق الحية في guide-bank.js) والتقييم المحلي المجاني
import { describe, expect, it } from 'vitest';
import { CONSULT_AR, EVAL_FACTS, localAnswer, localIntent } from '../../supabase/functions/leaders-api/guide-bank.js';
import * as GB from '../../supabase/functions/leaders-api/guide-bank.js';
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

// المرحلة 3: بطاقات الإجابة المؤشرة إلى قسم في الكتاب
import { cardAnswer, cardScore, checkCard, hasMustTerms, matchCard, publishProblem, seedDrafts, suggestText } from '../../supabase/functions/leaders-api/guide-bank.js';

const GATE = { id: 1, title_ar: 'الفرق بين المعلم وبوابة المرحلة', phrasings: ['ما الفرق بين المعلم والبوابة؟', 'وش الفرق بين المعلم وبوابة المرحله'], must_terms: ['المعلم'] };
const BATCH = { id: 2, title_ar: 'متى تبدأ الدفعة', phrasings: ['متى تبدأ الدفعة القادمة؟'], must_terms: ['الدفعة'] };
const PAY = { id: 3, title_ar: 'طرق الدفع', phrasings: ['ما طرق الدفع المتاحة؟'], must_terms: ['الدفع'] };

describe('مطابقة البطاقات', () => {
  it('التطابق التام بعد التطبيع يجيب، والعنوان صيغة كذلك', () => {
    expect(matchCard('ما الفرق بين المعلم والبوابة', [GATE, BATCH, PAY])).toMatchObject({ kind: 'answer', card: { id: 1 }, score: 1 });
    expect(matchCard('الفرق بين المُعلم وبوابة المرحلة', [GATE])).toMatchObject({ kind: 'answer', score: 1 });
  });
  it('الكلمات اللازمة: «البوابة» وحدها لا تطابق بطاقة «المعلم»', () => {
    expect(cardScore('ما الفرق بين البوابة والمرحلة؟', GATE)).toBe(0);
    expect(hasMustTerms('عن والمعلم', ['المعلم'])).toBe(true);
  });
  it('«الدفعة» لا تطابق «الدفع» والعكس (كلمة كاملة لا جزء كلمة)', () => {
    expect(cardScore('متى تبدأ الدفعة القادمة', PAY)).toBe(0);
    expect(cardScore('ما طرق الدفعة', PAY)).toBe(0);
    expect(matchCard('متى تبدأ الدفعة القادمة', [BATCH, PAY])).toMatchObject({ card: { id: 2 } });
  });
  it('النطاق الأوسط يقترح بعنوان البطاقة، وما دونه لا شيء', () => {
    const m = matchCard('المعلم والبوابة الفرق بينهم ايش بالضبط في المشروع', [GATE]);
    expect(m?.kind).toBe('suggest');
    expect(suggestText(m.card.title_ar)).toBe('هل تقصد «الفرق بين المعلم وبوابة المرحلة»؟');
    expect(matchCard('كيف أكتب تقرير المعلم الشهري للإدارة العليا بالتفصيل', [GATE])).toBeNull();
    expect(matchCard('', [GATE])).toBeNull();
  });
  it('بطاقتان عاليتان بلا فارق 0.1: اقتراح لا جواب', () => {
    const A = { id: 'a', title_ar: 'حلقات سلسلة القيمة الخماسية', phrasings: [] };
    const B2 = { id: 'b', title_ar: 'أمثلة سلسلة القيمة الخماسية', phrasings: [] };
    const m = matchCard('سلسلة القيمة الخماسية', [A, B2]);
    expect(m?.kind).toBe('suggest');
  });
});

describe('جواب البطاقة', () => {
  const section = '## المعلم والبوابة\nكل بوابة معلم، وليس كل معلم بوابة.';
  it('الخلاصة فوق القسم وسطر المصدر، والقسم بلا عنوانه', () => {
    const a = cardAnswer({ summary_ar: 'البوابة نقطة قرار.' }, { chapter: 'المعالم', heading: 'المعلم والبوابة', section, fresh: true });
    expect(a.text).toBe('البوابة نقطة قرار.\n\nكل بوابة معلم، وليس كل معلم بوابة.\n\nمن كتابك: باب «المعالم»، قسم «المعلم والبوابة».');
    expect(a.sources).toEqual(['المعالم: المعلم والبوابة']);
  });
  it('تغير القسم يخفي الخلاصة، والقسم الفارغ بعد الترشيح لا يجيب', () => {
    expect(cardAnswer({ summary_ar: 'خلاصة' }, { chapter: 'ب', heading: 'ق', section, fresh: false }).text).not.toContain('خلاصة');
    expect(cardAnswer({ summary_ar: 'خلاصة' }, { chapter: 'ب', heading: 'ق', section: '## ق\n', fresh: true })).toBeNull();
  });
  it('quizLeak يحرس جواب البطاقة', () => {
    const quiz = [{ q: 'ما الفرق بين المعلم والبوابة', options: ['لا فرق بينهما', 'كل بوابة معلم وليس العكس'], answer: 1 }];
    expect(cardAnswer({}, { chapter: 'ب', heading: 'ق', section: '## ق\nالفرق بين المعلم والبوابة: كل بوابة معلم وليس العكس.', fresh: true, quiz })).toBeNull();
  });
});

describe('حوكمة البطاقات', () => {
  it('التحقق: العنوان، والقسم لا يبدأ بـ @، والصيغ بلا تكرار', () => {
    expect(checkCard({ title_ar: 'قص' })).toHaveProperty('error');
    expect(checkCard({ title_ar: 'عنوان سليم', section: '@reflection' })).toHaveProperty('error');
    expect(checkCard({ title_ar: 'عنوان سليم', phrasings: 'أ ب\nأ ب\n\n' }).card.phrasings).toEqual(['أ ب']);
  });
  it('النشر يحتاج مرجعًا قائمًا وصيغة وخلاصة قصيرة', () => {
    const c = { module_id: 'm', section: 's', phrasings: ['x'], summary_ar: null };
    expect(publishProblem({ ...c, section: null }, true)).toMatch('اختر');
    expect(publishProblem(c, false)).toMatch('مرجع مفقود');
    expect(publishProblem({ ...c, summary_ar: 'ا'.repeat(301) }, true)).toMatch('300');
    expect(publishProblem(c, true)).toBeNull();
  });
  it('البذر من حالات «يجيب» وحدها، مسودات بلا قسم، ولا تُبذر حالة مرتين', () => {
    const all = seedDrafts(SET.cases);
    expect(all).toHaveLength(SET.cases.filter((c) => c.kind === 'answer').length);
    expect(all.every((d) => d.phrasings.length === 1 && !('status' in d) && !('section' in d))).toBe(true);
    expect(seedDrafts(SET.cases, [all[0].seed])).toHaveLength(all.length - 1);
  });
});

describe('المرحلة 5: أسئلة بلا إجابة والتوفير', () => {
  const pair = (pid, body, verdict = 'unsure') => [{ participant_id: pid, role: 'user', body }, { participant_id: pid, role: 'assistant', body: 'x', verdict }];
  it('يجمّع بالكلمات المميزة ويعدّ المشاركين المختلفين لا المرات، ولا يظهر أقل من ثلاثة', () => {
    const rows = [...pair('a', 'ما هي الدفعة القادمة؟'), ...pair('a', 'ما هي الدفعة القادمة'), ...pair('b', 'الدفعة القادمة متى'), ...pair('c', 'القادمة الدفعة؟'),
      ...pair('d', 'سؤال نادر جدا'), ...pair('e', 'سؤال نادر جدا'), ...pair('f', 'الدفعة القادمة', 'answered')];
    const g = GB.unansweredGroups(rows);
    expect(g).toHaveLength(1);
    expect(g[0].count).toBe(3);
    expect(Object.keys(g[0]).sort()).toEqual(['count', 'text']);
  });
  it('لا يربط رد مشارك بسؤال غيره', () => {
    const rows = [{ participant_id: 'a', role: 'user', body: 'سؤال واحد' }, { participant_id: 'b', role: 'assistant', verdict: 'unsure' }];
    expect(GB.unansweredGroups(rows, 1)).toEqual([]);
  });
  it('التوفير عدد الإجابات المحلية في متوسط كلفة رد النموذج', () => {
    const s = GB.localSavings([{ role: 'assistant', source: 'local' }, { role: 'assistant', source: 'local' }, { role: 'assistant', source: 'model', cost_micros: 1000 }, { role: 'assistant', source: 'model', cost_micros: 3000 }, { role: 'user', source: 'local' }]);
    expect(s).toEqual({ local: 2, model: 2, avg_micros: 2000, saved_micros: 4000 });
    expect(GB.localSavings([{ role: 'assistant', source: 'local' }]).saved_micros).toBe(0);
  });
});
