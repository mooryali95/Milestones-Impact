// الرأي الثاني وتقرير النمو وتقرير المعايرة وملف أي نسخة (الوثيقة الحية، المرحلة الرابعة، قرار المالك 2026-12-04):
// المحفز يُبقي الاعتماد ولا يقرر، والإدارة تسند خبيرًا غير الأول وتقرر، والخبير الثاني مستقل، والمشارك لا يرى شيئًا منه.
// بقاعدة في الذاكرة (_fake_db.ts)
import './_test_env.ts';
import { assert, assertEquals, assertRejects, assertThrows } from 'jsr:@std/assert@1.0.19';
import { installFake, withNet } from './_fake_db.ts';
const X = await import('./capstone.ts');
const S = await import('./capstone-second.ts');
const SJ = await import('./capstone-second.js');
const { RUBRIC } = await import('./capstone.js');
const { appliedRubric, assessmentRow } = await import('./capstone-assessments.js');
const { growthSummaryAr, growthView, journeyItems, MILESTONE_AR } = await import('./capstone-journey.js');
const { versionDoc } = await import('./capstone-versions.js');
const { holdReason } = await import('./pass.js');
const { capstoneStage, stageCtxOf } = await import('./capstone-stage.js');
const { DOC_SAVED_AR } = await import('./labels.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(970001), C = U(970010), V1 = U(970020), PR = U(970030), E1 = U(970040), E2 = U(970041), E3 = U(970042), VB = U(970021);
const admin = { email: 'a@example.sa', role: 'admin' } as any;
// من أعطى الدرجة لا يحسم الرأي الثاني عليها (grade_decision_test.ts)، فيحسمه مدير غيره
const boss = { email: 'boss@example.sa', role: 'super_admin' } as any;
const ALL = (n: number) => Object.fromEntries(RUBRIC.map((r: Row) => [r.key, n]));
const KEYS = RUBRIC.map((r: Row) => r.key);
const expert = (id: string, email: string, name: string) => ({ id, email, full_name: name, status: 'active', roles: ['advisor'] });
const SNAP = { summary: 'خلاصة النسخة الأولى', sections: [{ key: 'raid', title: 'المخاطر', fields: [{ key: 'risk', label: 'الخطر', value: 'تأخر الموافقات' }] }] };

function world(o: { settings?: Row; cap?: Row; extra?: Record<string, Row[]> } = {}) {
  const tables: Record<string, Row[]> = {
    participants: [{ id: P, full_name: 'قائد التجربة', email: 'p1@example.sa', is_demo: false, is_test: false, status: 'enrolled', organization_id: null }],
    capstones: [{ id: P, participant_id: P, status: 'submitted', revisions: 0, submitted_at: '2026-11-01T00:00:00Z', score: null, sponsor_status: null, doc_options: {}, ...(o.cap || {}) }],
    cohorts: [{ id: C, name: 'العامة', is_default: true, organization_id: null, starts_on: '2026-01-01', ends_on: null, advisor_expert_id: null, program_id: PR }],
    programs: [{ id: PR, name: 'برنامج القادة', is_default: true, capstone_settings: { second_opinion: true, doc_threshold: 75, ...(o.settings || {}) }, final_eval: null }],
    enrollments: [], cohort_group_members: [], cohort_groups: [], app_settings: [], model_submissions: [], final_evaluations: [], learning_models: [],
    audit_log: [], mail_events: [], mail_queue: [], participant_emails: [], participant_notifications: [], participant_mail_prefs: [], points_ledger: [],
    capstone_versions: [{ id: V1, participant_id: P, version: 1, kind: 'submit', snapshot: SNAP, fingerprint: 'AAAA-BBBB-CCCC-DDDD', created_at: '2026-11-01T00:00:00Z' }],
    capstone_assessments: [], capstone_change_requests: [], capstone_second_opinions: [], capstone_ai_evals: [], capstone_ai_eval_items: [],
    experts: [expert(E1, 'a@example.sa', 'المراجع الأول'), expert(E2, 'second@example.sa', 'خبير ثانٍ'), { ...expert(E3, 'off@example.sa', 'خبير موقوف'), status: 'suspended' }],
    placements: ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: P, dimension, level: 'intermediate', approved_at: '2026-10-01T00:00:00Z' })),
    ...(o.extra || {}),
  };
  installFake(tables, { embed: (t, r, all) => (t === 'capstones' ? { participants: all.participants.find((x) => x.id === r.participant_id) || null } : null) });
  return tables;
}
const quiet = async <T>(fn: () => Promise<T>) => { const real = console.error; console.error = () => {}; try { return await fn(); } finally { console.error = real; } };

