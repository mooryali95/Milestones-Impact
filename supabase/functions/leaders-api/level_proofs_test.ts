// إثبات المستوى على القاعدة: كل صف من جدول القواعد من التسليم إلى التثبيت، والقراءة قبل أن تُرى نتيجة القياس، والتزامن،
// والاعتراض، والجدول الغائب، والمفتاح. قاعدة في الذاكرة وشبكة محاكاة
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake, resendCalls, withNet } from './_fake_db.ts';
const { CONFIG, LEVEL_CONFIRMED_SUBJECT, levelConfirmedMail } = await import('./core.ts');
const LP = await import('./level-proofs.ts');
const S = await import('./sprints.ts');
const { journeyDefinition } = await import('./programs.ts');
const { trackKey } = await import('./logic.js');

type Row = Record<string, any>;
const P = '00000000-0000-4000-8000-00000000a001', P2 = '00000000-0000-4000-8000-00000000a002';
const X = '00000000-0000-4000-8000-00000000e001', COH = '00000000-0000-4000-8000-00000000c001', EXAM = '00000000-0000-4000-8000-00000000d001';
const DIMS = ['milestone', 'impact', 'leadership'] as const;
const old = new Date(Date.now() - 30 * 864e5).toISOString();
const day = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const LONG = 'استبعدت الإطلاق الكامل لأن الفريق صغير، وكنت سأختاره لو توفرت ميزانية التشغيل.';
const NOTE = 'سمعت منه ثمن القرار وشرط قلبه';
const reader = { type: 'expert' as const, email: 'mona@x.sa', id: X };
const admin = { type: 'admin' as const, email: 'admin@x.sa' };
const cap = (l: string) => (l === 'advanced' ? 'intermediate' : l);

const st = (key: string, sort: number) => ({ program_id: 'prog', key, sort, title_ar: key, phase: 'qualification', duration_days: 14, active: true, rules: { sprint: { unit: 'سبرنت' } } });
const rq = (id: string, stage_key: string) => ({ id, program_id: 'prog', stage_key, code: id, kind: 'check', title_ar: id, config: {}, required: true, active: true, sort: 1, dimension: null, level: null });
const REQ = '00000000-0000-4000-8000-0000000000b1';
const person = (id: string, x: Row = {}) => ({ id, full_name: id === P ? 'سارة' : 'خالد', email: id === P ? 'sara@x.sa' : 'khalid@x.sa', status: 'placed', is_demo: false, is_test: false, organization_id: null, organization_name: 'جهة', created_at: old, joined_at: old, ...x });
/** exam: مستوى القياس لكل إطار. وبلا سبرنت في الرحلة تُفتح الأسئلة فورًا */
function world(exam: string[] = ['beginner', 'beginner', 'beginner'], extra: Row = {}, opts: Row = {}) {
  return installFake({
    participants: [person(P), person(P2)], audit_log: [], app_settings: [], mail_events: [], mail_queue: [], participant_notifications: [], participant_mail_prefs: [], participant_emails: [],
    programs: [{ id: 'prog', is_default: true, archived_at: null, name: 'x' }],
    cohorts: [{ id: COH, name: 'د', program_id: 'prog', organization_id: null, is_default: false, advisor_expert_id: X }],
    enrollments: [{ participant_id: P, cohort_id: COH, status: 'active', created_at: old }],
    experts: [{ id: X, full_name: 'د. منى', email: 'mona@x.sa', status: 'active', roles: ['advisor'] }],
    journey_stages: [], stage_requirements: [], participant_requirements: [], participant_stage_overrides: [], participant_due_extensions: [],
    final_evaluations: [], raters: [], reports: [], assessments: [], capstone_updates: [], participant_milestones: [], model_submissions: [], coaching_sessions: [], workshop_sessions: [], program_milestones: [],
    handbook_modules: [], learning_models: [], participant_track_history: [], participant_new_items: [], tracks: [], assessment_results: [],
    placements: DIMS.map((dimension, i) => ({ participant_id: P, dimension, level: cap(exam[i]), source: 'provisional', approved_at: null, decided_at: old, assessment_id: EXAM, admin_note: null })),
    level_proofs: [], ...extra,
  }, { ...opts, embed: (table: string, r: Row, t: Record<string, Row[]>) => (table === 'participant_requirements' ? {} : r.participant_id ? { participants: t.participants.find((x) => x.id === r.participant_id) } : null) } as any) as any;
}
const examOf = (levels: string[]) => DIMS.map((dimension, i) => ({ dimension, level: levels[i] }));
const me = person(P) as any;
const proof = (w: any, d: string) => w.tables.level_proofs.find((r: Row) => r.participant_id === P && r.dimension === d);
const place = (w: any, d: string) => w.tables.placements.find((r: Row) => r.participant_id === P && r.dimension === d);
const answers = Object.fromEntries(DIMS.map((d) => [d, { variant: 'own', answer: LONG }]));
const saved = { resendKey: CONFIG.resendKey, mailDailyCap: CONFIG.mailDailyCap };
/** عالم كامل: القياس سُلّم، والإجابات أُرسلت، والعينة ثابتة بلا سحب */
async function scene(exam: string[], fn: (w: any, calls: any[]) => Promise<void>, { sampled = false, sent = true, extra = {}, opts = {} }: Row = {}) {
  const w = world(exam, extra, opts), rnd = Math.random;
  Math.random = () => (sampled ? 0 : 0.99);
  Object.assign(CONFIG, { resendKey: 're_test', mailDailyCap: 100 });
  try {
    await withNet(async (calls: any[]) => {
      await LP.startProofs(me, EXAM, examOf(exam));
      if (sent) await LP.submit(me, { answers });
      await fn(w, calls);
    });
  } finally { Math.random = rnd; Object.assign(CONFIG, saved); w.restore(); }
}
const read = (w: any, d: string, level: string, who: any = reader) => LP.read(who, { id: proof(w, d).id, level, note: '', blind: true });
const talk = (w: any, d: string, level: string, note = '') => LP.talk(reader, { id: proof(w, d).id, level, note });
const fails = async (fn: () => Promise<unknown>, status: number, code: string) => { const e: any = await assertRejects(fn); assertEquals([e.status, e.code], [status, code]); return e; };
const acts = (w: any, action: string) => w.tables.audit_log.filter((x: Row) => x.action === action);

