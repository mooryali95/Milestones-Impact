// أسئلة القياس وجودتها: الجمل تطابق قاعدة الخادم، ولا حكم أقوى مما تقوله الأرقام، والناقص لا يكتب NaN
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_MODEL, itemAnalysis } from '../../supabase/functions/leaders-api/logic.js';
import { fairnessReport, measurementEvidence } from '../../supabase/functions/leaders-api/evidence.js';
import { alphaNote, answeredAr, bankFig, byCompetency, completeAr, fairnessSay, flagAr, formsSay, LIMIT, pairNote, pct, postNote, qualitySay, questionsAr, scatter, scoreAr, servedCount, toolAr, toolSay, topScore } from './measure-view.js';

const bank = JSON.parse(readFileSync('supabase/content/questions/v6/items.json', 'utf8')).map((q) => ({ ...q, active: true }));
const base = bank.filter((q) => q.instrument === 'baseline-v6'), post = bank.filter((q) => q.instrument === 'post-v4');
const q = (o) => ({ dimension: 'milestone', tier: 'knowledge', form: null, active: true, ...o });

describe('جملة الصدر', () => {
  it('العدد وتمييزه، وما يجيبه المشارك من الأسئلة الحقيقية بقاعدة الصيغة نفسها', () => {
    expect([1, 2, 3, 11, 34, 100, 102, 103, 140].map(questionsAr)).toEqual(['سؤال واحد', 'سؤالان', '3 أسئلة', '11 سؤالًا', '34 سؤالًا', '100 سؤال', '102 سؤال', '103 أسئلة', '140 سؤالًا']);
    expect(toolSay({ kind: 'baseline', active: true }, base)).toBe('102 سؤال، يجيب المشارك 63 منها');
    expect(toolSay({ kind: 'baseline', active: false }, base)).toBe('102 سؤال، في الصيغة الواحدة 63 منها');
  });
  it('الموقوف لا يُعد، وأداة بلا صيغتين يجيبها المشارك كلها', () => {
    expect(toolSay({ kind: 'baseline', active: true }, [q(), q(), q(), q({ active: false })])).toBe('3 أسئلة، يجيبها المشارك كلها');
    expect(toolSay({ kind: 'baseline', active: true }, [q()])).toBe('سؤال واحد، يجيبه المشارك');
    expect(toolSay({ kind: 'baseline', active: true }, [q({ active: false })])).toBe('أسئلة هذه الأداة كلها موقوفة');
    expect(toolSay({ kind: 'baseline', active: true }, [])).toBe('لا أسئلة في هذه الأداة بعد');
  });
  it('ما لا يُعرف بيقين لا يُقال: البعدي، وصيغتان بعددين مختلفين، وبيانات بلا صيغة', () => {
    expect(toolSay({ kind: 'post', active: true }, post)).toBe('140 سؤالًا في هذه الأداة');
    expect(postNote({ kind: 'post' }, post)).toBe('ما يُعرض على المشارك منها يتبع صيغته ومستواه');
    expect(postNote({ kind: 'post' }, [q()])).toBe('');
    expect(postNote({ kind: 'baseline' }, base)).toBe('');
    expect(servedCount('baseline', [q({ form: 'A' }), q({ form: 'A' }), q({ form: 'B' })])).toBeNull();
    expect(servedCount('baseline', [{ dimension: 'milestone', active: true }])).toBeNull();
  });
  it('اسم الأداة بلا مفتاحها، وحالها ورقم إصدارها قبل الاسم الطويل فلا يُقصان', () => {
    const a = { key: 'baseline-v6', kind: 'baseline', version: 6, title_ar: 'القبلي', active: true }, old = { ...a, key: 'baseline-v5', version: 5, active: false };
    expect([a, old].map((i) => toolAr(i, [a, old]))).toEqual(['يعمل الآن: القبلي', 'الإصدار 5: القبلي']);
    expect(toolAr(a, [a, { ...old, active: true }])).toBe('يعمل الآن، الإصدار 6: القبلي');
    expect(toolAr({ key: 'post-v1', kind: 'post' })).toBe('القياس البعدي');
  });
});

