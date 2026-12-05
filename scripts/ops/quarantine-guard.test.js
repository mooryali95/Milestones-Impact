// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { problems, FILE } from './quarantine-guard.mjs';

const ok = { test: 'e2e/x.spec.js › y', evidence: [123], decided: '2026-12-01', expires: '2026-12-15' };

describe('حارس الحجر (OPS-06)', () => {
  it('القائمة المودعة سليمة اليوم', () => {
    expect(problems(JSON.parse(readFileSync(FILE, 'utf8')), new Date().toISOString().slice(0, 10))).toEqual([]);
  });
  it('إدخال سارٍ بقرار وأجل ≤ 14 يومًا يمر', () => {
    expect(problems({ entries: [ok] }, '2026-12-10')).toEqual([]);
  });
  it('إدخال منتهي الأجل يُفشل', () => {
    expect(problems({ entries: [ok] }, '2026-12-16').join()).toContain('انتهى أجله');
  });
  it('إدخال بلا قرار المالك يُفشل', () => {
    expect(problems({ entries: [{ ...ok, decided: undefined }] }, '2026-12-10').join()).toContain('بلا تاريخ قرار المالك');
  });
  it('أجل أطول من 14 يومًا يُفشل', () => {
    expect(problems({ entries: [{ ...ok, expires: '2026-12-31' }] }, '2026-12-10').join()).toContain('الحد 14');
  });
  it('بلا دليل تذبذب يُفشل', () => {
    expect(problems({ entries: [{ ...ok, evidence: [] }] }, '2026-12-10').join()).toContain('دليل');
  });
});
