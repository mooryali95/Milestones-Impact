// إصلاحات فحص التصدير (2026-12-15): الشهادة والتقارير والكتيب، تسميات من labels.js وأسماء ملفات بيوم الرياض
import { describe, expect, it } from 'vitest';
import { certificateHtml, fileName } from './certificate.js';
import { analysisReport, impactReport, orgReport, planReport, reportFileName } from './reports.js';
import { bookHtml } from './book.js';
import { BOOK_COUNT_AR, CERT_KIND_AR, certKindAr, daysAr, REPORT_AR } from '../../../supabase/functions/leaders-api/labels.js';

describe('الشهادة', () => {
  const c = { kind: 'completion_success', serial: 'MI-1', name_ar: 'سارة', name_en: '', program_ar: 'برنامج القادة', program_en: '', issued_at: '2026-10-23T22:30:00Z', signatories: [], verify_url: 'https://x/v/1' };
  it('اسم الملف بالنوع واليوم بتوقيت الرياض', () => {
    expect(fileName(c)).toBe('شهادة إتمام بنجاح - سارة - 2026-10-24 - MI-1');
    expect(fileName({ ...c, kind: 'participation' })).toContain(CERT_KIND_AR.participation);
  });
  it('النوع من labels.js، وسطرا الإنجليزية يُخفيان بلا قيمة', () => {
    expect(certKindAr('completion_success')).toBe(CERT_KIND_AR.completion_success);
    const h = certificateHtml(c, '<svg></svg>');
    expect(h).not.toContain('In recognition of completing the');
    expect(h).not.toContain('class="name-en"');
    expect(certificateHtml({ ...c, program_en: 'Leaders Program' }, '')).toContain('In recognition of completing the Leaders Program');
  });
});

describe('تقارير المصفوفة والجهة', () => {
  it('reportFileName بيوم الرياض', () => {
    expect(reportFileName('خطة', 'عمر', new Date('2026-11-25T22:30:00Z'))).toBe('خطة-عمر-2026-11-26');
  });
  it('الخطة: بلا جوال ولا بريد، وترقيم عربي واسم ملف وعدد العمليات من المصدر', () => {
    const { meta, body } = planReport({ name: '', phone: '0500', email: 'a@b.c' }, [{ name: 'ع', track: 'م', weight: undefined, confirmed: false }], 12);
    expect(JSON.stringify(meta.rows)).not.toMatch(/0500|a@b\.c/);
    expect(meta.pageAr).toBe(true);
    expect(meta.kindLabel).toBe(REPORT_AR.plan);
    expect(meta.pdfName).toMatch(new RegExp(`^${REPORT_AR.planFile}-\\d{4}-\\d{2}-\\d{2}$`));
    expect(meta.subtitle).toBe('مصفوفة التأثير');
    expect(body).toContain('من 12 عملية');
    expect(body).not.toContain('undefined');
  });
  it('التحليلي: اسم ملف وترقيم عربي', () => {
    const { meta } = analysisReport({ name: 'ع' }, { pattern: { nameAr: 'x', desc: 'y' }, totalBooked: 1, totalProcesses: 2, trackCoverage: { covered: 1, total: 2 }, phaseCoverage: { covered: 1, total: 2 }, furthestPhase: 1, readinessAr: 'م', weightBalance: { pct: 50 }, trackDist: [], timeline: [], depGaps: [], recommendations: [] });
    expect(meta.pageAr).toBe(true);
    expect(meta.pdfName.startsWith(`${REPORT_AR.analysisFile}-ع-`)).toBe(true);
  });
  it('تقرير الجهة لا يعرض المفتاح الداخلي للمسار ولا الحالة الخام', () => {
    const { body } = orgReport({ org: { name: 'ج' }, participants: [{ full_name: 'أ', track: 'M1I1L2', status: 'weird_key' }], by_track: { M1I1L2: 1 }, by_via: { zzz: 1 } });
    expect(body).not.toContain('M1I1L2');
    expect(body).not.toContain('weird_key');
    expect(body).not.toContain('zzz');
    expect(body).toContain(REPORT_AR.trackUnnamed);
  });
  it('تقرير الأثر يفرّق بين تعذر المنافع وغيابها', () => {
    const r = { counts: {}, cohort: {} };
    expect(impactReport(r, { outcomes: { error: true } }).body).toContain(REPORT_AR.outcomesFailed);
    expect(impactReport(r, { outcomes: null }).body).not.toContain(REPORT_AR.outcomesFailed);
  });
  it('daysAr بتمييز العدد', () => {
    expect([1, 2, 5, 14].map(daysAr)).toEqual(['يوم واحد', 'يومان', '5 أيام', '14 يومًا']);
  });
});

describe('كتاب القائد', () => {
  const parts = [{ key: 'milestone', roman: 'I', label: 'الجزء الأول', title: 'المعالم', short: 'م' }];
  const book = { ref: 'MI-BK-1', issued_at: '2026-12-14T22:00:00Z', name: "O'Neil & A", code: 'M1', chapters: [{ dimension: 'milestone', title: 'ب', md: 'نص' }], tools: [] };
  it('سلاسل CSS بلا كيانات HTML، والعنوان بلا اسم وبيوم الرياض، وعدّ عربي', () => {
    const h = bookHtml(book, parts);
    const style = h.slice(h.indexOf('@page'), h.indexOf('</style>'));
    expect(style).toContain("مرخصة لـ O'Neil & A");
    expect(style).not.toMatch(/&#39;|&amp;/);
    expect(h).toMatch(/<title>كتاب القائد · 2026-12-15<\/title>/);
    expect(h).toContain(BOOK_COUNT_AR.chapters(1));
    expect(h).not.toContain('1 أبواب');
  });
});
