// فحوص بطاقة المبادرة عند الإرسال للاعتماد (N5 إلى N7، card-checks.js): الخادم يرفض الإرسال برمز card_invalid ومشكلاته،
// والمسودة تُحفظ دائمًا (الاسم الطويل القديم والتناقض)، والإلزام بحسب ما سُئل عنه المشارك في مستواه
import './_test_env.ts';
const { installFake } = await import('./_fake_db.ts');
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
const P = await import('./participant.ts');

const PID = '00000000-0000-4000-8000-0000000000d1';
const PART = { id: PID, email: 'c@x.sa', full_name: 'ريم', is_demo: false, work_scope: null };
const FIELDS = [
  { key: 'title', label: 'اسم المبادرة', type: 'text' },
  { key: 'beneficiaries', label: 'من سيستفيد', type: 'textarea', required: false },
  { key: 'out_scope', label: 'خارج النطاق', type: 'textarea', required: false, deepen_after: '2026-09-01T00:00:00Z' },
  { key: 'start', label: 'البداية', type: 'text' }, { key: 'end', label: 'النهاية', type: 'text' },
  { key: 'deliverables', label: 'المخرجات', type: 'table', columns: ['المخرج', 'معيار القبول', 'الموعد'], min_rows: 1, columns_beginner: [0, 2], min_rows_beginner: 1 },
];
const GOOD = { title: 'تسريع صرف المستحقات', beneficiaries: 'عشرون موردًا من المتعاملين مع الإدارة كل شهر', out_scope: 'لا يشمل العقود الإنشائية الكبيرة ولا الموردين الدوليين',
  start: 'الأسبوع 1', end: 'الأسبوع 4–8', deliverables: [['دليل إجراءات', 'يعتمده المدير', 'الأسبوع 6']] };

function setup(level: string) {
  const tables: Record<string, any[]> = {
    participants: [PART],
    placements: ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: PID, dimension, level, approved_at: '2026-10-01T00:00:00Z' })),
    learning_models: [{ id: 'ch', key: 'initiative-charter', dimension: 'leadership', min_level: 'beginner', active: true, sort: 1, fields: FIELDS, points: 10 }],
    model_submissions: [], points_ledger: [], audit_log: [], app_settings: [],
  };
  installFake(tables, { embed: (t, r, all) => (t === 'model_submissions' ? { learning_models: all.learning_models.find((m) => m.id === r.model_id) || null } : null) });
  return tables;
}
const row = (t: Record<string, any[]>) => t.model_submissions.find((s) => s.model_id === 'ch');
async function rejected(answers: Record<string, unknown>) {
  const e: any = await assertRejects(() => P.modelSave(PART, { id: 'ch', answers, submit: true }));
  return e;
}

Deno.test('card send: contradictions, missing send-required and long name are rejected with card_invalid and their problems', async () => {
  const t = setup('intermediate');
  const e = await rejected({ ...GOOD, title: 'ا'.repeat(90), beneficiaries: '', start: 'الأسبوع 5–9', deliverables: [['دليل', '', 'الأسبوع 9']] });
  assertEquals(e.status, 400);
  assertEquals(e.code, 'card_invalid');
  const codes = (e.extra.problems as any[]).map((x) => x.code).sort();
  assertEquals(codes, ['due_after_end', 'name_too_long', 'no_acceptance', 'send_required', 'start_after_end']);
  assertEquals(row(t)?.status, undefined);
});

Deno.test('card draft: a long legacy name and contradictions still save as a draft', async () => {
  const t = setup('intermediate');
  await P.modelSave(PART, { id: 'ch', answers: { ...GOOD, title: 'ا'.repeat(90), start: 'الأسبوع 5–9', beneficiaries: '' } });
  assertEquals(row(t)?.status, 'draft');
  assertEquals(row(t)?.answers.title.length, 90);
});

Deno.test('card send: level aware. Beginner is not asked acceptance and out_scope is deepen, so it sends', async () => {
  const t = setup('beginner');
  await P.modelSave(PART, { id: 'ch', answers: { ...GOOD, out_scope: '', deliverables: [['دليل إجراءات', '', 'الأسبوع 6']] }, submit: true });
  assertEquals(row(t)?.status, 'submitted');
});

Deno.test('card send: intermediate is asked out_scope and acceptance, so they are required at send', async () => {
  setup('intermediate');
  const e = await rejected({ ...GOOD, out_scope: '', deliverables: [['دليل إجراءات', '', 'الأسبوع 6']] });
  assertEquals((e.extra.problems as any[]).map((x) => [x.key, x.code]), [['out_scope', 'send_required'], ['deliverables', 'no_acceptance']]);
});

Deno.test('card send: a clean card is submitted', async () => {
  const t = setup('intermediate');
  await P.modelSave(PART, { id: 'ch', answers: GOOD, submit: true });
  assertEquals(row(t)?.status, 'submitted');
});

Deno.test('card get: unchanged_since_return flags a returned card not saved after the expert note', async () => {
  const t = setup('intermediate');
  t.model_submissions.push({ id: 's1', participant_id: PID, model_id: 'ch', status: 'returned', answers: GOOD, feedback_ar: 'وضّح', reviewed_at: '2026-12-10T10:00:00Z', updated_at: '2026-12-10T10:00:00.500Z' });
  let r: any = await P.modelGet(PART, { id: 'ch' });
  assertEquals(r.submission.unchanged_since_return, true);
  t.model_submissions[0].updated_at = '2026-12-11T10:00:00Z';
  r = await P.modelGet(PART, { id: 'ch' });
  assert(r.submission.unchanged_since_return === false);
});
