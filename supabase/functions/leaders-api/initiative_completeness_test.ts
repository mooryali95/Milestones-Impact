// المحاور الثلاثة المنفصلة (قرار المالك 2026-12-09): الاكتمال (docCompleteness) و«مكتملة» (fullyComplete) وحالة البطاقة في «البطاقة»،
// و«أتمّ» و«نسبة الإكمال» عليهما، وإحصائيات مبادرات الجهة لمشرفها بإذن initiative_stats (مجمّعة، وكتم المتوسط دون MIN_COHORT)،
// ومرحلة سجل الجهة من initiativeStageKey، والنسخة النظيفة بصلاحية نسخة المالك
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const X = await import('./capstone.ts');
const C = await import('./coordinator.ts');
const { docCompleteness, fullyComplete, completenessAr } = await import('./doc-summary.js');
const { cardStateKey, initiativeStageLabel, stageCountRows } = await import('./capstone-stage.js');
const { docExportGuard } = await import('./export-plan.js');
const { coordPermissions, templateOf, COORD_TEMPLATES, MIN_COHORT } = await import('./logic.js');

const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ORG = U(990001);
const charter = (pid: string, status: string | null, title = 'مبادرة') => ({ participant_id: pid, status, answers: { title }, learning_models: { key: 'initiative-charter' } });
const embed = { embed: (t: string, row: any) => (t === 'model_submissions' ? row : null) };

Deno.test('docCompleteness: المطلوب وحده قبل فتح الختاميين، ومعهما متى فُتحا أو اعتُمدت، وبلا فحوص اتساق', () => {
  const req = [{ complete: true }, { complete: true }, { complete: false }];
  const deferred = [{ complete: false, closing: true, deferred: true }, { complete: false, closing: true, deferred: true }];
  const opt = [{ complete: false, optional: true }];
  assertEquals(docCompleteness([...req, ...deferred, ...opt]), { done: 2, total: 3, pct: 67, closing_left: 0 });
  // معتمدة: الختاميان في المقام ولو بقيا مقفلين بالتاريخ
  assertEquals(docCompleteness([...req, ...deferred], { status: 'approved' }), { done: 2, total: 5, pct: 40, closing_left: 2 });
  // مفتوحان (later بلا deferred): في المقام قبل الاعتماد
  const open = [{ complete: true, later: true }, { complete: false, later: true }];
  assertEquals(docCompleteness([{ complete: true }, ...open], { status: 'accepted' }), { done: 2, total: 3, pct: 67, closing_left: 1 });
  assertEquals(docCompleteness([]), { done: 0, total: 0, pct: 0, closing_left: 0 });
  assertEquals(completenessAr({ done: 8, total: 10, closing_left: 2 }), 'اكتمال وثيقتك 8 من 10 · بقي الفصلان الختاميان');
  assertEquals(completenessAr({ done: 3, total: 3, closing_left: 0 }), 'اكتمال وثيقتك 3 من 3');
});

Deno.test('fullyComplete: المعتمدة المكتملة وحدها، لا المقدَّمة ولا المعتمدة الناقصة', () => {
  assertEquals(fullyComplete('approved', { done: 5, total: 5 }), true);
  assertEquals(fullyComplete('approved', { done: 4, total: 5 }), false);
  assertEquals(fullyComplete('accepted', { done: 5, total: 5 }), false);
  assertEquals(fullyComplete('approved', null), false);
  assertEquals(fullyComplete('approved', { done: 0, total: 0 }), false);
});

Deno.test('حالة البطاقة من cardGate: مسودة، وبانتظار الاعتماد، ومعادة، ومعتمدة، والوسم والصفوف', () => {
  assertEquals([null, 'draft', 'returned', 'submitted', 'reviewed'].map(cardStateKey), ['draft', 'draft', 'returned', 'waiting', 'approved']);
  assertEquals(initiativeStageLabel('card', 'waiting'), 'البطاقة: بانتظار الاعتماد');
  assertEquals(initiativeStageLabel('submitted', 'waiting'), 'قيد المراجعة');
  const rows = stageCountRows({ card: 5, approved: 2 }, { draft: 3, approved: 2 });
  assertEquals(rows.find((r: any) => r.key === 'card'), { key: 'card', label: 'البطاقة', n: 5, sub: 'مسودة 3 · معتمدة 2' });
  assertEquals(rows.find((r: any) => r.key === 'approved')?.sub, '');
});

