// فرق الخبراء للدفعة، المرحلة 1 (قرار المالك 2026-12-05): من يطّلع على المبادرة ومن يقرّر فيها، بمحلّل واحد وبوابة قرار واحدة.
// عضو الاطلاع والنائب غير المعتمد يطّلعان ولا يقرّران (403 not_decider في كل مسار قرار)، والنائب المعتمد يقرّر حيث يقرّر قائد
// الدفعة وحده (لا لأعضاء مجموعة لها خبير ولا في دفعة بلا قائد)، والمنسق خارج التحكيم، والدفعة غير المفعّلة أو المغلقة أو المفتوحة
// خارج النطاق، وقبل الترحيل لا نائب معتمد أبدًا، والرأي الثاني مستقل عن الفريق، وعدد القراءات لا يكبر بعدد الدفعات
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const V = await import('./advisor.ts');
const FL = await import('./file.ts');
const B = await import('./capstone-bulk.ts');
const S = await import('./capstone-second.ts');
const { Fail } = await import('./core.ts');
const { approvalRoleOf } = await import('./capstone.ts');
const { doerAr, decidedByAr, DECIDER_AR, NOT_DECIDER_AR } = await import('./labels.js');
const { APPROVAL_ROLES } = await import('./capstone-path.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const C = U(1), CLOSED = U(2), DEFAULT = U(3);
const LEAD = U(10), DEP = U(11), REV = U(12), GRP = U(13), OUT = U(14);
const P1 = U(100), P2 = U(101), P3 = U(102), P4 = U(103);
const expert = (id: string, extra: Row = {}) => ({ id, full_name: `خبير ${id.slice(-2)}`, email: `e${id.slice(-2)}@example.test`, status: 'active', roles: ['advisor'], ...extra });
const APPROVED = { team_role: 'deputy', deputy_assigned_by: 'a@example.test', deputy_approved_by: 'b@example.test', deputy_approved_at: '2026-11-01T00:00:00Z' };

function world({ deputy = APPROVED as Row, enabled = true, roles = true, lead = LEAD as string | null, extraPeople = 0, cohorts = 1 } = {}) {
  const people = [P1, P2, P3, P4];
  for (let i = 0; i < extraPeople; i++) people.push(U(1000 + i));
  // دفعات إضافية فارغة بالحال نفسها: عدد القراءات لا يكبر بها
  const more = Array.from({ length: cohorts - 1 }, (_, i) => ({ id: U(500 + i), name: `أخرى ${i}`, status: 'running', is_default: false, organization_id: null, advisor_expert_id: LEAD, team_enabled: true }));
  const tables: Record<string, Row[]> = {
    cohorts: [
      { id: C, name: 'الدفعة', status: 'running', is_default: false, organization_id: null, advisor_expert_id: lead, team_enabled: enabled, visibility: null },
      { id: CLOSED, name: 'مغلقة', status: 'closed', is_default: false, organization_id: null, advisor_expert_id: LEAD, team_enabled: true },
      { id: DEFAULT, name: 'المفتوحة', status: 'open', is_default: true, organization_id: null, advisor_expert_id: LEAD, team_enabled: true },
      ...more,
    ],
    participants: people.map((id, i) => ({ id, full_name: `قائد ${i}`, email: `p${i}@example.test`, organization_id: null, is_demo: false, is_test: false, status: 'active' })),
    // P3 في الدفعة المغلقة، وP4 في المفتوحة، والبقية في الدفعة
    enrollments: people.map((id) => ({ participant_id: id, cohort_id: id === P3 ? CLOSED : id === P4 ? DEFAULT : C, status: 'active', created_at: '2026-10-01T00:00:00Z' })),
    experts: [expert(LEAD), expert(DEP), expert(REV), expert(GRP), expert(OUT)],
    cohort_groups: [{ id: U(50), cohort_id: C, name: 'المجموعة', advisor_expert_id: GRP, sort: 1 }],
    cohort_group_members: [{ participant_id: P2, cohort_id: C, group_id: U(50) }],
    cohort_experts: [
      { cohort_id: C, expert_id: DEP, ...deputy },
      { cohort_id: C, expert_id: REV, team_role: 'reviewer' },
      { cohort_id: CLOSED, expert_id: REV, team_role: 'reviewer' },
      { cohort_id: DEFAULT, expert_id: REV, team_role: 'reviewer' },
    ],
    capstones: [], audit_log: [], app_settings: [], expert_requests: [], model_submissions: [], mail_queue: [], mail_events: [], organizations: [],
    programs: [{ id: U(7), is_default: true, name: 'البرنامج', final_eval: null }],
  };
  const reads: Record<string, number> = {};
  installFake(tables, {
    embed: (t, r, all) => (t === 'cohort_group_members' ? { cohort_groups: all.cohort_groups.find((g) => g.id === r.group_id) || null } : t === 'capstones' ? { participants: all.participants.find((x) => x.id === r.participant_id) || null } : null),
    fail: (t, op) => {
      if (op.kind === 'select') reads[t] = (reads[t] || 0) + 1;
      if (!roles && t === 'cohort_experts' && /team_role|deputy_/.test(String(op.cols))) return { code: '42703', message: 'column cohort_experts.team_role does not exist' };
      return null;
    },
  });
  if (!roles) for (const r of tables.cohort_experts) { delete r.team_role; delete r.deputy_approved_at; }
  const ex = (id: string) => tables.experts.find((x) => x.id === id)!;
  const p = (id: string) => tables.participants.find((x) => x.id === id)!;
  return { tables, reads, ex, p };
}
const codeOf = async (q: Promise<unknown>) => { try { await q; return 'ok'; } catch (e) { return e instanceof Fail ? `${e.status}:${(e as any).code || ''}` : `throw:${(e as Error).message}`; } };
const roleOf = async (w: ReturnType<typeof world>, e: string, pid: string) => (await V.initiativeRoleOf(w.ex(e), w.p(pid) as any)).role;
const rolesOf = async (w: ReturnType<typeof world>, e: string) => {
  const m = await V.initiativeRolesFor(w.ex(e), w.tables.participants.slice(0, 4) as any[]);
  return [P1, P2, P3, P4].map((id) => m.get(id)?.role ?? null);
};

Deno.test('المحلّل: الأدوار لكل خبير مع كل مشارك، والفردي والمجمّع متطابقان', async () => {
  const w = world();
  // P1 في الدفعة بلا مجموعة، P2 في مجموعة لها خبير، P3 في دفعة مغلقة، P4 في المفتوحة
  const want: Record<string, (string | null)[]> = {
    [LEAD]: ['lead', 'reviewer', 'lead', 'lead'],
    [DEP]: ['deputy_approved', 'reviewer', null, null],
    [REV]: ['reviewer', 'reviewer', null, null],
    [GRP]: [null, 'lead', null, null],
    [OUT]: [null, null, null, null],
  };
  for (const [e, roles] of Object.entries(want)) {
    assertEquals(await rolesOf(w, e), roles, `مجمّع ${e}`);
    for (const [i, pid] of [P1, P2, P3, P4].entries()) assertEquals(await roleOf(w, e, pid), roles[i], `فردي ${e} ${pid}`);
  }
});

Deno.test('المحلّل: النائب غير المعتمد deputy، والنائب المعتمد بلا قائد معتمد (المشرف العام أو لا أحد) عضو اطلاع', async () => {
  assertEquals(await roleOf(world({ deputy: { team_role: 'deputy', deputy_assigned_by: 'a@example.test' } }), DEP, P1), 'deputy');
  assertEquals(await roleOf(world({ lead: null }), DEP, P1), 'reviewer');
  const w = world();
  w.ex(LEAD).status = 'paused'; w.ex(LEAD).roles = [];
  assertEquals(await roleOf(w, DEP, P1), 'reviewer');
});

Deno.test('المحلّل: الدفعة غير المفعّلة لا اطلاع لفريقها، والقائد يبقى قائدًا، وغير المعتمد للرحلة لا شيء', async () => {
  const w = world({ enabled: false });
  assertEquals(await rolesOf(w, REV), [null, null, null, null]);
  assertEquals(await rolesOf(w, DEP), [null, null, null, null]);
  assertEquals(await rolesOf(w, LEAD), ['lead', null, 'lead', 'lead']);
  const w2 = world();
  w2.ex(REV).status = 'paused'; w2.ex(REV).roles = [];
  assertEquals(await roleOf(w2, REV, P1), null);
});

Deno.test('المحلّل: قبل الترحيل (missingColumn) لا نائب معتمد أبدًا ولا اطلاع موسَّع', async () => {
  const w = world({ roles: false });
  for (const c of w.tables.cohorts) delete c.team_enabled;
  assertEquals(await rolesOf(w, DEP), [null, null, null, null]);
  assertEquals(await roleOf(w, DEP, P1), null);
  assertEquals(await rolesOf(w, LEAD), ['lead', null, 'lead', 'lead']);
  // عضوية متسامحة: الصفوف بلا دور تُقرأ عضو اطلاع
  const m = await V.teamMembershipsOf({ expertId: DEP });
  assertEquals([m.ready, m.rows[0].team_role, m.rows[0].deputy_approved_at], [false, 'reviewer', null]);
});

Deno.test('بوابة القرار: عضو الاطلاع والنائب غير المعتمد 403 not_decider برسالتهما، والنائب المعتمد يمر بصفة deputy', async () => {
  const w = world();
  assertEquals(await codeOf(V.decisionGate(w.ex(REV), w.p(P1))), '403:not_decider');
  try { await V.decisionGate(w.ex(REV), w.p(P1)); } catch (e) { assertEquals((e as Error).message, NOT_DECIDER_AR.reviewer); }
  try { await V.decisionGate(w.ex(LEAD), w.p(P2)); } catch (e) { assertEquals((e as Error).message, NOT_DECIDER_AR.lead_group); }
  assertEquals(await V.decisionGate(w.ex(DEP), w.p(P1)), { as: 'deputy' });
  assertEquals(await V.decisionGate(w.ex(LEAD), w.p(P1)), { as: 'advisor' });
  assertEquals(await codeOf(V.decisionGate(w.ex(DEP), w.p(P2))), '403:not_decider');
  assertEquals(await codeOf(V.decisionGate(w.ex(OUT), w.p(P1))), '403:bad_request');
  const w2 = world({ deputy: { team_role: 'deputy', deputy_assigned_by: 'a@example.test' } });
  try { await V.decisionGate(w2.ex(DEP), w2.p(P1)); assert(false); } catch (e) { assertEquals((e as Error).message, NOT_DECIDER_AR.deputy); }
  // النائب غير المعتمد لمشارك في مجموعة لها خبير: الرسالة رسالة المجموعة، لا «بانتظار الاعتماد»
  try { await V.decisionGate(w2.ex(DEP), w2.p(P2)); assert(false); } catch (e) { assertEquals((e as Error).message, NOT_DECIDER_AR.group); }
});

Deno.test('مسارات القرار: xp.capstone-review و-update يردان not_decider لعضو الاطلاع، ويمرّان للنائب المعتمد، والمنسق 403', async () => {
  const w = world();
  for (const f of [V.capstoneReview, V.capstoneCoreUpdate]) {
    assertEquals(await codeOf(f(w.ex(REV), { participant_id: P1, decision: 'accept' })), '403:not_decider');
    // النائب المعتمد يعبر البوابة إلى القرار نفسه (لا وثيقة هنا: رد القرار لا رد الصلاحية)
    const r = await codeOf(f(w.ex(DEP), { participant_id: P1, decision: 'accept' }));
    assert(!r.startsWith('403'), r);
    // موظف بدورين من جلسة المنسق: لا يصل إلى أي مسار قرار
    assertEquals(await codeOf(f(w.ex(LEAD), { participant_id: P1 }, 'coord')), '403:not_decider');
  }
  assertEquals(await codeOf(V.decisionGate(w.ex(LEAD), w.p(P1), 'coord')), '403:not_decider');
});

Deno.test('مسارات الكتابة في file.ts: تقييم خط الأساس للمقرِّر وحده، والمسيرة لعضو الاطلاع بمفتاح asg_models', async () => {
  const w = world();
  assertEquals(await codeOf(FL.capstoneBaselineAssess(w.ex(REV), { participant_id: P1 })), '403:not_decider');
  assertEquals(await codeOf(FL.capstoneBaselineAssess(w.ex(OUT), { participant_id: P1 })), '403:bad_request');
  const w2 = world({ deputy: { team_role: 'deputy', deputy_assigned_by: 'a@example.test' } });
  assertEquals(await codeOf(FL.capstoneBaselineAssess(w2.ex(DEP), { participant_id: P1 })), '403:not_decider');
  // asg_models محجوب في الدفعة: عضو الاطلاع يُرفض، والمقرِّر يتخطاه (قرار المالك 1.2)
  const w3 = world();
  w3.tables.cohorts[0].visibility = { asg_models: false };
  assertEquals(await codeOf(FL.capstoneJourney(w3.ex(REV), { participant_id: P1 })), '403:visibility');
  assertEquals(await codeOf(FL.capstoneSavedDoc(w3.ex(REV), { participant_id: P1, version_id: U(9) })), '403:visibility');
  assert(!(await codeOf(FL.capstoneJourney(w3.ex(DEP), { participant_id: P1 }))).startsWith('403'));
  assertEquals(await codeOf(FL.capstoneJourney(w3.ex(OUT), { participant_id: P1 })), '403:bad_request');
});

Deno.test('الجملة: عضو الاطلاع يُستثنى بحالة not_decider (لا forbidden) و403 لكل بند، والنائب المعتمد يعتمد بصفة deputy', async () => {
  const w = world();
  w.tables.capstones.push({ participant_id: P1, status: 'accepted', score: 90, sponsor_status: null, reviewed_at: '2026-11-01T00:00:00Z', doc_options: {} });
  const seen: string[] = [];
  B._bulkDoers({ approve: async (_a: any, p: any) => { seen.push(p._as); return 'done'; }, remind: async () => 'done' });
  try {
    for (const op of ['approve', 'remind']) {
      const dry: any = await B.xpBulk(w.ex(REV), { op, ids: [P1, P3], dry: true });
      assertEquals(dry.skipped.map((s: Row) => s.reason).sort(), ['forbidden', 'not_decider']);
      const run: any = await B.xpBulk(w.ex(REV), { op, ids: [P1], dry: false });
      assertEquals([run.done, run.failed[0]?.code], [0, 403]);
    }
    const ok: any = await B.xpBulk(w.ex(DEP), { op: 'approve', ids: [P1], dry: false });
    assertEquals(ok.done, 1);
    assertEquals(seen, ['deputy']);
    const line = w.tables.audit_log.find((x) => x.action === 'capstone.bulk-approve')!;
    assertEquals([line.after.as, line.after.role], ['deputy', 'deputy']);
  } finally { B._bulkDoers(null); }
});

Deno.test('صفة النائب: الاعتماد approved_role=deputy، والمشارك والراعي يقرآن «المستشار»، والسجل «نائب قائد الفريق»', () => {
  assertEquals(approvalRoleOf('dep@example.test', 'deputy'), 'deputy');
  assert(APPROVAL_ROLES.includes('deputy'));
  assertEquals(doerAr('deputy'), 'المستشار');
  assertEquals(DECIDER_AR.deputy, 'نائب قائد الفريق');
  assertEquals(decidedByAr('deputy'), 'اعتمده نائب قائد الفريق');
});

Deno.test('الرأي الثاني مستقل عن الفريق: لا المقرِّر ولا القائد ولا خبير المجموعة ولا الأعضاء، وفشل القراءة قائمة فارغة', async () => {
  const w = world();
  const r = await S.candidatesFor(w.p(P1), null);
  assertEquals(r.list.map((e: Row) => e.id), [OUT]);
  assertEquals(r.team_unreadable, false);
  // برنامج صغير: لا مرشح خارج الفريق
  w.tables.experts = w.tables.experts.filter((e) => e.id !== OUT);
  assertEquals((await S.candidatesFor(w.p(P1), null)).list, []);
  // تعذّر قراءة الفريق: فارغة بعلامتها، لا مرشحين غير مفلترين
  const w2 = world();
  installFake(w2.tables, { fail: (t) => (t === 'cohort_experts' ? { message: 'down' } : null),
    embed: (t, r, all) => (t === 'cohort_group_members' ? { cohort_groups: all.cohort_groups.find((g) => g.id === r.group_id) || null } : null) });
  assertEquals(await S.candidatesFor(w2.p(P1), null), { list: [], team_unreadable: true });
});

Deno.test('النطاق: مبادرات الفريق للدفعات المفعّلة وحدها، و«للقراءة» والبطاقات بلا تغيير، وto_read منفصل', async () => {
  const w = world();
  w.tables.capstones.push({ participant_id: P1, status: 'submitted', submitted_at: '2026-11-01T00:00:00Z' }, { participant_id: P2, status: 'submitted', submitted_at: '2026-11-01T00:00:00Z' });
  assertEquals((await V.myTeamParticipantIds(REV)).sort(), [P1, P2].sort());
  assertEquals(await V.myParticipantIds(REV), []);
  const rev: any = await V.reviews(w.ex(REV));
  assertEquals([rev.advisor, rev.to_read], [false, 2]);
  const lead: any = await V.reviews(w.ex(LEAD));
  // القائد يقرّر لـP1 (العدّ القائم بلا تغيير)، ويطّلع على P2 عضو المجموعة
  assertEquals([lead.capstones_counted, lead.to_read], [1, 1]);
  const dep: any = await V.reviews(w.ex(DEP));
  assertEquals(dep.to_read, 1);
  assertEquals(await V.myTeamParticipantIds(REV).then(() => 'ok'), 'ok');
  const off = world({ enabled: false });
  assertEquals(await V.myTeamParticipantIds(REV), []);
  void off;
});

Deno.test('جدول المسارات: كل مسار يصل إلى قرار المبادرة admin.* بصلاحية الكتابة، أو xp.* عبر بوابة القرار', async () => {
  const src = await Deno.readTextFile(new URL('./index.ts', import.meta.url));
  const lines = src.split('\n').filter((l) => /^\s*'[a-z]+\.[\w-]+':/.test(l) && /capstoneReview|capstoneCoreUpdate|adminReview|adminCoreUpdate|coreUpdateDecide|capstoneBaselineAssess|xpBulk|adminBulk|capstoneDecide/.test(l));
  assert(lines.length >= 6, String(lines.length));
  for (const l of lines) {
    const key = /'([^']+)'/.exec(l)![1];
    assert(key.startsWith('admin.') || key.startsWith('xp.'), key);
    if (key.startsWith('admin.')) assert(/A\.writer/.test(l), key);
  }
  // advisor.ts: مسارا القرار يمران بالبوابة، والمنسق لا مسار قرار له
  const adv = await Deno.readTextFile(new URL('./advisor.ts', import.meta.url));
  for (const fn of ['capstoneReview', 'capstoneCoreUpdate']) {
    const body = adv.slice(adv.indexOf(`export async function ${fn}(`), adv.indexOf('\n}\n', adv.indexOf(`export async function ${fn}(`)));
    assert(body.includes('decisionGate('), fn);
  }
  assert(!/'coord\.[\w-]+':[^\n]*(capstoneReview|adminReview|coreUpdateDecide|capstoneCoreUpdate)/.test(src));
});