// ── جدول القواعد ──
Deno.test('القراءة توافق القياس: يثبت المستوى بقراءة واحدة، ومصدره القياس', () => scene(['beginner', 'intermediate', 'beginner'], async (w) => {
  await read(w, 'impact', 'intermediate');
  assertEquals([proof(w, 'impact').status, proof(w, 'impact').final_level, proof(w, 'impact').decided_by], ['confirmed', 'intermediate', 'mona@x.sa']);
  const pl = place(w, 'impact');
  assertEquals([pl.level, pl.source, !!pl.approved_at, pl.approved_by], ['intermediate', 'assessment', true, 'mona@x.sa']);
  assertEquals([place(w, 'milestone').approved_at, place(w, 'milestone').source], [null, 'provisional']);
  assertEquals(acts(w, 'placement.confirm').map((x: Row) => x.after), [{ dimension: 'impact', level: 'intermediate' }]);
}));
Deno.test('القراءة أعلى: يُعرض الأعلى، فيقبله أو يبقى على مستوى قياسه', () => scene(['beginner', 'beginner', 'beginner'], async (w) => {
  await read(w, 'milestone', 'intermediate'); await read(w, 'impact', 'intermediate');
  assertEquals([proof(w, 'milestone').status, proof(w, 'milestone').offer_level, place(w, 'milestone').approved_at], ['offer', 'intermediate', null]);
  const view = await LP.mine(me) as any;
  assertEquals([view.state, view.dims[0].offer, view.dims[2].status], ['offer', 'intermediate', 'submitted']);
  await LP.answerOffer(me, { dimension: 'milestone', accept: true });
  await LP.answerOffer(me, { dimension: 'impact', accept: false });
  assertEquals([place(w, 'milestone').level, place(w, 'milestone').source, place(w, 'milestone').approved_by], ['intermediate', 'admin', 'mona@x.sa']);
  assertEquals([place(w, 'impact').level, place(w, 'impact').source], ['beginner', 'assessment']);
  assertEquals(w.tables.participant_track_history.length, 1);
  await fails(() => LP.answerOffer(me, { dimension: 'milestone', accept: false }), 409, 'stale');
  await fails(() => LP.answerOffer(me, { dimension: 'leadership' }), 400, 'bad_request');
}));
Deno.test('الاحترافي في القياس أو في الدليل: حديث دائمًا، ولا يثبت بلا سبب مكتوب', () => scene(['advanced', 'beginner', 'beginner'], async (w) => {
  assertEquals(place(w, 'milestone').level, 'intermediate');
  await read(w, 'milestone', 'advanced'); await read(w, 'impact', 'advanced');
  assertEquals(['milestone', 'impact'].map((d) => [proof(w, d).status, proof(w, d).talk_reason]), [['talk', 'advanced'], ['talk', 'advanced']]);
  await fails(() => talk(w, 'milestone', 'advanced'), 400, 'note_required');
  await talk(w, 'milestone', 'advanced', NOTE);
  assertEquals([place(w, 'milestone').level, place(w, 'milestone').source, proof(w, 'milestone').talk_by], ['advanced', 'assessment', 'mona@x.sa']);
  await talk(w, 'impact', 'beginner');
  assertEquals([place(w, 'impact').level, proof(w, 'impact').final_level], ['beginner', 'beginner']);
}));
Deno.test('الدليل أدنى من القياس: حديث، والخفض عما بدأ به يلزمه سبب والإبقاء لا يلزمه', () => scene(['intermediate', 'intermediate', 'beginner'], async (w) => {
  await read(w, 'milestone', 'beginner'); await read(w, 'impact', 'beginner');
  assertEquals([proof(w, 'milestone').status, proof(w, 'milestone').talk_reason], ['talk', 'below']);
  await fails(() => talk(w, 'milestone', 'beginner', 'قصير'), 400, 'note_required');
  await talk(w, 'milestone', 'beginner', NOTE); await talk(w, 'impact', 'intermediate');
  assertEquals([place(w, 'milestone').level, place(w, 'impact').level], ['beginner', 'intermediate']);
}));
Deno.test('العينة: تُسحب عند التسليم وتُحفظ، وتحوّل المتوافق إلى حديث، وسببها لا يُقال للقارئ قبل قراءته', () => scene(['beginner', 'beginner', 'beginner'], async (w) => {
  assert(w.tables.level_proofs.every((r: Row) => r.sampled === true));
  assert(!JSON.stringify(await LP.open(reader, { participant_id: P })).includes('sampled'));
  const v = await read(w, 'milestone', 'beginner') as any;
  assertEquals([proof(w, 'milestone').status, proof(w, 'milestone').talk_reason, v.dims[0].talk_reason], ['talk', 'sample', undefined]);
}, { sampled: true }));
Deno.test('حديث بلا دليل مكتوب: لمن لم يجب وحده، وتبدؤه الإدارة ويسجله من يحدّثه', () => scene(['beginner', 'beginner', 'beginner'], async (w) => {
  await LP.startTalk(admin, { participant_id: P, dimension: 'impact' });
  assertEquals([proof(w, 'impact').status, proof(w, 'impact').talk_reason], ['talk', 'no_proof']);
  await fails(() => LP.startTalk(admin, { participant_id: P, dimension: 'impact' }), 409, 'stale');
  // ما سُمع هو الدليل الوحيد: نتيجة القياس لا تُرى قبل حفظه، والملاحظة لازمة
  const v = await LP.open(reader, { participant_id: P }) as any;
  assertEquals([v.dims[1].talk_reason, 'exam_level' in v.dims[1], 'provisional_level' in v.dims[1]], ['no_proof', false, false]);
  assertEquals([...(await LP.hiddenFor([P]))], [P]);
  await fails(() => talk(w, 'impact', 'beginner'), 400, 'note_required');
  await talk(w, 'impact', 'beginner', NOTE);
  assertEquals([proof(w, 'impact').status, place(w, 'impact').level], ['confirmed', 'beginner']);
}, { sent: false }));

