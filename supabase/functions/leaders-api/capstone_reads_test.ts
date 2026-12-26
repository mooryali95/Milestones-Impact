// فتح وثيقة المبادرة وفتح النموذج (ب2 من تصور السرعة): قياس الإنتاج 2026-12-25 كان 61 قراءة للوثيقة في 1.5 ثانية، و40 للنموذج.
// القراءة المتطابقة مرة واحدة، والمستقل معًا. هذا الملف يثبت السقف فلا يعود التتابع مع ميزة جديدة
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
const { get } = await import('./capstone.ts');
const { modelGet } = await import('./participant.ts');
const { install } = await import('./_reads_probe.ts');
type Row = Record<string, any>;

const P: Row = { id: 'p1', email: 's@example.com', full_name: 'سارة', status: 'enrolled', organization_id: null, work_scope: 'project', created_at: '2026-09-30T08:00:00Z' };
const field = (key: string) => ({ key, type: 'textarea', label: key, required: true });
const model = (id: string, key: string, dimension: string, capstone_sort: number) => ({ id, key, dimension, sort: 1, min_level: 'beginner', active: true, scopes: null, capstone_sort, title_ar: key, points: 10, fields: [field('title'), field('objective')] });
const world = (status: string): Record<string, Row[]> => ({
  participants: [P],
  programs: [{ id: 'prog', is_default: true, name: 'البرنامج', final_eval: null }],
  cohorts: [{ id: 'c1', name: 'الدفعة', is_default: false, organization_id: null, status: 'running', program_id: 'prog', starts_on: '2026-10-01' }],
  enrollments: [{ id: 'e1', participant_id: 'p1', cohort_id: 'c1', status: 'active' }],
  placements: ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: 'p1', dimension, level: 'intermediate', approved_at: '2026-10-05T08:00:00Z' })),
  learning_models: [model('m1', 'initiative-charter', 'milestone', 1), model('m2', 'stakeholders', 'leadership', 2)],
  model_submissions: [
    { id: 's1', participant_id: 'p1', model_id: 'm1', status: 'returned', answers: { title: 'مبادرة', objective: 'هدف' }, reviewed_at: '2026-11-02T00:00:00Z', learning_models: { key: 'initiative-charter' } },
    { id: 's2', participant_id: 'p1', model_id: 'm2', status: 'returned', answers: { title: 'أطراف' }, reviewed_at: '2026-11-04T00:00:00Z', learning_models: { key: 'stakeholders' } },
  ],
  capstones: [{ id: 'k1', participant_id: 'p1', status, revisions: 1, reviewed_at: '2026-11-10T00:00:00Z', pending_update: null }],
});
const SPARE = { sanitizeOps: false, sanitizeResources: false };

// قبل ب2 لعيّنة قريبة: الوثيقة 50 إلى 59 قراءة في 28 إلى 34 رحلة، والنموذج 30 إلى 36 في 20 إلى 24
const CASES: [string, string, () => Promise<any>, number, number][] = [
  ['الوثيقة مسودة', 'draft', () => get(P), 28, 8],
  ['الوثيقة معادة', 'returned', () => get(P), 30, 9],
  ['الوثيقة معتمدة', 'approved', () => get(P), 30, 9],
  ['نموذج البطاقة', 'draft', () => modelGet(P, { id: 'm1' }), 21, 9],
  ['نموذج فصل', 'returned', () => modelGet(P, { id: 'm2' }), 22, 9],
];
for (const [name, status, open, maxReads, maxChain] of CASES) {
  Deno.test({ name: `${name}: لا قراءة متطابقة مرتين، والعدد والسلسلة تحت السقف`, ...SPARE, fn: async () => {
    const t = install(world(status));
    try {
      await open(); // يملأ ذاكرة الإعدادات القصيرة، فلا يدخل إقلاع النسخة في العدّ
      t.reads.length = 0;
      const before = t.waves();
      assertEquals((await open()).success, true);
      const chain = t.waves() - before;
      assertEquals([...new Set(t.reads.filter((k, i) => t.reads.indexOf(k) !== i))], [], 'قراءة متطابقة تكررت في فتح واحد');
      assert(t.reads.length <= maxReads, `${t.reads.length} قراءة، والسقف ${maxReads}`);
      assert(chain <= maxChain, `السلسلة ${chain} رحلة متتابعة، والسقف ${maxChain}`);
    } finally { t.restore(); }
  } });
}

Deno.test({ name: 'التوازي لا يغيّر الرفض: المسار غير المعتمد يُرفض برسالته في الوثيقة والنموذج', ...SPARE, fn: async () => {
  const t = install({ ...world('draft'), placements: [] });
  try {
    await assertRejects(() => get(P), Error, 'تُفتح وثيقة مبادرتك بعد اعتماد مسارك');
    await assertRejects(() => modelGet(P, { id: 'لا وجود له' }), Error, 'يُفتح كتابك بعد اعتماد مسارك');
  } finally { t.restore(); }
} });