Deno.test('الأداء: 1000 مشارك، عدد القراءات في المحلّل المجمّع ومعاينة الجملة ثابت لا يكبر بعدد الدفعات', async () => {
  const count = async (cohorts: number) => {
    const w = world({ extraPeople: 996, cohorts });
    for (const r of Object.keys(w.reads)) delete w.reads[r];
    const m = await V.initiativeRolesFor(w.ex(DEP), w.tables.participants as any[]);
    assertEquals(m.size, 1000);
    const rolesReads = Object.values(w.reads).reduce((a, b) => a + b, 0);
    for (const r of Object.keys(w.reads)) delete w.reads[r];
    await B.xpBulk(w.ex(DEP), { op: 'remind', ids: w.tables.participants.map((p) => p.id), dry: true });
    const bulkReads = Object.values(w.reads).reduce((a, b) => a + b, 0);
    for (const r of Object.keys(w.reads)) delete w.reads[r];
    await B.xpBulk(w.ex(DEP), { op: 'remind', ids: w.tables.participants.slice(0, 50).map((p) => p.id), dry: false });
    const windowReads = Object.values(w.reads).reduce((a, b) => a + b, 0);
    return [rolesReads, bulkReads, windowReads];
  };
  B._bulkDoers({ remind: async () => 'done' });
  try {
    const one = await count(1), many = await count(40);
    assertEquals(one, many);
    // المحلّل المجمّع لألف مشارك بقراءات معدودة (الإلحاقات والمجموعات بصفحات من 150 معرّفًا)
    // ومعها قراءتان لحسابات الخبراء كمشاركين (own-work.ts)، ثابتتان كذلك
    assert(one[0] <= 22, `قراءات المحلّل ${one[0]}`);
  } finally { B._bulkDoers(null); }
});