// ── حجب نتيجة القياس ──
Deno.test('قبل القراءة: لا مستوى قياس ولا سبب ولا عينة في رد القارئ ولا في القوائم، ولا نص ولا ملاحظة في السجل', () => scene(['advanced', 'intermediate', 'beginner'], async (w) => {
  const secret = /exam|advanced|intermediate_level|provisional_level|sampled|talk_reason|composite/;
  const v = await LP.open(reader, { participant_id: P }) as any;
  assertEquals(Object.keys(v.dims[0]).sort(), ['answer', 'ask', 'dimension', 'id', 'read', 'rubric', 'status', 'submitted_at', 'variant']);
  const bare = JSON.stringify({ ...v, dims: v.dims.map(({ rubric: _r, ...d }: Row) => d) });
  assert(!secret.test(bare), bare);
  for (const l of [await LP.xpList({ id: X }), await LP.adminList()]) assert(!secret.test(JSON.stringify(l)), JSON.stringify(l));
  assertEquals([...(await LP.hiddenFor([P, P2]))], [P]);
  const after = await read(w, 'impact', 'intermediate') as any;
  // قرأ إطارًا وبقي اثنان: نتيجة ما قرأه لا تظهر بعد، فلا تميل بها قراءة الباقي
  assertEquals([after.dims[1].read_level, ...after.dims.map((d: Row) => d.exam_level)], ['intermediate', undefined, undefined, undefined]);
  assertEquals([...(await LP.hiddenFor([P]))], [P]);
  await read(w, 'milestone', 'advanced'); await read(w, 'leadership', 'beginner');
  assertEquals([...(await LP.hiddenFor([P]))], []);
  await talk(w, 'milestone', 'advanced', NOTE);
  await LP.object(me, { dimension: 'impact', text: 'أرى أن مستواي أعلى من هذا' });
  const log = JSON.stringify(w.tables.audit_log);
  for (const x of [LONG, NOTE, 'أرى أن']) assert(!log.includes(x), x);
}));
Deno.test('إطار مبدئي بلا صف إثبات محجوب، ومن لا مبدئي له لا يُحجب ولا تُقرأ له صفوف', async () => {
  const w = world(['beginner', 'beginner', 'beginner']);
  try {
    assertEquals([...(await LP.hiddenFor([P]))], [P]);
    for (const r of w.tables.placements) Object.assign(r, { source: 'assessment', approved_at: old });
    assertEquals([...(await LP.hiddenFor([P, P2]))], []);
    assertEquals([...(await LP.hiddenFor([]))], []);
  } finally { w.restore(); }
});
Deno.test('الإدارة لا تقرأ إلا بإقرارها أنها لم تطلع على النتيجة', () => scene(['beginner', 'beginner', 'beginner'], async (w) => {
  const id = proof(w, 'impact').id;
  for (const blind of [undefined, false, 'true']) await fails(() => LP.read(admin, { id, level: 'beginner', blind }), 400, 'blind');
  await LP.read(admin, { id, level: 'beginner', blind: true });
  assertEquals(proof(w, 'impact').read_by, 'admin@x.sa');
}));

