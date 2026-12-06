// حزمة الوثائق من القائمة (تصور ZIP 2026-12-06): النطاق والأسماء والمجلدات والتقسيم والنموذج، وrunBundle بأجزائه وفهرسه
import { describe, expect, it } from 'vitest';
import { unzipSync, strFromU8 } from 'fflate';
import { BUNDLE_AR, BUNDLE_PART, BUNDLE_PART_PDF, bundleAudit, bundleMismatch, partSizeFor, bundlePath, bundleScope, chunks, cleanTemplate, DEFAULT_TEMPLATE, docStatusOf, partName, sameTemplate, templateHash } from '../../../supabase/functions/leaders-api/docs-bundle.js';
import { runBundle } from './unified-export.js';

describe('النطاق', () => {
  it('المحدد يدويًا معرّفاته، و«تحديد كل النتائج» أو بلا تحديد الفلاتر', () => {
    expect(bundleScope({ selectedIds: ['a', 'b', 'a'], filters: { org: 'o' } })).toEqual({ manual: true, ids: ['a', 'b'], filters: { org: 'o' } });
    expect(bundleScope({ selectedIds: ['a'], selectedAll: true, filters: { org: 'o' } })).toEqual({ manual: false, filters: { org: 'o' } });
    expect(bundleScope({ filters: {} })).toEqual({ manual: false, filters: {} });
  });
});

describe('الأسماء والمجلدات والتقسيم', () => {
  const row = { organization: 'جهة/أ', cohort: 'دفعة: 1' };
  it('مسطح، أو مجلد للجهة، أو للجهة ثم الدفعة، بأسماء منظّفة', () => {
    expect(bundlePath(row, 'x.pdf', 'flat')).toBe('x.pdf');
    expect(bundlePath(row, 'x.pdf', 'org')).toBe('جهة أ/x.pdf');
    expect(bundlePath(row, 'x.pdf', 'org_cohort')).toBe('جهة أ/دفعة 1/x.pdf');
    expect(bundlePath({}, 'x.pdf', 'org_cohort')).toBe('بلا جهة/بلا دفعة/x.pdf');
  });
  it('الأجزاء كل 300 واسم الجزء', () => {
    expect(BUNDLE_PART).toBe(300);
    expect(chunks(Array.from({ length: 650 }, (_, i) => i)).map((c) => c.length)).toEqual([300, 300, 50]);
    expect(partName('A.zip', 0, 1)).toBe('A.zip');
    expect(partName('A.zip', 1, 3)).toBe('A_part-2-of-3.zip');
    expect(BUNDLE_AR.confirm(650, 2, 3)).toContain('3 أجزاء');
  });
  it('الحالة للصيغة', () => {
    expect(docStatusOf('approved')).toBe('approved');
    expect(docStatusOf('accepted')).toBe('preview');
  });
});

describe('النموذج', () => {
  it('يُسقط ما لا يعرفه، وExcel ليس صيغة حزمة، والملاحق مع محتواها وحده', () => {
    expect(cleanTemplate({ format: 'excel', layout: 'x', content: 'document', annexes: ['annex'], omit: ['Plan', 'Approval', 'x'], toc: false, extra: 1 }))
      .toEqual({ content: 'document', annexes: [], format: 'approved', layout: 'org', toc: false, omit: ['Plan'] });
    expect(cleanTemplate({ content: 'annexes', annexes: ['annex', 'annex', 'bad'] }).annexes).toEqual(['annex']);
    expect(cleanTemplate(null)).toEqual({ ...DEFAULT_TEMPLATE });
  });
  it('البصمة ثابتة ومستقلة عن الترتيب والزوائد، وتتغير بأي إعداد', () => {
    expect(templateHash({ omit: ['Plan', 'Why'] })).toBe(templateHash({ omit: ['Why', 'Plan'], approved_by: 'x' }));
    expect(sameTemplate({}, { layout: 'flat' })).toBe(false);
    expect(templateHash({})).toMatch(/^[0-9a-f]{8}$/);
  });
  it('سطر التدقيق بلا أسماء ولا معرّفات', () => {
    expect(bundleAudit({ filters: { stage: 'approved' }, count: 3, template: {}, manual: true })).toEqual({
      filters: { stage: 'approved' }, count: 3, format: 'approved', content: 'document', layout: 'org', template: templateHash({}), manual: true,
    });
  });
});

