// تصور قرار الشهادة، المرحلة 2هـ: استثناء المبادرة يغلب الدفعة؛ بلا سبب يُرفض؛ يُثبَّت بعد أول توقيع؛ ويُثبَّت في اللقطة عند الرفع (initiative)
import './_test_env.ts';
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake, withNet } from './_fake_db.ts';
const FL = await import('./file.ts');
const F = await import('./final.ts');
const TM = await import('./team.ts');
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
const codeOf = async (q: Promise<unknown>) => { try { await q; return 'ok'; } catch (e) { return e instanceof Fail ? `${e.status}:${(e as any).code || ''}` : `throw:${(e as Error).message}`; } };
const ALL2 = { source: 'cohort', signers: 'all', quorum: 2 };

const OV = (w: ReturnType<typeof world>, ov: Row | null) => {
  w.tables.capstones = [{ participant_id: P1, status: 'approved', score: 80, approval_policy_override: ov }];
};
const L = await import('./final.js');

Deno.test('resolvePolicy: استثناء المبادرة يغلب الدفعة والبرنامج، ومصدره initiative، واللقطة تحفظه كما هو', () => {
  const p = L.resolvePolicy({ program: null, cohort: { approval_policy: { signers: 'all' } }, initiative: { approval_policy_override: { signers: 'lead', separation: 'block', min_evaluations: 2 } }, quorum: 2 });
  assertEquals([p.source, p.signers, p.separation, p.min_evaluations, p.quorum], ['initiative', 'lead', 'block', 2, 2]);
  assertEquals(L.resolvePolicy({ cohort: { approval_policy: { signers: 'all' } }, initiative: { approval_policy_override: null } }).source, 'cohort');
  assertEquals(L.resolvePolicy({ initiative: { approval_policy_override: { signers: 'bogus' } } }).source, 'default');
  assertEquals(L.resolvePolicy({ program: { final_eval: { approval: 'committee_majority' } }, initiative: { approval_policy_override: { signers: 'any' } } }).source, 'initiative');
  const snap = L.policySnapshot(p);
  assertEquals(snap, { source: 'initiative', signers: 'lead', quorum: 2, separation: 'block', min_evaluations: 2 });
  const back = L.frozenPolicy({ policy: snap }, null);
  assertEquals([back.source, back.signers, back.separation], ['initiative', 'lead', 'block']);
  assertEquals(L.policyMethod(back), 'initiative:lead');
  assertEquals(L.teamPolicy(null, 'initiative', back, 2, ['lead']).source, 'initiative');
  assertEquals(L.isTeamPolicy(back), true);
});

Deno.test('التصويت بلقطة initiative:lead: النائب 403 بنص المبادرة، والقائد يعتمد ويُسجَّل initiative:lead', async () => {
  const w = world({ policy: { source: 'initiative', signers: 'lead', quorum: 2 }, cohortPolicy: { signers: 'any' } });
  let msg = '';
  try { await vote(w, DEP); } catch (e) { msg = (e as Error).message; }
  assertEquals(msg, F.LEAD_ONLY_INITIATIVE_AR);
  assertEquals(await codeOf(vote(w, LEAD)), 'ok');
  assertEquals(w.tables.final_evaluations[0].status, 'approved');
  assertEquals(w.tables.certificate_decision_log.map((r) => r.method), ['initiative:lead']);
});

Deno.test('الرفع يثبّت الاستثناء في اللقطة (source initiative) ويغلب سياسة الدفعة، ويُغني عن إلزام الاختيار', async () => {
  const w = world({ cohortPolicy: null, pending: true, cfg: { weights: { continuous: 0, milestones: 0, project: 50, post: 50 } } });
  w.tables.final_evaluations = [];
  OV(w, { signers: 'all' });
  w.tables.assessments = [{ id: U(55), participant_id: P1, status: 'submitted', submitted_at: '2026-11-01T00:00:00Z' }];
  const cp: any = await withNet(() => F.cohortPolicyFor({ id: P1, organization_id: null, is_demo: false }));
  assertEquals([cp.pending, cp.quorum], [false, 2]);
  assertEquals(await codeOf(withNet(() => F.save(ADMIN, { participant_id: P1, submit: true, adjust: { decision: { value: 'pass', reason: 'سبب كاف للقرار هنا' } } }))), 'ok');
  const { notified, absent_hours, ...pol } = w.tables.final_evaluations[0].snapshot.policy;
  assertEquals(pol, { source: 'initiative', signers: 'all', quorum: 2 });
  assertEquals([Object.keys(notified).length, absent_hours], [2, 168]);
  // تغيير الاستثناء بعد الرفع لا يغيّر التقييم المرفوع
  w.tables.capstones[0].approval_policy_override = { signers: 'any' };
  assertEquals(await codeOf(vote(w, LEAD)), 'ok');
  assertEquals(w.tables.final_evaluations[0].status, 'pending');
  assertEquals(await codeOf(vote(w, DEP)), 'ok');
  assertEquals(w.tables.final_evaluations[0].status, 'approved');
});

