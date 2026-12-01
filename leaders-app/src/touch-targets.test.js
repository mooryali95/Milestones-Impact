import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const read = (p) => readFileSync(`${process.cwd()}/${p}`, 'utf8');

describe('أهداف اللمس 44 بكسل على الجوال', () => {
  const css = read('leaders-app/src/styles.css');
  const block = css.slice(css.indexOf('/* أهداف اللمس الموسعة'));
  it('الشعار والروابط والقوائم والمربعات في كتلة واحدة', () => {
    expect(block).toMatch(/@media \(pointer: coarse\)/);
    for (const sel of ['.topbar-logo', 'button.link', 'select', 'input[type="checkbox"]', '.rubric-seg button']) expect(block).toContain(sel);
    expect(block).toMatch(/min-height: 44px/);
  });
  it('أزرار درجات المعيار مقطع متصل', () => {
    expect(read('leaders-app/src/screens/CapstoneReview.jsx')).toContain('className="rubric-seg"');
    expect(css).toMatch(/\.rubric-seg \{[^}]*gap: 0/);
  });
  it('الإدارة: الإعدادات والبحث والتبويب والمفاتيح', () => {
    const a = read('admin-app/src/admin.css');
    const b = a.slice(a.indexOf('/* أهداف اللمس الموسعة'));
    for (const sel of ['.dash-settings-btn', '.search-input', '.ctx-tab', '.toggle-btn::before', 'summary']) expect(b).toContain(sel);
  });
});
