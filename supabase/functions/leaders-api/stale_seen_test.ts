// نسخة تغيّرت بعد القراءة لا تُعتمد: كل قرار يقبل seen اختياريًا. القديم 409 stale_seen بلا كتابة ولا بريد، والحالي يمر، وغيابه كما كان.
// ومعه «لماذا أُعيد من قبل» (past_returns) في قراءات الإدارة الثلاث
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake, resendCalls, withNet } from './_fake_db.ts';
const { CONFIG, Fail, publicDb } = await import('./core.ts');
const A = await import('./admin.ts');
const X = await import('./capstone.ts');
const F = await import('./final.ts');
const FL = await import('./file.ts');
const Q = await import('./queue-guard.ts');
const { RUBRIC } = await import('./capstone.js');
const { resetSettingsCache } = await import('./settings.ts');
const { resetFallbackCache } = await import('./fallback-advisor.ts');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(991001), C = U(991010), PR = U(991030), R1 = U(991040), R2 = U(991041), M1 = U(991050), M2 = U(991051), S1 = U(991060), S2 = U(991061), V1 = U(991070), V2 = U(991071);
const DAY = 864e5;
const iso = (ms: number) => new Date(Date.now() + ms).toISOString();
const OLD = '2026-12-01T00:00:00.000Z', NOW = '2026-12-05T00:00:00.000Z', LATER = '2026-12-06T00:00:00.000Z';
const ALL = (n: number) => Object.fromEntries(RUBRIC.map((r: Row) => [r.key, n]));
const BOSS = { id: 'adm1', email: 'boss@example.sa', role: 'admin', method: 'passkey' } as any;
const WHY = 'راجعنا الأدلة والدرجة تعكسها بوضوح';
const CARD = { id: M2, key: 'initiative-charter', title_ar: 'بطاقة المبادرة' }, MODEL = { id: M1, key: 'swot-x', title_ar: 'نموذج' };

// race: كتابة «الآخر» على الصف قبل كتابتنا عليه مباشرة
type Race = { table: string; write: (r: Row) => void };
type Opts = { cap?: Row; tables?: Record<string, Row[]>; race?: Race; down?: string };
async function run(o: Opts, fn: (t: Record<string, Row[]>, w: { table: string; kind: string }[], mails: () => number) => Promise<void>) {
  const person = { id: P, full_name: 'قائد التجربة', email: 'leader@example.sa', is_demo: false, is_test: false, status: 'active', organization_id: null };
  const t: Record<string, Row[]> = {
    participants: [person],
    capstones: [{ id: P, participant_id: P, status: 'submitted', revisions: 0, submitted_at: NOW, reviewed_at: null, score: null, sponsor_status: null, doc_options: {}, ...(o.cap || {}) }],
    cohorts: [{ id: C, name: 'الدفعة', is_default: false, organization_id: null, starts_on: '2026-01-01', ends_on: null, advisor_expert_id: null, program_id: PR }],
    enrollments: [{ participant_id: P, cohort_id: C, status: 'active', created_at: iso(-90 * DAY) }],
    programs: [{ id: PR, name: 'البرنامج', is_default: true, capstone_settings: { second_opinion: true, doc_threshold: 60 }, final_eval: null }],
    placements: ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: P, dimension, level: 'intermediate', approved_at: iso(-80 * DAY) })),
    model_submissions: [{ id: S1, participant_id: P, model_id: M1, status: 'submitted', submitted_at: OLD, updated_at: NOW, answers: {}, learning_models: MODEL }, { id: S2, participant_id: P, model_id: M2, status: 'submitted', submitted_at: OLD, updated_at: NOW, answers: {}, learning_models: CARD }],
    participant_requirements: [R1, R2].map((id) => ({ participant_id: P, requirement_id: id, status: 'submitted', evidence_path: `${P}/evidence/a.pdf`, note: 'نسختي الأولى', answers: { file: { name: 'a.pdf' } }, submitted_at: NOW, completed_at: null,
      participants: { full_name: person.full_name, email: person.email, is_demo: false, is_test: false, organization_id: null }, stage_requirements: { code: 'R', title_ar: 'بند', stage_key: 's', kind: 'upload', program_id: PR } })),
    stage_requirements: [R1, R2].map((id) => ({ id, title_ar: 'بند', kind: 'upload', program_id: PR })),
    final_evaluations: [{ participant_id: P, program_id: PR, adjust: {}, score: 75, decision: 'pass', status: 'pending', votes: [], submitted_by: 'e1@example.sa', submitted_at: NOW, updated_at: LATER,
      snapshot: { decision: 'pass', score: 75, config_version: 1, large_adjust: false } }],
    admin_users: [{ id: 'adm1', email: BOSS.email, name: 'مدير المراجعة', role_id: 'admin', is_active: true }], admin_roles: [],
    audit_log: [], mail_events: [], mail_queue: [], participant_emails: [], points_ledger: [], capstone_versions: [], capstone_assessments: [], capstone_second_opinions: [], experts: [], certificates: [], certificate_decision_log: [],
    learning_models: [], app_settings: [], cohort_groups: [], cohort_group_members: [], participant_notifications: [], ...(o.tables || {}),
  };
  let raced = false;
  const fake = installFake(t, {
    embed: (x, r, all) => (x === 'capstones' ? { participants: all.participants.find((p) => p.id === r.participant_id) || null } : null),
    fail: (x, op) => {
      if (o.down === x && op.kind === 'select') return { message: 'down' };
      if (o.race && !raced && x === o.race.table && op.kind === 'update') { raced = true; t[x].forEach(o.race.write); }
      return null;
    },
  });
  const pub = (publicDb as any).from, key = CONFIG.resendKey, err = console.error, warn = console.warn;
  const { db } = await import('./core.ts');
  (publicDb as any).from = (db as any).from;
  Object.assign(CONFIG, { resendKey: 're_test' });
  resetSettingsCache(); resetFallbackCache?.();
  console.error = () => {}; console.warn = () => {};
  try { await withNet(async (calls) => { await fn(t, fake.writes as any, () => resendCalls(calls).length); await settle(); }); }
  finally { console.error = err; console.warn = warn; (publicDb as any).from = pub; Object.assign(CONFIG, { resendKey: key }); fake.restore?.(); }
}
// بريد القرار في الخلفية، فيُترك له زمن يسير
const settle = () => new Promise((r) => setTimeout(r, 40));

