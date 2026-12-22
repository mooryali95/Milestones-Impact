// المراجع المستقل (محكّم اللجنة والرأي الثاني): لا يصله ما يخص تقييم غيره في أي رد، والخادم هو المرجع. قاعدة في الذاكرة بلا شبكة
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const { blindReviewDoc } = await import('./blind-doc.js');
const JT = await import('./panel-judge.ts');
const S = await import('./capstone-second.ts');
const F = await import('./file.ts');
const X = await import('./capstone.ts');
const IL = await import('./initiative-list.ts');
const { resetFallbackCache } = await import('./fallback-advisor.ts');
const { resetSettingsCache } = await import('./settings.ts');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(960001), C = U(960010), V1 = U(960020), PR = U(960030), FIRST = U(960040), JUDGE = U(960041), SECOND = U(960042), A1 = U(960050), S1 = U(960051), AS = U(960060);
const LEAKS = ['خلاصة المراجع الأول', 'بمعيار 83', '"score":83', 'رأي آلي', 'ملاحظة بُعد', 'أول@', 'first@example.test'];
const SUB = U(960070), MODEL = U(960071);
const CARD_MODEL: Row = { id: MODEL, key: 'initiative-charter', title_ar: 'بطاقة المبادرة', dimension: null, fields: [{ key: 'title', label: 'الاسم', type: 'text' }], capstone_sort: 1, status: 'published' };
const cardOf = (status: string): Row => ({ id: SUB, participant_id: P, model_id: MODEL, status, rating: 2, feedback_ar: 'نص مراجعة البطاقة', answers: { title: 'مبادرة' }, submitted_at: '2026-11-25T00:00:00Z', reviewed_at: '2026-11-26T00:00:00Z', reviewed_by: 'first@example.test', review_owner: null });
const expert = (id: string, email: string) => ({ id, email, full_name: `خبير ${email[0]}`, status: 'active', roles: ['advisor'] });

function world(o: { status?: string; assignment?: string; card?: string; sponsor?: string } = {}) {
  const at = '2026-12-02T00:00:00Z';
  const t: Record<string, Row[]> = {
    participants: [{ id: P, full_name: 'قائد', email: 'p@example.test', is_demo: false, is_test: false, status: 'enrolled', organization_id: null }],
    capstones: [{ id: P, participant_id: P, status: o.status || 'accepted', revisions: 0, submitted_at: '2026-12-01T00:00:00Z', reviewed_at: at, reviewed_by: 'first@example.test',
      score: 83, scores: { a: 4 }, notes: { a: 'ملاحظة بُعد' }, review_note: 'خلاصة المراجع الأول', sponsor_status: o.sponsor || 'pending', sponsor_name: 'راعٍ', doc_options: {} }],
    cohorts: [{ id: C, name: 'دفعة', status: 'running', is_default: false, organization_id: null, starts_on: '2026-10-01', ends_on: null, advisor_expert_id: FIRST, program_id: PR, team_enabled: true }],
    programs: [{ id: PR, name: 'برنامج', is_default: true, capstone_settings: {}, final_eval: null }],
    enrollments: [{ participant_id: P, cohort_id: C, status: 'active', created_at: '2026-10-01T00:00:00Z' }],
    cohort_group_members: [], cohort_groups: [], app_settings: [],
    model_submissions: o.card ? [cardOf(o.card)] : [], learning_models: o.card ? [CARD_MODEL] : [], final_evaluations: [], organizations: [], participant_notifications: [],
    capstone_versions: [{ id: V1, participant_id: P, version: 1, kind: 'submit', snapshot: { sections: [] }, created_at: '2026-12-01T00:00:00Z' }],
    capstone_assessments: [
      { id: AS, participant_id: P, version_id: V1, kind: 'expert', decision: 'accept', scores: { a: 4 }, notes: { a: 'ملاحظة بُعد' }, note: 'خلاصة المراجع الأول', score: 83, rubric: [], author: 'first@example.test', author_role: 'advisor', created_at: at },
      { id: U(960061), participant_id: P, version_id: V1, kind: 'ai', decision: 'suggest', scores: { a: 1 }, note: 'رأي آلي', author: null, created_at: at }],
    audit_log: [{ action: 'capstone.submit', entity_id: P, created_at: '2026-12-01T00:00:00Z', after: {} }, { action: 'capstone.accept', entity_id: P, created_at: at, after: { score: 83 } }, { action: 'capstone.return', entity_id: P, created_at: '2026-11-20T00:00:00Z', after: { revisions: 1 } }],
    experts: [expert(FIRST, 'first@example.test'), expert(JUDGE, 'judge@example.test'), expert(SECOND, 'second@example.test')],
    cohort_experts: [{ cohort_id: C, expert_id: JUDGE, role: 'member', status: 'active' }], expert_requests: [{ participant_id: P, expert_id: JUDGE, role: 'coach', status: 'accepted' }],
    placements: ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: P, dimension, level: 'intermediate', approved_at: '2026-10-01T00:00:00Z' })),
    cohort_panels: [{ cohort_id: C, enabled: true, seats: 3, per_initiative: 2, review_days: 7, grace_days: 2 }],
    panel_members: [{ cohort_id: C, expert_id: JUDGE, status: 'accepted', brief_ack_at: at }],
    panel_assignments: [{ id: A1, participant_id: P, version_id: V1, cohort_id: C, expert_id: JUDGE, status: o.assignment || 'assigned', due_date: '2026-12-30T00:00:00Z', no_conflict_at: at, opened_at: at, settings_snapshot: {} }],
    capstone_second_opinions: [{ id: S1, participant_id: P, version_id: V1, first_id: AS, expert_id: SECOND, status: 'open', due_date: '2026-12-30', triggers: ['borderline'], created_at: at }],
  };
  installFake(t, { embed: (n, r, all) => (n === 'model_submissions' ? { learning_models: all.learning_models.find((x) => x.id === r.model_id) || null } : n === 'capstones' ? { participants: all.participants.find((x) => x.id === r.participant_id) || null } : null) });
  resetFallbackCache(); resetSettingsCache();
  return t;
}
const quiet = async <T>(fn: () => Promise<T>) => { const real = console.error; console.error = () => {}; try { return await fn(); } finally { console.error = real; } };
const clean = (r: unknown, what: string) => { const s = JSON.stringify(r); for (const x of LEAKS) assert(!s.includes(x), `${what}: ${x}`); };