describe('runBundle', () => {
  const rows = Array.from({ length: 5 }, (_, i) => ({ participant_id: `p${i}`, full_name: `قائد ${i}`, organization: i % 2 ? 'جهة ب' : 'جهة أ', initiative: `م${i}`, doc_status: 'approved' }));
  const make = async (_x, r) => ({ name: `${r.full_name}.pdf`, bytes: new Uint8Array([1, 2, 3]) });
  it('أجزاء بالحجم، ومجلدات بالجهة، وفهرس فيه المتعذر، والمتعذر لا يوقف الحزمة', async () => {
    const saved = [];
    const r = await runBundle({
      rows, format: 'approved', content: 'document', options: {}, layout: 'org', date: '2026-12-06', partSize: 3, make,
      fetchDoc: async (row) => (row.participant_id === 'p1' ? { success: false, message: 'لا وثيقة' } : { success: true }),
      save: (bytes, name) => { saved.push([name, unzipSync(bytes)]); return name; },
    });
    expect(r.saved).toEqual(['Milestone-Impact_Initiatives_Approved_2026-12-06_part-1-of-2.zip', 'Milestone-Impact_Initiatives_Approved_2026-12-06_part-2-of-2.zip']);
    expect(r.files).toBe(4);
    expect(r.failed).toEqual([{ participant_id: 'p1', full_name: 'قائد 1', message: 'لا وثيقة' }]);
    const first = saved[0][1];
    expect(Object.keys(first).sort()).toEqual(['بيان.csv', 'جهة أ/قائد 0.pdf', 'جهة أ/قائد 2.pdf'].sort());
    expect(strFromU8(first['بيان.csv'])).toContain('تعذّر: لا وثيقة');
  });
  it('الإيقاف وسط جزء: الأجزاء الكاملة تبقى، وما لم يُحفظ (ومنه ما جُهّز من الجزء الجاري) في pending', async () => {
    const ac = new AbortController();
    const saved = [];
    let n = 0;
    const r = await runBundle({
      rows, format: 'approved', content: 'document', options: {}, partSize: 2, make, signal: ac.signal,
      fetchDoc: async (row) => { n += 1; if (n === 3) ac.abort(); return row.participant_id === 'p2' ? { success: false, message: 'x' } : { success: true }; },
      save: (bytes, name) => { saved.push(name); return name; },
    });
    expect(r.cancelled).toBe(true);
    expect(r.saved).toHaveLength(1);
    expect(r.files).toBe(2);
    expect(r.pending.map((x) => x.participant_id)).toEqual(['p2', 'p3', 'p4']);
    expect(r.lost).toBe(0);
    // المتعذر في الجزء الجاري لا يُعد مرتين: هو في pending
    expect(r.failed).toEqual([]);
  });
  it('الإيقاف يعيد cancelled بلا ملف جديد', async () => {
    const ac = new AbortController(); ac.abort();
    const r = await runBundle({ rows, format: 'preview', content: 'document', options: {}, signal: ac.signal, make, fetchDoc: async () => ({ success: true }), save: () => 'x' });
    expect(r).toMatchObject({ cancelled: true, saved: [] });
  });
});

describe('تقسيم بحسب الصيغة ومطابقة النموذج في الخادم', () => {
  it('PDF أجزاء أصغر من Word', () => {
    expect(partSizeFor('word')).toBe(BUNDLE_PART);
    expect(partSizeFor('approved')).toBe(BUNDLE_PART_PDF);
    expect(partSizeFor('owner')).toBe(BUNDLE_PART_PDF);
    expect(BUNDLE_PART_PDF).toBeLessThan(BUNDLE_PART);
    expect(BUNDLE_AR.confirm(250, 0, 3, 100)).toContain('كل جزء 100 وثيقة');
  });
  it('bundleMismatch: الصيغة والمحتوى والملاحق كما في المعتمد', () => {
    const t = { format: 'preview', content: 'annexes', annexes: ['decision'] };
    expect(bundleMismatch(t, { format: 'preview', content: 'annexes', options: { decision: true, qr: false } })).toBe(false);
    expect(bundleMismatch(t, { format: 'approved', content: 'annexes', options: { decision: true } })).toBe(true);
    expect(bundleMismatch(t, { format: 'preview', content: 'document', options: {} })).toBe(true);
    expect(bundleMismatch(t, { format: 'preview', content: 'annexes', options: { decision: true, annex: true } })).toBe(true);
  });
  it('bundleAudit يعلّم الإعادة', () => {
    expect(bundleAudit({ count: 1, retry: true }).retry).toBe(true);
    expect(bundleAudit({ count: 1 }).retry).toBeUndefined();
  });
});

describe('bundlePath: لا يخرج ملف عن مجلد الحزمة (T-05)', () => {
  it('«..» و«.» في اسم الجهة أو الدفعة لا يصيران أجزاء مسار', () => {
    for (const bad of ['..', '.', '../..', ' .. ', '...']) {
      const p = bundlePath({ organization: bad, cohort: bad }, 'ملف_1.docx', 'org_cohort');
      expect(p.split('/').some((s) => s === '..' || s === '.' || s === '')).toBe(false);
      expect(p).toBe('بلا جهة/بلا دفعة/ملف_1.docx');
    }
  });
  it('اسم الملف لا يحمل فاصل مسار ولا يبدأ بنقطة، والشرطة السفلية تبقى', () => {
    expect(bundlePath({ organization: 'جهة' }, '../x_y.docx', 'org')).toBe('جهة/x_y.docx');
    expect(bundlePath({}, 'أ_ب_ج.pdf', 'flat')).toBe('أ_ب_ج.pdf');
  });
});