// قرار برمز قديم: الخطأ الواحد، ولا كتابة ناجحة ولا سطر تدقيق ولا بريد
async function stale(o: Opts, act: () => Promise<unknown>, table: string) {
  await run(o, async (t, writes, mails) => {
    const before = structuredClone(t[table]);
    const e = await assertRejects(act, Fail) as any;
    assertEquals([e.status, e.code, e.message], [409, 'stale_seen', Q.STALE_SEEN_AR]);
    await settle();
    if (!o.race) { assertEquals(writes.length, 0); assertEquals(t[table], before); }
    assertEquals([t.audit_log.length, t.capstone_assessments.length, mails()], [0, 0, 0]);
  });
}

const review = (b: Row) => X.adminReview(BOSS, { participant_id: P, decision: 'return', note: 'حسّن الفصل الثالث', ...b });
const ACCEPT = { decision: 'accept', scores: ALL(3), notes: {} };
Deno.test('وثيقة المبادرة: الإعادة والقبول برمز قديم يُردان، وما أُرسل من جديد قبل الكتابة كذلك', async () => {
  await stale({}, () => review({ seen: OLD }), 'capstones');
  await stale({}, () => review({ ...ACCEPT, seen: OLD }), 'capstones');
  const race = { table: 'capstones', write: (r: Row) => { r.submitted_at = LATER; } };
  for (const b of [{ seen: NOW }, { ...ACCEPT, seen: NOW }]) await stale({ race }, () => review(b), 'capstones');
});
Deno.test('وثيقة المبادرة: الرمز الحالي يمر، وبلا رمز كما كان ولو أُرسلت من جديد، والرد بهوية من قرّر', async () => {
  for (const b of [{ seen: NOW }, {}]) await run({}, async (t, _w, mails) => {
    const r: any = await review(b);
    assertEquals([t.capstones[0].status, t.capstones[0].review_note], ['returned', 'حسّن الفصل الثالث']);
    await settle();
    assert(mails() >= 1, 'بريد الإعادة يصل');
    assertEquals(r.past_returns.map((x: Row) => [x.by, x.reason]), [['مدير المراجعة', 'حسّن الفصل الثالث']]);
  });
  await run({ race: { table: 'capstones', write: (r) => { r.submitted_at = LATER; } } }, async (t) => { await review({}); assertEquals(t.capstones[0].status, 'returned'); });
  // بعد القبول: من أعطى الدرجة يرى أنه صاحبها في الرد نفسه
  await run({ cap: { doc_options: { review: { appeal: { status: 'open', reason: 'سبب', at: OLD } } } } }, async (t) => {
    const r: any = await review({ ...ACCEPT, seen: NOW });
    assertEquals([t.capstones[0].status, r.grade_same], ['approved', { state: 'alone', part: 'grade' }]);
  });
});

