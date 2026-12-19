// لوحة الفجوات (المرحلتان 1 و2): حالة كل معيار من criterionStatus بقواعد الأدوار والحجب، وصف لوحة حالة الفصول من detail-view.js
import { describe, expect, it } from 'vitest';
import { CHECK_DIMENSION, BLOCKING_MODEL, capstoneChecks, chapterGaps, criterionStatus, criterionTally, RUBRIC, sectionState, withChapterGaps } from '../../supabase/functions/leaders-api/capstone.js';
import { chapterBoardRow, chapterCheck } from '../../supabase/functions/leaders-api/detail-view.js';
import { CHAPTER_BOARD_AR, CRITERION_STATUS_AR } from '../../supabase/functions/leaders-api/labels.js';
import { STATE_AR } from '../../supabase/content/initiative-guide/v1/spine.js';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const crit = [
  { key: 'planning', title: 'واقعية التخطيط', dimension: 'milestone' },
  { key: 'value', title: 'القيمة والدليل', dimension: 'impact' },
  { key: 'governance', title: 'الحوكمة', dimension: 'leadership' },
  { key: 'free', title: 'عام', dimension: 'general' },
];
const full = { complete: true, missing: [] };
const secs = (o = {}) => [
  { key: 'schedule', title: 'الجدول', dimension: 'milestone', gap: full, ...(o.schedule || {}) },
  { key: 'benefits-register', title: 'المنافع', dimension: 'impact', gap: full, ...(o.benefits || {}) },
  { key: 'governance', title: 'الحوكمة', dimension: 'leadership', gap: full, ...(o.gov || {}) },
];
const by = (rows) => Object.fromEntries(rows.map((r) => [r.key, r]));

describe('criterionStatus: الترتيب والصدق', () => {
  it('البنية المكتملة وحدها «مستوفى شكليًا» لا «مكتمل»، والمعيار العام بلا بنية «لم يُقيَّم»', () => {
    const r = by(criterionStatus(crit, { sections: secs(), checks: [] }, 'admin'));
    expect(r.planning.status).toBe('formal');
    expect(r.planning.label).toBe(CRITERION_STATUS_AR.formal);
    expect(r.planning.basis).toBe('structure');
    expect(r.free.status).toBe('unassessed');
    expect(Object.values(r).some((x) => x.status === 'complete')).toBe(false);
  });
  it('فحص فاشل في الإطار فجوة بتفصيله، وفحص ناجح لا شيء', () => {
    const checks = [{ key: 'dates', ok: false, title: 'التواريخ', detail: 'تواريخ ناقصة' }, { key: 'benefit-owner', ok: true, title: 'مالك' }];
    const r = by(criterionStatus(crit, { sections: secs(), checks }, 'admin'));
    expect(r.planning.status).toBe('gap');
    expect(r.planning.gaps).toEqual(['تواريخ ناقصة']);
    expect(r.value.status).toBe('formal');
    // بلا تفصيل (محجوب): العنوان
    expect(by(criterionStatus(crit, { sections: secs(), checks: [{ key: 'dates', ok: false, title: 'التواريخ', detail: null }] })).planning.gaps).toEqual(['التواريخ']);
  });
  it('حقول مطلوبة ناقصة فجوة بأسمائها ودليل يشير إلى الفصل والحقل', () => {
    const r = by(criterionStatus(crit, { sections: secs({ benefits: { gap: { complete: false, missing: ['المؤشر'] } } }) }, 'admin'));
    expect(r.value.status).toBe('gap');
    expect(r.value.gaps).toEqual(['المنافع: المؤشر']);
    expect(r.value.evidence).toEqual([{ section: 'benefits-register', field: 'المؤشر', key: null }]);
  });
  it('حقلان يبدأ اسماهما بالبادئة نفسها: الدليل يحمل مفتاح كل منهما بترتيبه', () => {
    const gap = { complete: false, missing: ['المؤشر: الأساس', 'المؤشر: المستهدف'], missing_keys: ['kpi_base', 'kpi_target'] };
    const r = by(criterionStatus(crit, { sections: secs({ benefits: { gap } }) }, 'admin'));
    expect(r.value.evidence).toEqual([
      { section: 'benefits-register', field: 'المؤشر: الأساس', key: 'kpi_base' },
      { section: 'benefits-register', field: 'المؤشر: المستهدف', key: 'kpi_target' },
    ]);
  });
  it('الفصل الاختياري لا يُحسب نقصه، واكتمال غير معروف لا يُعد استيفاءً', () => {
    expect(by(criterionStatus(crit, { sections: secs({ benefits: { optional: true, gap: { complete: false, missing: ['x'] } } }) })).value.status).toBe('formal');
    expect(by(criterionStatus(crit, { sections: secs({ benefits: { gap: undefined } }) })).value.status).toBe('unassessed');
  });
  it('بلا فصول ولا فحوص للإطار: «لم يُقيَّم»', () => {
    expect(criterionStatus(crit, {}, 'admin').map((x) => x.status)).toEqual(['unassessed', 'unassessed', 'unassessed', 'unassessed']);
    expect(criterionStatus(null)).toEqual([]);
    expect(criterionStatus([{ title: 'بلا مفتاح' }])).toEqual([]);
  });
  it('الدرجة: ≥3 مكتمل، 2 جزئي، 1 فجوة، وتسبق البنية؛ والدرجة غير الصالحة تُهمل', () => {
    const sg = { scores: { planning: 4, value: 2, governance: 1, free: 9 }, sections: secs({ schedule: { gap: { complete: false, missing: ['x'] } } }) };
    const r = by(criterionStatus(crit, sg, 'admin'));
    expect([r.planning.status, r.value.status, r.governance.status, r.free.status]).toEqual(['complete', 'partial', 'gap', 'unassessed']);
    expect(r.planning.basis).toBe('score');
    expect(by(criterionStatus(crit, { scores: { planning: 3 } }, 'decider')).planning.status).toBe('complete');
  });
});

