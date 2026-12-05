// المرحلة 0ب من تصور سهولة الاستخدام: الخط والأهداف والتركيز والتلميح باللمس.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const read = (p) => readFileSync(`${process.cwd()}/${p}`, 'utf8');
const css = read('leaders-app/src/styles.css');
const spine = read('leaders-app/src/spine.css');
const brand = read('shared/css/brand.css');
const rule = (src, sel) => { const m = src.match(new RegExp(`(^|\\n)${sel.replace(/[.*+?^${}()|[\]\\>]/g, '\\$&')}\\s*\\{([^}]*)\\}`)); return m ? m[2] : ''; };
const hex = (name) => brand.match(new RegExp(`--${name}:\\s*(#[0-9A-Fa-f]{6})`))[1];
const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// المرحلة 4 من تقرير خبراء الوثيقة: المقاسات رموز من scale-tokens.css، والتسمية رُفعت إلى حد 14 (--fs-sm)
describe('الخط: 14 للنص الجاري وللتسميات وسطر 1.6', () => {
  it('body', () => {
    const b = css.slice(css.indexOf('body {\n  background'));
    expect(b.slice(0, 200)).toMatch(/font-size: var\(--fs-sm\);\s*\n\s*line-height: 1\.6;/);
    expect(read('shared/css/scale-tokens.css')).toMatch(/--fs-sm: 14px;/);
  });
  it('تسمية الحقل 14', () => expect(rule(css, '.field > span')).toMatch(/font-size: var\(--fs-sm\)/));
});

describe('الأهداف: 24 حدًا أدنى و44 للأساسي', () => {
  it('الزر الأساسي 44 فأكثر والصغير 24 فأكثر', () => {
    const btn = css.match(/\n\.btn \{[^}]*min-height: (\d+)px/);
    expect(Number(btn[1])).toBeGreaterThanOrEqual(44);
    expect(Number(rule(css, '.btn.sm').match(/min-height: (\d+)px/)[1])).toBeGreaterThanOrEqual(24);
  });
  it('رابط الزر 24 على كل جهاز، لا على اللمس وحده', () => expect(rule(css, ':where(button.link)')).toMatch(/min-height: 24px/));
  it('أزرار التاريخ في الجدول 24 مع تباعد', () => {
    const r = rule(css, '.mtable .mf-date-cell .seg-opts button');
    expect(r).toMatch(/min-height: 24px/);
    expect(rule(css, '.seg-opts')).toMatch(/gap: [1-9]/);
  });
});

describe('التركيز: حلقة واحدة بتباين 3:1', () => {
  it('الحلقة العامة باقية بلونٍ يبلغ 3:1 على الخلفية والأبيض', () => {
    expect(css).toMatch(/\n:focus-visible \{ outline: 2px solid var\(--gold\); outline-offset: 2px; border-radius: var\(--r-sm\); \}/);
    expect(ratio(hex('brand-gold-mid'), hex('brand-bg'))).toBeGreaterThanOrEqual(3);
    expect(ratio(hex('brand-gold-mid'), hex('brand-white'))).toBeGreaterThanOrEqual(3);
  });
  it('الشريط الداكن يبقي النحاسي', () => expect(css).toMatch(/\.topbar :focus-visible \{ outline-color: var\(--copper\); \}/));
  // all: unset على .sp-node و.sp-bar يمحو الحلقة العامة (قيست بلا حلقة، تقرير خبراء الوثيقة 2026-12-04)، فتُعاد بالحلقة نفسها لا بغيرها
  it('لا استثناء في خط الوثيقة: الحلقة العامة نفسها تُعاد بعد all: unset', () => {
    expect(spine).toMatch(/\n\.sp-node:focus-visible, \.sp-bar:focus-visible \{ outline: 2px solid var\(--gold\); outline-offset: 2px; \}/);
    expect(spine).not.toMatch(/focus-visible \{[^}]*outline: (?!2px solid var\(--gold\))/);
  });
});

describe('التلميح باللمس: لا معلومة في title وحده على عنصر غير تفاعلي', () => {
  it('شارة «إلزامي» تقول سببها نصًا', () => {
    const cap = read('leaders-app/src/screens/Capstone.jsx');
    expect(cap).not.toMatch(/<span className="chip bad" title=/);
    expect(cap).toContain('لا تُقدَّم الوثيقة قبله');
  });
});
