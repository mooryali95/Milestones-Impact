import { describe, expect, it } from 'vitest';
import { personalCohort, stageWindows } from '../../supabase/functions/leaders-api/stage-windows.js';
import { journeyMap } from '../../supabase/functions/leaders-api/journey-map.js';

const stages = [
  { key: 'a', title_ar: 'أ', duration_days: 7, sort: 1 },
  { key: 'b', title_ar: 'ب', duration_days: 7, sort: 2 },
];
const cohort = { starts_on: '2026-11-10', ends_on: '2026-12-31' };

describe('personalCohort (C2)', () => {
  it('starts the plan on the join day for a late joiner', () => {
    expect(personalCohort(cohort, '2026-11-29T08:00:00Z').starts_on).toBe('2026-11-29');
    expect(stageWindows(stages, personalCohort(cohort, '2026-11-29')).a.from).toBe('2026-11-29');
  });
  it('keeps the cohort as is for early joiners, open cohorts and missing dates', () => {
    expect(personalCohort(cohort, '2026-11-01')).toBe(cohort);
    expect(personalCohort(cohort, '2026-11-10')).toBe(cohort);
    expect(personalCohort({ ...cohort, is_default: true }, '2026-11-29').starts_on).toBe('2026-11-10');
    expect(personalCohort(cohort, null)).toBe(cohort);
    expect(personalCohort({}, '2026-11-29')).toEqual({});
  });
  it('the sponsor map does not count a late joiner as late on day one', () => {
    const person = (id, created_at) => ({ id, name: id, status: 'active', created_at, journey: [{ key: 'a', status: 'active' }, { key: 'b', status: 'locked' }] });
    const m = journeyMap({ stages, cohort, today: '2026-11-29', people: [person('early', '2026-11-10'), person('late', '2026-11-29')], roster: true });
    const row = m.stages.find((s) => s.key === 'a');
    expect(row.late).toBe(1);
    expect(m.members.find((x) => x.id === 'late').state).not.toBe('late');
    expect(row.window.from).toBe('2026-11-10');
  });
});
