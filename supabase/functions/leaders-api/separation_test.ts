// تصور قرار الشهادة، المرحلة 2د: الفصل بين من قيّم ومن اعتمد (قرار 4، PRD-N01)، والحد الأدنى للتقييمات (قرار 5)
import './_test_env.ts';
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake, withNet } from './_fake_db.ts';
const FL = await import('./file.ts');
const F = await import('./final.ts');
const TM = await import('./team.ts');
const FJ = await import('./final.js');
const { Fail } = await import('./core.ts');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const C = U(1), DEF = U(2), PROG = U(7);
const LEAD = U(10), DEP = U(11), REV = U(12);
const P1 = U(100);
const T0 = '2026-12-05T10:00:00.000Z';
const ADMIN = { email: 'admin@example.test', role: 'super_admin' } as any;
const expert = (id: string) => ({ id, full_name: `خبير ${id.slice(-2)}`, email: `e${id.slice(-2)}@example.test`, status: 'active', roles: ['advisor'] });
const APPROVED = { team_role: 'deputy', deputy_assigned_by: 'a@example.test', deputy_approved_by: 'b@example.test', deputy_approved_at: '2026-11-01T00:00:00Z' };
const snap = (policy: Row | null, large = false) => ({ decision: 'pass', score: 75, config_version: 1, large_adjust: large, ...(policy ? { policy } : {}) });

function world({ policy = null as Row | null, cohortPolicy = null as Row | null, pending = false, enabled = true, cfg = null as Row | null, large = false } = {}) {
  const tables: Record<string, Row[]> = {
    cohorts: [
      { id: C, name: 'الدفعة', status: 'running', is_default: false, organization_id: null, program_id: PROG, advisor_expert_id: LEAD, team_enabled: enabled, visibility: null, approval_policy: cohortPolicy, approval_policy_pending: pending },
      { id: DEF, name: 'المفتوحة', status: 'running', is_default: true, organization_id: null, program_id: PROG, advisor_expert_id: null, team_enabled: false, visibility: null, approval_policy: null, approval_policy_pending: true },
    ],
    participants: [{ id: P1, full_name: 'قائد', email: 'p1@example.test', organization_id: null, is_demo: false, is_test: false, status: 'active' }],
    enrollments: [{ participant_id: P1, cohort_id: C, status: 'active', created_at: '2026-10-01T00:00:00Z' }],
    experts: [expert(LEAD), expert(DEP), expert(REV)],
    cohort_groups: [], cohort_group_members: [],
    cohort_experts: [{ cohort_id: C, expert_id: DEP, ...APPROVED }, { cohort_id: C, expert_id: REV, team_role: 'reviewer' }],
    programs: [{ id: PROG, name: 'البرنامج', is_default: true, final_eval: cfg }],
    final_evaluations: [{ participant_id: P1, program_id: PROG, adjust: {}, score: 75, decision: 'pass', status: 'pending', votes: [], submitted_by: 'sub@example.test', submitted_at: T0, updated_at: T0,
      snapshot: snap(policy, large) }],
    certificate_decision_log: [], certificates: [], capstones: [], assessments: [], audit_log: [], mail_events: [], mail_queue: [], participant_emails: [], points_ledger: [],
    app_settings: [], consent_events: [], participant_notifications: [], expert_requests: [], model_submissions: [], organizations: [],
  };
  installFake(tables, { embed: (t, r, all) => (t === 'cohort_group_members' ? { cohort_groups: all.cohort_groups.find((g) => g.id === r.group_id) || null }
    : t === 'assessments' ? { instruments: { kind: 'post' }, assessment_results: [{ composite_pct: 80, knowledge_pct: 80, skill_pct: 80 }] } : null) });
  const ex = (id: string) => tables.experts.find((x) => x.id === id)!;
  return { tables, ex };
}
const vote = (w: ReturnType<typeof world>, id: string) => withNet(() => FL.finalVote(w.ex(id), { participant_id: P1, vote: 'approve' }));
const voteSure = (w: ReturnType<typeof world>, id: string) => withNet(() => FL.finalVote(w.ex(id), { participant_id: P1, vote: 'approve', confirm_self: true }));
const codeOf = async (q: Promise<unknown>) => { try { await q; return 'ok'; } catch (e) { return e instanceof Fail ? `${e.status}:${(e as any).code || ''}` : `throw:${(e as Error).message}`; } };
const ALL2 = { source: 'cohort', signers: 'all', quorum: 2 };


