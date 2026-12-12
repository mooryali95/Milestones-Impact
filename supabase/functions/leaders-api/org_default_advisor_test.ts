// المستشار الافتراضي للجهة (الخيار أ باعتماد المالك 2026-12-12): قيمة أولى لدفعات الجهة لا مصدر ثانٍ.
// الضبط يُكتب على دفعاتها غير المغلقة التي بلا مستشار وحدها (set) ولا يُستبدل مستشار قائم (keep)، والتفريغ يمسح الافتراضي
// وحده، وorgTeam يعيده ولو لم تكن للجهة دفعة، وحفظ الجهة (admin.save) يقبله بالتحقق نفسه، والدفعة الجديدة تأخذه إن كان يخدم
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake, withNet } from './_fake_db.ts';
const TM = await import('./team.ts');
const A = await import('./admin.ts');
const { Fail } = await import('./core.ts');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ORG = U(1), C_EMPTY = U(2), C_OWN = U(3), C_CLOSED = U(4), ADV = U(10), OWN = U(11), OFF = U(12), COACH = U(13);
const ADMIN = { email: 'boss@example.test', role: 'admin', method: 'passkey' } as any;
const ex = (id: string, extra: Row = {}) => ({ id, full_name: `خبير ${id.slice(-2)}`, email: `${id.slice(-2)}@example.test`, status: 'active', roles: ['advisor'], weekly_hours: 5, committees: [], ...extra });

function world({ cohorts = true, dflt = null as string | null } = {}) {
  const tables: Record<string, Row[]> = {
    organizations: [{ id: ORG, name: 'جهة', default_advisor_expert_id: dflt }],
    cohorts: cohorts ? [
      { id: C_EMPTY, name: 'بلا مستشار', status: 'open', is_default: false, organization_id: ORG, advisor_expert_id: null },
      { id: C_OWN, name: 'لها مستشار', status: 'running', is_default: false, organization_id: ORG, advisor_expert_id: OWN },
      { id: C_CLOSED, name: 'مغلقة', status: 'closed', is_default: false, organization_id: ORG, advisor_expert_id: null },
    ] : [],
    experts: [ex(ADV), ex(OWN), ex(OFF, { status: 'invited' }), ex(COACH, { roles: ['coach'] })],
    cohort_groups: [], cohort_group_members: [], cohort_experts: [], audit_log: [], expert_requests: [], coaching_sessions: [], mail_queue: [], mail_events: [],
    app_settings: [], participants: [], enrollments: [], capstones: [],
  };
  installFake(tables);
  return tables;
}
const advisorOf = (t: Record<string, Row[]>, id: string) => t.cohorts.find((c) => c.id === id)?.advisor_expert_id ?? null;
const audits = (t: Record<string, Row[]>, action: string) => t.audit_log.filter((x) => x.action === action);

Deno.test('المعاينة: set للدفعة بلا مستشار وkeep لمن لها مستشار، والمغلقة خارجها، ولا كتابة', async () => {
  const t = world();
  const r: any = await TM.orgAssign(ADMIN, { organization_id: ORG, expert_id: ADV, preview: true });
  assertEquals(r.preview, true);
  assertEquals(r.default_change, true);
  assertEquals(r.plan.map((x: any) => [x.id, x.change]), [[C_EMPTY, 'set'], [C_OWN, 'keep']]);
  assertEquals(r.plan.find((x: any) => x.id === C_OWN).current.id, OWN);
  assertEquals(advisorOf(t, C_EMPTY), null);
  assertEquals(t.organizations[0].default_advisor_expert_id, null);
});

Deno.test('الضبط (الخيار أ): يُكتب على الدفعة بلا مستشار وحدها، ولا يُستبدل مستشار قائم، ويُحفظ الافتراضي بتدقيق', async () => {
  const t = world();
  const r: any = await withNet(() => TM.orgAssign(ADMIN, { organization_id: ORG, expert_id: ADV, confirm: true }));
  assertEquals(r.changed, 1);
  assertEquals(advisorOf(t, C_EMPTY), ADV);
  assertEquals(advisorOf(t, C_OWN), OWN, 'المستشار الذي عيّنه المدير لا يُستبدل');
  assertEquals(advisorOf(t, C_CLOSED), null, 'المغلقة لا تُمس');
  assertEquals(t.organizations[0].default_advisor_expert_id, ADV);
  assertEquals(audits(t, 'team.org-advisor').map((x) => x.entity_id), [C_EMPTY]);
  assertEquals(audits(t, 'org.default-advisor')[0].after, { default_advisor_expert_id: ADV });
  assert(t.cohort_experts.some((x) => x.cohort_id === C_EMPTY && x.expert_id === ADV));
  // آمن عند التكرار: لا كتابة ولا تدقيق جديد
  const again: any = await withNet(() => TM.orgAssign(ADMIN, { organization_id: ORG, expert_id: ADV, confirm: true }));
  assertEquals(again.changed, 0);
  assertEquals(audits(t, 'org.default-advisor').length, 1);
});

