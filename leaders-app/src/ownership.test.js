import { describe, expect, it } from 'vitest';
import { ownerOf, OWNER_AR, OWNERS } from '../../supabase/functions/leaders-api/ownership.js';
import { COUNT_KINDS, slaOf } from '../../supabase/functions/leaders-api/expert-counts.js';
import { ROLE_AR } from '../../supabase/functions/leaders-api/labels.js';

const NOW = Date.parse('2026-12-21T12:00:00Z');
const ago = (d) => new Date(NOW - d * 864e5).toISOString();
const own = (x) => ownerOf({ kind: 'model_gate', reviewer_id: 'e1', ...x }, NOW);

describe('سلّم الملكية: المراجع في المهلة، ثم المشرف العام، ثم الإدارة بعد ضعفها', () => {
  it('الحدود من مهلة النوع نفسها لكل نوع له مهلة', () => {
    const timed = Object.keys(COUNT_KINDS).filter((k) => Number.isFinite(slaOf(k)));
    expect(timed.length).toBeGreaterThan(2);
    for (const kind of timed) {
      const s = slaOf(kind);
      expect(own({ kind, at: ago(0) }), kind).toBe('reviewer');
      expect(own({ kind, at: ago(s) }), kind).toBe('reviewer');
      expect(own({ kind, at: ago(s + 1) }), kind).toBe('supervisor');
      expect(own({ kind, at: ago(2 * s) }), kind).toBe('supervisor');
      expect(own({ kind, at: ago(2 * s + 1) }), kind).toBe('admin');
    }
  });
  it('بلا مراجع: المشرف من اليوم الأول، والإدارة بعد ضعف المهلة كغيره', () => {
    expect(own({ reviewer_id: null, at: ago(0) })).toBe('supervisor');
    expect(own({ reviewer_id: null, at: ago(2 * slaOf('model_gate') + 1) })).toBe('admin');
  });
  it('ما أُحيل إلى فريق البرنامج صراحة عند الإدارة ولو في مهلته', () => {
    expect(own({ review_owner: 'team', at: ago(0) })).toBe('admin');
    expect(own({ review_owner: 'expert', at: ago(0) })).toBe('reviewer');
  });
  it('نوع بلا مهلة أو تاريخ لا يُقرأ لا يصعد بالزمن، ومهلة صريحة تُحترم', () => {
    expect(own({ kind: 'unknown', at: ago(90) })).toBe('reviewer');
    expect(own({ at: 'ليس تاريخًا' })).toBe('reviewer');
    expect(own({ at: null, reviewer_id: null })).toBe('supervisor');
    expect(own({ kind: 'unknown', sla: 1, at: ago(2) })).toBe('supervisor');
  });
  it('أسماء الملّاك من مسرد الأدوار', () => {
    expect(Object.keys(OWNER_AR)).toEqual([...OWNERS]);
    expect(OWNER_AR.supervisor).toBe(ROLE_AR.supervisor);
    expect([ROLE_AR.advisor, ROLE_AR.supervisor, ROLE_AR.org]).toEqual(['مستشار الدفعة', 'المشرف العام', 'مسؤول الجهة']);
  });
});