// PRD-N01: القائد قبل الوثيقة ورفع الختامي بلا تعديل، ثم يعتمده بنفسه
const selfEval = (w: ReturnType<typeof world>) => {
  w.tables.capstones.push({ participant_id: P1, score: 80, status: 'approved', reviewed_by: 'e10@example.test', approved_by: 'e10@example.test' });
  w.tables.final_evaluations[0].submitted_by = 'e10@example.test';
};
const ANY_BLOCK = { source: 'cohort', signers: 'any', quorum: 2, separation: 'block' };

Deno.test('PRD-N01 في block: من قبل الوثيقة ورفع الختامي لا يعتمد وحده (403 separation_blocked)، ويعتمده النائب', async () => {
  const w = world({ policy: ANY_BLOCK });
  selfEval(w);
  let msg = '';
  try { await vote(w, LEAD); } catch (e) { msg = (e as Error).message; }
  assertEquals(msg, FJ.SEPARATION_BLOCKED_AR);
  assertEquals(await codeOf(vote(w, LEAD)), '403:separation_blocked');
  assertEquals([w.tables.final_evaluations[0].status, w.tables.final_evaluations[0].votes.length, w.tables.certificate_decision_log.length], ['pending', 0, 0]);
  assertEquals(await codeOf(vote(w, DEP)), 'ok');
  assertEquals(w.tables.final_evaluations[0].status, 'approved');
  assertEquals(w.tables.certificate_decision_log.map((r) => [r.self_approved, r.decided_as]), [[false, 'deputy']]);
});

Deno.test('PRD-N01 في warn (الافتراض): يُطلب تأكيد «أنت من قيّم»، وبعده يعتمد ويُسجَّل self_approved', async () => {
  const w = world({ policy: { source: 'cohort', signers: 'any', quorum: 2 } });
  selfEval(w);
  let msg = '';
  try { await vote(w, LEAD); } catch (e) { msg = (e as Error).message; }
  assertEquals(msg.startsWith('أنت من قيّم وتعتمد بنفسك'), true);
  assertEquals(await codeOf(vote(w, LEAD)), '409:self_approve_confirm');
  assertEquals(w.tables.final_evaluations[0].status, 'pending');
  assertEquals(w.tables.certificate_decision_log.length, 0);
  assertEquals(await codeOf(voteSure(w, LEAD)), 'ok');
  assertEquals(w.tables.certificate_decision_log.map((r) => [r.self_approved, r.evaluated_by]), [[true, 'e10@example.test']]);

  // غير المقيّم لا يُسأل
  const w2 = world({ policy: { source: 'cohort', signers: 'any', quorum: 2 } });
  selfEval(w2);
  assertEquals(await codeOf(vote(w2, DEP)), 'ok');
});

Deno.test('block: صوت من قيّم يُقبل إن لم يكمل الاعتماد، ويكتمل بموافق مستقل («الجميع»)', async () => {
  const w = world({ policy: { ...ALL2, separation: 'block' } });
  selfEval(w);
  assertEquals(await codeOf(vote(w, LEAD)), 'ok');
  assertEquals(w.tables.final_evaluations[0].status, 'pending');
  assertEquals(await codeOf(vote(w, DEP)), 'ok');
  assertEquals(w.tables.final_evaluations[0].status, 'approved');
  assertEquals(w.tables.certificate_decision_log.map((r) => r.self_approved), [true]);
});

Deno.test('block يسري على المدير (قرار 8): المدير الذي رفع التقييم لا يعتمده وحده ولو بسبب، والمدير المستقل يعتمد', async () => {
  const w = world({ policy: ANY_BLOCK });
  w.tables.final_evaluations[0].submitted_by = ADMIN.email;
  const note = 'سبب مكتوب لاعتماد المدير';
  assertEquals(await codeOf(withNet(() => F.vote(ADMIN, { participant_id: P1, vote: "approve", note }))), '403:separation_blocked');
  const w2 = world({ policy: ANY_BLOCK });
  selfEval(w2);
  assertEquals(await codeOf(withNet(() => F.vote(ADMIN, { participant_id: P1, vote: "approve", note }))), 'ok');
  assertEquals(w2.tables.final_evaluations[0].status, 'approved');
});

