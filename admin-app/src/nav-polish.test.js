// المرحلة 6 من تصور الهاتف: قائمة الأقسام المجمّعة على الهاتف، والجداول في حاوية تمرير ظاهرة، وتباين التلميح 4.5:1، وحالة فارغة للرد الناقص
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { missingField } from './ui.jsx';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const brand = read('../../shared/css/brand.css');
const admin = read('./admin.css');
const la = read('./mobile-ui.css');   // قواعد المرحلة 6 في طبقة الهاتف التجريبية وحدها
const hex = (n) => brand.match(new RegExp(`--${n}:\\s*(#[0-9A-Fa-f]{6})`))[1];
const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const x = lum(a); const y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const tokenOf = (name, css = la) => css.match(new RegExp(`--${name}:\\s*var\\(--([a-z-]+)\\)`))[1];

describe('التنقل والصقل', () => {
  it('شاشة القادة: زر الأقسام يفتح القائمة المجمّعة، والقائمة مخفية مطوية على الهاتف وحده', () => {
    // الزر «المزيد» في الشريط السفلي، والقائمة نفسها طبقة فوقه (Sidebar.jsx)
    const jsx = read('./Sidebar.jsx');
    expect(jsx).toMatch(/className=\{`la-nav-toggle[^`]*`\} aria-expanded=\{open\} aria-haspopup="dialog" aria-controls=\{open \? 'side-all' : undefined\}/);
    expect(jsx).toMatch(/const go = \(t\) => \{ setOpen\(false\);/);
    expect(jsx).toMatch(/\{!board && !phoneUi && \(\s*<div className="side-menu"/);
    expect(jsx).toMatch(/\{!board && open && \(\s*<div className="als-over"[^\n]*\n\s*<AllSections id="side-all"/);
    expect(la).toContain(':root[data-mobile-ui="on"] .als-over { inset-block-end: var(--adm-nav-h);');
    expect(la).toContain(':root[data-mobile-ui="on"] .side-bottom { position: fixed;');
  });
  it('الجداول العريضة على الهاتف في حاوية تمرير ظاهرة', () => {
    // الحاوية هي التي تتمرر فيبقى الجدول جدولًا لقارئ الشاشة
    expect(la).toContain(':root[data-mobile-ui="on"] .dash-body .table-wrap { max-width: 100%; overflow-x: auto; }');
    expect(la).toContain(':root[data-mobile-ui="on"] .dash-body .table-wrap > table:not(.la-matrix, .pt-table, .cr-table, .dup-table) { min-width: max-content; }');
    expect(la).toContain(':root[data-mobile-ui="on"] .dash-body .la-tscroll { display: block; max-width: 100%; overflow-x: auto; }');
    // لا احتياط يحوّل الجدول نفسه إلى display: block: كل جدول في حاوية (table-wrap.test.js يحرس ذلك)
    expect(la).not.toMatch(/table[^{]*\{[^}]*display: block/);
    expect(la).not.toContain(':not(.table-wrap) > table');
  });
  it('ألوان التلميح على الحاسوب كما كانت، والأدكن في طبقة الهاتف وحدها', () => {
    expect(tokenOf('ink-light', admin)).toBe('brand-muted-light');
    expect(tokenOf('ink-muted', admin)).toBe('brand-muted-cool');
  });
  it('نص التلميح في طبقة الهاتف بتباين 4.5:1 على الأقل فوق الأبيض وخلفيات الرمل', () => {
    for (const t of ['ink-light', 'ink-muted']) {
      const fg = hex(tokenOf(t));
      for (const bg of ['brand-white', 'brand-sand-paper', 'brand-sand', 'brand-sand-light', 'brand-bg', 'brand-cream']) expect(ratio(fg, hex(bg)), `${t} على ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('الحالة الفارغة للرد الناقص في طبقة الهاتف وحدها، وقاعدتها في mobile-ui.css لا في CSS العام', () => {
    const ui = read('./ui.jsx');
    expect(ui).toContain('if (!app && missingField(error) && phoneUiNow())');
    expect(la).toContain(':root[data-mobile-ui="on"] .la-err.la-err-empty');
    expect(read('./leaders-admin.css')).not.toContain('la-err-empty');
  });
  it('الحقل الناقص يُعرَف فيُعرض حالة فارغة، وخطأ تحميل الملف لا يُعد منه', () => {
    expect(missingField(new TypeError("Cannot read properties of undefined (reading 'map')"))).toBe(true);
    expect(missingField(new TypeError('x is undefined'))).toBe(true);
    expect(missingField(new Error('boom'))).toBe(false);
    // خطأ برمجي لا رد ناقص: يبقى رسالة العطل المعتادة
    expect(missingField(new TypeError('x is not a function'))).toBe(false);
    expect(missingField(new TypeError('Assignment to constant variable.'))).toBe(false);
    expect(missingField(new TypeError('Failed to fetch dynamically imported module: /a.js'))).toBe(false);
  });
});
