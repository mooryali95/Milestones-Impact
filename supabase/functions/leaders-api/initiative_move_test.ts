// من أنهى برنامجًا وله مبادرة ثم نُقل إلى برنامج آخر (المرحلة 1، اعتماد المالك 2026-12-23): لا نقل بلا اختيار لمبادرته، والجديدة تؤرشف
// السابقة كاملة بعد نجاح النقل، فتبقى في ملفه وأثر جهته وصفحته العامة. بقاعدة في الذاكرة (_fake_db.ts)
import './_test_env.ts';
import { assert, assertEquals, assertRejects, assertStringIncludes } from 'jsr:@std/assert@1.0.19';
import { type FakeOpts, installFake } from './_fake_db.ts';
const G = await import('./programs.ts');
const I = await import('./initiative-archive.ts');
const T = await import('./tracking.ts');
const PP = await import('./public-profile.ts');
const C = await import('./capstone.ts');
const AD = await import('./admin.ts');
const { Fail } = await import('./core.ts');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const DONE = U(1), MID = U(2), A = U(11), B = U(12), CA = U(21), CB = U(22), CA2 = U(23), CH = U(31), AGREE = U(32), ORG = U(41);
const admin = { email: 'admin@example.sa', role: 'admin' } as any;
const snapshot = { meta: { initiative: 'مكتب المشاريع' }, benefits: [], plan: [] };
// ما يستخرجه PostgREST من الأرشيف (archived->...) وما يضمّنه معه
const embed: FakeOpts['embed'] = (table, r, t) => {
  if (table === 'capstone_resets') {
    const c = r.archived;
    return { context: c.context, capstone: c.capstone, updates: c.capstone_updates, versions: c.capstone_versions, 'archived->capstone_versions': c.capstone_versions || [], 'archived->context': c.context || {}, 'archived->capstone': c.capstone || {}, 'archived->capstone->snapshot->issued': c.capstone?.snapshot?.issued || {}, participants: t.participants.find((p) => p.id === r.participant_id) };
  }
  if (table === 'capstones') return { participants: t.participants.find((p) => p.id === r.participant_id) };
  return null;
};
const transfer = (log: string[] = []): FakeOpts['rpc'] => (name, args, t) => {
  if (name !== 'transfer_participant') return null;
  log.push(`move:${args.p_participant}`);
  for (const e of t.enrollments) if (e.participant_id === args.p_participant) e.status = 'withdrawn';
  t.enrollments.push({ id: `n-${args.p_participant}`, participant_id: args.p_participant, cohort_id: args.p_cohort, status: 'active', created_at: '2026-12-20T00:00:00Z' });
  return { data: {}, error: null };
};
function world(opts: FakeOpts = {}) {
  const t: Record<string, Row[]> = {
    programs: [{ id: A, name: 'برنامج أ', is_default: true }, { id: B, name: 'برنامج ب', is_default: false }],
    cohorts: [{ id: CA, name: 'دفعة الربيع', program_id: A }, { id: CB, name: 'دفعة الخريف', program_id: B }, { id: CA2, name: 'دفعة الصيف', program_id: A }],
    participants: [DONE, MID].map((id) => ({ id, full_name: 'سارة', organization_id: ORG, organization_name: 'هيئة', is_demo: false, status: 'completed' })),
    enrollments: [DONE, MID].map((id) => ({ id: `e-${id}`, participant_id: id, cohort_id: CA, status: 'active', created_at: '2026-02-01T00:00:00Z' })),
    participant_requirements: [DONE, MID].map((id) => ({ participant_id: id, requirement_id: U(50), status: 'done' })),
    final_evaluations: [{ participant_id: DONE, program_id: A, status: 'approved', decision: 'pass', score: 88, decided_at: '2026-06-01T00:00:00Z' }],
    learning_models: [{ id: CH, key: 'initiative-charter', capstone_sort: null }, { id: AGREE, key: 'learning-agreement', capstone_sort: null }],
    model_submissions: [DONE, MID].flatMap((id) => [{ id: `s-${id}`, participant_id: id, model_id: CH, answers: { title: 'مكتب المشاريع' } }, { id: `g-${id}`, participant_id: id, model_id: AGREE, answers: {} }]),
    capstones: [{ participant_id: DONE, status: 'approved', approved_at: '2026-05-20T00:00:00Z', score: 91, snapshot }, { participant_id: MID, status: 'draft', snapshot: null }],
    capstone_updates: [{ id: 'u1', participant_id: DONE, period: '2026-07', checkpoint: 'd90', verify_status: 'confirmed', verify_at: '2026-08-20T00:00:00Z', milestones: {}, benefits: {} }],
    capstone_versions: [{ id: 'v1', participant_id: DONE, version: 1 }], capstone_shares: [], capstone_share_notes: [], capstone_assessments: [], capstone_change_requests: [], card_reopen_requests: [],
    capstone_resets: [], audit_log: [], participant_notifications: [], participant_due_extensions: [], certificates: [], erasure_requests: [], organizations: [{ id: ORG, name: 'هيئة' }],
  };
  installFake(t, { embed, rpc: transfer(), ...opts });
  return t;
}
const active = (t: Record<string, Row[]>, id: string) => t.enrollments.find((e) => e.participant_id === id && e.status === 'active')?.cohort_id;
const move = (ids: string[], over: Row = {}, cohort = CB) => G.cohortEnroll(admin, { cohort_id: cohort, participant_ids: ids, ...over }) as Promise<any>;

