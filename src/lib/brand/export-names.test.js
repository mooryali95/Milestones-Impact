import { describe, expect, it } from 'vitest';
import { pdfFileName } from './capstone.js';
import { pendingReport } from './institutional.js';
import { bookCover, bookFileName, summaryRows } from './cohort-export.js';
import { documentHtml } from './doc.js';
import { DOC_BOOK_AR, DOC_PREP_AR } from '../../../supabase/functions/leaders-api/labels.js';

describe('أسماء ملفات التصدير بتوقيت الرياض', () => {
  it('pdfFileName يأخذ يوم الرياض ولا يقع على الرمز الداخلي حين لا اسم', () => {
    const n = pdfFileName({ ref: 'MI-CP-AB12' }, 'working', new Date('2026-11-25T22:30:00Z'));
    expect(n).toBe('ملف-عمل-المبادرة-المبادرة-2026-11-26-AB12');
  });
  it('كتاب الدفعة: اسم لاتيني بالتاريخ والمجلد والجزء (Chromium يسقط غير اللاتيني)', () => {
    expect(bookFileName('دفعة 1', new Date('2026-11-25T22:30:00Z'), { n: 2, of: 3 }, { n: 1, of: 2 }))
      .toBe('Milestone-Impact_Cohort-Initiatives_2026-11-26_vol-2_part-1');
    const { meta } = bookCover({ cohort: { name: 'الأولى' }, rows: [], date: 'x', now: new Date('2026-01-01T10:00:00Z') });
    expect(meta.pdfName).toBe('Milestone-Impact_Cohort-Initiatives_2026-01-01');
    expect(meta.noPageNo).toBe(true);
  });
  it('المتعذر يُعرف بمفتاح لا بنصه', () => {
    const rows = summaryRows([{ participant_id: 'a' }, { participant_id: 'b' }], { a: { error: 'x' } });
    expect(rows[0]).toMatchObject({ failed: true, status: DOC_BOOK_AR.failed });
    expect(rows[1].failed).toBe(false);
  });
});

describe('صفحة «قيد الإعداد» للجهة', () => {
  const doc = { meta: { initiative: 'مبادرة س', ref: 'MI-CP-9', generated_at: '2026-11-25T22:30:00Z', participant: { name: 'أ' } } };
  it('غلاف عربي واسم ملف بالحالة والتاريخ', () => {
    const { meta } = pendingReport(doc);
    expect(meta.refLabel).toBeTruthy();
    expect(meta.kindLabel).not.toMatch(/[A-Za-z]/);
    expect(meta.pdfName).toContain(DOC_PREP_AR.tag);
    expect(meta.pdfName).toContain('2026-11-26');
    expect(meta.rows.some(([k]) => k === DOC_PREP_AR.date)).toBe(true);
  });
  it('بلا رقم: لا سطر مرجع ولا «MI-CP»', () => {
    const { meta, body } = pendingReport({ meta: { initiative: 'س' } });
    expect(meta.noRef).toBe(true);
    expect(documentHtml(meta, body)).not.toContain('MI-CP');
  });
});

describe('ترقيم الصفحات', () => {
  it('noPageNo يحذف ترقيم الوثيقة داخل الكتاب', () => {
    const base = { title: 'ت', rows: [], pageAr: true };
    expect(documentHtml(base, '')).toContain('counter(pages)');
    expect(documentHtml({ ...base, noPageNo: true }, '')).not.toContain('counter(pages)');
  });
  it('الوسم العربي بخط عربي', () => {
    expect(documentHtml({ title: 'ت', rows: [], eyebrow: 'برنامج القادة' }, '')).toContain('class="eyebrow ar"');
  });
});