describe('بناء الأداة', () => {
  it('علامة لكل سؤال مفعّل، وانتقال التعلم في القيادة وحدها، والبديل يقول الأعداد', () => {
    const f = bankFig(base);
    expect(f.tiers.map((x) => [x.t, x.max])).toEqual([['knowledge', 16], ['skill', 13], ['behavior', 5]]);
    expect(f.rows.flatMap((r) => r.cells).reduce((a, b) => a + b, 0)).toBe(102);
    expect(f.alt).toContain('إدارة المشروعات المعرفة 16 والمواقف 13 والممارسة 5');
    expect(bankFig(post).rows.map((r) => r.cells.at(-1))).toEqual([0, 0, 5]);
    expect(bankFig([]).tiers).toEqual([]);
  });
  it('الأسئلة بجداراتها بترتيبها، وأداة لا تسميها مجموعة واحدة بلا عنوان', () => {
    const g = byCompetency([q({ id: 1, competency_ar: 'أ' }), q({ id: 2 }), q({ id: 3, competency_ar: 'ب' }), q({ id: 4, competency_ar: 'أ' })]);
    expect(g.map((x) => [x.title, x.qs.map((y) => y.id)])).toEqual([['أ', [1, 4]], ['ب', [3]], ['', [2]]]);
    expect(byCompetency([q({ id: 1 }), q({ id: 2 })])).toHaveLength(1);
  });
  it('درجة «لا ينطبق» لا تُعرض رقمًا، والأعلى لا يُعلَّم حين لا درجة', () => {
    expect([{ score: 4 }, { score: 0 }, { score: -1 }, { score: 0, na: true }, {}].map(scoreAr)).toEqual(['4', '0', 'لا تُحسب', 'لا تُحسب', 'بلا درجة']);
    expect([topScore([{ score: 0 }, { score: 4 }]), topScore([{ score: 0 }]), topScore(undefined)]).toEqual([4, 0, 0]);
  });
});

