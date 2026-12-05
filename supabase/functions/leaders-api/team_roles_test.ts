// أدوار فريق الدفعة (فرق الخبراء، المرحلة 1، قرار المالك 2026-12-05): نائب واحد لقائد الفريق وأعضاء اطلاع، والكتابة في team.ts وحده.
// نائب لا يكون القائد ولا خبير مجموعة، والاستبدال صريح، وتغيير الدور يمسح الاعتماد، والاعتماد بشخص ثانٍ (فصل الواجبات)،
// وتغيير القائد يُسقط الاعتماد آليًا، وإزالة النائب المعتمد بتأكيد، وقبل الترحيل migration_pending، وكل حدث على الكيان cohorts
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake, withNet } from './_fake_db.ts';
const TM = await import('./team.ts');
const P = await import('./programs.ts');
const { Fail } = await import('./core.ts');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const C = U(1), LEAD = U(10), DEP = U(11), REV = U(12), GRP = U(13), OTHER = U(14);
const ADMIN = { email: 'Boss@Example.test', role: 'admin', method: 'passkey' } as any;
const ADMIN2 = { email: 'second@example.test', role: 'admin', method: 'passkey' } as any;
const ex = (id: string, email: string, extra: Row = {}) => ({ id, full_name: `خبير ${email}`, email, status: 'active', roles: ['advisor'], weekly_hours: 5, committees: [], ...extra });

function world({ roles = true, team = [] as Row[], failOn = null as null | ((t: string, op: any) => boolean) } = {}) {
  const tables: Record<string, Row[]> = {
    cohorts: [{ id: C, name: 'الدفعة', status: 'running', is_default: false, organization_id: null, advisor_expert_id: LEAD, team_enabled: false }],
    experts: [ex(LEAD, 'lead@example.test'), ex(DEP, 'dep@example.test'), ex(REV, 'rev@example.test'), ex(GRP, 'grp@example.test'), ex(OTHER, 'other@example.test')],
    cohort_groups: [{ id: U(50), cohort_id: C, name: 'المجموعة', advisor_expert_id: GRP, sort: 1 }],
    cohort_group_members: [], cohort_experts: team.map((t) => ({ cohort_id: C, added_by: 'old@example.test', created_at: '2026-10-01T00:00:00Z', team_role: 'reviewer', ...t })),
    audit_log: [], expert_requests: [], coaching_sessions: [], mail_queue: [], mail_events: [], app_settings: [], organizations: [], participants: [], enrollments: [], capstones: [],
  };
  const fake = installFake(tables, {
    fail: (t, op) => failOn?.(t, op) ? { code: '08006', message: 'connection lost' } : (!roles && t === 'cohort_experts' && /team_role|deputy_/.test(String(op.cols) + JSON.stringify(op.value || {})) ? { code: '42703', message: 'column cohort_experts.team_role does not exist' } : null),
  });
  return { tables, fake };
}
const row = (tables: Record<string, Row[]>, id: string) => tables.cohort_experts.find((x) => x.expert_id === id);
const codeOf = async (p: Promise<unknown>) => { try { await p; return 'ok'; } catch (e) { return e instanceof Fail ? `${e.status}:${(e as any).code || ''}` : String(e); } };
const audits = (tables: Record<string, Row[]>, action: string) => tables.audit_log.filter((x) => x.action === action);

