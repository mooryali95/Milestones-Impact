// حارس مجلد الهوية brand/: الملفات المتوقعة موجودة، والـSVG مخطوطة بألوان اللوحة وحدها، وbrand.css يطابق brand.json.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(__dirname, '..', '..', 'brand');
const tokens = JSON.parse(readFileSync(join(ROOT, 'tokens/brand.json'), 'utf8'));
const palette = new Set(Object.values(tokens.color).map((c) => c.value.toUpperCase()));

const SUBS = ['pm-leaders', 'impact-matrix'];
const LAYOUTS = ['horizontal', 'symbol', 'vertical'];
const VARIANTS = tokens.variants;

const expected = [
  'README.md', 'CHANGELOG.md', 'identity/rules.md', 'master-logo/README.md',
  'tokens/brand.json', 'tokens/brand.css',
  'sub-brands/usage-rules.pdf', 'sub-brands/usage-rules.png', 'sub-brands/usage-rules.html',
  'fonts/NotoKufiArabic-ExtraLight.ttf', 'fonts/NotoKufiArabic-Light.ttf',
  'fonts/Inter-Light.otf', 'fonts/Inter-Regular.otf', 'fonts/OFL-NotoKufiArabic.txt', 'fonts/OFL-Inter.txt',
];
for (const s of SUBS) {
  for (const l of LAYOUTS) for (const v of VARIANTS) {
    expected.push(`sub-brands/${s}/svg/${s}-${l}-${v}.svg`, `sub-brands/${s}/png/${s}-${l}-${v}.png`);
  }
  for (const f of ['favicon.svg', 'favicon-16.png', 'favicon-32.png', 'app-icon-512.png', 'app-icon-1024.png']) {
    expected.push(`sub-brands/${s}/icon/${f}`);
  }
}

const svgs = SUBS.flatMap((s) => [
  ...readdirSync(join(ROOT, 'sub-brands', s, 'svg')).map((f) => join(ROOT, 'sub-brands', s, 'svg', f)),
  join(ROOT, 'sub-brands', s, 'icon', 'favicon.svg'),
]);

describe('brand/ identity folder', () => {
  it.each(expected)('has %s', (p) => expect(existsSync(join(ROOT, p))).toBe(true));

  it.each(svgs)('%s is outlined and uses palette colours only', (file) => {
    const svg = readFileSync(file, 'utf8');
    expect(svg).not.toMatch(/<text[\s>]/i);
    const hexes = svg.match(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b/gi) || [];
    for (const h of hexes) expect(palette.has(h.toUpperCase())).toBe(true);
    // الممنوعات: تدرج ومرشحات (ظل/توهج/ضبابية).
    expect(svg).not.toMatch(/<(linearGradient|radialGradient|filter|mask)[\s>]/i);
    // كل قيمة لون (سمة أو داخل style) سداسية من اللوحة أو none، لا rgb()/hsl()/اسم لون/url().
    const values = [
      ...[...svg.matchAll(/\b(?:fill|stroke|stop-color|color)\s*=\s*"([^"]*)"/gi)].map((m) => m[1]),
      ...[...svg.matchAll(/(?:^|[;{\s"])(?:fill|stroke|stop-color|color)\s*:\s*([^;}"]+)/gi)].map((m) => m[1]),
    ];
    for (const raw of values) {
      const v = raw.trim();
      expect(v === 'none' || palette.has(v.toUpperCase()), `${v} in ${file}`).toBe(true);
    }
  });

  it('no brand file carries the retired Arabic name (except rules.md, which forbids it)', () => {
    const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
    const retired = Buffer.from('معلم الأثر', 'utf8');
    const offenders = walk(ROOT)
      .filter((f) => !f.endsWith(join('identity', 'rules.md')))
      .filter((f) => readFileSync(f).includes(retired));
    expect(offenders).toEqual([]);
  });

  it('brand.css mirrors brand.json exactly', () => {
    const css = readFileSync(join(ROOT, 'tokens/brand.css'), 'utf8');
    const vars = Object.fromEntries([...css.matchAll(/--brand-([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
    const want = {};
    for (const [k, v] of Object.entries(tokens.color)) want[`color-${k}`] = v.value;
    want['font-latin'] = tokens.font.latin.value;
    want['font-arabic'] = tokens.font.arabic.value;
    for (const g of ['type', 'geometry', 'motion']) for (const [k, v] of Object.entries(tokens[g])) want[`${g}-${k}`] = v;
    want['logo-min-width-screen'] = tokens.logo['min-width-screen'];
    want['logo-min-width-print'] = tokens.logo['min-width-print'];
    expect(vars).toEqual(want);
  });
});
