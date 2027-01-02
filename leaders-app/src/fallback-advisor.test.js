// الميزة 2 (الخيار ج، باعتماد المالك 2026-11-30): لا يبقى مشارك بلا محكّم. المستوى الثالث (المشرف الافتراضي) في
// effectiveAdvisorId وحدها، وكل مسار إذن أو بريد يمر بها عبر advisor.ts (اختبار حارس)، والتغطية تفصل «مغطى» عن «بلا أحد».
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { advisorSource, referralReason, assignmentScopeAr, effectiveAdvisorId, expertAssignments, fallbackDigestLine, lastAdvisorWarning, servedBy, teamCoverage } from '../../supabase/functions/leaders-api/logic.js';
import { cleanGroup, SETTINGS } from '../../supabase/functions/leaders-api/settings.js';
import { opsVerdict } from '../../supabase/functions/leaders-api/ops-health.js';
import { ORPHAN_REASON, SUPERVISOR_ALSO_JUDGE_AR } from '../../supabase/functions/leaders-api/labels.js';
import { MIGRATIONS, MIGRATION_GATES } from '../../supabase/functions/leaders-api/migrations.js';
import { coverageBadge, coverageNotes } from '../../admin-app/src/team.js';

const ROOT = join(__dirname, '..', '..');
const API = join(ROOT, 'supabase/functions/leaders-api');
const src = (f) => readFileSync(join(API, f), 'utf8');
const FB = '00000000-0000-0000-0000-0000000000fb';

describe('effectiveAdvisorId: ثلاثة مستويات', () => {
  const ok = ['g', 'c', FB];
  it('المجموعة ثم الدفعة ثم المشرف الافتراضي', () => {
    expect(effectiveAdvisorId({ group: 'g', cohort: 'c' }, ok, FB)).toBe('g');
    expect(effectiveAdvisorId({ group: null, cohort: 'c' }, ok, FB)).toBe('c');
    expect(effectiveAdvisorId({ group: null, cohort: null }, ok, FB)).toBe(FB);
    expect(advisorSource({ group: null, cohort: null }, ok, FB)).toEqual({ id: FB, via: 'fallback' });
  });
  it('المحكّم غير المعتمد يسقط إلى الاحتياطي، والاحتياطي غير المعتمد لا يغطي أحدًا', () => {
    expect(effectiveAdvisorId({ group: 'x', cohort: 'y' }, [FB], FB)).toBe(FB);
    expect(effectiveAdvisorId({ group: null, cohort: null }, ['c'], FB)).toBe(null);
  });
  it('بلا معامل ثالث يبقى السلوك القديم (مستويان)', () => {
    expect(effectiveAdvisorId({ group: null, cohort: null }, ok)).toBe(null);
  });
});

describe('referralReason: من المستوى لا من الهوية', () => {
  it('المشرف العام محكّم صريح للمجموعة أو الدفعة: ليس محالًا إليه', () => {
    const ok = [FB];
    const g = advisorSource({ group: FB, cohort: null }, ok, FB);
    expect(g.via).toBe('group');
    expect(referralReason(g.via, null)).toBe(null);
    expect(referralReason(advisorSource({ group: null, cohort: FB }, ok, FB).via, null)).toBe(null);
  });
  it('بلا محكّم: no_judge، ودفعة جهة بلا محكّم سبب مستقل', () => {
    const r = advisorSource({ group: null, cohort: null }, [FB], FB);
    expect(referralReason(r.via, { organization_id: null })).toBe('no_judge');
    expect(referralReason(r.via, { organization_id: 'o' })).toBe('org_cohort_no_judge');
    expect(ORPHAN_REASON[referralReason(r.via, null)]).toBeTruthy();
  });
  it('الخبير غير المعتمد يسقط إلى المشرف العام فيصير محالًا', () => {
    const r = advisorSource({ group: 'x', cohort: null }, [FB], FB);
    expect(referralReason(r.via, null)).toBe('no_judge');
  });
});

