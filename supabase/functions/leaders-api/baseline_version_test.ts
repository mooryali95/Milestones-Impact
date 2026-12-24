// أداة القياس المبدئي لكل مشارك (تصور إثبات المستوى، المرحلة أ1): تفعيل أداة أحدث لا ينقل من بدأ ولا يفتح لمن سلّم قياسًا ثانيًا
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';

Deno.env.set('SUPABASE_URL', 'http://127.0.0.1:1');
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'test');
Deno.env.set('LEADERS_TOKEN_PEPPER', 'test');
const { installFake } = await import('./_fake_db.ts');
const { assessmentGet } = await import('./participant.ts');

const P = '11111111-1111-4111-8111-111111111111';
const person = { id: P, email: 'a@example.sa', full_name: 'س', status: 'profiled', profile_completed_at: '2026-12-01T00:00:00Z' };
const q = (id: string, instrument_id: string) => ({ id, instrument_id, dimension: 'milestone', code: 'M-K1', tier: 'knowledge', kind: 'choice', text_ar: id, active: true, sort: 1, form: null,
  options: [{ label: 'أ', score: 4 }, { label: 'ب', score: 0 }] });
const tables = (assessments: any[]) => ({
  instruments: [
    { id: 'i5', key: 'baseline-v5', kind: 'baseline', active: false, version: 5, title_ar: 'قديم' },
    { id: 'i6', key: 'baseline-v6', kind: 'baseline', active: true, version: 6, title_ar: 'جديد' },
  ],
  questions: [q('q5', 'i5'), q('q6', 'i6')], assessments, assessment_answers: [{ assessment_id: 'a5', question_id: 'q5', value: { k: 0 } }], app_settings: [], participants: [person],
});
const embed = (table: string, row: any, t: any) => (table === 'assessments' ? { instruments: t.instruments.find((i: any) => i.id === row.instrument_id) } : null);
const open = async (assessments: any[], fail?: any) => {
  const t = tables(assessments);
  installFake(t as any, { embed, fail });
  return { r: await assessmentGet(person) as any, t };
};
const a5 = (status: string) => ({ id: 'a5', participant_id: P, instrument_id: 'i5', status, started_at: '2026-12-10T00:00:00Z', form: null });

Deno.test('من لم يبدأ يأخذ الأداة المفعّلة', async () => {
  const { r, t } = await open([]);
  assertEquals(r.questions.map((x: any) => x.id), ['q6']);
  assertEquals(t.assessments.map((x: any) => x.instrument_id), ['i6']);
});
Deno.test('من بدأ على أداة سابقة يكمل عليها بإجاباته، ومن سلّم عليها لا يُفتح له قياس ثانٍ', async () => {
  for (const s of ['in_progress', 'submitted']) {
    const { r, t } = await open([a5(s)]);
    assertEquals([r.assessment.id, r.assessment.status, r.questions.map((x: any) => x.id), r.answers], ['a5', s, ['q5'], { q5: 0 }]);
    assertEquals(t.assessments.length, 1);
  }
});
Deno.test('من طُلبت إعادته يبدأ على المفعّلة', async () => {
  const { r, t } = await open([a5('void')]);
  assertEquals(r.questions.map((x: any) => x.id), ['q6']);
  assertEquals(t.assessments.length, 2);
});
Deno.test('تعذّر قراءة قياساته يوقف الفتح ولا ينشئ قياسًا على أداة أخرى', async () => {
  const t = tables([a5('in_progress')]);
  installFake(t as any, { embed, fail: (table: string, op: any) => (table === 'assessments' && op.kind === 'select' ? { message: 'x' } : null) });
  await assertRejects(() => assessmentGet(person));
  assert(t.assessments.length === 1);
});
