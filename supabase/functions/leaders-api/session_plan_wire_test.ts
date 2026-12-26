// ربط خطة المواعيد: ملف الدفعة (programs.list) وصفحة الجهة (orgCohortSetups) يقرآن الخطة نفسها
import './_test_env.ts';
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const P = await import('./programs.ts');
const { cohortReadiness } = await import('./cohort-readiness.js');
const { health } = await import('./system.ts');
const TD = await import('./today-desk.ts');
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
Deno.test('قائمة الدفعات: خط كل دفعة من نسختها المثبتة، وتعذّر النسخ يتركه فارغًا ولا يُسقط القائمة، ومكتب اليوم بلا قراءته', async () => {
  const { cohortLines } = await import('./cohort-lines.ts');
  const stage = (key: string, sort: number) => ({ key, title_ar: key, sort, duration_days: 10, active: true, rules: { mode: 'required', unlock: 'previous' } });
  const cohort = { id: 'k1', name: 'دفعة', status: 'running', program_id: 'pr', program_version_id: 'v1', starts_on: '2026-12-01' };
  const tables = { cohorts: [cohort], programs: [{ id: 'pr', name: 'ب', archived_at: null }], program_versions: [{ id: 'v1', program_id: 'pr', number: 1, data: { stages: [stage('أ', 1), stage('ب', 2)], requirements: [] } }] };
  installFake(tables);
  const list: any = await P.list();
  assertEquals(list.cohorts[0].line.marks.map((m: any) => [m.title, m.from]), [['أ', '2026-12-01'], ['ب', '2026-12-11']]);
  assertEquals(((await P.list({}, { desk: true })) as any).cohorts[0].line, null);
  installFake(tables, { fail: (t: string) => (t === 'program_versions' ? { message: 'down' } : null) });
  assertEquals(await cohortLines([cohort], '2026-12-12'), {});
});
Deno.test('حالة النظام: بند الجلسات في جاهزية الإطلاق من خطة الدفعة، وتعذّر قراءتها يقول «لم يُفحص»', async () => {
  const at = new Date(Date.now() + 3 * 864e5).toISOString();
  const r = (id: string, kind: string) => ({ id, code: id, stage_key: 's1', kind, title_ar: id, required: true, active: true, sort: 1, config: {} });
  const tables = () => ({
    cohorts: [{ id: 'k1', name: 'دفعة', organization_id: 'o1', status: 'running', program_id: 'pr', program_version_id: 'v1', delivery: {}, schedule: {}, hidden_requirements: [] }],
    programs: [{ id: 'pr', name: 'ب', is_default: true, archived_at: null }], organizations: [{ id: 'o1', name: 'ج', status: 'active' }],
    program_versions: [{ id: 'v1', program_id: 'pr', number: 1, data: { stages: [{ key: 's1', title_ar: 'الأولى', sort: 1, active: true, rules: { sprint: { ask: '' } } }], requirements: [r('w1', 'workshop'), r('c1', 'coaching')] } }],
    workshop_sessions: [{ id: 'a', requirement_id: 'w1', cohort_id: 'k1', active: true, optional: false, starts_at: at, ends_at: at }],
  });
  const item = async (down = '') => {
    installFake(tables(), { fail: (t: string) => (down && t === down ? { message: 'down' } : null) });
    return ((await health()) as any).readiness.find((x: any) => x.key === 'sessions');
  };
  const known = await item();
  assertEquals([known.ok, known.label], [false, 'دفعات جهات لم تكتمل مواعيدها: دفعة (1 من 2)']);
  const unread = await item('coaching_sessions');
  assertEquals([unread.ok, unread.unchecked], [false, true]);
});
Deno.test('مكتب اليوم: خطة دفعة جهة تعذّرت قراءتها تُسمّى في skipped، فلا يُقال «لا تنبيه»', async () => {
  const none = async () => [];
  const run = (setup: unknown[]) => TD.today({}, { inbox: async () => ({ items: [], skipped: [] }), experts: none, sessions: none, snapshots: none,
    orgs: async () => ({ rows: [{ id: 'o1', name: 'ج', status: 'planned', cohort_setup: { cohort: { id: 'k1' }, setup } }], setups_failed: false }),
    programs: async () => ({ cohorts: [], organizations: [], programs: [], desk: { member_of: {}, workshops: [] } }) }) as Promise<any>;
  const r = await run([{ key: 'sessions', ok: false, unchecked: true }]);
  assertEquals([r.skipped, r.unchecked], [['org_setups'], ['org_readiness']]);
  assertEquals((await run([{ key: 'sessions', ok: false }])).skipped, []);
});
