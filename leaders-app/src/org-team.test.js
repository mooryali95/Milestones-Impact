// فريق الدفعة والجهة في نقطة واحدة (تصور ربط الخبراء والمجموعات بالجهة v1، الخيار ج، باعتماد المالك 2026-11-11).
// المرحلة 1: الدفعة نقطة الربط، والفريق يُقرأ من مصادره الثلاثة القائمة بلا ترحيل، والحمل تنبيه لا منع،
// ونموذج «تحرير» الدفعة لم يعد يكتب الفريق ولا المستشار (مصدر واحد للتحرير).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { assignmentScopeAr, capacityOf, coordTeamView, EXPERT_APPROVED, expertAssignments, matchScore, servedBy, teamCoverage, teamRows } from '../../supabase/functions/leaders-api/logic.js';
import { expertRoleAr } from '../../supabase/functions/leaders-api/labels.js';
import { cohortFields, cohortToForm, formToCohort } from '../../admin-app/src/methodology.js';
import { APPROVED, coverageNotes, loadText, rankForAdd, roleAr, scopeText } from '../../admin-app/src/team.js';

const root = join(__dirname, '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');

describe('فريق الدفعة من مصادره الثلاثة', () => {
  const cohort = { id: 'c1', advisor_expert_id: 'adv' };
  const team = [{ expert_id: 't1', created_at: '2026-11-01', added_by: 'a@x' }, { expert_id: 'g1' }];
  const groups = [{ id: 'G1', name: 'المجموعة 1', advisor_expert_id: 'g1' }, { id: 'G2', name: 'المجموعة 2', advisor_expert_id: null }];
  it('صف واحد لكل خبير بكل ما يحمله، والمستشار أولًا ثم خبراء المجموعات', () => {
    const rows = teamRows(cohort, team, groups);
    expect(rows.map((r) => r.expert_id)).toEqual(['adv', 'g1', 't1']);
    expect(rows[0]).toMatchObject({ advisor: true, member: false, groups: [] });
    expect(rows[1]).toMatchObject({ advisor: false, member: true, groups: [{ id: 'G1', name: 'المجموعة 1' }] });
    expect(rows[2]).toMatchObject({ member: true, added_by: 'a@x' });
    expect(scopeText(rows[0])).toBe('المستشار الأساسي للدفعة');
    expect(scopeText(rows[1])).toBe('خبير المجموعة 1');
    expect(scopeText(rows[2])).toBe('عضو فريق الدفعة');
    // مصدر واحد: سطر اللوحة هو سطر بريد التكليف وبوابة الخبير
    expect(scopeText).toBe(assignmentScopeAr);
  });
  it('التغطية والخدمة بقاعدة الصلاحية نفسها (effectiveAdvisorId): خبير المجموعة غير المعتمد يعيد أعضاءها لمستشار الدفعة', () => {
    const members = [{ id: 'p1', group_id: 'G1' }, { id: 'p2', group_id: 'G1' }, { id: 'p3', group_id: 'G2' }, { id: 'p4', group_id: null }];
    expect(servedBy(cohort, members, groups, ['adv', 'g1'])).toEqual({ g1: 2, adv: 2 });
    expect(servedBy(cohort, members, groups, ['adv'])).toEqual({ adv: 4 });
    expect(teamCoverage(cohort, members, groups, ['adv', 'g1'])).toEqual({ members: 4, without_advisor: 0, groups: 2, groups_without_expert: 1, ungrouped: 1 });
    // بلا مستشار معتمد للدفعة: من ليس لمجموعته خبير يبقى بلا مستشار فعلي، فتُنبَّه الإدارة
    const cv = teamCoverage({ advisor_expert_id: null }, members, groups, ['g1']);
    expect(cv.without_advisor).toBe(2);
    expect(coverageNotes(cv)).toEqual(['مشاركان بلا مستشار فعلي (تراجع الإدارة أعمالهم)', 'مجموعة واحدة بلا خبير، فيتبع أعضاؤها مستشار الدفعة', 'مشارك واحد بلا مجموعة']);
  });
  it('تكليفات الخبير: سطر لكل دفعة بكل ما يحمله فيها، وغير المغلقة أولًا', () => {
    const cohorts = [
      { id: 'c1', name: 'دفعة أ', status: 'running', starts_on: '2026-03-01', advisor_expert_id: 'e' },
      { id: 'c2', name: 'دفعة ب', status: 'closed', starts_on: '2026-09-01', advisor_expert_id: null },
      { id: 'c3', name: 'دفعة ج', status: 'open', starts_on: '2026-10-01', advisor_expert_id: null },
    ];
    const list = expertAssignments('e', cohorts, [{ cohort_id: 'c1', expert_id: 'e' }, { cohort_id: 'c2', expert_id: 'e' }, { cohort_id: 'c3', expert_id: 'x' }],
      [{ id: 'G', cohort_id: 'c3', name: 'المجموعة 4', advisor_expert_id: 'e' }]);
    expect(list.map((a) => [a.cohort, a.advisor, a.member, a.groups.map((g) => g.name)])).toEqual([
      ['دفعة ج', false, false, ['المجموعة 4']], ['دفعة أ', true, true, []], ['دفعة ب', false, true, []]]);
  });
});

