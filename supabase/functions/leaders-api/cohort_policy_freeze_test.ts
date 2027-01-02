// تصور قرار الشهادة، المرحلة 2ج: سياسة الاعتماد في الدفعة، وتثبيتها في لقطة التقييم عند رفعه.
// القبول: تغيير السياسة لا يغيّر تقييمًا مرفوعًا؛ «المسؤول وحده» (lead) يرفض صوت النائب؛ «الجميع» لا يعتمد قبل آخر عضو.
// والنصاب من فريق الدفعة، والدفعة الجديدة لا يُرفع فيها تقييم قبل الاختيار، ومسار الإدارة يحفظ بتدقيق
import './_test_env.ts';
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake, resendCalls, withNet } from './_fake_db.ts';
const FL = await import('./file.ts');
const F = await import('./final.ts');
const TM = await import('./team.ts');
const { Fail, mailsIdle } = await import('./core.ts');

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
// بريد القرار يُرسل بعد الرد: يُنتظر داخل اختباره، فلا يصل في الاختبار الذي يليه
const settled = <T>(fn: () => Promise<T>) => withNet(async () => { try { return await fn(); } finally { await mailsIdle(); } });
const vote = (w: ReturnType<typeof world>, id: string) => settled(() => FL.finalVote(w.ex(id), { participant_id: P1, vote: 'approve' }));
const codeOf = async (q: Promise<unknown>) => { try { await q; return 'ok'; } catch (e) { return e instanceof Fail ? `${e.status}:${(e as any).code || ''}` : `throw:${(e as Error).message}`; } };
const ALL2 = { source: 'cohort', signers: 'all', quorum: 2 };

Deno.test('«المسؤول وحده»: النائب المعتمد 403 not_decider بنص المسؤول، والقائد يعتمد ويُسجَّل cohort:lead', async () => {
  const w = world({ policy: { source: 'cohort', signers: 'lead', quorum: 2 } });
  let msg = '';
  try { await vote(w, DEP); } catch (e) { msg = (e as Error).message; }
  assertEquals(msg, F.LEAD_ONLY_AR);
  assertEquals(await codeOf(vote(w, DEP)), '403:not_decider');
  assertEquals(w.tables.final_evaluations[0].status, 'pending');
  assertEquals(await codeOf(vote(w, LEAD)), 'ok');
  assertEquals(w.tables.final_evaluations[0].status, 'approved');
  assertEquals(w.tables.certificate_decision_log.map((r) => [r.decided_as, r.method]), [['lead', 'cohort:lead']]);
});

Deno.test('«الجميع»: لا يعتمد قبل آخر عضو في النصاب، ثم يعتمد بصوته', async () => {
  const w = world({ policy: ALL2 });
  assertEquals(await codeOf(vote(w, LEAD)), 'ok');
  assertEquals(w.tables.final_evaluations[0].status, 'pending');
  assertEquals(w.tables.certificate_decision_log.length, 0);
  assertEquals(await codeOf(vote(w, DEP)), 'ok');
  assertEquals(w.tables.final_evaluations[0].status, 'approved');
  assertEquals(w.tables.certificate_decision_log.map((r) => [r.decided_as, r.method]), [['deputy', 'cohort:all']]);
});

Deno.test('التثبيت: تغيير سياسة الدفعة بعد الرفع لا يغيّر التقييم المرفوع (all بنصاب 2 يبقى رغم any)', async () => {
  const w = world({ policy: ALL2, cohortPolicy: { signers: 'any' } });
  assertEquals(await codeOf(vote(w, LEAD)), 'ok');
  assertEquals(w.tables.final_evaluations[0].status, 'pending');
  const g: any = await withNet(() => F.get({ participant_id: P1 }));
  assertEquals([g.approval.need, g.approval.yes, g.approval.done], [2, 1, false]);
  // والعكس: رُفع بـlead ثم صارت الدفعة any، فالنائب يبقى ممنوعًا
  const w2 = world({ policy: { source: 'cohort', signers: 'lead', quorum: 2 }, cohortPolicy: { signers: 'any' } });
  assertEquals(await codeOf(vote(w2, DEP)), '403:not_decider');
  // ورُفع قبل 2ج (بلا policy في اللقطة) ثم اختيرت سياسة: يُحكم بإعداد البرنامج كما رُفع (expert: صوت واحد)
  const w3 = world({ cohortPolicy: { signers: 'all' } });
  assertEquals(await codeOf(vote(w3, LEAD)), 'ok');
  assertEquals(w3.tables.final_evaluations[0].status, 'approved');
  assertEquals(w3.tables.certificate_decision_log.map((r) => r.method), ['expert']);
});