Deno.test('initiativeStatusFor: «أتمّ» المعتمدة المكتملة، و«نسبة الإكمال» الاكتمال، و«قُدّمت» والجاهزية حقلان منفصلان', async () => {
  installFake({
    capstones: [
      { participant_id: 'a', status: 'approved', readiness: 82, doc_options: {} },
      { participant_id: 'b', status: 'approved', readiness: 95, doc_options: {} },
      { participant_id: 's', status: 'submitted', readiness: 88, doc_options: {} },
    ],
    model_submissions: [charter('a', 'reviewed'), charter('c', 'submitted'), charter('d', 'reviewed')],
    participants: ['a', 'b', 's', 'c', 'd'].map((id) => ({ id })),
  }, embed);
  const built: string[] = [];
  const full = { done: 10, total: 10, pct: 100, closing_left: 0 }, part = { done: 8, total: 10, pct: 80, closing_left: 2 };
  X._readinessBuilder(async () => 70);
  X._completenessBuilder(async (p: any) => { built.push(p.id); return p.id === 'a' ? full : part; });
  try {
    const x = await X.initiativeStatusFor(['a', 'b', 's', 'c', 'd', 'n']);
    assertEquals([x.a.doc_done, x.a.completion, x.a.fully_complete, x.a.readiness, x.a.doc_submitted], [true, 100, true, 82, true]);
    // معتمدة بجاهزية 95 وختاميان ناقصان: لا «أتمّ»، ونسبة الإكمال 80 لا 95
    assertEquals([x.b.doc_done, x.b.completion, x.b.readiness], [false, 80, 95]);
    // مقدَّمة: «قُدّمت» نعم و«أتمّ» لا (كانت «أتمّ» تعني قُدّمت)
    assertEquals([x.s.doc_submitted, x.s.doc_done], [true, false]);
    // صاحب البطاقة بلا صف: مرحلة «البطاقة» بحالة بطاقته. وحالة البطاقة لكل من له بطاقة ولو بدأت وثيقته (المرحلة 3)،
    // و«حالة الوثيقة» لمن بدأت وثيقته حالة الوثيقة لا البطاقة؛ ومن لا بطاقة له بلا حالة بطاقة
    assertEquals([x.c.stage, x.c.card_state, x.d.card_state, x.a.card_state, x.b.card_state], ['card', 'waiting', 'approved', 'approved', null]);
    assertEquals([x.c.doc_stage, x.a.stage], ['البطاقة: بانتظار الاعتماد', 'approved']);
    assertEquals(x.n, { initiative: null, doc_stage: 'لم يبدأ', doc_done: false, completion: 0, stage: 'not_started', readiness: null, doc_submitted: false, completeness: null, fully_complete: false, card_state: null });
    assertEquals(built.sort(), ['a', 'b', 'c', 'd', 's']);
    // بلا بناء حي: الاكتمال للمعتمدة وحدها، وما سواها null
    built.length = 0;
    const y = await X.initiativeStatusFor(['a', 'b', 's', 'c'], { live: false });
    assertEquals(built.sort(), ['a', 'b']);
    assertEquals([y.s.completion, y.c.completion, y.a.doc_done], [null, null, true]);
    // completeness:false: لا بناء أصلًا
    built.length = 0;
    await X.initiativeStatusFor(['a', 'b'], { live: false, completeness: false });
    assertEquals(built, []);
  } finally { X._readinessBuilder(null); X._completenessBuilder(null); }
});

const statRow = (stage: string, extra: Record<string, unknown> = {}) => ({ initiative: 'x', doc_stage: 'x', doc_done: false, completion: null, stage, readiness: null, fully_complete: false, card_state: null, ...extra });

