// الوحدة الأولى للممارسة: توازن الأطر الثلاثة في كل مستوى وفرع، وصحة المواصفة، وبلا قرينة طول
import { describe, expect, it } from 'vitest';
import { gradeStep, labLengthCues, LEVELS, MASTERY, nextIndex, practicePct, stepFor, validateLab } from '../../supabase/functions/leaders-api/lab.js';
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
  it.each(LEVELS)('المستوى %s: عشر خطوات في كل فرع، ومن يخفق في إطار كامل لا يبلغ الإتقان', (level) => {
    const all = paths(level);
    expect(all).toHaveLength(2);
    for (const p of all) {
      expect(p).toHaveLength(10);
      for (const dim of ['milestone', 'impact', 'leadership']) {
        const results = Object.fromEntries(p.map((i) => [i, { score: STEP_DIM[spec.steps[i].id] === dim ? 0 : 1 }]));
        expect(practicePct(spec, results, p)).toBeLessThan(MASTERY);
      }
    }
  });
  // أجوبة فعلية لا أصفار مفترضة: خيار خاطئ من كل قرار، وتصنيف كله معكوس، وترتيب معكوس
  it.each(LEVELS)('المستوى %s: من أخطأ فعلًا في كل خطوات إطار لا يبلغ الإتقان', (level) => {
    const wrong = (st) => {
      if (st.type === 'choice') return st.options.reduce((x, y) => (y.score < x.score ? y : x)).id;
      if (st.type === 'classify') return Object.fromEntries(st.items.map((it) => [it.id, st.bins.find((b) => b.id !== it.bin).id]));
      return [...st.answer].reverse();
    };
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
});