Deno.test('النصاب من فريق الدفعة: القائد والنائب المعتمد في فريق مفعّل، والقائد وحده قبل التفعيل؛ عضو الاطلاع لا يُعد', async () => {
  world({ cohortPolicy: { signers: 'all' } });
  assertEquals((await withNet(() => F.cohortPolicyFor({ id: P1, organization_id: null, is_demo: false }))).quorum, 2);
  world({ cohortPolicy: { signers: 'all' }, enabled: false });
  assertEquals((await withNet(() => F.cohortPolicyFor({ id: P1, organization_id: null, is_demo: false }))).quorum, 1);
  const w = world({ cohortPolicy: { signers: 'all' } });
  w.tables.cohort_experts[0].deputy_approved_at = null; w.tables.cohort_experts[0].deputy_approved_by = null;
  assertEquals((await withNet(() => F.cohortPolicyFor({ id: P1, organization_id: null, is_demo: false }))).quorum, 1);
});

Deno.test('سياسة الدفعة تحل محل قائمة committee البريدية، ومنع من عدّل يبقى', async () => {
  const w = world({ policy: { source: 'cohort', signers: 'any', quorum: 2 }, cfg: { approval: 'expert', committee: ['e99@example.test'] } });
  assertEquals(await codeOf(vote(w, DEP)), 'ok');
  assertEquals(w.tables.final_evaluations[0].status, 'approved');
  const w2 = world({ policy: { source: 'cohort', signers: 'any', quorum: 2 } });
  w2.tables.final_evaluations[0].adjust = { score: { value: 80, reason: 'سبب التعديل' }, edited_by: ['e10@example.test'] };
  assertEquals(await codeOf(vote(w2, LEAD)), '403:vote_blocked');
});

Deno.test('التعديل الكبير يبقى أرضية: any يحتاج توقيعين', async () => {
  const w = world({ policy: { source: 'cohort', signers: 'any', quorum: 2 }, large: true });
  assertEquals(await codeOf(vote(w, LEAD)), 'ok');
  assertEquals(w.tables.final_evaluations[0].status, 'pending');
  assertEquals(await codeOf(vote(w, DEP)), 'ok');
  assertEquals(w.tables.final_evaluations[0].status, 'approved');
});

Deno.test('الدفعة الجديدة بلا اختيار: لا يُرفع فيها تقييم (409 policy_required)، والقائمة والمفتوحة لا تُلزمان', async () => {
  const w = world({ pending: true });
  w.tables.final_evaluations = [];
  assertEquals(await codeOf(withNet(() => F.save(ADMIN, { participant_id: P1, submit: true }))), '409:policy_required');
  assertEquals((await withNet(() => F.cohortPolicyFor({ id: P1, organization_id: null, is_demo: false }))).pending, true);
  const w2 = world({ pending: true, cohortPolicy: { signers: 'lead' } });
  assertEquals((await withNet(() => F.cohortPolicyFor({ id: P1, organization_id: null, is_demo: false }))).pending, false);
  w2.tables.enrollments = [];
  assertEquals((await withNet(() => F.cohortPolicyFor({ id: P1, organization_id: null, is_demo: false }))).pending, false);
});

Deno.test('admin.cohort-approval-policy: يحفظ ويطفئ الإلزام ويُدقَّق، وprogram يعيد الوراثة، والقيم الأخرى والمفتوحة مرفوضة', async () => {
  const w = world({ pending: true });
  assertEquals(await codeOf(TM.approvalPolicySave(ADMIN, { cohort_id: C, signers: 'majority' })), '400:bad_request');
  assertEquals(await codeOf(TM.approvalPolicySave(ADMIN, { cohort_id: DEF, signers: 'any' })), '409:default_cohort');
  assertEquals(await codeOf(TM.approvalPolicySave(ADMIN, { cohort_id: C, signers: 'all' })), 'ok');
  assertEquals([w.tables.cohorts[0].approval_policy, w.tables.cohorts[0].approval_policy_pending], [{ signers: 'all' }, false]);
  const a = w.tables.audit_log.find((r) => r.action === 'team.approval-policy');
  assertEquals(!!a, true);
  const same: any = await TM.approvalPolicySave(ADMIN, { cohort_id: C, signers: 'all' });
  assertEquals(same.unchanged, true);
  assertEquals(await codeOf(TM.approvalPolicySave(ADMIN, { cohort_id: C, signers: 'program' })), 'ok');
  assertEquals(w.tables.cohorts[0].approval_policy, null);
  const view: any = await withNet(() => TM.cohortTeam({ cohort_id: C }));
  assertEquals(view.cohort.approval, { ready: true, policy: null, pending: false, program_method: 'expert' });
  // قبل الترحيل: لا عمود، فالمسار يرد migration_pending والعرض ready:false
  for (const c of w.tables.cohorts) { delete c.approval_policy; delete c.approval_policy_pending; }
  assertEquals(await codeOf(TM.approvalPolicySave(ADMIN, { cohort_id: C, signers: 'any' })), '409:migration_pending');
});