Deno.test('initiativeStatsOf: أعداد مجمّعة وحدها بالمراحل وتفصيل البطاقة، والمعتمدة والمكتملة، والنطاقات لمن لم يقدّم، وكتم المتوسط دون الحد', () => {
  const st: Record<string, any> = {
    p1: statRow('card', { card_state: 'draft', readiness: 40 }), p2: statRow('card', { card_state: 'approved', readiness: 60 }),
    p3: statRow('chapters', { readiness: 85 }), p4: statRow('approved', { fully_complete: true, readiness: 70 }), p5: statRow('approved', { readiness: 90 }),
    p6: statRow('not_started'),
  };
  const s: any = X.initiativeStatsOf(st, 6);
  assertEquals(s.total, 6);
  assertEquals(s.by_stage, { not_started: 1, card: 2, chapters: 1, submitted: 0, returned: 0, accepted: 0, sponsor: 0, approved: 2 });
  assertEquals(s.card_states, { draft: 1, waiting: 0, returned: 0, approved: 1 });
  assertEquals([s.approved, s.complete], [2, 1]);
  // قيد البناء ثلاثة دون الحد: النطاقات والمتوسط مكتومان معًا (نطاق بعدد صغير يكشف جاهزية فرد)
  assertEquals(s.ready_bands, null);
  assertEquals(s.avg_readiness, null);
  assertEquals(s.avg_suppressed, true);
  // لا أسماء ولا عناوين ولا محتوى ولا درجات في الحمولة
  assertEquals(Object.keys(s).sort(), ['approved', 'avg_readiness', 'avg_suppressed', 'by_stage', 'card_states', 'complete', 'min_cohort', 'ready_bands', 'total']);
  assert(!JSON.stringify(s).includes('x'));
  // من الحد فأكثر: المتوسط ظاهر
  const many = Object.fromEntries(Array.from({ length: MIN_COHORT }, (_, i) => [`q${i}`, statRow('chapters', { readiness: 50 + i * 10 })]));
  const m: any = X.initiativeStatsOf(many, MIN_COHORT);
  assertEquals(m.avg_readiness, 70);
  assertEquals(m.ready_bands, { lt50: 0, '50_79': 3, '80p': 2 });
  // النطاقات لمن قيد البناء وحده (البطاقة والفصول والمعادة): المعتمدة خارجها
  const mixed = { ...many, a1: statRow('approved', { readiness: 10 }) };
  assertEquals(X.initiativeStatsOf(mixed, MIN_COHORT + 1).ready_bands, { lt50: 0, '50_79': 3, '80p': 2 });
  assertEquals('avg_suppressed' in m, false);
});

Deno.test('orgInitiativeStats: مشاركو الجهة المعدودون وحدهم، والمرحلة من initiativeStageKey (البطاقة بلا صف)', async () => {
  installFake({
    participants: [
      { id: 'o1', organization_id: ORG, is_demo: false, is_test: false }, { id: 'o2', organization_id: ORG, is_demo: false, is_test: false }, { id: 'o3', organization_id: ORG, is_demo: false, is_test: false },
      { id: 'demo', organization_id: ORG, is_demo: true }, { id: 'other', organization_id: U(990009), is_demo: false, is_test: false },
    ],
    capstones: [{ participant_id: 'o1', status: 'approved', readiness: 90, doc_options: {} }, { participant_id: 'demo', status: 'approved', doc_options: {} }],
    model_submissions: [charter('o1', 'reviewed'), charter('o2', 'submitted')],
  }, embed);
  X._completenessBuilder(async () => ({ done: 4, total: 4, pct: 100, closing_left: 0 }));
  try {
    const s: any = await X.orgInitiativeStats(ORG);
    assertEquals(s.total, 3);
    assertEquals([s.by_stage.approved, s.by_stage.card, s.by_stage.not_started], [1, 1, 1]);
    assertEquals(s.card_states.waiting, 1);
    assertEquals([s.approved, s.complete], [1, 1]);
  } finally { X._completenessBuilder(null); }
});

Deno.test('orgList: مرحلة سجل الجهة من initiativeStageKey كقائمة الإدارة، وشارة «مكتملة»', async () => {
  installFake({
    participants: [{ id: 'g1', full_name: 'أ', organization_id: ORG, is_demo: false, is_test: false }, { id: 'g2', full_name: 'ب', organization_id: ORG, is_demo: false, is_test: false }],
    capstones: [{ participant_id: 'g2', status: 'approved', readiness: 90, doc_options: {} }],
    model_submissions: [charter('g1', 'submitted', 'بطاقة فقط'), charter('g2', 'reviewed', 'معتمدة')],
    tracking: [], capstone_updates: [],
  }, embed);
  X._completenessBuilder(async () => ({ done: 6, total: 6, pct: 100, closing_left: 0 }));
  try {
    const list: any[] = await X.orgList(ORG);
    const g1 = list.find((x) => x.participant_id === 'g1'), g2 = list.find((x) => x.participant_id === 'g2');
    // كان «مسودة» من capstoneStage، والإدارة تعدّها «البطاقة»
    assertEquals([g1.stage.key, g1.stage.label], ['card', 'البطاقة: بانتظار الاعتماد']);
    assertEquals([g2.stage.key, g2.stage.label, g2.stage.tone, g2.fully_complete], ['approved', 'معتمدة', 'ok', true]);
  } finally { X._completenessBuilder(null); }
});

