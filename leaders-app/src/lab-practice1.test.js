// الوحدة الأولى للممارسة بالعرض الهادئ: توازن الأطر الثلاثة في كل مستوى وفرع، وحدود طول النص، وبلا قرينة طول
import { describe, expect, it } from 'vitest';
import { gradeStep, labLengthCues, LEVELS, longestPath, MASTERY, nextIndex, practicePct, publicSpec, stepFor, validateLab } from '../../supabase/functions/leaders-api/lab.js';
import { ITEMS, STEP_DIM } from '../../scripts/lab/practice1.mjs';

const spec = validateLab(ITEMS[0].spec);
const answersOf = (st) => (st.type === 'choice' ? st.options.map((o) => o.id) : [null]);
/** كل المسارات الممكنة لمستوى: قائمة خطوات كل مسار */
function paths(level) {
  const out = [];
  const walk = (i, path) => {
    if (i < 0) { out.push(path); return; }
    for (const n of new Set(answersOf(spec.steps[i]).map((a) => nextIndex(spec, i, a, level)))) walk(n, [...path, i]);
  };
  walk(spec.steps.findIndex((s) => stepFor(s, level)), []);
  return out;
}

describe('وحدة الممارسة «هل هذا هو الحل؟»', () => {
  it('لكل خطوة إطار، ولا يدل طول الخيار على الصواب', () => {
    expect(spec.steps.map((s) => s.id).sort()).toEqual(Object.keys(STEP_DIM).sort());
    expect(labLengthCues(spec)).toEqual([]);
  });
  it.each(LEVELS)('المستوى %s: تسعة قرارات في كل فرع، ومن يخفق في إطار كامل لا يبلغ الإتقان', (level) => {
    const all = paths(level);
    expect(all).toHaveLength(2);
    for (const p of all) {
      expect(p).toHaveLength(9);
      for (const dim of ['milestone', 'impact', 'leadership']) {
        const results = Object.fromEntries(p.map((i) => [i, { score: STEP_DIM[spec.steps[i].id] === dim ? 0 : 1 }]));
        expect(practicePct(spec, results, p)).toBeLessThan(MASTERY);
      }
    }
  });
  // أجوبة فعلية لا أصفار مفترضة: أقل خيار درجةً في كل قرار
  it.each(LEVELS)('المستوى %s: من أخطأ فعلًا في كل خطوات إطار لا يبلغ الإتقان', (level) => {
    const wrong = (st) => st.options.reduce((x, y) => (y.score < x.score ? y : x)).id;
    for (const p of paths(level)) {
      for (const dim of ['milestone', 'impact', 'leadership']) {
        const results = Object.fromEntries(p.map((i) => [i, STEP_DIM[spec.steps[i].id] === dim ? gradeStep(spec.steps[i], wrong(spec.steps[i]), { level }) : { score: 1 }]));
        expect(practicePct(spec, results, p), dim).toBeLessThan(MASTERY);
      }
    }
    for (const st of spec.steps.filter((x) => x.type === 'choice')) for (const o of st.options) expect([0, 2, 4]).toContain(o.score);
  });
  it('الجواب الأفضل في كل قرار ينال الدرجة كاملة، ولكل خيار غيره سبب مكتوب', () => {
    for (const st of spec.steps.filter((s) => s.type === 'choice')) {
      const top = st.options.reduce((a, b) => (b.score > a.score ? b : a));
      expect(gradeStep(st, top.id).score).toBe(1);
      for (const o of st.options) if (o !== top) expect(o.feedback_ar, `${st.id}/${o.id}`).toBeTruthy();
    }
  });
  // حدود الكاتب من التصور المعتمد: مشهد 27 كلمة، وسؤال 9، وخيار 11، ورد وسببه 20
  it('كل نص في حده', () => {
    const words = (t) => String(t || '').split(/\s+/).filter((w) => /[\p{L}\d]/u.test(w)).length;
    for (const st of spec.steps) {
      expect(words(st.context_ar), `${st.id}: المشهد`).toBeLessThanOrEqual(27);
      expect(words(st.prompt_ar), `${st.id}: السؤال`).toBeLessThanOrEqual(9);
      for (const o of st.options) {
        expect(words(o.label), `${st.id}/${o.id}`).toBeLessThanOrEqual(11);
        expect(words(`${o.then_ar} ${o.feedback_ar}`), `${st.id}/${o.id}: الرد`).toBeLessThanOrEqual(20);
      }
    }
  });
  it('ما يصل إلى المشارك: تسعة قرارات، وأسئلة مبادرته بمستواه، بلا درجة ولا رد قبل الجواب', () => {
    const own = { beginner: ['why-first'], intermediate: ['why', 'weak', 'test', 'silent'], advanced: ['why', 'weak', 'test', 'silent'] };
    for (const level of LEVELS) {
      const p = publicSpec(spec, (x) => x, level);
      expect([p.view, p.total, longestPath(spec, level)]).toEqual(['calm', 9, 9]);
      expect(p.own.map((x) => x.id)).toEqual(own[level]);
      expect(JSON.stringify(p.steps)).not.toMatch(/then_ar|feedback_ar|"score"|why_ar/);
      expect(p.steps.filter((x) => x.hold_best)).toHaveLength(1);
    }
  });
});

