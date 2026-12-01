import { describe, expect, it } from 'vitest';
import { accountState, facts, filterAccounts, membersAr, projectsAr } from './eco-tool.js';

describe('تبويبا المخطِّط وSSPDF: المنطق', () => {
  it('العدّ بصيغته العربية', () => {
    expect([0, 1, 2, 5].map(projectsAr)).toEqual(['لا مشاريع', 'مشروع واحد', 'مشروعان', '5 مشاريع']);
    expect([1, 2, 3].map(membersAr)).toEqual(['عضو واحد', 'عضوان', '3 أعضاء']);
  });
  it('أرقام الرأس من المجاميع، وغيابها أصفار', () => {
    expect(facts('planner', { accounts: 2, approved: 1, pending: 1, projects: 15, shares: 0 }).map(([n]) => n)).toEqual([2, 1, 1, 15, 0]);
    expect(facts('sspdf', null).map(([n]) => n)).toEqual([0, 0, 0, 0]);
  });
  it('حالة الحساب: المخطِّط بالاعتماد والدور، وSSPDF بما يديره', () => {
    expect(accountState('planner', { status: 'approved', role: 'owner' })).toBe('معتمد · مالك');
    expect(accountState('planner', { status: 'pending', role: 'member' })).toBe('معلّق · عضو');
    expect(accountState('sspdf', { admin_of: 2 })).toBe('يدير مشروعان');
    expect(accountState('sspdf', { admin_of: 0 })).toBe('عضو');
  });
  it('البحث بالبريد', () => {
    const people = [{ email: 'sara@x.sa' }, { email: 'omar@x.sa' }];
    expect(filterAccounts(people, ' SARA ')).toEqual([{ email: 'sara@x.sa' }]);
    expect(filterAccounts(people, '')).toHaveLength(2);
  });
});