// ── الملكية والتزامن ──
Deno.test('الملكية: مشارك غيره وغير الموجود ومن خرج من البرنامج ردهم واحد', () => scene(['beginner', 'beginner', 'beginner'], async (w) => {
  const other = { ...reader, id: '00000000-0000-4000-8000-00000000e009' }, id = proof(w, 'impact').id;
  const errs = [await fails(() => LP.open(other, { participant_id: P }), 404, 'not_found'), await fails(() => LP.open(reader, { participant_id: P2 }), 404, 'not_found'),
    await fails(() => LP.open(reader, { participant_id: 'x' }), 404, 'not_found'), await fails(() => LP.read(other, { id, level: 'beginner' }), 404, 'not_found'),
    await fails(() => LP.read(reader, { id: crypto.randomUUID(), level: 'beginner' }), 404, 'not_found'), await fails(() => LP.talk(other, { id, level: 'beginner' }), 404, 'not_found')];
  assertEquals(new Set(errs.map((e: any) => e.message)).size, 1);
  assertEquals((await LP.xpList({ id: other.id })).items, []);
  w.tables.participants[0].status = 'withdrawn';
  await fails(() => LP.open(reader, { participant_id: P }), 404, 'not_found');
  assertEquals((await LP.xpList({ id: X })).items, []);
}));
Deno.test('من سبقك إلى القرار: 409، ولا يُكتب فوق قراره', () => scene(['beginner', 'intermediate', 'beginner'], async (w) => {
  const id = proof(w, 'impact').id;
  const both = await Promise.allSettled([LP.read(reader, { id, level: 'intermediate' }), LP.read(admin, { id, level: 'beginner', blind: true })]);
  assertEquals(both.filter((x) => x.status === 'fulfilled').length, 1);
  assertEquals((both.find((x) => x.status === 'rejected') as any).reason.code, 'stale');
  await fails(() => LP.read(reader, { id, level: 'beginner' }), 409, 'stale');
  await fails(() => talk(w, 'milestone', 'beginner'), 409, 'stale');
  await fails(() => LP.startTalk(admin, { participant_id: P, dimension: 'milestone' }), 409, 'stale');
  // تسكين تغيّر من تحته: القرار يُرد والصف يعود كما كان فيُعاد
  Object.assign(place(w, 'milestone'), { approved_at: old, source: 'admin' });
  await fails(() => read(w, 'milestone', 'beginner'), 409, 'stale');
  assertEquals([proof(w, 'milestone').status, proof(w, 'milestone').read_at ?? null, proof(w, 'milestone').final_level ?? null], ['submitted', null, null]);
}));

// ── تسليم المشارك ──
Deno.test('التسليم: الناقص يُسمّى ولا يُرسل شيء، والمسودة تُحفظ وتُكمل ما لم يُرسل معها', () => scene(['beginner', 'beginner', 'beginner'], async (w) => {
  const e: any = await fails(() => LP.submit(me, { answers: { milestone: answers.milestone, impact: { answer: 'قصير' } } }), 400, 'incomplete');
  assertEquals(e.extra.dimensions, ['impact', 'leadership']);
  assert(w.tables.level_proofs.every((r: Row) => r.status === 'open'));
  await LP.save(me, { answers: { milestone: { variant: 'case', answer: LONG }, other: { answer: LONG } } });
  assertEquals([proof(w, 'milestone').variant, proof(w, 'milestone').answer, proof(w, 'milestone').status], ['case', LONG, 'open']);
  const r = await LP.submit(me, { answers: { impact: answers.impact, leadership: answers.leadership } }) as any;
  assertEquals([r.state, r.dims.map((d: Row) => d.variant)], ['sent', ['case', 'own', 'own']]);
  assertEquals(acts(w, 'proof.submit').map((x: Row) => x.after), [{ dimensions: [...DIMS] }]);
  await fails(() => LP.submit(me, { answers }), 409, 'stale');
  await fails(() => LP.save(me, { answers }), 409, 'stale');
}, { sent: false }));
Deno.test('متى تُفتح الأسئلة: بعد تسليم السبرنت الأول، أو قبل إغلاقه بثلاثة أيام، ولا يوقف التأخر أحدًا', async () => {
  const sprint = (from: number, done: boolean) => ({
    cohorts: [{ id: COH, name: 'د', program_id: 'prog', organization_id: null, is_default: false, advisor_expert_id: X, starts_on: day(from) }],
    journey_stages: [st('s1', 1), st('s2', 2)], stage_requirements: [rq(REQ, 's1'), rq('b', 's2')],
    participant_requirements: done ? [{ participant_id: P, requirement_id: REQ, status: 'done', completed_at: new Date(Date.now() - 864e5).toISOString() }] : [],
  });
  await scene(['beginner', 'beginner', 'beginner'], async () => {
    const m = await LP.mine(me) as any;
    assertEquals([m.state, m.due_at], ['later', null]);
    await fails(() => LP.submit(me, { answers }), 409, 'not_open');
    await fails(() => LP.save(me, { answers }), 409, 'not_open');
  }, { sent: false, extra: sprint(-1, false) });
  await scene(['beginner', 'beginner', 'beginner'], async () => {
    const m = await LP.mine(me) as any;
    assertEquals(m.state, 'open');
    assert(Date.parse(m.due_at) > Date.now());
    assertEquals((await LP.submit(me, { answers }) as any).state, 'sent');
  }, { sent: false, extra: sprint(-1, true) });
  await scene(['beginner', 'beginner', 'beginner'], async (w) => {
    for (const r of w.tables.level_proofs) r.created_at = old;
    const m = await LP.mine(me) as any;
    assertEquals([m.state, Date.parse(m.due_at) < Date.now()], ['open', true]);
    assertEquals((await LP.submit(me, { answers }) as any).state, 'sent');
  }, { sent: false, extra: sprint(-60, false) });
});