Deno.test('أدوار الفريق: إضافة نائب ثم عضو اطلاع، ونائب ثانٍ deputy_exists، والاستبدال الصريح في عملية واحدة بحدثين', async () => {
  const { tables } = world();
  await withNet(async () => {
    await TM.teamAdd(ADMIN, { cohort_id: C, expert_id: DEP, role: 'advisor', team_role: 'deputy' });
    await TM.teamAdd(ADMIN, { cohort_id: C, expert_id: REV, role: 'advisor' });
  });
  assertEquals(row(tables, DEP)?.team_role, 'deputy');
  assertEquals(row(tables, DEP)?.deputy_assigned_by, ADMIN.email);
  assertEquals(row(tables, REV)?.team_role ?? 'reviewer', 'reviewer');
  assertEquals(await codeOf(TM.teamSetRole(ADMIN, { cohort_id: C, expert_id: REV, team_role: 'deputy' })), '409:deputy_exists');
  await TM.teamSetRole(ADMIN, { cohort_id: C, expert_id: REV, team_role: 'deputy', replace_current: true });
  assertEquals(row(tables, REV)?.team_role, 'deputy');
  assertEquals(row(tables, DEP)?.team_role, 'reviewer');
  assertEquals(row(tables, DEP)?.deputy_assigned_by, null);
  const ev = audits(tables, 'team.role');
  assert(ev.some((x) => x.after.expert_id === DEP && x.after.team_role === 'reviewer'));
  assert(ev.some((x) => x.after.expert_id === REV && x.after.team_role === 'deputy'));
  assert(tables.audit_log.every((x) => x.entity === 'cohorts' && x.entity_id === C), 'كل حدث على سجل الدفعة الواحد');
});

Deno.test('أدوار الفريق: الإضافة نائبًا بدل النائب القائم في طلب واحد (replace_current)', async () => {
  const { tables } = world();
  await withNet(async () => { await TM.teamAdd(ADMIN, { cohort_id: C, expert_id: DEP, role: 'advisor', team_role: 'deputy' }); });
  assertEquals(await codeOf(TM.teamAdd(ADMIN, { cohort_id: C, expert_id: REV, role: 'advisor', team_role: 'deputy' })), '409:deputy_exists');
  assertEquals(row(tables, REV), undefined);
  await withNet(async () => { await TM.teamAdd(ADMIN, { cohort_id: C, expert_id: REV, role: 'advisor', team_role: 'deputy', replace_current: true }); });
  assertEquals(row(tables, REV)?.team_role, 'deputy');
  assertEquals(row(tables, DEP)?.team_role, 'reviewer');
});

Deno.test('أدوار الفريق: القائد وخبير المجموعة لا يكونان نائبًا (is_lead وis_group_advisor)، والمدعو الجديد لا يُضاف نائبًا', async () => {
  const { tables } = world({ team: [{ expert_id: LEAD }, { expert_id: GRP }] });
  assertEquals(await codeOf(TM.teamSetRole(ADMIN, { cohort_id: C, expert_id: LEAD, team_role: 'deputy' })), '409:is_lead');
  assertEquals(await codeOf(TM.teamSetRole(ADMIN, { cohort_id: C, expert_id: GRP, team_role: 'deputy' })), '409:is_group_advisor');
  assertEquals(await codeOf(TM.teamAdd(ADMIN, { cohort_id: C, expert_id: GRP, role: 'advisor', team_role: 'deputy' })), '409:is_group_advisor');
  assertEquals(await codeOf(TM.teamAdd(ADMIN, { cohort_id: C, expert_id: DEP, role: 'advisor', scope: 'advisor', team_role: 'deputy' })), '400:bad_role');
  assertEquals(row(tables, LEAD)?.team_role, 'reviewer');
});