Deno.test('orgList: عند من تقف المبادرة ومنذ متى، بحساب قائمة الإدارة نفسه (waitingFor وcardWaitingFor)', async () => {
  const ago = (d: number) => new Date(Date.now() - d * 86400000).toISOString();
  installFake({
    participants: [{ id: 'w1', full_name: 'أ', organization_id: ORG, is_demo: false, is_test: false }, { id: 'w2', full_name: 'ب', organization_id: ORG, is_demo: false, is_test: false }, { id: 'w3', full_name: 'ج', organization_id: ORG, is_demo: false, is_test: false }],
    capstones: [{ participant_id: 'w2', status: 'submitted', submitted_at: ago(30), readiness: 80, doc_options: {} }, { participant_id: 'w3', status: 'approved', readiness: 90, doc_options: {} }],
    model_submissions: [{ ...charter('w1', 'submitted', 'بطاقة'), submitted_at: ago(20) }, charter('w2', 'reviewed', 'مقدّمة'), charter('w3', 'reviewed', 'معتمدة')],
    tracking: [], capstone_updates: [], cohorts: [], cohort_members: [],
  }, embed);
  X._completenessBuilder(async () => ({ done: 6, total: 6, pct: 100, closing_left: 0 }));
  try {
    const list: any[] = await X.orgList(ORG);
    const by = Object.fromEntries(list.map((x) => [x.participant_id, x]));
    assertEquals([by.w1.waiting.party, by.w1.waiting.over], ['reviewer', true]);
    assertEquals([by.w2.waiting.party, by.w2.waited_days, by.w2.waiting.over], ['reviewer', 30, true]);
    assertEquals(by.w3.waiting, null);
    assert(!('name' in by.w2.waiting), 'الطرف دون اسم المراجع');
  } finally { X._completenessBuilder(null); }
});

Deno.test('إذن initiative_stats: مطفأ افتراضيًا، ومفعّل في قالب البرنامج، وغير المحفوظ لا يجعل الحساب مخصّصًا', () => {
  assertEquals(coordPermissions(null).initiative_stats, false);
  assertEquals(coordPermissions({ initiative_stats: 'yes' }).initiative_stats, false);
  assertEquals(coordPermissions({ initiative_stats: true }).initiative_stats, true);
  assertEquals((COORD_TEMPLATES as any).program.initiative_stats, true);
  assertEquals('initiative_stats' in (COORD_TEMPLATES as any).executive, false);
  // حساب برنامج قائم قبل الإذن (بلا المفتاح): يبقى «البرنامج»
  const { initiative_stats: _x, ...old } = (COORD_TEMPLATES as any).program;
  assertEquals(templateOf(old), 'program');
  assertEquals(templateOf({ ...(COORD_TEMPLATES as any).program }), 'program');
  assertEquals(templateOf({ ...(COORD_TEMPLATES as any).executive, initiative_stats: true }), 'custom');
});

Deno.test('initiativeStatsFor: بلا الإذن أو بحجب رؤية المبادرات لا شيء، ومعهما الإحصاء المجمّع', async () => {
  installFake({ participants: [{ id: 'z1', organization_id: ORG, is_demo: false, is_test: false }], capstones: [], model_submissions: [], cohorts: [] }, embed);
  assertEquals(await C.initiativeStatsFor({ organization_id: ORG, permissions: { list: true } }, { coord_initiatives: true }), null);
  assertEquals(await C.initiativeStatsFor({ organization_id: ORG, permissions: { initiative_stats: true } }, { coord_initiatives: false }), null);
  const s: any = await C.initiativeStatsFor({ organization_id: ORG, permissions: { initiative_stats: true, list: false } }, { coord_initiatives: true });
  assertEquals([s.total, s.by_stage.not_started], [1, 1]);
});