Deno.test('القاعدة الواحدة: سجل القرارات وأجزاء المراجعة تسقط، والحالة التي تقول قرارًا تُقرأ «قُدّمت»، والمحتوى كما هو', () => {
  const doc = { meta: { status: 'accepted', status_title: 'x', initiative: 'م' }, sections: [{ key: 'raid' }], decisions: [{ decision: 'قبل' }], review: { score: 1 }, ai: {}, ai_review: {}, sponsor: { status: 'pending' }, self: { a: 1 } };
  const b: Row = blindReviewDoc(doc);
  assertEquals([b.decisions, b.review, b.ai, b.ai_review, b.sponsor, b.self], [[], null, null, null, null, null]);
  assertEquals([b.meta.status, b.meta.initiative, b.sections], ['submitted', 'م', doc.sections]);
  assertEquals(blindReviewDoc({ meta: { status: 'approved' } }).meta.status, 'approved');
  assertEquals(doc.decisions.length, 1, 'الأصل لا يتغير');
  assertEquals(blindReviewDoc(null), null);
});

Deno.test('محكّم اللجنة والرأي الثاني: وثيقة البند وقوائمه بلا شيء من تقييم غيره، والقرار نفسه يصل المقرِّر', async () => {
  const t = world();
  const judge = t.experts[1], second = t.experts[2];
  const open: Row = await quiet(() => JT.xpPanelOpen(judge, { id: A1, no_conflict: true }));
  assertEquals(open.success, true);
  assertEquals([open.doc.decisions, open.doc.review, open.doc.meta.status, open.mine], [[], null, 'submitted', null]);
  clean(open, 'panel-open');
  clean(await quiet(() => JT.xpPanelItems(judge, {})), 'panel-items');
  const two: Row = await quiet(() => S.xpSecondGet(second, { id: S1 }));
  assertEquals([two.doc.decisions, two.doc.review, two.doc.meta.status], [[], null, 'submitted']);
  clean(two, 'second-opinion');
  clean(await quiet(() => S.xpSecondInbox(second)), 'second-inbox');
  // غير المستقل يقرأ سجل القرارات كما كان، فالاختبار يفحص ما أُسقط فعلًا
  assert(JSON.stringify(await quiet(() => X.expertDoc(P))).includes('بمعيار 83'));
});

