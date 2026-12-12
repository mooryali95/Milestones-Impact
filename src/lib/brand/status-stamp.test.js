// تصور الوثائق 2026-11-29 (باعتماد المالك): الحالة بثلاث طبقات من مصدر واحد في labels.js، في مساري التوليد معًا
// (doc.js لمولّد الخادم، وpdf.js في المتصفح)، والتصدير الجماعي بأسماء منتظمة وملف بيان بلا تواصل وشارة الحالة في الفهرس
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { unzipSync, strFromU8 } from 'fflate';
import { EXPORT_PRESETS, exportSummary, finalDocument } from './institutional.js';
import { documentHtml, SEND_WATERMARK, watermarkOf } from './doc.js';
import { bookCover, manifestCsv, regularFileName, STAMP_VERSION, summaryRows, zipParts } from './cohort-export.js';
import { DOC_SEND_STAMP_AR, DOC_SEND_WATERMARK_AR, DOC_STAMP_INK, DOC_APPROVED_AR, DOC_BOOK_MIXED_AR, docStatusLineAr } from '../../../supabase/functions/leaders-api/labels.js';

const FULL = JSON.parse(readFileSync('e2e/initiative-doc-fixture.json', 'utf8'));
const draft = () => { const d = structuredClone(FULL); d.meta.status = 'draft'; return d; };
const approved = () => { const d = structuredClone(FULL); d.meta.status = 'approved'; d.meta.approved_at = '2026-11-20T08:00:00Z'; return d; };

describe('الختم بثلاث طبقات', () => {
  it('المصدر الواحد: لون الهوية الداكن لا الذهبي، و«للاطلاع» وحدها للعلامة', () => {
    expect(DOC_STAMP_INK).toBe('#0B272F');
    expect(SEND_WATERMARK).toMatchObject({ text: DOC_SEND_WATERMARK_AR, angle: 30, color: DOC_STAMP_INK, opacity: 0.06, cover: false });
    expect(SEND_WATERMARK.size).toBeGreaterThanOrEqual(90);
    expect(SEND_WATERMARK.size).toBeLessThanOrEqual(110);
  });
  // قرار المالك 2026-12-12: لا علامة مائية في أي وثيقة؛ الحالة في ختم الغلاف وسطر التذييل وحدهما
  it('نسخة الإرسال غير المعتمدة: ختم أعلى الغلاف، وسطر حالة في كل صفحة، بلا علامة مائية', () => {
    const out = finalDocument(draft(), EXPORT_PRESETS.send);
    expect(out.meta.live).not.toBe(true);
    expect(out.meta.coverStamp).toBe(true);
    expect(out.meta.watermark).toBe(DOC_SEND_WATERMARK_AR);
    expect(out.meta.statusLine).toBe(docStatusLineAr('send', out.meta.id));
    expect(watermarkOf(out.meta)).toBeNull();
    const h = documentHtml(out.meta, out.body, { print: true });
    expect(h).toContain(`<span class="stamp ink" role="note">${DOC_SEND_STAMP_AR}<small>`);
    expect(h).toContain(`@bottom-center { content: "${out.meta.statusLine}"`);
    expect(h).not.toContain('<div class="wm"');
    // الختم بحبر الهوية: حد 0.5pt وإطار داخلي 0.25pt
    expect(h).toMatch(new RegExp(`\\.mast > \\.stamp\\.ink \\{[^}]*color: ${DOC_STAMP_INK};[^}]*border: 0\\.5pt solid rgba\\(11,39,47,\\.75\\); outline: 0\\.25pt solid`));
    expect(documentHtml(out.meta, out.body, { pdf: true })).not.toContain('<div class="wm"');
  });
  it('المعتمدة: سطر «معتمدة · رقمها» بلا علامة ولا ختم للاطلاع', () => {
    const out = finalDocument(approved(), EXPORT_PRESETS.send);
    expect(out.meta.statusLine).toBe(`${DOC_APPROVED_AR} · ${out.meta.id}`);
    expect(out.meta.watermark).toBeUndefined();
    expect(watermarkOf(out.meta)).toBe(null);
    expect(documentHtml(out.meta, out.body)).not.toContain('stamp ink');
  });
  it('الكاملة الحية تبقي ترويستها «مسودة للمراجعة» بلا علامة مائية', () => {
    const out = finalDocument(draft(), EXPORT_PRESETS.full);
    expect(watermarkOf(out.meta)).toBeNull();
    const h = documentHtml(out.meta, out.body, { print: true });
    expect(h).not.toContain('<div class="wm"');
    expect(h).toMatch(/@top-center \{ content: "[^"]*مسودة للمراجعة/);
  });
  it('نص النافذة يطابق ما يُطبع', () => {
    // بلا علامة مائية منذ مقاس التسليم (قرار المالك 2026-12-12): الختم على الغلاف وفي التذييل وحدهما
    expect(exportSummary(EXPORT_PRESETS.send)).toContain('على الغلاف وفي تذييل كل صفحة');
    expect(exportSummary(EXPORT_PRESETS.send)).not.toContain('علامة');
  });
});

describe('التصدير الجماعي', () => {
  it('شارة الحالة في الملخص والفهرس، ورمز التحقق للمعتمدة وحدها، وغلاف الكتاب المختلط', () => {
    const rows = summaryRows([{ participant_id: 'a', full_name: 'أ', initiative: 'م1', doc_status: 'approved' }, { participant_id: 'b', full_name: 'ب', initiative: 'م2', doc_status: 'preview' }],
      { a: { fingerprint: 'F1', start: 3 }, b: { fingerprint: 'F2', start: 9 } });
    expect(rows.map((r) => [r.status, r.code])).toEqual([['معتمدة', 'F1'], ['للاطلاع', '']]);
    const c = bookCover({ cohort: { name: 'د' }, rows, date: 'ت' });
    expect(c.meta.stamp).toBe(DOC_BOOK_MIXED_AR);
    const toc = c.body.slice(c.body.lastIndexOf('الفهرس'));
    expect(toc).toContain('للاطلاع');
    expect(bookCover({ cohort: { name: 'د' }, rows: rows.slice(0, 1), date: 'ت' }).meta.stamp).toBeUndefined();
  });
  it('الأسماء المنتظمة، وملف البيان بلا تواصل وبحماية من حقن الصيغ', () => {
    expect(regularFileName({ cohort: 'دفعة/1', ref: 'MI-CP-7', name: 'سارة_علي', status: 'preview' })).toBe('دفعة 1_MI-CP-7_سارة علي_للاطلاع.pdf');
    const csv = manifestCsv([{ file: 'f.pdf', full_name: '=HYPERLINK("x")', organization: 'هيئة', initiative: 'م', status: 'معتمدة', date: '1' }]);
    expect(csv.startsWith('﻿الملف,المشارك,الجهة,المبادرة,الحالة,التاريخ')).toBe(true);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).not.toMatch(/@|بريد|هاتف/);
    const z = unzipSync(zipParts([{ file: 'a.pdf', bytes: new Uint8Array([1]) }, { file: 'a.pdf', bytes: new Uint8Array([2]) }], { manifest: csv }));
    expect(Object.keys(z)).toEqual(['a.pdf', 'a (2).pdf', 'بيان.csv']);
    expect([...z['بيان.csv'].slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(strFromU8(z['بيان.csv'])).toBe(csv.slice(1));
  });
  it('نسخة تصميم الختم معرّفة لمفتاح التخزين المؤقت', () => { expect(STAMP_VERSION).toMatch(/^stamp-/); });
});
