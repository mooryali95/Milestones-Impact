// لجنة التحكيم، الإغلاقات المؤجلة: الترقية من قائمة الانتظار عند شغور مقعد، وإقرار الموجز قبل التسليم (في panel_judge_test)،
// والربط الذري بمعرّفي الإسناد والصف وإصلاح اليتيم في النبضة، وإلغاء الإسناد الجماعي، وبريد الإسناد المجمّع مرة في اليوم،
// والحمل بكل ما بين يدي المحكّم، والإسناد من لوحة القرار لبند بلا إسناد
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const PN = await import('./panel.ts');
const PA = await import('./panel-admin.ts');
const { judgeLoad, waitlistFront } = await import('./panel.js');
const { panelInboxSrc } = await import('./panel-admin.js');
const { inboxOf } = await import('./inbox.js');
const { planSend, kindOfRef, DQ_KINDS } = await import('./decision-queue.js');
const { assessmentRow } = await import('./capstone-assessments.js');
const { RUBRIC } = await import('./capstone.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const C = U(991010), PR = U(991030), E1 = U(991040), E2 = U(991041), E3 = U(991042), E4 = U(991043);
const P = (i: number) => U(991100 + i), V = (i: number) => U(991200 + i);
const A: any = { email: 'admin@example.sa', role: 'super_admin' };
const ALL = (n: number) => Object.fromEntries(RUBRIC.map((r: Row) => [r.key, n]));
const quiet = async <T>(fn: () => Promise<T>) => { const real = console.error; console.error = () => {}; try { return await fn(); } finally { console.error = real; } };

function world(o: { panel?: Row; members?: Row[]; assignments?: Row[]; n?: number } = {}) {
  const ids = Array.from({ length: o.n ?? 2 }, (_, i) => i + 1);
  const tables: Record<string, Row[]> = {
    participants: ids.map((i) => ({ id: P(i), full_name: `قائد ${i}`, email: `p${i}@example.sa`, is_demo: false, is_test: false, status: 'enrolled', organization_id: null })),
    capstones: ids.map((i) => ({ id: P(i), participant_id: P(i), status: 'submitted', submitted_at: '2026-11-01T00:00:00Z', doc_options: {} })),
    capstone_versions: ids.map((i) => ({ id: V(i), participant_id: P(i), version: 1, kind: 'submit', snapshot: { sections: [] }, created_at: '2026-11-01T00:00:00Z' })),
    enrollments: ids.map((i) => ({ participant_id: P(i), cohort_id: C, status: 'active' })),
    cohorts: [{ id: C, name: 'الدفعة', is_default: false, organization_id: null, starts_on: '2026-01-01', ends_on: null, advisor_expert_id: null, program_id: PR }],
    programs: [{ id: PR, name: 'برنامج', is_default: true, capstone_settings: {} }], cohort_groups: [], cohort_group_members: [],
    cohort_experts: [E1, E2, E3, E4].map((expert_id) => ({ cohort_id: C, expert_id })),
    experts: [E1, E2, E3, E4].map((id, i) => ({ id, email: `j${i + 1}@example.sa`, full_name: `محكّم ${i + 1}`, status: 'active' })),
    placements: ids.flatMap((i) => ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: P(i), dimension, level: 'intermediate', approved_at: '2026-10-01T00:00:00Z' }))),
    capstone_second_opinions: [], capstone_assessments: [], audit_log: [], participant_notifications: [], participant_mail_prefs: [], app_settings: [], organizations: [],
    cohort_panels: [{ cohort_id: C, enabled: true, seats: 2, per_initiative: 2, review_days: 7, grace_days: 2, ...(o.panel || {}) }],
    panel_members: o.members || [], panel_assignments: o.assignments || [],
  };
  installFake(tables);
  return tables;
}
const mem = (expert_id: string, status: string, at: string) => ({ cohort_id: C, expert_id, status, created_at: at, decided_at: at, brief_ack_at: status === 'accepted' ? at : null });
const seatNotes = (t: Record<string, Row[]>) => t.participant_notifications.filter((n) => n.ref === `panel:m:${C}` && n.title === 'شغر مقعد في لجنة التحكيم');