const graded = (review: Row) => ({ status: 'accepted', score: 75, scores: ALL(3), notes: {}, reviewed_at: iso(-DAY), reviewed_by: 'scorer@example.sa', doc_options: { review } });
const AP = { appeal: { status: 'open', reason: 'سبب التظلم', at: OLD } }, SEC = { second: { status: 'pending', triggers: ['borderline'], at: OLD } };
const noFinal = { final_evaluations: [] as Row[] };
const gradeSeen = async () => (await X.adminGet({ participant_id: P }, BOSS) as any).grade_seen as string;
const appeal = (b: Row = {}) => X.adminAppeal(BOSS, { participant_id: P, decision: 'uphold', note: WHY, ...b });
const second = (b: Row = {}) => X.adminSecondDecide(BOSS, { participant_id: P, decision: 'keep', note: WHY, ...b });
Deno.test('التظلّم والرأي الثاني: رمز الدرجة من القراءة، وتغيّرها بعدها يُرد، والحالي وغيابه يمران', async () => {
  for (const [rev, act, done] of [[AP, appeal, (r: Row) => r.appeal.status === 'upheld'], [SEC, second, (r: Row) => r.second.status === 'decided']] as const) {
    await stale({ tables: noFinal, cap: graded(rev) }, () => act({ seen: 'x' }), 'capstones');
    await run({ tables: noFinal, cap: graded(rev) }, async (t, writes, mails) => {
      const seen = await gradeSeen();
      assert(/^[0-9a-f]{32}$/.test(seen));
      t.capstones[0].score = 80; writes.length = 0;
      const e = await assertRejects(() => act({ seen }), Fail) as any;
      assertEquals([e.code, writes.length, mails()], ['stale_seen', 0, 0]);
      t.capstones[0].score = 75;
      await act({ seen });
      assert(done(t.capstones[0].doc_options.review));
    });
    await run({ tables: noFinal, cap: graded(rev) }, async (t) => { await act(); assert(done(t.capstones[0].doc_options.review)); });
    // الدرجة تغيّرت بين قراءتنا وكتابتنا: الشرط في الكتابة، ثم تُقرأ من جديد فتُرد
    await run({ tables: noFinal, cap: graded(rev), race: { table: 'capstones', write: (r) => { r.score = 80; } } }, async (t, _w, mails) => {
      const e = await assertRejects(async () => act({ seen: await gradeSeen() }), Fail) as any;
      assertEquals([e.code, done(t.capstones[0].doc_options.review), t.audit_log.length, mails()], ['stale_seen', false, 0, 0]);
    });
  }
  // تظلّم فُتح بعد قراءة الرأي الثاني: قراره يحسم التظلّم معه، فلا يمر بما قُرئ قبله
  await run({ tables: noFinal, cap: graded(SEC) }, async (t) => {
    const seen = await gradeSeen();
    Object.assign(t.capstones[0].doc_options.review, structuredClone(AP));
    assertEquals((await assertRejects(() => second({ seen }), Fail) as any).code, 'stale_seen');
  });
  // رأي الخبير الثاني وصل بعد القراءة: لا يُحسم على ما لم يُقرأ. وإسناد خبير بلا رأي لا يغيّر شيئًا
  for (const [rev, act] of [[AP, appeal], [SEC, second]] as const) await run({ tables: noFinal, cap: graded(rev) }, async (t, writes) => {
    const seen = await gradeSeen(), row: Row = { id: U(991090), participant_id: P, expert_id: U(991091), status: 'open', opinion_id: null };
    t.capstone_second_opinions.push(row);
    assertEquals(await gradeSeen(), seen);
    Object.assign(row, { status: 'submitted', opinion_id: U(991092) }); writes.length = 0;
    assertEquals([(await assertRejects(() => act({ seen }), Fail) as any).code, writes.length], ['stale_seen', 0]);
  });
  await run({}, async () => assertEquals(await gradeSeen(), null, 'لا شيء يُحسم'));
});

