// تصور قرار الشهادة، المرحلة 2ب: جهة الختامي من البوابة هي فريق الدفعة (initiativeRoleOf كقرار الوثيقة).
// القائد يصوّت ويُسجَّل lead، والنائب المعتمد يصوّت ويُسجَّل deputy، وعضو الاطلاع والنائب غير المعتمد 403 not_decider،
// والدفعة غير المفعّلة الفريق سلوكها كما كان حرفيًا (المستشار وحده، ومن خارج النطاق 403 بلا رمز)
import './_test_env.ts';
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake, withNet } from './_fake_db.ts';
const FL = await import('./file.ts');
const F = await import('./final.ts');
const { Fail } = await import('./core.ts');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const C = U(1), PROG = U(7);
const LEAD = U(10), DEP = U(11), REV = U(12), OUT = U(14);
const P1 = U(100);
const T0 = '2026-12-05T10:00:00.000Z';
const expert = (id: string) => ({ id, full_name: `خبير ${id.slice(-2)}`, email: `e${id.slice(-2)}@example.test`, status: 'active', roles: ['advisor'] });
const APPROVED = { team_role: 'deputy', deputy_assigned_by: 'a@example.test', deputy_approved_by: 'b@example.test', deputy_approved_at: '2026-11-01T00:00:00Z' };

function world({ enabled = true, deputy = APPROVED as Row, cfg = null as Row | null } = {}) {
  const tables: Record<string, Row[]> = {
    cohorts: [{ id: C, name: 'الدفعة', status: 'running', is_default: false, organization_id: null, advisor_expert_id: LEAD, team_enabled: enabled, visibility: null }],
    participants: [{ id: P1, full_name: 'قائد', email: 'p1@example.test', organization_id: null, is_demo: false, is_test: false, status: 'active' }],
    enrollments: [{ participant_id: P1, cohort_id: C, status: 'active', created_at: '2026-10-01T00:00:00Z' }],
    experts: [expert(LEAD), expert(DEP), expert(REV), expert(OUT)],
    cohort_groups: [], cohort_group_members: [],
    cohort_experts: [{ cohort_id: C, expert_id: DEP, ...deputy }, { cohort_id: C, expert_id: REV, team_role: 'reviewer' }],
    programs: [{ id: PROG, name: 'البرنامج', is_default: true, final_eval: cfg }],
    final_evaluations: [{ participant_id: P1, program_id: PROG, adjust: {}, score: 75, decision: 'pass', status: 'pending', votes: [], submitted_by: 'sub@example.test', submitted_at: T0, updated_at: T0,
      snapshot: { decision: 'pass', score: 75, config_version: 1, large_adjust: false } }],
    certificate_decision_log: [], certificates: [], capstones: [], assessments: [], audit_log: [], mail_events: [], mail_queue: [], participant_emails: [], points_ledger: [],
    app_settings: [], consent_events: [], participant_notifications: [], expert_requests: [], model_submissions: [], organizations: [],
  };
  installFake(tables, { embed: (t, r, all) => (t === 'cohort_group_members' ? { cohort_groups: all.cohort_groups.find((g) => g.id === r.group_id) || null } : null) });
  const ex = (id: string) => tables.experts.find((x) => x.id === id)!;
  return { tables, ex };
}
const vote = (w: ReturnType<typeof world>, id: string) => withNet(() => FL.finalVote(w.ex(id), { participant_id: P1, vote: 'approve' }));
const codeOf = async (q: Promise<unknown>) => { try { await q; return 'ok'; } catch (e) { return e instanceof Fail ? `${e.status}:${(e as any).code || ''}` : `throw:${(e as Error).message}`; } };

Deno.test('دفعة مفعّلة: النائب المعتمد يصوّت على الختامي ويُسجَّل decided_as = deputy', async () => {
  const w = world();
  assertEquals(await codeOf(vote(w, DEP)), 'ok');
  assertEquals(w.tables.final_evaluations[0].status, 'approved');
  assertEquals(w.tables.certificate_decision_log.map((r) => r.decided_as), ['deputy']);
});