Deno.test('المنطق الخالص: المحفزات والحافة والعلامة، والمقارنة والتوافق والمعايرة، وبلا شرطات', () => {
  assertEquals(SJ.borderline(75, 75), true);
  assertEquals(SJ.borderline(79.9, 75), true);
  assertEquals(SJ.borderline(80, 75), false, 'خمس درجات فوق العتبة خارج الحافة');
  assertEquals(SJ.borderline(74, 75), false, 'دون العتبة ليس «اجتيازًا على الحافة»');
  assertEquals(SJ.borderline(null, 75), false);
  assertEquals(SJ.secondTriggers({ aiReview: { second_opinion: true }, score: 76, threshold: 75, appealOpen: true }), ['ai_gap', 'borderline', 'appeal']);
  assertEquals(SJ.secondTriggers({ aiReview: { second_opinion: false }, score: 90, threshold: 75 }), []);
  const at = '2026-12-04T00:00:00Z';
  assertEquals(SJ.nextMark(null, ['borderline'], at), { status: 'pending', triggers: ['borderline'], at });
  assertEquals(SJ.nextMark({ status: 'pending', triggers: ['ai_gap'], at: 'x' }, [], at)?.status, 'superseded');
  assertEquals(SJ.nextMark({ status: 'decided', outcome: 'keep' }, [], at)?.status, 'decided');
  assertEquals(SJ.nextMark(null, [], at), null);
  const rubric = [{ key: 'a', title: 'أ' }, { key: 'b', title: 'ب' }];
  const cmp = SJ.comparisonOf(rubric, { first: { a: 4, b: 2 }, ai: { a: 2, b: 2 }, second: { a: 1, b: 3 } });
  assertEquals(cmp.map((r: Row) => [r.wide, r.ai_wide]), [[true, true], [false, false]]);
  assertEquals(cmp[0].first_ar, 'متميز');
  const m = SJ.pairAgreement([{ a: { a: 4, b: 2 }, b: { a: 1, b: 3 } }, { a: { a: 3 }, b: null }]);
  assertEquals([m.docs, m.pairs, m.agreement, m.exact, m.wide], [1, 2, 50, 0, 1]);
  const row = (kind: string, decision: string, v: string, scores: Row, author = 'x@e.sa', at2 = '2026-11-01') => ({ kind, decision, version_id: v, participant_id: P, scores, author, created_at: `${at2}T00:00:00Z` });
  const cal = SJ.calibrationOf([
    row('expert', 'accept', 'v1', { a: 3, b: 3 }, 'one@e.sa'), row('ai', 'suggest', 'v1', { a: 3, b: 1 }), row('second', 'opinion', 'v1', { a: 3, b: 3 }, 'two@e.sa'),
    row('expert', 'accept', 'v2', { a: 2, b: 2 }, 'one@e.sa'), row('expert', 'accept', 'v2', { a: 4, b: 4 }, 'late@e.sa', '2026-11-05'),
    row('expert', 'return', 'v3', { a: 1 }, 'one@e.sa'), row('ai', 'suggest', 'v4', { a: 1 }),
  ], { programOf: () => ({ id: PR, name: 'برنامج القادة' }), nameOf: (e: string) => (e === 'one@e.sa' ? 'الخبير الأول' : null) });
  // المراجع الأول أقدم قبول على النسخة، والإعادة والرأي الآلي وحده لا يُحسبان وثيقة
  assertEquals(cal.overall.docs, 2);
  assertEquals([cal.overall.expert_ai.agreement, cal.overall.expert_ai.wide, cal.overall.expert_second.exact, cal.overall.ai_second.agreement], [50, 1, 100, 50]);
  assertEquals(cal.experts.map((e: Row) => [e.name, e.docs, e.few]), [['الخبير الأول', 2, true]]);
  assertEquals(cal.programs.map((e: Row) => [e.name, e.docs]), [['برنامج القادة', 2]]);
  assertEquals(SJ.calPct(null), SJ.SECOND_AR.calNone);
  for (const v of [...Object.values(SJ.SECOND_AR), ...Object.values(SJ.TRIGGER_AR)]) assert(!/[–—]| - /.test(String(v)), `بلا شرطات: ${v}`);
  // صف الرأي الثاني: قراره opinion وحده
  const applied = RUBRIC.map((r: Row) => ({ key: r.key, title: r.title, dimension: r.dimension, anchors: r.anchors }));
  assertEquals(assessmentRow({ participantId: P, kind: 'second', decision: 'opinion', scores: ALL(3), rubric: applied, scale: '1:linear' }).kind, 'second');
  assertThrows(() => assessmentRow({ participantId: P, kind: 'second', decision: 'accept', rubric: applied, scale: '1:linear' }));
  assertThrows(() => assessmentRow({ participantId: P, kind: 'expert', decision: 'opinion', rubric: applied, scale: '1:linear' }));
});