Deno.test('الرفع يثبّت السياسة الفعلية في اللقطة (all بنصاب الفريق)، وتغييرها بعده لا يغيّر need', async () => {
  const w = world({ cohortPolicy: { signers: 'all' }, cfg: { weights: { continuous: 0, milestones: 0, project: 50, post: 50 } } });
  w.tables.final_evaluations = [];
  w.tables.capstones = [{ participant_id: P1, status: 'approved', score: 80 }];
  w.tables.assessments = [{ id: U(55), participant_id: P1, status: 'submitted', submitted_at: '2026-11-01T00:00:00Z' }];
  assertEquals(await codeOf(withNet(() => F.save(ADMIN, { participant_id: P1, submit: true, adjust: { decision: { value: 'pass', reason: 'سبب كاف للقرار هنا' } } }))), 'ok');
  // P-05: ومعها وقت إشعار كل مقعد مطلوب (وقت الرفع نفسه) والمهلة المجمّدة
  const { notified, absent_hours, ...pol } = w.tables.final_evaluations[0].snapshot.policy;
  assertEquals(pol, ALL2);
  assertEquals(Object.keys(notified).sort(), ['deputy', 'lead']);
  assertEquals(notified.lead, w.tables.final_evaluations[0].submitted_at);
  assertEquals(absent_hours, 168);
  w.tables.cohorts[0].approval_policy = { signers: 'any' };
  assertEquals(await codeOf(vote(w, LEAD)), 'ok');
  assertEquals(w.tables.final_evaluations[0].status, 'pending');
  assertEquals(await codeOf(vote(w, DEP)), 'ok');
  assertEquals(w.tables.final_evaluations[0].status, 'approved');
});

Deno.test('«الجميع» والقائد عدّل ورفع: لا ينغلق الاعتماد؛ المقعد المحجوب يُثبَّت عند الرفع ويملؤه صوت المدير', async () => {
  const w = world({ cohortPolicy: { signers: 'all' } });
  // ما يُثبَّت عند الرفع: شاغلو المقاعد من فريق الدفعة، والمحجوب منها من عدّل
  const cp: any = await withNet(() => F.cohortPolicyFor({ id: P1, organization_id: null, is_demo: false }));
  assertEquals(cp.holders, { lead: 'e10@example.test', deputy: ['e11@example.test'] });
  const L = await import('./final.js');
  const adj = { score: { value: 80, reason: 'سبب التعديل' } };
  const blocked = L.blockedSeats({ submitted_by: 'e10@example.test', adjust: adj }, cp.holders);
  assertEquals(blocked, ['lead']);
  assertEquals(L.blockedSeats({ submitted_by: 'e10@example.test', adjust: {} }, cp.holders), []);
  const pol = L.policySnapshot(L.resolvePolicy({ program: null, cohort: cp.cohort, quorum: cp.quorum, blocked }));
  assertEquals(pol, { source: 'cohort', signers: 'all', quorum: 2, blocked: ['lead'] });
  assertEquals(L.frozenPolicy({ policy: pol }, null).blocked, ['lead']);
  // مباشرة باللقطة: القائد محجوب، النائب ثم المدير يكملان
  const w2 = world({ policy: { ...ALL2, blocked: ['lead'] } });
  w2.tables.final_evaluations[0].adjust = { score: { value: 80, reason: 'سبب التعديل' }, edited_by: ['e10@example.test'] };
  assertEquals(await codeOf(vote(w2, LEAD)), '403:vote_blocked');
  assertEquals(await codeOf(vote(w2, DEP)), 'ok');
  assertEquals(w2.tables.final_evaluations[0].status, 'pending');
  // قرار 8: المدير خارج السياسة بسبب مكتوب وحده
  assertEquals(await codeOf(withNet(() => F.vote(ADMIN, { participant_id: P1, vote: 'approve' }))), '400:admin_reason_required');
  assertEquals(w2.tables.final_evaluations[0].status, 'pending');
  assertEquals(await codeOf(withNet(() => F.vote(ADMIN, { participant_id: P1, vote: 'approve', note: REASON }))), 'ok');
  assertEquals(w2.tables.final_evaluations[0].status, 'approved');
  // بلا سبب لا يُقبل صوت المدير في سياسة الدفعة ولا يملأ مقعد القائد
  const w3 = world({ policy: ALL2 });
  assertEquals(await codeOf(vote(w3, DEP)), 'ok');
  assertEquals(await codeOf(withNet(() => F.vote(ADMIN, { participant_id: P1, vote: 'approve' }))), '400:admin_reason_required');
  assertEquals(w3.tables.final_evaluations[0].status, 'pending');
});

