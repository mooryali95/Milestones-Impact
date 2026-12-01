// المرحلة 0أ (مراجعة): لوح التأكيد والخروج معتم وبعرض محدود؛ دمج قاعدتين أفرغ خلفية لوح الخروج
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'styles.css'), 'utf8');
describe('لوح التأكيد', () => {
  it('لا قاعدة تفرغ خلفية .signout-sheet أو .confirm-sheet', () => {
    for (const m of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
      if (/\.(signout|confirm)-sheet(?![\w-])/.test(m[1])) expect(m[2]).not.toMatch(/background:\s*none|border:\s*0/);
    }
  });
  it('عرض محدود في وسط الشاشات الواسعة', () => {
    expect(css).toMatch(/\.confirm-sheet[^{]*\{[^}]*max-width:\s*480px[^}]*margin-inline:\s*auto/);
  });
});