describe('السعة: تنبيه في الفريق، والقاعدة نفسها في الترشيح', () => {
  it('capacityOf مصدر واحد: الترشيح يقرؤه', () => {
    const e = { weekly_hours: 4, load: { requests: 3, upcoming: 1 } };
    expect(capacityOf(e)).toEqual({ hours: 4, used: 4, full: true });
    expect(capacityOf({ weekly_hours: 0, load: { requests: 9 } }).full).toBe(false);
    expect(matchScore(e, { role: 'coach' }).full).toBe(true);
    expect(matchScore({ ...e, weekly_hours: 5 }, { role: 'coach' }).full).toBe(false);
  });
  it('الحمل يُقال بنظرة، والممتلئ يبقى في قائمة الإضافة بعد غيره ولا يُحجب', () => {
    expect(loadText({ hours: 6, used: 7, full: true, cohorts: 2 })).toBe('الحمل 7/6 ساعة أسبوعيًا · مكلّف في دفعتين');
    expect(loadText({ hours: 0, used: 0, cohorts: 0 })).toBe('لم يعلن ساعاته الأسبوعية · بلا تكليف في دفعة قائمة');
    const experts = [
      { id: 'a', full_name: 'أحمد', status: 'active', roles: ['coach'], load: { full: true, used: 9 } },
      { id: 'b', full_name: 'بدر', status: 'active', roles: ['assessor'], load: { used: 0 } },
      { id: 'c', full_name: 'جود', status: 'active', roles: ['coach'], load: { used: 2 } },
    ];
    expect(rankForAdd(experts, { role: 'coach' }).map((e) => e.id)).toEqual(['c', 'a', 'b']);
    expect(rankForAdd(experts, { q: 'بدر' }).map((e) => e.id)).toEqual(['b']);
  });
  it('الخادم لا يرفض الإضافة لامتلاء السعة: يعيد over للتنبيه', () => {
    const src = read('supabase/functions/leaders-api/team.ts');
    const add = src.slice(src.indexOf('export async function teamAdd'), src.indexOf('async function orgName'));
    expect(add).toMatch(/over: !!load\?\.full/);
    expect(add).not.toMatch(/full\)? throw|if \(load\?\.full\)/);
  });
});

