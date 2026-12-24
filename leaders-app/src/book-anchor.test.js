// @vitest-environment jsdom
// موضع المقطع في الباب (book-anchor.js): يعود إلى مكانه بعد تعديل ما حوله، والمكرر يُميَّز بجواره، والوسم لا يغيّر النص، والمعدَّل لا يُلصق بغيره
import { describe, expect, it } from 'vitest';
import { anchorOf, blockAt, blocksOf, findAnchor, unwrap, wordsOf, wrap } from './book-anchor.js';
import { byChapter, findNotes, kindCounts, noteItems } from './book-notes.js';
import { notesDocument } from './notes-file.js';

const page = (html) => { const el = document.createElement('div'); el.innerHTML = html; return el; };
const BASE = '<h3>الأول</h3><p>المعلم <strong>نقطة قرار</strong> لا تاريخ.</p><ul><li>قرار أول ثم قرار ثانٍ</li></ul><h3>الثاني</h3><p>نص القسم الثاني من هذا الباب.</p>';
const KEYS = ['الأول', 'الثاني'];
const put = (el, a, id = 'm1') => { const h = findAnchor(blocksOf(el, KEYS), a); return h ? wrap(h.block.el, h.from, h.to, 'bn', id).map((s) => s.textContent).join('') : null; };

describe('موضع المقطع', () => {
  it('الفقرات بأقسامها، والمقطع عبر وسم داخلي يُلفّ كاملًا ثم يعود النص كما كان', () => {
    const el = page(BASE), blocks = blocksOf(el, KEYS);
    expect(blocks.map((b) => b.section)).toEqual(['الأول', 'الأول', 'الثاني']);
    expect(blockAt(blocks, el.querySelector('strong')).text).toBe('المعلم نقطة قرار لا تاريخ.');
    const w = wordsOf(blocks[0].text);
    const a = anchorOf(blocks[0], w[0][0], w[1][1]);
    expect(a.quote).toBe('المعلم نقطة');
    expect(put(el, a)).toBe('المعلم نقطة');
    expect(el.querySelectorAll('.bn').length).toBe(2);
    unwrap(el, '.bn');
    expect(el.innerHTML).toBe(BASE);
  });
  it('الكلمة المكررة في فقرتها تعود إلى موضعها هي لا إلى أول ظهور', () => {
    const el = page(BASE), b = blocksOf(el, KEYS)[1];
    const from = b.text.lastIndexOf('قرار');
    const h = findAnchor(blocksOf(el, KEYS), anchorOf(b, from, from + 4));
    expect(h.from).toBe(from);
  });
  it('إضافة فقرة قبله أو تعديل فقرته لا يفقده، وحذف نصه يفقده بدل أن يلصقه بغيره', () => {
    const a = anchorOf(blocksOf(page(BASE), KEYS)[2]);
    expect(put(page(BASE.replace('<h3>الأول</h3>', '<h3>الأول</h3><p>فقرة جديدة.</p>')), a)).toBe(a.quote);
    expect(put(page(BASE.replace('نص القسم', 'مقدمة. نص القسم')), a)).toBe(a.quote);
    expect(put(page(BASE.replace('نص القسم الثاني من هذا الباب.', 'كُتب من جديد.')), a)).toBe(null);
    // القصير لا يُلحق بفقرة أخرى فيها الكلمة نفسها
    const s = { ...anchorOf(blocksOf(page(BASE), KEYS)[1], 0, 4), hash: 'zzz' };
    expect(findAnchor(blocksOf(page(BASE), KEYS), s)).toBe(null);
  });
  it('الفقرة الأطول من الحد تُقص عند كلمة', () => {
    const el = page(`<p>${'كلمة '.repeat(200)}</p>`);
    const a = anchorOf(blocksOf(el)[0]);
    expect(a.quote.length).toBeLessThanOrEqual(600);
    expect(a.quote.endsWith('كلمة')).toBe(true);
  });
});

describe('«ملاحظاتي»', () => {
  const at = '2026-12-20T10:00:00Z', base = { chapter: 'c2', chapter_title: 'الباب الثاني', section: '', hash: 'h', prefix: '', suffix: '', at };
  const items = noteItems({
    marks: [{ ...base, id: 'm', quote: 'مقطع مميز', note: '' }, { ...base, id: 'n', chapter: 'c1', chapter_title: 'الباب الأول', quote: 'مقطع بملاحظة', note: 'أجرّبه <غدًا>' }],
    questions: [{ ...base, id: 'q', quote: 'مقطع السؤال', state: 'answered', since: at, thread: [{ id: 'q', at, staff: false, by: '', text: 'كيف أبدأ؟' }, { id: 'r', at, staff: true, by: 'نورة', text: 'ابدأ بالقرار' }] }],
  });
  const chapters = [{ id: 'c1', title: 'الباب الأول' }, { id: 'c2', title: 'الباب الثاني' }];
  it('الأنواع بأعدادها، والأبواب بترتيب الكتاب، والبحث في الملاحظة والسؤال والرد', () => {
    expect(kindCounts(items)).toMatchObject({ mark: 1, note: 1, ask: 1 });
    expect(byChapter(items, chapters).map((g) => g.title)).toEqual(['الباب الأول', 'الباب الثاني']);
    expect(findNotes(items, 'القرار').map((x) => x.id)).toEqual(['q']);
    expect(findNotes(items, 'اجربه').map((x) => x.id)).toEqual(['n']);
  });
  it('الملف: كل ما كتبه وجواب خبيره، ونصه مهرَّب', () => {
    const { meta, body } = notesDocument(items, chapters, 'سارة');
    expect(meta.pdfName).toContain('سارة');
    for (const t of ['مقطع مميز', 'أجرّبه &lt;غدًا&gt;', 'كيف أبدأ؟', 'ابدأ بالقرار', 'نورة']) expect(body).toContain(t);
    expect(body).not.toContain('<غدًا>');
  });
});
