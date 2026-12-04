// قواعد الهاتف العامة (المرحلة 3): كل ارتفاع بالوحدة 100vh في CSS الإدارة تتبعه في الكتلة نفسها القيمة الديناميكية 100dvh للخاصية نفسها،
// حتى لا يختفي أسفل النوافذ والشاشات الكاملة خلف شريط سفاري. ويُتحقق من الورقة المشتركة وحد الخط واللمس.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = dirname(fileURLToPath(import.meta.url));
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(join(d, e.name)) : e.name.endsWith('.css') ? [join(d, e.name)] : []);

export function vhWithoutDvh(css) {
  const bad = [];
  const decl = /([\w-]+)\s*:\s*[^;{}]*\b100vh\b[^;{}]*;/g;
  let m;
  while ((m = decl.exec(css))) {
    const end = css.indexOf('}', m.index);
    const rest = css.slice(m.index + m[0].length, end < 0 ? undefined : end);
    const re = new RegExp(`(?:^|[;{\\s])${m[1]}\\s*:[^;{}]*\\b100dvh\\b`);
    if (!re.test(rest)) bad.push(`${css.slice(0, m.index).split('\n').length}: ${m[0]}`);
  }
  return bad;
}

describe('قواعد الهاتف العامة في الإدارة', () => {
  it('لا 100vh بلا 100dvh تتبعه للخاصية نفسها', () => {
    const bad = walk(DIR).flatMap((f) => vhWithoutDvh(readFileSync(f, 'utf8')).map((l) => `${f.slice(DIR.length + 1)}:${l}`));
    expect(bad).toEqual([]);
  });
  it('الفحص يمسك المخالفة ويقبل الصحيح', () => {
    expect(vhWithoutDvh('.a { height: 100vh; }')).toHaveLength(1);
    expect(vhWithoutDvh('.a { height: 100vh; } .b { height: 100dvh; }')).toHaveLength(1);
    expect(vhWithoutDvh('.a { height: 100vh; max-height: 100vh; height: 100dvh; max-height: 100dvh; }')).toEqual([]);
    expect(vhWithoutDvh('.a { min-height: 100vh; height: 100dvh; }')).toHaveLength(1);
  });
  it('نافذة الإعدادات تستعمل الورقة المشتركة، والحدان 16 و44 معرّفان في طبقة الهاتف التجريبية وحدها', () => {
    const jsx = readFileSync(join(DIR, 'screens/Settings.jsx'), 'utf8');
    expect(jsx).toContain('const sheet = usePhoneUi();');
    expect(jsx).toContain("className={`modal-overlay${sheet ? ' ui-sheet-ov' : ''} open`}");
    expect(jsx).toContain("className={`settings-modal${sheet ? ' ui-sheet' : ''}`}");
    const css = readFileSync(join(DIR, 'mobile-ui.css'), 'utf8');
    expect(css).toMatch(/--adm-fs-min:\s*16px/);
    expect(css).toMatch(/--adm-tap:\s*44px/);
    // قواعد الورقة وخط الحقول واللمس لا تمس الحاسوب ولا من أطفأ العلم: لا أثر لها في CSS العام
    for (const f of ['admin.css', 'leaders-admin.css', 'cohort-journey.css']) {
      const g = readFileSync(join(DIR, f), 'utf8');
      expect(g, f).not.toMatch(/\.ui-sheet|--adm-|\.ctx-more|\.of-fold|\.la-nav-toggle/);
    }
  });
});