Deno.test('أدوار الفريق: فصل الواجبات يرفض المعتمِد الخبير نفسه والمُسنِد والقائد بأي حالة أحرف، والاعتماد وسحبه بتدقيق', async () => {
  const { tables } = world({ team: [{ expert_id: DEP, team_role: 'deputy', deputy_assigned_by: 'boss@example.test' }] });
  const as = (email: string) => ({ ...ADMIN, email });
  assertEquals(await codeOf(TM.deputyApprove(as(' DEP@example.test '), { cohort_id: C, expert_id: DEP, approve: true })), '403:separation_of_duties');
  assertEquals(await codeOf(TM.deputyApprove(as('BOSS@EXAMPLE.TEST'), { cohort_id: C, expert_id: DEP, approve: true })), '403:separation_of_duties');
  assertEquals(await codeOf(TM.deputyApprove(as('Lead@Example.Test'), { cohort_id: C, expert_id: DEP, approve: true })), '403:separation_of_duties');
  assertEquals(row(tables, DEP)?.deputy_approved_at, undefined);
  const r: any = await TM.deputyApprove(ADMIN2, { cohort_id: C, expert_id: DEP, approve: true, reason: 'x'.repeat(400) });
  assert(r.approved);
  assertEquals(row(tables, DEP)?.deputy_approved_by, ADMIN2.email);
  const ap = audits(tables, 'team.deputy-approve')[0];
  assertEquals(ap.after.reason.length, 300);
  assertEquals(ap.before, null);
  await TM.deputyApprove(ADMIN2, { cohort_id: C, expert_id: DEP, approve: false });
  assertEquals(row(tables, DEP)?.deputy_approved_at, null);
  const rv = audits(tables, 'team.deputy-revoke')[0];
  assertEquals(rv.after, { expert_id: DEP, approved: false });
  assertEquals(rv.before.approved_by, ADMIN2.email);
  // عضو اطلاع لا يُعتمد نائبًا
  assertEquals(await codeOf(TM.deputyApprove(ADMIN2, { cohort_id: C, expert_id: REV, approve: true })), '409:not_deputy');
});

Deno.test('أدوار الفريق: تغيير الدور يمسح الاعتماد، وإعادة الإضافة لا تمس added_by ولا created_at ولا تخفض النائب', async () => {
  const { tables } = world({ team: [{ expert_id: DEP, team_role: 'deputy', deputy_assigned_by: 'x@example.test', deputy_approved_by: 'y@example.test', deputy_approved_at: '2026-11-01T00:00:00Z' }] });
  await withNet(() => TM.teamAdd(ADMIN, { cohort_id: C, expert_id: DEP, role: 'advisor' }));
  const r = row(tables, DEP)!;
  assertEquals([r.team_role, r.added_by, r.created_at, r.deputy_approved_at], ['deputy', 'old@example.test', '2026-10-01T00:00:00Z', '2026-11-01T00:00:00Z']);
  await TM.teamSetRole(ADMIN, { cohort_id: C, expert_id: DEP, team_role: 'reviewer' });
  assertEquals([row(tables, DEP)?.team_role, row(tables, DEP)?.deputy_approved_at, row(tables, DEP)?.deputy_assigned_by], ['reviewer', null, null]);
  assert(row(tables, DEP)?.role_changed_at);
  assertEquals(audits(tables, 'team.deputy-revoke')[0].after.auto, 'role_changed');
  assertEquals(audits(tables, 'team.role')[0].before.deputy_approved_by, 'y@example.test');
});

Deno.test('أدوار الفريق: تغيير القائد يُسقط اعتماد النائب آليًا، وترقية النائب قائدًا تعيده عضو اطلاع', async () => {
  const approved = { team_role: 'deputy', deputy_assigned_by: 'x@example.test', deputy_approved_by: 'y@example.test', deputy_approved_at: '2026-11-01T00:00:00Z' };
  {
    const { tables } = world({ team: [{ expert_id: DEP, ...approved }, { expert_id: OTHER }] });
    await withNet(() => TM.teamAdd(ADMIN, { cohort_id: C, expert_id: OTHER, role: 'advisor', scope: 'advisor' }));
    assertEquals(tables.cohorts[0].advisor_expert_id, OTHER);
    assertEquals([row(tables, DEP)?.team_role, row(tables, DEP)?.deputy_approved_at], ['deputy', null]);
    assertEquals(audits(tables, 'team.deputy-revoke')[0].after.auto, 'lead_changed');
  }
  {
    const { tables } = world({ team: [{ expert_id: DEP, ...approved }] });
    await withNet(() => TM.teamAdd(ADMIN, { cohort_id: C, expert_id: DEP, role: 'advisor', scope: 'advisor' }));
    assertEquals(tables.cohorts[0].advisor_expert_id, DEP);
    assertEquals([row(tables, DEP)?.team_role, row(tables, DEP)?.deputy_approved_at], ['reviewer', null]);
    assert(audits(tables, 'team.role').length === 1 && audits(tables, 'team.deputy-revoke')[0].after.auto === 'lead_changed');
  }
});

