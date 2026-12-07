// نتيجة اللجنة استشارية (T-04): الحكم من مسار القرار وحده. latestScored لا يُرجع نتيجة اللجنة ولا تجاوزها،
// وإغلاق اللجنة وتجاوز الإدارة لا يمسان capstones.score ولا نتيجة الاجتياز (computeFinal)، وعرض المشارك موسوم استشاريًّا
import './_test_env.ts';
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const X = await import('./capstone.ts');
const PN = await import('./panel.ts');
const { participantPanelView, PANEL_ROLE } = await import('./panel.js');
const { latestScored } = await import('./capstone-journey.js');
const { RUBRIC } = await import('./capstone.js');
const { computeFinal } = await import('./final.js');
const { PANEL_ADVISORY_AR } = await import('./labels.js');
const { printedReview } = await import('./capstone-versions.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(990001), C = U(990010), V1 = U(990020), PR = U(990030), E1 = U(990040), E2 = U(990041);
const ALL = (n: number) => Object.fromEntries(RUBRIC.map((r: Row) => [r.key, n]));
const at = (d: string) => `2026-12-0${d}T00:00:00Z`;
const row = (o: Row) => ({ kind: 'expert', author_role: 'expert', scores: ALL(3), score: 75, created_at: at('1'), ...o });

Deno.test('latestScored: أحدث قرار رسمي وحده، ولا تتقدم عليه نتيجة اللجنة ولا تجاوزها', () => {
  const official = row({ decision: 'accept', score: 70 });
  const close = row({ kind: 'panel', decision: 'panel_close', author_role: 'panel', score: 90, created_at: at('3') });
  const over = row({ kind: 'panel', decision: 'override', author_role: 'admin', score: 95, created_at: at('4') });
  assertEquals(latestScored([official, close, over]), official);
  // بلا قرار رسمي: لا حكم، فلا تحل نتيجة اللجنة محل قرار غائب
  assertEquals(latestScored([close, over]), null);
});

Deno.test('عرض المشارك: النتيجة موسومة استشارية، والتجاوز يحل محل الإغلاق في العرض وحده', () => {
  const close = { kind: 'panel', decision: 'panel_close', author_role: PANEL_ROLE, score: 80, meta: {}, created_at: at('2') };
  const over = { kind: 'panel', decision: 'override', author_role: PANEL_ROLE, score: 60, meta: { reason: 'سبب' }, created_at: at('3') };
  const v: any = participantPanelView([close, over], true);
  assertEquals([v.state, v.advisory, v.score], ['closed', true, 60]);
  assertEquals(PANEL_ADVISORY_AR.tag, 'استشارية');
});

const expert = (id: string, email: string) => ({ id, email, full_name: email, status: 'active', roles: ['advisor'] });
const asg = (id: string, e: string) => ({
  id, participant_id: P, version_id: V1, cohort_id: C, expert_id: e, status: 'assigned', due_date: at('8'),
  settings_snapshot: { per_initiative: 2, review_days: 7, grace_days: 2 }, created_at: at('1'),
});

Deno.test('إغلاق اللجنة فعليًّا ثم تجاوز الإدارة لا يمسان capstones.score ولا نتيجة الاجتياز', async () => {
  const t: Record<string, Row[]> = {
    participants: [{ id: P, full_name: 'قائد', email: 'p@example.sa', is_demo: false, is_test: false, status: 'enrolled', organization_id: null }],
    capstones: [{ id: P, participant_id: P, status: 'approved', revisions: 0, submitted_at: at('1'), score: 62, doc_options: {} }],
    cohorts: [{ id: C, name: 'الدفعة', is_default: true, organization_id: null, starts_on: '2026-01-01', ends_on: null, advisor_expert_id: null, program_id: PR }],
    programs: [{ id: PR, name: 'برنامج', is_default: true, capstone_settings: {}, final_eval: null }],
    enrollments: [], cohort_group_members: [], cohort_groups: [], app_settings: [], audit_log: [],
    capstone_versions: [{ id: V1, participant_id: P, version: 1, kind: 'submit', snapshot: { sections: [] }, created_at: at('1') }],
    capstone_assessments: [], experts: [expert(E1, 'j1@example.sa'), expert(E2, 'j2@example.sa')],
    placements: ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: P, dimension, level: 'intermediate', approved_at: '2026-10-01T00:00:00Z' })),
    cohort_panels: [{ cohort_id: C, enabled: true, seats: 3, per_initiative: 2, review_days: 7, grace_days: 2 }],
    panel_members: [], panel_assignments: [asg(U(1), E1), asg(U(2), E2)],
  };
  installFake(t);
  const finalOf = () => computeFinal([{ key: 'project', value: t.capstones[0].score ?? null }], {}, {}, {});
  const before = structuredClone(t.capstones), f0 = finalOf();
  const real = console.error; console.error = () => {};
  try {
    for (const [email, n] of [['j1@example.sa', 4], ['j2@example.sa', 2]] as const) {
      await X.recordAssessment(t.participants[0], { kind: 'expert', decision: 'accept', scores: ALL(n), score: n * 25, by: email, as: 'panel' });
    }
    await PN.closeItem(V1, 'admin', 'a@example.sa');
    await X.recordAssessment(t.participants[0], { kind: 'panel', decision: 'override', score: 99, note: 'سبب التجاوز هنا', by: 'a@example.sa', as: PANEL_ROLE, versionId: V1, meta: { reason: 'سبب' } });
  } finally { console.error = real; }
  // الإغلاق وقع فعلًا: صف panel_close واحد، ثم صف التجاوز
  assertEquals(t.capstone_assessments.filter((r) => r.kind === 'panel' && r.decision === 'panel_close').length, 1);
  assertEquals(t.capstone_assessments.some((r) => r.decision === 'override'), true);
  assertEquals(t.capstones, before);
  assertEquals(finalOf(), f0);
  assertEquals(latestScored(t.capstone_assessments), null);
});

Deno.test('الوثيقة المطبوعة: بلا قرار رسمي لا تقييم ولو وُجدت نتيجة لجنة وتجاوز، وبقرار رسمي يُطبع تقييمه', () => {
  const close = row({ kind: 'panel', decision: 'panel_close', author_role: 'panel', score: 90, created_at: at('3') });
  const over = row({ kind: 'panel', decision: 'override', author_role: 'admin', score: 95, created_at: at('4') });
  const judge = row({ decision: 'accept', author_role: 'panel', score: 80, created_at: at('2') });
  assertEquals(printedReview([over, close, judge]), null);
  const official = row({ decision: 'accept', score: 70, created_at: at('5') });
  assertEquals(printedReview([official, over, close, judge]), official);
  assertEquals(printedReview([]), null);
});
