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

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(990001), C = U(990010), V1 = U(990020), PR = U(990030);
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

Deno.test('إغلاق اللجنة وتجاوز الإدارة لا يمسان capstones.score ولا نتيجة الاجتياز', async () => {
  const t: Record<string, Row[]> = {
    participants: [{ id: P, full_name: 'قائد', email: 'p@example.sa', is_demo: false, is_test: false, status: 'enrolled', organization_id: null }],
    capstones: [{ id: P, participant_id: P, status: 'approved', revisions: 0, submitted_at: at('1'), score: 62, doc_options: {} }],
    cohorts: [{ id: C, name: 'الدفعة', is_default: true, organization_id: null, starts_on: '2026-01-01', ends_on: null, advisor_expert_id: null, program_id: PR }],
    programs: [{ id: PR, name: 'برنامج', is_default: true, capstone_settings: {}, final_eval: null }],
    enrollments: [], cohort_group_members: [], cohort_groups: [], app_settings: [], audit_log: [],
    capstone_versions: [{ id: V1, participant_id: P, version: 1, kind: 'submit', snapshot: { sections: [] }, created_at: at('1') }],
    capstone_assessments: [], experts: [], placements: [],
    cohort_panels: [{ cohort_id: C, enabled: true, seats: 3, per_initiative: 2, review_days: 7, grace_days: 2 }],
    panel_members: [], panel_assignments: [],
  };
  installFake(t);
  const finalOf = () => computeFinal([{ key: 'project', value: t.capstones[0].score ?? null }], {}, {}, {});
  const before = structuredClone(t.capstones), f0 = finalOf();
  const real = console.error; console.error = () => {};
  try {
    await PN.closeItem(V1, 'admin', 'a@example.sa');
    await X.recordAssessment(t.participants[0], { kind: 'panel', decision: 'override', score: 99, note: 'سبب التجاوز هنا', by: 'a@example.sa', as: PANEL_ROLE, versionId: V1, meta: { reason: 'سبب' } });
  } finally { console.error = real; }
  assertEquals(t.capstone_assessments.some((r) => r.decision === 'override'), true);
  assertEquals(t.capstones, before);
  assertEquals(finalOf(), f0);
  assertEquals(latestScored(t.capstone_assessments), null);
});
