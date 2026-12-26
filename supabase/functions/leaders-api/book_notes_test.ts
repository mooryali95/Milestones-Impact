// الكتاب التفاعلي (book-notes.ts): الملاحظة لصاحبها وحده، والسؤال لخبيره وحده، والرد يصله مرة، ولا بريد للخبير في حمولة المشارك، وقبل الترحيل لا شيء يسقط
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
const { installFake, resendCalls, withNet } = await import('./_fake_db.ts');
const { CONFIG } = await import('./core.ts');
const B = await import('./book-notes.ts');

const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const person = (n: number, name: string, cohort: number, extra = {}) => ({ id: U(n), full_name: name, email: `p${n}@x.sa`, organization_id: null, is_demo: false, is_test: false, status: 'enrolled', cohort_id: U(cohort), ...extra });
const P1: any = person(1, 'سارة الأحمد', 91), P2: any = person(2, 'هند السالم', 92), DEMO: any = person(3, 'تجريبي', 91, { is_demo: true });
const E1 = { id: U(81), full_name: 'نورة السالم', email: 'nora@x.sa', status: 'active', roles: ['advisor'], committees: [] }, E2 = { ...E1, id: U(82), full_name: 'خالد', email: 'khalid@x.sa' };
const MD = '## القسم الأول\n\nفقرة أولى من الباب يقرؤها المشارك.\n\n## القسم الثاني\n\nفقرة ثانية بعدها.';
const at = { chapter: U(50), section: 'القسم الثاني', hash: 'abc', quote: 'فقرة ثانية بعدها.', prefix: '', suffix: '' };
const world = () => ({
  participants: [P1, P2, DEMO], experts: [E1, E2], book_marks: [] as any[], book_questions: questions(), audit_log: [] as any[], notifications: [] as any[], participant_notifications: [] as any[], expert_notifications: [] as any[],
  placements: [P1, P2, DEMO].flatMap((p) => ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: p.id, dimension, level: 'intermediate', approved_at: '2026-12-01' }))),
  handbook_modules: [{ id: U(50), dimension: 'milestone', chapter_key: 'a', title_ar: 'الإغلاق والتعلم', body_md: MD, min_level: 'beginner', sort: 1 }],
  handbook_reads: [] as any[], assessments: [] as any[],
  cohorts: [{ id: U(91), name: 'الرياض', advisor_expert_id: E1.id, organization_id: null, is_default: false, status: 'running' }, { id: U(92), name: 'جدة', advisor_expert_id: E2.id, organization_id: null, is_default: false, status: 'running' }],
  enrollments: [P1, P2, DEMO].map((p) => ({ participant_id: p.id, cohort_id: p.cohort_id, status: 'active', created_at: '2026-12-01' })),
});
// قيم الجدول الافتراضية كما يضعها الترحيل، والمشارك المضمَّن مع السؤال
const questions = () => { const rows: any[] = []; rows.push = (...x: any[]) => { for (const r of x) rows[rows.length] = Object.assign(r, { parent_id: null, status: 'open', seen_at: null, updated_at: r.created_at, ...r }); return rows.length; }; return rows; };
const embed = (table: string, row: any, t: any) => (table === 'book_questions' ? { participants: t.participants.find((p: any) => p.id === row.participant_id) } : null);
const settle = () => new Promise((r) => setTimeout(r, 60));
const run = (name: string, fn: (f: any, calls: any[]) => Promise<void>) => Deno.test(name, async () => {
  Object.assign(CONFIG, { resendKey: 're_test' });
  const f = installFake(world(), { embed });
  try { await withNet(async (calls: any[]) => { await fn(f, calls); await settle(); }); } finally { f.restore(); }
});
const code = async (p: Promise<unknown>) => ((await assertRejects(() => p)) as any).code;

run('التمييز والملاحظة: المقطع نفسه لا يتكرر، والتعديل والحذف لصاحبهما وحده، وباب ليس له يُرد', async (f) => {
  const a: any = await B.save(P1, at);
  assert(!a.mark.note);
  assertEquals([a.mark.quote, a.mark.chapter_title], [at.quote, 'الإغلاق والتعلم']);
  const b: any = await B.save(P1, { ...at, note: 'أجرّبه في مشروعي' });
  assertEquals([f.tables.book_marks.length, b.mark.id, b.mark.note], [1, a.mark.id, 'أجرّبه في مشروعي']);
  // تكرار التمييز وحده لا يمحو ما كُتب
  assertEquals(((await B.save(P1, at)) as any).mark.note, 'أجرّبه في مشروعي');
  assertEquals(await code(B.save(P2, { id: a.mark.id, note: 'ليست لي' })), 'notFound');
  await B.remove(P2, { id: a.mark.id });
  assertEquals(f.tables.book_marks.length, 1);
  assertEquals(((await B.list(P2)) as any).marks, []);
  await B.remove(P1, { id: a.mark.id });
  assertEquals(f.tables.book_marks.length, 0);
  assertEquals(await code(B.save(P1, { ...at, chapter: U(51) })), 'chapter');
  assertEquals(await code(B.save(P1, { ...at, quote: '' })), 'anchor');
});