Deno.test('admin.initiative-approval-policy: سبب إلزامي، حفظ وتدقيق، عرض المصدر الفعلي، وإزالة تعيد الوراثة', async () => {
  const w = world({ cohortPolicy: { signers: 'any' } });
  w.tables.final_evaluations = [];
  OV(w, null);
  assertEquals(await codeOf(F.initiativePolicySave(ADMIN, { participant_id: P1, signers: 'lead' })), '400:reason_required');
  assertEquals(await codeOf(F.initiativePolicySave(ADMIN, { participant_id: P1, signers: 'majority', reason: 'سبب كاف' })), '400:bad_request');
  assertEquals(await codeOf(withNet(() => F.initiativePolicySave(ADMIN, { participant_id: P1, signers: 'lead', reason: 'سبب كاف هنا' }))), 'ok');
  assertEquals(w.tables.capstones[0].approval_policy_override, { signers: 'lead' });
  assertEquals('approval_policy_override_reason' in w.tables.capstones[0], false);
  const au = w.tables.audit_log.find((r) => r.action === 'initiative.approval-policy');
  assertEquals(au?.after?.reason, 'سبب كاف هنا');
  const view: any = await withNet(() => F.initiativePolicyGet({ participant_id: P1 }));
  assertEquals([view.ready, view.frozen, view.effective.source, view.effective.source_ar, view.effective.signers, view.reason], [true, false, 'initiative', 'المبادرة', 'lead', 'سبب كاف هنا']);
  assertEquals(view.cohort_policy, { signers: 'any' });
  // block مع القائد وحده («المسؤول وحده») مرفوض: لا يبقى من يعتمد غير من قيّم
  assertEquals(await codeOf(withNet(() => F.initiativePolicySave(ADMIN, { participant_id: P1, signers: 'lead', separation: 'block', reason: 'سبب كاف هنا' }))), '409:separation_single_signer');
  assertEquals(await codeOf(withNet(() => F.initiativePolicySave(ADMIN, { participant_id: P1, signers: 'all', separation: 'block', reason: 'سبب كاف هنا' }))), 'ok');
  assertEquals(await codeOf(withNet(() => F.initiativePolicySave(ADMIN, { participant_id: P1, signers: 'inherit', reason: 'نعود لسياسة الدفعة' }))), 'ok');
  assertEquals(w.tables.capstones[0].approval_policy_override, null);
  const v2: any = await withNet(() => F.initiativePolicyGet({ participant_id: P1 }));
  assertEquals([v2.effective.source, v2.effective.source_ar], ['cohort', 'الدفعة']);
  w.tables.cohorts[0].approval_policy = null;
  const v3: any = await withNet(() => F.initiativePolicyGet({ participant_id: P1 }));
  assertEquals([v3.effective.source, v3.effective.source_ar], ['default', 'البرنامج']);
  // بلا وثيقة: لا يُحدَّد استثناء
  w.tables.capstones = [];
  assertEquals(await codeOf(withNet(() => F.initiativePolicySave(ADMIN, { participant_id: P1, signers: 'any', reason: 'سبب كاف هنا' }))), '409:no_capstone');
});