Deno.test('خالص: مقدمة قائمة الانتظار بعدد المقاعد الشاغرة، والحمل كل ما ليس مُعادًا', () => {
  const m = [mem(E1, 'accepted', '1'), mem(E3, 'volunteered', '3'), mem(E2, 'volunteered', '2'), mem(E4, 'volunteered', '4')];
  assertEquals(waitlistFront({ seats: 2 }, m), [E2]);
  assertEquals(waitlistFront({ seats: 3 }, m), [E2, E3]);
  assertEquals(waitlistFront({ seats: 1 }, m), []);
  assertEquals(judgeLoad([
    { expert_id: E1, status: 'assigned', opened_at: null }, { expert_id: E1, status: 'assigned', opened_at: 'x' }, { expert_id: E1, status: 'submitted' },
    { expert_id: E2, status: 'released' },
  ]), { [E1]: 3 });
});

Deno.test('الترقية: خروج مقبول يُشعر أقدم المنتظرين مرة واحدة، ورفع المقاعد كذلك، والمطفأة لا شيء', async () => {
  const t = world({ members: [mem(E1, 'accepted', '2026-11-01'), mem(E2, 'accepted', '2026-11-02'), mem(E3, 'volunteered', '2026-11-03'), mem(E4, 'volunteered', '2026-11-04')] });
  await quiet(() => PA.adminPanelMember(A, { cohort_id: C, expert_id: E2, action: 'remove' }));
  assertEquals(seatNotes(t).map((n) => n.expert_id), [E3]);
  assertEquals(t.audit_log.filter((x) => x.action === 'panel.promote').length, 1);
  // التكرار لا يكرر الإشعار ولا التدقيق
  assertEquals(await quiet(() => PN.promoteWaitlist('admin', C)), 0);
  assertEquals(t.audit_log.filter((x) => x.action === 'panel.promote').length, 1);
  // لا تتغير حالة أحد: القبول للإدارة وحدها
  assertEquals(t.panel_members.find((m) => m.expert_id === E3)?.status, 'volunteered');
  // رفع المقاعد يرقّي التالي
  await quiet(() => PA.adminPanelSet(A, { cohort_id: C, seats: 3 }));
  assertEquals(seatNotes(t).map((n) => n.expert_id).sort(), [E3, E4].sort());
  // المطفأة: لا ترقية
  const t2 = world({ panel: { enabled: false }, members: [mem(E3, 'volunteered', '1')] });
  assertEquals(await quiet(() => PN.promoteWaitlist('admin', C)), 0);
  assertEquals(seatNotes(t2).length, 0);
});

Deno.test('الصندوق: المتطوع المرقّى يتقدم البنود كلها بسطر «شغر مقعد»', () => {
  const NOW = Date.parse('2026-12-06T00:00:00Z');
  const src = panelInboxSrc({ now: NOW, names: {}, experts: { [E3]: { full_name: 'ثالث' }, [E4]: { full_name: 'رابع' } }, cohorts: { [C]: 'الدفعة' }, capstones: {}, assignments: [], closes: [],
    members: [mem(E4, 'volunteered', '2026-11-04T00:00:00Z'), mem(E3, 'volunteered', '2026-11-03T00:00:00Z')], seatsLeft: { [C]: 1 } });
  assertEquals(src.panel_volunteers_pending.map((x: Row) => [x.title, !!x.promoted]), [['ثالث', true], ['رابع', false]]);
  assert(src.panel_volunteers_pending[0].sub.includes('شغر مقعد'));
  const box = inboxOf({ ...src, approval: [{ id: 'old', title: 'قديم', at: '2026-01-01T00:00:00Z' }] }, NOW);
  assertEquals(box.items[0].title, 'ثالث');
  assert(box.items[0].top);
  // بلا مقاعد شاغرة: لا ترقية
  const none = panelInboxSrc({ now: NOW, names: {}, experts: {}, cohorts: {}, capstones: {}, assignments: [], closes: [], members: [mem(E3, 'volunteered', '1')] });
  assert(!none.panel_volunteers_pending[0].promoted);
});