run('السؤال: يصل خبيره وحده بإشعار، ولا يتكرر، ورده بريد واحد لصاحبه بلا بريد الخبير في حمولته', async (f, calls) => {
  const q: any = await B.ask(P1, { ...at, text: 'كيف أطرحه على الإدارة؟' });
  assertEquals([q.question.state, q.question.thread.length], ['open', 1]);
  await B.ask(P1, { ...at, text: 'كيف أطرحه على الإدارة؟' });
  assertEquals(f.tables.book_questions.length, 1);
  await settle();
  assertEquals(resendCalls(calls).length, 0);
  const mine: any = await B.expertList(E1), other: any = await B.expertList(E2);
  assertEquals([mine.waiting.length, mine.waiting[0].participant.name, other.waiting.length], [1, 'سارة الأحمد', 0]);
  assertEquals(await code(B.expertAnswer(E2, { id: q.question.id, text: 'ليس مشاركي' })), 'notFound');
  assertEquals(await code(B.expertPlace(E2, { id: q.question.id })), 'notFound');
  const place: any = await B.expertPlace(E1, { id: q.question.id });
  assert(place.md.includes('فقرة ثانية') && !place.md.includes('فقرة أولى'));
  const done: any = await B.expertAnswer(E1, { id: q.question.id, text: 'اطرحه على القرار لا على الفريق.' });
  await B.expertAnswer(E1, { id: q.question.id, text: 'اطرحه على القرار لا على الفريق.' });
  await settle();
  assertEquals([done.waiting.length, done.answered.length, done.answered[0].thread[1].mine], [0, 1, true]);
  assertEquals([f.tables.book_questions.length, resendCalls(calls).length], [2, 1]);
  const l: any = await B.list(P1);
  assertEquals([l.questions[0].state, l.questions[0].thread[1].by, l.can_ask], ['new', 'نورة السالم', true]);
  assert(!JSON.stringify(l).includes('nora@x.sa'));
  await B.seen(P1, { id: q.question.id });
  assertEquals(((await B.list(P1)) as any).questions[0].state, 'answered');
});

run('المتابعة بعد الرد وحده، و«وصلني الجواب» يغلق، ولا رد ولا متابعة بعده', async () => {
  const q: any = await B.ask(P1, { ...at, text: 'سؤال أول' });
  assertEquals(await code(B.follow(P1, { id: q.question.id, text: 'قبل الرد' })), 'waiting');
  assertEquals(await code(B.close(P1, { id: q.question.id })), 'waiting');
  await B.expertAnswer(E1, { id: q.question.id, text: 'جواب أول' });
  assertEquals(await code(B.follow(P2, { id: q.question.id, text: 'ليس سؤالي' })), 'notFound');
  assertEquals(((await B.follow(P1, { id: q.question.id, text: 'وماذا لو رفضوا؟' })) as any).question.state, 'open');
  assertEquals(((await B.expertList(E1)) as any).waiting.length, 1);
  await B.expertAnswer(E1, { id: q.question.id, text: 'جواب ثان' });
  assertEquals(((await B.close(P1, { id: q.question.id })) as any).question.state, 'closed');
  assertEquals(await code(B.follow(P1, { id: q.question.id, text: 'بعد الإغلاق' })), 'closed');
  assertEquals(await code(B.expertAnswer(E1, { id: q.question.id, text: 'بعد الإغلاق' })), 'closed');
});

run('الحدود: بلا خبير يُقال، والحساب التجريبي لا يصل خبيرًا، وخمسة في عشر دقائق', async (f) => {
  f.tables.cohorts[1].advisor_expert_id = null;
  assertEquals(((await B.list(P2)) as any).can_ask, false);
  assertEquals(await code(B.ask(P2, { ...at, text: 'بلا خبير' })), 'noExpert');
  await B.ask(DEMO, { ...at, text: 'من الحساب التجريبي' });
  assertEquals(((await B.expertList(E1)) as any).waiting.length, 0);
  for (let i = 0; i < 5; i++) await B.ask(P1, { ...at, text: `سؤال رقم ${i}` });
  assertEquals(await code(B.ask(P1, { ...at, text: 'السادس' })), 'rate');
});

Deno.test('قبل الترحيل: القراءة ready=false بلا سقوط، والكتابة تقول غير متاحة', async () => {
  const gone = { code: 'PGRST205', message: "Could not find the table 'leaders.book_marks' in the schema cache" };
  const f = installFake(world(), { fail: (table) => (table.startsWith('book_') ? gone : null) });
  try {
    assertEquals([((await B.list(P1)) as any).ready, ((await B.expertList(E1)) as any).ready], [false, false]);
    assertEquals(await code(B.save(P1, at)), 'notes_unavailable');
  } finally { f.restore(); }
});