// ── الاعتراض ──
Deno.test('الاعتراض: مرة واحدة، ويحسمه غير من قرأ، بسبب مكتوب، ويتغير المستوى إن غيّره', () => scene(['beginner', 'intermediate', 'beginner'], async (w) => {
  await fails(() => LP.object(me, { dimension: 'impact', text: 'أرى أن مستواي أعلى' }), 409, 'stale');
  await LP.read(admin, { id: proof(w, 'impact').id, level: 'intermediate', blind: true });
  await fails(() => LP.object(me, { dimension: 'impact', text: 'لا' }), 400, 'text_required');
  const v = await LP.object(me, { dimension: 'impact', text: 'أرى أن مستواي أعلى' }) as any;
  assertEquals([v.dims[1].objecting, v.dims[1].can_object], [true, false]);
  await fails(() => LP.object(me, { dimension: 'impact', text: 'أعترض مرة ثانية' }), 409, 'objected');
  const id = proof(w, 'impact').id, item = (await LP.adminList()).items[0] as any;
  assertEquals([item.stage, item.organization_name, item.dims.find((d: Row) => d.dimension === 'impact').work], ['objection', 'جهة', 'objection']);
  await fails(() => LP.resolveObjection({ email: 'Admin@X.sa' }, { id, level: 'advanced', note: NOTE }), 409, 'same_person');
  await fails(() => LP.resolveObjection({ email: 'huda@x.sa' }, { id, level: 'advanced', note: '' }), 400, 'note_required');
  await LP.resolveObjection({ email: 'huda@x.sa' }, { id, level: 'advanced', note: NOTE });
  assertEquals([place(w, 'impact').level, place(w, 'impact').approved_by, proof(w, 'impact').final_level, proof(w, 'impact').objection_by], ['advanced', 'huda@x.sa', 'advanced', 'huda@x.sa']);
  await fails(() => LP.resolveObjection({ email: 'huda@x.sa' }, { id, level: 'beginner', note: NOTE }), 409, 'stale');
  assertEquals(JSON.stringify(w.tables.placements).includes(NOTE), false);
}));

// ── التثبيت الكامل والبريد ──
Deno.test('ثبتت الأطر الثلاثة: بريد واحد بما تغيّر، ولا بريد لكل إطار ولا سطر مسار، والاعتراض بعده بلا بريد ثانٍ', () => scene(['advanced', 'beginner', 'beginner'], async (w, calls) => {
  await read(w, 'milestone', 'advanced'); await talk(w, 'milestone', 'advanced', NOTE);
  await read(w, 'impact', 'beginner');
  assertEquals(resendCalls(calls).length, 0);
  await read(w, 'leadership', 'beginner');
  const mails = resendCalls(calls);
  assertEquals(mails.map((m: any) => [[m.body.to].flat()[0], m.body.subject]), [['sara@x.sa', LEVEL_CONFIRMED_SUBJECT]]);
  const html = mails[0].body.html as string;
  assert(html.includes('احترافي') && html.includes('إدارة المشروعات') && !html.includes(NOTE) && !html.includes(LONG));
  assertEquals((await LP.mine(me) as any).state, 'done');
  assertEquals(acts(w, 'placement.confirm-all').length, 1);
  await LP.object(me, { dimension: 'impact', text: 'أرى أن مستواي أعلى' });
  await LP.resolveObjection({ email: 'huda@x.sa' }, { id: proof(w, 'impact').id, level: 'intermediate', note: NOTE });
  assertEquals(resendCalls(calls).length, 1);
  assertEquals(w.tables.participants[0].status, 'placed');
}));
Deno.test('ثبت كما بدأ: السجل يبدأ بمساره، والبريد يقول إن شيئًا لم يتغير', () => scene(['beginner', 'beginner', 'beginner'], async (w, calls) => {
  for (const d of DIMS) await read(w, d, 'beginner');
  assertEquals(w.tables.participant_track_history.map((r: Row) => r.from_track), [null]);
  assert((resendCalls(calls)[0].body.html as string).includes('كما بدأت به'));
  assert(!levelConfirmedMail('سارة').html.includes('وتغيّر'));
}));
Deno.test('تغيّر المستوى: سبرنت بدأه يبقى في رحلته، وما لم يبدأه يتبع مستواه الجديد', async () => {
  const mid = trackKey({ milestone: 'intermediate', impact: 'intermediate', leadership: 'intermediate' });
  const only = (key: string, sort: number) => ({ ...st(key, sort), rules: { sprint: { unit: 'سبرنت', for: [mid] } } });
  await scene(['intermediate', 'intermediate', 'intermediate'], async (w) => {
    const now = async () => S.sprintsNow(me, await journeyDefinition(me));
    assertEquals(await now(), 's1|s2|s9');
    await read(w, 'milestone', 'beginner'); await talk(w, 'milestone', 'beginner', NOTE);
    assertEquals(await now(), 's1|s2');
    assertEquals(w.tables.participant_stage_overrides.map((o: Row) => [o.stage_key, o.action, o.by_email]), [['s1', 'include', 'mona@x.sa']]);
    assertEquals(acts(w, 'sprint.keep').length, 1);
  }, {
    extra: { cohorts: [{ id: COH, name: 'د', program_id: 'prog', organization_id: null, is_default: false, advisor_expert_id: X, starts_on: day(-20) }],
      journey_stages: [only('s1', 1), st('s2', 2), only('s9', 9)], stage_requirements: [rq(REQ, 's1'), rq('b', 's2'), rq('c', 's9')], participant_requirements: [{ participant_id: P, requirement_id: REQ, status: 'done', completed_at: old }] },
  });
});