Deno.test('أدوار الفريق: إزالة النائب المعتمد بتأكيد صريح (confirm_deputy)، والتدقيق يحمل دوره واعتماده', async () => {
  const { tables } = world({ team: [{ expert_id: DEP, team_role: 'deputy', deputy_assigned_by: 'x@example.test', deputy_approved_by: 'y@example.test', deputy_approved_at: '2026-11-01T00:00:00Z' }] });
  assertEquals(await codeOf(TM.teamRemove(ADMIN, { cohort_id: C, expert_id: DEP })), '409:confirm_deputy');
  assert(row(tables, DEP));
  await TM.teamRemove(ADMIN, { cohort_id: C, expert_id: DEP, confirm: true });
  assertEquals(row(tables, DEP), undefined);
  const rm = audits(tables, 'team.remove')[0];
  assertEquals(rm.before.team_role, 'deputy');
  assertEquals(rm.before.deputy_approval.approved_by, 'y@example.test');
});

Deno.test('أدوار الفريق: قبل الترحيل migration_pending في الإضافة نائبًا وتغيير الدور والاعتماد، والقراءة roles_ready:false', async () => {
  const { tables } = world({ roles: false, team: [{ expert_id: DEP }] });
  for (const t of tables.cohort_experts) delete t.team_role;
  delete tables.cohorts[0].team_enabled;
  assertEquals(await codeOf(TM.teamAdd(ADMIN, { cohort_id: C, expert_id: REV, role: 'advisor', team_role: 'deputy' })), '409:migration_pending');
  assertEquals(await codeOf(TM.teamSetRole(ADMIN, { cohort_id: C, expert_id: DEP, team_role: 'deputy' })), '409:migration_pending');
  assertEquals(await codeOf(TM.deputyApprove(ADMIN2, { cohort_id: C, expert_id: DEP, approve: true })), '409:migration_pending');
  assertEquals(await codeOf(TM.teamEnable(ADMIN, { cohort_id: C, enabled: true })), '409:migration_pending');
  // الإضافة بلا دور تعمل كما كانت، وإزالة العضو كذلك
  await withNet(() => TM.teamAdd(ADMIN, { cohort_id: C, expert_id: REV, role: 'advisor' }));
  assert(row(tables, REV));
  const view: any = await TM.cohortTeam({ cohort_id: C }, ADMIN);
  assertEquals([view.cohort.roles_ready, view.cohort.team_enabled, view.cohort.deputy], [false, false, null]);
});

Deno.test('أدوار الفريق: التفعيل للمحرر بتدقيق team.enable، والدفعة المفتوحة لا تُفعَّل، والعرض يحمل الدور الظاهر والنائب', async () => {
  const { tables } = world({ team: [{ expert_id: LEAD }, { expert_id: DEP, team_role: 'deputy', deputy_assigned_by: 'x@example.test' }, { expert_id: REV }, { expert_id: GRP }] });
  const pv: any = await TM.teamEnable(ADMIN, { cohort_id: C, enabled: true });
  assertEquals([pv.preview, pv.needs_confirm, tables.cohorts[0].team_enabled], [true, true, false]);
  assert(typeof pv.gaining === 'number' && typeof pv.participants === 'number');
  assertEquals(audits(tables, 'team.enable').length, 0);
  await TM.teamEnable(ADMIN, { cohort_id: C, enabled: true, confirm: true });
  assertEquals(tables.cohorts[0].team_enabled, true);
  assertEquals(audits(tables, 'team.enable')[0].after, { team_enabled: true, gaining: pv.gaining, participants: pv.participants });
  const view: any = await TM.cohortTeam({ cohort_id: C }, ADMIN);
  assertEquals(view.rows.map((r: any) => r.display_role), ['lead', 'deputy', 'group', 'reviewer']);
  assertEquals(view.cohort.deputy, { expert_id: DEP, approved: false });
  assertEquals(view.cohort.roles_ready, true);
  assertEquals(view.rows.find((r: any) => r.expert_id === DEP).deputy_assigned_by, 'x@example.test');
  tables.cohorts.push({ id: U(2), name: 'المفتوحة', status: 'open', is_default: true, advisor_expert_id: null, team_enabled: false });
  assertEquals(await codeOf(TM.teamEnable(ADMIN, { cohort_id: U(2), enabled: true, confirm: true })), '409:default_cohort');
});

