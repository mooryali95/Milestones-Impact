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