Deno.test('الإسناد يُمسك بريده للتجميع، وإسنادات اللجنة وحدها بريد واحد في اليوم', async () => {
  const t = world({ members: [mem(E1, 'accepted', '1')] });
  const r: Row = await quiet(() => PN.assign('admin@x', { participantId: P(1), versionId: V(1), cohortId: C, expertId: E1 }));
  const n = t.participant_notifications.find((x) => x.ref === `panel:a:${r.id}`)!;
  assert(n.mail_held_at, 'عنصر الإسناد ممسَك للبريد المجمّع');
  assertEquals(n.emailed, false);
  assertEquals(kindOfRef(n.ref), 'panel');
  assert(DQ_KINDS.panel);
  const at = (h: number) => Date.parse(`2026-12-06T${String(h - 3).padStart(2, '0')}:00:00Z`); // الرياض UTC+3
  const pending = [{ ref: 'panel:a:1', created_at: new Date(at(9) - 60e3).toISOString() }, { ref: 'panel:a:2', created_at: new Date(at(9) - 30e3).toISOString() }];
  assertEquals(planSend({ now: at(9), pending, sent: [] }).send, true);
  assertEquals(planSend({ now: at(10), pending, sent: [at(9)] }), { send: false, reason: 'panel_daily' });
  assertEquals(planSend({ now: at(7) + 30 * 60e3, pending, sent: [] }).send, false);
  // مع غيرها من الأنواع: نافذتها المعتادة
  assertEquals(planSend({ now: at(10), pending: [...pending, { ref: 'capstone:x', created_at: new Date(at(10) - 60e3).toISOString() }], sent: [] }).reason, 'window');
});

Deno.test('الربط الذري: بمعرّفي الإسناد والصف لا بأحدث صف للكاتب، والنبضة تصلح اليتيم', async () => {
  const t = world({ members: [mem(E1, 'accepted', '1'), mem(E2, 'accepted', '1')] });
  for (const e of [E1, E2]) await quiet(() => PN.assign('admin@x', { participantId: P(1), versionId: V(1), cohortId: C, expertId: e }));
  const [a1, a2] = [E1, E2].map((e) => t.panel_assignments.find((a) => a.expert_id === e)!);
  const row = (by: string, id: string, at: string) => ({ id, created_at: at, ...assessmentRow({ participantId: P(1), versionId: V(1), kind: 'expert', decision: 'accept', scores: ALL(3), rubric: [], scale: 'doc', by, as: 'panel' }) });
  // صفّان للكاتب نفسه (تسليمان متزامنان): الربط يأخذ ما مُرّر بعينه ولو كان غيره أحدث
  t.capstone_assessments.push(row('j1@example.sa', U(991301), '2099-01-01T00:00:00Z'), row('j1@example.sa', U(991302), '2099-01-02T00:00:00Z'));
  const id = await quiet(() => PN.linkSubmission(P(1), V(1), 'j1@example.sa', { assignmentId: a1.id, assessmentId: U(991301) }));
  assertEquals([id, a1.status, a1.assessment_id], [a1.id, 'submitted', U(991301)]);
  // إسناد غيره بمعرّفه: لا ربط
  assertEquals(await quiet(() => PN.linkSubmission(P(1), V(1), 'j1@example.sa', { assignmentId: a2.id, assessmentId: U(991301) })), null);
  // يتيم: صف لجنة كُتب لـE2 ولم يُربط (انقطع التسليم). النبضة تربطه ويمضي السُّلّم
  t.capstone_assessments.push(row('j2@example.sa', U(991303), '2099-01-03T00:00:00Z'));
  assertEquals([a2.status, a2.assessment_id ?? null], ['assigned', null]);
  const r: Row = await quiet(() => PN.tick(Date.now()));
  assertEquals(r.healed, 1);
  assertEquals([a2.status, a2.assessment_id], ['submitted', U(991303)]);
  assert(t.audit_log.some((x) => x.action === 'panel.reconcile'));
  // مراجعة عادية (ليست بصفة اللجنة) لا تُعد يتيمًا
  const t2 = world({ members: [mem(E1, 'accepted', '1')] });
  await quiet(() => PN.assign('admin@x', { participantId: P(1), versionId: V(1), cohortId: C, expertId: E1 }));
  t2.capstone_assessments.push({ ...row('j1@example.sa', U(991304), '2099-01-01T00:00:00Z'), author_role: 'advisor' });
  assertEquals(await quiet(() => PN.reconcileOrphans(t2.panel_assignments)), 0);
});

