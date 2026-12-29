// سجل تقييمات الوثيقة (الوثيقة الحية، المرحلة صفر، قرار المالك 2026-12-03): صف يُضاف مع كل مراجعة أو قرار ولا يُعدَّل،
// مربوط بالنسخة التي قُيّمت وببصمة المعيار، والسلوك القائم (capstones الحكم الحالي) كما هو. بقاعدة في الذاكرة (_fake_db.ts)
import './_test_env.ts';
import { assert, assertEquals, assertThrows } from 'jsr:@std/assert@1.0.19';
import { installFake, withNet } from './_fake_db.ts';
const X = await import('./capstone.ts');
const { assessmentRow, appliedRubric, rubricFingerprint } = await import('./capstone-assessments.js');
const { DOC_SCALE, DOC_SCALE_ID, RUBRIC, RUBRIC_LEVEL_NAMES_AR, rubricScore } = await import('./capstone.js');
const { RUBRIC_SCALE } = await import('./labels.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(990001), C = U(990010), V1 = U(990020);
const admin = { email: 'a@example.sa', role: 'admin' } as any;
const ALL = (n: number) => Object.fromEntries(RUBRIC.map((r: Row) => [r.key, n]));

function world(over: Row = {}, extra: Record<string, Row[]> = {}, fail: ((t: string, op: any) => any) | null = null) {
  const tables: Record<string, Row[]> = {
    participants: [{ id: P, full_name: 'قائد', email: 'p1@example.sa', is_demo: false, is_test: false, status: 'enrolled', organization_id: null }],
    capstones: [{ id: P, participant_id: P, status: 'submitted', revisions: 0, submitted_at: '2026-11-01T00:00:00Z', score: null, sponsor_status: null, doc_options: {}, ...over }],
    cohorts: [{ id: C, name: 'العامة', is_default: true, organization_id: null, starts_on: '2026-01-01', ends_on: null, advisor_expert_id: null }],
    enrollments: [], cohort_group_members: [], cohort_groups: [], app_settings: [], model_submissions: [], programs: [], final_evaluations: [],
    audit_log: [], mail_events: [], mail_queue: [], participant_emails: [], participant_notifications: [], participant_mail_prefs: [], points_ledger: [],
    capstone_versions: [{ id: V1, participant_id: P, version: 1, kind: 'submit', snapshot: { summary: '', sections: [] }, fingerprint: 'X' }],
    capstone_assessments: [],
    placements: ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: P, dimension, level: 'intermediate', approved_at: '2026-10-01T00:00:00Z' })),
    ...extra,
  };
  installFake(tables, {
    embed: (t, r, all) => (t === 'capstones' ? { participants: all.participants.find((x) => x.id === r.participant_id) || null } : null),
    ...(fail ? { fail } : {}),
  });
  return tables;
}

Deno.test('أسماء المستويات واحدة للخبير والإدارة، وسلّم الوثيقة من معادلتها', () => {
  assertEquals([...RUBRIC_LEVEL_NAMES_AR], RUBRIC_SCALE.levels.map((l: Row) => l.ar));
  assertEquals(DOC_SCALE.map((l: Row) => l.pct), [25, 50, 75, 100]);
  // بُعد واحد أو كل الأبعاد بمستوى n: الدرجة نسبة المستوى في السلّم المعروض، فلا يفترقان
  for (const l of DOC_SCALE) assertEquals(rubricScore(ALL(l.n)), l.pct);
});

Deno.test('صف التقييم: درجات صحيحة وحدها، وبصمة تتغير بتغير المعيار أو الوزن، وأنواع وقرارات محصورة', () => {
  const rubric = RUBRIC.map((r: Row) => ({ key: r.key, title: r.title, dimension: r.dimension, anchors: r.anchors }));
  const row = assessmentRow({ participantId: P, versionId: V1, kind: 'expert', decision: 'accept', scores: { ...ALL(3), junk: 9 }, notes: { strategy: '  جيد ', x: '' }, score: 75, rubric, weighted: 'impact', scale: DOC_SCALE_ID, by: 'a@x.sa', as: 'advisor' });
  assertEquals(row.scores, ALL(3));
  assertEquals(row.notes, { strategy: 'جيد' });
  assertEquals([row.kind, row.decision, row.version_id, row.author, row.author_role, row.scale], ['expert', 'accept', V1, 'a@x.sa', 'advisor', DOC_SCALE_ID]);
  assertEquals(row.rubric.filter((r: Row) => r.weight === 2).map((r: Row) => r.dimension).every((d: string) => d === 'impact'), true);
  const fp = rubricFingerprint(appliedRubric(rubric, 'impact'), DOC_SCALE_ID);
  assertEquals(row.rubric_fingerprint, fp);
  assert(fp !== rubricFingerprint(appliedRubric(rubric, null), DOC_SCALE_ID), 'الوزن يغير البصمة');
  assert(fp !== rubricFingerprint(appliedRubric([{ ...rubric[0], anchors: ['أ', 'ب', 'ج', 'د'] }, ...rubric.slice(1)], 'impact'), DOC_SCALE_ID), 'المراسي تغير البصمة');
  assert(fp !== rubricFingerprint(appliedRubric(rubric, 'impact'), '2:linear'), 'السلّم يغير البصمة');
  assertThrows(() => assessmentRow({ participantId: P, kind: 'robot', decision: 'accept', rubric, scale: DOC_SCALE_ID }));
  assertThrows(() => assessmentRow({ participantId: P, kind: 'expert', decision: 'maybe', rubric, scale: DOC_SCALE_ID }));
});

