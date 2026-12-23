// لجنة التحكيم (التصور 2026-12-06، المرحلة الثانية): نقاط الإدارة ومنطقها الخالص. اللجنة المطفأة أو قبل الترحيل لا تغيّر شيئًا،
// والإعلان مرة في اليوم، والتوزيع الآلي معاينة أولًا، والإغلاق والتجاوز بسبب، والتصدير بلا بريد وآمن من حقن الصيغ
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const PA = await import('./panel-admin.ts');
const { callAllowed, itemState, oversightOf, panelExportRows, panelInboxSrc, statusLine, panelView } = await import('./panel-admin.js');
const { inboxOf, INBOX_KINDS } = await import('./inbox.js');
const { RUBRIC } = await import('./capstone.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const C = U(990010), PR = U(990030), E1 = U(990040), E2 = U(990041), E3 = U(990042);
const P = (i: number) => U(990100 + i), V = (i: number) => U(990200 + i);
const A: any = { email: 'admin@example.sa', role: 'super_admin' };
const NOW = Date.now();
const D = 86400000;
const ALL = (n: number) => Object.fromEntries(RUBRIC.map((r: Row) => [r.key, n]));

function world(o: { panel?: Row | null; members?: Row[]; assignments?: Row[]; n?: number; fail?: string[] } = {}) {
  const n = o.n ?? 3;
  const ids = Array.from({ length: n }, (_, i) => i + 1);
  const tables: Record<string, Row[]> = {
    participants: ids.map((i) => ({ id: P(i), full_name: `قائد ${i}`, email: `p${i}@example.sa`, is_demo: false, is_test: false, status: 'enrolled', organization_id: null })),
    capstones: ids.map((i) => ({ id: P(i), participant_id: P(i), status: 'submitted', submitted_at: '2026-11-01T00:00:00Z', doc_options: {} })),
    capstone_versions: ids.map((i) => ({ id: V(i), participant_id: P(i), version: 1, kind: 'submit', snapshot: { sections: [] } })),
    enrollments: ids.map((i) => ({ participant_id: P(i), cohort_id: C, status: 'active' })),
    cohorts: [{ id: C, name: 'الدفعة', is_default: false, organization_id: null, starts_on: '2026-01-01', ends_on: null, advisor_expert_id: E3, program_id: PR }], programs: [{ id: PR, name: 'برنامج', is_default: true, capstone_settings: {} }], cohort_groups: [], cohort_group_members: [],
    cohort_experts: [{ cohort_id: C, expert_id: E1 }, { cohort_id: C, expert_id: E2 }],
    experts: [E1, E2, E3].map((id, i) => ({ id, email: `j${i + 1}@example.sa`, full_name: `محكّم ${i + 1}`, status: 'active' })),
    capstone_second_opinions: [], capstone_assessments: [], audit_log: [], participant_notifications: [], participant_mail_prefs: [], app_settings: [],
    cohort_panels: o.panel === null ? [] : [{ cohort_id: C, enabled: true, seats: 3, per_initiative: 2, review_days: 7, grace_days: 2, ...(o.panel || {}) }],
    panel_members: o.members || [], panel_assignments: o.assignments || [],
  };
  installFake(tables, { fail: (t) => (o.fail?.includes(t) ? { code: '42P01', message: `relation "leaders.${t}" does not exist` } : null) });
  return tables;
}
const acc = (id: string, at = '2026-11-01T00:00:00Z') => ({ cohort_id: C, expert_id: id, status: 'accepted', created_at: at, decided_at: at });
const quiet = async <T>(fn: () => Promise<T>) => { const real = console.error; console.error = () => {}; try { return await fn(); } finally { console.error = real; } };

Deno.test('خالص: حالة البند من إسناداته ونتيجته', () => {
  const as = (st: string, due: number) => ({ status: st, due_date: new Date(due).toISOString() });
  assertEquals(itemState([], [], NOW), null);
  assertEquals(itemState([as('assigned', NOW + D)], [], NOW), 'open');
  assertEquals(itemState([as('assigned', NOW - 1)], [], NOW), 'late');
  assertEquals(itemState([as('released', NOW - 1)], [], NOW), 'routed');
  assertEquals(itemState([as('submitted', NOW)], [{ kind: 'panel', decision: 'panel_close', meta: { provisional_until: new Date(NOW + D).toISOString() } }], NOW), 'provisional');
  assertEquals(itemState([as('submitted', NOW)], [{ kind: 'panel', decision: 'panel_close', meta: {} }], NOW), 'closed');
  assertEquals(itemState([as('submitted', NOW)], [{ kind: 'panel', decision: 'override' }], NOW), 'overridden');
});

Deno.test('خالص: الرقابة وعدالة الحمل، والدعوة مرة في اليوم', () => {
  const ov = oversightOf([acc(E1), acc(E2)], [
    { expert_id: E1, status: 'assigned', due_date: new Date(NOW - 1).toISOString(), opened_at: null },
    { expert_id: E1, status: 'submitted', due_date: new Date(NOW).toISOString(), opened_at: 'x' },
    { expert_id: E2, status: 'released' },
  ], NOW);
  assertEquals(ov.by[E1], { assigned: 2, submitted: 1, late: 1, unopened: 1, released: 0 });
  assertEquals(ov.load, { max: 2, min: 0 });
  assert(callAllowed({}, NOW));
  assert(!callAllowed({ call_announced_at: new Date(NOW - 3600000).toISOString() }, NOW));
  assert(callAllowed({ call_announced_at: new Date(NOW - D).toISOString() }, NOW));
});

Deno.test('خالص: المتطوعون فوق المقاعد في الانتظار، وسطر الحالة', () => {
  const v = panelView({
    settings: { enabled: true, seats: 2, per_initiative: 2 }, cohort: { advisor_expert_id: null }, assignments: [], panelRows: [], initiatives: 4, now: NOW, experts: {},
    members: [acc(E1), { cohort_id: C, expert_id: E2, status: 'volunteered', created_at: '1' }, { cohort_id: C, expert_id: E3, status: 'volunteered', created_at: '2' }],
  });
  assertEquals(v.seats_left, 1);
  assertEquals(v.members.find((m: Row) => m.expert_id === E3).waiting, true);
  assertEquals(v.members.find((m: Row) => m.expert_id === E2).waiting, false);
  assertEquals(v.chair, E1);
  assertEquals(v.capacity, 8);
  assertEquals(statusLine(v), 'مفعّلة · 1/2 مقاعد · 0/0 قُيّمت');
});

Deno.test('خالص: بنود الصندوق الخمسة، ووجهتها وتأخرها', () => {
  const src = panelInboxSrc({
    now: NOW, names: { [P(1)]: 'قائد' }, experts: { [E1]: { full_name: 'محكّم' } }, cohorts: { [C]: 'الدفعة' }, capstones: { [P(1)]: 'submitted' },
    members: [{ cohort_id: C, expert_id: E1, status: 'volunteered', created_at: new Date(NOW - D).toISOString() }],
    assignments: [{ participant_id: P(1), expert_id: E1, status: 'assigned', due_date: new Date(NOW - D).toISOString() }],
    closes: [{ participant_id: P(1), score: 70, created_at: new Date(NOW - 3 * D).toISOString(), meta: { provisional_until: new Date(NOW + D).toISOString() } }],
  });
  for (const k of ['panel_volunteers_pending', 'panel_overdue', 'panel_stuck', 'panel_below_quorum', 'panel_no_summary']) assertEquals(src[k as keyof typeof src].length, 1, k);
  const box = inboxOf(src, NOW);
  assertEquals(box.total, 5);
  assert(Object.keys(INBOX_KINDS).includes('panel_stuck'));
  assertEquals(box.items.find((i: Row) => i.kind === 'panel_overdue')?.to, { tab: 'participants', id: P(1) });
  assertEquals(box.items.find((i: Row) => i.kind === 'panel_overdue')?.late, true);
});

Deno.test('خالص: صفوف التصدير بلا بريد ولا ملاحظات', () => {
  const [r] = panelExportRows([{ participant: 'أ', expert: 'ب', status: 'assigned', score: 70, email: 'x@example.sa', note: 'سر' }]);
  assertEquals(Object.keys(r).sort(), ['assigned_at', 'due_date', 'expert', 'opened_at', 'participant', 'score', 'status']);
});

Deno.test('قبل الترحيل: اللوحة مطفأة فارغة، والكتلة لا تظهر', async () => {
  world({ fail: ['cohort_panels', 'panel_members', 'panel_assignments'] });
  const g: Row = await quiet(() => PA.adminPanelGet({ cohort_id: C }));
  assertEquals([g.settings.enabled, g.members.length, g.items], [false, 0, 0]);
  assertEquals((await PA.adminPanelItem({ participant_id: P(1) }) as Row).panel, null);
});

Deno.test('الإعدادات: المدى محروس، والحفظ يُدقَّق', async () => {
  const t = world({ panel: null });
  await assertRejects(() => PA.adminPanelSet(A, { cohort_id: C, seats: 9 }), Error, 'خارج المدى');
  await assertRejects(() => PA.adminPanelSet(A, { cohort_id: C }), Error, 'لا تغيير');
  const r: Row = await PA.adminPanelSet(A, { cohort_id: C, enabled: true, seats: 4, per_initiative: 2, review_days: 5, brief_note: 'ملاحظة' });
  assertEquals([r.settings.enabled, r.settings.seats, r.settings.review_days], [true, 4, 5]);
  assert(t.audit_log.some((x) => x.action === 'panel.settings'));
});

Deno.test('الدعوة: للمفعّلة وحدها، ومرة في اليوم', async () => {
  world({ panel: { enabled: false } });
  await assertRejects(() => PA.adminPanelCall(A, { cohort_id: C }), Error, 'فعّل اللجنة');
  const t = world();
  const r1: Row = await quiet(() => PA.adminPanelCall(A, { cohort_id: C }));
  assertEquals(r1.sent, 3);
  assert(t.cohort_panels[0].call_announced_at);
  const r2: Row = await PA.adminPanelCall(A, { cohort_id: C });
  assertEquals([r2.sent, r2.already], [0, true]);
});

Deno.test('العضوية: الترشيح من فريق الدفعة، والقبول حتى المقاعد، والرئيس من المقبولين', async () => {
  const t = world({ panel: { seats: 1 }, members: [{ cohort_id: C, expert_id: E2, status: 'volunteered' }] });
  await assertRejects(() => PA.adminPanelMember(A, { cohort_id: C, action: 'invite', expert_id: U(1) }), Error, 'فريق الدفعة');
  await PA.adminPanelMember(A, { cohort_id: C, action: 'invite', expert_id: E1 });
  assertEquals(t.panel_members.find((m) => m.expert_id === E1)?.status, 'invited');
  await assertRejects(() => PA.adminPanelMember(A, { cohort_id: C, action: 'chair', expert_id: E2 }), Error, 'المقبولين');
  // كما يصل من اللوحة: حقل action في الطلب اسم الفعل نفسه، والقرار في member_action
  await PA.adminPanelMember(A, { cohort_id: C, action: 'admin.panel-member', member_action: 'accept', expert_id: E2 });
  await assertRejects(() => PA.adminPanelMember(A, { cohort_id: C, action: 'accept', expert_id: E1 }), Error, 'ممتلئة');
  await PA.adminPanelMember(A, { cohort_id: C, action: 'chair', expert_id: E2 });
  assertEquals(t.cohort_panels[0].chair_expert_id, E2);
  await PA.adminPanelMember(A, { cohort_id: C, action: 'remove', expert_id: E2 });
  assertEquals([t.panel_members.find((m) => m.expert_id === E2)?.status, t.cohort_panels[0].chair_expert_id], ['declined', null]);
});

Deno.test('التوزيع الآلي: معاينة بلا كتابة ثم تطبيق، والمرشد مستبعد افتراضيًا', async () => {
  const t = world({ members: [acc(E1), acc(E2), acc(E3)] });
  const dry: Row = await quiet(() => PA.adminPanelAssign(A, { cohort_id: C, mode: 'auto' }));
  // الطاقة المشتقة ceil(3×2÷3)=2 لكل محكّم، والمرشد مستبعد: أربعة إسنادات، وبند ناقص يظهر ولا يمنع
  assertEquals([dry.dryRun, dry.plan.length, dry.short, dry.capacity, t.panel_assignments.length], [true, 4, 1, 2, 0]);
  // E3 مرشد الدفعة فهو مرشد كل مبادرة فيها: لا يُسند إليه إلا بتجاوز بسبب
  assert(!dry.plan.some((p: Row) => p.expert_id === E3));
  await assertRejects(() => PA.adminPanelAssign(A, { cohort_id: C, mode: 'auto', allow_advisor: true }), Error, 'سبب');
  const run: Row = await quiet(() => PA.adminPanelAssign(A, { cohort_id: C, mode: 'auto', dry_run: false }));
  assertEquals([run.assigned, t.panel_assignments.length], [4, 4]);
  const again: Row = await quiet(() => PA.adminPanelAssign(A, { cohort_id: C, mode: 'auto' }));
  assertEquals(again.plan.length, 0);
});

Deno.test('الإسناد اليدوي والإعادة: غير المؤهل مرفوض، والإعادة للقائم وحده', async () => {
  const t = world({ members: [acc(E1), acc(E2)] });
  await assertRejects(() => quiet(() => PA.adminPanelAssign(A, { cohort_id: C, mode: 'manual', participant_id: P(1), expert_id: E3, dry_run: false })), Error, 'غير مؤهل');
  await quiet(() => PA.adminPanelAssign(A, { cohort_id: C, mode: 'manual', participant_id: P(1), expert_id: E1, dry_run: false }));
  const id = t.panel_assignments[0].id;
  await PA.adminPanelRelease(A, { id });
  assertEquals(t.panel_assignments[0].status, 'released');
  await assertRejects(() => PA.adminPanelRelease(A, { id }), Error, 'ليس قائمًا');
});

Deno.test('الإغلاق والتجاوز: السبب إلزامي، وبلا تسليم لا إغلاق، والتجاوز صف مميز', async () => {
  const due = new Date(NOW + 5 * D).toISOString();
  const as = (id: string, e: string, st = 'assigned') => ({ id, participant_id: P(1), version_id: V(1), cohort_id: C, expert_id: e, status: st, due_date: due, settings_snapshot: { per_initiative: 2, grace_days: 2 }, created_at: new Date(NOW).toISOString() });
  const t = world({ members: [acc(E1), acc(E2)], assignments: [as(U(1), E1), as(U(2), E2)] });
  await assertRejects(() => PA.adminPanelClose(A, { participant_id: P(1), reason: 'قصير' }), Error, 'السبب');
  await assertRejects(() => quiet(() => PA.adminPanelClose(A, { participant_id: P(1), reason: 'إغلاق لانقضاء الحاجة' })), Error, 'لا تقييم');
  t.capstone_assessments.push({ id: U(50), participant_id: P(1), version_id: V(1), kind: 'expert', decision: 'accept', scores: ALL(3), score: 75, rubric: RUBRIC, author: 'j1@example.sa', created_at: new Date(NOW).toISOString() });
  t.panel_assignments[0].status = 'submitted'; t.panel_assignments[0].assessment_id = U(50);
  const item0: Row = await PA.adminPanelItem({ participant_id: P(1) });
  assertEquals([item0.panel.state, item0.panel.preview.n, item0.panel.judges.length], ['open', 1, 2]);
  const r: Row = await quiet(() => PA.adminPanelClose(A, { participant_id: P(1), reason: 'إغلاق لانقضاء الحاجة' }));
  assertEquals([r.closed, r.n, r.provisional], [true, 1, true]);
  assertEquals(t.panel_assignments[1].status, 'released');
  await assertRejects(() => quiet(() => PA.adminPanelClose(A, { participant_id: P(1), reason: 'إغلاق لانقضاء الحاجة' })), Error, 'التجاوز');
  await quiet(() => PA.adminPanelClose(A, { participant_id: P(1), reason: 'تجاوز بعد مراجعة الإدارة', override: 82 }));
  const o = t.capstone_assessments.find((x) => x.decision === 'override');
  assertEquals([o?.kind, o?.score, o?.meta?.reason], ['panel', 82, 'تجاوز بعد مراجعة الإدارة']);
  const item: Row = await PA.adminPanelItem({ participant_id: P(1) });
  assertEquals([item.panel.state, item.panel.override.score], ['overridden', 82]);
  // التجاوز وحده: الحكم الحالي في capstones لم يُمس
  assertEquals(t.capstones[0].status, 'submitted');
});

Deno.test('التصدير من القاعدة', async () => {
  const t = world({ members: [{ cohort_id: C, expert_id: E1, status: 'volunteered', created_at: new Date(NOW).toISOString() }],
    assignments: [{ id: U(1), participant_id: P(1), version_id: V(1), cohort_id: C, expert_id: E2, status: 'assigned', due_date: new Date(NOW - D).toISOString(), created_at: new Date(NOW - 8 * D).toISOString() }] });
  const ex: Row = await PA.adminPanelExport(A, { cohort_id: C });
  assertEquals([ex.rows[0].participant, ex.rows[0].expert, JSON.stringify(ex.rows).includes('@')], ['قائد 1', 'محكّم 2', false]);
  assert(t.audit_log.some((x) => x.action === 'panel.export'));
});
