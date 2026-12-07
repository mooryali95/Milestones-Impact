// صفحة «منصات Milestone Impact» (المرحلة د1): تُولَّد من مصدر القائمة الواحد، ولا تُحرَّر باليد، ولا تجمع شيئًا.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { build, GATE_LABEL, mainOf, platforms, PLATFORMS_PATH, PLATFORMS_TEXT, PLATFORMS_URL, SHOT_SIZE, SHOTS } from '../../scripts/site/build-platforms.mjs';
import { ECO_TOOLS } from '../../leaders-app/src/eco.js';
import { SITES } from '../../supabase/functions/_shared/sites.js';

const page = readFileSync(PLATFORMS_PATH, 'utf8');

describe('صفحة المنصات في الموقع الأم', () => {
  it('الملف المودع يطابق ناتج المولّد حرفًا: لا تحرير باليد ولا تباعد عن المصدر', () => {
    expect(page).toBe(build());
  });

  it('تعرض منصات المنظومة كلها بترتيبها، كلٌّ باسمه ووصفه وعنوانه ووسم بوابته', () => {
    const list = platforms();
    expect(list.map((t) => t.key)).toEqual(ECO_TOOLS.map((t) => t.key));
    const main = mainOf();
    let at = -1;
    for (const t of list) {
      expect(t.url).toBe(SITES[t.key]);
      expect(t.label, t.key).toBe(GATE_LABEL[t.gate]);
      expect(t.label).toBeTruthy();
      const i = main.indexOf(`id="pf-${t.key}"`);
      expect(i).toBeGreaterThan(at);
      at = i;
      expect(main).toContain(`<a href="${t.url}" class="plan__cta" data-platform="${t.key}">`);
      expect(main).toContain(t.about);
    }
    expect((main.match(/<article class="plan"/g) || []).length).toBe(list.length);
  });

  it('باب إلى الدخول المعتاد وحده: لا نموذج ولا نص برمجي ولا تذكرة ولا سعر في متن الصفحة', () => {
    const main = mainOf();
    expect(main).not.toMatch(/<form|<input|<script|eco-from|#eco=|eco-go|ريال|دولار|سنويًا|شهريًا/);
    expect(main).toContain(PLATFORMS_TEXT.bridge);
  });

  it('معرّفات الصفحة لها هي لا لصفحة الهيكل، وهي في خريطة الموقع', () => {
    expect(page).toContain(`<title>${PLATFORMS_TEXT.title}</title>`);
    expect(page).toContain(`<link rel="canonical" href="${PLATFORMS_URL}" />`);
    expect(page).toContain('<body data-product="MI-PLATFORMS">');
    expect(page.slice(0, page.indexOf('<main'))).not.toMatch(/privacy\.html|سياسة الخصوصية/);
    expect(() => JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])).not.toThrow();
    expect(readFileSync('home/sitemap.xml', 'utf8')).toContain(`<loc>${PLATFORMS_URL}</loc>`);
  });

  it('د3: لكل لقطة منصة في القائمة وملف مودع بقياسه المعلن، والصورة زينة يصفها نص القسم', () => {
    const keys = platforms().map((t) => t.key), main = mainOf();
    for (const k of SHOTS) {
      expect(keys, k).toContain(k);
      expect(existsSync(`home/assets/platforms/${k}.webp`), k).toBe(true);
      expect(main).toContain(`<img src="/assets/platforms/${k}.webp" alt="" width="${SHOT_SIZE.w}" height="${SHOT_SIZE.h}" loading="lazy" decoding="async" />`);
    }
    expect((main.match(/<figure class="pf-shot"/g) || []).length).toBe(SHOTS.length);
    expect(main).toContain(PLATFORMS_TEXT.shotNote);
    // منصة تُضاف إلى السجل بلا لقطة: بطاقتها تكفي والصفحة لا تنكسر
    expect(mainOf([{ key: 'new', name: 'جديدة', about: 'وصف', url: 'https://x.example', label: 'مجانية' }])).not.toContain('pf-look');
  });

  it('الروابط إليها عنوانها واحد: اللوحات الثلاث وترويسة الموقع الأم', () => {
    expect(readFileSync('SSPDF/src/lib/ecoHub.js', 'utf8')).toContain(`ECO_ALL_URL = "${PLATFORMS_URL}"`);
    expect(readFileSync('leaders-app/src/EcoGate.jsx', 'utf8')).toContain('href={`${SITES.mi}/platforms/`}');
    for (const f of ['home/index.html', 'home/pricing.html', 'home/privacy.html', 'home/terms.html', 'home/refund.html', 'home/leaders/index.html', 'home/projects/index.html', PLATFORMS_PATH]) {
      const html = readFileSync(f, 'utf8');
      expect(html, f).toContain('<a href="/platforms/" class="header__nav-link">المنصات</a>');
      expect(html, f).toContain('<a href="/platforms/" class="mobile-drawer__link">المنصات</a>');
    }
  });
});