const ADMIN = { email: 'a@x.sa', role: 'admin', method: 'passkey' } as any;
Deno.test('منح إحصائيات المبادرات وسحبها سطر تدقيق مستقل، ولا يُبلَّغ المشارك', async () => {
  const CID = U(990050);
  const t: Record<string, any[]> = {
    organizations: [{ id: ORG, name: 'جهة' }],
    org_coordinators: [{ id: CID, organization_id: ORG, email: 'v@org.sa', full_name: 'م', status: 'active', permissions: { list: true }, template: null, created_at: '2026-01-01' }],
    audit_log: [], coordinator_sessions: [], participants: [], cohorts: [],
  };
  installFake(t);
  await C.adminSave(ADMIN, { organization_id: ORG, id: CID, email: 'v@org.sa', permissions: { list: true, initiative_stats: true }, send_invite: false });
  const grant = t.audit_log.filter((x) => x.action === 'coordinator.initiative_stats');
  assertEquals(grant.map((x) => x.after), [{ granted: true }]);
  await C.adminSave(ADMIN, { organization_id: ORG, id: CID, email: 'v@org.sa', permissions: { list: true }, send_invite: false });
  assertEquals(t.audit_log.filter((x) => x.action === 'coordinator.initiative_stats').map((x) => x.after), [{ granted: true }, { granted: false }]);
  // حفظ بلا تغيير في الإذن: لا سطر جديد
  await C.adminSave(ADMIN, { organization_id: ORG, id: CID, email: 'v@org.sa', permissions: { list: true }, send_invite: false });
  assertEquals(t.audit_log.filter((x) => x.action === 'coordinator.initiative_stats').length, 2);
  assertEquals(t.audit_log.some((x) => x.action === 'org.access-widened'), false);
});

Deno.test('النسخة النظيفة بالعلم القائم بصلاحية نسخة المالك: يرفضها الحارس للمدير القارئ، ويقبلها للكاتب والمالك، والمنسق بإذنه', () => {
  const viewer = { kind: 'admin', role: 'viewer', owner: false }, admin = { kind: 'admin', role: 'admin' }, owner = { kind: 'admin', role: 'viewer', owner: true };
  assertEquals(docExportGuard(viewer, { clean: true }), { error: 'forbidden', format: null });
  assertEquals(docExportGuard(viewer, { clean: true, format: 'preview' }).error, 'forbidden');
  assertEquals(docExportGuard(viewer, {}), { format: null });
  assertEquals(docExportGuard(admin, { clean: true }), { format: null });
  assertEquals(docExportGuard(owner, { clean: true }), { format: null });
  // المنسق: الحارس لا يحكمه، وإذن clean_download يُفحص قبله في coordDocExport
  assertEquals(docExportGuard({ kind: 'coordinator', orgId: ORG }, { clean: true }), { format: null });
});

Deno.test('adminDocExport: المدير القارئ يُرفض طلبه النظيف بلا format قبل أي سطر تدقيق', async () => {
  const P = U(990070);
  const t: Record<string, any[]> = { participants: [{ id: P, full_name: 'ق', organization_id: ORG }], capstones: [{ participant_id: P, status: 'approved' }], audit_log: [] };
  installFake(t);
  const viewer = { email: 'r@x.sa', role: 'viewer', method: 'passkey' } as any;
  const e: any = await assertRejects(() => X.adminDocExport(viewer, { participant_id: P, clean: true }));
  assertEquals([e.status, e.code], [403, 'export_forbidden']);
  assertEquals(t.audit_log.filter((x) => x.action === 'admin.docExport').length, 0);
});

Deno.test('الإدارة تفتح أو تحمّل وثيقة مشارك لم يُعتمد مساره: الرفض بصيغة المدير لا بصيغة المشارك', async () => {
  const P = U(990071);
  installFake({ participants: [{ id: P, full_name: 'ق', organization_id: ORG }], capstones: [], audit_log: [] });
  const admin = { email: 'a@x.sa', role: 'admin', method: 'passkey' } as any;
  for (const run of [() => X.adminDocExport(admin, { participant_id: P }), () => X.adminGet({ participant_id: P }, admin)]) {
    const e: any = await assertRejects(run);
    assertEquals([e.message, e.status, e.code], [X.ADMIN_DOC_LOCKED_AR, 403, 'locked']);
  }
  assert(!X.ADMIN_DOC_LOCKED_AR.includes('مبادرتك'));
});