Deno.test('التثبيت: block في الدفعة الآن لا يمس تقييمًا رُفع بـwarn، وblock المثبّت يبقى ولو صارت الدفعة warn', async () => {
  const w = world({ policy: { source: 'cohort', signers: 'any', quorum: 2 }, cohortPolicy: { signers: 'any', separation: 'block' } });
  selfEval(w);
  assertEquals(await codeOf(voteSure(w, LEAD)), 'ok');
  const w2 = world({ policy: ANY_BLOCK, cohortPolicy: { signers: 'any' } });
  selfEval(w2);
  assertEquals(await codeOf(vote(w2, LEAD)), '403:separation_blocked');
});

Deno.test('مصدر البرنامج والدفعة بلا سياسة: لا فصل ولا حد، كما كان', async () => {
  const w = world({ cohortPolicy: null });
  selfEval(w);
  assertEquals(await codeOf(vote(w, LEAD)), 'ok');
  assertEquals(FJ.separationBlock(FJ.resolvePolicy({}), 'x@y.z', [{ by: 'x@y.z', vote: 'approve' }], { done: true }, ['x@y.z']), null);
  assertEquals(FJ.minEvaluationsBlock(FJ.resolvePolicy({}), []), null);
});

Deno.test('المحللات: السياسة تحمل الفصل والحد وتُثبَّت في اللقطة وتُقرأ منها؛ القيم الافتراضية لا تُكتب', () => {
  assertEquals(FJ.cohortPolicyOf({ signers: 'any', separation: 'warn', min_evaluations: 0 }), { signers: 'any' });
  assertEquals(FJ.cohortPolicyOf({ signers: 'any', separation: 'block', min_evaluations: 2 }), { signers: 'any', separation: 'block', min_evaluations: 2 });
  assertEquals(FJ.cohortPolicyOf({ signers: 'any', separation: 'x', min_evaluations: 9 }), { signers: 'any' });
  const pol = FJ.resolvePolicy({ cohort: { approval_policy: { signers: 'all', separation: 'block', min_evaluations: 2 } }, quorum: 2 });
  const s = FJ.policySnapshot(pol);
  assertEquals(s, { source: 'cohort', signers: 'all', quorum: 2, separation: 'block', min_evaluations: 2 });
  const back = FJ.frozenPolicy({ policy: s }, null);
  assertEquals([back.separation, back.min_evaluations], ['block', 2]);
});

Deno.test('الحد الأدنى: «تقييم» = شخص مختلف في من قيّم (مقرر الوثيقة، الرافع، المعدِّل)', () => {
  const pol = FJ.resolvePolicy({ cohort: { approval_policy: { signers: 'any', min_evaluations: 2 } } });
  assertEquals(typeof FJ.minEvaluationsBlock(pol, FJ.decisionEvaluators({ submitted_by: 'a@x.y' }, 'A@x.y')), 'string');
  assertEquals(FJ.minEvaluationsBlock(pol, FJ.decisionEvaluators({ submitted_by: 'a@x.y' }, 'b@x.y')), null);
  assertEquals(FJ.minEvaluationsBlock(pol, FJ.decisionEvaluators({ submitted_by: 'a@x.y', adjust: { edited_by: ['c@x.y'] } })), null);
  assertEquals(FJ.minEvaluationsBlock(FJ.resolvePolicy({ cohort: { approval_policy: { signers: 'any' } } }), ['a@x.y']), null);
});

