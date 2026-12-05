// فرق الخبراء للدفعة، المرحلة 1 (قرار المالك 2026-12-05): المحلّل الخالص roleFor بكل حالاته، والدور الظاهر وترتيبه في teamRows،
// وصفة النائب: «المستشار» لما يقرؤه المشارك والراعي، و«نائب قائد الفريق» في السجل والإدارة، وdeputy بين صفات الاعتماد
import { describe, expect, it } from 'vitest';
import { canDecide, canSee, roleFor, TEAM_ROLES, teamRows } from '../../supabase/functions/leaders-api/logic.js';
import { DECIDER_AR, DOER_AR, DOER_KINDS, doerAr, doerKind, isAdvisorKind, NOT_DECIDER_AR, TEAM_ROLE_AR } from '../../supabase/functions/leaders-api/labels.js';
import { APPROVAL_ROLES } from '../../supabase/functions/leaders-api/capstone-path.js';

const cohort = { id: 'c', advisor_expert_id: 'L', team_enabled: true, status: 'running', is_default: false };
const dep = { team_role: 'deputy', deputy_approved_at: '2026-11-01T00:00:00Z' };

describe('roleFor', () => {
  it('المقرِّر الفعلي قائد في كل حال، ولو كانت الدفعة غير مفعّلة', () => {
    expect(roleFor({ expertId: 'L', decider: { id: 'L', via: 'cohort' }, cohort: { ...cohort, team_enabled: false } })).toBe('lead');
    expect(roleFor({ expertId: 'G', decider: { id: 'G', via: 'group' }, cohort })).toBe('lead');
  });
  it('الدفعة غير المفعّلة أو المغلقة أو المفتوحة: لا اطلاع', () => {
    for (const c of [{ ...cohort, team_enabled: false }, { ...cohort, status: 'closed' }, { ...cohort, is_default: true }, null]) {
      expect(roleFor({ expertId: 'R', decider: { id: 'L', via: 'cohort' }, cohort: c, membership: { team_role: 'reviewer' } })).toBe(null);
    }
  });
  it('قائد الدفعة والمشارك في مجموعة لها خبير: عضو اطلاع', () => {
    expect(roleFor({ expertId: 'L', decider: { id: 'G', via: 'group' }, cohort })).toBe('reviewer');
  });
  it('النائب المعتمد يقرّر حيث يقرّر قائد الدفعة وحده', () => {
    expect(roleFor({ expertId: 'D', decider: { id: 'L', via: 'cohort' }, cohort, membership: dep })).toBe('deputy_approved');
    expect(roleFor({ expertId: 'D', decider: { id: 'G', via: 'group' }, cohort, membership: dep })).toBe('reviewer');
    expect(roleFor({ expertId: 'D', decider: { id: 'S', via: 'fallback' }, cohort, membership: dep })).toBe('reviewer');
    expect(roleFor({ expertId: 'D', decider: null, cohort, membership: dep })).toBe('reviewer');
  });
  it('النائب غير المعتمد deputy، والعضو reviewer، ومن ليس في الفريق null، والمستبعد null', () => {
    expect(roleFor({ expertId: 'D', decider: { id: 'L', via: 'cohort' }, cohort, membership: { team_role: 'deputy' } })).toBe('deputy');
    expect(roleFor({ expertId: 'R', decider: { id: 'L', via: 'cohort' }, cohort, membership: { team_role: 'reviewer' } })).toBe('reviewer');
    expect(roleFor({ expertId: 'X', decider: { id: 'L', via: 'cohort' }, cohort, membership: null })).toBe(null);
    expect(roleFor({ expertId: 'D', decider: { id: 'L', via: 'cohort' }, cohort, membership: dep, excluded: new Set(['D']) })).toBe(null);
  });
  it('canDecide للقائد والنائب المعتمد وحدهما، وcanSee لكل دور', () => {
    expect(['lead', 'deputy_approved', 'deputy', 'reviewer', null].map(canDecide)).toEqual([true, true, false, false, false]);
    expect(['lead', 'deputy_approved', 'deputy', 'reviewer', null].map(canSee)).toEqual([true, true, true, true, false]);
    expect(TEAM_ROLES).toEqual(['deputy', 'reviewer']);
  });
});

describe('teamRows: الدور الظاهر بالأسبقية', () => {
  it('قائد، ثم نائب، ثم خبير مجموعة، ثم عضو اطلاع، ولا يؤخذ من العمود وحده', () => {
    const rows = teamRows(cohort, [{ expert_id: 'R' }, { expert_id: 'G', team_role: 'reviewer' }, { expert_id: 'D', team_role: 'deputy', deputy_approved_at: 'x' }, { expert_id: 'L', team_role: 'reviewer' }],
      [{ id: 'g', name: 'م', advisor_expert_id: 'G' }]);
    expect(rows.map((r) => [r.expert_id, r.display_role])).toEqual([['L', 'lead'], ['D', 'deputy'], ['G', 'group'], ['R', 'reviewer']]);
    expect(rows.find((r) => r.expert_id === 'D').deputy_approved_at).toBe('x');
    expect(rows.find((r) => r.expert_id === 'R').team_role).toBe('reviewer');
  });
});

describe('صفة النائب في النصوص', () => {
  it('المشارك والراعي يقرآن «المستشار»، والسجل «نائب قائد الفريق»، ولا undefined', () => {
    expect(DOER_KINDS).toContain('deputy');
    expect(doerKind('deputy')).toBe('deputy');
    expect(DOER_AR.deputy).toBe(DOER_AR.advisor);
    expect(doerAr('deputy')).toBe('المستشار');
    expect(DECIDER_AR.deputy).toBe('نائب قائد الفريق');
    expect(isAdvisorKind('deputy') && isAdvisorKind('advisor') && !isAdvisorKind('admin')).toBe(true);
    expect(APPROVAL_ROLES).toContain('deputy');
    expect(TEAM_ROLE_AR.reviewer).toBe('عضو اطلاع');
    for (const v of Object.values(NOT_DECIDER_AR)) expect(v).not.toMatch(/undefined/);
  });
});
