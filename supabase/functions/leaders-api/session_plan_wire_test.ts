// ربط خطة المواعيد: ملف الدفعة (programs.list) وصفحة الجهة (orgCohortSetups) يقرآن الخطة نفسها
import './_test_env.ts';
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const P = await import('./programs.ts');
const { cohortReadiness } = await import('./cohort-readiness.js');
Deno.test('ملف الدفعة وصفحة الجهة: سطر الجلسات نفسه لرحلة السبرنتات', async () => {
  const at = new Date(Date.now() + 3 * 864e5).toISOString();
  const r = (id: string, kind: string) => ({ id, code: id, stage_key: 's1', kind, title_ar: id, required: true, active: true, sort: 1, config: {} });
  const cohort = { id: 'k1', name: 'دفعة', organization_id: 'o1', is_default: false, status: 'running', program_id: 'pr', program_version_id: 'v1', starts_on: '2026-12-01', created_at: '2026-11-01', delivery: {}, schedule: {}, hidden_requirements: [] };
  installFake({
    cohorts: [cohort], programs: [{ id: 'pr', name: 'ب', is_default: true, archived_at: null }],
    program_versions: [{ id: 'v1', program_id: 'pr', number: 1, data: { stages: [{ key: 's1', title_ar: 'الأولى', sort: 1, active: true, rules: { sprint: { ask: '' } } }], requirements: [r('w1', 'workshop'), r('c1', 'coaching')] } }],
    workshop_sessions: [{ id: 'a', requirement_id: 'w1', cohort_id: 'k1', active: true, optional: false, starts_at: at, ends_at: at }],
    organizations: [{ id: 'o1', name: 'ج', status: 'active' }],
  });
  const line = '1 من 2 من الورش وجلسات التوجيه المطلوبة لها موعد أو طريق حجز. ينقصها: c1 في «الأولى»';
  const out: any = await (P as any).orgCohortSetups(['o1']);
  assertEquals([out.o1.setup.find((x: any) => x.key === 'sessions').ok, out.o1.setup.find((x: any) => x.key === 'sessions').detail], [false, line]);
  const list: any = await P.list();
  const c = list.cohorts.find((x: any) => x.id === 'k1');
  assertEquals(cohortReadiness({ cohort: c, cohorts: list.cohorts, orgs: list.organizations, programs: list.programs }).items.find((x: any) => x?.key === 'sessions')?.detail, line);
});
