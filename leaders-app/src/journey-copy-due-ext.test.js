// نهاية المرحلة الجارية في رحلة المشارك تقرأ تمديده (due_ext) بـeffectiveDue، والمدى المعروض خطة الدفعة كما هو
import { describe, expect, it } from 'vitest';
import { stageDates } from './journey-copy.js';

const stage = { status: 'active', window: { from: '2026-12-01', to: '2026-12-10' } };
describe('stageDates مع تمديد المرحلة', () => {
  it('بلا تمديد كما كان', () => {
    expect(stageDates(stage, '2026-12-12T09:00:00Z').tone).toBe('over');
  });
  it('التمديد الأبعد يحسب الأيام الباقية منه ولا يغير المدى', () => {
    const plain = stageDates(stage, '2026-12-12T09:00:00Z');
    const r = stageDates({ ...stage, due_ext: '2026-12-20' }, '2026-12-12T09:00:00Z');
    expect(r.range).toBe(plain.range);
    expect(r.tone).not.toBe('over');
    expect(r.end).toContain('بقي');
  });
  it('تمديد أقرب لا يقرّب النهاية', () => {
    expect(stageDates({ ...stage, due_ext: '2026-12-05' }, '2026-12-08T09:00:00Z')).toEqual(stageDates(stage, '2026-12-08T09:00:00Z'));
  });
});
