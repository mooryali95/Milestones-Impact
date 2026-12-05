// حارس مقياس الخط والزوايا (تقرير خبراء الوثيقة، المرحلة 4): المصدر الواحد shared/css/scale-tokens.css.
// لا مقاس خط ولا حافة حرفيين بالبكسل أو rem في أنماط تطبيق القادة (em نسبي مسموح)، وكل رمز مستعمل معرَّف، وأصغر خط عربي 14،
// ولغة زوايا واحدة: درجات --r-* كلها 2px كحافة الهوية وملف PDF (قرار المالك 2026-12-05)، فلا يخلط التطبيق 14 و20 مع 2.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '../..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = read('shared/css/scale-tokens.css');
const CSS = ['leaders-app/src/styles.css', 'leaders-app/src/spine.css', 'shared/css/decision-form.css', 'shared/css/field-diff.css'];
const val = (name) => tokens.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1].trim();

describe('مقياس الخط والزوايا من مصدر واحد', () => {
  it('لا font-size ولا border-radius حرفي بالبكسل أو rem', () => {
    for (const p of CSS) {
      const bad = [...strip(read(p)).matchAll(/(?:^|[;{\s])(font-size|border-radius)\s*:\s*([^;{}]*)/g)]
        .filter((m) => /(?<![\w-])\d*\.?\d+(px|rem)\b/.test(m[2].replace(/var\([^)]*\)/g, '')) && !/^0(px)?$/.test(m[2].trim()))
        .map((m) => `${m[1]}: ${m[2]}`);
      expect(bad, p).toEqual([]);
    }
  });
  it('كل رمز --fs-* و--r-* مستعمل معرَّف في scale-tokens.css', () => {
    const files = [...CSS, ...readdirSync(join(ROOT, 'leaders-app/src/screens')).map((f) => `leaders-app/src/screens/${f}`)];
    const used = new Set(files.flatMap((p) => [...read(p).matchAll(/var\(--((?:fs|r)-[a-z0-9-]+)/g)].map((m) => m[1])));
    for (const t of used) expect(tokens, t).toContain(`--${t}:`);
  });
  it('أصغر نص 14، و--fs-chart لمحاور الرسوم وحدها', () => {
    const sizes = [...tokens.matchAll(/--fs-([a-z0-9]+):\s*(\d+)px/g)].filter((m) => m[1] !== 'chart').map((m) => Number(m[2]));
    expect(Math.min(...sizes)).toBe(14);
    expect(strip(read('leaders-app/src/styles.css')).match(/var\(--fs-chart\)/g)).toHaveLength(2);
  });
  it('لغة زوايا واحدة: --r-sm و--r-md و--r-lg 2px، و--radius في التطبيق منها', () => {
    for (const r of ['r-sm', 'r-md', 'r-lg']) expect(val(r), r).toBe('2px');
    expect(read('shared/css/mi-tokens.css')).toMatch(/--mi-radius:2px;/);
    expect(read('leaders-app/src/styles.css')).toMatch(/--radius: var\(--r-md\);/);
  });
  it('التطبيقان يحمّلان الرموز قبل أنماطهما', () => {
    for (const m of ['leaders-app/src/main.jsx', 'admin-app/src/main.jsx']) {
      const s = read(m);
      expect(s.indexOf("scale-tokens.css'"), m).toBeGreaterThan(-1);
      expect(s.indexOf("scale-tokens.css'"), m).toBeLessThan(s.indexOf("field-diff.css'"));
    }
  });
  it('لا fontSize رقمي في JSX شاشات القادة', () => {
    const dir = join(ROOT, 'leaders-app/src/screens');
    const bad = readdirSync(dir).filter((f) => /fontSize:\s*\d/.test(readFileSync(join(dir, f), 'utf8')));
    expect(bad).toEqual([]);
  });
});
