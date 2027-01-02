// لا يراجع أحد عمل نفسه (المرحلة 1 من «الرحلة وما بعدها»، 2027-01-02): خبير هو مشارك في دفعته يُتخطى إلى من بعده، ولا يُقبل منه قرار على عمله
import './_test_env.ts';
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const V = await import('./advisor.ts');
const F = await import('./final.ts');
const C = await import('./capstone.ts');
const OW = await import('./own-work.ts');
const { Fail } = await import('./core.ts');
const { eligibleJudges } = await import('./panel.js');
const { resetFallbackCache } = await import('./fallback-advisor.ts');
const { resetSettingsCache } = await import('./settings.ts');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const CO = U(1), LEAD = U(10), GRP = U(11), SUP = U(12), ME = U(100), OTHER = U(101), G = U(50), PROG = U(7);
const expert = (id: string, email: string) => ({ id, full_name: `خبير ${id.slice(-2)}`, email, status: 'active', roles: ['advisor'] });
// ME: خبير المجموعة نفسه مشاركًا فيها. alt: بريده في حساب الخبير عنوان بديل في حساب المشاركة
function world({ self = GRP, alt = false, team = false } = {}) {
  const email: Record<string, string> = { [LEAD]: 'lead@x.test', [GRP]: 'grp@x.test', [SUP]: 'sup@x.test' };
  const t: Record<string, Row[]> = {
    cohorts: [{ id: CO, name: 'الدفعة', status: 'running', is_default: false, organization_id: null, program_id: PROG, advisor_expert_id: LEAD, team_enabled: team }],
    participants: [{ id: ME, full_name: 'هو نفسه', email: alt ? 'home@x.test' : email[self], status: 'enrolled' }, { id: OTHER, full_name: 'غيره', email: 'other@x.test', status: 'enrolled' }].map((p) => ({ organization_id: null, is_demo: false, is_test: false, ...p })),
    participant_emails: alt ? [{ participant_id: ME, email: email[self] }] : [],
    enrollments: [ME, OTHER].map((id) => ({ participant_id: id, cohort_id: CO, status: 'active', created_at: '2026-10-01T00:00:00Z' })),
    experts: [expert(LEAD, email[LEAD]), expert(GRP, email[GRP]), expert(SUP, email[SUP])],
    cohort_groups: [{ id: G, cohort_id: CO, name: 'المجموعة', advisor_expert_id: GRP, sort: 1 }], cohort_group_members: [ME, OTHER].map((id) => ({ participant_id: id, cohort_id: CO, group_id: G })),
    cohort_experts: team ? [{ cohort_id: CO, expert_id: GRP, team_role: 'reviewer' }] : [],
    programs: [{ id: PROG, name: 'البرنامج', is_default: true }], final_evaluations: [], capstones: [{ participant_id: ME, status: 'submitted' }], app_settings: [{ key: 'fallback_advisor', value: { expert_id: SUP } }], audit_log: [], capstone_second_opinions: [], capstone_assessments: [], panel_assignments: [],
  };
  installFake(t, { embed: (n, r, all) => (n === 'cohort_group_members' ? { cohort_groups: all.cohort_groups.find((g) => g.id === r.group_id) || null } : null) });
  resetFallbackCache(); resetSettingsCache();
  return { t, p: (id: string) => t.participants.find((x) => x.id === id) as any, x: (id: string) => t.experts.find((e) => e.id === id)! };
}
const codeOf = async (fn: () => Promise<unknown>) => { try { await fn(); return 'ok'; } catch (e) { return e instanceof Fail ? (e as any).code : `throw:${(e as Error).message}`; } };

Deno.test('خبير المجموعة عضو فيها: عمله لقائد الدفعة، وعمل زميله يبقى له', async () => {
  for (const alt of [false, true]) {
    const w = world({ alt });
    assertEquals([(await V.advisorDetail(w.p(ME))).expert?.id, (await V.advisorDetail(w.p(OTHER))).expert?.id], [LEAD, GRP]);
    const all = await V.resolveAdvisors([w.p(ME), w.p(OTHER)]);
    assertEquals([all.get(ME)?.expert?.id, all.get(OTHER)?.expert?.id], [LEAD, GRP]);
    // والقائمتان متفقتان مع الحسم: لا يضيع بينهما
    assertEquals([(await V.myParticipantIds(GRP)).sort(), (await V.myParticipantIds(LEAD)).sort()], [[OTHER], [ME]]);
  }
});

