// المرحلة ٢ من توحيد التقدم: مسرد المصطلحات وfmtPct وARIA الحلقة والعداد
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fmtPct, PROGRESS_TERMS_AR, DOC_RETURNED_AR } from './labels.js';

const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');

describe('مسرد التقدم وfmtPct', () => {
  it('fmtPct عدد صحيح بعلامة ٪ وفارغ بلا قيمة', () => {
    expect(fmtPct(62)).toBe('62٪');
    expect(fmtPct(61.6)).toBe('62٪');
    expect(fmtPct(null)).toBe('');
    expect(fmtPct(undefined)).toBe('');
  });
  it('التسميات المعتمدة', () => {
    expect(PROGRESS_TERMS_AR.journey).toBe('إنجاز رحلتك');
    expect(PROGRESS_TERMS_AR.continuous).toBe('مؤشر أدائك المستمر');
    expect(PROGRESS_TERMS_AR.readiness).toBe('جاهزية التقديم');
    expect(DOC_RETURNED_AR).toMatch(/^أُعيدت لتحسينها/);
  });
  it('الحلقة والعداد progressbar بنص قيمة، والمعالم عدًّا', () => {
    const j = read('./screens/Journey.jsx');
    const c = read('./screens/Capstone.jsx');
    expect(j).toMatch(/className="ring" role="progressbar" aria-label=\{PROGRESS_TERMS_AR\.journey\}[^>]*aria-valuetext=/);
    expect(c).toMatch(/cp-meter[^\n]*role="progressbar" aria-label=\{PROGRESS_TERMS_AR\.readiness\}[^>]*aria-valuetext=/);
    expect(j).toMatch(/aria-valuenow=\{summary\.done\} aria-valuemin=\{0\} aria-valuemax=\{summary\.total\}/);
    expect(j).not.toContain('تقدمك في التقييم المستمر');
    expect(c).not.toContain('الجاهزية · المطلوب');
  });
});