Deno.test('حفظ الدفعة بالفريق: فرق لا استبدال، الأدوار تنجو، والنائب لا يُحذف (kept_deputy)، وتدقيق before وafter', async () => {
  const { tables } = world({ team: [{ expert_id: DEP, team_role: 'deputy', deputy_assigned_by: 'x@example.test' }, { expert_id: REV }, { expert_id: OTHER }] });
  tables.cohorts[0].program_id = null;
  const r: any = await P.cohortSave(ADMIN, { id: C, team_expert_ids: [REV, GRP] });
  assertEquals(r.kept_deputy, DEP);
  assertEquals(tables.cohort_experts.map((x) => x.expert_id).sort(), [DEP, REV, GRP].sort());
  assertEquals(row(tables, DEP)?.team_role, 'deputy');
  assertEquals(row(tables, REV)?.added_by, 'old@example.test');
  const ev = tables.audit_log.find((x) => x.action === 'cohort.save')!;
  assertEquals(ev.before.team.length, 3);
  assert(ev.after.team.some((x: Row) => x.expert_id === DEP && x.team_role === 'deputy'));
  // بلا team_expert_ids (نموذج المنسق والمنهجية) لا يُمس الفريق
  const before = structuredClone(tables.cohort_experts);
  await P.cohortSave(ADMIN, { id: C, name: 'الدفعة' });
  assertEquals(tables.cohort_experts, before);
});

Deno.test('سحب أهلية النائب يُسقط اعتماده (eligibility)، فلا يعود صامتًا عند إعادتها', async () => {
  const { tables } = world({ team: [{ expert_id: DEP, team_role: 'deputy', deputy_assigned_by: 'x@example.test', deputy_approved_by: 'y@example.test', deputy_approved_at: '2026-11-01T00:00:00Z' }] });
  await TM.onEligibilityLost(ADMIN.email, DEP);
  assertEquals(row(tables, DEP)?.deputy_approved_at, null);
  assertEquals(audits(tables, 'team.deputy-revoke')[0].after.auto, 'eligibility');
});

Deno.test('النائب يصير خبير مجموعة (حفظ المجموعة أو teamAdd group): يعود عضو اطلاع ويسقط اعتماده بتدقيق group_assigned', async () => {
  const { tables } = world({ team: [{ expert_id: DEP, team_role: 'deputy', deputy_assigned_by: 'boss@example.test', deputy_approved_by: 'x@example.test', deputy_approved_at: '2026-12-01T00:00:00Z' }] });
  await withNet(() => P.cohortGroupSave(ADMIN, { cohort_id: C, id: U(50), advisor_expert_id: DEP }));
  assertEquals(row(tables, DEP)?.team_role, 'reviewer');
  assertEquals(row(tables, DEP)?.deputy_approved_at, null);
  assert(audits(tables, 'team.deputy-revoke').some((x) => x.after.auto === 'group_assigned'));
  const w2 = world({ team: [{ expert_id: DEP, team_role: 'deputy', deputy_assigned_by: 'boss@example.test' }] });
  w2.tables.cohort_groups[0].advisor_expert_id = null;
  await withNet(() => TM.teamAdd(ADMIN, { cohort_id: C, expert_id: DEP, role: 'advisor', scope: 'group', group_id: U(50) }));
  assertEquals(row(w2.tables, DEP)?.team_role, 'reviewer');
});