Deno.test('قائد الدفعة عضو فيها بلا خبير مجموعة: عمله للمشرف العام، ولا يعلق', async () => {
  const w = world({ self: LEAD });
  w.t.cohort_groups[0].advisor_expert_id = null;
  const d = await V.advisorDetail(w.p(ME));
  assertEquals([d.expert?.id, (await V.advisorDetail(w.p(OTHER))).expert?.id], [SUP, LEAD]);
  assertEquals((await V.myParticipantIds(LEAD)).includes(ME), false);
  // والمشرف العام نفسه مشارك: لا خبير يحسم عمله، فيبقى للإدارة
  const s = world({ self: SUP });
  s.t.cohort_groups[0].advisor_expert_id = null; s.t.cohorts[0].advisor_expert_id = null;
  assertEquals((await V.advisorDetail(s.p(ME))).expert, null);
});

Deno.test('عضو فريق الدفعة لا دور له على عمله، وله دوره على غيره', async () => {
  const w = world({ team: true });
  w.t.cohort_groups[0].advisor_expert_id = null;
  const roles = await V.initiativeRolesFor(w.x(GRP), [w.p(ME), w.p(OTHER)]);
  assertEquals([roles.get(ME)?.role ?? null, !!roles.get(OTHER)?.role], [null, true]);
  assertEquals((await V.initiativeRoleOf(w.x(GRP), w.p(ME))).role, null);
});

Deno.test('كل قرار على عمله يُرد own_work، خبيرًا كان أو مديرًا، بالبريد الأساسي أو البديل', async () => {
  for (const alt of [false, true]) {
    world({ alt });
    const me = { email: 'grp@x.test', role: 'super_admin' } as any;
    assertEquals(await codeOf(() => C.adminReview(me, { participant_id: ME, decision: 'accept' })), 'own_work');
    assertEquals(await codeOf(() => C.coreUpdateDecide(me, { participant_id: ME, decision: 'accept' })), 'own_work');
    assertEquals(await codeOf(() => C.adminSecondDecide(me, { participant_id: ME, decision: 'keep', note: 'سبب كاف للقرار' })), 'own_work');
    assertEquals(await codeOf(() => F.vote({ ...me, kind: 'admin' } as any, { participant_id: ME, vote: 'approve' })), 'own_work');
    assertEquals(await codeOf(() => OW.refuseOwn('GRP@x.test', OTHER)), 'ok');
    assertEquals(await codeOf(() => OW.refuseOwn('nobody@x.test', ME)), 'ok');
  }
});

Deno.test('لا يُرشَّح لنفسه محكّمًا في اللجنة، وحساب الاختبار خارج القاعدة', async () => {
  const members = [GRP, LEAD].map((id) => ({ expert_id: id, active: true, status: 'accepted', calibrated_at: '2026-01-01', role: 'judge' }));
  const item = { version_id: 'v', participant_id: ME, advisor_expert_id: null, second_expert_id: null, assigned: [] };
  const open = eligibleJudges(item as any, members as any, { allowAdvisor: true });
  assertEquals(eligibleJudges({ ...item, own_expert_ids: [GRP] } as any, members as any, { allowAdvisor: true }), open.filter((x: string) => x !== GRP));
  const w = world();
  w.t.participants[0].is_test = true;
  OW.resetOwnWork();
  assertEquals(await codeOf(() => OW.refuseOwn('grp@x.test', ME)), 'ok');
});