describe('criterionStatus: قواعد الأدوار', () => {
  const sg = { status: 'submitted', scores: { planning: 4 }, own: { value: 2 }, ai: { scores: { governance: 3, planning: 1 }, confidence: 'high' }, sections: secs() };
  it('المستقل (blind/second/panel) لا يرى درجة سابقة ولا رأيًا آليًا: بنيته ودرجته وحدها', () => {
    for (const role of ['blind', 'second', 'panel']) {
      const r = by(criterionStatus(crit, sg, role));
      expect(r.planning.status).toBe('formal');
      expect(r.value).toEqual(expect.objectContaining({ status: 'partial', basis: 'own' }));
      expect(r.governance.status).toBe('formal');
      expect(JSON.stringify(r)).not.toContain('"ai"');
    }
  });
  it('الرأي الآلي للمقرِّر والإدارة وحدهما، والوثيقة عند المراجعة، بثقته', () => {
    expect(by(criterionStatus(crit, sg, 'decider')).governance).toEqual(expect.objectContaining({ status: 'complete', basis: 'ai', confidence: 'high' }));
    expect(by(criterionStatus(crit, sg, 'admin')).governance.basis).toBe('ai');
    expect(by(criterionStatus(crit, sg, 'viewer')).governance.basis).toBe('structure');
    expect(by(criterionStatus(crit, { ...sg, status: 'draft' }, 'decider')).governance.basis).toBe('structure');
    // الدرجة الرسمية تسبق الرأي الآلي
    expect(by(criterionStatus(crit, sg, 'decider')).planning).toEqual(expect.objectContaining({ status: 'complete', basis: 'score' }));
  });
  it('اللقطة المعتمدة بدرجاتها المحفوظة لكل دور، بلا رأي آلي', () => {
    const r = by(criterionStatus(crit, { ...sg, status: 'approved' }, 'panel'));
    expect(r.planning).toEqual(expect.objectContaining({ status: 'complete', basis: 'score' }));
    expect(by(criterionStatus(crit, { ...sg, status: 'approved' }, 'decider')).governance.basis).toBe('structure');
  });
});