Deno.test('بلا اختيار لا يُنقل أحد: الرد يسمي من أنهى ومن يفقد رحلته، والتأكيد القديم وحده لا يكفي', async () => {
  for (const over of [{}, { confirm_move: true }, { confirm_move: true, initiative: 'other' }]) {
    const t = world();
    const e: any = await assertRejects(() => move([DONE, MID], over), Fail);
    assertEquals([e.status, e.code, e.extra.finished, e.extra.affected], [409, 'confirm_move', 1, 1]);
    assert(e.message.includes('اعتُمد تقييمه الختامي في برنامجه السابق'));
    assertEquals([active(t, DONE), active(t, MID), t.capstone_resets.length, t.capstones.length], [CA, CA, 0, 2]);
  }
});

Deno.test('مبادرة جديدة: الأرشيف كامل ببرنامجه ودفعته بعد النقل، ومن لم ينه برنامجه تبقى وثيقته معه', async () => {
  const t = world();
  const r = await move([DONE, MID], { confirm_move: true, initiative: 'new' });
  assertEquals([r.enrolled, r.initiatives_archived, r.warning], [2, 1, undefined]);
  assertEquals([active(t, DONE), active(t, MID)], [CB, CB]);
  const [row] = t.capstone_resets;
  assertEquals([row.participant_id, row.reset_by, row.archived.capstone.status, row.archived.submissions.length, row.archived.capstone_updates.length, row.archived.capstone_versions.length], [DONE, admin.email, 'approved', 1, 1, 1]);
  assertEquals(row.archived.context, { reason: 'new_program', program_id: A, program_name: 'برنامج أ', cohort_id: CA, cohort_name: 'دفعة الربيع', organization_id: ORG, to_cohort_id: CB, to_program_id: B, final: { decision: 'pass', score: 88, decided_at: '2026-06-01T00:00:00Z' } });
  assertEquals(t.capstones.map((c) => c.participant_id), [MID]);
  // اتفاق التعلم باقٍ له، وتسليمات من لم ينه برنامجه كلها
  assertEquals(t.model_submissions.map((s) => s.id).sort(), [`g-${DONE}`, `g-${MID}`, `s-${MID}`].sort());
  assertEquals(t.audit_log.filter((x) => x.action === 'capstone.archive').map((x) => x.entity_id), [DONE]);
});

Deno.test('الوثيقة نفسها: ينتقل ولا يُؤرشف شيء ولا يُحذف', async () => {
  const t = world();
  const r = await move([DONE], { confirm_move: true, initiative: 'keep' });
  assertEquals([r.enrolled, active(t, DONE), t.capstone_resets.length, t.capstones.length, t.capstone_updates.length], [1, CB, 0, 2, 1]);
});

Deno.test('لا يُسأل عن المبادرة: دفعة على البرنامج نفسه، ومن مُدّد له، ومن لا مبادرة له', async () => {
  world();
  // أتم البرنامج نفسه من قبل: يُنبَّه المدير قبل النقل، ولا يُسأل عن مبادرته
  const ask = await assertRejects(() => move([DONE], {}, CA2), Fail);
  assertEquals([ask.code, ask.extra?.repeat, ask.extra?.finished], ['confirm_move', 1, undefined]);
  assertStringIncludes(ask.message, 'أتمّ هذا البرنامج من قبل');
  assertEquals((await move([DONE], { confirm_move: true }, CA2)).enrolled, 1);
  const ext = world();
  ext.final_evaluations[0].decision = 'extend';
  assertEquals((await move([DONE], { confirm_move: true })).enrolled, 1);
  assertEquals(ext.capstones.length, 2);
  const bare = world();
  bare.capstones = []; bare.model_submissions = bare.model_submissions.filter((s) => s.model_id === AGREE);
  assertEquals((await move([DONE], { confirm_move: true })).enrolled, 1);
});

