// قواعد الهاتف (المرحلة 3): كل ارتفاع بالوحدة 100vh في طبقة الهاتف (mobile-ui.css) تتبعه في الكتلة نفسها القيمة الديناميكية 100dvh
// للخاصية نفسها، حتى لا يختفي أسفل النوافذ خلف شريط سفاري. وCSS العام لا يتغير لمن أطفأ العلم: 100dvh فيه لا يزيد على ما في main،
// وتجاوزات الارتفاع الظاهر للشاشات والنوافذ تحت العلم في mobile-ui.css. ويُتحقق من الورقة المشتركة وحد الخط واللمس.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import postcss from 'postcss';
import { fileURLToPath } from 'node:url';

const DIR = dirname(fileURLToPath(import.meta.url));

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
  it('لا 100vh بلا 100dvh تتبعه للخاصية نفسها في طبقة الهاتف', () => {
    expect(vhWithoutDvh(readFileSync(join(DIR, 'mobile-ui.css'), 'utf8'))).toEqual([]);
  });
  it('الارتفاع الظاهر للشاشات والنوافذ بالوحدة الديناميكية تحت العلم وحده', () => {
    const root = postcss.parse(readFileSync(join(DIR, 'mobile-ui.css'), 'utf8'));
    const dvh = new Set();
    root.walkRules((r) => { if (r.nodes.some((d) => d.type === 'decl' && /\b100dvh\b/.test(d.value))) r.selectors.forEach((x) => dvh.add(x.trim())); });
    for (const sel of ['body', '#screen-dashboard', '.drawer', '.settings-modal', '.of', '.ag-panel', '.cj-gen', '.pv-toc', '.ct-pane']) {
      expect(dvh.has(`:root[data-mobile-ui="on"] ${sel}`), sel).toBe(true);
    }
    // ولا تُضاف في CSS العام لهذه الشاشات، فمن أطفأ العلم يبقى على 100vh كما كان
    const admin = readFileSync(join(DIR, 'admin.css'), 'utf8');
    expect(admin).toContain('#screen-dashboard { display: none; min-height: 100vh; flex-direction: column; }');
    // وشاشة الدخول ملفها login.css وحده، بالوحدتين معًا للجميع: القديمة احتياطًا ثم الديناميكية
    const login = readFileSync(join(DIR, 'login.css'), 'utf8');
    expect(login).toMatch(/min-height: 100vh; min-height: 100dvh;/);
    expect(vhWithoutDvh(login)).toEqual([]);
    expect(admin).not.toContain('#screen-login');
    expect(readFileSync(join(DIR, 'mobile-ui.css'), 'utf8')).not.toContain('#screen-login');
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