Deno.test('تعذّر ما بعد القرار (البريد وسجل المسار) لا يُسقطه', () => scene(['beginner', 'beginner', 'beginner'], async (w) => {
  for (const d of DIMS) await read(w, d, 'beginner');
  assert(w.tables.placements.every((r: Row) => r.approved_at));
}, { opts: { fail: (t: string) => (['mail_events', 'mail_queue', 'participant_track_history'].includes(t) ? { code: '57014', message: 'timeout' } : null) } }));

// ── إعادة القياس والإصلاح ──
Deno.test('إعادة القياس: ما كُتب يبقى، وما لم يُقرر يُعاد حسابه، والمثبت لا يُمس', () => scene(['beginner', 'beginner', 'beginner'], async (w) => {
  await read(w, 'milestone', 'beginner'); await read(w, 'impact', 'intermediate');
  assertEquals(proof(w, 'impact').status, 'offer');
  const next = '00000000-0000-4000-8000-00000000d002';
  Object.assign(place(w, 'impact'), { level: 'intermediate', assessment_id: next }); Object.assign(place(w, 'leadership'), { level: 'intermediate', assessment_id: next });
  await LP.startProofs(me, next, examOf(['advanced', 'intermediate', 'intermediate']));
  assertEquals([proof(w, 'milestone').exam_level, proof(w, 'milestone').status], ['beginner', 'confirmed']);
  assertEquals([proof(w, 'impact').status, proof(w, 'impact').final_level, place(w, 'impact').approved_by], ['confirmed', 'intermediate', 'mona@x.sa']);
  assertEquals([proof(w, 'leadership').status, proof(w, 'leadership').exam_level, proof(w, 'leadership').answer], ['submitted', 'intermediate', LONG]);
  const n = w.tables.level_proofs.length;
  await LP.startProofs(me, next, examOf(['advanced', 'intermediate', 'intermediate']));
  assertEquals(w.tables.level_proofs.length, n);
}));
Deno.test('صفوف تعذّرت مع التسليم تُستكمل حين يفتح رحلته', async () => {
  const w = world(['intermediate', 'beginner', 'beginner'], { assessment_results: examOf(['advanced', 'beginner', 'beginner']).map((r) => ({ ...r, assessment_id: EXAM })) });
  try {
    assertEquals(await LP.proofSummary(me, []), null);
    const s = await LP.proofSummary(me, [], { provisional: true }) as any;
    assertEquals([s.state, s.dims.length, proof(w, 'milestone').exam_level], ['open', 3, 'advanced']);
    assert(!JSON.stringify(s).includes('exam_level'));
  } finally { w.restore(); }
});