Deno.test('تعذّر الأرشفة بعد النقل: لا يُحذف شيء، ويُبلَّغ المدير والتشغيل، والنقل قائم', async () => {
  const t = world({ fail: (table, op) => (table === 'capstone_resets' && op.kind === 'insert' ? { code: '57014', message: 'timeout' } : null) });
  const r = await move([DONE], { confirm_move: true, initiative: 'new' });
  assertEquals([r.success, r.initiatives_failed, active(t, DONE)], [true, [DONE], CB]);
  assert(r.warning.includes('لم تكتمل أرشفة'));
  assertEquals([t.capstones.length, t.model_submissions.length, t.capstone_updates.length], [2, 4, 1]);
  assertEquals(t.audit_log.filter((x) => x.action === 'system.alert').length, 1);
});

Deno.test('تعذّر النقل: لا أرشيف ولا حذف', async () => {
  const t = world({ rpc: (name) => (name === 'transfer_participant' ? { data: null, error: { code: '40001', message: 'conflict' } } : null) });
  await assertRejects(() => move([DONE], { confirm_move: true, initiative: 'new' }));
  assertEquals([t.capstone_resets.length, t.capstones.length], [0, 2]);
});

Deno.test('قبل دالة النقل الذري: الأرشفة بعد خطوات النقل المتتابعة أيضًا', async () => {
  const t = world({ rpc: undefined });
  t.cohort_group_members = []; t.cohort_roles = []; t.cohort_placements = [];
  const r = await move([DONE], { confirm_move: true, initiative: 'new' });
  assertEquals([r.initiatives_archived, active(t, DONE), t.capstone_resets.length], [1, CB, 1]);
});

Deno.test('المبادرة السابقة المعتمدة تبقى: في ملفه، وأثر جهته بتحديثاتها، وصفحته العامة', async () => {
  const t = world();
  await move([DONE], { confirm_move: true, initiative: 'new' });
  assertEquals((await I.previousInitiatives(DONE)).map((x) => [x.title, x.program, x.cohort, x.status, x.approved_at, x.score]), [['مكتب المشاريع', 'برنامج أ', 'دفعة الربيع', 'approved', '2026-05-20T00:00:00Z', 91]]);
  const out: any = await T.adminOutcomes({ organization_id: ORG });
  assertEquals([out.totals.approved, out.totals.reporting, out.initiatives[0].initiative, !!out.initiatives[0].archive_id], [1, 1, 'مكتب المشاريع', true]);
  // حال المبادرة الجارية لكل مشارك لا تأخذ السابقة مكانها
  assertEquals((await T.orgOutcomes(ORG)).by, {});
  t.public_profiles = [{ participant_id: DONE, slug: 'abcdefgh12345678', enabled: true, fields: { initiative: true, impact: true } }];
  const page: any = await PP.get({ slug: 'abcdefgh12345678' }, { ip: null });
  assertEquals([page.found, page.profile.initiative, page.profile.impact.length], [true, 'مكتب المشاريع', 1]);
});

Deno.test('تصفير الإدارة ليس مبادرة سابقة: لا في الملف ولا في الأثر', async () => {
  const t = world();
  await I.archiveInitiative(DONE, admin.email);
  assertEquals([t.capstone_resets.length, t.capstone_resets[0].archived.context], [1, undefined]);
  assertEquals(await I.previousInitiatives(DONE), []);
  assertEquals((await T.adminOutcomes({}) as any).totals.approved, 0);
});

Deno.test('بصمة وثيقة البرنامج السابق المطبوعة تبقى قابلة للتحقق بعد أرشفتها، وبصمة مجهولة لا تُعرف', async () => {
  const t = world();
  const fp = 'AAAA-BBBB-CCCC-DDDD';
  t.capstones[0].snapshot = { ...snapshot, issued: { fingerprint: fp } };
  await move([DONE], { confirm_move: true, initiative: 'new' });
  assertEquals(t.capstones.map((c) => c.participant_id), [MID]);
  assertEquals((await C.verifyDoc({ fingerprint: fp }, { ip: null, ua: null }) as any).found, true);
  assertEquals((await C.verifyDoc({ fingerprint: '1111-2222-3333-4444' }, { ip: null, ua: null }) as any).found, false);
});