describe('التغطية: مغطى بالمشرف الافتراضي وبلا أحد', () => {
  const members = [{ id: 'p1', group_id: null }, { id: 'p2', group_id: 'gr' }, { id: 'p3', group_id: null }];
  const groups = [{ id: 'gr', advisor_expert_id: 'g' }];
  it('بلا مستشار دفعة: أعضاء بلا مجموعة ذات خبير يغطيهم الاحتياطي', () => {
    const cv = teamCoverage({ advisor_expert_id: null }, members, groups, ['g', FB], FB);
    expect(cv).toMatchObject({ without_advisor: 2, fallback_covered: 2, uncovered: 0 });
    expect(coverageBadge(cv)).toEqual({ tone: 'warn', text: 'مغطى بالمشرف الافتراضي' });
    expect(coverageNotes(cv)[0]).toBe('مشاركان يغطيهما المشرف الافتراضي حتى يُعيَّن مستشار');
  });
  it('من يغطيه المشرف الافتراضي: الضمير يتبع العدد، والصفر بلا سطر', () => {
    const note = (n) => coverageNotes({ uncovered: 0, fallback_covered: n });
    expect(note(0)).toEqual([]);
    expect([1, 2, 3, 10, 11, 99].map((n) => note(n)[0].replace(' المشرف الافتراضي حتى يُعيَّن مستشار', ''))).toEqual(['مشارك واحد يغطيه', 'مشاركان يغطيهما', '3 مشاركين يغطيهم', '10 مشاركين يغطيهم', '11 مشاركًا يغطيهم', '99 مشاركًا يغطيهم']);
    // الرد الأقدم بلا الحقلين، والمجموعات بلا خبير: الضمير نفسه يتبع عددها
    expect([0, 1, 2, 3, 11].map((n) => coverageNotes({ without_advisor: n })[0])).toEqual([undefined, ...['مشارك واحد بلا مستشار فعلي (تراجع الإدارة أعماله)', 'مشاركان بلا مستشار فعلي (تراجع الإدارة أعمالهما)', '3 مشاركين بلا مستشار فعلي (تراجع الإدارة أعمالهم)', '11 مشاركًا بلا مستشار فعلي (تراجع الإدارة أعمالهم)']]);
    expect([1, 2, 3, 11].map((n) => coverageNotes({ groups_without_expert: n })[0])).toEqual(['مجموعة واحدة بلا خبير، فيتبع أعضاؤها مستشار الدفعة', 'مجموعتان بلا خبير، فيتبع أعضاؤهما مستشار الدفعة', '3 مجموعات بلا خبير، فيتبع أعضاؤها مستشار الدفعة', '11 مجموعة بلا خبير، فيتبع أعضاؤها مستشار الدفعة']);
  });
  it('بلا احتياطي معتمد: بلا أحد، أحمر', () => {
    const cv = teamCoverage({ advisor_expert_id: null }, members, groups, ['g'], FB);
    expect(cv).toMatchObject({ fallback_covered: 0, uncovered: 2 });
    expect(coverageBadge(cv).tone).toBe('bad');
  });
  it('الكل له محكّم', () => {
    expect(coverageBadge(teamCoverage({ advisor_expert_id: 'c' }, members, groups, ['g', 'c'], FB)).tone).toBe('ok');
  });
  it('servedBy يعدّ ما يخدمه الاحتياطي', () => {
    expect(servedBy({ advisor_expert_id: null }, members, groups, ['g', FB], FB)).toEqual({ g: 1, [FB]: 2 });
  });
  it('تكليفات المشرف الافتراضي تظهر بسطر لكل دفعة', () => {
    const list = expertAssignments(FB, [{ id: 'k', name: 'د', status: 'running' }], [], [], [], new Map([['k', 3]]));
    expect(list[0].fallback).toBe(3);
    expect(assignmentScopeAr(list[0])).toContain('المشرف الافتراضي');
  });
});