Deno.test('قرارات الإدارة بأسمائها تمر بالحارس: ما يخصه يُرد قبل التنفيذ، وما يخص غيره ينفَّذ', async () => {
  const w = world();
  w.t.model_submissions = [{ id: U(300), participant_id: ME }, { id: U(301), participant_id: OTHER }];
  const a = { email: 'grp@x.test' };
  const ran: string[] = [];
  const run = (k: string) => async () => { ran.push(k); return k; };
  assertEquals(await codeOf(() => OW.notOwn(run('a'))(a, { participant_id: ME })), 'own_work');
  assertEquals(await codeOf(() => OW.notOwn(run('b'))(a, { participant_id: OTHER })), 'ok');
  assertEquals(await codeOf(() => OW.notOwn(run('c'), (b) => b.participant_ids)(a, { participant_ids: [OTHER, ME] })), 'own_work');
  assertEquals(await codeOf(() => OW.notOwn(run('d'), OW.submissionOwner)(a, { id: U(300) })), 'own_work');
  assertEquals(await codeOf(() => OW.notOwn(run('e'), OW.submissionOwner)(a, { id: U(301) })), 'ok');
  assertEquals(ran, ['b', 'e']);
  // والبوابة تلفّ بها كل قرار إدارة على مشارك
  const src = Deno.readTextFileSync(new URL('./index.ts', import.meta.url));
  for (const k of ['approve', 'review', 'stage-override', 'stage-move', 'review-submission', 'review-bulk']) assertEquals(new RegExp(`'admin\\.${k}': notOwn\\(`).test(src), true, k);
});

Deno.test('الختامي: نائب هو صاحب التقييم خارج النصاب، وقائد هو صاحبه بلا مشرف عام مقعده محجوب فلا يعلق', async () => {
  const F2 = F as any;
  const w = world({ self: GRP, team: true });
  w.t.cohort_groups[0].advisor_expert_id = null;
  w.t.cohorts[0].approval_policy = { signers: 'all' };
  w.t.cohort_experts = [{ cohort_id: CO, expert_id: GRP, team_role: 'deputy', deputy_approved_at: '2026-10-02T00:00:00Z' }];
  const mine = await F2.cohortPolicyFor(w.p(ME)), other = await F2.cohortPolicyFor(w.p(OTHER));
  assertEquals([mine.quorum, mine.holders.deputy, mine.own], [1, [], []]);
  assertEquals([other.quorum, other.holders.deputy], [2, ['grp@x.test']]);
  const s = world({ self: LEAD });
  s.t.cohort_groups[0].advisor_expert_id = null; s.t.app_settings = [];
  resetFallbackCache();
  assertEquals([(await F2.cohortPolicyFor(s.p(ME))).own, (await F2.cohortPolicyFor(s.p(OTHER))).own], [['lead'], []]);
});

Deno.test('الاعتماد الجماعي: ما يخصه يُستبقى بسببه ويمضي غيره، وحساب الاختبار ببريد بديل خارج القاعدة', async () => {
  const w = world();
  const got: string[][] = [];
  const run = OW.ownHeld(async (_a: any, b: any) => { got.push(b.participant_ids); return { success: true, ready: [], held: [] }; });
  const out = await run({ email: 'grp@x.test' }, { participant_ids: [ME, OTHER] });
  assertEquals([got, out.held.map((h: any) => [h.id, h.holds[0].key])], [[[OTHER]], [[ME, 'own_work']]]);
  assertEquals(await codeOf(() => run({ email: 'grp@x.test' }, { participant_ids: [ME] })), 'own_work');
  await run({ email: 'none@x.test' }, { participant_ids: [ME, OTHER] });
  assertEquals(got[1], [ME, OTHER]);
  const src = Deno.readTextFileSync(new URL('./index.ts', import.meta.url));
  assertEquals([/'admin\.approve-bulk': ownHeld\(/, /'admin\.card-action': notOwn\(/].map((r) => r.test(src)), [true, true]);
  w.t.participant_emails = [{ participant_id: OTHER, email: 'try@x.test', participants: { is_test: true } }];
  assertEquals(await codeOf(() => OW.refuseOwn('try@x.test', OTHER)), 'ok');
  w.t.participant_emails[0].participants.is_test = false;
  assertEquals(await codeOf(() => OW.refuseOwn('try@x.test', OTHER)), 'own_work');
});