const REASON = 'القائد عدّل التقييم فلا يعتمده';
const leadEdited = (w: ReturnType<typeof world>) => { w.tables.final_evaluations[0].submitted_by = 'e10@example.test'; w.tables.final_evaluations[0].adjust = { score: { value: 80, reason: 'سبب التعديل' }, edited_by: ['e10@example.test'] }; };
const adminVote = (note?: string) => codeOf(settled(() => F.vote(ADMIN, { participant_id: P1, vote: 'approve', ...(note ? { note } : {}) })));

Deno.test('قرار 8، «الجميع» والقائد عدّل بلا مقعد محجوب في اللقطة: يعلق بأصوات الفريق، والمدير بسبب يعتمد ويُسجَّل admin', async () => {
  const w = world({ policy: ALL2 });
  leadEdited(w);
  assertEquals(await codeOf(vote(w, LEAD)), '403:vote_blocked');
  assertEquals(await codeOf(vote(w, DEP)), 'ok');
  assertEquals(w.tables.final_evaluations[0].status, 'pending');
  assertEquals(await adminVote(), '400:admin_reason_required');
  assertEquals(await adminVote('قصير'), '400:admin_reason_required');
  assertEquals(w.tables.final_evaluations[0].status, 'pending');
  assertEquals(await adminVote(REASON), 'ok');
  assertEquals(w.tables.final_evaluations[0].status, 'approved');
  assertEquals(w.tables.certificate_decision_log.map((r) => r.decided_as), ['admin']);
});

Deno.test('قرار 8، «المسؤول وحده» والقائد عدّل: المدير بسبب يعتمد، وبلا سبب 400؛ والمدير الذي عدّل محجوب', async () => {
  const w = world({ policy: { source: 'cohort', signers: 'lead', quorum: 2 } });
  leadEdited(w);
  assertEquals(await codeOf(vote(w, LEAD)), '403:vote_blocked');
  assertEquals(await adminVote(), '400:admin_reason_required');
  assertEquals(await adminVote(REASON), 'ok');
  assertEquals(w.tables.final_evaluations[0].status, 'approved');
  assertEquals(w.tables.certificate_decision_log.map((r) => r.decided_as), ['admin']);
  const w2 = world({ policy: { source: 'cohort', signers: 'lead', quorum: 2 } });
  w2.tables.final_evaluations[0].adjust = { score: { value: 80, reason: 'سبب التعديل' }, edited_by: ['admin@example.test'] };
  assertEquals(await adminVote(REASON), '403:vote_blocked');
});

Deno.test('قرار 8: سياسة البرنامج كما كانت، المدير يعتمد بلا سبب', async () => {
  const w = world();
  assertEquals(await adminVote(), 'ok');
  assertEquals(w.tables.final_evaluations[0].status, 'approved');
  assertEquals(w.tables.certificate_decision_log.map((r) => r.decided_as), ['admin']);
});

Deno.test('تعديل كبير، «المسؤول وحده» والقائد عدّل: لا موقّع فريق غير محجوب، فالمدير بسبب يعتمد وحده', async () => {
  const w = world({ policy: { source: 'cohort', signers: 'lead', quorum: 2 }, large: true });
  leadEdited(w);
  assertEquals(await codeOf(vote(w, LEAD)), '403:vote_blocked');
  assertEquals(await adminVote(REASON), 'ok');
  assertEquals(w.tables.final_evaluations[0].status, 'approved');
  assertEquals(w.tables.certificate_decision_log.map((r) => r.decided_as), ['admin']);
});

