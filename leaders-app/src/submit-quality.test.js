import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { aiResidueIn, qualityBlockers, requiredAtSubmit, residueOf } from '../../supabase/functions/leaders-api/submit-quality.js';
import { planBasisAr, stageCount, stageLineAr, stageStateOf } from '../../supabase/functions/leaders-api/stage-state.js';
import { preSubmitHints } from './presubmit.js';

const TOC = [
  { key: 'impact', label: 'الأثر', type: 'textarea', required: false, deepen: true },
  { key: 'chain', label: 'السلسلة', type: 'table', columns: ['المرحلة', 'ماذا'], min_rows: 2 },
  { key: 'note', label: 'ملاحظة', type: 'textarea', required: false },
];
const good = 'يرتفع رضا المستفيدين عن الخدمة بعد تبسيط إجراءاتها';

describe('H7 بوابة الجودة', () => {
  it('الإلزام من fieldsFor وحدها: «تعمّق إن شئت» لا يُطلب عند التسليم', () => {
    expect(requiredAtSubmit(TOC[0])).toBe(false);
    expect(requiredAtSubmit(TOC[1])).toBe(true);
    expect(requiredAtSubmit({ ...TOC[1], kept: true })).toBe(false);
    expect(qualityBlockers(TOC, { chain: [['الأنشطة', 'تدريب'], ['المخرجات', 'موظفون مدربون']] })).toEqual([]);
  });
  it('«لا يوجد» والعبث لا يكملان حقلًا ولا صفًا', () => {
    const fields = [{ key: 'a', label: 'المشكلة', type: 'textarea' }, TOC[1]];
    const b = qualityBlockers(fields, { a: 'لا يوجد', chain: [['-', 'x'], ['asdfgh', 'y']] });
    expect(b[0]).toBe('المشكلة: كُتب فيه ما يقوم مقام الفراغ (مثل «لا يوجد»)');
    expect(b[1]).toMatch(/^السلسلة: صفوف لا تصلح للعرض/);
  });
  it('نسبة وترتيب وكسر ليست عبثًا', () => {
    const fields = [{ key: 'r', label: 'النسبة', type: 'text' }, { key: 't', label: 'الترتيب', type: 'table', columns: ['م', 'ماذا'], min_rows: 1 }];
    for (const v of ['5:1', '#1', '1/2']) expect(qualityBlockers(fields, { r: v, t: [[v, 'بند']] })).toEqual([]);
    expect(qualityBlockers(fields, { r: '###', t: [['أ', 'ب']] })).toEqual(['النسبة: ' + qualityBlockers([fields[0]], { r: '###' })[0].split(': ')[1]]);
  });
  it('الإجابة السليمة تمر، والمانع يظهر قبل التسليم', () => {
    expect(qualityBlockers(TOC, { impact: good, chain: [['الأنشطة', 'تدريب'], ['المخرجات', 'موظفون']] })).toEqual([]);
    const h = preSubmitHints([{ key: 'a', label: 'المشكلة', type: 'textarea' }], { a: 'لا يوجد' });
    expect(h.some((x) => x.text.startsWith('المشكلة: كُتب فيه ما يقوم مقام الفراغ'))).toBe(true);
  });
  it('الخادم يستدعي البوابة في modelSave بعد missingFields', () => {
    const src = readFileSync(join(__dirname, '../../supabase/functions/leaders-api/participant.ts'), 'utf8');
    const save = src.slice(src.indexOf('export async function modelSave'), src.indexOf('export async function achievements'));
    expect(save.indexOf('qualityBlockers(m.fields, answers)')).toBeGreaterThan(save.indexOf('missingFields(m.fields, answers)'));
    expect(save).toContain("'low_quality'");
  });
});

describe('H6 بقايا محادثة المساعد', () => {
  it('يلتقط العبارات المعروفة ولا يلتقط نصًا سليمًا', () => {
    for (const t of ['شاركني صورة الجدول', 'بعد لصق النص سأرتبه', 'كنموذج ذكاء اصطناعي لا أستطيع', 'As an AI, I cannot', 'يمكنني مساعدتك في ذلك']) expect(aiResidueIn(t)).toBeTruthy();
    expect(aiResidueIn(good)).toBeNull();
    expect(aiResidueIn('نموذج العمل الذكي للخدمة')).toBeNull();
  });
  it('يفحص خانات الجداول، ويُعرض تلميحًا قبل التسليم لا منعًا', () => {
    const r = residueOf(TOC, { chain: [['الأنشطة', 'يمكنني مساعدتك في كتابة هذا']] });
    expect(r).toEqual([{ key: 'chain', label: 'السلسلة', match: 'يمكنني مساعدتك' }]);
    const h = preSubmitHints(TOC, { impact: 'As an AI language model here is the impact of the initiative for all' });
    expect(h[0].key).toBe('_ai_impact');
    expect(qualityBlockers(TOC, { impact: 'As an AI language model here is the impact of the initiative', chain: [['أ ب ج', 'د'], ['هـ و ز', 'ح']] })).toEqual([]);
  });
});

describe('M1/H3 حالة المرحلة وعدّها', () => {
  it('لا «مقفلة · 2/2»', () => {
    expect(stageStateOf({ status: 'locked', done: 2, total: 2 })).toBe('done');
    expect(stageLineAr({ status: 'locked', done: 2, total: 2 })).toBe('مكتملة');
    expect(stageLineAr({ status: 'locked', done: 1, total: 3 })).toBe('بدأها قبل موعدها · 1/3');
    expect(stageLineAr({ status: 'locked', done: 0, total: 3 })).toBe('مقفلة · 0/3');
    expect(stageLineAr({ status: 'active', done: 1, total: 3 })).toBe('الحالية · 1/3');
  });
  it('العدد من البنود المعدودة، والاختياري خارجه', () => {
    const items = [{ status: 'done', required: true }, { status: 'pending', required: true }, { status: 'done', required: false }];
    expect(stageCount({ status: 'active', done: 9, total: 9, items })).toEqual({ done: 1, total: 2 });
    expect(planBasisAr({ number: 3, label: 'الإطلاق' })).toBe('الأعداد حسب نسخة الخطة 3 «الإطلاق»');
    expect(planBasisAr(null)).toBeNull();
  });
});