Deno.test('الإبقاء: الرأي الثاني المعلق يُبقي المقبولة أيًّا كانت الصيغة، وسطر المشارك بلا درجة ولا رأي ثانٍ', () => {
  const cap = { status: 'accepted', score: 76, reviewed_at: '2026-12-01T00:00:00Z' };
  const review = { second: { status: 'pending', triggers: ['borderline'] } };
  assertEquals(holdReason(cap, review, {}, '2026-12-04', 1, false), 'second_opinion');
  assertEquals(holdReason(cap, review, {}, '2026-12-04', 2, false), 'second_opinion');
  assertEquals(holdReason(cap, review, {}, '2026-12-04', 1, true), null, 'التقييم الختامي المجمَّد لا يُبقي');
  assertEquals(holdReason({ ...cap, status: 'approved' }, review, {}, '2026-12-04', 1, false), null);
  assertEquals(holdReason(cap, { second: { status: 'decided' } }, {}, '2026-12-04', 1, false), null);
  const row = { ...cap, doc_options: { review } };
  const st = capstoneStage(row, stageCtxOf(row));
  assertEquals(st.key, 'rated');
  assert(!st.line.includes('76') && !st.line.includes('ثانٍ') && st.line.includes('فريق البرنامج'));
});

Deno.test('مطفأ في البرنامج: القبول على الحافة يعتمد كما كان بلا علامة ولا لوحة', async () => {
  const t = world({ settings: { second_opinion: false } });
  await withNet(() => X.adminReview(admin, { participant_id: P, decision: 'accept', scores: ALL(3) }));
  assertEquals([t.capstones[0].status, t.capstones[0].score], ['approved', 75]);
  assertEquals(t.capstones[0].doc_options?.review?.second, undefined);
  const g: any = await X.adminGet({ participant_id: P }, admin);
  assertEquals(g.second, null);
});