Deno.test('قياس جديد لم تُكتب أدلته: تُستكمل للإطار الذي تغيّر، وقرار انقطع قبل تسكينه يُكمل', () => scene(['beginner', 'beginner', 'beginner'], async (w) => {
  const next = '00000000-0000-4000-8000-00000000d003';
  await read(w, 'milestone', 'beginner');
  Object.assign(place(w, 'impact'), { level: 'intermediate', assessment_id: next });
  Object.assign(proof(w, 'leadership'), { status: 'confirmed', final_level: 'beginner', decided_by: 'mona@x.sa', decided_at: old });
  w.tables.assessment_results.push(...examOf(['advanced', 'intermediate', 'beginner']).map((r) => ({ ...r, assessment_id: next })));
  await LP.proofSummary(me, [], { provisional: true });
  assertEquals([proof(w, 'impact').exam_level, proof(w, 'impact').assessment_id, proof(w, 'impact').answer], ['intermediate', next, LONG]);
  assertEquals([proof(w, 'milestone').exam_level, proof(w, 'milestone').status], ['beginner', 'confirmed']);
  assertEquals([!!place(w, 'leadership').approved_at, place(w, 'leadership').approved_by], [true, 'mona@x.sa']);
}));
Deno.test('تعذّر السجل عند التثبيت: القرار والتسكين يعودان معًا، ويُعاد القرار', async () => {
  let down = true;
  await scene(['beginner', 'beginner', 'beginner'], async (w) => {
    await assertRejects(() => read(w, 'impact', 'beginner'));
    assertEquals([proof(w, 'impact').status, place(w, 'impact').approved_at, place(w, 'impact').source], ['submitted', null, 'provisional']);
    down = false;
    await read(w, 'impact', 'beginner');
    assertEquals([proof(w, 'impact').status, !!place(w, 'impact').approved_at], ['confirmed', true]);
  }, { opts: { fail: (t: string, op: any) => (down && t === 'audit_log' && JSON.stringify(op.value ?? '').includes('placement.confirm') ? { code: '57014', message: 'timeout' } : null) } });
});
Deno.test('ما فُتح له لا يُغلق: بند أُعيد إليه لا يمنع حفظ ما بدأه ولا إرساله', () => scene(['beginner', 'beginner', 'beginner'], async (w) => {
  await LP.save(me, { answers });
  w.tables.participant_requirements.push({ participant_id: P, requirement_id: REQ, status: 'returned' });
  Object.assign(w.tables.cohorts[0], { starts_on: day(-1) });
  w.tables.journey_stages.push(st('s1', 1)); w.tables.stage_requirements.push(rq(REQ, 's1'));
  assertEquals((await LP.mine(me) as any).state, 'open');
  await LP.submit(me, { answers });
  assertEquals((await LP.mine(me) as any).state, 'sent');
}, { sent: false }));
Deno.test('دمج حسابين: إطار معتمد من قبل لا يُطلب إثباته ولا ينتظر قارئًا', () => scene(['beginner', 'beginner', 'beginner'], async (w) => {
  Object.assign(place(w, 'impact'), { source: 'admin', approved_at: old, approved_by: 'admin@x.sa' });
  const dims = (v: any) => v.dims.map((d: Row) => d.dimension);
  assertEquals(dims(await LP.mine(me)), ['milestone', 'leadership']);
  assertEquals(dims(await LP.open(reader, { participant_id: P })), ['milestone', 'leadership']);
  assertEquals(dims((await LP.adminList() as any).items[0]), ['milestone', 'leadership']);
}));
Deno.test('العرض ينتظر رد المشارك: في قائمة الإدارة وحدها، ومرحلته تقول ذلك', () => scene(['beginner', 'beginner', 'beginner'], async (w) => {
  await read(w, 'milestone', 'intermediate');
  const works = async () => (await LP.adminList() as any).items[0].dims.map((d: Row) => d.work);
  // العرض يعني أن قياسه أدنى، فلا يُقال قبل قراءة بقية أطره
  assertEquals(await works(), ['read', 'read']);
  assertEquals((await LP.xpList({ id: X }) as any).items[0].dims.map((d: Row) => d.work), ['read', 'read']);
  await read(w, 'impact', 'beginner'); await read(w, 'leadership', 'advanced');
  assertEquals(await works(), ['waiting_offer', 'talk']);
  assert(!(await LP.xpList({ id: X }) as any).items[0].dims.some((d: Row) => d.work === 'waiting_offer'));
}));

Deno.test('قراءتان تثبتان آخر إطارين معًا: رسالة واحدة وسطر واحد يبدأ به المسار، والمسار المسجَّل هو الأخير', () => scene(['intermediate', 'intermediate', 'intermediate'], async (w, calls) => {
  await read(w, 'leadership', 'intermediate'); await read(w, 'milestone', 'beginner'); await read(w, 'impact', 'beginner');
  await Promise.all([talk(w, 'milestone', 'beginner', NOTE), talk(w, 'impact', 'beginner', NOTE)]);
  assertEquals(resendCalls(calls).length, 1);
  assertEquals([place(w, 'milestone').level, place(w, 'impact').level], ['beginner', 'beginner']);
  assert(w.tables.participant_track_history.some((h: Row) => JSON.stringify(h).includes('M1I1L2')), JSON.stringify(w.tables.participant_track_history));
}));

Deno.test('قراءة إطار لا تكشف نتيجة قياسه ما دام إطار آخر لم يُقرأ: لا حال ولا حديث ولا عرض', () => scene(['beginner', 'intermediate', 'advanced'], async (w) => {
  const same = (v: any) => v.dims.filter((d: Row) => d.read).map((d: Row) => Object.keys(d).sort().join());
  const a = await read(w, 'milestone', 'intermediate') as any;   // قياسه أدنى: عرض
  const b = await read(w, 'impact', 'intermediate') as any;      // يوافق قياسه: ثبت
  for (const v of [a, b]) for (const d of v.dims.filter((x: Row) => x.read)) {
    assertEquals([d.status, d.read_level], ['saved', 'intermediate']);
    for (const k of ['offer_level', 'final_level', 'exam_level', 'provisional_level', 'talk_reason']) assert(!(k in d), k);
  }
  assertEquals(new Set(same(b)).size, 1);
  const c = await read(w, 'leadership', 'intermediate') as any;
  assertEquals(c.dims.map((d: Row) => [d.status, d.exam_level]), [['offer', 'beginner'], ['confirmed', 'intermediate'], ['talk', 'advanced']]);
}));

Deno.test('البريد اليومي للمستشار لا يعدّ حساب اختبار', () => scene(['beginner', 'beginner', 'beginner'], async (w) => {
  assertEquals((await LP.waitingByExpert()).get(X), 1);
  w.tables.participants.find((p: Row) => p.id === P).is_test = true;
  assertEquals((await LP.waitingByExpert()).get(X) || 0, 0);
  assertEquals((await LP.xpList({ id: X }) as any).items.length, 1);
}));

