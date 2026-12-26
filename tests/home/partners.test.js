// قاعدة الشريك: صفحات Milestone Impact العامة شريكها في التذييل القيمة الغارقة وحدها، وصفحة برنامج القادة شريكها
// منظومة وحدها. وقسم «شركاؤنا» في الرئيسية يجمعهما وكل شريك بما هو شريك فيه.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const HOME = join(__dirname, '../../home');
const files = readdirSync(HOME, { recursive: true }).map(String).filter((f) => f.endsWith('.html'));
const read = (f) => readFileSync(join(HOME, f), 'utf8');
const footer = (html) => html.match(/<footer class="footer"[\s\S]*?<\/footer>/)?.[0];
const PRODUCT = join('leaders', 'index.html');
const partnerLinks = (s) => [...s.matchAll(/href="https:\/\/(manzoma\.sa|sunkvalue\.com)"/g)].map((m) => m[1]);

describe('الشريك بحسب المنتج', () => {
  const pages = files.filter((f) => footer(read(f)));
  it('كل صفحة لها تذييل الموقع داخلة في الفحص', () => {
    expect(pages.length).toBeGreaterThanOrEqual(10);
    for (const f of ['index.html', PRODUCT, 'privacy.html', 'terms.html', 'refund.html', 'pricing.html']) expect(pages).toContain(f);
  });
  it.each(pages)('تذييل %s: «بالشراكة مع» وشريك واحد', (f) => {
    const s = footer(read(f));
    const mine = f === PRODUCT ? 'manzoma.sa' : 'sunkvalue.com';
    expect(s.match(/footer__powered-label[^>]*>([^<]*)</)[1]).toBe('بالشراكة مع');
    expect([...new Set(partnerLinks(s))]).toEqual([mine]);
    if (f === PRODUCT) expect(s).not.toContain('القيمة الغارقة');
    else { expect(s).toContain('<span>القيمة الغارقة</span>'); expect(s).not.toMatch(/aria-label="منظومة|manzoma/i); }
    expect(s).not.toContain('بدعم من');
  });
  it('«شركاؤنا» في الرئيسية: الشريكان وكل واحد بما هو شريك فيه', () => {
    const s = read('index.html').match(/<div class="ecosystem__partners [\s\S]*?<!-- قسم التواصل/)[0];
    expect(partnerLinks(s)).toEqual(['manzoma.sa', 'sunkvalue.com']);
    expect(s).toContain('>شريك إدارة المشروعات للقادة</span>');
    expect(s).toMatch(/>شريك <bdi[^>]*>Milestone Impact<\/bdi><\/span>\s*<h3[^>]*>القيمة الغارقة</);
  });
  it('وصف الصفحة لمحركات البحث يسمي شريكها نفسه', () => {
    const d = (f) => read(f).match(/name="description" content="([^"]*)"/)[1];
    expect(d('index.html')).toMatch(/بالشراكة مع القيمة الغارقة\.$/);
    expect(d(PRODUCT)).toMatch(/بالشراكة مع منظومة\.$/);
  });
});