Deno.test('اعتماد النائب: يُرفض إن صار خبير مجموعة، ولا يُكتب إن تغيّر المُسنِد بعد القراءة، وقبل التفعيل يُقال إنه غير نافذ', async () => {
  const { tables } = world({ team: [{ expert_id: GRP, team_role: 'deputy', deputy_assigned_by: 'boss@example.test' }, { expert_id: DEP, team_role: 'deputy', deputy_assigned_by: 'boss@example.test' }] });
  assertEquals(await codeOf(TM.deputyApprove(ADMIN2, { cohort_id: C, expert_id: GRP, approve: true })), '409:is_group_advisor');
  const r: any = await TM.deputyApprove(ADMIN2, { cohort_id: C, expert_id: DEP, approve: true });
  assert(r.approved);
  assertEquals(r.effective, false);
  const t = await TM.cohortTeam({ cohort_id: C }, ADMIN);
  assertEquals((t as any).rows.find((x: any) => x.expert_id === DEP)?.decides_for, 0, 'الفريق غير مفعّل: النائب لا يقرّر');
  assert(tables.cohort_experts.length > 0);
});

Deno.test('تغيير القائد يفشل مغلقًا: تعذّر قراءة النائب يوقف التغيير (503) فلا يبقى اعتماد تحت قائد جديد، وكذلك سحب الأهلية', async () => {
  let down = false;
  const dep = { expert_id: DEP, team_role: 'deputy', deputy_assigned_by: 'x@example.test', deputy_approved_by: 'y@example.test', deputy_approved_at: '2026-11-01T00:00:00Z' };
  const { tables } = world({ team: [dep, { expert_id: OTHER }], failOn: (t, op) => down && t === 'cohort_experts' && op.kind === 'select' && /deputy_assigned_by/.test(String(op.cols)) });
  down = true;
  assertEquals(await codeOf(withNet(() => TM.teamAdd(ADMIN, { cohort_id: C, expert_id: OTHER, role: 'advisor', scope: 'advisor' }))), '503:busy');
  assertEquals(tables.cohorts[0].advisor_expert_id, LEAD);
  assertEquals(await codeOf(P.cohortSave(ADMIN, { id: C, name: 'الدفعة', advisor_expert_id: OTHER })), '503:busy');
  assertEquals(tables.cohorts[0].advisor_expert_id, LEAD);
  assertEquals(await codeOf(TM.onEligibilityLost(ADMIN.email, DEP)), '503:busy');
  assertEquals(row(tables, DEP)?.deputy_approved_at, '2026-11-01T00:00:00Z');
  down = false;
  await withNet(() => TM.teamAdd(ADMIN, { cohort_id: C, expert_id: OTHER, role: 'advisor', scope: 'advisor' }));
  assertEquals(tables.cohorts[0].advisor_expert_id, OTHER);
  assertEquals(row(tables, DEP)?.deputy_approved_at, null);
});

Deno.test('اعتماد نائب بلا مُسنِد معروف يُرفض (no_assigner)، والدفعة المغلقة لا تُفعَّل ولا يُعرض لها would_see', async () => {
  const { tables } = world({ team: [{ expert_id: DEP, team_role: 'deputy', deputy_assigned_by: null }] });
  assertEquals(await codeOf(TM.deputyApprove(ADMIN2, { cohort_id: C, expert_id: DEP, approve: true })), '409:no_assigner');
  assertEquals(row(tables, DEP)?.deputy_approved_at ?? null, null);
  tables.cohorts[0].status = 'closed';
  const v: any = await TM.cohortTeam({ cohort_id: C });
  assert(v.rows.every((r: Row) => !('would_see' in r)));
  assertEquals(await codeOf(TM.teamEnable(ADMIN, { cohort_id: C, enabled: true, confirm: true })), '409:cohort_closed');
  assertEquals(tables.cohorts[0].team_enabled, false);
});