Deno.test('admin.cohort-approval-policy: يحفظ الفصل والحد بتحقق وتدقيق، ويرفض block مع مخوّل واحد', async () => {
  const w = world({ cohortPolicy: { signers: 'any' } });
  assertEquals(await codeOf(TM.approvalPolicySave(ADMIN, { cohort_id: C, signers: 'any', separation: 'deny' })), '400:bad_separation');
  assertEquals(await codeOf(TM.approvalPolicySave(ADMIN, { cohort_id: C, signers: 'any', min_evaluations: 6 })), '400:bad_min_evaluations');
  assertEquals(await codeOf(TM.approvalPolicySave(ADMIN, { cohort_id: C, signers: 'any', min_evaluations: 1.5 })), '400:bad_min_evaluations');
  assertEquals(await codeOf(TM.approvalPolicySave(ADMIN, { cohort_id: C, signers: 'any', separation: 'block', min_evaluations: 2 })), '409:separation_min_conflict');
  assertEquals(await codeOf(TM.approvalPolicySave(ADMIN, { cohort_id: C, signers: 'any', separation: 'block', min_evaluations: 1 })), 'ok');
  assertEquals(w.tables.cohorts[0].approval_policy, { signers: 'any', separation: 'block', min_evaluations: 1 });
  assertEquals(await codeOf(TM.approvalPolicySave(ADMIN, { cohort_id: C, signers: 'any', separation: 'warn', min_evaluations: 2 })), 'ok');
  const a = w.tables.audit_log.filter((r) => r.action === 'team.approval-policy').at(-1);
  assertEquals(JSON.stringify(a || {}).includes('"min_evaluations":2'), true);
  // «المسؤول وحده» مخوّل واحد: المنع يُحبس فيه الاعتماد فيُرفض
  assertEquals(await codeOf(TM.approvalPolicySave(ADMIN, { cohort_id: C, signers: 'lead', separation: 'block' })), '409:separation_single_signer');
  // بلا نائب معتمد: القائد وحده
  w.tables.cohort_experts[0].deputy_approved_at = null;
  assertEquals(await codeOf(TM.approvalPolicySave(ADMIN, { cohort_id: C, signers: 'all', separation: 'block' })), '409:separation_single_signer');
  // طلب قديم بـsigners وحده = الافتراض (warn و0)
  assertEquals(await codeOf(TM.approvalPolicySave(ADMIN, { cohort_id: C, signers: 'all' })), 'ok');
  assertEquals(w.tables.cohorts[0].approval_policy, { signers: 'all' });
});

Deno.test('2د: block بلا موقّع فريق مستقل يُرفض عند الرفع، وwarn والبرنامج كما هما', () => {
  const pol = (separation: string, signers = 'any') => FJ.resolvePolicy({ cohort: { approval_policy: { signers, separation } }, quorum: 2 });
  const holders = { lead: 'L@x.y', deputy: ['d@x.y'] };
  // النائب قرر الوثيقة والقائد رفع: لا يبقى مستقل
  assertEquals(typeof FJ.separationNoSigner(pol('block'), holders, FJ.decisionEvaluators({ submitted_by: 'l@x.y' }, 'd@x.y')), 'string');
  assertEquals(FJ.separationNoSigner(pol('block'), holders, FJ.decisionEvaluators({ submitted_by: 'l@x.y' }, null)), null);
  assertEquals(typeof FJ.separationNoSigner(pol('block', 'lead'), holders, ['l@x.y']), 'string');
  assertEquals(FJ.separationNoSigner(pol('warn'), holders, ['l@x.y', 'd@x.y']), null);
  assertEquals(FJ.separationNoSigner(FJ.resolvePolicy({}), holders, ['l@x.y', 'd@x.y']), null);
  assertEquals(FJ.separationNoSigner(pol('block'), { lead: null, deputy: [] }, ['a@x.y']), null);
});

// PRD-N18: مقيّم الوثيقة من reviewed_by (من قيّمها) لا من approved_by. تأييد الراعي والاعتماد الآلي كانا يُسقطان المسؤول من المقيّمين،
// ومدير اعتمد وثيقة قيّمها غيره كان يُعدّ مقيّمًا فيُحجب عن اعتماد الختامي. النائب رفع الختامي في الحالات الثلاث
for (const [name, approvedBy, who, want] of [
  ['تأييد الراعي: المسؤول قيّم ثم يعتمد وحده فيُحجب', 'sponsor:s@example.test', 'lead', '403:separation_blocked'],
  ['الاعتماد الآلي: المسؤول قيّم ثم يعتمد وحده فيُحجب', 'system', 'lead', '403:separation_blocked'],
  ['مدير اعتمد وثيقة قيّمها المسؤول: يعتمد المدير الختامي', 'admin@example.test', 'admin', 'ok'],
] as const) {
  Deno.test(`PRD-N18 في block: ${name}`, async () => {
    const w = world({ policy: ANY_BLOCK });
    w.tables.capstones.push({ participant_id: P1, score: 80, status: 'approved', reviewed_by: 'e10@example.test', approved_by: approvedBy });
    w.tables.final_evaluations[0].submitted_by = 'e11@example.test';
    const q = who === 'admin' ? withNet(() => F.vote(ADMIN, { participant_id: P1, vote: 'approve', note: 'اعتماد طارئ بسبب مكتوب كافٍ' })) : vote(w, LEAD);
    const real = console.error; console.error = () => {};
    try { assertEquals(await codeOf(q), want); } finally { console.error = real; }
    assertEquals(w.tables.final_evaluations[0].status, want === 'ok' ? 'approved' : 'pending');
  });
}