Deno.test('تعديل كبير، «الجميع» بنصاب 2 والقائد عدّل والنائب غير محجوب: المدير وحده لا يكفي، والنائب معه يكمل', async () => {
  const w = world({ policy: ALL2, large: true });
  leadEdited(w);
  assertEquals(await adminVote(REASON), 'ok');
  assertEquals(w.tables.final_evaluations[0].status, 'pending');
  assertEquals(await codeOf(vote(w, DEP)), 'ok');
  assertEquals(w.tables.final_evaluations[0].status, 'approved');
});

Deno.test('تعديل كبير بسياسة البرنامج: كما كان، صوت المدير وحده لا يكفي', async () => {
  const w = world({ large: true });
  assertEquals(await adminVote(), 'ok');
  assertEquals(w.tables.final_evaluations[0].status, 'pending');
  assertEquals(await codeOf(vote(w, LEAD)), 'ok');
  assertEquals(w.tables.final_evaluations[0].status, 'approved');
});

Deno.test('تعديل كبير، «أي عضو» بنصاب 1 والقائد عدّل: المدير بسبب يعتمد وحده، وبلا سبب يُرد', async () => {
  const w = world({ policy: { source: 'cohort', signers: 'any', quorum: 1 }, large: true });
  leadEdited(w);
  assertEquals(await codeOf(vote(w, LEAD)), '403:vote_blocked');
  assertEquals(await adminVote(), '400:admin_reason_required');
  assertEquals(await adminVote(REASON), 'ok');
  assertEquals(w.tables.final_evaluations[0].status, 'approved');
});

