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
const LEAD = U(10), DEP = U(11), REV = U(12), GRP = U(13), OUT = U(14);
const P1 = U(100);
const T0 = '2026-12-05T10:00:00.000Z';
const expert = (id: string) => ({ id, full_name: `خبير ${id.slice(-2)}`, email: `e${id.slice(-2)}@example.test`, status: 'active', roles: ['advisor'] });
const APPROVED = { team_role: 'deputy', deputy_assigned_by: 'a@example.test', deputy_approved_by: 'b@example.test', deputy_approved_at: '2026-11-01T00:00:00Z' };

function world({ enabled = true, deputy = APPROVED as Row, cfg = null as Row | null, group = false } = {}) {
  const tables: Record<string, Row[]> = {
    cohorts: [{ id: C, name: 'الدفعة', status: 'running', is_default: false, organization_id: null, advisor_expert_id: LEAD, team_enabled: enabled, visibility: null }],
    participants: [{ id: P1, full_name: 'قائد', email: 'p1@example.test', organization_id: null, is_demo: false, is_test: false, status: 'active' }],
    enrollments: [{ participant_id: P1, cohort_id: C, status: 'active', created_at: '2026-10-01T00:00:00Z' }],
    experts: [expert(LEAD), expert(DEP), expert(REV), expert(GRP), expert(OUT)],
    cohort_groups: group ? [{ id: U(50), cohort_id: C, name: 'المجموعة', advisor_expert_id: GRP, sort: 1 }] : [],
    cohort_group_members: group ? [{ participant_id: P1, cohort_id: C, group_id: U(50) }] : [],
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

// 2ب-واجهة: ملف المشارك يعرض الاعتماد لمن يقبله الخادم وحده (final_decider من finalDeciderOf)
const file = (w: ReturnType<typeof world>, id: string) => withNet(() => FL.participant(w.ex(id), { id: P1 }));
Deno.test('ملف المشارك: النائب المعتمد يفتحه بصفة قرار الختامي، وعضو الاطلاع 403 كما كان', async () => {
  const w = world();
  const f: any = await file(w, DEP);
  assertEquals(f.final_decider, { as: 'deputy', role: 'deputy_approved' });
  assertEquals(f.can.final_edit, true);
  assertEquals(f.scope, 'team');
  // لا يوسَّع للنائب غير الختامي: الملاحظات والإجابات والقاعة للمستشار وحده
  assertEquals([f.can.answers, f.can.observe, f.can.hall], [false, false, false]);
  // ولا بيانات غير الختامي: لا تواصل ولا نماذج ولا قياس ولا كتيب ولا جلسات ولا أقران
  assertEquals([f.participant.email, f.participant.phone, f.profile, f.continuous, f.pass_checklist], [null, null, null, null, null]);
  assertEquals([f.models, f.assessments, f.book, f.observations], [[], [], [], []]);
  for (const k of ['sessions', 'peer', 'needs', 'journey', 'milestones', 'points', 'commitments', 'manager_rating']) assertEquals(k in f, false, k);
  assertEquals(f.final?.record?.status, 'pending');
  assertEquals(await codeOf(file(w, REV)), '403:bad_request');
  const w2 = world({ deputy: { team_role: 'deputy' } });
  assertEquals(await codeOf(file(w2, DEP)), '403:bad_request');
});

Deno.test('ملف المشارك: القائد final_decider = lead، ودفعة غير مفعّلة كما كانت', async () => {
  const w = world();
  const f: any = await file(w, LEAD);
  assertEquals([f.final_decider, f.can.final_edit, f.scope], [{ as: 'lead', role: 'lead' }, true, 'advisor']);
  const w2 = world({ enabled: false });
  assertEquals(await codeOf(file(w2, DEP)), '403:bad_request');
  const f2: any = await file(w2, LEAD);
  assertEquals(f2.final_decider, { as: 'lead', role: 'lead' });
});

Deno.test('قائد المجموعة: بوابة الختامي وبوابة الوثيقة تتفقان (lead يُقبل مباشرة)', async () => {
  const { decisionGate, initiativeRoleOf } = await import('./advisor.ts');
  const w = world({ group: true });
  const p = w.tables.participants[0] as { id: string };
  for (const id of [GRP, LEAD, DEP, REV, OUT]) {
    const doc = await codeOf(withNet(() => decisionGate(w.ex(id), p)));
    const fin = await codeOf(withNet(() => FL.finalDeciderOf(w.ex(id), P1)));
    const role = (await withNet(() => initiativeRoleOf(w.ex(id), p))).role;
    assertEquals(fin === 'ok', doc === 'ok', `${id} role=${role} doc=${doc} final=${fin}`);
  }
  assertEquals((await withNet(() => FL.finalDeciderOf(w.ex(GRP), P1))).as, 'lead');
});

Deno.test('الصوت: البريد يُطبَّع، فصوت الشخص نفسه بحالة أحرف أخرى يحل محل الأول ويُخزَّن صغيرًا', async () => {
  const w = world({ cfg: { approval: 'committee', min_votes: 2 } });
  w.tables.final_evaluations[0].votes = [{ by: 'E10@Example.Test', vote: 'return', as: 'lead', note: 'سبب قديم مكتوب', at: T0 }];
  assertEquals(await codeOf(vote(w, LEAD)), 'ok');
  const votes = w.tables.final_evaluations[0].votes;
  assertEquals(votes.map((v: Row) => v.by), ['e10@example.test']);
});

Deno.test('لوحة النائب المعتمد: الختامي المرفوع صف في «راجع» يفتح الملف، ولعضو الاطلاع لا شيء', async () => {
  const { reviews } = await import('./advisor.ts');
  const w = world();
  const dep: any = await withNet(() => reviews(w.ex(DEP)));
  assertEquals((dep.team_finals || []).map((x: Row) => x.participant_id), [P1]);
  const rev: any = await withNet(() => reviews(w.ex(REV)));
  assertEquals((rev.team_finals || []).length, 0);
});

// ما ينتظر قراره في ملف المشارك وفي صندوق النائب هو ما يقبل الخادم صوته فيه الآن (final-await.ts)
Deno.test('الختامي المنتظر في الملف وصندوق النائب: من صوّت، ومن خارج لائحة الاعتماد، والمحجوب بإعداد الرؤية لا ينتظرهم', async () => {
  const V = await import('./advisor.ts');
  const seen = async (cfg: Row | null, set: (w: ReturnType<typeof world>) => void = () => {}) => {
    const w = world({ cfg });
    set(w);
    const f: any = await file(w, LEAD), r: any = await withNet(() => V.reviews(w.ex(DEP)));
    return [(f.needs || []).some((x: any) => x.key === 'final'), r.team_finals.length === 1];
  };
  assertEquals(await seen(null), [true, true]);
  assertEquals(await seen({ approval: 'expert', committee: ['e99@example.test'] }), [false, false]);
  assertEquals(await seen({ approval: 'expert', committee: ['e11@example.test'] }), [false, true]);
  assertEquals(await seen(null, (w) => { w.tables.cohorts[0].visibility = { adv_final_edit: false }; }), [false, false]);
  assertEquals(await seen(null, (w) => { w.tables.final_evaluations[0].votes = [{ by: w.ex(LEAD).email, vote: 'approve', as: 'lead', at: T0 }]; }), [false, true]);
});
