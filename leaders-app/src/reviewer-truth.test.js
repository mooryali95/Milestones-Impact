// صدق حالة المراجع (المرحلة 1): السطر الثانوي للمشارك حين لا مراجع، والحالة نفسها لا تتغير
import { describe, expect, it } from 'vitest';
import { holdLine } from './journey-copy.js';
import { REVIEWER_NONE_LINE_AR, REVIEWER_STATE_AR } from '../../supabase/functions/leaders-api/labels.js';
import { REVIEWER_STATES, reviewerState } from '../../supabase/functions/leaders-api/model-review.js';

const stage = { key: 'a', title_ar: 'أ', status: 'active', items: [{ required: true, status: 'submitted', title_ar: 'بطاقة المبادرة' }] };

describe('حالة المراجع', () => {
  it('ثلاث قيم بتسمياتها، والمجهول null', () => {
    expect(REVIEWER_STATES.map((s) => REVIEWER_STATE_AR[s])).toEqual(['مستشار معيَّن', 'المشرف الافتراضي', 'بلا مراجع']);
    expect([reviewerState({ id: 'e' }), reviewerState({ id: 'e', via: 'fallback' }), reviewerState(null), reviewerState(undefined)]).toEqual(['assigned', 'fallback', 'none', null]);
  });
  it('بلا مراجع: سطر الانتظار كما هو ومعه السطر الثانوي', () => {
    const base = holdLine(stage, [stage]);
    const none = holdLine(stage, [stage], new Date(), 'none');
    expect(none.text).toBe(base.text);
    expect(none.note).toBe(`${REVIEWER_NONE_LINE_AR}.`);
    expect(holdLine(stage, [stage], new Date(), 'assigned').note).toBeUndefined();
    expect(holdLine(stage, [stage], new Date(), null).note).toBeUndefined();
  });
  it('النص بلا شرطات', () => expect(REVIEWER_NONE_LINE_AR).not.toMatch(/[-–—]/));
});
