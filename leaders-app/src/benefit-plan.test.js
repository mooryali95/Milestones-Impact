// خط أساس المنافع المثبت عند الاعتماد (قرار المالك 2026-12-06، المرحلة 1): المصدر الواحد للتحليل، والتثبيت، والتعبئة من نسخة الاعتماد
import { describe, expect, it } from 'vitest';
import { benefitPlanDiff, benefitsFromVersion, benefitsOf, pinBenefitPlan, trackingPlan } from '../../supabase/functions/leaders-api/tracking.js';
import { versionSnapshot } from '../../supabase/functions/leaders-api/capstone-versions.js';

const COLS = ['المنفعة', 'المؤشر وطريقة القياس', 'خط الأساس', 'المستهدف', 'المالك بعد التسليم', 'معلم القيمة'];
const doc = (rows) => ({ meta: { start: '2026-01-01' }, sections: [{ key: 'benefits-register', fields: [{ key: 'benefits', type: 'table', columns: COLS, value: rows }] }] });
const APPROVED = doc([['رضا المستفيد', 'نسبة الرضا', '60', '80', 'الخدمات', ''], ['زمن المعاملة', 'بالأيام', '10', '4', 'العمليات', '']]);
// تحديث مقبول بعد الاعتماد غيّر خط الأساس الأول وحذف المنفعة الثانية
const UPDATED = doc([['رضا المستفيد', 'نسبة الرضا', '70', '80', 'الخدمات', '']]);

describe('benefitsOf مصدر واحد', () => {
  it('الخطة تقرأ المنافع منه نفسه', () => {
    expect(trackingPlan(APPROVED).benefits).toEqual(benefitsOf(APPROVED));
    expect(benefitsOf(APPROVED).map((b) => [b.key, b.baseline, b.target, b.numeric])).toEqual([['b0', '60', '80', true], ['b1', '10', '4', true]]);
  });
  it('لقطة بلا سجل منافع: قائمة فارغة', () => expect(benefitsOf({ sections: [] })).toEqual([]));
});

describe('pinBenefitPlan', () => {
  it('يحمل الإصدار والأصل والتاريخ والمنافع', () => {
    expect(pinBenefitPlan(APPROVED, '2026-02-01T00:00:00Z')).toEqual({ v: 1, origin: 'approval', pinned_at: '2026-02-01T00:00:00Z', benefits: benefitsOf(APPROVED) });
    expect(pinBenefitPlan(UPDATED, null, 'rebuilt').origin).toBe('rebuilt');
  });
});

describe('benefitsFromVersion: صفوف نسخة الاعتماد بأعمدة اللقطة الحالية', () => {
  it('يستعيد المعتمد الأول بعد تحديث مقبول', () => {
    expect(benefitsFromVersion(UPDATED, versionSnapshot(APPROVED))).toEqual(benefitsOf(APPROVED));
  });
  it('null حين يغيب الجدول أو تزيد الصفوف عن الأعمدة', () => {
    expect(benefitsFromVersion(UPDATED, { sections: [] })).toBeNull();
    expect(benefitsFromVersion({ sections: [] }, versionSnapshot(APPROVED))).toBeNull();
    const wide = versionSnapshot(doc([[...Array(7).keys()].map(String)]));
    expect(benefitsFromVersion(UPDATED, wide)).toBeNull();
  });
});

describe('benefitPlanDiff', () => {
  it('يسمي ما تغير وما حُذف', () => {
    expect(benefitPlanDiff(benefitsOf(UPDATED), benefitsOf(APPROVED))).toEqual([
      { key: 'b0', title: 'رضا المستفيد', change: 'changed', baseline: ['70', '60'], target: ['80', '80'] },
      { key: 'b1', title: 'زمن المعاملة', change: 'added' },
    ]);
    expect(benefitPlanDiff(benefitsOf(APPROVED), benefitsOf(APPROVED))).toEqual([]);
  });
});