Deno.test('التثبيت بعد أول توقيع: صوت قائم أو قرار مسجّل بعد إعادة فتح يجعل الحفظ 409 override_frozen', async () => {
  const w = world({ policy: { source: 'cohort', signers: 'any', quorum: 2 } });
  OV(w, null);
  assertEquals(await codeOf(withNet(() => F.initiativePolicySave(ADMIN, { participant_id: P1, signers: 'all', reason: 'قبل أي توقيع' }))), 'ok');
  w.tables.final_evaluations[0].votes = [{ by: 'e11@example.test', vote: 'return', as: 'deputy', at: T0 }];
  let msg = '';
  try { await withNet(() => F.initiativePolicySave(ADMIN, { participant_id: P1, signers: 'any', reason: 'بعد التوقيع' })); } catch (e) { msg = (e as Error).message; }
  assertEquals(msg, F.OVERRIDE_FROZEN_AR);
  assertEquals(await codeOf(withNet(() => F.initiativePolicySave(ADMIN, { participant_id: P1, signers: 'inherit', reason: 'بعد التوقيع' }))), '409:override_frozen');
  w.tables.final_evaluations[0].votes = [];
  w.tables.final_evaluations[0].status = 'draft';
  w.tables.certificate_decision_log = [{ id: U(300), participant_id: P1, kind: 'approve' }];
  assertEquals(await codeOf(withNet(() => F.initiativePolicySave(ADMIN, { participant_id: P1, signers: 'any', reason: 'بعد الفتح' }))), '409:override_frozen');
  assertEquals(((await withNet(() => F.initiativePolicyGet({ participant_id: P1 }))) as any).frozen, true);
  assertEquals(w.tables.capstones[0].approval_policy_override, { signers: 'all' });
});

Deno.test('التثبيت يصمد لسحب التقييم بعد صوت جزئي: سطر التدقيق final.approve يكفي ولو فُرّغت votes ولا سجل قرار', async () => {
  const w = world({ policy: { source: 'cohort', signers: 'all', quorum: 2 } });
  OV(w, { signers: 'all' });
  w.tables.final_evaluations[0].votes = [];
  w.tables.final_evaluations[0].status = 'draft';
  w.tables.certificate_decision_log = [];
  w.tables.audit_log = [{ id: U(301), action: 'final.approve', entity: 'participants', entity_id: P1, after: { status: 'pending' } }];
  assertEquals(await codeOf(withNet(() => F.initiativePolicySave(ADMIN, { participant_id: P1, signers: 'inherit', reason: 'بعد السحب' }))), '409:override_frozen');
  assertEquals(w.tables.capstones[0].approval_policy_override, { signers: 'all' });
});

// انتقل إلى برنامج جديد بمبادرة جديدة (initiative-archive.ts): توقيع برنامجه السابق لا يقفل سياسة مبادرته الجارية، وتوقيعه بعد الانتقال يقفلها
Deno.test('توقيع المبادرة السابقة لا يقفل سياسة الجديدة، وأول توقيع بعد الانتقال يقفلها', async () => {
  const w = world({ policy: { source: 'cohort', signers: 'any', quorum: 2 } });
  OV(w, null);
  const OLD = U(400), BEFORE = '2026-06-01T00:00:00Z', MOVED = '2026-07-01T00:00:00Z', AFTER = '2026-09-01T00:00:00Z';
  w.tables.final_evaluations[0] = { ...w.tables.final_evaluations[0], program_id: OLD, status: 'approved', votes: [{ by: 'e11@example.test', vote: 'approve', as: 'lead', at: BEFORE }] };
  w.tables.certificate_decision_log = [{ id: U(300), participant_id: P1, kind: 'approve', created_at: BEFORE }];
  w.tables.audit_log = [{ id: U(301), action: 'final.approve', entity: 'participants', entity_id: P1, created_at: BEFORE }];
  const save = (signers: string) => codeOf(withNet(() => F.initiativePolicySave(ADMIN, { participant_id: P1, signers, reason: 'سياسة المبادرة الجديدة' })));
  assertEquals(await save('all'), '409:override_frozen');
  w.tables.capstone_resets = [{ id: U(500), participant_id: P1, created_at: MOVED, context: { reason: 'new_program', program_id: OLD }, 'archived->context->>reason': 'new_program' }];
  assertEquals(await save('all'), 'ok');
  w.tables.certificate_decision_log.push({ id: U(302), participant_id: P1, kind: 'approve', created_at: AFTER });
  assertEquals(await save('any'), '409:override_frozen');
});