describe('النصوص', () => {
  it('سطر الملخص اليومي وتحذير الإزالة', () => {
    expect(fallbackDigestLine(12, 3)).toBe('12 مشاركًا في 3 دفعات تحت إشرافك');
    expect(fallbackDigestLine(1, 1)).toBe('مشارك واحد في دفعة واحدة تحت إشرافك');
    expect(fallbackDigestLine(2, 2)).toBe('مشاركان في دفعتين تحت إشرافك');
    expect(lastAdvisorWarning(5, true)).toBe('سينتقل 5 مشاركين إلى المشرف الافتراضي');
    expect(lastAdvisorWarning(1, true)).toBe('سينتقل مشارك واحد إلى المشرف الافتراضي');
    expect(lastAdvisorWarning(5, false)).toContain('بلا أحد');
    expect(lastAdvisorWarning(0, true)).toBe('');
  });
});

describe('الإعداد fallback_advisor', () => {
  it('معرّف خبير أو فراغ، ولا بريد', () => {
    expect(SETTINGS.fallback_advisor.fields.expert_id.default).toBe('');
    expect(cleanGroup('fallback_advisor', { expert_id: FB }).ok).toBe(true);
    expect(cleanGroup('fallback_advisor', { expert_id: '' }).ok).toBe(true);
    expect(cleanGroup('fallback_advisor', { expert_id: 'omar@sunkvalue.com' }).ok).toBe(false);
  });
  it('البريد غير مكتوب في الكود ولا في الترحيلات', () => {
    const dirs = [API, join(ROOT, 'supabase/migrations')];
    for (const d of dirs) for (const f of readdirSync(d)) {
      if (!/\.(ts|js|sql)$/.test(f)) continue;
      expect(readFileSync(join(d, f), 'utf8'), f).not.toContain('omar@sunkvalue.com');
    }
  });
});

describe('صحة المنصة: تنبيه أحمر للتغطية', () => {
  const base = { mail: { key: true, cap: 100, sent: 0, codes: {}, code_streak: { count: 0 }, queue: { waiting: 0, oldest_minutes: 0 } }, slack: { configured: true }, alerts: { email: true, slack: true } };
  it('إعداد فارغ أو غير معتمد، أو مشارك بلا أحد', () => {
    expect(opsVerdict({ ...base, coverage: { fallback: 'unset', nobody: 0 } }).level).toBe('red');
    expect(opsVerdict({ ...base, coverage: { fallback: 'unapproved', nobody: 0 } }).issues.some((i) => i.key === 'fallback_advisor')).toBe(true);
    expect(opsVerdict({ ...base, coverage: { fallback: 'ok', nobody: 2 } }).issues.some((i) => i.key === 'uncovered' && i.level === 'red')).toBe(true);
  });
  it('التعذّر المؤقت لا يُحتسب', () => {
    const v = opsVerdict({ ...base, coverage: { fallback: null, nobody: null } });
    expect(v.issues.some((i) => ['fallback_advisor', 'uncovered'].includes(i.key))).toBe(false);
  });
});

describe('الترحيل 20261130150000', () => {
  it('مسجل في القائمة وبوابة النشر، ويعدّل ensure_intake_cohort', () => {
    expect(MIGRATIONS).toContain('20261130170000_leaders_org_default_advisor');
    expect(MIGRATION_GATES['20261130170000_leaders_org_default_advisor'][0]).toBe('tolerant');
    const sql = readFileSync(join(ROOT, 'supabase/migrations/20261130170000_leaders_org_default_advisor.sql'), 'utf8');
    expect(sql).toMatch(/create or replace function leaders\.ensure_intake_cohort/);
    expect(sql).toMatch(/o\.default_advisor_expert_id/);
  });
});

