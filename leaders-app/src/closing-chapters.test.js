// المرحلة 2 (تصور صدق التجربة، اعتمده المالك 2026-11-30): الفصلان الختاميان مجموعة منفصلة بعد التقديم
import { describe, expect, it } from 'vitest';
import { chapterFlags, isClosingSection, submitTasks, trackProject } from '../../supabase/functions/leaders-api/capstone.js';
import { closingLine, closingTitle, spineSummary, unitsFor, whereOf } from '../../supabase/content/initiative-guide/v1/spine.js';
import { capstoneReport } from '../../src/lib/brand/capstone.js';

const sec = (key, extra = {}) => ({ id: key, key, title: key, complete: false, missing: 1, status: null, ...extra });

describe('الفصلان الختاميان', () => {
  it('المؤجل والختامي ليسا اختياريين', () => {
    expect(chapterFlags({ counted: false, deferred: true }, true)).toEqual({ optional: false, closing: true });
    expect(chapterFlags({ counted: false, later: true }, true).optional).toBe(false);
    expect(chapterFlags({ counted: false }, false)).toEqual({ optional: true });
    expect(chapterFlags({ counted: true }, false)).toEqual({ optional: false });
  });

  it('trackProject يفصل الفصول الأساسية عن الختاميين', () => {
    const models = [
      { key: 'initiative-charter', title_ar: 'بطاقة المبادرة', dimension: 'milestone', min_level: 'beginner', capstone_sort: 10, scopes: [], fields: [] },
      { key: 'impact-report', title_ar: 'تقرير الأثر', dimension: 'impact', min_level: 'beginner', capstone_sort: 160, scopes: [], fields: [] },
      { key: 'transformation-story', title_ar: 'قصة التحول', dimension: 'leadership', min_level: 'beginner', capstone_sort: 170, scopes: [], fields: [] },
    ];
    const all = (lv) => ({ milestone: lv, impact: lv, leadership: lv });
    const b = trackProject(models, all('beginner'), 'project', null);
    expect(b.chapters).toBe(1);
    expect(b.closing).toBe(2);
    expect(b.text).toContain('في فصل واحد وفصلين ختاميين بعد التنفيذ.');
    const a = trackProject(models, all('advanced'), 'project', null);
    expect(a.closing).toBe(0);
    expect(a.chapters).toBe(3);
  });

  it('الخط لا يرقّم الختاميين ولا يعدّهما في الإنجاز', () => {
    const list = [sec('a'), sec('b', { complete: true, status: 'submitted' }), sec('impact-report', { closing: true, deferred: true, opens_at: '2026-12-02' }), sec('transformation-story', { closing: true, deferred: true, opens_at: '2026-12-02' })];
    const items = unitsFor(list).flatMap((u) => u.items);
    expect(items.filter(isClosingSection).every((x) => x.n === null)).toBe(true);
    expect(items.filter((x) => !isClosingSection(x)).map((x) => x.n)).toEqual([1, 2]);
    expect(spineSummary(list).total).toBe(2);
    expect(whereOf(list, 'a')).toMatch(/^الفصل 1 من 2/);
    expect(whereOf(list, 'impact-report')).toBe('فصل ختامي بعد التنفيذ');
    const closing = list.filter(isClosingSection);
    expect(closingTitle(closing)).toBe('فصلان ختاميان بعد التنفيذ');
    expect(closingLine(closing)).toMatch(/^تكتبهما في الأسبوعين الأخيرين، من .+، ولا يغيران تقييم وثيقتك$/);
    expect(closingLine(closing)).not.toMatch(/[-–—]/);
    expect(closingLine(closing, true)).toContain('يكتبهما المشارك');
  });

  it('«بعد التنفيذ» يُخفى من قائمة ما بقي للوثيقة المقدمة', () => {
    const sections = [sec('impact-report', { deferred: true, opens_at: '2026-12-02' })];
    const base = { scope: 'project', initiative: 'م', sections, checks: [], readiness: 100, sponsor: 'x' };
    expect(submitTasks({ ...base, status: 'draft' }).deferred).toHaveLength(1);
    expect(submitTasks({ ...base, status: 'submitted' }).deferred).toHaveLength(0);
  });

  it('التصدير يعرض «يُستكمل بعد التنفيذ» للختامي الفارغ', () => {
    const doc = { meta: { initiative: 'مبادرة', readiness: 50 }, summary: '', sections: [
      { key: 'transformation-story', title: 'قصة التحول', dimension: 'leadership', later: true, optional: false, fields: [{ key: 'story', label: 'القصة', type: 'textarea', value: null }] },
    ], checks: [] };
    const html = capstoneReport(doc).html ?? capstoneReport(doc);
    const s = typeof html === 'string' ? html : JSON.stringify(html);
    expect(s).toContain('يُستكمل بعد التنفيذ');
    expect(s).toContain('ختامي بعد التنفيذ');
    expect(s).not.toContain('· اختياري');
  });
});