Deno.test('مسارات الفريق لمحكّم مستقل لا يقرّر: الوثيقة وتنزيلها والقائمة كذلك، والمسيرة تُفتح بعد انتهاء مهمته', async () => {
  let t = world();
  const e = () => t.experts[1] as any;
  assertEquals([...(await JT.independentPids(JUDGE, P))], [P]);
  const doc: Row = await quiet(() => F.capstoneDoc(e(), { participant_id: P }));
  assertEquals([doc.success, doc.doc.decisions], [true, []]);
  clean(doc, 'capstone-doc');
  clean(await quiet(() => F.capstoneDocExport(e(), { participant_id: P })), 'doc-export');
  const file: Row = await quiet(() => F.participant(e(), { id: P }));
  assertEquals([file.success, file.final, file.pass_checklist], [true, null, null]);
  clean(file, 'participant');
  clean(await quiet(() => IL.xpList(e(), { page: 1 })), 'list');
  clean(await quiet(() => IL.xpExport(e(), {})), 'list export');
  for (const f of [F.capstoneJourney, F.capstoneSavedDoc]) {
    const err: any = await assertRejects(() => quiet(() => f(e(), { participant_id: P, version_id: V1 }) as Promise<any>));
    assertEquals(err.status, 403);
  }
  // أُعيد البند: لم يعد مستقلًا على هذه الوثيقة، فيقرأ كما يقرأ فريقه
  t = world({ assignment: 'released' });
  assertEquals((await JT.independentPids(JUDGE)).size, 0);
  assert(JSON.stringify(await quiet(() => F.capstoneDoc(e(), { participant_id: P }))).includes('بمعيار 83'));
  // وأُغلق التحكيم كذلك
  t = world({ assignment: 'submitted' });
  t.capstone_assessments.push({ id: U(960062), participant_id: P, version_id: V1, kind: 'panel', decision: 'panel_close', created_at: '2026-12-05T00:00:00Z' });
  assertEquals((await JT.independentPids(JUDGE)).size, 0);
});

// ما يصل المستقل لا يتغير بقرار غيره: الرد نفسه والوثيقة بانتظار القرار أو بعده
const listWorld = (status: string, card = 'reviewed') => {
  const t = world({ status, card });
  if (status === 'submitted') Object.assign(t.capstones[0], { reviewed_at: null, reviewed_by: null, score: null, scores: null, notes: null, review_note: null, sponsor_status: null });
  return t;
};
const judgeOf = (t: Record<string, Row[]>) => t.experts[1] as any;

Deno.test('ملف المشارك لمحكّم مستقل: لا يتغير بقرار الوثيقة ولا بمراجعة البطاقة، ومن انتهت مهمته يقرأ كما كان', async () => {
  const read = async (status: string, card: string) => { const t = listWorld(status, card); if (card === 'submitted') Object.assign(t.model_submissions[0], { reviewed_at: null, reviewed_by: null, rating: null, feedback_ar: null }); return await quiet(() => F.participant(judgeOf(t), { id: P })) as Row; };
  const base = await read('submitted', 'submitted');
  assertEquals([base.success, base.final, base.pass_checklist], [true, null, null]);
  assertEquals(base.models.map((m: Row) => [m.status, m.rating]), [['submitted', null]]);
  for (const status of ['accepted', 'returned']) assertEquals(await read(status, 'submitted'), base, status);
  for (const card of ['returned', 'reviewed']) {
    const f = await read('accepted', card);
    clean(f, card);
    assertEquals(f, base, card);
  }
  const done: Row = await quiet(() => F.participant(judgeOf(world({ assignment: 'released', card: 'returned' })), { id: P }));
  assertEquals(done.models.map((m: Row) => [m.status, m.rating]), [['returned', 2]]);
  assert(done.final, 'التقييم الختامي بمفتاح رؤيته بعد انتهاء المهمة');
});

Deno.test('قراءة نموذج لمحكّم مستقل: إجابات المشارك وحدها بلا نتيجة المراجعة ولا ملاحظتها السابقة', async () => {
  for (const card of ['returned', 'reviewed', 'submitted']) {
    const r: Row = await quiet(() => F.modelRead(judgeOf(world({ card })), { participant_id: P, submission_id: SUB }));
    const s = r.submission;
    assertEquals([s.status, s.rating, s.feedback_ar, s.reviewed_at, s.prev ?? null, s.answers.title], ['submitted', null, null, null, null, 'مبادرة'], card);
    assert(!JSON.stringify(r).includes('نص مراجعة البطاقة'), card);
  }
  const after: Row = await quiet(() => F.modelRead(judgeOf(world({ card: 'returned', assignment: 'released' })), { participant_id: P, submission_id: SUB }));
  assertEquals([after.submission.status, after.submission.rating, after.submission.feedback_ar], ['returned', 2, 'نص مراجعة البطاقة']);
  // من يقرّر الوثيقة يقرأها ولو كان له بند عليها
  const t = world({ card: 'returned' });
  t.panel_assignments[0].expert_id = FIRST;
  const lead: Row = await quiet(() => F.modelRead(t.experts[0] as any, { participant_id: P, submission_id: SUB }));
  assertEquals([lead.submission.status, lead.submission.rating], ['returned', 2]);
});