// ── صندوق الخبير ونظرته يتبعان بوابة القرار (decisionGate) لا المستشار وحده: بند وثيقة المبادرة لمن يقرّرها بالضبط ──
// النائب المعتمد يقرّر وثيقة مشارك الدفعة، فيرى بندها في «ينتظرك الآن» (queue) ونظرته. القائد كما هو، وعضو الاطلاع والنائب
// غير المعتمد وقائد المجموعة بلا بند. الفريق مطفأ: لا تغيير. وكل بند في الصندوق أو النظرة يمر بالبوابة ولا يرد 403
const SV = await import('./supervisor.ts');
const capItems = (q: any) => (q.items || []).filter((x: Row) => x.type === 'capstone' || x.key === 'capstone').map((x: Row) => x.participant_id).sort();
const ovCaps = (o: any) => (o.items || []).filter((x: Row) => x.kind === 'capstone').map((x: Row) => x.participant_id).sort();
const submitted = (w: ReturnType<typeof world>) => w.tables.capstones.push(
  { participant_id: P1, status: 'submitted', submitted_at: '2026-11-01T00:00:00Z' },
  { participant_id: P2, status: 'submitted', submitted_at: '2026-11-02T00:00:00Z' },
);
const denied = (c: string) => /^403:(?!locked$)/.test(c);
const inbox = async (w: ReturnType<typeof world>, id: string) => { FL.invalidateQueue(); return (await FL.participants(w.ex(id))).queue; };