const vote = (b: Row = {}) => F.vote(BOSS, { participant_id: P, vote: 'approve', ...b });
const RETURN = { vote: 'return', note: 'الأدلة ناقصة في البعد الثاني' };
const noCap = { capstones: [] as Row[] };
Deno.test('التقييم الختامي: الاعتماد والإعادة بوقت الرفع الذي قُرئ، لا بآخر تحديث', async () => {
  for (const b of [{}, RETURN]) {
    await stale({ tables: noCap }, () => vote({ ...b, seen: OLD }), 'final_evaluations');
    await stale({ tables: noCap, race: { table: 'final_evaluations', write: (r) => Object.assign(r, { submitted_at: LATER, updated_at: iso(0) }) } }, () => vote({ ...b, seen: NOW }), 'final_evaluations');
    for (const s of [{ seen: NOW }, {}]) await run({ tables: noCap }, async (t) => {
      await vote({ ...b, ...s });
      assertEquals(t.final_evaluations[0].status, 'vote' in b ? 'returned' : 'approved');
    });
  }
  // صوت موقّع آخر لا يغيّر الرفع: الخطأ خطأ السباق كما كان
  await run({ tables: noCap, race: { table: 'final_evaluations', write: (r) => { r.updated_at = iso(0); } } }, async () => assertEquals((await assertRejects(() => vote({ seen: NOW }), Fail) as any).code, 'stale'));
});

Deno.test('النموذج والبطاقة: آخر حفظ قُرئ ولو لم يُسلَّم من جديد، في المراجعة وفي الاعتماد نيابةً', async () => {
  const model = (b: Row = {}) => A.reviewSubmission(BOSS, { id: S1, status: 'reviewed', feedback: 'ملاحظة', ...b });
  const cardBack = (b: Row = {}) => A.reviewSubmission(BOSS, { id: S2, status: 'returned', feedback: 'حدّد مؤشر الأثر', ...b });
  const cardOk = (b: Row = {}) => A.cardAction(BOSS, { id: S2, card_action: 'approve', reason: 'قرار الإدارة بعد المراجعة', feedback: 'بطاقة واضحة', ...b });
  const o = { tables: noCap };
  for (const [act, n, want] of [[model, 0, 'reviewed'], [cardBack, 1, 'returned'], [cardOk, 1, 'reviewed']] as const) {
    await stale(o, () => act({ seen: OLD }), 'model_submissions');
    await stale({ ...o, race: { table: 'model_submissions', write: (r) => { r.updated_at = LATER; } } }, () => act({ seen: NOW }), 'model_submissions');
    for (const s of [{ seen: NOW }, {}]) await run(o, async (t, _w, mails) => {
      await act(s); await settle();
      assertEquals([t.model_submissions[n].status, mails() >= 1], [want, true]);
    });
  }
});