Deno.test('الحلقة: حافة العتبة تُبقي الاعتماد، والإدارة تسند خبيرًا آخر، والخبير مستقل، ثم تعدّل الإدارة وتُعتمد الوثيقة', async () => {
  const t = world();
  await withNet(() => X.adminReview(admin, { participant_id: P, decision: 'accept', scores: ALL(3), note: 'خلاصة المراجع الأول' }));
  const c = t.capstones[0];
  assertEquals([c.status, c.score], ['accepted', 75]);
  assertEquals(c.doc_options.review.second.status, 'pending');
  assertEquals(c.doc_options.review.second.triggers, ['borderline']);
  assert(t.audit_log.some((x) => x.action === 'capstone.second-eligible'));
  // المسيرة واللوحة للإدارة
  const g: any = await X.adminGet({ participant_id: P }, admin);
  assertEquals([g.second.eligible, g.second.pending, g.second.can_request], [true, true, true]);
  // المرشحون: معتمدون، بلا المراجع الأول ولا الموقوف
  assertEquals(g.second.experts.map((e: Row) => e.id), [E2]);
  // المراجع الأول لا يُسند إليه، ولا خبير مجهول
  await assertRejects(() => withNet(() => S.adminSecondRequest(admin, { participant_id: P, expert_id: E1 })), Error, SJ.SECOND_AR.sameExpert);
  await assertRejects(() => withNet(() => S.adminSecondRequest(admin, { participant_id: P, expert_id: E3 })), Error, SJ.SECOND_AR.sameExpert);
  const req: any = await withNet(() => S.adminSecondRequest(admin, { participant_id: P, expert_id: E2 }));
  assertEquals(req.second.request.status, 'open');
  assertEquals(req.second.request.expert.name, 'خبير ثانٍ');
  assertEquals(t.capstone_second_opinions[0].version_id, V1);
  assertEquals(t.capstone_second_opinions[0].triggers, ['borderline']);
  await assertRejects(() => withNet(() => S.adminSecondRequest(admin, { participant_id: P, expert_id: E2 })), Error, SJ.SECOND_AR.open);
  // صندوق الخبير الثاني، والخبير الأول لا يرى الطلب
  const e2 = t.experts[1], e1 = t.experts[0];
  assertEquals((await S.xpSecondInbox(e2)).items.length, 1);
  assertEquals((await S.xpSecondInbox(e1)).items.length, 0);
  const id = t.capstone_second_opinions[0].id;
  await assertRejects(() => S.xpSecondGet(e1, { id }), Error, SJ.SECOND_AR.notFound);
  const view: any = await withNet(() => S.xpSecondGet(e2, { id }));
  // مستقل: لا تقييم الأول ولا درجته ولا الرأي الآلي في ما يصله
  assertEquals(view.doc.review ?? null, null);
  const seen = JSON.stringify(view);
  assert(!seen.includes('خلاصة المراجع الأول') && !seen.includes('"score":75'));
  assertEquals(view.rubric.map((r: Row) => r.key), KEYS);
  await assertRejects(() => S.xpSecondSubmit(e2, { id, scores: { [KEYS[0]]: 2 } }), Error);
  const sent: any = await withNet(() => S.xpSecondSubmit(e2, { id, scores: { ...ALL(2), [KEYS[0]]: 1 }, note: 'الأدلة أضعف مما قُدّر' }));
  assertEquals(sent.message, SJ.SECOND_AR.sent);
  const op = t.capstone_assessments.find((a) => a.kind === 'second') as Row;
  assertEquals([op.decision, op.version_id, op.author, op.score], ['opinion', V1, 'second@example.sa', null]);
  assertEquals(t.capstone_second_opinions[0].status, 'submitted');
  // الرأي الثاني لا يغيّر الدرجة ولا الحالة
  assertEquals([t.capstones[0].status, t.capstones[0].score], ['accepted', 75]);
  // الطلب لم يعد مفتوحًا له
  await assertRejects(() => S.xpSecondSubmit(e2, { id, scores: ALL(2) }), Error, SJ.SECOND_AR.notFound);
  // لوحة الإدارة: المقارنة بُعدًا ببُعد، والاختلاف بمستويين معلَّم
  const g2: any = await X.adminGet({ participant_id: P }, admin);
  assertEquals(g2.second.request.status, 'submitted');
  assertEquals(g2.second.compare.find((r: Row) => r.key === KEYS[0]), { key: KEYS[0], title: RUBRIC[0].title, first: 3, ai: null, second: 1, first_ar: 'متقن', ai_ar: null, second_ar: 'دون المطلوب', wide: true, ai_wide: false });
  // القرار النهائي: سبب إلزامي، ثم التعديل بالمعيار نفسه
  await assertRejects(() => withNet(() => X.adminSecondDecide(boss, { participant_id: P, decision: 'adjust', scores: ALL(2), note: 'قصير' })), Error, SJ.SECOND_AR.decideNote);
  await withNet(() => X.adminSecondDecide(boss, { participant_id: P, decision: 'adjust', scores: ALL(2), note: 'أُخذ بالرأي الثاني بعد مراجعة الأدلة' }));
  assertEquals([t.capstones[0].status, t.capstones[0].score], ['approved', 50]);
  assertEquals(t.capstones[0].doc_options.review.second.status, 'decided');
  assertEquals([t.capstones[0].doc_options.review.second.outcome, t.capstones[0].doc_options.review.second.previous_score], ['adjust', 75]);
  const fin = t.capstone_assessments.find((a) => a.decision === 'final_adjust') as Row;
  assertEquals([fin.kind, fin.author_role, fin.score], ['expert', 'admin', 50]);
  assertEquals(t.capstone_second_opinions[0].status, 'decided');
  assertEquals(t.capstone_second_opinions[0].outcome, 'adjust');
  // لا قرار ثانٍ بعده
  await assertRejects(() => withNet(() => X.adminSecondDecide(boss, { participant_id: P, decision: 'keep', note: 'قرار مكرر بعد الاعتماد' })), Error, SJ.SECOND_AR.nothingToDecide);
  // المشارك: «عُدّل التقييم» وحده، بلا رأي ثانٍ ولا اسم خبير ولا رأي آلي
  const items = journeyItems({ versions: t.capstone_versions, assessments: t.capstone_assessments, requests: [] }, 'participant');
  const txt = JSON.stringify(items);
  assert(items.some((x: Row) => x.label === MILESTONE_AR.final_adjust));
  assert(!txt.includes(MILESTONE_AR.opinion) && !txt.includes('second@example.sa'));
  assert(journeyItems({ versions: t.capstone_versions, assessments: t.capstone_assessments, requests: [] }, 'staff').some((x: Row) => x.label === MILESTONE_AR.opinion));
  // المعايرة: الخبير الأول مقابل الرأي الثاني
  const cal: any = await S.adminCalibration(admin, {});
  assertEquals(cal.report.overall.docs, 1);
  assertEquals(cal.report.overall.expert_second.wide, 1);
  assertEquals(cal.report.experts[0].name, 'المراجع الأول');
  assertEquals(cal.report.programs[0].name, 'برنامج القادة');
});