Deno.test('القبول: الحكم الحالي كما كان، وصف تقييم مربوط بنسخة الإرسال التي قُيّمت لا بنسخة الاعتماد', async () => {
  const t = world();
  await withNet(() => X.adminReview(admin, { participant_id: P, decision: 'accept', scores: ALL(2), notes: { strategy: 'وضح الأثر' }, note: 'خلاصة' }));
  const c = t.capstones[0];
  assertEquals([c.status, c.score], ['approved', 50]);
  assertEquals(t.capstone_assessments.length, 1);
  const a = t.capstone_assessments[0];
  assertEquals([a.kind, a.decision, a.version_id, a.score, a.note, a.author, a.author_role], ['expert', 'accept', V1, 50, 'خلاصة', 'a@example.sa', 'admin']);
  assertEquals(a.scores, c.scores);
  assertEquals(a.notes, { strategy: 'وضح الأثر' });
  assert(a.rubric_fingerprint && a.rubric.length === RUBRIC.length);
  // نسخة الاعتماد تُنشأ بعد الصف، والصف يبقى على نسخة الإرسال
  assertEquals(t.capstone_versions.map((v) => v.kind), ['submit', 'approve']);
});

Deno.test('الإعادة: صف بالملاحظات والخلاصة بلا درجات، والإعادة كما كانت', async () => {
  const t = world();
  await withNet(() => X.adminReview({ email: 'adv@example.sa' } as any, { participant_id: P, decision: 'return', note: 'حسّن الفصل الثالث', notes: { planning: 'المعالم ناقصة' } }, 'system', 'advisor'));
  assertEquals(t.capstones[0].status, 'returned');
  const a = t.capstone_assessments[0];
  assertEquals([a.kind, a.decision, a.scores, a.score, a.version_id, a.author_role], ['expert', 'return', null, null, V1, 'advisor']);
  assertEquals(a.notes, { planning: 'المعالم ناقصة' });
});

Deno.test('تعذّر السجل (قبل الترحيل) لا يُفشل القرار، ويُسجَّل في السجل وحده', async () => {
  const t = world({}, {}, (table, op) => (table === 'capstone_assessments' && op.kind === 'insert' ? { code: 'PGRST205', message: 'not found' } : null));
  const real = console.error;
  const errors: unknown[] = [];
  console.error = (...a: unknown[]) => { errors.push(a); };
  try {
    await withNet(() => X.adminReview(admin, { participant_id: P, decision: 'accept', scores: ALL(4) }));
  } finally { console.error = real; }
  assertEquals([t.capstones[0].status, t.capstones[0].score], ['approved', 100]);
  assert(errors.some((e) => String((e as unknown[])[0]).includes('capstone assessment')));
});

Deno.test('قرار التظلم: الإبقاء يسجل الدرجات القائمة، وإعادة التقييم درجاتها الجديدة، كلاهما بنوع appeal', async () => {
  const appeal = { review: { appeal: { status: 'open', reason: 'سبب التظلم مكتوب بطول كاف', at: '2026-11-03T00:00:00Z' } } };
  // الاعتماد بعد الحسم يقرأ إعداد البرنامج قراءة صارمة، فللعالم برنامجه الافتراضي كما في الإنتاج
  const t = world({ status: 'accepted', scores: ALL(2), notes: {}, score: 50, doc_options: appeal }, { programs: [{ id: U(990030), name: 'برنامج القادة', is_default: true, capstone_settings: null }] });
  await withNet(() => X.adminAppeal(admin, { participant_id: P, decision: 'uphold', note: 'الدرجة تعكس الوثيقة' }));
  // بلا سبب إبقاء آخر تُعتمد فور الحسم (قرار المالك 2026-12-29)، فتُعاد إلى «مقيَّمة» لفحص الحالة الثانية وحدها
  assertEquals(t.capstones[0].status, 'approved');
  Object.assign(t.capstones[0], { status: 'accepted', snapshot: null, approved_at: null, doc_options: appeal });
  await withNet(() => X.adminAppeal(admin, { participant_id: P, decision: 'rescore', note: 'أعيد التقييم بعد المراجعة', scores: ALL(3) }));
  assertEquals(t.capstone_assessments.map((a) => [a.kind, a.decision, a.score]), [['appeal', 'uphold', 50], ['appeal', 'rescore', 75]]);
  assertEquals(t.capstones[0].score, 75);
});