const need = (b: Row = {}) => A.reviewRequirement(BOSS, { participant_id: P, requirement_id: R1, status: 'done', ...b });
const reqSeen = async () => (await A.reviews() as any).submitted.find((x: Row) => x.requirement_id === R1).seen as string;
Deno.test('المتطلب: رمز الملف والملاحظة والإجابات من قائمة المراجعة، بتحديث مشروط لا بكتابة فوقه', async () => {
  await stale({}, () => need({ seen: 'x' }), 'participant_requirements');
  for (const change of [{ evidence_path: `${P}/evidence/b.pdf` }, { note: 'نسختي الثانية' }, { answers: { file: { name: 'b.pdf' } } }, { status: 'pending' }]) {
    await run({}, async (t, writes, mails) => {
      const seen = await reqSeen();
      Object.assign(t.participant_requirements[0], change);
      assertEquals((await assertRejects(() => need({ seen }), Fail) as any).code, 'stale_seen');
      await settle();
      assertEquals([writes.length, mails(), t.audit_log.length], [0, 0, 0]);
    });
    await run({ race: { table: 'participant_requirements', write: (r) => Object.assign(r, change) } }, async (t, _w, mails) => {
      const seen = await reqSeen();
      assertEquals((await assertRejects(() => need({ seen }), Fail) as any).code, 'stale_seen');
      await settle();
      assertEquals([t.participant_requirements[0].reviewed_by, mails(), t.audit_log.length], [undefined, 0, 0]);
    });
  }
  await run({}, async (t, writes, mails) => {
    const seen = await reqSeen();
    await need({ seen, status: 'returned', note: 'أكمل الملف' }); await settle();
    assertEquals([t.participant_requirements[0].status, t.participant_requirements[1].status, t.participant_requirements[0].evidence_path, mails()], ['returned', 'submitted', `${P}/evidence/a.pdf`, 1]);
    assertEquals(writes.filter((w) => w.table === 'participant_requirements').map((w) => w.kind), ['update']);
    // قُرّر فيه: ليس نسخة أحدث
    assertEquals((await assertRejects(() => need({ seen }), Fail) as any).code, 'decided');
  });
  await run({}, async (_t, writes) => { await need(); assertEquals(writes.filter((w) => w.table === 'participant_requirements').map((w) => w.kind), ['upsert']); });
});
Deno.test('المتطلب: ملاحظة وإجابات طويلة لا تدخل عنوان الطلب، ويبقى تغيّرها مردودًا', async () => {
  const long = 'ن'.repeat(900);
  await run({}, async (t) => {
    Object.assign(t.participant_requirements[0], { note: long, answers: { a: long } });
    const seen = await reqSeen();
    t.participant_requirements[0].answers = { a: `${long}.` };
    assertEquals((await assertRejects(() => need({ seen }), Fail) as any).code, 'stale_seen');
    await need({ seen: await reqSeen() });
    assertEquals(t.participant_requirements[0].status, 'done');
  });
});

const SNAP = { meta: { version: 1 }, summary: 'خلاصة', sections: [], issued: { fingerprint: 'AAAA-BBBB-CCCC-DDDD' } };
const approved = { status: 'approved', score: 82, snapshot: SNAP, approved_at: OLD, pending_update: { reason: 'سبب كافٍ للطلب', at: OLD, by: 'participant', sent_at: NOW } };
const update = (b: Row = {}) => X.coreUpdateDecide({ email: BOSS.email }, { participant_id: P, decision: 'keep', reason: 'سبب القرار كما كُتب', ...b }, 'admin');
Deno.test('تحديث الوثيقة: الإرسال الذي قُرئ نفسه في الاعتماد والإبقاء', async () => {
  const race = { table: 'capstones', write: (r: Row) => { r.pending_update = { ...r.pending_update, sent_at: LATER }; } };
  for (const decision of ['keep', 'accept']) {
    await stale({ cap: approved }, () => update({ decision, seen: OLD }), 'capstones');
    await stale({ cap: approved, race }, () => update({ decision, seen: NOW }), 'capstones');
    for (const s of [{ seen: NOW }, {}]) await run({ cap: approved }, async (t) => { await update({ decision, ...s }); assertEquals(t.capstones[0].pending_update, null); });
  }
});