Deno.test('الصندوق والنظرة: النائب المعتمد يرى بند الوثيقة التي يقرّرها، وبوابة القرار تمر عليه', async () => {
  const w = world();
  submitted(w);
  const q: any = await inbox(w, DEP);
  assertEquals(capItems(q), [P1]);
  assertEquals([q.per[P1], q.total], [1, 1]);
  const o: any = await SV.overview(w.ex(DEP));
  assertEquals(ovCaps(o), [P1]);
  // البند وحده لا بقية ما للقائد في المشارك (النماذج وغيرها)
  assert(o.items.every((x: Row) => x.kind === 'capstone'), JSON.stringify(o.items.map((x: Row) => x.kind)));
  assertEquals(await V.decisionGate(w.ex(DEP), w.p(P1)), { as: 'deputy' });
  // فتح الوثيقة من البند يعبر الصلاحية (لا 403 نطاق ولا رؤية)؛ locked حال الوثيقة في العالم المصغّر (مسار غير معتمد) لا صلاحية
  const opened = await codeOf(FL.capstoneDoc(w.ex(DEP), { participant_id: P1 }));
  assert(!denied(opened), opened);
});

Deno.test('الصندوق والنظرة: القائد كما هو، وعضو الاطلاع والنائب غير المعتمد وقائد المجموعة بلا بند', async () => {
  const w = world();
  submitted(w);
  assertEquals(capItems(await inbox(w, LEAD)), [P1]);
  assertEquals(ovCaps(await SV.overview(w.ex(LEAD))), [P1]);
  assertEquals(await V.decisionGate(w.ex(LEAD), w.p(P1)), { as: 'advisor' });
  // خبير المجموعة يقرّر عضوها P2
  assertEquals(capItems(await inbox(w, GRP)), [P2]);
  for (const id of [REV, OUT]) {
    assertEquals(capItems(await inbox(w, id)), [], id);
    assertEquals(ovCaps(await SV.overview(w.ex(id))), [], id);
  }
  const w2 = world({ deputy: { team_role: 'deputy', deputy_assigned_by: 'a@example.test' } });
  submitted(w2);
  assertEquals(capItems(await inbox(w2, DEP)), []);
  assertEquals(ovCaps(await SV.overview(w2.ex(DEP))), []);
});

