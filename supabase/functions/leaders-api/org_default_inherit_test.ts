// الدفعة الجديدة لجهة تأخذ مستشارها الافتراضي (الخيار أ، 2026-12-12) إن كان يخدم في الرحلة الآن، بتدقيق، والمستشار المختار
// صراحة يُقدَّم عليه، والخبير الموقوف أو غير المعتمد لا يُورَّث. قاعدة في الذاكرة (installFake)، بلا شبكة
import './_test_env.ts';
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake, withNet } from './_fake_db.ts';
const { cohortSave } = await import('./programs.ts');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ORG = U(1), PA = U(2), ADV = U(10), OTHER = U(11);
const admin = { email: 'a@x.sa', role: 'admin' } as any;
function world(status = 'active', roles: string[] = ['advisor']) {
  const tables: Record<string, Row[]> = {
    programs: [{ id: PA, is_default: true, archived_at: null }], program_versions: [], journey_stages: [{ program_id: PA, key: 's1', title_ar: 'التمهيد', sort: 1, active: true, rules: {} }],
    stage_requirements: [{ id: U(40), program_id: PA, stage_key: 's1', code: 'A-ONE', title_ar: 'بند', kind: 'check', required: true, active: true, sort: 1 }],
    organizations: [{ id: ORG, name: 'جهة', default_advisor_expert_id: ADV }],
    experts: [{ id: ADV, full_name: 'المستشار', status, roles }, { id: OTHER, full_name: 'آخر', status: 'active', roles: ['advisor'] }],
    cohorts: [], enrollments: [], participants: [], cohort_experts: [], audit_log: [], app_settings: [], capstones: [], cohort_groups: [], cohort_group_members: [],
  };
  installFake(tables);
  return tables;
}
const fresh = (extra: Row = {}) => ({ name: 'دفعة جديدة', organization_id: ORG, program_id: PA, status: 'planned', ...extra });

Deno.test('دفعة جديدة لجهة بلا مستشار مختار تأخذ المستشار الافتراضي للجهة، بتدقيق', async () => {
  const t = world();
  const r: any = await withNet(() => cohortSave(admin, fresh()));
  assertEquals(r.cohort.advisor_expert_id, ADV);
  assertEquals(r.inherited_advisor, ADV);
  assertEquals(t.audit_log.filter((x) => x.action === 'cohort.org-default-advisor').map((x) => x.after.advisor_expert_id), [ADV]);
});

Deno.test('المستشار المختار صراحة يُقدَّم على الافتراضي', async () => {
  const t = world();
  const r: any = await withNet(() => cohortSave(admin, fresh({ advisor_expert_id: OTHER })));
  assertEquals(r.cohort.advisor_expert_id, OTHER);
  assertEquals(t.audit_log.filter((x) => x.action === 'cohort.org-default-advisor').length, 0);
});

Deno.test('المستشار الافتراضي غير المعتمد الآن لا يُورَّث، والدفعة تبقى بلا مستشار', async () => {
  const t = world('inactive');
  const r: any = await withNet(() => cohortSave(admin, fresh()));
  assertEquals(r.cohort.advisor_expert_id ?? null, null);
  assertEquals(r.inherited_advisor, undefined);
  assertEquals(t.audit_log.filter((x) => x.action === 'cohort.org-default-advisor').length, 0);
});

Deno.test('دفعة أفراد (بلا جهة) لا تأخذ شيئًا', async () => {
  world();
  const r: any = await withNet(() => cohortSave(admin, { name: 'أفراد', program_id: PA, status: 'planned' }));
  assertEquals(r.cohort.advisor_expert_id ?? null, null);
});

Deno.test('المستشار الافتراضي المعتمد بلا دور «مستشار» في ملفه لا يُورَّث (canAdvise، قرار المالك 2026-12-12)', async () => {
  const t = world('active', ['coach']);
  const r: any = await withNet(() => cohortSave(admin, fresh()));
  assertEquals(r.cohort.advisor_expert_id ?? null, null);
  assertEquals(r.inherited_advisor, undefined);
  assertEquals(t.audit_log.filter((x) => x.action === 'cohort.org-default-advisor').length, 0);
});
