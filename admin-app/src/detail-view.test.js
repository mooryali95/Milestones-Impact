import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { canResetBaseline, chapterCheck, chapterSummaryAr, FINAL_VIEW_AR, finalCompact, frameCriteria, journeyEmptyAr, nextStepAr } from '../../supabase/functions/leaders-api/detail-view.js';
import { JOURNEY_AR } from '../../supabase/functions/leaders-api/capstone-journey.js';
import { DECISION_WAITING_AR } from '../../supabase/functions/leaders-api/capstone.js';

const crit = [{ title: 'أ', anchor: 'مرساة أ' }, { title: 'ب', anchor: 'مرساة ب' }];

describe('قواعد عرض صفحة المبادرة من مصدر واحد (detail-view.js)', () => {
  it('معيار الإطار مرة واحدة لكل إطار مهما تكرر في فصوله', () => {
    expect(frameCriteria([{ criteria: crit }, { criteria: crit }, { criteria: [] }])).toEqual(['مرساة أ · مرساة ب']);
    expect(frameCriteria([{ criteria: crit }, { criteria: [{ anchor: 'آخر' }] }])).toEqual(['مرساة أ · مرساة ب', 'آخر']);
    expect(frameCriteria([])).toEqual([]);
  });
  it('شارة الفحص باسم الفحص الفاشل، ولا تظهر على فصل لم يبدأ', () => {
    const warn = [{ title: 'اتساق المؤشر' }, { title: 'الميزانية' }];
    expect(chapterCheck(warn, 'empty')).toBeNull();
    expect(chapterCheck([], 'writing')).toBeNull();
    expect(chapterCheck(warn.slice(0, 1), 'writing')).toEqual({ label: 'اتساق المؤشر', title: 'اتساق المؤشر', count: 1, titles: ['اتساق المؤشر'] });
    expect(chapterCheck(warn, 'done').label).toBe('اتساق المؤشر +1');
  });
  it('خلاصة القائمة: المكتملة من المطلوبة، وعدد ما فيه فحص', () => {
    const rows = [{ state: 'done' }, { state: 'done' }, { state: 'writing', check: { label: 'x' }, missing: 2 }, { state: 'empty', missing: 3 }, { state: 'done', optional: true }];
    expect(chapterSummaryAr(rows)).toBe('2 من 4 مكتملة · 1 قيد الكتابة · 1 لم يبدأ · 1 فيه فحص · 5 حقول ناقصة إجمالًا');
    expect(chapterSummaryAr([{ state: 'empty' }])).toBe('0 من 1 مكتملة · 1 لم يبدأ');
    expect(chapterSummaryAr([{ state: 'note' }, { state: 'done' }])).toBe('1 من 2 مكتملة · 1 فيه ملاحظة');
  });
  it('التقييم الختامي: سطر واحد قبل أي قياس، وشريط بأوزان البيانات بعده', () => {
    const comps = [{ key: 'a', label: 'أ', weight: 40, value: null }, { key: 'b', label: 'ب', weight: 60, value: null }];
    expect(finalCompact({ score: null, components: comps })).toEqual(expect.objectContaining({ mode: 'pending' }));
    expect(finalCompact(null, true).mode).toBe('hidden');
    expect(finalCompact(null).mode).toBe('missing');
    const z = finalCompact({ score: 40, components: [{ key: 'a', weight: 0, value: 1 }, { key: 'b', weight: 0, value: null }] });
    expect(z.segments.map((x) => x.share)).toEqual([50, 50]);
    const v = finalCompact({ score: 70, components: [{ ...comps[0], value: 80 }, comps[1]] });
    expect(v.mode).toBe('bar');
    expect(v.segments.map((x) => [x.share, x.measured])).toEqual([[40, true], [60, false]]);
    const w = finalCompact({ score: 50, components: [{ key: 'a', weight: 1, value: 1 }, { key: 'b', weight: 3, value: 2 }] });
    expect(w.segments.map((x) => x.share)).toEqual([25, 75]);
    expect(FINAL_VIEW_AR.pending).toBe('يُحسب بعد التقديم');
  });
  it('الخطوة التالية من decision_state وحده', () => {
    expect(nextStepAr(null)).toBe('');
    expect(nextStepAr({ line: 'أُرسلت للمراجعة', waiting_on: 'reviewer' }, DECISION_WAITING_AR)).toBe('ينتظر المراجع: أُرسلت للمراجعة');
    expect(nextStepAr({ line: 'معتمدة', waiting_on: 'none' }, DECISION_WAITING_AR)).toBe('معتمدة');
  });
  it('المسيرة الفارغة سطر واحد، وإعادة خط الأساس لا قبل وجوده', () => {
    expect(journeyEmptyAr({ items: [], baseline: null }, JOURNEY_AR)).toBe(`${JOURNEY_AR.empty} ${JOURNEY_AR.baselineMissing}`);
    expect(journeyEmptyAr({ items: [{}], baseline: null }, JOURNEY_AR)).toBeNull();
    expect(canResetBaseline({ baseline: null })).toBe(false);
    expect(canResetBaseline({ baseline: { at: 'x' } })).toBe(true);
  });
  it('شاشة الإدارة تقرأ القواعد من المصدر الواحد ولا تكررها', () => {
    const src = readFileSync(join(__dirname, 'screens/Capstones.jsx'), 'utf8');
    expect(src).toContain("from '../../../supabase/functions/leaders-api/detail-view.js'");
    expect(src).not.toContain("> فحص</span>");
    expect(src).not.toMatch(/\{crit && <small className="la-muted cps-crit-line">/);
  });
});
