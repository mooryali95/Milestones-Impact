import { describe, it, expect } from 'vitest';
import { anchorPlan } from '../../shared/ui/keep-in-view.js';

const R = (top, left, w = 90, h = 30) => ({ top, bottom: top + h, left, right: left + w });
describe('anchorPlan: موضع قائمة الطبقة الثابتة', () => {
  it('تحت الزر حين يتسع ما تحته، والارتفاع مقيد بالشاشة', () => {
    expect(anchorPlan(R(100, 300), 1280, 800)).toEqual({ top: 134, max: 800 - 130 - 12, left: 300 });
  });
  it('فوق الزر حين يضيق ما تحته ويتسع ما فوقه', () => {
    const p = anchorPlan(R(700, 300), 1280, 800);
    expect(p.top).toBeUndefined();
    expect(p.bottom).toBe(104);
    expect(p.max).toBe(688);
  });
  it('يبقى تحته إن كان ما فوقه أضيق', () => {
    expect(anchorPlan(R(150, 10), 390, 400).top).toBe(184);
  });
  it('RTL: يسار القائمة على يسار الزر، ولا يقل عن الهامش', () => {
    expect(anchorPlan(R(100, 2), 390, 800).left).toBe(8);
  });
  it('LTR: يمين القائمة على يمين الزر', () => {
    const p = anchorPlan(R(100, 300), 1280, 800, false);
    expect(p.right).toBe(1280 - 390);
    expect(p.left).toBeUndefined();
  });
  it('لا ارتفاع سالب', () => {
    expect(anchorPlan(R(-50, 0, 90, 10), 390, 20).max).toBeGreaterThanOrEqual(0);
  });
});
