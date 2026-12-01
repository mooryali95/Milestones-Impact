// التصدير الموحد (قرار المالك 2026-11-30): النطاق والصلاحية وأسماء الملفات، وطبقة الصيغة، وWord من الوثيقة نفسها
import { describe, expect, it } from 'vitest';
import { allowedFormats, bundleFileName, downloadName, canUseFormat, docOptionsFor, exportFileName, resolveScope, splitEligible, uniqueNames } from '../../../supabase/functions/leaders-api/export-plan.js';
import { cardBody, docxBytes, htmlBlocks, metaFor, runExport } from './unified-export.js';
import { DOC_OWNER_FOOTER_AR, DOC_SEND_WATERMARK_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { flipPlan } from '../../../shared/ui/keep-in-view.js';

describe('الصلاحية', () => {
  it('نسخة المالك وWord للمدير ذي الكتابة والمالك وحدهما', () => {
    expect(allowedFormats({ kind: 'admin', role: 'admin' })).toEqual(['approved', 'preview', 'owner', 'word', 'excel']);
    expect(allowedFormats({ kind: 'admin', role: 'viewer' })).toEqual(['approved', 'preview', 'excel']);
    expect(canUseFormat({ kind: 'admin', role: 'viewer', owner: true }, 'owner')).toBe(true);
    expect(canUseFormat({ kind: 'coordinator', orgId: 'o1' }, 'word')).toBe(false);
  });
});

describe('النطاق', () => {
  it('المنسق جهته وحدها، وطلب جهة أخرى مرفوض', () => {
    const c = { kind: 'coordinator', orgId: 'o1' };
    expect(resolveScope(c, { scope: 'organization' })).toEqual({ scope: 'organization', id: 'o1', orgId: 'o1' });
    expect(resolveScope(c, { scope: 'organization', organization_id: 'o2' })).toEqual({ error: 'forbidden' });
    expect(resolveScope(c, { scope: 'cohort', cohort_id: 'k1' })).toEqual({ scope: 'cohort', id: 'k1', orgId: 'o1' });
    expect(resolveScope({ kind: 'coordinator' }, { scope: 'cohort', cohort_id: 'k1' })).toEqual({ error: 'forbidden' });
    expect(resolveScope({ kind: 'admin' }, { scope: 'organization', organization_id: 'o2' })).toEqual({ scope: 'organization', id: 'o2', orgId: 'o2' });
    expect(resolveScope({ kind: 'admin' }, { scope: 'initiative' })).toEqual({ error: 'missing' });
  });
  it('المعتمدة برمز التحقق تستثني غير المعتمدة بالاسم', () => {
    const rows = [{ participant_id: 'a', full_name: 'أ', doc_status: 'approved' }, { participant_id: 'b', full_name: 'ب', doc_status: 'preview' }];
    expect(splitEligible(rows, 'approved')).toEqual({ ok: [rows[0]], skipped: [{ participant_id: 'b', full_name: 'ب', reason: 'not_approved' }] });
    expect(splitEligible(rows, 'preview').ok).toHaveLength(2);
  });
  it('الخيارات: رمز التحقق للمعتمدة وحدها، والمنسق بلا ملاحق', () => {
    expect(docOptionsFor({ content: 'annexes', annexes: ['decision', 'x'], format: 'approved' })).toEqual({ decision: true, annex: false, appendix: false, qr: true });
    expect(docOptionsFor({ content: 'annexes', annexes: ['annex'], format: 'owner', who: { kind: 'coordinator' } })).toEqual({ decision: false, annex: false, appendix: false, qr: false });
  });
});

describe('أسماء الملفات', () => {
  it('منتظمة بلا رموز ممنوعة، وبامتداد الصيغة', () => {
    expect(exportFileName({ frame: 'دفعة/نوفمبر', ref: 'MI-CP-1', name: 'سارة', format: 'word' })).toBe('دفعة نوفمبر_MI-CP-1_سارة_قابل للتحرير.docx');
    expect(exportFileName({ frame: '', ref: '', name: 'أحمد', format: 'approved', content: 'card' })).toMatch(/^أحمد_.+_بطاقة\.pdf$/);
    expect(bundleFileName({ format: 'owner', date: '2026-11-30' })).toBe('Milestone-Impact_Initiatives_Owner-Copy_2026-11-30.zip');
    expect(downloadName({ ref: 'MI-CP 7/أ', format: 'word', content: 'card' })).toBe('Milestone-Impact_MI-CP-7_Editable_Card.docx');
    expect(uniqueNames(['a.pdf', 'a.pdf', 'a.pdf'])).toEqual(['a.pdf', 'a (2).pdf', 'a (3).pdf']);
  });
});

describe('طبقة الصيغة', () => {
  it('للاطلاع بعلامة، ونسخة المالك نظيفة بتذييل الاستخدام الداخلي', () => {
    expect(metaFor({ id: 'X' }, 'preview').watermark).toBe(DOC_SEND_WATERMARK_AR);
    const o = metaFor({ id: 'X', stamp: 's', watermark: 'w', live: true, coverStamp: true }, 'owner');
    expect(o).toMatchObject({ stamp: null, watermark: null, live: false, coverStamp: false, statusLine: DOC_OWNER_FOOTER_AR });
    expect(metaFor({ id: 'X' }, 'approved')).toEqual({ id: 'X' });
  });
  it('البطاقة بلا بيانات تواصل ومهربة', () => {
    const h = cardBody({ initiative: '<b>م</b>', full_name: 'سارة', email: 's@x' }, { meta: { ref: 'R1' } });
    expect(h).toContain('&lt;b&gt;');
    expect(h).not.toContain('s@x');
  });
});

describe('Word', () => {
  it('كتل من HTML الوثيقة: عناوين وفقرات وقوائم وجداول، بلا أنماط', () => {
    const b = htmlBlocks('<style>.x{}</style><section><h2>الفصل</h2><p>نص  أول</p><ul><li>بند</li></ul><table><tr><th>أ</th><td>1</td></tr></table></section>');
    expect(b).toEqual([
      { type: 'heading', level: 2, text: 'الفصل' }, { type: 'para', text: 'نص أول' }, { type: 'para', text: 'بند', bullet: true },
      { type: 'table', rows: [[{ text: 'أ', head: true }, { text: '1', head: false }]] },
    ]);
  });
  it('ملف docx صالح (ZIP) بنص عربي RTL', async () => {
    const bytes = await docxBytes({ title: 'وثيقة', statusLine: DOC_OWNER_FOOTER_AR }, '<h1>عنوان</h1><p>فقرة</p><table><tr><td>خلية</td></tr></table>');
    expect([bytes[0], bytes[1]]).toEqual([0x50, 0x4b]);
    const { unzipSync, strFromU8 } = await import('fflate');
    const xml = strFromU8(unzipSync(bytes)['word/document.xml']);
    expect(xml).toContain('فقرة');
    expect(xml).toContain('<w:bidi');
    expect(xml).toContain('<w:rtl');
  });
  it('مبادرة واحدة ملف واحد، وأكثر ZIP واحد بملف بيان، والمتعذر بالاسم', async () => {
    const saved = [];
    const save = (bytes, name) => { saved.push({ bytes, name }); return name; };
    const doc = { meta: { ref: 'R', status: 'approved' }, sections: [] };
    const rows = [{ participant_id: 'a', full_name: 'أ', doc_status: 'approved' }, { participant_id: 'b', full_name: 'ب', doc_status: 'approved' }];
    const fetchDoc = async (r) => (r.participant_id === 'b' ? { success: false, message: 'لا' } : { success: true, doc });
    const one = await runExport({ rows: rows.slice(0, 1), fetchDoc, format: 'word', content: 'card', options: {}, frame: 'ج', save });
    expect(one.saved).toBe('Milestone-Impact_R-V1_Editable_Card.docx');
    const many = await runExport({ rows: [rows[0], rows[0], rows[1]], fetchDoc, format: 'word', content: 'card', options: {}, frame: 'ج', date: '2026-11-30', save });
    expect(many.saved).toBe('Milestone-Impact_Initiatives_Editable_2026-11-30.zip');
    expect(many.failed.map((f) => f.full_name)).toEqual(['ب']);
    const { unzipSync } = await import('fflate');
    expect(Object.keys(unzipSync(saved[1].bytes)).sort()).toEqual(['بيان.csv', 'ج_R-V1_أ_قابل للتحرير_بطاقة (2).docx', 'ج_R-V1_أ_قابل للتحرير_بطاقة.docx'].sort());
  });
});

describe('القائمة داخل الشاشة', () => {
  it('تنقلب فوق زرها عند الحافة السفلية، وإلا تقيد ارتفاعها', () => {
    expect(flipPlan({ top: 100, bottom: 300 }, 90, 800)).toEqual({ up: false, max: null });
    expect(flipPlan({ top: 700, bottom: 900 }, 690, 800)).toEqual({ up: true, max: null });
    expect(flipPlan({ top: 150, bottom: 950 }, 140, 800)).toEqual({ up: false, max: 642 });
  });
});
