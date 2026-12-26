import { describe, expect, it, vi } from 'vitest';
import { bookFaces, bookFileHtml, bookFileName, makeBookFile, pdfPages } from './book-file.js';
import { destPages, fillPages, wantsPages } from '../../../workers/pdf-render/toc.js';
import { allowedRequest } from '../../../workers/pdf-render/policy.js';

const PARTS = [{ key: 'milestone', title: 'إدارة المشروعات' }, { key: 'impact', title: 'تحويل المشروع إلى أثر' }, { key: 'leadership', title: 'تمكين القائد' }];
const book = {
  ref: 'MI-BK-20261224-ABCDE', issued_at: '2026-12-24T09:00:00Z', name: 'سارة <الأحمد>', email: 's@example.com',
  chapters: [
    { id: 'bf397d30-9143-47b4-9d76-e324f785d11a', dimension: 'milestone', title: 'مدخل', md: '## قسم\nنص **مهم** ← بعده\n\n> أولى\n\n> الخلاصة', reflection: 'ماذا ستغيّر؟' },
    { id: 'x2222222-0000', dimension: 'impact', title: 'الأثر', md: 'نص الأثر', reflection: '' },
  ],
  tools: [{ dimension: 'impact', title: 'سجل المنافع', summary: 'ملخص', when: 'قبل البدء', steps: '1. اجمع\n2. رتّب', source: 'مرجع' }],
  tool_pages: [{ id: 't', dimension: 'impact', title: 'خريطة', md: '## ما هي؟\nنص الأداة' }],
};

describe('ملف كتاب القائد', () => {
  it.each(['phone', 'print'])('نسخة %s تحمل محتوى الكتاب كله: الأبواب والتأمل والعدّة وملحق الأدوات والاسم ورقم النسخة والترخيص', (edition) => {
    const h = bookFileHtml(book, PARTS, { edition });
    for (const t of ['مدخل', '<b>مهم</b>', 'الخلاصة', 'ماذا ستغيّر؟', 'نص الأثر', 'سجل المنافع', 'قبل البدء', 'رتّب', 'مرجع', 'نص الأداة', 'MI-BK-20261224-ABCDE', 'مرخص لصاحب النسخة', 'سارة &lt;الأحمد&gt;']) expect(h).toContain(t);
    expect(h).not.toContain('<الأحمد>');
    expect(h.startsWith('<!doctype html>')).toBe(true);
    // كل سطر في الفهرس يصل إلى مرساة موجودة، ويُطلب له رقم
    const links = [...h.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
    expect(links).toHaveLength(4);
    for (const id of links) { expect(h).toContain(` id="${id}"`); expect(h).toContain(`data-page-of="${id}"`); }
  });
  it('جزء واحد: أبوابه وأدواته وحدها، وترقيم الجزء كما في الكتاب', () => {
    const h = bookFileHtml(book, PARTS, { only: 'impact' });
    expect(h).toContain('نص الأثر');
    expect(h).toContain('الجزء الثاني');
    expect(h).not.toContain('مدخل');
    expect(bookFileName(book, PARTS, { only: 'impact' })).toContain('تحويل المشروع إلى أثر');
    expect(bookFileHtml(book, PARTS, { only: 'milestone' })).not.toContain('id="x-kit"');
  });
  it('الاسم لا يخرج من نص التذييل في CSS', () => {
    expect(bookFileHtml({ ...book, name: '"; } </style><script>' }, PARTS)).not.toContain('<script>');
  });
  it('لا أصل من خارج التطبيق: ما يطلبه الملف يسمح به المولّد', () => {
    const h = bookFileHtml(book, PARTS, { base: 'https://leaders.milestone-impact.org/' });
    const urls = [...h.matchAll(/url\('?([^')]+)'?\)/g)].map((m) => new URL(m[1], 'https://leaders.milestone-impact.org/').href);
    expect(urls.length).toBeGreaterThan(2);
    for (const u of urls) expect(allowedRequest(u, ['https://leaders.milestone-impact.org'])).toBe(true);
  });
  it('خط لم يصل يوقف الملف، فلا يخرج كتاب بخط بديل بصمت', async () => {
    await expect(bookFaces(async (p) => { if (/Amiri-700/.test(p)) throw new Error('asset 404'); return 'data:x'; })).rejects.toThrow('404');
    expect((await bookFaces(async () => 'data:x')).match(/@font-face/g)).toHaveLength(6);
  });
  it('makeBookFile: بلا مولّد أو برفضه خطأ مسمّى، وبالنجاح ملف بعدد صفحاته', async () => {
    const run = (server) => makeBookFile(book, PARTS, { edition: 'phone', server, get: async () => 'data:x', origin: 'https://a.test' });
    await expect(run(null)).rejects.toMatchObject({ code: 'unconfigured' });
    const f = vi.spyOn(globalThis, 'fetch');
    f.mockResolvedValueOnce(new Response('{"code":"limit"}', { status: 429, headers: { 'content-type': 'application/json' } }));
    await expect(run({ url: 'https://pdf.test', ticket: 't' })).rejects.toMatchObject({ code: 'limit' });
    f.mockResolvedValueOnce(new Response('%PDF-1.4\n<</Type /Pages\n/Count 8 >>\n<</Type /Pages\n/Count 101 >>', { headers: { 'content-type': 'application/pdf' } }));
    const out = await run({ url: 'https://pdf.test', ticket: 't' });
    expect([out.pages, out.name]).toEqual([101, 'كتاب القائد، سارة <الأحمد>']);
    f.mockRestore();
    expect(pdfPages(new TextEncoder().encode('لا شيء'))).toBe(null);
  });
});

describe('أرقام صفحات الفهرس في المولّد', () => {
  const pdf = new TextEncoder().encode('%PDF\n9 0 obj\n<</Type /Pages\n/Count 3\n/Kids [7 0 R 8 0 R]>>\nendobj\n7 0 obj\n<</Type /Pages\n/Count 2\n/Kids [1 0 R 2 0 R]>>\nendobj\n8 0 obj\n<</Type /Pages\n/Count 1\n/Kids [3 0 R]>>\nendobj\n5 0 obj\n<</c-a [2 0 R /XYZ 0 1 0]\n/c-b [3 0 R /XYZ 0 1 0]>>\nendobj\n6 0 obj\n<</Type /Catalog\n/Pages 9 0 R\n/Dests 5 0 R>>\nendobj');
  it('تُقرأ من ملف Chromium وتُكتب في مواضعها وحدها', () => {
    expect(destPages(pdf)).toEqual({ 'c-a': 2, 'c-b': 3 });
    expect(fillPages('<u data-page-of="c-a"></u><u data-page-of="c-z"></u><u>س</u>', destPages(pdf))).toBe('<u data-page-of="c-a">2</u><u data-page-of="c-z"></u><u>س</u>');
  });
  it('وثيقة بلا علامة لا تُطبع مرتين، وملف لا يُقرأ يبقى فهرسه بلا أرقام', () => {
    expect(wantsPages('<p>وثيقة</p>')).toBe(false);
    expect(wantsPages(bookFileHtml(book, PARTS))).toBe(true);
    expect(destPages(new TextEncoder().encode('x'))).toEqual({});
  });
});