Deno.test('الصندوق والنظرة: الفريق مطفأ لا يغيّر شيئًا، والنائب المعتمد بلا بند', async () => {
  const w = world({ enabled: false });
  submitted(w);
  assertEquals(capItems(await inbox(w, LEAD)), [P1]);
  assertEquals(ovCaps(await SV.overview(w.ex(LEAD))), [P1]);
  for (const id of [DEP, REV]) {
    const q: any = await inbox(w, id);
    assertEquals([capItems(q), q.total], [[], 0], id);
    assertEquals(ovCaps(await SV.overview(w.ex(id))), [], id);
  }
});

Deno.test('ثابت: كل بند وثيقة في الصندوق أو النظرة يعبر بوابة القرار لصاحبه، ولا يُعرض للاطلاع ما يرد 403 عند فتحه', async () => {
  for (const deputy of [APPROVED as Row, { team_role: 'deputy', deputy_assigned_by: 'a@example.test' }]) {
    for (const enabled of [true, false]) {
      const w = world({ deputy, enabled });
      submitted(w);
      for (const id of [LEAD, DEP, REV, GRP, OUT]) {
        const pids = new Set([...capItems(await inbox(w, id)), ...ovCaps(await SV.overview(w.ex(id)))]);
        for (const pid of pids) assertEquals(await codeOf(V.decisionGate(w.ex(id), w.p(pid))), 'ok', `${id} ${pid}`);
        // وكل من يقرّر وثيقة مسلّمة يجد بندها
        for (const pid of [P1, P2]) if ((await codeOf(V.decisionGate(w.ex(id), w.p(pid)))) === 'ok') assert(pids.has(pid), `${id} ${pid} مفقود`);
      }
    }
  }
});