Deno.test('مستوى أعلى يزيد مطلوب مرحلة أنهاها: ما كان مفتوحًا بعدها يبقى مفتوحًا', () => scene(['advanced', 'beginner', 'beginner'], async (w) => {
  const { journeyFor } = await import('./participant.ts');
  const states = async () => Object.fromEntries((await journeyFor(me, { lite: true }) as any).journey.map((s: Row) => [s.key, s.status]));
  await read(w, 'milestone', 'advanced'); await read(w, 'impact', 'beginner'); await read(w, 'leadership', 'beginner');
  assertEquals(await states(), { a: 'done', b: 'active' });
  await talk(w, 'milestone', 'advanced', NOTE);
  assertEquals(await states(), { a: 'active', b: 'active' });
  assertEquals(w.tables.participant_stage_overrides.map((o: Row) => [o.stage_key, o.action]), [['b', 'open']]);
}, { extra: {
  journey_stages: ['a', 'b'].map((key, i) => ({ program_id: 'prog', key, sort: i + 1, title_ar: key, phase: 'qualification', duration_days: 14, active: true, rules: {} })),
  stage_requirements: [rq(REQ, 'a'), { ...rq('00000000-0000-4000-8000-0000000000b2', 'a'), dimension: 'milestone', level: 'advanced' }, rq('00000000-0000-4000-8000-0000000000b3', 'b')],
  participant_requirements: [{ participant_id: P, requirement_id: REQ, status: 'done' }],
} }));

// ── قبل الترحيل ──
Deno.test('قبل الترحيل: لا شيء يسقط، ولا يُفتح المفتاح، والكتابة تُرد', async () => {
  const w = world(['beginner', 'beginner', 'beginner'], {}, { fail: (t: string) => (t === 'level_proofs' ? { code: 'PGRST205', message: 'no table' } : null) });
  try {
    assertEquals(await LP.mine(me), { success: true, ready: false, state: 'none', due_at: null, dims: [] });
    assertEquals(await LP.proofSummary(me, []), null);
    assertEquals(await LP.proofRows([P]), {});
    assertEquals((await LP.adminList()).items, []);
    assertEquals((await LP.xpList({ id: X })).items, []);
    assertEquals(await LP.waitingRows(), { data: [], error: null });
    assertEquals((await LP.waitingByExpert()).size, 0);
    await fails(() => LP.submit(me, { answers }), 409, 'not_migrated');
    await fails(() => LP.startProofs(me, EXAM, examOf(['beginner', 'beginner', 'beginner'])), 409, 'not_migrated');
    assertEquals((await LP.openingState()).ready, false);
    await fails(() => LP.openingSave(admin, { mode: 'provisional' }), 409, 'not_migrated');
    assertEquals((await LP.openingSave(admin, { mode: 'approval' })).mode, 'approval');
  } finally { w.restore(); }
});
Deno.test('المفتاح: بلا صف أو مع تعذّر القراءة اعتماد، ويُحفظ باسم من غيّره وفي السجل', async () => {
  const w = world();
  try {
    assertEquals(await LP.openingMode(), 'approval');
    await fails(() => LP.openingSave(admin, { mode: 'x' }), 400, 'bad_request');
    const s = await LP.openingSave(admin, { mode: 'provisional' });
    assertEquals([s.mode, s.ready, s.updated_by, await LP.openingMode()], ['provisional', true, 'admin@x.sa', 'provisional']);
    assertEquals(acts(w, 'settings.level-opening').map((x: Row) => [x.before, x.after]), [[{ mode: 'approval' }, { mode: 'provisional' }]]);
    w.tables.app_settings[0].value = { mode: 'غير معروف' };
    assertEquals(await LP.openingMode(), 'approval');
  } finally { w.restore(); }
  const bad = world(undefined, {}, { fail: (t: string) => (t === 'app_settings' ? { code: '57014', message: 'timeout' } : null) });
  try { assertEquals(await LP.openingMode(), 'approval'); } finally { bad.restore(); }
});

// ── صندوق الإدارة والبريد اليومي ──
Deno.test('ما ينتظر: عند المستشار أولًا، وفي صندوق الإدارة بلا مستشار أو بعد المهلة أو باعتراض', () => scene(['beginner', 'beginner', 'beginner'], async (w) => {
  const A = await import('./admin.ts');
  const box = async () => ((await A.inbox()) as any).items.filter((i: Row) => i.kind === 'level_proof');
  assertEquals((await LP.xpList({ id: X })).items.map((i: Row) => i.dims.length), [3]);
  assertEquals([...(await LP.waitingByExpert())], [[X, 1]]);
  assertEquals(await box(), []);
  for (const r of w.tables.level_proofs) r.submitted_at = old;
  assertEquals((await box()).map((i: Row) => [i.participant_id, i.title, i.late]), [[P, 'سارة', true]]);
  for (const r of w.tables.level_proofs) r.submitted_at = new Date().toISOString();
  w.tables.cohorts[0].advisor_expert_id = null;
  assertEquals((await box()).map((i: Row) => i.late), [false]);
  w.tables.cohorts[0].advisor_expert_id = X;
  await read(w, 'impact', 'beginner'); await LP.object(me, { dimension: 'impact', text: 'أرى أن مستواي أعلى' });
  assertEquals((await box()).map((i: Row) => i.sub), ['اعتراض على المستوى']);
}));
