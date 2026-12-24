// مؤشر الجدية الناقص (تصور إثبات المستوى، المرحلة أ1): يُحسب لكل المختارين للاعتماد الجماعي لا لأول 25، ومن تعذّر حسابه
// يُستبقى بسببه، وقراءة متعذّرة لا تُحفظ حكمًا ناقصًا
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const { approveBulk, baselineProgress } = await import('./admin.ts');
const { saveEffort } = await import('./effort.ts');

const N = 30;
const DIMS = ['milestone', 'impact', 'leadership'];
const pid = (i: number) => `22222222-2222-4222-8222-${String(i).padStart(12, '0')}`;
const questions = Array.from({ length: 14 }, (_, i) => ({ id: `q${i}`, instrument_id: 'i5', dimension: 'milestone', code: `M-K${i}`, tier: 'knowledge', kind: 'choice', active: true, sort: i, form: null,
  options: [{ label: 'أ', score: 4 }, { label: 'ب', score: 0 }] }));
const T0 = Date.parse('2026-12-20T06:00:00Z');
const seed = () => ({
  instruments: [{ id: 'i5', key: 'baseline-v5', kind: 'baseline', active: true, version: 5 }], questions, app_settings: [], placement_model: [], email_log: [], audit_log: [],
  participants: Array.from({ length: N }, (_, i) => ({ id: pid(i), full_name: `م${i}`, email: `p${i}@example.sa`, status: 'pending_approval', is_demo: false, placements: DIMS.map((dimension) => ({ dimension, level: 'beginner' })) })),
  assessments: Array.from({ length: N }, (_, i) => ({ id: `a${i}`, participant_id: pid(i), instrument_id: 'i5', status: 'submitted', started_at: new Date(T0).toISOString(), submitted_at: new Date(T0 + 15 * 60000).toISOString(), form: null, effort: null })),
  assessment_answers: Array.from({ length: N }, (_, i) => questions.map((q, j) => ({ assessment_id: `a${i}`, question_id: q.id, value: { k: j % 2 }, score: 0, answered_at: new Date(T0 + (j + 1) * 60000).toISOString() }))).flat(),
  assessment_results: Array.from({ length: N }, (_, i) => DIMS.map((dimension) => ({ assessment_id: `a${i}`, dimension, knowledge_pct: 20, skill_pct: 20, behavior_pct: 20 }))).flat(),
});
const embed = (table: string, row: any, t: any) => (table === 'assessments' ? { instruments: t.instruments.find((i: any) => i.id === row.instrument_id) }
  : table === 'assessment_answers' ? { questions: questions.find((q) => q.id === row.question_id) } : null);
const ids = Array.from({ length: N }, (_, i) => pid(i));
const admin = { email: 'admin@example.sa', role: 'admin', method: 'passkey' } as any;
const heldKeys = (r: any) => r.held.flatMap((h: any) => h.holds.map((x: any) => x.key));

Deno.test('الاعتماد الجماعي يحسب المؤشر الناقص لكل المختارين، والقائمة على حدها', async () => {
  installFake(seed() as any, { embed });
  const list = Object.values(await baselineProgress(ids));
  assertEquals(list.filter((x: any) => x.effort).length, 25);
  const t = seed();
  installFake(t as any, { embed });
  const r = await approveBulk(admin, { participant_ids: ids, dry_run: true } as any) as any;
  assert(!heldKeys(r).includes('effort_unknown'), JSON.stringify(r.held[0]));
  assertEquals(t.assessments.filter((a: any) => a.effort).length, N);
});

Deno.test('من تعذّر حساب مؤشره يُستبقى بسببه، ولا يُحفظ له حكم', async () => {
  const t = seed();
  const fail = (table: string, op: any) => (table === 'assessment_answers' && String(op.cols).includes('answered_at') ? { message: 'x' } : null);
  installFake(t as any, { embed, fail });
  await assertRejects(() => saveEffort(t.assessments[0] as any));
  const r = await approveBulk(admin, { participant_ids: ids, dry_run: true } as any) as any;
  assertEquals([r.ready.length, r.held.length], [0, N]);
  assert(heldKeys(r).includes('effort_unknown'));
  assert(t.assessments.every((a: any) => a.effort === null));
});