Deno.test('التثبيت دون رأي ثانٍ: الإدارة تقرر وحدها، والطلب المفتوح يُلغى، والتثبيت لا يظهر للمشارك', async () => {
  const t = world();
  await withNet(() => X.adminReview(admin, { participant_id: P, decision: 'accept', scores: ALL(3) }));
  await withNet(() => S.adminSecondRequest(admin, { participant_id: P, expert_id: E2 }));
  await withNet(() => X.adminSecondDecide(boss, { participant_id: P, decision: 'keep', note: 'الدرجة تعكس الوثيقة بوضوح' }));
  assertEquals([t.capstones[0].status, t.capstones[0].score], ['approved', 75]);
  assertEquals(t.capstone_second_opinions[0].status, 'cancelled');
  assertEquals(t.capstone_assessments.filter((a) => a.decision === 'final_keep').length, 1);
  const items = journeyItems({ versions: t.capstone_versions, assessments: t.capstone_assessments, requests: [] }, 'participant');
  assert(!items.some((x: Row) => x.label === MILESTONE_AR.final_keep));
});

Deno.test('الإلغاء قبل الرأي، والقبول الجديد يطوي علامة قديمة ويلغي طلبها', async () => {
  const t = world();
  await withNet(() => X.adminReview(admin, { participant_id: P, decision: 'accept', scores: ALL(3) }));
  await withNet(() => S.adminSecondRequest(admin, { participant_id: P, expert_id: E2 }));
  const out: any = await withNet(() => S.adminSecondCancel(admin, { participant_id: P }));
  assertEquals([out.second.request, out.second.last.status, out.second.can_request], [null, 'cancelled', true]);
  await assertRejects(() => withNet(() => S.adminSecondCancel(admin, { participant_id: P })), Error);
  await withNet(() => S.adminSecondRequest(admin, { participant_id: P, expert_id: E2 }));
  // أعاد المشارك التقديم فقُبلت من جديد بدرجة خارج الحافة: العلامة تُطوى، والطلب القديم يُلغى، والوثيقة تُعتمد
  t.capstones[0].status = 'submitted';
  await withNet(() => X.adminReview(admin, { participant_id: P, decision: 'accept', scores: ALL(4) }));
  assertEquals(t.capstones[0].status, 'approved');
  assertEquals(t.capstones[0].doc_options.review.second.status, 'superseded');
  assert(t.capstone_second_opinions.every((r) => r.status === 'cancelled'));
});

