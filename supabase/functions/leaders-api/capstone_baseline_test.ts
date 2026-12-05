// خط أساس الوثيقة ومسيرتها (الوثيقة الحية، المرحلة الأولى، قرار المالك 2026-12-03): تجميد مرة واحدة، و«معاد بناؤه» من أقدم نسخة،
// وإعادة تحديد بسبب يبقي القديم مؤرشفًا، ومسيرة بلا أرقام للمشارك، ومقارنة أي نسختين، ونمو بأسماء المستويات. بقاعدة في الذاكرة
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake, withNet } from './_fake_db.ts';
const X = await import('./capstone.ts');
const J = await import('./capstone-journey.js');
const { RUBRIC } = await import('./capstone.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(980001), C = U(980010), V1 = U(980020), V2 = U(980021), V3 = U(980022);
const admin = { email: 'a@example.sa', role: 'admin' } as any;
const ALL = (n: number) => Object.fromEntries(RUBRIC.map((r: Row) => [r.key, n]));
const snap = (v: string) => ({ summary: '', sections: [{ key: 'problem', title: 'المشكلة', fields: [{ key: 'what', label: 'ما المشكلة', value: v }] }] });

function world(versions: Row[] = [], over: Row = {}, fail: ((t: string, op: any) => any) | null = null) {
  const tables: Record<string, Row[]> = {
    participants: [{ id: P, full_name: 'قائد', email: 'p1@example.sa', is_demo: false, is_test: false, status: 'enrolled', organization_id: null }],
    capstones: [{ id: P, participant_id: P, status: 'submitted', revisions: 0, submitted_at: '2026-11-01T00:00:00Z', score: null, sponsor_status: null, doc_options: {}, ...over }],
    cohorts: [{ id: C, name: 'العامة', is_default: true, organization_id: null, starts_on: '2026-01-01', ends_on: null, advisor_expert_id: null }],
    enrollments: [], cohort_group_members: [], cohort_groups: [], app_settings: [], model_submissions: [], programs: [], final_evaluations: [],
    audit_log: [], mail_events: [], mail_queue: [], participant_emails: [], participant_notifications: [], participant_mail_prefs: [], points_ledger: [],
    capstone_versions: versions, capstone_assessments: [],
    placements: ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: P, dimension, level: 'intermediate', approved_at: '2026-10-01T00:00:00Z' })),
  };
  installFake(tables, {
    embed: (t, r, all) => (t === 'capstones' ? { participants: all.participants.find((x) => x.id === r.participant_id) || null } : null),
    ...(fail ? { fail } : {}),
  });
  return tables;
}
const SUBMITS = () => [
  { id: V1, participant_id: P, version: 1, kind: 'submit', snapshot: snap('أ'), fingerprint: 'F1', created_by: 'p1@example.sa', created_at: '2026-10-05T00:00:00Z' },
  { id: V2, participant_id: P, version: 2, kind: 'submit', snapshot: snap('ب'), fingerprint: 'F2', created_by: 'p1@example.sa', created_at: '2026-11-01T00:00:00Z' },
];
const baselines = (t: Record<string, Row[]>) => t.capstone_versions.filter((v) => v.kind === 'baseline');

Deno.test('«معاد بناؤه»: من أقدم نسخة محفوظة بتاريخها، بعد آخر رقم، ومرة واحدة', async () => {
  const t = world(SUBMITS());
  const b = await X.freezeBaseline(P, { origin: 'rebuilt', by: 'system' });
  assertEquals([b?.version, b?.origin], [3, 'rebuilt']);
  const [row] = baselines(t);
  assertEquals([row.snapshot, row.created_at, row.reason, row.created_by], [snap('أ'), '2026-10-05T00:00:00Z', 'من أقدم نسخة محفوظة', 'system']);
  // auto وrebuilt مرة واحدة: لا خط ثانٍ ولو اعتُمدت البطاقة بعدها
  assertEquals(await X.freezeBaseline(P, { origin: 'auto', by: 'a@x.sa' }), null);
  assertEquals(baselines(t).length, 1);
});

