// «رأي المشاركين في أيام التدريب» في تقرير الأثر: من يُعد فيه، وما لا تكشفه خلاصة جهة وحدها (impact.ts adminReport)
import './_test_env.ts';
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
import { adminReport } from './impact.ts';

type Row = Record<string, any>;
const REQ = 'react', A = 'org-a', B = 'org-b';
const config = { questions: 'ما مدى إفادتك؟\n(نص) ما أكثر ما أفادك؟' };

/** people: [الجهة، خصائص الحساب] لكل من أجاب */
async function reaction(people: [string | null, Row?][], b: Row = {}) {
  const participants = people.map(([organization_id, o], i) => ({ id: `p${String(i).padStart(3, '0')}`, full_name: `مشارك ${i}`, organization_id, is_demo: false, is_test: false, merged_into: null, ...o }));
  const f = installFake({
    participants, stage_requirements: [{ id: REQ, code: 'T-REACT', kind: 'survey', config }], assessments: [], raters: [], app_settings: [],
    participant_requirements: participants.map((p, i) => ({ participant_id: p.id, requirement_id: REQ, answers: { q1: 4, q2: `رأي ${i}` } })),
  }, { embed: (table, row, t) => (table === 'participant_requirements' ? { participants: t.participants.find((p) => p.id === row.participant_id) } : null) });
  try { return (await adminReport(b)).reaction as any; } finally { f.restore(); }
}
const many = (n: number, org: string | null, o?: Row) => Array.from({ length: n }, () => [org, o] as [string | null, Row?]);

Deno.test('حساب العرض والاختبار والمدموج خارج العدد: لا يبلغ بهم الحد', async () => {
  const r = await reaction([...many(4, A), ...many(1, A, { is_test: true }), ...many(1, A, { is_demo: true }), ...many(1, A, { merged_into: 'p000' })]);
  assertEquals([r.n, r.min, r.questions], [4, 5, []]);
});

Deno.test('خلاصة جهة وحدها: تُعرض حين بلغت كل جهة الحد، وتُحجب حين تكشف بالطرح جهة أجاب منها قليل', async () => {
  const fine = await reaction([...many(6, A), ...many(5, B)], { organization_id: A });
  assertEquals([fine.n, fine.split ?? false, fine.questions[0].mean, fine.questions[1].texts.length], [6, false, 4, 6]);
  const people = [...many(6, A), ...many(5, B), ...many(2, null)];
  const split = await reaction(people, { organization_id: A });
  assertEquals([split.n, split.split, split.questions], [6, true, []]);
  assertEquals((await reaction(people)).n, 13);
  assertEquals((await reaction(people)).questions[0].mean, 4);
});
