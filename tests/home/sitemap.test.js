// خريطة موقع mi تسرد العناوين النهائية وحدها: كل عنوان يُجاب بـ 200 بلا تحويل. كانت تسرد privacy.html وterms.html وrefund.html
// وCloudflare Pages يحوّلها بـ 308 إلى العنوان بلا امتداد، فتقرأ محركات البحث عنوانًا محوَّلًا في الخريطة.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const ORIGIN = 'https://mi.sunkvalue.com';
const locs = () => [...readFileSync('home/sitemap.xml', 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

// ملف الصفحة الذي يخدم العنوان في Pages: /x/ من x/index.html، و/x من x.html
const fileOf = (path) => (path.endsWith('/') ? `home${path}index.html` : `home${path}.html`);

describe('خريطة موقع mi', () => {
  it('لا عنوان بامتداد .html (يحوّله Pages إلى العنوان بلا امتداد)', () => {
    expect(locs().length).toBeGreaterThan(5);
    expect(locs().filter((u) => /\.html$/.test(u))).toEqual([]);
  });

  it('كل عنوان على النطاق ولصفحته ملف مودع', () => {
    for (const u of locs()) {
      expect(u.startsWith(`${ORIGIN}/`), u).toBe(true);
      const f = fileOf(u.slice(ORIGIN.length));
      expect(existsSync(f), `${u} → ${f}`).toBe(true);
    }
  });

  it('صفحات السياسات بعناوينها النهائية', () => {
    for (const p of ['privacy', 'terms', 'refund']) expect(locs()).toContain(`${ORIGIN}/${p}`);
  });
});

// العنوان المرجعي ووسوم المشاركة على العنوان النهائي نفسه: canonical على عنوان .html يحوّله Pages بـ 308 يرسل إشارتين متعارضتين
describe('العناوين المرجعية في mi', () => {
  const pages = ['index.html', 'pricing.html', 'privacy.html', 'terms.html', 'refund.html', 'assessment/index.html',
    'platforms/index.html', 'leaders/index.html', 'projects/index.html', 'governance/index.html'];
  it('لا canonical ولا hreflang ولا og:url ولا رابط داخلي بامتداد .html', () => {
    for (const p of pages) {
      const s = readFileSync(`home/${p}`, 'utf8');
      expect(s.match(/(?:sunkvalue\.com)?\/?\b(?:privacy|terms|refund|pricing)\.html\b/g), p).toBeNull();
      const canon = s.match(/rel="canonical" href="([^"]+)"/)?.[1];
      expect(canon, p).toBeTruthy();
      expect(existsSync(fileOf(canon.slice(ORIGIN.length))), `${p} → ${canon}`).toBe(true);
      const og = s.match(/property="og:url" content="([^"]+)"/)?.[1];
      if (og) expect(og, p).toBe(canon);
    }
  });
});

// خرائط المواقع الأخرى ملف حقيقي، لا صفحة التطبيق برمز 200
describe('خرائط القادة والمصفوفة', () => {
  const urls = (f) => [...readFileSync(f, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  it('المصفوفة: الجذر وحده، وrobots يشير إليها', () => {
    expect(urls('public/sitemap.xml')).toEqual(['https://matrix.sunkvalue.com/']);
    expect(readFileSync('public/robots.txt', 'utf8')).toContain('Sitemap: https://matrix.sunkvalue.com/sitemap.xml');
  });
  it('القادة: فارغة لأن المنصة كلها noindex، وrobots لا يشير إليها', () => {
    expect(readFileSync('leaders-app/public/sitemap.xml', 'utf8')).toContain('<urlset');
    expect(urls('leaders-app/public/sitemap.xml')).toEqual([]);
    expect(readFileSync('leaders-app/public/_headers', 'utf8')).toMatch(/X-Robots-Tag: noindex/);
    expect(readFileSync('leaders-app/public/robots.txt', 'utf8')).not.toMatch(/^Sitemap:/m);
  });
});