Deno.test('التسليم الأول بلا نسخ قبله: خط الأساس منه (fallback)، والقرار يُربط بنسخة التسليم لا بالخط', async () => {
  const t = world([]);
  await X.freezeBaseline(P, { origin: 'rebuilt', by: 'system', fallback: snap('أول') });
  await X.recordVersion(P, 'submit', snap('أول'), 'p1@example.sa');
  assertEquals(t.capstone_versions.map((v) => [v.version, v.kind]), [[1, 'baseline'], [2, 'submit']]);
  await withNet(() => X.adminReview(admin, { participant_id: P, decision: 'return', note: 'وضّح المؤشر' }));
  const sub = t.capstone_versions.find((v) => v.kind === 'submit');
  assertEquals(t.capstone_assessments.map((a) => [a.decision, a.version_id === sub!.id]), [['return', true]]);
  // «ما تغيّر منذ السابقة» يتجاهل الخط: تسليم واحد فلا فرق
  assertEquals(await X.changesFor(P), null);
});

Deno.test('تعذّر التجميد قبل الترحيل لا يرمي، وإعادة التحديد ترمي لأنها قرار مكتوب', async () => {
  world(SUBMITS(), {}, (table, op) => (table === 'capstone_versions' && op.kind === 'insert' ? { code: '23514', message: 'kind check' } : null));
  assertEquals(await X.freezeBaseline(P, { origin: 'auto', by: 'a@x.sa' }), null);
  await assertRejects(() => X.adminBaselineReset(admin, { participant_id: P, reason: 'تغيّر نطاق المبادرة جذريًا', from: V1 }), Error, 'خط الأساس');
});

Deno.test('إعادة تحديد خط الأساس: سبب إلزامي، ونسخة جديدة، والقديم مؤرشف لا يُحذف، والمقارنة الافتراضية من الجديد', async () => {
  const t = world(SUBMITS());
  await X.freezeBaseline(P, { origin: 'rebuilt', by: 'system' });
  await assertRejects(() => X.adminBaselineReset(admin, { participant_id: P, reason: 'قصير', from: V2 }), Error, 'سبب');
  const r: any = await X.adminBaselineReset(admin, { participant_id: P, reason: 'تغيّر نطاق المبادرة جذريًا', from: V2 });
  assertEquals(baselines(t).map((v) => [v.origin, v.version]), [['rebuilt', 3], ['reset', 4]]);
  const items = r.journey.items.filter((x: Row) => x.key === 'baseline');
  assertEquals(items.map((x: Row) => x.tags), [[J.JOURNEY_AR.rebuilt, J.JOURNEY_AR.archived], []]);
  assertEquals(r.journey.baseline.origin, 'reset');
  assertEquals([r.compare.from.id, r.compare.to.id], [baselines(t)[1].id, V2]);
  assertEquals(r.compare.chapters, []);
  assert(t.audit_log.some((x) => x.action === 'capstone.baseline-reset' && x.after?.reason === 'تغيّر نطاق المبادرة جذريًا'));
  await assertRejects(() => X.adminBaselineReset(admin, { participant_id: P, reason: 'تغيّر نطاق المبادرة جذريًا', from: U(1) }), Error, 'غير موجودة');
});

Deno.test('مقارنة أي نسختين بأي ترتيب، ورفض نسخة لا تخص المشارك', async () => {
  world(SUBMITS());
  const c: any = await X.compareFor(P, V2, V1);
  assertEquals([c.from.label, c.to.label], ['التسليم بعد التعديل', 'التسليم']);
  assertEquals(c.chapters[0].fields[0], { key: 'what', label: 'ما المشكلة', before: 'ب', after: 'أ' });
  await assertRejects(() => X.compareFor(P, V1, U(5)), Error, 'غير موجودة');
});