Deno.test('التفريغ: يمسح الافتراضي بتدقيق ولا يمس مستشاري الدفعات', async () => {
  const t = world({ dflt: ADV });
  t.cohorts[0].advisor_expert_id = ADV;
  const p: any = await TM.orgAssign(ADMIN, { organization_id: ORG, expert_id: '', preview: true });
  assertEquals(p.expert, null);
  assert(p.plan.every((x: any) => x.change === 'keep'));
  const r: any = await TM.orgAssign(ADMIN, { organization_id: ORG, expert_id: null, confirm: true });
  assertEquals(r.cleared, true);
  assertEquals(r.changed, 0);
  assertEquals(t.organizations[0].default_advisor_expert_id, null);
  assertEquals(advisorOf(t, C_EMPTY), ADV);
  assertEquals(audits(t, 'org.default-advisor')[0].before, { default_advisor_expert_id: ADV });
});

Deno.test('خبير غير معتمد في الرحلة لا يُضبط مستشارًا افتراضيًا', async () => {
  const t = world();
  await assertRejects(() => TM.orgAssign(ADMIN, { organization_id: ORG, expert_id: OFF, confirm: true }), Fail);
  assertEquals(t.organizations[0].default_advisor_expert_id, null);
});

Deno.test('orgTeam يعيد default_advisor كاملًا ولو لم تكن للجهة دفعة', async () => {
  world({ cohorts: false, dflt: ADV });
  const r: any = await TM.orgTeam({ organization_id: ORG });
  assertEquals(r.cohorts, []);
  assertEquals(r.default_advisor, { id: ADV, full_name: `خبير ${ADV.slice(-2)}`, status: 'active' });
  assert(r.experts.every((e: any) => e.id !== OFF));
});

Deno.test('حفظ الجهة (admin.save) يقبل المستشار الافتراضي ويطبّقه بالخيار أ، ويرفض غير المعتمد قبل أي كتابة', async () => {
  const t = world();
  await assertRejects(() => A.save(ADMIN, { entity: 'organizations', row: { id: ORG, name: 'جهة', default_advisor_expert_id: OFF } }), Fail);
  assertEquals(t.organizations[0].default_advisor_expert_id, null);
  const r: any = await withNet(() => A.save(ADMIN, { entity: 'organizations', row: { id: ORG, name: 'جهة', default_advisor_expert_id: ADV } }));
  assertEquals(r.default_advisor, { changed: 1, kept: 1 });
  assertEquals(t.organizations[0].default_advisor_expert_id, ADV);
  assertEquals(advisorOf(t, C_EMPTY), ADV);
  assertEquals(advisorOf(t, C_OWN), OWN);
  // جهة جديدة بمستشار افتراضي: يُحفظ ولا دفعة تُمس
  const n: any = await withNet(() => A.save(ADMIN, { entity: 'organizations', row: { name: 'جهة جديدة', default_advisor_expert_id: ADV } }));
  assertEquals(t.organizations.find((o) => o.id === n.row.id)?.default_advisor_expert_id, ADV);
  assertEquals(n.default_advisor.changed, 0);
});

Deno.test('خبير معتمد بلا دور «مستشار» لا يُضبط مستشارًا افتراضيًا، ولا يظهر في قائمة الاختيار', async () => {
  const t = world();
  await assertRejects(() => TM.orgAssign(ADMIN, { organization_id: ORG, expert_id: COACH, confirm: true }), Fail, 'دور «مستشار»');
  assertEquals(t.organizations[0].default_advisor_expert_id, null);
  const r: any = await withNet(() => TM.orgTeam({ organization_id: ORG }));
  assertEquals(r.experts.some((e: any) => e.id === COACH), false);
});