Deno.test('«راجع»: asg_models محجوب لا يُعدّ لعضو الاطلاع ولا يُدرج ما يرد 403 visibility عند فتحه، والمقرِّر يتخطاه', async () => {
  // asg_models محجوب: عضو الاطلاع لا يُعدّ له ولا يُدرج ما يرد 403 visibility عند فتحه، والنائب المعتمد يتخطاه كما في capstoneDoc
  const w = world();
  submitted(w);
  w.tables.cohorts[0].visibility = { asg_models: false };
  const rev: any = await V.reviews(w.ex(REV));
  assertEquals([rev.to_read, rev.team_items.length], [0, 0]);
  assertEquals(await codeOf(FL.capstoneDoc(w.ex(REV), { participant_id: P1 })), '403:visibility');
  const dep: any = await V.reviews(w.ex(DEP));
  assertEquals([dep.to_decide, dep.team_items.map((x: Row) => [x.participant_id, x.can_decide])], [1, [[P1, true]]]);
  // ومفتوح: يُعدّ ويُدرج ويفتح
  const w2 = world();
  submitted(w2);
  const rev2: any = await V.reviews(w2.ex(REV));
  assertEquals([rev2.to_read, rev2.team_items.length], [2, 2]);
  for (const x of rev2.team_items) {
    const c = await codeOf(FL.capstoneDoc(w2.ex(REV), { participant_id: x.participant_id }));
    assert(!denied(c), `${x.participant_id} ${c}`);
  }
});