Deno.test('التظلم المفتوح: القرار النهائي هو قرار التظلم نفسه، ويصل تعليله المشارك', async () => {
  const appeal = { review: { appeal: { status: 'open', reason: 'سبب التظلم مكتوب بطول كاف', at: '2026-11-03T00:00:00Z' } } };
  const t = world({ cap: { status: 'accepted', scores: ALL(3), notes: {}, score: 75, reviewed_at: '2026-11-02T00:00:00Z', doc_options: appeal },
    extra: { capstone_assessments: [{ id: U(970050), participant_id: P, version_id: V1, kind: 'expert', decision: 'accept', scores: ALL(3), score: 75, rubric: appliedRubric(RUBRIC, null), author: 'a@example.sa', created_at: '2026-11-02T00:00:00Z' }] } });
  const g: any = await X.adminGet({ participant_id: P }, admin);
  assertEquals(g.second.triggers.map((x: Row) => x.key), ['appeal']);
  assertEquals([g.second.eligible, g.second.appeal_open], [true, true]);
  await withNet(() => S.adminSecondRequest(admin, { participant_id: P, expert_id: E2 }));
  await withNet(() => X.adminSecondDecide(boss, { participant_id: P, decision: 'adjust', scores: ALL(4), note: 'أعيد التقييم بعد الرأي الثاني' }));
  assertEquals(t.capstones[0].doc_options.review.appeal.status, 'rescored');
  assertEquals(t.capstones[0].score, 100);
  assert(t.capstone_assessments.some((a) => a.kind === 'appeal' && a.decision === 'rescore'));
  assertEquals(t.capstone_second_opinions[0].status, 'cancelled');
});

Deno.test('بلا جدول الطلبات (قبل الترحيل): اللوحة بلا إسناد، والقبول كما كان', async () => {
  const t = world();
  installFake(t, {
    embed: (tb, r, all) => (tb === 'capstones' ? { participants: all.participants.find((x) => x.id === r.participant_id) || null } : null),
    fail: (tb) => (tb === 'capstone_second_opinions' ? { code: 'PGRST205', message: 'not found' } : null),
  });
  await quiet(() => withNet(() => X.adminReview(admin, { participant_id: P, decision: 'accept', scores: ALL(3) })));
  assertEquals(t.capstones[0].status, 'accepted');
  const g: any = await quiet(() => X.adminGet({ participant_id: P }, admin));
  assertEquals([g.second.ready, g.second.can_request], [false, false]);
  await assertRejects(() => withNet(() => S.adminSecondRequest(admin, { participant_id: P, expert_id: E2 })), Error, 'ترحيل');
  // القرار دون رأي ثانٍ متاح
  await quiet(() => withNet(() => X.adminSecondDecide(boss, { participant_id: P, decision: 'keep', note: 'قرار دون رأي ثانٍ مكتوب' })));
  assertEquals(t.capstones[0].status, 'approved');
});

Deno.test('تقرير النمو: أسماء المستويات وخلاصة بعدد الأبعاد بلا نسب، والقرار النهائي هو «آخر تقييم»', () => {
  const rubric = appliedRubric(RUBRIC, null);
  const versions = [{ id: VB, version: 1, kind: 'baseline', origin: 'auto', created_at: '2026-10-01T00:00:00Z' }, { id: V1, version: 2, kind: 'submit', created_at: '2026-11-01T00:00:00Z' }];
  const base = { id: 'b', version_id: VB, kind: 'expert', decision: 'baseline', scores: { ...ALL(2), [KEYS[1]]: 3, [KEYS[2]]: 4 }, rubric, rubric_fingerprint: 'F', created_at: '2026-10-02T00:00:00Z' };
  const acc = { id: 'a', version_id: V1, kind: 'expert', decision: 'accept', scores: ALL(3), rubric, rubric_fingerprint: 'F', created_at: '2026-11-02T00:00:00Z' };
  const adj = { id: 'f', version_id: V1, kind: 'expert', decision: 'final_adjust', scores: { ...ALL(3), [KEYS[0]]: 4 }, rubric, rubric_fingerprint: 'F', created_at: '2026-11-05T00:00:00Z' };
  const op = { id: 's', version_id: V1, kind: 'second', decision: 'opinion', scores: ALL(1), rubric, rubric_fingerprint: 'F', created_at: '2026-11-04T00:00:00Z' };
  const g: any = growthView({ versions, assessments: [base, acc, op, adj] }, 'participant');
  assertEquals(g.dims[0].to, 'متميز', 'القرار النهائي بعد الرأي الثاني هو آخر تقييم، والرأي الثاني نفسه لا يُحسب');
  assertEquals(g.summary, { up: RUBRIC.length - 2, same: 1, down: 1 });
  assert(!JSON.stringify(g).includes('%') && !('from_n' in g.dims[0]));
  assertEquals(growthSummaryAr({ up: 1, same: 2, down: 0 }), 'تقدّمت في بُعد واحد، وثبتّ في بُعدين.');
  assertEquals(growthSummaryAr({ up: 0, same: 3, down: 11 }, 'staff'), 'ثبت في 3 أبعاد، وتراجع في 11 بُعدًا.');
  assertEquals(growthSummaryAr({ up: 0, same: 0, down: 0 }), '');
});