Deno.test('القائمة والتنزيل لمحكّم مستقل: الصف والعدادات والفلاتر والترتيب والتجميع لا تحمل القرار', async () => {
  const run = async (status: string, b: Row = {}) => { const t = listWorld(status); return await quiet(() => IL.xpList(judgeOf(t), { page: 1, fresh: true, ...b })) as Row; };
  const base = await run('submitted');
  assertEquals([base.total, base.counts.stages.submitted, base.rows[0].status], [1, 1, 'submitted']);
  for (const status of ['accepted', 'returned']) {
    const r = await run(status), x = r.rows[0];
    assertEquals([x.status, x.initiative_stage, x.decided, x.waiting?.party], ['submitted', 'submitted', false, 'reviewer'], status);
    for (const k of ['stage_label', 'reviewed_at', 'revisions', 'sponsor_status', 'sponsor_state', 'card_state', 'score', 'decided_by', 'decider_name']) assertEquals(x[k], null, `${status}: ${k}`);
    assertEquals(x.waiting_since, x.submitted_at);
    assertEquals(r, base, status);
    assertEquals((await run(status, { stage: status })).total, 0);
    for (const decided of ['admin', 'advisor']) assertEquals((await run(status, { decided })).total, 0, decided);
    assertEquals((await run(status, { decided: 'none' })).total, 1);
    assertEquals((await run(status, { group: 'stage' })).groups.map((g: Row) => [g.key, g.count]), [['submitted', 1]]);
    const t = listWorld(status);
    const out: Row = await quiet(() => IL.xpExport(judgeOf(t), {}));
    assertEquals([out.rows[0].status, out.rows[0].decided, out.rows[0].reviewed_at], ['submitted', false, null]);
    // الإجراء الجماعي يقرأ المجموعة نفسها
    assertEquals((await quiet(() => IL.filteredItems({ kind: 'xp', expertId: JUDGE }, { stage: status }))).length, 0);
  }
  // بلا وثيقة: بطاقة أُعيدت أو اعتُمدت كأنها بانتظار المراجعة
  for (const card of ['returned', 'reviewed']) {
    const t = world({ card }); t.capstones.length = 0;
    const x = ((await quiet(() => IL.xpList(judgeOf(t), { page: 1, fresh: true }))) as Row).rows[0];
    assertEquals([x.initiative_stage, x.card_state, x.waiting?.party, x.waiting_since], ['card', null, 'reviewer', '2026-11-25T00:00:00Z'], card);
  }
});

Deno.test('القائمة: الترتيب بالدرجة لا يكشف ترتيب ما يقيّمه، والإسناد الجديد يسري على المحفوظ في الذاكرة', async () => {
  const P2 = U(960002), t = world({ status: 'accepted' });
  t.participants.push({ ...t.participants[0], id: P2, full_name: 'قائد آخر', email: 'p2@example.test' });
  t.enrollments.push({ ...t.enrollments[0], participant_id: P2 });
  t.capstones.push({ ...t.capstones[0], id: P2, participant_id: P2, score: 95 });
  t.panel_assignments.push({ ...t.panel_assignments[0], id: U(960055), participant_id: P2, version_id: U(960021) });
  const order = async (sort: string) => ((await quiet(() => IL.xpList(judgeOf(t), { page: 1, sort }))) as Row).rows.map((x: Row) => x.participant_id);
  // من يرشده (P) بمعرّفه، ومن لا يصله إلا بفريق الدفعة بمفتاح بنده لا بمعرّف صاحبه
  const keys = [P, `item-${U(960055)}`];
  assertEquals([await order('score'), await order('-score')], [keys, keys]);
  // مهمة أُسندت والمجموعة محفوظة: الكتابة هنا في الجدول مباشرة، كما تكتبها نسخة أخرى من الدالة
  const [first] = t.panel_assignments.splice(0, 1);
  const seen = async () => ((await quiet(() => IL.xpList(judgeOf(t), { page: 1 }))) as Row).rows.find((x: Row) => x.participant_id === P);
  assertEquals((await seen()).status, 'accepted');
  t.panel_assignments.push(first);
  assertEquals([(await seen()).status, (await seen()).score], ['submitted', null]);
});
