// التصدير الموحد (قرار المالك 2026-11-30): النطاق والصلاحية وأسماء الملفات، وطبقة الصيغة، وWord من الوثيقة نفسها
import { describe, expect, it } from 'vitest';
import { allowedFormats, bundleFileName, downloadName, canUseFormat, docOptionsFor, docExportGuard, exportCountAr, exportFileName, resolveScope, skipGroups, splitEligible, uniqueNames } from '../../../supabase/functions/leaders-api/export-plan.js';
import { documentHtml } from './doc.js';
import { cardBody, docxBytes, htmlBlocks, metaFor, runExport } from './unified-export.js';
import { DOC_OWNER_FOOTER_AR, DOC_CLEAN_LINE_AR, DOC_SEND_WATERMARK_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { flipPlan } from '../../../shared/ui/keep-in-view.js';

describe('الصلاحية', () => {
  it('نسخة المالك وWord للمدير ذي الكتابة والمالك وحدهما', () => {
    expect(allowedFormats({ kind: 'admin', role: 'admin' })).toEqual(['approved', 'preview', 'owner', 'bare', 'word', 'excel']);
    expect(allowedFormats({ kind: 'admin', role: 'viewer' })).toEqual(['approved', 'preview', 'excel']);
    expect(canUseFormat({ kind: 'admin', role: 'viewer', owner: true }, 'owner')).toBe(true);
    expect(canUseFormat({ kind: 'coordinator', orgId: 'o1' }, 'word')).toBe(false);
  });
  it('النسخة بلا علامات كنسخة المالك: للمدير ذي الكتابة والمالك، ولكل الحالات', () => {
    expect(canUseFormat({ kind: 'admin', role: 'viewer', owner: true }, 'bare')).toBe(true);
    expect(canUseFormat({ kind: 'admin', role: 'viewer' }, 'bare')).toBe(false);
    expect(canUseFormat({ kind: 'coordinator', orgId: 'o1' }, 'bare')).toBe(false);
    expect(docExportGuard({ kind: 'admin', role: 'admin' }, { format: 'bare' }, 'draft')).toEqual({ format: 'bare' });
    expect(docOptionsFor({ format: 'bare' }).qr).toBe(false);
  });
});

describe('سطر العد', () => {
  it('يدخل X من N، ويُستثنى Y بأسبابه مجمّعة بالترتيب', () => {
    const sk = [{ reason: 'test' }, ...Array.from({ length: 15 }, () => ({ reason: 'no_card' })), { reason: 'no_doc' }];
    expect(skipGroups(sk)).toEqual([['no_card', 15], ['no_doc', 1], ['test', 1]]);
    expect(exportCountAr(32, sk)).toBe('يدخل 32 من 49 في ملف ZIP واحد بملف بيان، ويُستثنى 17: 15 بلا بطاقة بعد، و1 بطاقة بلا وثيقة بعد، و1 حساب اختبار.');
    expect(exportCountAr(1, [])).toBe('يدخل 1 من 1.');
    // الحسابات المدموجة عدد بلا أسماء، ولا تُذكر إن كانت صفرًا
    expect(exportCountAr(1, [], 0)).toBe('يدخل 1 من 1.');
    expect(exportCountAr(1, [], 2)).toBe('يدخل 1 من 1، واستُبعد 2 حسابًا مدموجًا.');
    expect(exportCountAr(32, sk, 1)).toBe('يدخل 32 من 49 في ملف ZIP واحد بملف بيان، ويُستثنى 17: 15 بلا بطاقة بعد، و1 بطاقة بلا وثيقة بعد، و1 حساب اختبار، واستُبعد 1 حسابًا مدموجًا.');
    expect(exportCountAr(0, [{ reason: null }])).toBe('يدخل 0 من 1، ويُستثنى 1: 1 لا تُصدَّر لسبب آخر.');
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
    expect(bundleFileName({ format: 'bare', date: '2026-11-30' })).toBe('Milestone-Impact_Initiatives_Bare_2026-11-30.zip');
    expect(exportFileName({ frame: 'ج', ref: 'R', name: 'سارة', format: 'bare' })).toBe('ج_R_سارة_بلا علامات.pdf');
    expect(downloadName({ ref: 'R', format: 'bare' })).toBe('Milestone-Impact_R_Bare.pdf');
    expect(downloadName({ ref: 'MI-CP 7/أ', format: 'word', content: 'card' })).toBe('Milestone-Impact_MI-CP-7_Editable_Card.docx');
    expect(uniqueNames(['a.pdf', 'a.pdf', 'a.pdf'])).toEqual(['a.pdf', 'a (2).pdf', 'a (3).pdf']);
  });
});

describe('طبقة الصيغة', () => {
  it('للاطلاع بعلامة، ونسخة المالك نظيفة بتذييل الاستخدام الداخلي', () => {
    expect(metaFor({ id: 'X' }, 'preview').watermark).toBe(DOC_SEND_WATERMARK_AR);
    const o = metaFor({ id: 'X', stamp: 's', watermark: 'w', live: true, coverStamp: true }, 'owner');
    expect(o).toMatchObject({ stamp: null, watermark: null, live: false, seal: false, coverStamp: false });
    expect(o.statusLine.startsWith(DOC_CLEAN_LINE_AR)).toBe(true);
    expect(metaFor({ id: 'X' }, 'approved')).toEqual({ id: 'X' });
  });
  it('النسخة بلا علامات: نسخة المالك بلا سطر حالة ولا تذييل ولا ضبط ولا خاتمة ولا حقوق، وعلم chrome:false', () => {
    const m = { id: 'X', title: 'ع', stamp: 's', watermark: 'w', live: true, coverStamp: true, statusLine: 'س', footer: 'F', control: 'C', controlDate: 'd', coverMark: '<i>q</i>', closing: 'خ', confidential: 'سري', rights: 'ح' };
    const b = metaFor(m, 'bare');
    expect(b).toMatchObject({ id: 'X', title: 'ع', stamp: null, watermark: null, live: false, coverStamp: false, statusLine: null, footer: '', control: null, controlDate: null, closing: '', confidential: '', rights: '', chrome: false });
    expect(b.coverMark).toBeUndefined();
    expect(metaFor(m, 'owner').chrome).toBeUndefined();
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
  it('meta النسخة بلا علامات لا تضع تذييلًا في docx', async () => {
    const { unzipSync } = await import('fflate');
    const parts = (b) => Object.keys(unzipSync(b)).filter((k) => /footer/.test(k));
    expect(parts(await docxBytes(metaFor({ title: 'و' }, 'bare'), '<p>ف</p>'))).toEqual([]);
    expect(parts(await docxBytes(metaFor({ title: 'و' }, 'owner'), '<p>ف</p>')).length).toBeGreaterThan(0);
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

describe('documentHtml بلا علامات (chrome:false)', () => {
  const meta = { id: 'MI-CP-1', title: 'رقمنة الأرشيف', subtitle: 'وثيقة', eyebrow: 'برنامج القادة', statusLine: 'س', footer: 'F-REF', control: 'CTL-1', controlDate: '2026-12-01', pageAr: true,
    brand: { name: 'جمعية سفراء', color: '#1f4e79' }, closing: 'خاتمة', rights: 'ح', confidential: 'سري', kindLabel: 'Capstone' };
  const body = '<section class="sec"><header><h2>الفصل</h2></header><p>نص الوثيقة</p></section>';
  it('بلا هوامش الصفحات ولا خاتمة ولا ختم ولا حقوق ولا رقم مرجعي ولا علامة المنصة، والعنوان والمحتوى باقيان', () => {
    for (const opts of [{}, { pdf: true }, { print: true }]) {
      const h = documentHtml(metaFor(meta, 'bare'), body, opts);
      expect(h).not.toMatch(/@(bottom|top)-(left|right|center)\s*\{\s*content:\s*"/);
      expect(h).not.toContain('counter(page)');
      expect(h).not.toContain('class="rights"');
      expect(h).not.toContain('<div class="close">');
      expect(h).not.toContain('data-back');
      expect(h).not.toContain('class="seal"');
      expect(h).not.toContain('Milestone Impact');
      expect(h).not.toContain('MI-CP-1');
      expect(h).not.toContain('CTL-1');
      expect(h).not.toContain('id="pdf-head"');
      expect(h).not.toContain('class="by"');
      expect(h).toContain('<title>رقمنة الأرشيف</title>');
      expect(h).toContain('<h1>رقمنة الأرشيف</h1>');
      expect(h).toContain('نص الوثيقة');
      expect(h).toContain('جمعية سفراء');
    }
  });
  it('بلا العلم تبقى الوثيقة كما هي: الهوامش والخاتمة والحقوق والمرجع', () => {
    const h = documentHtml(metaFor(meta, 'owner'), body, { pdf: true });
    expect(h).toContain('@bottom-right { content: "F-REF"');
    expect(h).toContain('counter(page)');
    // الوثيقة المؤسسية تُغلق بغلاف خلفي جرافيتي يحمل الخاتمة والحقوق المختصرة (تصور مقاس التسليم 2026-12-12)
    expect(h).toContain('<section class="back" data-back>');
    expect(h).toContain('<p class="bk-thesis">من النية… إلى الأثر</p>');
    expect(h).toContain('<p class="bk-text">خاتمة</p>');
    expect(h).toMatch(/<footer class="bk-rights">\s*<b><bdi dir="ltr">© \d{4} Milestone Impact<\/bdi> · جميع الحقوق محفوظة<\/b>/);
    expect(h).toContain('id="pdf-head"');
    expect(h).toContain('<title>رقمنة الأرشيف · Milestone Impact</title>');
    expect(documentHtml({ ...meta, chrome: true }, body)).toBe(documentHtml(meta, body));
  });
});

describe('النسخة بلا علامات على وثيقة حقيقية (صفحة الاعتماد والبطاقة، لا الهوامش وحدها)', async () => {
  const { readFileSync } = await import('node:fs');
  const { documentFor } = await import('./unified-export.js');
  const { finalDocument } = await import('./institutional.js');
  const FULL = JSON.parse(readFileSync('e2e/initiative-doc-fixture.json', 'utf8'));
  const text = (h) => h.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ');
  const doc = (status, cut = false) => {
    const d = structuredClone(FULL); d.meta.status = status;
    if (cut) d.sections = d.sections.filter((s) => !['benefits-register', 'cost-plan'].includes(s.key));
    return d;
  };
  for (const [label, d] of [['معتمدة', doc('approved')], ['غير معتمدة', doc('draft')], ['ملف العمل (غير مكتملة)', doc('draft', true)]]) {
    it(`${label}: لا رقم وثيقة ولا بصمة ولا علامة المنصة ولا رمز تحقق في أي محتوى`, async () => {
      for (const content of ['document', 'card']) {
        const x = await documentFor({ doc: d }, { initiative: 'م', full_name: 'س' }, { format: 'bare', content, options: docOptionsFor({ format: 'bare', content }) });
        const h = documentHtml(x.meta, x.body, { pdf: true });
        const t = text(h);
        expect(t.includes(d.meta.ref), content).toBe(false);
        expect(/Milestone|MILESTONE/.test(t), content).toBe(false);
        expect(h.includes('class="by"'), content).toBe(false);
        expect(h.includes('data-verify='), content).toBe(false);
        expect(h.includes('<p class="in-fp">'), content).toBe(false);
      }
    });
  }
  it('بلا العلم تبقى الوثيقة كما هي (نسخة المالك برقمها وصفحة اعتمادها)', async () => {
    const d = doc('approved');
    expect(finalDocument(d, { qr: false, bare: false })).toEqual(finalDocument(d, { qr: false }));
    const x = await documentFor({ doc: d }, { initiative: 'م' }, { format: 'owner', content: 'document', options: docOptionsFor({ format: 'owner' }) });
    expect(x.body).toContain(d.meta.ref);
    expect(x.body).toContain('<p class="in-fp">');
  });
});
