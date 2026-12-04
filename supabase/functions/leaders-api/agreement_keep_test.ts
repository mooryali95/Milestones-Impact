// اتفاق التعلم (L-13 المرحلة 1): المشروع والراعي مربوطان بالبطاقة (keep). الحفظ لا يقبل قيمتهما من العميل،
// ولا يخزّن قيمة البطاقة فيهما، ويبقي ما كتبه المشارك قبل الربط كما هو
import './_test_env.ts';
const { installFake } = await import('./_fake_db.ts');
import { assertEquals } from 'jsr:@std/assert@1.0.19';
const P = await import('./participant.ts');

const PID = '00000000-0000-4000-8000-0000000000c1';
const PART = { id: PID, email: 'l@x.sa', full_name: 'سارة', is_demo: false, work_scope: null };
const FIELDS = [
  { key: 'project', label: 'مبادرتك', type: 'text', required: false, bind: 'initiative', keep: true },
  { key: 'sponsor', label: 'راعي مبادرتك', type: 'text', required: false, bind: 'sponsor', keep: true },
  { key: 'behaviors', label: 'السلوكان', type: 'textarea', required: false },
];

function setup(prev: Record<string, unknown> | null) {
  const tables: Record<string, any[]> = {
    participants: [PART],
    placements: ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: PID, dimension, level: 'beginner', approved_at: '2026-10-01T00:00:00Z' })),
    learning_models: [
      { id: 'ch', key: 'initiative-charter', dimension: 'leadership', min_level: 'beginner', active: true, sort: 1, fields: [], points: 10 },
      { id: 'la', key: 'learning-agreement', dimension: 'leadership', min_level: 'beginner', active: true, sort: 2, fields: FIELDS, points: 10 },
    ],
    model_submissions: [{ id: 's-ch', participant_id: PID, model_id: 'ch', status: 'reviewed', answers: { title: 'نادي القراءة', sponsor: 'وكيل الخدمات' } },
      ...(prev ? [{ id: 's-la', participant_id: PID, model_id: 'la', status: 'draft', answers: prev }] : [])],
    points_ledger: [], audit_log: [], app_settings: [],
  };
  installFake(tables, { embed: (t, r, all) => (t === 'model_submissions' ? { learning_models: all.learning_models.find((m) => m.id === r.model_id) || null } : null) });
  return tables;
}
const saved = (t: Record<string, any[]>) => t.model_submissions.find((s) => s.model_id === 'la')?.answers;

Deno.test('learning agreement: bound keep fields are never taken from the client nor copied from the card', async () => {
  const t = setup(null);
  await P.modelSave(PART, { id: 'la', answers: { project: 'نادي القراءة', sponsor: 'أي شيء', behaviors: 'أفوض' } });
  const a = saved(t);
  assertEquals(a.behaviors, 'أفوض');
  assertEquals('project' in a, false);
  assertEquals('sponsor' in a, false);
});

Deno.test('learning agreement: what the participant wrote before the binding stays as stored', async () => {
  const t = setup({ project: 'مشروعي القديم' });
  await P.modelSave(PART, { id: 'la', answers: { project: 'محاولة تغيير', sponsor: 'وكيل الخدمات', behaviors: 'أفوض' } });
  const a = saved(t);
  assertEquals(a.project, 'مشروعي القديم');
  assertEquals('sponsor' in a, false);
});
