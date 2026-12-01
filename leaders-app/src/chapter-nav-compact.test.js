import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

// المختصر داخل شريط الحفظ يرث .ch-nav، وهامشه السفلي على الهاتف مبني على --ws-bar-h (ارتفاع الشريط نفسه):
// إن لم يُصفَّر نما الشريط بلا حد (حلقة ResizeObserver) واهتز زر «التالي» فلا يُنقر (جولة ما بعد الإصلاح 2026-11-30)
describe('السابق والتالي المختصر داخل شريط الحفظ', () => {
  const css = readFileSync(`${process.cwd()}/leaders-app/src/styles.css`, 'utf8');
  it('يصفّر هامش .ch-nav وإطاره داخل الشريط فلا يتغذى ارتفاعه على نفسه', () => {
    const rules = [...css.matchAll(/\.ch-nav\.compact\s*\{([^}]*)\}/g)].map((m) => m[1]).join(';');
    expect(rules).toMatch(/margin:\s*0/);
    expect(rules).toMatch(/border:\s*0/);
  });
});
