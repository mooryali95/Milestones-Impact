// توحيد التقدم (المرحلة 4): «ملخصك» وصفحة المبادرة وعمود القيم في «كيف يُقيَّم»
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { beforeSubmit, chapterTally, docLineAr, docRoleAr, docScoreAr } from '../../supabase/functions/leaders-api/doc-summary.js';
import { passChecklist } from '../../supabase/functions/leaders-api/pass.js';
import { summaryLineAr } from './participant-next.js';
import { currentValues, howTitle, NOT_COUNTED_AR } from './screens/HowEvaluated.jsx';

const sec = (title, o = {}) => ({ title, complete: true, status: 'submitted', ...o });

describe('سطر الوثيقة والفصول', () => {
  it('يعد الفصول المطلوبة وحدها بقاعدة chapterState', () => {
    const t = chapterTally([sec('أ'), sec('ب', { complete: false, status: null }), sec('ج', { optional: true }), sec('د', { deferred: true })]);
    expect(t).toEqual({ done: 1, total: 2 });
  });
  it('السطر بالفصول والمرحلة، والدرجة بعد التقييم', () => {
    expect(docLineAr({ chapters: { done: 4, total: 7 }, step: 0 }).line).toBe('وثيقة مبادرتك: 4 من 7 فصول أساسية · بناء الفصول');
    expect(docLineAr({ step: 2, score: 72 })).toEqual({ line: 'وثيقة مبادرتك: الاعتماد', score: 'درجتها 72 من 100' });
  });
});

describe('قبل التقديم', () => {
  it('ما بقي بأسمائه بقاعدة الخادم: فصول ناقصة ثم فحوص مانعة، والمحسِّنة حين لا يبقى غيرها والجاهزية دون حدها', () => {
    const checks = [{ title: 'فحص الاتساق', ok: false }, { title: 'فحص مانع', ok: false, blocking: true }, { title: 'س', ok: true }];
    expect(beforeSubmit({ sections: [sec('فصل الأثر', { complete: false }), sec('أ')], checks, readiness: 50, ready_min: 70 })).toEqual({ ready: false, left: ['فصل الأثر', 'فحص مانع'] });
    expect(beforeSubmit({ sections: [sec('أ')], checks: [checks[0]], readiness: 50, ready_min: 70 })).toEqual({ ready: false, left: ['فحص الاتساق'] });
  });
  it('جاهزة حين لا شيء باقٍ وبلغت الجاهزية حدها', () => {
    expect(beforeSubmit({ sections: [sec('أ')], checks: [], readiness: 80, ready_min: 70 }).ready).toBe(true);
  });
});

describe('الدرجة والموقع من الشهادة', () => {
  it('صندوق الدرجة بالعتبة', () => {
    expect(docScoreAr(72, 60)).toBe('درجة وثيقتك 72 من 100 · تجاوزت الحد (60)');
    expect(docScoreAr(55, 60)).toBe('درجة وثيقتك 55 من 100 · دون الحد (60)');
    expect(docScoreAr(null, 60)).toBe(null);
  });
  it('شرط في الصيغة 2، ووزن في الصيغة 1', () => {
    expect(docRoleAr(2, 30)).toBe('وثيقتك شرط من شروط شهادتك');
    expect(docRoleAr(1, 30)).toBe('30٪ من نتيجتك الختامية');
    expect(docRoleAr(1, null)).toBe(null);
  });
});

describe('سطر «ملخصك»', () => {
  it('المراحل ثم مهام المرحلة الحالية', () => {
    const cur = { key: 'b', status: 'open', items: [{ status: 'done' }, { status: 'open' }, { status: 'done' }] };
    const j = [{ key: 'a', status: 'done', items: [] }, cur, { key: 'c', status: 'locked', items: [] }];
    expect(summaryLineAr(j, cur)).toMatch(/^أنجزت 1 من 3 مراحل · في المرحلة الحالية 2 من 3 مهام$/);
  });
});

describe('عمود القيم الحالية', () => {
  it('المحتسب بقيمته وغيره «لم يُحتسب بعد»، ولا مجموع', () => {
    const c = passChecklist({ formula: 1, components: [{ key: 'continuous', label: 'الأداء المستمر', weight: 30, value: 78 }, { key: 'project', label: 'المشروع', weight: 30, value: null }], pass_cut: 70 });
    expect(currentValues(c)).toEqual({ continuous: 78, project: null });
    expect(howTitle(c)).toBe('كيف يُقيَّم عملك وأين أنت الآن');
    expect(howTitle(null)).toBe('كيف يُقيَّم عملك في نهاية البرنامج');
    const src = readFileSync('leaders-app/src/screens/HowEvaluated.jsx', 'utf8');
    expect(src).toContain('NOT_COUNTED_AR');
    expect(NOT_COUNTED_AR).toBe('لم يُحتسب بعد');
  });
});

describe('الشاشات', () => {
  const j = readFileSync('leaders-app/src/screens/Journey.jsx', 'utf8');
  const cp = readFileSync('leaders-app/src/screens/Capstone.jsx', 'utf8');
  it('«ملخصك» يقرأ رقم الحلقة نفسه وسطر الخادم', () => {
    expect(j).toMatch(/summary-card[\s\S]{0,400}fmtPct\(ringPercent\(me\)\)/);
    expect(j).toMatch(/<Row id="summary"[^\n]*fmtPct\(ringPercent\(me\)\)/);
    expect(j).toMatch(/data-testid="summary-doc">\{me\.doc_summary\.line\}/);
  });
  // الجاهزية رقم ثانوي في الحلقة وحدها (المرحلة 2)، و«قبل التقديم» رأس «ما بقي على وثيقتك»
  it('«قبل التقديم» والجاهزية ثانوية لا تقيس الجودة', () => {
    expect(cp).toMatch(/function Meter[\s\S]*READINESS_NOT_QUALITY_AR[\s\S]*\n}/);
    expect(cp).toMatch(/data-testid="before-submit"/);
    expect(cp).not.toMatch(/data-testid="before-readiness"/);
  });
});