// الحارس: مسار واحد للمستشار الفعلي. كل وحدة إذن أو بريد تأخذه من advisor.ts (advisorOf/advisorsOf/myParticipantIds)
// ولا تقرأ advisor_expert_id بنفسها، وكل نداء لـeffectiveAdvisorId/advisorSource خارج logic.js في الوحدات المعروفة
describe('حارس المصدر الواحد للمستشار', () => {
  const USERS = ['capstone.ts', 'feedback360.ts', 'peer.ts', 'model-digest.ts', 'file.ts', 'impact.ts', 'participant.ts'];
  it('وحدات الإذن والبريد تمر بـadvisor.ts ولا تقرأ advisor_expert_id', () => {
    for (const f of USERS) {
      const s = src(f);
      expect(s, f).toMatch(/advisorOf|advisorsOf|myParticipantIds/);
      expect(s, f).not.toMatch(/advisor_expert_id/);
    }
  });
  it('advisorOf وadvisorsOf وmyParticipantIds تحمل المستوى الثالث', () => {
    const s = src('advisor.ts');
    const body = (name) => s.slice(s.indexOf(`export async function ${name}(`), s.indexOf('\n}\n', s.indexOf(`export async function ${name}(`)));
    expect(body('advisorOf')).toMatch(/advisorDetail\(p\)/);
    expect(body('advisorDetail')).toMatch(/fallbackExpert\(\)/);
    expect(body('myParticipantIds')).toMatch(/scopedIds\(expertId\)/);
    expect(s.slice(s.indexOf('async function scopedIds('), s.indexOf('\n}\n', s.indexOf('async function scopedIds('))).match(/withFallback\(expertId,/g)).toHaveLength(2);
    expect(s.slice(s.indexOf('async function resolveAdvisors('))).toMatch(/advisorSource\(x, okIds, fbId\)/);
  });
  it('لا نداء لـeffectiveAdvisorId أو advisorSource إلا في الوحدات المعروفة', () => {
    const allowed = new Set(['logic.js', 'advisor.ts', 'team.ts']);
    for (const f of readdirSync(API)) {
      if (!/\.(ts|js)$/.test(f) || /_test\.ts$/.test(f) || allowed.has(f)) continue;
      expect(src(f), f).not.toMatch(/\b(effectiveAdvisorId|advisorSource)\(/);
    }
  });
  it('التعذّر المؤقت يبقى مجهولًا: groupAdvisorId يرمي 503 قبل الاحتياطي', () => {
    const s = src('advisor.ts');
    const a = s.indexOf('export async function advisorOf(');
    expect(s.indexOf('groupAdvisorId(c?.id, p.id)', a)).toBeLessThan(s.indexOf('fallbackExpert()', a));
    expect(s).toMatch(/if \(cohort\?\.id\) continue;/);
  });
  it('تعيين المشرف العام محكّمًا صريحًا مسموح ويُوسم بسطر إعلامي (م4)', () => {
    for (const f of ['settings.ts', 'programs.ts', 'team.ts']) expect(src(f), f).not.toMatch(/fallback_explicit/);
    expect(src('team.ts')).not.toMatch(/rejectFallback/);
    expect(src('team.ts').match(/await fallbackInfo\(e\.id\)/g)?.length).toBe(2);
    expect(src('programs.ts').match(/SUPERVISOR_ALSO_JUDGE_AR/g)?.length).toBeGreaterThanOrEqual(3);
    expect(src('settings.ts')).toMatch(/note = SUPERVISOR_ALSO_JUDGE_AR/);
    expect(src('team.ts')).not.toMatch(/e\.id !== fb/);
    expect(SUPERVISOR_ALSO_JUDGE_AR).not.toMatch(/[\u2013\u2014]/);
  });
  it('بوابة المشرف العام: سبب الإحالة لكل منتظر من مستوى advisorSource', () => {
    const s = src('advisor.ts');
    expect(s).toMatch(/reason: e \? referralReason\(r\.via,/);
    expect(s).toMatch(/referred: ref\.get\(x\.participant_id\)/);
  });
  it('إيقاف المشرف الافتراضي محجوب ما دام يغطي', () => {
    expect(src('experts.ts').match(/await fallbackGuard\(/g)?.length).toBe(2);
  });
  it('الاحتياطي لا يصله بريد البطاقة الفوري: الملخص اليومي وحده', () => {
    expect(src('model-digest.ts')).toMatch(/adv\?\.via === 'fallback'\) return \{ sent: false, to: 'fallback', digest: true \}/);
    expect(src('index.ts')).toMatch(/fallbackDigest\(\)/);
  });
});
