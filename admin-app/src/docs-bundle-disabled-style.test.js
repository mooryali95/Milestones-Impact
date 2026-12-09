// نمط التعطيل الظاهر لأزرار حوار حزمة الوثائق: محصور في .db-form ولا يمس أنماط الأزرار العامة
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('admin-app/src/leaders-admin.css', 'utf8');
describe('نمط تعطيل أزرار حوار الحزمة', () => {
  it('opacity وcursor لـ:disabled وaria-disabled داخل .db-form', () => {
    expect(css).toMatch(/\.db-form \.btn-sm:disabled, \.db-form \.btn-sm\[aria-disabled="true"\] \{ opacity: \.5; cursor: not-allowed; \}/);
  });
  it('كل قاعدة تعطيل جديدة للأزرار محصورة في الحوار', () => {
    const lines = css.split('\n').filter((l) => /\.btn-sm[^{]*(:disabled|aria-disabled)/.test(l) && /not-allowed|petrol-fill|ink-faint/.test(l));
    expect(lines.length).toBeGreaterThan(0);
    for (const l of lines) for (const sel of l.split('{')[0].split(',')) expect(sel.trim().startsWith('.db-form ')).toBe(true);
  });
});