Deno.test('ملف النسخة: من لقطتها وببصمتها، وشكل الحقول من الحية، وللمراجع والإدارة وحدهما', async () => {
  const live = { meta: { ref: 'MI-CP-1', status: 'approved', participant: { name: 'قائد التجربة' }, readiness: 90 }, rubric: [{ key: 'k' }],
    sections: [{ key: 'raid', title: 'المخاطر الحية', icon: '⚑', dimension: 'milestone', fields: [{ key: 'risk', label: 'الخطر الحي', type: 'textarea', value: 'نص اليوم' }] }] };
  const v = { id: V1, version: 1, kind: 'submit', created_at: '2026-11-01T00:00:00Z', fingerprint: 'AAAA-BBBB-CCCC-DDDD', snapshot: { ...SNAP, sections: [...SNAP.sections, { key: 'old', title: 'فصل قديم', fields: [{ key: 't', label: 'جدول', value: [['أ', 'ب']] }] }] } };
  const doc: any = versionDoc(live, v, { label: 'التقديم', review: { scores: ALL(3), score: 75 } });
  assertEquals([doc.meta.status, doc.meta.status_title, doc.meta.readiness, doc.meta.saved.fingerprint, doc.meta.saved.version], ['saved', 'التقديم', null, 'AAAA-BBBB-CCCC-DDDD', 1]);
  assertEquals(doc.summary, 'خلاصة النسخة الأولى');
  assertEquals(doc.sections[0].fields[0], { key: 'risk', label: 'الخطر', type: 'textarea', columns: null, value: 'تأخر الموافقات' });
  assertEquals([doc.sections[0].icon, doc.sections[1].fields[0].type], ['⚑', 'table']);
  assertEquals([doc.review.score, doc.checks, doc.decisions], [75, [], []]);
  assert(DOC_SAVED_AR.closing('التقديم', '1 نوفمبر 2026').includes('التقديم'));
  // الخادم
  world();
  const out: any = await withNet(() => X.adminSavedDoc(admin, { participant_id: P, version_id: V1 }));
  assertEquals([out.doc.meta.status, out.doc.meta.saved.label, out.doc.summary], ['saved', 'التقديم', 'خلاصة النسخة الأولى']);
  await assertRejects(() => withNet(() => X.adminSavedDoc(admin, { participant_id: P, version_id: U(979999) })), Error, 'النسخة غير موجودة');
});

const firstRow = (over: Row = {}) => ({ id: U(970050), participant_id: P, version_id: V1, kind: 'expert', decision: 'accept', scores: ALL(3), score: 75, rubric: appliedRubric(RUBRIC, null), author: 'a@example.sa', created_at: '2026-11-02T00:00:00Z', ...over });
const heldCap = (review: Row) => ({ status: 'accepted', scores: ALL(3), notes: {}, score: 75, reviewed_at: '2026-11-02T00:00:00Z', doc_options: { review: { held_at: '2026-11-02T00:00:00Z', ...review } } });
const PENDING = { status: 'pending', triggers: ['borderline'], at: '2026-11-02T00:00:00Z' };

Deno.test('قرار التظلم من لوحته يحسم الرأي الثاني المعلق ويعتمد الوثيقة، فلا يلزم قرار ثانٍ', async () => {
  const t = world({ cap: heldCap({ second: PENDING, appeal: { status: 'open', reason: 'سبب التظلم مكتوب بطول كاف', at: '2026-11-03T00:00:00Z' } }), extra: { capstone_assessments: [firstRow()] } });
  await withNet(() => X.adminAppeal(admin, { participant_id: P, decision: 'uphold', note: 'الدرجة تعكس الوثيقة بوضوح' }));
  const r = t.capstones[0].doc_options.review;
  assertEquals([r.appeal.status, r.second.status, r.second.outcome, r.second.via], ['upheld', 'decided', 'keep', 'appeal']);
  assertEquals(t.capstones[0].status, 'approved');
  await assertRejects(() => withNet(() => X.adminSecondDecide(boss, { participant_id: P, decision: 'keep', note: 'قرار مكرر بعد التظلم' })), Error, SJ.SECOND_AR.nothingToDecide);
});