Deno.test('نسخة معتمدة سابقة من وثيقة مؤرشفة: «مسجلة وصدر بعدها تحديث» كما كانت قبل الأرشفة، بلا محتوى', async () => {
  const t = world();
  const v = (version: number, fingerprint: string, over: Row = {}) => ({ id: `v${version}`, participant_id: DONE, version, kind: 'update', outcome: null, fingerprint, created_at: `2026-05-2${version}T00:00:00Z`, ...over });
  t.capstone_versions = [v(2, 'AAAA-0000-0000-0001', { kind: 'approve' }), v(3, 'AAAA-0000-0000-0002', { outcome: 'returned' }), v(4, 'AAAA-0000-0000-0003')];
  await move([DONE], { confirm_move: true, initiative: 'new' });
  const check = async (fingerprint: string) => await C.verifyDoc({ fingerprint }, { ip: null, ua: null }) as any;
  const r = await check('AAAA-0000-0000-0001');
  assertEquals([r.found, r.registered, JSON.stringify(r).includes('مكتب المشاريع')], [true, true, false]);
  // المعادة لم تصدر، والأخيرة ليست سابقة
  for (const fp of ['AAAA-0000-0000-0002', 'AAAA-0000-0000-0003']) assertEquals((await check(fp)).found, false);
});

Deno.test('من أنهى برنامجه تعود حالته «في البرنامج» بنقله، له مبادرة أو لا، وغيره لا تُمس حالته', async () => {
  for (const [over, rpc] of [[{ initiative: 'new' }, transfer()], [{ initiative: 'keep' }, undefined]] as [Row, FakeOpts['rpc']][]) {
    const t = world({ rpc });
    t.cohort_group_members = []; t.cohort_roles = []; t.cohort_placements = [];
    await move([DONE, MID], { confirm_move: true, ...over });
    assertEquals(t.participants.map((p) => p.status), ['enrolled', 'completed']);
    assertEquals(t.audit_log.filter((x) => x.action === 'participant.status').map((x) => x.entity_id), [DONE]);
  }
  const bare = world();
  bare.capstones = []; bare.model_submissions = [];
  await move([DONE], { confirm_move: true });
  assertEquals(bare.participants[0].status, 'enrolled');
  // دفعة على البرنامج نفسه: ما زال قد أنهاه. والموقوف يبقى موقوفًا
  const same = world();
  await move([DONE], { confirm_move: true }, CA2);
  assertEquals(same.participants[0].status, 'completed');
  const held = world();
  held.participants[0].status = 'suspended';
  await move([DONE], { confirm_move: true, initiative: 'new' });
  assertEquals(held.participants[0].status, 'suspended');
});

Deno.test('تعذّرت الأرشفة عند النقل ثم صُفّرت المبادرة من الملف: تُحفظ مبادرة سابقة بسياقها، والتصفير بعدها نسخة استرجاع', async () => {
  let down = true;
  const t = world({ fail: (table, op) => (down && table === 'capstone_resets' && op.kind === 'insert' ? { code: '57014', message: 'timeout' } : null) });
  await move([DONE], { confirm_move: true, initiative: 'new' });
  down = false;
  const reset = () => AD.resetInitiative(admin, { participant_id: DONE, confirm_name: 'سارة' }) as Promise<any>;
  await reset();
  const [x] = await I.previousInitiatives(DONE);
  assertEquals([x.title, x.program, x.cohort, x.status], ['مكتب المشاريع', 'برنامج أ', 'دفعة الربيع', 'approved']);
  t.capstones.push({ participant_id: DONE, status: 'draft', snapshot: null });
  await reset();
  assertEquals([t.capstone_resets.length, t.capstone_resets[1].archived.context], [2, undefined]);
  // ومن لم ينتقل: التصفير كما كان
  const stay = world();
  await reset();
  assertEquals(stay.capstone_resets[0].archived.context, undefined);
});

