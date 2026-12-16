// توحيد فلاتر قائمة المبادرات (اعتمده المالك 2026-12-16): عدّ الأعلام على الصفحة كلها لا بالمرحلة المختارة، والمراحل بالعلم،
// وتفصيل البطاقة بغير المرحلة وحالتها، وأسماء الحالات الملتبسة باسم مجالها، وطلب الصفوف وحدها لصفحة أخرى
import { describe, expect, it } from 'vitest';
import { CAP_FLAGS, facetCounts, passes, predicates } from '../../supabase/functions/leaders-api/capstone-views.js';
import { cardFilterAr, stageFilterAr } from '../../supabase/functions/leaders-api/labels.js';
import { samePageless } from './screens/Capstones.jsx';

const row = (stage, extra = {}) => ({ initiative_stage: stage, card_state: null, status: 'draft', org_id: 'o1', ...extra });
const rows = [
  row('card', { card_state: 'approved' }), row('card', { card_state: 'approved' }), row('card', { card_state: 'returned' }),
  row('chapters', { card_state: 'approved' }), row('chapters', { card_state: 'approved', org_id: 'o2' }),
  row('submitted', { status: 'submitted', reviewer: { state: 'none' } }), row('submitted', { status: 'submitted', reviewer: { state: 'assigned' } }),
];
const count = (q) => facetCounts(rows, predicates(q), q);

describe('facetCounts بعد التوحيد', () => {
  it('الأعلام لا تتغير بالمرحلة المختارة', () => {
    const all = count({});
    expect(all.flags.card_ready).toBe(4);
    for (const stage of ['card', 'chapters', 'submitted']) expect(count({ stage }).flags).toEqual(all.flags);
    expect(count({ stage: 'chapters' }).flags.no_reviewer).toBe(1);
  });
  it('الأعلام تبقى تحت الفلاتر الأخرى (الجهة)', () => {
    expect(count({ stage: 'chapters', org: 'o2' }).flags.card_ready).toBe(1);
  });
  it('المراحل بالعلم المختار، والعلم لا يُعدّ بنفسه', () => {
    const c = count({ flag: 'card_ready' });
    expect(c.stages.card).toBe(2);
    expect(c.stages.chapters).toBe(2);
    expect(c.stages.submitted).toBe(0);
    expect(c.flags.card_ready).toBe(4);
  });
  it('تفصيل البطاقة بغير المرحلة وحالتها، فلا يتغير باختيار حالة', () => {
    expect(count({ stage: 'card', card: 'returned' }).cards).toEqual(count({}).cards);
    expect(count({}).cards).toMatchObject({ approved: 2, returned: 1 });
  });
  it('passes يستثني قائمة شروط', () => {
    const p = predicates({ stage: 'card', flag: 'card_ready' });
    expect(passes(p, rows[3], ['stage', 'flag'])).toBe(true);
    expect(passes(p, rows[3], 'flag')).toBe(false);
    expect(CAP_FLAGS.map((f) => f.key)).toContain('card_ready');
  });
});

describe('الأسماء الملتبسة باسم مجالها', () => {
  it('مراحل الوثيقة وحالات البطاقة', () => {
    expect(stageFilterAr('approved', 'معتمدة')).toBe('الوثيقة: معتمدة');
    expect(stageFilterAr('returned', 'مطلوب تحسينها')).toBe('الوثيقة: مطلوب تحسينها');
    expect(stageFilterAr('card', 'البطاقة')).toBe('البطاقة');
    expect(cardFilterAr('approved')).toBe('البطاقة: معتمدة');
    expect(cardFilterAr('returned')).toBe('البطاقة: معادة');
    expect(cardFilterAr('x')).toBe('');
  });
});

describe('samePageless: الصفوف وحدها لصفحة أخرى بالفلاتر نفسها', () => {
  const a = JSON.stringify({ stage: 'card', page: 1, per: 50 });
  it('صفحة أخرى بالفلاتر نفسها', () => expect(samePageless(a, JSON.stringify({ stage: 'card', page: 2, per: 50 }))).toBe(true));
  it('فلتر آخر أو الصفحة نفسها', () => {
    expect(samePageless(a, JSON.stringify({ stage: 'chapters', page: 2, per: 50 }))).toBe(false);
    expect(samePageless(a, a)).toBe(false);
    expect(samePageless('x', a)).toBe(false);
  });
});
