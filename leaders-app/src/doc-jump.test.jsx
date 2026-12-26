// @vitest-environment jsdom
// روابط الفجوات إلى موضعها في الوثيقة في كل الصفحات: مواضع صف لوحة الفصول (boardJumps)، وطلب فتح «الوثيقة» (openDocAt)،
// ومراسي الحقول الناقصة في قارئ الفصل (chapterHtml empties)، والوثيقة العمياء بجوار نموذج المستقل (blindDoc)، و«كيف تُقرأ» من labels
import { describe, expect, it, vi } from 'vitest';
import { boardJumps, docTarget, listenDocOpen, openDocAt } from '../../shared/ui/doc-scroll.js';
import { chapterHtml } from '../../src/lib/brand/capstone.js';
import { blindDoc } from './screens/CapstoneReview.jsx';
import { HOW_TO_READ_AR, GAP_PANEL_AR } from '../../supabase/functions/leaders-api/labels.js';
import { copiedFromExamples } from '../../supabase/functions/leaders-api/example-check.js';
import { EXAMPLES } from '../../supabase/content/initiative-guide/v1/examples.js';

describe('boardJumps', () => {
  it('العنوان إلى الفصل، والشارة إلى أول حقل ناقص، وكل ناقص إلى نفسه، والفحص إلى الفصل', () => {
    const j = boardJumps({ key: 'options-analysis' }, { missing: ['معايير المقارنة وأوزانها', 'التوصية'], checks: ['اتساق'] });
    expect(j.title).toEqual({ section: 'options-analysis' });
    expect(j.chip).toEqual({ section: 'options-analysis', field: 'معايير المقارنة وأوزانها' });
    expect(j.missing.map((m) => m.target.field)).toEqual(['معايير المقارنة وأوزانها', 'التوصية']);
    expect(j.check).toEqual({ section: 'options-analysis' });
  });
  it('حقلان يبدأ اسماهما بالبادئة نفسها: كل رابط بمفتاح حقله، والقفزة بالمفتاح تصل الثاني لا الأول', () => {
    const j = boardJumps({ key: 'benefits-register' }, { missing: ['المؤشر: الأساس', 'المؤشر: المستهدف'], missingKeys: ['kpi_base', 'kpi_target'] });
    expect(j.missing.map((m) => m.target.key)).toEqual(['kpi_base', 'kpi_target']);
    expect(j.chip.key).toBe('kpi_base');
    const doc = document.implementation.createHTMLDocument('d');
    doc.body.innerHTML = '<p id="sec-benefits-register-kpi_base" data-sec="benefits-register" data-field="المؤشر">أ</p><p id="sec-benefits-register-kpi_target" data-sec="benefits-register" data-field="المؤشر">ب</p>';
    expect(docTarget(doc, j.missing[1].target).id).toBe('sec-benefits-register-kpi_target');
  });
  it('بلا ناقص: الشارة إلى الفصل، وبلا فحص لا رابط فحص', () => {
    const j = boardJumps({ key: 'wbs' }, { missing: [], checks: [] });
    expect(j.chip).toEqual({ section: 'wbs' });
    expect(j.check).toBeNull();
  });
  it('المسودة المخفية وما لا مفتاح له: لا روابط', () => {
    expect(boardJumps({ key: 'governance', draft_hidden: true }, { missing: ['x'] })).toBeNull();
    expect(boardJumps(null, {})).toBeNull();
  });
});

describe('openDocAt', () => {
  it('يصل المستمع بالموضع نفسه، ويُهمل الطلب بلا فصل', () => {
    const fn = vi.fn();
    const off = listenDocOpen(fn);
    openDocAt({ section: 'wbs', field: 'نطاق العمل' });
    openDocAt({ field: 'x' });
    off();
    openDocAt({ section: 'wbs' });
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith({ section: 'wbs', field: 'نطاق العمل' });
  });
  it('يحمل مفتاح الحقل إن وُجد', () => {
    const fn = vi.fn();
    const off = listenDocOpen(fn);
    openDocAt({ section: 'wbs', field: 'نطاق العمل', key: 'scope' });
    off();
    expect(fn).toHaveBeenCalledWith({ section: 'wbs', field: 'نطاق العمل', key: 'scope' });
  });
});

describe('chapterHtml empties', () => {
  const doc = { meta: { initiative: 'م' }, sections: [{ key: 'problem', title: 'المشكلة', fields: [
    { key: 'what', label: 'ما المشكلة', type: 'text', value: 'طوابير' }, { key: 'who', label: 'من يتأثر', type: 'text', value: '' },
    { key: 'rows', label: 'الأدلة', type: 'table', columns: ['أ'], value: [] }] }] };
  it('بلا الخيار: الحقل الفارغ غائب كما كان', () => {
    expect(chapterHtml(doc, 'problem')).not.toContain('sec-problem-who');
  });
  it('مع الخيار: الفارغ سطر باسمه ومرساته نفسها، فيقع عليه رابط «ما ينقص»', () => {
    const h = chapterHtml(doc, 'problem', { empties: true });
    expect(h).toContain('id="sec-problem-who"');
    expect(h).toContain('id="sec-problem-rows"');
    expect(h).toContain('لم يُكتب بعد');
    const d = new DOMParser().parseFromString(`<body>${h}</body>`, 'text/html');
    expect(docTarget(d, { section: 'problem', field: 'من يتأثر: مطلوب' })?.id).toBe('sec-problem-who');
  });
});

describe('blindDoc', () => {
  it('الوثيقة بجوار المستقل بلا تقييم سابق ولا رأي آلي', () => {
    const b = blindDoc({ sections: [], review: { scores: { a: 4 } }, ai: { x: 1 }, ai_review: {} });
    expect(b.review).toBeNull();
    expect(b.ai).toBeNull();
    expect(b.ai_review).toBeNull();
    expect(blindDoc(null)).toBeNull();
  });
});

describe('النصوص من مصدر واحد', () => {
  it('«كيف تُقرأ» وتبويبا الوثيقة والتقييم في labels', () => {
    expect(HOW_TO_READ_AR.summary).toBe('كيف تُقرأ');
    expect(HOW_TO_READ_AR.levelCard).toContain('حدّا المستوى');
    expect(GAP_PANEL_AR.splitTabs.map(([k]) => k)).toEqual(['doc', 'form']);
  });
  it('الحقل القريب من المثال يحمل مفتاح فصله فيصير رابطًا', () => {
    const ex = EXAMPLES[0];
    const near = copiedFromExamples(ex, EXAMPLES);
    if (near.length) expect(near[0].key).toBeTruthy();
  });
});