describe('criterionStatus: المسودة غير المعروضة', () => {
  it('فصول الإطار كلها محجوبة: «مسودة – غير معروضة» لا فجوة', () => {
    const r = by(criterionStatus(crit, { sections: secs({ schedule: { draft_hidden: true, gap: { complete: null, missing: [] } } }) }, 'blind'));
    expect(r.planning.status).toBe('draft_hidden');
    expect(r.planning.label).toBe(CRITERION_STATUS_AR.draft_hidden);
  });
  it('محجوب مع فصل ظاهر مكتمل: لا يُدّعى الاستيفاء؛ ومع فجوة ظاهرة أو فحص فاشل: فجوة', () => {
    const two = [...secs({ schedule: { draft_hidden: true, gap: { complete: null, missing: [] } } }), { key: 'raid', title: 'المخاطر', dimension: 'milestone', gap: full }];
    expect(by(criterionStatus(crit, { sections: two })).planning.status).toBe('draft_hidden');
    const gapTwo = two.map((s) => (s.key === 'raid' ? { ...s, gap: { complete: false, missing: ['الخطر'] } } : s));
    expect(by(criterionStatus(crit, { sections: gapTwo })).planning.status).toBe('gap');
    expect(by(criterionStatus(crit, { sections: two, checks: [{ key: 'risk-owner', ok: false, title: 'مالك' }] })).planning.status).toBe('gap');
  });
  it('فحص فاشل من فصل محجوب (بعض فصول الإطار محجوبة): لا فجوة ولا عنوان الفحص', () => {
    const two = [...secs({ schedule: { draft_hidden: true, gap: { complete: null, missing: [] } } }), { key: 'raid', title: 'المخاطر', dimension: 'milestone', gap: full }];
    const r = by(criterionStatus(crit, { sections: two, checks: [{ key: 'dates', ok: false, title: 'التواريخ سرية' }] }, 'blind'));
    expect(r.planning.status).toBe('draft_hidden');
    expect(JSON.stringify(r)).not.toContain('التواريخ سرية');
  });
  it('فحص فاشل وكل فصول الإطار محجوبة: «مسودة – غير معروضة» لا فجوة', () => {
    const all = [{ key: 'schedule', title: 'الجدول', dimension: 'milestone', draft_hidden: true }];
    const r = by(criterionStatus(crit, { sections: all, checks: [{ key: 'dates', ok: false, title: 'التواريخ' }] }, 'second'));
    expect(r.planning.status).toBe('draft_hidden');
    expect(r.planning.gaps).toEqual([]);
  });
  it('الفصل المحجوب لا يُسرّب أسماء ناقصة ولو وصلت خطأً', () => {
    const leak = secs({ schedule: { draft_hidden: true, gap: { complete: false, missing: ['سري'] } } });
    const r = by(criterionStatus(crit, { sections: leak }));
    expect(r.planning.status).toBe('draft_hidden');
    expect(JSON.stringify(r)).not.toContain('سري');
  });
});

