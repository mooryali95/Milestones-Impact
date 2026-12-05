// فرق الخبراء للدفعة، المرحلة 1 (قرار المالك 2026-12-05): صياغة أدوار الفريق في اللوحة (team.js)، وفصل الواجبات في زر
// اعتماد النائب، والعدّ المميّز لفريق الدفعة، وتأكيد تغيير القائد. الخادم هو المرجع، وهذه إخفاء وشرح فقط
import { describe, expect, it } from 'vitest';
import { canApproveDeputy, canChangeRole, deputyState, enableBlockedAr, leadChangeAr, reachText, teamCount, teamNotice, teamRoleText, teamRoleTone } from './team.js';

const dep = (x = {}) => ({ display_role: 'deputy', deputy_approved_at: null, deputy_assigned_by: 'a@x.org', ...x });

describe('الدور الظاهر', () => {
  it('النص بالأسبقية من display_role، والنائب بحالته', () => {
    expect(teamRoleText({ display_role: 'lead' })).toBe('قائد الفريق');
    expect(teamRoleText({ display_role: 'group' })).toBe('خبير مجموعة');
    expect(teamRoleText({ display_role: 'reviewer' })).toBe('عضو اطلاع');
    expect(teamRoleText(dep())).toBe('نائب (بانتظار الاعتماد)');
    expect(teamRoleText(dep({ deputy_approved_at: '2026-12-01' }))).toBe('نائب (معتمد)');
    expect(teamRoleText({})).toBe('عضو اطلاع');
  });
  it('حالة النائب ولون الشارة', () => {
    expect(deputyState(dep())).toBe('pending');
    expect(deputyState(dep({ deputy_approved_at: 't' }))).toBe('approved');
    expect(deputyState({ display_role: 'reviewer' })).toBe(null);
    expect(teamRoleTone(dep())).toBe('warn');
    expect(teamRoleTone({ display_role: 'lead' })).toBe('ok');
  });
  it('«يقرّر لـN ويطّلع على M»', () => {
    expect(reachText({ decides_for: 3, sees: 10 })).toBe('يقرّر لـ3 مشاركين ويطّلع على 10 مشاركين');
    expect(reachText({ decides_for: 0, sees: 0 })).toBe('لا يقرّر لأحد ولا يطّلع');
    expect(reachText({ decides_for: 4, sees: 4 })).toBe('يقرّر لـ4 مشاركين');
    expect(reachText({ decides_for: 0, sees: 5 })).toBe('لا يقرّر لأحد ويطّلع على 5 مشاركين');
  });
});

describe('منتقي الدور', () => {
  it('للمحرر بعد الترحيل، ولا يظهر للقائد ولا لخبير المجموعة', () => {
    expect(canChangeRole({ display_role: 'reviewer' }, { canWrite: true, ready: true })).toBe(true);
    expect(canChangeRole(dep(), { canWrite: true, ready: true })).toBe(true);
    expect(canChangeRole({ display_role: 'lead' }, { canWrite: true, ready: true })).toBe(false);
    expect(canChangeRole({ display_role: 'group' }, { canWrite: true, ready: true })).toBe(false);
    expect(canChangeRole({ display_role: 'reviewer' }, { canWrite: false, ready: true })).toBe(false);
    expect(canChangeRole({ display_role: 'reviewer' }, { canWrite: true, ready: false })).toBe(false);
  });
});

describe('اعتماد النائب: فصل الواجبات', () => {
  const on = { canWrite: true, ready: true };
  it('من أسند الدور لا يعتمده، بحالات أحرف ومسافات مختلفة', () => {
    const r = canApproveDeputy(dep({ deputy_assigned_by: 'Ali@X.org' }), { ...on, me: ' ali@x.ORG ' });
    expect(r.ok).toBe(false);
    expect(r.why).toContain('لشخص ثانٍ');
  });
  it('النائب نفسه والقائد لا يعتمدان: الخادم يرسل approver_conflict', () => {
    expect(canApproveDeputy(dep({ approver_conflict: true }), { ...on, me: 'n@x.org' }).ok).toBe(false);
  });
  it('سحب الاعتماد لكل محرر ولو كان المُسنِد (كالخادم)', () => {
    const r = dep({ deputy_assigned_by: 'ali@x.org', deputy_approved_at: '2026-12-01', approver_conflict: true });
    expect(canApproveDeputy(r, { ...on, me: 'ali@x.org' }).ok).toBe(true);
  });
  it('مدير آخر يعتمد، والعارض لا، وقبل الترحيل لا', () => {
    expect(canApproveDeputy(dep(), { ...on, me: 'b@x.org' }).ok).toBe(true);
    expect(canApproveDeputy(dep(), { me: 'b@x.org', canWrite: false, ready: true }).ok).toBe(false);
    expect(canApproveDeputy(dep(), { me: 'b@x.org', canWrite: true, ready: false }).ok).toBe(false);
  });
  it('بلا مُسنِد معروف يُطلب إعادة الإسناد', () => {
    expect(canApproveDeputy(dep({ deputy_assigned_by: null }), { ...on, me: 'b@x.org' }).ok).toBe(false);
  });
  it('غير النائب لا زر له', () => {
    expect(canApproveDeputy({ display_role: 'reviewer' }, { ...on, me: 'b@x.org' })).toEqual({ ok: false, why: '' });
  });
});

