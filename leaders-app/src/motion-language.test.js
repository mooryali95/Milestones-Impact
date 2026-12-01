// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { nextEnter, replayViewEnter } from '../../shared/ui/view-enter.js';

const css = (f) => readFileSync(join(process.cwd(), 'shared/css', f), 'utf8');

describe('حركة دخول القسم', () => {
  it('كل استدعاء يبدّل السمة فتعاد الحركة', () => {
    const main = document.createElement('main');
    replayViewEnter(main);
    expect(main.dataset.enter).toBe('a');
    replayViewEnter(main);
    expect(main.dataset.enter).toBe('b');
    replayViewEnter(main);
    expect(main.dataset.enter).toBe('a');
    expect(nextEnter(undefined)).toBe('a');
  });

  it('بلا عنصر لا يرمي', () => {
    expect(() => replayViewEnter(null)).not.toThrow();
  });
});

describe('لغة الحركة: مصدر واحد', () => {
  it('حركة التطبيقين كلها داخل تفضيل الحركة، وبلا مدة حرفية', () => {
    const app = css('app-motion.css').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(app.trim().startsWith('@media (prefers-reduced-motion: no-preference)')).toBe(true);
    expect(app).not.toMatch(/\b\d*\.?\d+m?s\b/);
  });

  it('حركة الصفحات العامة بلا مدة حرفية إلا لمعان الشريط', () => {
    const site = css('motion.css').replace(/\/\*[\s\S]*?\*\//g, '').replace('shimmer 3s', '');
    expect(site).not.toMatch(/\b\d*\.?\d+m?s\b/);
  });

  it('كل رمز مدة مستعمل معرّف في motion-tokens.css', () => {
    const tokens = css('motion-tokens.css');
    for (const f of ['app-motion.css', 'motion.css']) {
      for (const [, name] of css(f).matchAll(/var\((--(?:dur|stagger|rise|lift|press)[a-z-]*)/g)) {
        expect(tokens, `${name} في ${f}`).toContain(`${name}:`);
      }
    }
  });
});

describe('أنماط تطبيق القادة', () => {
  it('لا مدة حرفية في أي transition: كلها من رموز الحركة', () => {
    for (const f of ['leaders-app/src/styles.css', 'leaders-app/src/spine.css']) {
      const src = readFileSync(join(process.cwd(), f), 'utf8');
      for (const [decl] of src.matchAll(/transition:[^;}]+/g)) expect(decl, f).not.toMatch(/(^|[ ,:])\d*\.?\d+m?s\b/);
    }
  });
});
