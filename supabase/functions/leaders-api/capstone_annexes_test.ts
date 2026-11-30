// ملاحق وثيقة المبادرة بعد اعتمادها (تصور تعديل الوثيقة بعد التقديم، المرحلة 3، قرار المالك 2026-11-30)
// تحديث التنفيذ بعد الاعتماد لا يمس الدرجة ولا اللقطة ولا البصمة ولا النسخ، ولا يُشعر المستشار. بقاعدة في الذاكرة (_fake_db.ts)
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const X = await import('./capstone.ts');
const T = await import('./tracking.ts');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(950001), M1 = U(950010), M2 = U(950011);
const APPROVED = '2026-10-01T10:00:00.000Z';
const SNAP = { meta: { ref: 'MI-CP-A', initiative: 'مبادرة', status: 'approved' }, sections: [] };

function world() {
  const cap = { participant_id: P, status: 'approved', approved_at: APPROVED, snapshot: SNAP, fingerprint: 'AAAA-BBBB-CCCC-DDDD', score: 84, review_score: 84, revisions: 1, sponsor_name: null, sponsor_email: null };
  const tables: Record<string, Row[]> = {
    participants: [{ id: P, full_name: 'قائد', email: 'a1@example.sa', is_demo: false, is_test: false, status: 'enrolled' }],
    capstones: [cap], capstone_updates: [], capstone_versions: [], points_ledger: [], audit_log: [], mail_events: [], mail_queue: [],
    learning_models: [{ id: M1, key: 'impact-report', title_ar: 'تقرير الأثر' }, { id: M2, key: 'raid', title_ar: 'سجل المخاطر' }],
    model_submissions: [
      { id: U(950020), participant_id: P, model_id: M1, status: 'draft', answers: { a: 'ما تحقق' }, updated_at: '2026-11-10T00:00:00.000Z' },
      { id: U(950021), participant_id: P, model_id: M2, status: 'submitted', answers: { a: 'قبل' }, updated_at: '2026-09-01T00:00:00.000Z' },
    ],
  };
  installFake(tables, {
    embed: (table, row, t) => table === 'model_submissions' ? { learning_models: t.learning_models.find((m) => m.id === row.model_id) || null } : null,
  });
  return { tables, before: structuredClone(cap) };
}

Deno.test('تحديث التنفيذ بعد الاعتماد ملحق: الدرجة واللقطة والبصمة كما هي، ولا نسخة ولا بريد', async () => {
  const w = world();
  const r = await T.save({ id: P, email: 'a1@example.sa', full_name: 'قائد', is_demo: false, is_test: false }, { narrative: 'بدأ التنفيذ' });
  assert(r.success);
  assertEquals(w.tables.capstone_updates.length, 1);
  assertEquals(w.tables.capstones[0], w.before);
  assertEquals(w.tables.capstone_versions, []);
  assertEquals([w.tables.mail_queue.length, w.tables.mail_events.length], [0, 0]);
});

Deno.test('خط الملاحق للمستشار المسند والإدارة: التحديث والفصل الختامي بعد الاعتماد وحدهما', async () => {
  const w = world();
  w.tables.capstone_updates.push({ id: U(950030), participant_id: P, period: '2026-10', checkpoint: null, benefits: { b0: { value: '3', evidence: 'محضر' } }, narrative: 'تقدم', created_at: '2026-10-20T00:00:00.000Z', updated_at: '2026-10-20T00:00:00.000Z' });
  const a: any = await X.annexesFor(P);
  assertEquals(a.approved_at, APPROVED);
  assertEquals(a.items.map((x: Row) => [x.kind, x.title]), [['closing', 'تقرير الأثر'], ['tracking', 'تحديث 2026-10']]);
  assertEquals(a.items[1].evidence, 1);
  w.tables.capstones[0].status = 'submitted';
  assertEquals(await X.annexesFor(P), null, 'قبل الاعتماد لا ملاحق');
});
