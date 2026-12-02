// إثبات الحجم بالشروط المشتركة (تصور صفحة المبادرات، المرحلة 3): التركيبة نفسها التي يمشيها اختبار الخادم
// (initiative_list_scale_test.ts): 1000 و5000 صف على 5 جهات و3 دفعات وكل المراحل، بشكل الصف المحسوب على الخادم
import { describe, expect, it } from 'vitest';
import { CAP_FLAGS, facetCounts, passes, predicates, READY_BANDS, sortInitiatives } from '../../supabase/functions/leaders-api/capstone-views.js';
import { INITIATIVE_STAGE_KEYS } from '../../supabase/functions/leaders-api/capstone-stage.js';
import { capQuery, serverSort } from './screens/Capstones.jsx';

const id = (i) => `00000000-0000-4000-8000-${String(1000000 + i).padStart(12, '0')}`;
function fixture(n) {
  const rows = [];
  for (let i = 1; i <= n; i++) {
    const stage = INITIATIVE_STAGE_KEYS[i % INITIATIVE_STAGE_KEYS.length];
    const pid = id(i);
    const measured = !['not_started', 'card'].includes(stage);
    rows.push({
      participant_id: pid, full_name: `قائد ${String(i).padStart(5, '0')}`, org_id: `o${i % 5}`, cohort_id: i % 4 ? `c${i % 3}` : null, scope: 'project',
      initiative_stage: stage, readiness: measured ? parseInt(pid.slice(-3), 10) % 101 : null,
      submitted_at: measured && stage !== 'chapters' ? new Date(Date.UTC(2026, 10, 1 + (i % 30))).toISOString() : null,
      waited_days: ['submitted', 'returned', 'accepted', 'sponsor'].includes(stage) ? i % 20 : null,
      reviewer: i % 7 ? { state: 'assigned' } : { state: 'none' }, reviewer_id: i % 7 ? 'e1' : null,
      sponsor_state: stage === 'sponsor' ? (i % 2 ? 'pending' : 'expired') : null, status: stage === 'sponsor' ? 'accepted' : stage,
      decided: ['returned', 'accepted', 'sponsor', 'approved'].includes(stage), decided_by: null, score: ['accepted', 'sponsor', 'approved'].includes(stage) ? 60 + (i % 40) : null,
    });
  }
  return rows;
}

describe.each([1000, 5000])('الحجم %i بالشروط المشتركة', (n) => {
  const rows = fixture(n);
  it('مجموع المراحل يساوي الكل بلا فلتر مرحلة، وكل علم يساوي طول فلتره', () => {
    const c = facetCounts(rows, predicates({}));
    expect(Object.values(c.stages).reduce((a, x) => a + x, 0)).toBe(n);
    expect(Object.values(c.stages).every((x) => x > 0)).toBe(true);
    for (const f of CAP_FLAGS) {
      const p = predicates({ flag: f.key });
      expect(c.flags[f.key]).toBe(rows.filter((x) => passes(p, x)).length);
    }
  });
  it('العدادات الوجهية: فلتر المرحلة لا يغيّر عدادات المراحل، وفلتر الجهة يغيّرها ومجموعها طوله', () => {
    const all = facetCounts(rows, predicates({}));
    expect(facetCounts(rows, predicates({ stage: 'submitted' })).stages).toEqual(all.stages);
    const org = predicates({ org: 'o1' });
    const c = facetCounts(rows, org);
    expect(Object.values(c.stages).reduce((a, x) => a + x, 0)).toBe(rows.filter((x) => passes(org, x)).length);
  });
  it('الجاهزية: الشرائح تقسم المقيس وحده، وما لم يُقس خارجها وآخر الترتيب', () => {
    const measured = rows.filter((x) => x.readiness != null).length;
    const sum = Object.keys(READY_BANDS).reduce((a, b) => a + rows.filter((x) => passes(predicates({ ready: b }), x)).length, 0);
    expect(sum).toBe(measured);
    const s = sortInitiatives(rows, '-ready');
    expect(s.slice(measured).every((x) => x.readiness == null)).toBe(true);
  });
  it('الترتيب مستقر وحتمي، والمشي بصفحات 50 يعيد N معرّفًا فريدًا', () => {
    for (const sort of ['ready', '-ready', 'name', 'waited', '-at', 'score']) {
      const a = sortInitiatives(rows, sort).map((x) => x.participant_id);
      const b = sortInitiatives([...rows].reverse(), sort).map((x) => x.participant_id);
      expect(a).toEqual(b);
    }
    const s = sortInitiatives(rows, 'ready');
    const seen = [];
    for (let p = 0; p * 50 < s.length; p++) seen.push(...s.slice(p * 50, p * 50 + 50).map((x) => x.participant_id));
    expect(new Set(seen).size).toBe(n);
  });
});

describe('الشاشة: الجاهزية في الجسم (المرحلة 1ب)، والخادم يقرر إظهارها', () => {
  it('ready وترتيبها يُرسلان، ومفاتيح المتصفح القديمة تُترجم', () => {
    expect(capQuery({ ready: '80p', sort: '-ready' })).toMatchObject({ ready: '80p', sort: '-ready' });
    expect(serverSort('lead')).toBe('name');
    expect(serverSort('bogus')).toBe('');
  });
});