Deno.test('ختامي البرنامج السابق المعتمد لا يجمّد حقوق المبادرة الجديدة: إعادة التقديم والتظلم متاحان، ومع «الوثيقة نفسها» يبقى مجمّدًا', async () => {
  const soon = new Date(Date.now() - 864e5).toISOString();
  const fresh = { status: 'accepted', sponsor_status: null, score: 40, reviewed_at: soon, doc_options: {}, snapshot: null };
  const setup = async (initiative: string, over: FakeOpts = {}) => {
    const t = world(over);
    t.cohorts.find((c) => c.id === CB)!.delivery = { pass: { formula: 2 } };
    t.capstones = t.capstones.filter((c) => c.participant_id === DONE);
    await move([DONE], { confirm_move: true, initiative });
    t.capstones = [{ participant_id: DONE, ...structuredClone(fresh) }];
    return t;
  };
  // get(p) بعد الكتابة يبني الصفحة كلها، وليس محل الاختبار: الحكم بما كُتب
  const act = (t: Record<string, Row[]>, run: (p: Row) => Promise<unknown>) => run(t.participants[0]).then(() => null, (e) => e?.code || null);
  let t = await setup('new');
  await act(t, C.resubmit);
  assertEquals(t.capstones[0].status, 'returned');
  t = await setup('new');
  await act(t, (p) => C.appeal(p, { reason: 'أرى أن درجة فصل المنافع لا تعكس الأدلة المرفقة في الوثيقة' }));
  assertEquals(t.capstones[0].doc_options.review.appeal.status, 'open');
  assertEquals(((await C.adminApprovePending(admin, { dry: true })) as any).held, 1);
  t = await setup('keep');
  await act(t, C.resubmit);
  assertEquals(t.capstones[0].status, 'accepted');
  // ختامي البرنامج الجديد نفسه يجمّدها
  t = await setup('new');
  t.final_evaluations.push({ participant_id: DONE, program_id: B, status: 'pending', decision: 'pass' });
  await act(t, C.resubmit);
  assertEquals(t.capstones[0].status, 'accepted');
  // تعذّر قراءة الأرشيف: مجمّدة عند الشك
  let down = false;
  t = await setup('new', { fail: (table) => (down && table === 'capstone_resets' ? { code: '57014', message: 'timeout' } : null) });
  down = true;
  await act(t, C.resubmit);
  assertEquals(t.capstones[0].status, 'accepted');
});

Deno.test('مبادرة سابقة لحساب دُمج: صفها للحساب الباقي لا للمدموج المحفوظ داخل الأرشيف', async () => {
  const t = world();
  await move([DONE], { confirm_move: true, initiative: 'new' });
  t.capstone_resets[0].participant_id = MID;
  assertEquals((await T.adminOutcomes({}) as any).initiatives.map((x: any) => x.participant_id), [MID]);
});

// تصور ربط الدفعة بالجهة، 2ج: جهته يوم اعتُمد ختاميه، ولو رُبط بالجديدة قبل نقله إلى دفعتها
Deno.test('مبادرة أُنجزت في جهة ثم رُبط بأخرى ثم أُرشفت: تبقى باسم الأولى، ولا تظهر للجديدة في بوابتها ولا في أثرها عند الإدارة', async () => {
  const t = world();
  const NEW = U(42);
  t.participants.find((p) => p.id === DONE)!.organization_id = NEW;
  t.audit_log.push({ action: 'participant.org', entity: 'participants', entity_id: DONE, before: { org: ORG }, after: { org: NEW }, created_at: '2026-07-01T00:00:00Z' });
  await move([DONE], { confirm_move: true, initiative: 'new' });
  assertEquals(t.capstone_resets[0].archived.context.organization_id, ORG);
  const admin_: any = await T.adminOutcomes({ organization_id: NEW });
  assertEquals([(await T.orgPrevious(NEW)).length, (await T.orgOutcomes(NEW)).totals.approved, admin_.totals.approved], [0, 0, 0]);
  assertEquals(((await T.adminOutcomes({})) as any).totals.approved, 1);
});

Deno.test('من أتم البرنامج نفسه: يُنبَّه المدير بعدده قبل النقل، والمُمدَّد ومن هو في الدفعة نفسها لا يُحسبان', async () => {
  const t = world();
  const ask = await assertRejects(() => move([DONE, MID], {}, CA2), Fail);
  assertEquals([ask.code, ask.status, ask.extra?.repeat], ['confirm_move', 409, 1]);
  assertEquals(active(t, DONE), CA);
  const ext = world();
  ext.final_evaluations[0].decision = 'extend';
  const none = await move([DONE], {}, CA2).catch((e) => e);
  assertEquals(none.extra?.repeat ?? 0, 0);
  // إعادة حفظ الدفعة نفسها لمن أتمها وهو فيها لا تسأل
  world();
  assertEquals((await move([DONE], {}, CA).catch((e) => e)).extra?.repeat ?? 0, 0);
});