describe('تنبيهات الدفعة والعدّ', () => {
  it('الدفعة المفتوحة: فريقها لا يطّلع، وقبل الترحيل: الأدوار غير مفعّلة', () => {
    expect(teamNotice({ is_default: true })).toContain('لا يطّلع');
    expect(teamNotice({ roles_ready: false })).toBe('الأدوار غير مفعّلة بعد.');
    expect(teamNotice({ roles_ready: true })).toBe('');
  });
  it('العدد مميّز: القائد في القائمة لا يُعدّ مرتين', () => {
    expect(teamCount({ team_expert_ids: ['a', 'b'], advisor_expert_id: 'a' })).toBe(2);
    expect(teamCount({ team_expert_ids: ['a'], advisor_expert_id: 'c' })).toBe(2);
    expect(teamCount({})).toBe(0);
  });
  it('تأكيد تغيير القائد يذكر بقاء السابق عضو اطلاع وسقوط اعتماد النائب', () => {
    expect(leadChangeAr('أ', 'ب', { approved: true })).toContain('عضو اطلاع');
    expect(leadChangeAr('أ', 'ب', { approved: true })).toContain('يسقط اعتماد النائب');
    expect(leadChangeAr('أ', 'ب', null)).not.toContain('النائب');
  });
});

describe('تفعيل اطلاع الفريق', () => {
  it('الدفعة المغلقة لا تُفعَّل، والإطفاء متاح', () => {
    expect(enableBlockedAr({ status: 'closed', team_enabled: false })).toContain('مغلقة');
    expect(enableBlockedAr({ status: 'closed', team_enabled: true })).toBe('');
    expect(enableBlockedAr({ status: 'active', team_enabled: false })).toBe('');
  });
});

// المرحلة 2ج: من يعتمد قرار الشهادة في الدفعة (اختيار واحد، بأسماء المالك)
import { POLICY_OPTIONS, policyChoice, policyStatusAr } from './team.js';
describe('من يعتمد قرار الشهادة', () => {
  it('ثلاث قيم بأسماء المالك وخيار الوراثة، بلا أغلبية', () => {
    expect(POLICY_OPTIONS.map(([k, t]) => [k, t])).toEqual([['program', 'كإعداد البرنامج'], ['any', 'أي عضو واحد'], ['lead', 'المسؤول وحده'], ['all', 'الجميع']]);
  });
  it('الحال: إلزام، موروث بطريقة البرنامج، مُعدَّل', () => {
    expect(policyStatusAr({ ready: false })).toBe('');
    expect(policyStatusAr({ ready: true, pending: true })).toMatch(/لم تُحدَّد بعد/);
    expect(policyStatusAr({ ready: true, policy: null, program_method: 'expert' })).toBe('موروث من البرنامج: خبير واحد.');
    expect(policyStatusAr({ ready: true, policy: { signers: 'lead' } })).toBe('مُعدَّل لهذه الدفعة: المسؤول وحده.');
    expect(policyChoice({ policy: null })).toBe('program');
    expect(policyChoice({ policy: { signers: 'all' } })).toBe('all');
  });
});

// المرحلة 2د: الفصل والحد الأدنى في شاشة الدفعة
import { MIN_EVALUATIONS_MAX, minEvaluationsAr, policyExtras, SEPARATION_OPTIONS } from './team.js';
describe('سياسة الدفعة: الفصل والحد الأدنى (2د)', () => {
  it('الافتراض warn و0، ويُقرأ المحفوظ', () => {
    expect(policyExtras({ policy: { signers: 'any' } })).toEqual({ separation: 'warn', min_evaluations: 0 });
    expect(policyExtras({ policy: { signers: 'any', separation: 'block', min_evaluations: 2 } })).toEqual({ separation: 'block', min_evaluations: 2 });
    expect(policyExtras(null)).toEqual({ separation: 'warn', min_evaluations: 0 });
  });
  it('خياران للفصل وحد حتى 5 بنص محايد', () => {
    expect(SEPARATION_OPTIONS.map(([k]) => k)).toEqual(['warn', 'block']);
    expect(MIN_EVALUATIONS_MAX).toBe(5);
    expect(minEvaluationsAr(0)).toBe('بلا حد');
    expect(minEvaluationsAr(2)).toMatch(/2/);
  });
});