describe('جودة الأسئلة', () => {
  const item = (o) => ({ id: 'x', text: 'سؤال', dimension: 'impact', n: 20, p: 0.5, discrimination: 0.4, options: [], flags: [], ...o });
  const say = (items, respondents = 24, evidence = null) => qualitySay({ items, respondents, evidence });
  it('الجملة لا تطمئن قبل أن تكفي الإجابات', () => {
    expect(say([item({ n: 0 }), item({ n: 9 })]).say).toBe('لا إجابات تكفي للحكم بعد');
    expect(say([item(), item({ n: 9 })])).toMatchObject({ say: 'لا علامة مراجعة حتى الآن', early: 'أسئلة لم تبلغ 10 إجابات بعد: 1' });
    expect(say([item()], 40)).toMatchObject({ say: 'لا سؤال يحتاج مراجعة الآن', sub: 'من 40 قياسًا مرسلًا', early: '' });
    expect(say([item({ flags: ['easy'] }), item()])).toMatchObject({ say: 'سؤال واحد من 2 يحتاج مراجعة', sub: 'من 24 قياسًا مرسلًا، والأرقام أولية حتى 30' });
    expect(say([item({ flags: ['length_cue'], n: 0 })], 0).sub).toContain('من نص الخيارات وحده');
    expect(say([]).say).toBe('لا أسئلة تُحلَّل في هذه الأداة');
  });
  it('الحدود المكتوبة هي حدود الخادم: التمييز 0.2 والعدد 10 والأولي 30', () => {
    const qs = ['a', 'b', 'c'].map((id) => ({ id, code: id, dimension: 'impact', tier: 'knowledge', active: true, options: [{ label: 'نعم', score: 4 }, { label: 'لا', score: 0 }] }));
    const rows = (n) => Array.from({ length: n }, (_, i) => qs.map((x) => ({ assessment_id: i, question_id: x.id, score: 4 }))).flat();
    expect(itemAnalysis(qs, rows(LIMIT.answers - 1)).items[0].flags).not.toContain('easy');
    expect(itemAnalysis(qs, rows(LIMIT.answers)).items[0].flags).toContain('easy');
    expect(readFileSync('supabase/functions/leaders-api/logic.js', 'utf8')).toMatch(/disc < 0\.2\) flags\.push\('low_discrimination'\)/);
    expect(measurementEvidence({ reliability: {}, composites: {}, model: DEFAULT_MODEL, respondents: 5 }).gates.first.need).toBe(LIMIT.first);
  });
  it('الرسم: السهل يسارًا والصعب يمينًا في الموضع نفسه، وما لم يُحسب خارجه ومعدود', () => {
    const s = scatter([item({ id: 1, p: 0, discrimination: -0.3, flags: ['hard'] }), item({ id: 2, p: 1, discrimination: 0.6 }), item({ id: 3, p: null })]);
    expect(s.points.map((x) => [x.id, x.x, x.y, x.flag])).toEqual([[2, 98, 95, false], [1, 2, 5, true]]);
    expect(s.out).toBe(1);
    expect(s.alt).toContain('عددها دون حد التمييز 0.2: 1');
    expect(s.alt).toContain('كل الأسئلة');
    expect(scatter([item({ p: null })])).toBeNull();
  });
  it('الثبات والفصل بين الأطر: «منفصلان» لا تُقال من عدد لا يكفي', () => {
    expect([0.7, 0.6, 0.59, null, NaN].map((a) => alphaNote(a)[0])).toEqual(['جيد', 'مقبول', 'ضعيف', 'لم يُحسب', 'لم يُحسب']);
    expect([0, 1, 2, 24, undefined].map(completeAr)).toEqual(['ولم يجب أحد كل أسئلته', 'وواحد أجاب كل أسئلته', 'واثنان أجابا كل أسئلته', 'و24 أجابوا كل أسئلته', 'ولم يصل عدد من أجابوا كل أسئلته']);
    expect(pairNote({ n: 24, r: 0.8, corrected: 0.9, overlap: true })).toMatchObject({ text: 'متداخلان، وبعد تصحيح الثبات 0.9، من 24 مشاركًا', tone: 'warn' });
    expect(pairNote({ n: 24, r: -0.2, corrected: -0.3 }).text).toBe('منفصلان، وبعد تصحيح الثبات \u2066-0.3\u2069، من 24 مشاركًا');
    expect(pairNote({ n: 24, r: 0.3, corrected: null }).text).toBe('منفصلان، من 24 مشاركًا');
    expect(pairNote({ n: 4, r: 0.9 }).text).toBe('العدد لا يكفي للحكم، من 4 مشاركين');
    expect(pairNote({ n: 0, r: null }).text).toBe('لم يُحسب');
  });
  it('العدالة تقول ما ينقصها، والسؤال المائل بنصه ورمزه في التلميح', () => {
    const f = { split_ar: 'الخبرة', n_ref: 10, n_focal: 14, need: 100, ready: false, items: [] };
    expect(fairnessSay(f).say).toBe('عدالة الأسئلة (الخبرة) تُحسب من 100 قياس، والآن 24.');
    expect(fairnessSay({ ...f, n_ref: 90, n_focal: 20 }).say).toBe('عدالة الأسئلة (الخبرة) تلزمها 50 قياسًا من كل فئة، والآن 20 و90.');
    expect(fairnessSay({ ...f, ready: true }).say).toContain('لا سؤال يميل لفئة');
    expect(fairnessSay({ ...f, ready: true, items: [{ id: 'x', code: 'I-K1', dimension: 'impact', cls: 'C', delta: 1.8 }] }, [item({})]).rows).toEqual([{ id: 'x', code: 'I-K1', text: 'سؤال', note: 'فرق كبير، دلتا 1.8' }]);
    expect(fairnessSay(undefined).rows).toEqual([]);
    expect(fairnessReport([], new Map(), {}).need).toBe(100);
    expect(formsSay({ forms: { need: 50 } })).toContain('50 قياسًا لكل صيغة');
    expect(formsSay(undefined)).toBe('');
  });
  it('الناقص يقول ذلك ولا يكتب NaN، والعلامة الجديدة لا تُسقط الشاشة', () => {
    expect([pct(undefined), pct(NaN), pct(0.876)]).toEqual([null, null, '88٪']);
    expect(flagAr('new_flag')).toBe('يحتاج مراجعة');
    expect(answeredAr({})).toBe('في إطاره، ولم يصل عدد إجاباته');
    expect(JSON.stringify([say([item({ n: undefined, p: undefined, discrimination: undefined, flags: undefined })], undefined), scatter([item({ p: undefined })])])).not.toMatch(/NaN|undefined/);
  });
});
