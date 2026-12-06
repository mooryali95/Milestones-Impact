// المرحلة 2هـ: سطر المصدر الفعلي لسياسة الاعتماد في ملف المشارك، وسبب منع التعديل
import { describe, expect, it } from 'vitest';
import { initiativeLockAr, initiativePolicyAr } from './team.js';

describe('initiativePolicyAr', () => {
  it('يسمي المصدر (مبادرة/دفعة/برنامج) والقاعدة', () => {
    expect(initiativePolicyAr({ effective: { source: 'initiative', source_ar: 'المبادرة', signers: 'lead', separation: 'block', min_evaluations: 2 } }))
      .toBe('المطبّق الآن من المبادرة: المسؤول وحده (الفصل: منع، الحد الأدنى للتقييمات 2).');
    expect(initiativePolicyAr({ effective: { source: 'cohort', source_ar: 'الدفعة', signers: 'all' } })).toBe('المطبّق الآن من الدفعة: الجميع.');
    expect(initiativePolicyAr({ program_method: 'expert', effective: { source: 'default', source_ar: 'البرنامج' } })).toBe('المطبّق الآن من البرنامج: خبير واحد.');
    expect(initiativePolicyAr(null)).toBe('');
  });
  it('يقفل التعديل قبل الترحيل وبلا وثيقة وبعد أول توقيع', () => {
    expect(initiativeLockAr({ ready: false })).toMatch('تحديث قاعدة البيانات');
    expect(initiativeLockAr({ ready: true, has_doc: false })).toMatch('لا وثيقة');
    expect(initiativeLockAr({ ready: true, has_doc: true, frozen: true })).toMatch('أول توقيع');
    expect(initiativeLockAr({ ready: true, has_doc: true, frozen: false })).toBe('');
  });
});