Deno.test('إلغاء الإسناد الجماعي: معاينة بالعدد ثم إعادة القائم وحده، وما سُلّم يبقى', async () => {
  const t = world({ members: [mem(E1, 'accepted', '1'), mem(E2, 'accepted', '1')] });
  for (const i of [1, 2]) for (const e of [E1, E2]) await quiet(() => PN.assign('admin@x', { participantId: P(i), versionId: V(i), cohortId: C, expertId: e }));
  t.panel_assignments.find((a) => a.participant_id === P(1) && a.expert_id === E2)!.status = 'submitted';
  await assertRejects(() => PA.adminPanelUnassign(A, { cohort_id: C, participant_ids: [] }));
  const dry: Row = await PA.adminPanelUnassign(A, { cohort_id: C, participant_ids: [P(1)] });
  assertEquals([dry.dryRun, dry.open, dry.items], [true, 1, 1]);
  assertEquals(t.panel_assignments.filter((a) => a.status === 'released').length, 0);
  const w: Row = await quiet(() => PA.adminPanelUnassign(A, { cohort_id: C, participant_ids: [P(1)], dry_run: false }));
  assertEquals(w.released, 1);
  assertEquals(t.panel_assignments.filter((a) => a.participant_id === P(1)).map((a) => a.status).sort(), ['released', 'submitted']);
  assertEquals(t.panel_assignments.filter((a) => a.participant_id === P(2) && a.status === 'assigned').length, 2);
});

Deno.test('الحمل يعد المسلَّم والمفتوح، ولوحة القرار تعرض الإسناد لبند بلا إسناد', async () => {
  // E1 سلّم بندًا سابقًا وE2 لا شيء: التوزيع يبدأ بالأقل حملًا E2 ولو لم يكن لـE1 إسناد قائم
  const t = world({ n: 2, members: [mem(E1, 'accepted', '1'), mem(E2, 'accepted', '1')], panel: { per_initiative: 1 },
    assignments: [{ id: U(991400), participant_id: P(9), version_id: V(9), cohort_id: C, expert_id: E1, status: 'submitted', opened_at: '2026-11-01', created_at: '2026-11-01', due_date: '2099-01-01', settings_snapshot: { per_initiative: 1 } }] });
  const plan: Row = await quiet(() => PA.adminPanelAssign(A, { cohort_id: C, mode: 'auto', participant_ids: [P(1)] }));
  assertEquals(plan.plan.map((p: Row) => p.expert_id), [E2]);
  // بند بلا إسناد في دفعة لجنتها مفعّلة: كتلة بلا محكّمين، وفيها المجمع للإسناد اليدوي
  const item: Row = await quiet(() => PA.adminPanelItem({ participant_id: P(2) }));
  assertEquals([item.panel?.unassigned, item.panel?.judges.length, item.panel?.cohort_id], [true, 0, C]);
  assertEquals(item.panel.pool.map((e: Row) => e.id).sort(), [E1, E2].sort());
  await quiet(() => PA.adminPanelAssign(A, { cohort_id: C, mode: 'manual', participant_id: P(2), expert_id: E1, dry_run: false }));
  const after: Row = await quiet(() => PA.adminPanelItem({ participant_id: P(2) }));
  assertEquals([!!after.panel?.unassigned, after.panel?.judges.length], [false, 1]);
  // اللجنة مطفأة: لا كتلة كما كان
  t.cohort_panels[0].enabled = false;
  assertEquals((await quiet(() => PA.adminPanelItem({ participant_id: P(1) }))).panel, null);
});
