// لجنة التحكيم (التصور 2026-12-06، المرحلة الأولى): الثابت عبر القاعدة في الذاكرة. اللجنة المطفأة لا تغيّر شيئًا،
// والمفعّلة بأي عدد تسليمات (0 و1 وk) لا تمس الحكم الحالي في capstones ولا مدخلات computeFinal، فلا 409 بسببها،
// وكل بند مسند يصل حالة نهائية: تجميع كامل، أو مؤقت يُنشر بعد 72 ساعة، أو عودة إلى المقرّر الواحد بلا درجة تلقائية
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const X = await import('./capstone.ts');
const PN = await import('./panel.ts');
const { panelCurrent } = await import('./panel.js');
const { RUBRIC } = await import('./capstone.js');
const { computeFinal } = await import('./final.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(980001), C = U(980010), V1 = U(980020), PR = U(980030), E1 = U(980040), E2 = U(980041), E3 = U(980042);
const ALL = (n: number) => Object.fromEntries(RUBRIC.map((r: Row) => [r.key, n]));
const expert = (id: string, email: string) => ({ id, email, full_name: email, status: 'active', roles: ['advisor'] });
// الأساس نسبي لليوم: الربط عند التسليم يخطو بالساعة الحقيقية، فأساس ثابت يجعل المهلة منقضية بعد تاريخه ويُفشل الاختبار (حدث 2026-12-08)
const D = 86400000;
const T0 = Math.floor(Date.now() / D) * D - D;
const asg = (id: string, e: string) => ({
  id, participant_id: P, version_id: V1, cohort_id: C, expert_id: e, status: 'assigned', due_date: new Date(T0 + 7 * D).toISOString(),
  settings_snapshot: { per_initiative: 2, review_days: 7, grace_days: 2 }, created_at: new Date(T0).toISOString(),
});

function world(o: { panel?: Row | null; assignments?: Row[] } = {}) {
  const tables: Record<string, Row[]> = {
    participants: [{ id: P, full_name: 'قائد', email: 'p@example.sa', is_demo: false, is_test: false, status: 'enrolled', organization_id: null }],
    capstones: [{ id: P, participant_id: P, status: 'submitted', revisions: 0, submitted_at: '2026-11-01T00:00:00Z', score: null, doc_options: {} }],
    cohorts: [{ id: C, name: 'الدفعة', is_default: true, organization_id: null, starts_on: '2026-01-01', ends_on: null, advisor_expert_id: null, program_id: PR }],
    programs: [{ id: PR, name: 'برنامج', is_default: true, capstone_settings: {}, final_eval: null }],
    enrollments: [], cohort_group_members: [], cohort_groups: [], app_settings: [], audit_log: [],
    capstone_versions: [{ id: V1, participant_id: P, version: 1, kind: 'submit', snapshot: { sections: [] }, created_at: '2026-11-01T00:00:00Z' }],
    capstone_assessments: [],
    experts: [expert(E1, 'j1@example.sa'), expert(E2, 'j2@example.sa'), expert(E3, 'j3@example.sa')],
    placements: ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: P, dimension, level: 'intermediate', approved_at: '2026-10-01T00:00:00Z' })),
    cohort_panels: o.panel === null ? [] : [{ cohort_id: C, enabled: true, seats: 3, per_initiative: 2, review_days: 7, grace_days: 2, ...(o.panel || {}) }],
    panel_members: [], panel_assignments: o.assignments || [],
  };
  installFake(tables);
  return tables;
}
const quiet = async <T>(fn: () => Promise<T>) => { const real = console.error; console.error = () => {}; try { return await fn(); } finally { console.error = real; } };
const judge = (t: Record<string, Row[]>, email: string, n: number) =>
  quiet(() => X.recordAssessment(t.participants[0], { kind: 'expert', decision: 'accept', scores: ALL(n), score: n * 25, by: email, as: 'panel' }));
const closes = (t: Record<string, Row[]>) => t.capstone_assessments.filter((r) => r.kind === 'panel' && r.decision === 'panel_close');
// مدخلات computeFinal من الحكم الحالي: لا تتغير باللجنة، فالنتيجة نفسها ولا رمي
const finalOf = (t: Record<string, Row[]>) => computeFinal([{ key: 'project', value: t.capstones[0].score ?? null }], {}, {}, {});

Deno.test('مطفأة: تقييم الخبير والنبضة بلا أي أثر للجنة', async () => {
  const t = world({ panel: null });
  const before = structuredClone(t.capstones);
  await judge(t, 'j1@example.sa', 3);
  assertEquals(t.capstone_assessments.length, 1);
  assertEquals(t.panel_assignments.length, 0);
  assertEquals(t.audit_log.filter((a) => String(a.action).startsWith('panel.')).length, 0);
  assertEquals((await PN.tick(T0 + 30 * D) as Row).versions, 0);
  assertEquals(t.capstones, before);
});