// ── P-05 (ت3): «الجميع» يكتمل بالمقاعد وحدها؛ صوت المدير يملأ محجوبًا أو غائبًا (مُشعَر ومرّت مهلته) ──
const H = 36e5;
const notifiedAt = (msAgo: number) => new Date(Date.now() - msAgo).toISOString();
Deno.test('P-05 ارتداد: «الجميع» بلا محجوب ولا غائب، وموافقة مدير مسبَّبة، لا يكتمل (حارس على adminOutside)', async () => {
  const w = world({ policy: ALL2 });
  assertEquals(await codeOf(vote(w, DEP)), 'ok');
  assertEquals(await adminVote(REASON), 'ok');
  assertEquals(w.tables.final_evaluations[0].status, 'pending');
  // ولا مع إشعار لم تمر مهلته
  const w2 = world({ policy: { ...ALL2, notified: { lead: notifiedAt(100 * H), deputy: notifiedAt(100 * H) }, absent_hours: 168 } });
  assertEquals(await codeOf(vote(w2, DEP)), 'ok');
  assertEquals(await adminVote(REASON), 'ok');
  assertEquals(w2.tables.final_evaluations[0].status, 'pending');
});
Deno.test('P-05 غائب: القائد أُشعر قبل 168 ساعة ولم يصوّت، فالنائب والمدير يكملان، وسطر تدقيق final.seat_absent', async () => {
  const w = world({ policy: { ...ALL2, notified: { lead: notifiedAt(169 * H), deputy: notifiedAt(169 * H) }, absent_hours: 168 } });
  assertEquals(await codeOf(vote(w, DEP)), 'ok');
  assertEquals(w.tables.final_evaluations[0].status, 'pending');
  assertEquals(await adminVote('القائد غائب منذ أسبوع'), 'ok');
  assertEquals(w.tables.final_evaluations[0].status, 'approved');
  const a = w.tables.audit_log.find((r) => r.action === 'final.seat_absent');
  assertEquals([a?.new_values?.seat ?? a?.after?.seat ?? (a && JSON.stringify(a).includes('"lead"'))].some(Boolean), true);
  // مقعدان غائبان: صوت مدير واحد لا يكفي
  const w2 = world({ policy: { ...ALL2, notified: { lead: notifiedAt(200 * H), deputy: notifiedAt(200 * H) }, absent_hours: 168 } });
  assertEquals(await adminVote('الفريق كله غائب'), 'ok');
  assertEquals(w2.tables.final_evaluations[0].status, 'pending');
});
// ب3 م2: سطر final.seat_absent يحمل المدير الذي ملأ صوته المقعد ووقت صوته، لا آخر مصوّت
Deno.test('P-05 سطر الغياب باسم المدير صاحب الصوت حين يكتمل الاعتماد بصوت النائب بعده', async () => {
  const w = world({ policy: { ...ALL2, notified: { lead: notifiedAt(170 * H), deputy: notifiedAt(170 * H) }, absent_hours: 168 } });
  assertEquals(await adminVote('القائد غائب منذ أسبوع'), 'ok');
  assertEquals(w.tables.final_evaluations[0].status, 'pending');
  assertEquals(await codeOf(vote(w, DEP)), 'ok');
  assertEquals(w.tables.final_evaluations[0].status, 'approved');
  const a: any = w.tables.audit_log.find((r) => r.action === 'final.seat_absent');
  const adminAt = (w.tables.final_evaluations[0].votes || []).find((v: any) => v.as === 'admin')?.at;
  assertEquals([a?.actor, a?.after?.seat, a?.after?.by, a?.after?.voted_at], [ADMIN.email, 'lead', ADMIN.email, adminAt]);
});
Deno.test('P-05 لقطة قديمة بلا notified: لا يُطبَّق الغياب مهما طال الانتظار', async () => {
  const w = world({ policy: ALL2 });
  w.tables.final_evaluations[0].submitted_at = notifiedAt(1000 * H);
  assertEquals(await codeOf(vote(w, DEP)), 'ok');
  assertEquals(await adminVote(REASON), 'ok');
  assertEquals(w.tables.final_evaluations[0].status, 'pending');
});
Deno.test('P-05 الرفع: إشعار لكل مقعد مطلوب، و notified بوقت الرفع في الكتابة نفسها؛ مقعد بلا بريد صالح يرفض الرفع', async () => {
  const w = world({ cohortPolicy: { signers: 'all' }, cfg: { weights: { continuous: 0, milestones: 0, project: 50, post: 50 } } });
  w.tables.final_evaluations = [];
  w.tables.capstones = [{ participant_id: P1, status: 'approved', score: 80 }];
  w.tables.assessments = [{ id: U(55), participant_id: P1, status: 'submitted', submitted_at: '2026-11-01T00:00:00Z' }];
  const body = { participant_id: P1, submit: true, adjust: { decision: { value: 'pass', reason: 'سبب كاف للقرار هنا' } } };
  // القائد ببريد غير صالح: لا يُرفع، ويُسمّى المقعد
  w.ex(LEAD).email = 'not-an-email';
  let msg = '';
  try { await withNet(() => F.save(ADMIN, body)); } catch (e) { msg = (e as Error).message; }
  assertEquals(msg.includes('قائد الفريق'), true);
  assertEquals(await codeOf(withNet(() => F.save(ADMIN, body))), '409:signer_email_missing');
  assertEquals(w.tables.final_evaluations.length, 0);
  w.ex(LEAD).email = 'e10@example.test';
  const { CONFIG } = await import('./core.ts');
  const saved = { resendKey: CONFIG.resendKey, mailDailyCap: CONFIG.mailDailyCap };
  Object.assign(CONFIG, { resendKey: 're_test', mailDailyCap: 100 });
  try {
    const to = await withNet(async (calls) => { await F.save(ADMIN, body); await mailsIdle(); return resendCalls(calls).map((c) => [c.body?.to].flat()[0]); });
    assertEquals(to.sort(), ['e10@example.test', 'e11@example.test']);
  } finally { Object.assign(CONFIG, saved); }
  const pol = w.tables.final_evaluations[0].snapshot.policy;
  assertEquals([pol.notified.lead, pol.notified.deputy], [w.tables.final_evaluations[0].submitted_at, w.tables.final_evaluations[0].submitted_at]);
});

Deno.test('P-05 فشل إرسال الإشعار تنبيه تشغيلي بمعرّف المشارك وحده، والرفع قائم', async () => {
  const w = world({ cohortPolicy: { signers: 'all' }, cfg: { weights: { continuous: 0, milestones: 0, project: 50, post: 50 } } });
  w.tables.final_evaluations = [];
  w.tables.capstones = [{ participant_id: P1, status: 'approved', score: 80 }];
  w.tables.assessments = [{ id: U(55), participant_id: P1, status: 'submitted', submitted_at: '2026-11-01T00:00:00Z' }];
  await withNet(async () => { await F.save(ADMIN, { participant_id: P1, submit: true, adjust: { decision: { value: 'pass', reason: 'سبب كاف للقرار هنا' } } }); await mailsIdle(); });
  assertEquals(w.tables.final_evaluations[0].status, 'pending');
  const al = w.tables.audit_log.filter((r) => r.action === 'system.alert' && String(r.entity_id).startsWith('final_sign_mail'));
  assertEquals(al.length, 2);
  assertEquals(Object.keys(al[0].after).sort(), ['message', 'participant', 'reminder', 'seat']);
});