Deno.test('تقييم خط الأساس بالمعيار نفسه، والنمو للمشارك بأسماء المستويات بعد الاعتماد وحده، بلا أرقام ولا رأي آلي', async () => {
  const t = world([...SUBMITS(), { id: V3, participant_id: P, version: 3, kind: 'approve', snapshot: snap('ب'), fingerprint: 'F3', created_at: '2026-11-10T00:00:00Z' }], { status: 'approved' });
  await assertRejects(() => X.adminBaselineAssess(admin, { participant_id: P, scores: ALL(1) }), Error, 'لا خط أساس');
  await X.freezeBaseline(P, { origin: 'rebuilt', by: 'system' });
  await assertRejects(() => X.adminBaselineAssess(admin, { participant_id: P, scores: { strategy: 1 } }), Error, 'قيّم بُعد');
  const r: any = await X.adminBaselineAssess(admin, { participant_id: P, scores: ALL(1) });
  const base = baselines(t)[0];
  assertEquals(t.capstone_assessments.map((a) => [a.kind, a.decision, a.version_id === base.id, a.author_role]), [['expert', 'baseline', true, 'admin']]);
  assertEquals(r.journey.baseline.scores, ALL(1));
  // حكم القبول ورأي آلي على النسخة نفسها: الآلي لا يصل المشارك ولا يدخل النمو
  t.capstone_assessments.push({ id: U(7), participant_id: P, version_id: V2, kind: 'expert', decision: 'accept', scores: { ...ALL(3), [RUBRIC[0].key]: 1 }, score: 70, rubric: t.capstone_assessments[0].rubric, rubric_fingerprint: t.capstone_assessments[0].rubric_fingerprint, author: 'x@x.sa', author_role: 'advisor', created_at: '2026-11-05T00:00:00Z' });
  t.capstone_assessments.push({ id: U(8), participant_id: P, version_id: V2, kind: 'ai', decision: 'suggest', scores: ALL(4), rubric: [], rubric_fingerprint: 'AI', created_at: '2026-11-06T00:00:00Z' });
  const me: any = await X.journey({ id: P });
  const keys = me.journey.items.map((x: Row) => x.key);
  assertEquals(keys, ['baseline', 'submit', 'resubmit', 'accept', 'approve']);
  for (const x of me.journey.items) assertEquals(Object.keys(x).sort(), ['at', 'key', 'label']);
  // «تطور وثيقتك» (المرحلة 5 من تقرير خبراء الوثيقة): من أول تقديم، وخط الأساس المعاد بناؤه من أول تقديم مرساته هنا
  const g = me.journey.growth;
  assertEquals([g.rounds, g.changed], [1, 1]);
  assert(g.line_ar.startsWith('قدّمتها أول مرة في'));
  assertEquals(g.levels.dims.length, RUBRIC.length);
  assertEquals(g.levels.dims[0], { key: RUBRIC[0].key, title: RUBRIC[0].title, from: 'دون المطلوب', to: 'دون المطلوب', trend: 'same' });
  assertEquals(g.levels.dims[1].to, 'متقن');
  assertEquals(g.levels.dims[1].trend, 'up');
  assert(!JSON.stringify(me).match(/"(version|score|from_n|to_n|id)"/), 'لا أرقام ولا معرّفات للمشارك');
  // الفريق يرى الرأي الآلي محطة، والرقمين، وتطابق المعيار
  const staff: any = await X.docJourneyFor(P, 'staff');
  assert(staff.items.some((x: Row) => x.kind === 'ai'));
  assertEquals([staff.growth.same_standard, staff.growth.dims[1].from_n, staff.growth.dims[1].to_n], [true, 1, 3]);
  // قبل الاعتماد: لا نمو للمشارك
  t.capstones[0].status = 'submitted';
  const before: any = (await X.journey({ id: P })).journey;
  assertEquals([before.growth, before.growth_later], [null, true], 'سطر «بعد اعتمادها» لمن قدّم ولم تُعتمد');
  assertEquals(me.journey.growth_later, false);
  // لم يُقدّم بعد: لا وعد بتطور
  for (let i = t.capstone_versions.length - 1; i >= 0; i--) if (t.capstone_versions[i].kind === 'submit') t.capstone_versions.splice(i, 1);
  assertEquals(((await X.journey({ id: P })) as any).journey.growth_later, false);
});

Deno.test('قبل الترحيل: المسيرة تُقرأ بلا وسم، وبلا سجل تقييمات تبقى النسخ وحدها', async () => {
  world(SUBMITS(), {}, (table, op) => {
    if (table === 'capstone_versions' && op.kind === 'select' && String(op.cols).includes('origin')) return { code: '42703', message: 'column origin does not exist' };
    if (table === 'capstone_assessments') return { code: 'PGRST205', message: 'not found' };
    return null;
  });
  const j: any = await X.docJourneyFor(P, 'staff');
  assertEquals(j.items.map((x: Row) => x.key), ['submit', 'resubmit']);
  assertEquals(j.pair, { from: V1, to: V2 });
  assertEquals(j.baseline, null);
});