Deno.test('n=k: سلّم الجميع فأُغلق مرة واحدة كاملًا، والحكم الحالي لم يُمس', async () => {
  const t = world({ assignments: [asg(U(1), E1), asg(U(2), E2)] });
  const before = structuredClone(t.capstones);
  const f0 = finalOf(t);
  await judge(t, 'j1@example.sa', 4);
  assertEquals(t.panel_assignments.find((a) => a.id === U(1))?.status, 'submitted');
  assertEquals(closes(t).length, 0);
  await judge(t, 'j2@example.sa', 2);
  assertEquals(closes(t).length, 1);
  const c = closes(t)[0];
  assertEquals([c.score, c.meta.n, c.meta.confidence, c.meta.provisional_until, c.author_role], [75, 2, 'full', null, 'panel']);
  assertEquals(panelCurrent(t.capstone_assessments), c);
  // الإغلاق مرة واحدة
  assertEquals((await quiet(() => PN.closeItem(V1, 'admin', 'a@example.sa')) as Row).already, true);
  await quiet(() => PN.tick(T0 + 20 * D));
  assertEquals(closes(t).length, 1);
  assertEquals(t.capstones, before);
  assertEquals(finalOf(t), f0);
  assert(t.audit_log.some((a) => a.action === 'panel.submit' && a.actor_type === 'expert'));
});

Deno.test('n=1: انقضاء المهلة والإضافية يجمّع مؤقتًا يُنشر بعد 72 ساعة', async () => {
  const t = world({ assignments: [asg(U(1), E1), asg(U(2), E2)] });
  const before = structuredClone(t.capstones);
  await judge(t, 'j1@example.sa', 3);
  // عند الاستحقاق: يُعاد المتأخر إلى المجمع ولا إغلاق بعد
  await quiet(() => PN.tick(T0 + 7 * D + 1000));
  assertEquals(t.panel_assignments.find((a) => a.id === U(2))?.status, 'released');
  assertEquals(closes(t).length, 0);
  const end = T0 + 9 * D;
  await quiet(() => PN.tick(end));
  assertEquals(closes(t).length, 1);
  const c = closes(t)[0];
  assertEquals([c.meta.n, c.meta.confidence], [1, 'quorum']);
  assertEquals(c.meta.provisional_until, new Date(end + 72 * 3600 * 1000).toISOString());
  assertEquals(panelCurrent(t.capstone_assessments, end + 71 * 3600 * 1000), null);
  assertEquals(panelCurrent(t.capstone_assessments, end + 72 * 3600 * 1000), c);
  assertEquals(t.capstones, before);
});

Deno.test('n=0: يعود إلى المقرّر الواحد بلا درجة تلقائية ولا توقف', async () => {
  const t = world({ assignments: [asg(U(1), E1), asg(U(2), E2)] });
  const before = structuredClone(t.capstones);
  await quiet(() => PN.tick(T0 + 9 * D));
  assertEquals(closes(t).length, 0);
  assert(t.panel_assignments.every((a) => a.status === 'released'));
  assert(t.audit_log.some((a) => a.action === 'panel.route-single'));
  assertEquals(t.capstones, before);
  // بعد العودة: لا شيء يتكرر
  const n = t.audit_log.length;
  await quiet(() => PN.tick(T0 + 10 * D));
  assertEquals(t.audit_log.length, n);
});

Deno.test('الإطفاء أثناء العمل: يُجمَّع ما سُلّم ويُلغى المفتوح', async () => {
  const t = world({ assignments: [asg(U(1), E1), asg(U(2), E2)] });
  await judge(t, 'j1@example.sa', 4);
  await quiet(() => PN.upsertPanel('a@example.sa', C, { enabled: false }));
  assertEquals(closes(t).length, 1);
  assertEquals(closes(t)[0].meta.reason, 'panel_off');
  assertEquals(t.panel_assignments.find((a) => a.id === U(2))?.status, 'released');
  assertEquals(t.panel_assignments.find((a) => a.id === U(2))?.release_reason, 'panel_off');
});

Deno.test('أول فتح وحده، وتقييم خبير غير مسند لا يُربط', async () => {
  const t = world({ assignments: [asg(U(1), E1)] });
  await PN.markOpened(U(1), E1);
  const first = t.panel_assignments[0].opened_at;
  assert(first);
  await new Promise((r) => setTimeout(r, 5));
  await PN.markOpened(U(1), E1);
  assertEquals(t.panel_assignments[0].opened_at, first);
  await judge(t, 'j3@example.sa', 3);
  assertEquals(t.panel_assignments[0].status, 'assigned');
});