describe('CHECK_DIMENSION مصدرًا واحدًا', () => {
  it('كل فحص في capstoneChecks له إطار من الثلاثة، ويطابق BLOCKING_MODEL حيث يتقاطعان', () => {
    const src = readFileSync(join(process.cwd(), 'supabase/functions/leaders-api/capstone.js'), 'utf8');
    const body = src.slice(src.indexOf('export function capstoneChecks'));
    const keys = [...body.matchAll(/add\('([a-z-]+)'/g)].map((m) => m[1]);
    expect(keys.length).toBeGreaterThan(15);
    for (const k of keys) expect(['impact', 'milestone', 'leadership']).toContain(CHECK_DIMENSION[k]);
    const dimOfChapter = { governance: 'leadership', 'cost-plan': 'milestone', 'benefits-register': 'impact', raid: 'milestone' };
    for (const [k, ch] of Object.entries(BLOCKING_MODEL)) expect(CHECK_DIMENSION[k]).toBe(dimOfChapter[ch]);
    expect(typeof capstoneChecks).toBe('function');
    // أبعاد المعيار الافتراضي كلها لها فحوص أو بنية
    expect(new Set(RUBRIC.map((r) => r.dimension))).toEqual(new Set(Object.values(CHECK_DIMENSION)));
  });
  it('الخلاصة تعد كل الحالات، والصفر حاضر', () => {
    expect(criterionTally([{ status: 'gap' }, { status: 'gap' }, { status: 'formal' }])).toEqual({ complete: 0, partial: 0, gap: 2, formal: 1, unassessed: 0, draft_hidden: 0 });
    expect(criterionTally(null).gap).toBe(0);
  });
});

describe('ما ينقص كل فصل (م3): chapterGaps وwithChapterGaps', () => {
  const d = { sections: [{ model: { key: 'a' }, state: { complete: false, missing: ['س', 'ص'] } }, { model: { key: 'b' }, state: { complete: true, missing: [] } }] };
  it('من البناء وحده، وفصل الوثيقة يحمل gap', () => {
    expect(chapterGaps(d.sections)).toEqual({ a: { complete: false, missing: ['س', 'ص'], missing_keys: [] }, b: { complete: true, missing: [], missing_keys: [] } });
    const doc = withChapterGaps({ sections: [{ key: 'a' }, { key: 'b' }, { key: 'z' }] }, d);
    expect(doc.sections.map((s) => s.gap ?? null)).toEqual([{ complete: false, missing: ['س', 'ص'], missing_keys: [] }, { complete: true, missing: [], missing_keys: [] }, null]);
  });
  it('مفاتيح الحقول الناقصة من الحالة نفسها (sectionState) بترتيب أسمائها، ولو اشترك اسمان في البادئة', () => {
    const fields = [{ key: 'kpi_base', label: 'المؤشر: الأساس' }, { key: 'kpi_target', label: 'المؤشر: المستهدف' }, { key: 'x', label: 'س' }];
    const st = sectionState({ key: 'b' }, fields, { answers: { x: 'نص' } });
    expect([st.missing, st.missing_keys]).toEqual([['المؤشر: الأساس', 'المؤشر: المستهدف'], ['kpi_base', 'kpi_target']]);
    expect(chapterGaps([{ model: { key: 'b' }, state: st }]).b.missing_keys).toEqual(['kpi_base', 'kpi_target']);
    const row = chapterBoardRow({ complete: false, missing: 2, missing_fields: st.missing, missing_keys: st.missing_keys }, 'writing', null, STATE_AR);
    expect(row.missingKeys).toEqual(['kpi_base', 'kpi_target']);
  });
  it('بلا بناء أو بلا فصول: الوثيقة كما هي', () => {
    const doc = { sections: [{ key: 'a' }] };
    expect(withChapterGaps(doc, null)).toBe(doc);
    expect(withChapterGaps(null, d)).toBeNull();
  });
});

describe('لوحة حالة الفصول (م1): chapterBoardRow', () => {
  it('شارة برمز ونص لكل حالة، والاختياري «اختياري»', () => {
    for (const st of ['done', 'writing', 'empty', 'note']) {
      const b = chapterBoardRow({ complete: st === 'done', missing: 0 }, st, null, STATE_AR);
      expect(b.chip.text).toBe(STATE_AR[st]);
      expect(b.chip.icon).toBeTruthy();
    }
    expect(chapterBoardRow({ optional: true }, 'empty', null, STATE_AR).chip).toEqual(expect.objectContaining({ key: 'optional', text: CHAPTER_BOARD_AR.optional }));
  });
  it('أسماء الحقول الناقصة ظاهرة، وبلا أسماء العدد، ولا نقص لمكتمل أو اختياري أو ختامي', () => {
    expect(chapterBoardRow({ complete: false, missing: 2, missing_fields: ['أ', 'ب'] }, 'writing', null, STATE_AR)).toEqual(expect.objectContaining({ missing: ['أ', 'ب'], missingCount: 2 }));
    expect(chapterBoardRow({ complete: false, missing: 3 }, 'writing', null, STATE_AR)).toEqual(expect.objectContaining({ missing: [], missingCount: 3 }));
    expect(chapterBoardRow({ complete: true, missing: 0, missing_fields: [] }, 'done', null, STATE_AR).missingCount).toBe(0);
    expect(chapterBoardRow({ optional: true, complete: false, missing: 1, missing_fields: ['x'] }, 'empty', null, STATE_AR).missingCount).toBe(0);
    expect(chapterBoardRow({ complete: false, missing: 1, missing_fields: ['x'] }, 'empty', null, STATE_AR, true).missingCount).toBe(0);
  });
  it('الفحوص نصًا كلها لا الأول وحده', () => {
    const check = chapterCheck([{ title: 'أ' }, { title: 'ب' }], 'writing');
    expect(chapterBoardRow({ complete: false, missing: 0 }, 'writing', check, STATE_AR).checks).toEqual(['أ', 'ب']);
  });
});