Deno.test('إطفاء الرأي الثاني بعد علامة معلقة: تُقرر وتُعتمد ولا تبقى معلقة، ولا تؤهل وثيقة بلا علامة', async () => {
  const t = world({ settings: { second_opinion: false }, cap: heldCap({ second: PENDING }), extra: { capstone_assessments: [firstRow()] } });
  const g: any = await X.adminGet({ participant_id: P }, admin);
  assertEquals([g.second.enabled, g.second.pending, g.second.can_decide, g.second.can_request], [false, true, true, true]);
  await withNet(() => X.adminSecondDecide(boss, { participant_id: P, decision: 'keep', note: 'الدرجة تعكس الوثيقة بوضوح' }));
  assertEquals([t.capstones[0].status, t.capstones[0].doc_options.review.second.status], ['approved', 'decided']);
  // بلا علامة والمفتاح مطفأ: لا قرار
  const t2 = world({ settings: { second_opinion: false }, cap: heldCap({}), extra: { capstone_assessments: [firstRow()] } });
  await assertRejects(() => withNet(() => X.adminSecondDecide(boss, { participant_id: P, decision: 'keep', note: 'قرار بلا علامة ولا مفتاح' })), Error, SJ.SECOND_AR.notEligible);
  assertEquals(t2.capstones[0].status, 'accepted');
});

Deno.test('القبول الجديد المعتمد فورًا يحفظ طيّ العلامة القديمة، ولو أُطفئ المفتاح، واللوحة لا تؤهل المعتمدة', async () => {
  for (const second_opinion of [true, false]) {
    const t = world({ settings: { second_opinion }, cap: { status: 'submitted', doc_options: { review: { second: { ...PENDING, triggers: ['ai_gap'] } } } }, extra: { capstone_assessments: [firstRow()] } });
    await withNet(() => X.adminReview(admin, { participant_id: P, decision: 'accept', scores: ALL(4) }));
    assertEquals(t.capstones[0].status, 'approved');
    assertEquals(t.capstones[0].doc_options.review.second.status, 'superseded', `المفتاح ${second_opinion}`);
    const g: any = await X.adminGet({ participant_id: P }, admin);
    assertEquals([g.second?.pending, g.second?.eligible, g.second?.can_request], [false, false, false]);
  }
  // أثر معلق قديم على وثيقة معتمدة (قبل هذا الإصلاح): لا يُعرض معلقًا ولا يُطلب له رأي
  world({ cap: { status: 'approved', score: 75, doc_options: { review: { second: PENDING } } }, extra: { capstone_assessments: [firstRow()] } });
  const g: any = await X.adminGet({ participant_id: P }, admin);
  assertEquals([g.second.pending, g.second.eligible, g.second.can_decide], [false, false, false]);
});

Deno.test('الخبير الثاني يُتحقق من رأيه بالمعيار الذي عُرض عليه، لا بمعيار البرنامج إن تغيّر بعده', async () => {
  const shown = appliedRubric(RUBRIC, null);
  const custom = [{ key: 'new_a', title: 'معيار جديد أ', anchors: ['1', '2', '3', '4'] }, { key: 'new_b', title: 'معيار جديد ب', anchors: ['1', '2', '3', '4'] }, { key: 'new_c', title: 'معيار جديد ج', anchors: ['1', '2', '3', '4'] }];
  const t = world({ settings: { rubric: custom }, cap: heldCap({ second: PENDING }), extra: {
    capstone_assessments: [firstRow({ rubric: shown })],
    capstone_second_opinions: [{ id: U(970060), participant_id: P, version_id: V1, first_id: U(970050), triggers: ['borderline'], expert_id: E2, status: 'open', due_date: '2026-12-30', created_at: '2026-11-04T00:00:00Z' }],
  } });
  const view: any = await withNet(() => S.xpSecondGet(t.experts[1], { id: U(970060) }));
  assertEquals(view.rubric.map((r: Row) => r.key), KEYS);
  await withNet(() => S.xpSecondSubmit(t.experts[1], { id: U(970060), scores: ALL(2), note: 'رأي مستقل' }));
  const op = t.capstone_assessments.find((a) => a.kind === 'second') as Row;
  assertEquals(Object.keys(op.scores).sort(), [...KEYS].sort());
});