describe('العرض الهادئ في محرك المختبر', () => {
  it('شريط التمرير الظاهر على الحاسوب لا يصنع تمريرًا أفقيًا', async () => {
    const css = (await import('node:fs')).readFileSync('leaders-app/src/calm.css', 'utf8');
    expect(css).toContain(':root:has(.calm) { overflow-x: clip; }');
  });
  const base = { steps: [{ type: 'choice', prompt_ar: 'س', options: [{ id: 'a', label: 'أ', score: 4 }, { id: 'b', label: 'ب', score: 0 }] }] };
  it('أداة بلا view لا يتغير ما يصل منها', () => {
    const p = publicSpec(validateLab({ ...base, own: [{ id: 'x' }], talk: { ask_ar: 'س' } }));
    for (const k of ['view', 'own', 'talk', 'total', 'retry_ar']) expect(p).not.toHaveProperty(k);
  });
  it('يرفض عرضًا مجهولًا، وخطوة غير اختيار، وسؤال مبادرة ناقصًا أو يشير إلى ما لم يسبقه', () => {
    const own = { id: 'x', model: 'm', field: 'f', ask_ar: 'س' };
    expect(() => validateLab({ ...base, view: 'loud' })).toThrow(/عرض غير معروف/);
    expect(() => validateLab({ view: 'calm', steps: [{ type: 'order', prompt_ar: 'س', items: [{ id: 'a', label: 'أ' }, { id: 'b', label: 'ب' }], answer: ['a', 'b'] }] })).toThrow(/لخطوات الاختيار/);
    expect(() => validateLab({ ...base, view: 'calm', own: [{ ...own, field: '' }] })).toThrow(/غير صالح/);
    expect(() => validateLab({ ...base, view: 'calm', own: [{ ...own, ask_ar: '' }] })).toThrow(/بلا سؤال/);
    expect(() => validateLab({ ...base, view: 'calm', own: [{ ...own, prev: 'y' }] })).toThrow(/السابق/);
    expect(() => validateLab({ ...base, view: 'calm', own: [own, own] })).toThrow(/مكررة/);
    expect(() => validateLab({ ...base, view: 'calm', own: [{ ...own, only_levels: ['guru'] }] })).toThrow(/مستوى غير معروف/);
  });
  it('الكلام في أول الجملة لصاحبه، وما جاء داخل السرد يبقى سردًا', async () => {
    const { speechOf } = await import('./calm.jsx');
    expect(speechOf('المدير: «اكتب لي توصية به».')).toEqual([{ who: 'المدير', text: 'اكتب لي توصية به.' }]);
    expect(speechOf('وصلت العروض، ثم سألك المجلس: «وماذا غير التطبيق؟»')).toEqual([{ text: 'وصلت العروض، ثم سألك المجلس: «وماذا غير التطبيق؟»' }]);
    expect(speechOf('سارة: «كسب الفرع». المدير: «ممتاز، عادوا. لنبدأ».').map((x) => x.who)).toEqual(['سارة', 'المدير']);
  });
});