describe('نقطة واحدة للتحرير، بلا ترحيل ولا مساس بالصلاحية', () => {
  it('نموذج «تحرير» الدفعة لا يعرض المستشار ولا الفريق ولا يرسلهما', () => {
    const names = cohortFields({ orgs: [], programs: [], experts: [{ id: 'e', full_name: 'س' }], team: true }).map((f) => f.name);
    expect(names).not.toContain('advisor_expert_id');
    expect(names).not.toContain('team_expert_ids');
    // دفعة قائمة بفريقها: حفظ النموذج كان يعيد إرسال الفريق المقروء عند فتحه، فيمحو ما أُضيف من التبويب بعده
    const sent = formToCohort(cohortToForm({ id: 'c1', name: 'د', advisor_expert_id: 'adv', team_expert_ids: ['t1'], team_ready: true, delivery: {} }));
    expect(sent).not.toHaveProperty('advisor_expert_id');
    expect(sent).not.toHaveProperty('team_expert_ids');
  });
  it('الأفعال مسجّلة: القراءة للجميع، والكتابة بغلاف writer', () => {
    const index = read('supabase/functions/leaders-api/index.ts');
    expect(index).toContain("'admin.cohort-team': (a, b) => TM.cohortTeam(b, a)");
    expect(index).toContain("'admin.org-team': (_a, b) => TM.orgTeam(b)");
    expect(index).toContain("'admin.team-add': (a, b) => A.writer(a, TM.teamAdd, b)");
    expect(index).toContain("'admin.team-remove': (a, b) => A.writer(a, TM.teamRemove, b)");
  });
  it('team.ts يكتب في المصادر القائمة وحدها، ولا يمس نطاق المستشار (advisor.ts)', () => {
    const src = read('supabase/functions/leaders-api/team.ts');
    const tables = [...src.matchAll(/db\.from\('([a-z_]+)'\)\.(?:insert|upsert|update|delete)/g)].map((m) => m[1]);
    expect([...new Set(tables)].sort()).toEqual(['cohort_experts', 'cohort_groups', 'cohorts']);
    expect(src).not.toMatch(/myParticipantIds\(|groupScoped\(|from '\.\/advisor\.ts'/);
    // المدعو لا يُعيَّن مستشارًا ولا خبير مجموعة قبل اعتماده، والمعتمد يُكلَّف بدور من ملفه
    expect(src).toMatch(/if \(scope !== 'cohort'\) throw new Fail\('المدعو الجديد يُضاف إلى الفريق أولًا/);
    expect(src).toMatch(/if \(!\(e\.roles \|\| \[\]\)\.includes\(role\)\) throw new Fail/);
    // خدمة الرحلة وحدها تُضاف (journeyApproved)، وعضو اللجنة بلا دور يُرد بسببه
    expect(src).toMatch(/if \(!journeyApproved\(e\)\) throw new Fail/);
  });
});

describe('مصدر واحد لحالات الخبير المعتمد ولاسم الدور', () => {
  it('اللوحة تقرأ EXPERT_APPROVED وexpertRoleAr نفسيهما', () => {
    expect(APPROVED).toBe(EXPERT_APPROVED);
    expect(EXPERT_APPROVED).toEqual(['active', 'paused']);
    expect(roleAr).toBe(expertRoleAr);
  });
  it('منسق الجهة لا يرى خبيرًا غير معتمد بالقائمة نفسها', () => {
    const rows = teamRows({ advisor_expert_id: 'a' }, [{ expert_id: 'b' }], []);
    const v = coordTeamView({ cohort: { name: 'د' }, rows, experts: [{ id: 'a', full_name: 'أ', status: 'invited', roles: ['advisor'] }, { id: 'b', full_name: 'ب', status: 'paused', roles: ['coach'], email: 'x@y' }], groups: [], members: [] }, { team: true });
    expect(v.advisor).toBeNull();
    expect(v.team).toEqual([{ full_name: 'ب', title: null, roles: ['coach'], groups: [] }]);
  });
});

import { readFileSync as readTeam } from 'node:fs';
describe('تعيين المراجع يُبلغه بما ينتظره من كل طريق (طلب المالك 2026-11-30)', () => {
  const src = readTeam('supabase/functions/leaders-api/team.ts', 'utf8');
  it('التعيين من «الفريق والمجموعات» (مستشار الدفعة أو خبير المجموعة) يعيد إشعار الوثائق اليتيمة', () => {
    expect(src).toMatch(/if \(scope === 'advisor' \|\| scope === 'group'\) await renotifyAfterAssign\(c\.id, e\.id\);/);
  });
  it('تعيين محكّم الجهة يعيده لكل دفعة تغيّر محكّمها', () => {
    expect(src).toMatch(/for \(const id of changed\) await renotifyAfterAssign\(id, e\.id\);/);
    expect(src).toMatch(/renotifyOrphans\(\{ cohortId, expertId \}\)/);
  });
});

import { advisorChoices, newCohortAdvisorAr, ORG_DEFAULT_ADVISOR_HELP_AR, orgDefaultGains, orgDefaultResultAr } from '../../admin-app/src/team.js';
describe('المستشار الافتراضي للجهة (الخيار أ، 2026-12-12)', () => {
  const src = readTeam('supabase/functions/leaders-api/team.ts', 'utf8');
  it('الخادم يكتب على الدفعة التي بلا مستشار وحدها، بشرط في الكتابة نفسها، ولا يستبدل مستشارًا قائمًا', () => {
    expect(src).toMatch(/change: e && !c\.advisor_expert_id \? 'set' : 'keep'/);
    expect(src).toMatch(/\.is\('advisor_expert_id', null\)/);
    expect(src).not.toMatch(/'replace'/);
  });
  it('القائمة خبراء الرحلة المعتمدون الذين يحملون دور «مستشار» وحدهم (canAdvise)', () => {
    expect(advisorChoices([{ id: 'a', full_name: 'أ', status: 'active', roles: ['advisor'] }, { id: 'b', full_name: 'ب', status: 'invited', roles: ['advisor'] }, { id: 'c', full_name: 'ج', status: 'active', roles: [] }, { id: 'd', full_name: 'د', status: 'active', roles: ['coach'] }]))
      .toEqual([{ id: 'a', full_name: 'أ' }]);
  });
  it('ما يأخذه: الدفعات غير المغلقة بلا مستشار، لا المفتوحة العامة ولا المغلقة ولا التي لها مستشار', () => {
    const gains = orgDefaultGains([{ id: 1, status: 'open' }, { id: 2, status: 'running', advisor_expert_id: 'x' }, { id: 3, status: 'closed' }, { id: 4, status: 'open', is_default: true }]);
    expect(gains.map((c) => c.id)).toEqual([1]);
    expect(orgDefaultResultAr({ changed: 2 })).toBe('وكُتب المستشار على 2 دفعات ليس لها مستشار');
    expect(orgDefaultResultAr({ changed: 0 })).toBe('');
  });
  it('نص المساعدة كما اعتمده المالك، وسطر معالج الدفعة الجديدة باسم المستشار', () => {
    expect(ORG_DEFAULT_ADVISOR_HELP_AR).toBe('تأخذه دفعات الجهة الجديدة تلقائيًا، ويُكتب على دفعاتها المفتوحة التي ليس لها مستشار. لا يُستبدل مستشار عيّنته لدفعة.');
    expect(newCohortAdvisorAr({ default_advisor: { id: 'a', full_name: 'سارة' } })).toContain('سارة');
    expect(newCohortAdvisorAr({ default_advisor: null })).toBe('');
  });
});