// ── لماذا أُعيد من قبل ──
const back = (i: number, over: Row = {}) => ({ id: U(991100 + i), participant_id: P, kind: 'expert', decision: 'return', note: `سبب ${i}`, author: BOSS.email, version_id: null, created_at: `2026-11-0${i}T00:00:00.000Z`, ...over });
const returnsOf = async () => (await X.adminGet({ participant_id: P }, BOSS) as any).past_returns;
Deno.test('past_returns للوثيقة: الإعادات وحدها، الأحدث أولًا وبحد خمس، بالاسم لا البريد وبرقم النسخة', async () => {
  const tables = {
    capstone_versions: [{ id: V1, participant_id: P, version: 1, kind: 'submit', created_at: OLD }, { id: V2, participant_id: P, version: 2, kind: 'submit', created_at: OLD }],
    capstone_assessments: [back(1, { version_id: V1 }), back(2, { version_id: V2, decision: 'request', author: 'left@example.sa' }), back(3, { decision: 'accept' }), back(4, { kind: 'ai', decision: 'suggest' })],
  };
  await run({ tables, cap: { revisions: 1 } }, async () => {
    const r = await returnsOf();
    assertEquals(r, [{ at: '2026-11-02T00:00:00.000Z', by: 'فريق البرنامج', reason: 'سبب 2', version: 2 }, { at: '2026-11-01T00:00:00.000Z', by: 'مدير المراجعة', reason: 'سبب 1', version: 1 }]);
    assert(!JSON.stringify(r).includes('@'), 'بلا بريد');
  });
  await run({ tables: { capstone_assessments: [1, 2, 3, 4, 5, 6].map((i) => back(i)) } }, async () => assertEquals((await returnsOf()).map((x: Row) => x.reason), [6, 5, 4, 3, 2].map((i) => `سبب ${i}`)));
  // الراعي يعيد بملاحظته، وهي في صف الوثيقة
  await run({ cap: { sponsor_status: 'declined', sponsor_note: 'ضيّق النطاق', sponsor_at: NOW, sponsor_name: 'الراعي التجريبي' } }, async () => assertEquals(await returnsOf(), [{ at: NOW, by: 'الراعي التجريبي', reason: 'ضيّق النطاق' }]));
  await run({}, async () => assertEquals(await returnsOf(), []));
});
Deno.test('past_returns للوثيقة: تعذّر القراءة أو إعادة بلا سجل null لا «لم تُعد»، والصفحة تفتح', async () => {
  await run({ cap: { revisions: 1 } }, async () => assertEquals(await returnsOf(), null));
  await run({ down: 'capstone_assessments' }, async () => { const r: any = await X.adminGet({ participant_id: P }, BOSS); assertEquals([r.success, r.past_returns], [true, null]); });
});
const log = (action: string, after: Row, at: string, entity_id = P) => ({ id: crypto.randomUUID(), actor_type: 'admin', actor: BOSS.email, action, entity: 'participants', entity_id, after, created_at: at });
Deno.test('past_returns للمتطلب: من سجل التدقيق، لكل بند إعاداته وحدها', async () => {
  const audit_log = [log('requirement.review', { requirement: R1, status: 'returned', note: 'أرفق الملف كاملًا' }, OLD), log('requirement.review', { requirement: R1, status: 'returned', note: 'الملف لا يفتح' }, NOW),
    log('requirement.review', { requirement: R1, status: 'done' }, LATER), log('requirement.review', { requirement: R1, status: 'returned', note: 'لغيره' }, NOW, U(1))];
  const read = async () => Object.fromEntries((await A.reviews() as any).submitted.map((x: Row) => [x.requirement_id, x.past_returns]));
  await run({ tables: { audit_log } }, async () => assertEquals(await read(), { [R1]: [{ at: NOW, by: 'مدير المراجعة', reason: 'الملف لا يفتح' }, { at: OLD, by: 'مدير المراجعة', reason: 'أرفق الملف كاملًا' }], [R2]: [] }));
  await run({ down: 'audit_log' }, async () => assertEquals(await read(), { [R1]: null, [R2]: null }));
});
Deno.test('past_returns للختامي: إعاداته بسببها لا أصوات لم تُعِده، والتعذّر null', async () => {
  const audit_log = [log('final.return', { status: 'returned', note: 'الأدلة ناقصة' }, OLD), log('final.return', { status: 'pending', note: 'صوت واحد' }, NOW), log('final.approve', { status: 'pending', note: 'موافق' }, NOW)];
  const read = async () => (await FL.adminFinalGet(BOSS, { participant_id: P }) as any);
  await run({ tables: { audit_log } }, async () => { const r = await read(); assertEquals([r.success, r.record.submitted_at, r.past_returns], [true, NOW, [{ at: OLD, by: 'مدير المراجعة', reason: 'الأدلة ناقصة' }]]); });
  await run({ down: 'audit_log' }, async () => assertEquals((await read()).past_returns, null));
});