Deno.test('دفعة مفعّلة: القائد يصوّت ويُسجَّل lead', async () => {
  const w = world();
  assertEquals(await codeOf(vote(w, LEAD)), 'ok');
  assertEquals(w.tables.certificate_decision_log.map((r) => r.decided_as), ['lead']);
});

Deno.test('دفعة مفعّلة: عضو الاطلاع والنائب غير المعتمد 403 not_decider في الصوت والحفظ، ومن خارجها 403 كما كان', async () => {
  const w = world();
  assertEquals(await codeOf(vote(w, REV)), '403:not_decider');
  assertEquals(await codeOf(withNet(() => FL.finalSave(w.ex(REV), { participant_id: P1 }))), '403:not_decider');
  assertEquals(await codeOf(vote(w, OUT)), '403:bad_request');
  const w2 = world({ deputy: { team_role: 'deputy' } });
  assertEquals(await codeOf(vote(w2, DEP)), '403:not_decider');
  assertEquals(w.tables.final_evaluations[0].status, 'pending');
  assertEquals(w.tables.certificate_decision_log.length + w2.tables.certificate_decision_log.length, 0);
});

Deno.test('دفعة مفعّلة: قائمة committee تمنع القائد والنائب المعتمد سواء، فلا يتجاوزها النائب', async () => {
  const cfg = { approval: 'expert', committee: ['e99@example.test'] };
  for (const id of [LEAD, DEP]) {
    const w = world({ cfg });
    assertEquals(await codeOf(vote(w, id)), '403:vote_blocked');
    assertEquals(w.tables.final_evaluations[0].status, 'pending');
  }
  const w2 = world({ cfg: { approval: 'expert', committee: ['e11@example.test'] } });
  assertEquals(await codeOf(vote(w2, DEP)), 'ok');
  assertEquals(w2.tables.certificate_decision_log.map((r) => r.decided_as), ['deputy']);
});

Deno.test('مسار المدير: super_admin يصوّت ويُسجَّل admin (دور الحساب ليس دور توقيع)', async () => {
  const w = world();
  assertEquals(await codeOf(withNet(() => F.vote({ email: 'sa@example.test', role: 'super_admin' } as any, { participant_id: P1, vote: 'approve' }))), 'ok');
  assertEquals(w.tables.final_evaluations[0].status, 'approved');
  assertEquals(w.tables.certificate_decision_log.map((r) => r.decided_as), ['admin']);
});

Deno.test('دفعة غير مفعّلة: سلوك مطابق، المستشار يصوّت lead، والنائب والعضو خارج النطاق 403 بلا not_decider', async () => {
  const w = world({ enabled: false });
  assertEquals(await codeOf(vote(w, DEP)), '403:bad_request');
  assertEquals(await codeOf(vote(w, REV)), '403:bad_request');
  assertEquals(await codeOf(vote(w, LEAD)), 'ok');
  assertEquals(w.tables.certificate_decision_log.map((r) => r.decided_as), ['lead']);
});

Deno.test('المدير بلا دور يبقى admin، والمسار القديم بصفة advisor لا يوقّع', async () => {
  const w = world();
  assertEquals(await codeOf(withNet(() => F.vote({ email: 'admin@example.test' } as any, { participant_id: P1, vote: 'approve' }))), 'ok');
  assertEquals(w.tables.certificate_decision_log.map((r) => r.decided_as), ['admin']);
  world();
  assertEquals(await codeOf(withNet(() => F.vote({ email: 'x@example.test', as: 'advisor' } as any, { participant_id: P1, vote: 'approve' }))), '403:not_decider');
});

Deno.test('النائب المعتمد يقرأ الختامي الذي يصوّت عليه، وعضو الاطلاع خارج نطاق المستشار 403 كما كان', async () => {
  const w = world();
  assertEquals(await codeOf(withNet(() => FL.finalGet(w.ex(DEP), { participant_id: P1 }))), 'ok');
  assertEquals(await codeOf(withNet(() => FL.finalGet(w.ex(REV), { participant_id: P1 }))), '403:bad_request');
});
