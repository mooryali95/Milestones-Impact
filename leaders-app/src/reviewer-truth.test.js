// صدق حالة المراجع (المرحلة 1): السطر الثانوي للمشارك حين لا مراجع، والحالة نفسها لا تتغير
import { describe, expect, it } from 'vitest';
import { holdLine } from './journey-copy.js';
import { REVIEWER_STATE_AR } from '../../supabase/functions/leaders-api/labels.js';
import { REVIEWER_STATES, reviewerState } from '../../supabase/functions/leaders-api/model-review.js';

const stage = { key: 'a', title_ar: 'أ', status: 'active', items: [{ required: true, status: 'submitted', title_ar: 'بطاقة المبادرة' }] };

describe('حالة المراجع', () => {
  it('أربع قيم بتسمياتها (والمُسنَد لمبادرة بعينها)، والمجهول null', () => {
    expect(REVIEWER_STATES.map((s) => REVIEWER_STATE_AR[s])).toEqual(['مستشار معيَّن', 'المشرف الافتراضي', 'بلا مراجع', 'مُسنَد']);
    expect(reviewerState({ id: 'e', via: 'assigned' })).toBe('assigned_override');
    expect([reviewerState({ id: 'e' }), reviewerState({ id: 'e', via: 'fallback' }), reviewerState(null), reviewerState(undefined)]).toEqual(['assigned', 'fallback', 'none', null]);
  });
  it('غياب المراجع لا يُقال للمشارك: سطر الانتظار واحد', () => {
    const base = holdLine(stage, [stage]);
    for (const r of ['none', 'assigned', null]) { const l = holdLine(stage, [stage], new Date(), r); expect(l.text).toBe(base.text); expect(l.note).toBeUndefined(); }
  });
});
