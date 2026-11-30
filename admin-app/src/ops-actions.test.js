import { describe, expect, it } from 'vitest';
import { opsVerdict, uncoveredActions, FALLBACK_SETTING_HREF } from '../../supabase/functions/leaders-api/ops-health.js';

describe('طريق الإصلاح في عطل المحكّمين', () => {
  it('names the cohorts of those with nobody, most first, with a link to each cohort file', () => {
    expect(uncoveredActions([{ id: 'c1', name: 'دفعة سفراء', n: 6 }, { id: null, name: null, n: 3 }])).toEqual([
      { label: '«دفعة سفراء»: 6', href: '#/leaders/programs/c1' },
      { label: 'بلا دفعة: 3', href: null },
    ]);
    expect(uncoveredActions(null)).toEqual([]);
  });
  it('both coverage issues carry their fix, and the settings link appears once', () => {
    const v = opsVerdict({ coverage: { fallback: 'unset', nobody: 9, nobody_cohorts: [{ id: 'c1', name: 'سفراء', n: 9 }] } });
    const fb = v.issues.find((i) => i.key === 'fallback_advisor');
    const un = v.issues.find((i) => i.key === 'uncovered');
    expect(fb.actions).toEqual([{ label: 'اضبطه الآن', href: FALLBACK_SETTING_HREF }]);
    expect(un.actions).toEqual([{ label: '«سفراء»: 9', href: '#/leaders/programs/c1' }]);
    const ok = opsVerdict({ coverage: { fallback: 'ok', nobody: 2, nobody_cohorts: [{ id: 'c2', name: 'ب', n: 2 }] } });
    expect(ok.issues.find((i) => i.key === 'uncovered').actions.map((x) => x.href)).toEqual(['#/leaders/programs/c2', FALLBACK_SETTING_HREF]);
  });
});
