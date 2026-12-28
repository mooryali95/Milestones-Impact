// تقدير المقيّم في قياس الأثر: سؤال خانة المدير المكتوب يصل المستشار وحده، وغيره لا يُسأل ولا يُحفظ له نص، و«لا أستطيع
// الحكم» في «الآن» تكفي وحدها. ومعه موجة 360 الثانية: ترشيحها لا يكشف من أرسل في الأولى، وما يصل المشارك بلا أعداد.
import './_test_env.ts';
const { installFake } = await import('./_fake_db.ts');
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
const { hash, raterMail } = await import('./core.ts');
const { managerItemsFor, raterGet, raterSubmit } = await import('./impact.ts');
const FB = await import('./feedback360.ts');
const { resetSettingsCache } = await import('./settings.ts');

type Row = Record<string, any>;
const PID = '00000000-0000-4000-8000-0000000000a1';
const CYCLE = '00000000-0000-4000-8000-0000000000c1';
const TOKEN = 'T'.repeat(43);
const OPTIONS = [...['نادرًا جدًا', 'نادرًا', 'أحيانًا', 'غالبًا', 'دائمًا'].map((label, score) => ({ label, score })), { label: 'لا ينطبق', score: -1 }];
const NA = 5;
const q = (id: string, sort: number): Row => ({ id, instrument_id: 'i1', active: true, tier: 'behavior', dimension: 'impact', sort, text_ar: id, text_rater_ar: `يقيس ${id}`, options: OPTIONS });

async function setup(rater: Row = {}, more: Record<string, Row[]> = {}) {
  const t: Record<string, Row[]> = {
    participants: [{ id: PID, full_name: 'سارة', organization_id: null }], app_settings: [], audit_log: [], consent_events: [], learning_models: [], model_submissions: [],
    questions: [q('q1', 1), q('q2', 2)], stage_requirements: [], participant_requirements: [], cohorts: [], programs: [{ id: 'p1', is_default: true }], program_enrollments: [], feedback_cycles: [],
    raters: [{ id: 'r1', participant_id: PID, instrument_id: 'i1', email: 'boss@x.sa', full_name: 'أحمد', relation: 'manager', phase: 'post', status: 'invited', cycle_id: null,
      token_hash: await hash(TOKEN), token_hashes: [], expires_at: new Date(Date.now() + 864e5).toISOString(), opened_at: 'x', ...rater }], ...more,
  };
  installFake(t, { embed: (n, r, all) => (n === 'raters' ? { participants: all.participants.find((p) => p.id === r.participant_id) || null } : null) });
  resetSettingsCache();
  return t;
}
const send = (answers: Row, open?: Row, more: Row = {}) => raterSubmit({ t: TOKEN, contact_freq: 'weekly', answers, open, ...more });
const FULL = { q1: { now: 3, before: 1 }, q2: { now: 2, before: 2 } };
const OLD = { continue: 'قديم 1', start: 'قديم 2', stop: 'قديم 3' };

Deno.test('خانة المدير: سؤال واحد مكتوب ووعد يقول من يقرؤه، وغيرها بلا سؤال ولا وعد', async () => {
  for (const phase of ['pre', 'post']) {
    await setup({ phase });
    const g: any = await raterGet({ t: TOKEN });
    assertEquals(g.open.map((x: any) => [x.k, x.label]), [['coach', 'ما الذي لو بدأه أو زاد منه لصار أكثر أثرًا؟']]);
    assert(g.open[0].hint.includes('بلا أسماء'));
    assert(g.promise.includes('ويقرؤهما مستشاره'));
  }
  for (const relation of ['peer', 'report']) {
    await setup({ relation });
    const g: any = await raterGet({ t: TOKEN });
    assertEquals([g.open, 'promise' in g], [[], false]);
  }
  await setup({ relation: 'peer', phase: 'f360' }, { app_settings: [{ key: 'feedback360', value: { enabled: true } }] });
  const f: any = await raterGet({ t: TOKEN });
  assertEquals(['open' in f, f.promise.startsWith('يُجمع تقديرك مع تقدير مقيّمَين آخرين على الأقل، ولا يظهر منفردًا.')], [false, true]);
});

Deno.test('المكتوب: مفتاح المدير وحده يُحفظ مقصوصًا، وأسئلة النسخة السابقة وملاحظتها لا تُحفظ لأحد في قياس الأثر', async () => {
  let t = await setup();
  await send(FULL, { ...OLD, coach: `  ${'أ'.repeat(700)} ` }, { comment: 'ملاحظة قديمة' });
  assertEquals([Object.keys(t.raters[0].open_answers), t.raters[0].open_answers.coach.length, t.raters[0].comment], [['coach'], 600, null]);
  t = await setup();
  await send(FULL, { coach: '   ' });
  assertEquals(t.raters[0].open_answers, null);
  t = await setup({ relation: 'peer' });
  await send(FULL, { ...OLD, coach: 'رأي زميل' }, { comment: 'ملاحظة قديمة' });
  assertEquals([t.raters[0].status, t.raters[0].open_answers, t.raters[0].comment], ['submitted', null, null]);
  // و360 كما كان: أسئلته الثلاثة، ولا مفتاح المدير
  t = await setup({ relation: 'manager', phase: 'f360', cycle_id: CYCLE }, { app_settings: [{ key: 'feedback360', value: { enabled: true } }], feedback_cycles: [{ id: CYCLE, status: 'open' }] });
  await send({ q1: { now: 3 }, q2: { now: 2 } }, { ...OLD, coach: 'x' });
  assertEquals(t.raters[0].open_answers, OLD);
});

Deno.test('«لا أستطيع الحكم» في «الآن» تكفي: لا يُشترط «قبل» ولا يُحفظ، ونسخة سابقة ترسل الاثنين تُقبل، وغيرها يبقى إلزاميًا', async () => {
  let t = await setup();
  const g: any = await raterGet({ t: TOKEN });
  assertEquals(g.questions[0].options.map((o: any) => [!!o.na, o.na ? o.label : '']), [...Array(5).fill([false, '']), [true, 'لا أستطيع الحكم']]);
  await send({ q1: { now: NA }, q2: { now: 2, before: NA } });
  assertEquals(t.raters[0].answers, { q1: { now: NA }, q2: { now: 2, before: NA } });
  t = await setup();
  await send({ q1: { now: NA, before: 3 }, q2: { now: 2, before: 1 } });
  assertEquals(t.raters[0].answers, { q1: { now: NA }, q2: { now: 2, before: 1 } });
  for (const bad of [{ now: 3 }, { before: 3 }, { now: 9 }, { now: 3, before: 9 }, null]) {
    t = await setup();
    await assertRejects(() => send({ q1: bad as any, q2: { now: 2, before: 1 } }), Error, 'أكمل التقديرين');
    assertEquals(t.raters[0].status, 'invited');
  }
});

Deno.test('بطاقة المستشار: ما كتبه المدير وصلته، والمحجوب والنصوص القديمة لا تُعرض، ولا مقيّم غيره', async () => {
  const done = { status: 'submitted', submitted_at: '2026-12-01T00:00:00Z', contact_freq: 'weekly', answers: { q1: { now: NA, before: 1 } } };
  let t = await setup({ ...done, open_answers: { ...OLD, coach: 'يفوض أبكر' } });
  t.raters.push({ ...t.raters[0], id: 'r2', relation: 'peer', open_answers: { coach: 'رأي زميل' } });
  const list: any = await managerItemsFor(PID);
  assertEquals(list.map((x: any) => [x.phase, x.idea, x.contact_ar, x.items[0].now]), [['post', 'يفوض أبكر', 'أسبوعيًا', 'لا أستطيع الحكم']]);
  assert(!/قديم|رأي زميل/.test(JSON.stringify(list)));
  t = await setup({ ...done, open_answers: { coach: 'يفوض أبكر' }, comment_hidden: true });
  assertEquals((await managerItemsFor(PID) as any)[0].idea, null);
  t = await setup({ ...done, contact_freq: 'less' });
  assertEquals((await managerItemsFor(PID) as any)[0].contact_ar, 'أقل من مرة في الشهر');
  t = await setup({ ...done, open_answers: OLD });
  assertEquals((await managerItemsFor(PID) as any)[0].idea, null);
});

Deno.test('حجب الملاحظة يشمل ما كتبه المدير في قياس الأثر، بسطر في السجل', async () => {
  const RID = '00000000-0000-4000-8000-0000000000d1';
  const t = await setup({ id: RID, status: 'submitted', open_answers: { coach: 'x' } });
  assertEquals(await FB.adminHideComment({ email: 'a@x.sa', role: 'admin', method: 'passkey' } as any, { rater_id: RID }), { success: true, hidden: true });
  assertEquals([t.raters[0].comment_hidden, t.audit_log.length], [true, 1]);
});

Deno.test('دعوة المدير تقول من يقرأ وما الغرض، ودعوة الزميل كما كانت', () => {
  const m = raterMail('أحمد', 'سارة', 'https://x/rate?t=1', 'post', undefined, [], true);
  assert(m.includes('ويقرؤهما مستشاره') && m.includes('لقياس أثر البرنامج وتوجيه المشارك فيه') && !m.includes('لقياس أثر البرنامج وحده'));
  const p = raterMail('أحمد', 'سارة', 'https://x/rate?t=1', 'post');
  assert(!p.includes('مستشاره') && p.includes('لقياس أثر البرنامج وحده'));
});

Deno.test('360: المشارك تصله حالة بلا أعداد في النافذة المفتوحة وحدها', async () => {
  const at = new Date(Date.now() - 3 * 864e5).toISOString();
  const rater = (n: number, relation: string, status: string) => ({ id: `r${n}`, cycle_id: CYCLE, relation, status, submitted_at: status === 'submitted' ? at : null, email: `r${n}@x.sa`, full_name: `مقيّم ${n}` });
  for (const [status, progress] of [['open', { manager: 'waiting', others: 'enough' }], ['closed', null], ['released', null], ['cancelled', null]] as const) {
    await setup({}, { app_settings: [{ key: 'feedback360', value: { enabled: true } }], feedback_cycles: [{ id: CYCLE, participant_id: PID, wave: 't1', instrument_id: 'i1', status, created_at: at }],
      raters: [rater(1, 'manager', 'invited'), ...[2, 3, 4].map((n) => rater(n, 'peer', 'submitted')), rater(5, 'report', 'invited'), rater(6, 'report', 'invited')] });
    const c = (await FB.mine({ id: PID }) as any).cycles[0];
    assertEquals([c.progress, c.nominees], [progress, []]);
    // للواجهة السابقة: المجموعات كلها أصفار، ولو أرسل منها من أرسل
    assertEquals(Object.values(c.counts), Array(4).fill({ invited: 0, submitted: 0 }));
    assert(!/@x\.sa|مقيّم \d|:"submitted"/.test(JSON.stringify(c)));
  }
});

Deno.test('360: الموجة الثانية ترشّح كل من دُعي في الأولى، أرسل أو لم يرسل، ولا الملغى', async () => {
  const closed = new Date(Date.now() - 400 * 864e5).toISOString();
  const t = await setup({}, { app_settings: [{ key: 'feedback360', value: { enabled: true } }], organizations: [],
    feedback_cycles: [{ id: CYCLE, participant_id: PID, wave: 't1', instrument_id: 'i1', status: 'released', closed_at: closed, created_at: closed }],
    raters: [['a', 'submitted'], ['b', 'invited'], ['c', 'revoked']].map(([n, status]) => ({ id: n, cycle_id: CYCLE, relation: 'peer', status, email: `${n}@x.sa`, full_name: n })) });
  await FB.start({ id: PID, organization_id: null });
  assertEquals(t.raters.filter((r) => r.cycle_id !== CYCLE).map((r) => [r.email, r.status]), [['a@x.sa', 'nominated'], ['b@x.sa', 'nominated']]);
});

Deno.test('نسخة البيانات: مقيّموه بترتيب ثابت لا يتبع آخر من حُدّث صفه، وبلا ما كتبه مديره', async () => {
  const { exportData } = await import('./privacy.ts');
  const row = (id: string) => ({ id, participant_id: PID, phase: 'f360', status: 'submitted', submitted_at: 'x', expires_at: 'y', email: `${id}@x.sa` });
  await setup({}, { raters: [row('c'), row('a'), { ...row('b'), phase: 'post', relation: 'manager', open_answers: { coach: 'يفوض أبكر' } }] });
  const r: any = await exportData({ id: PID });
  const list = (r.export.data ?? r.export.tables).raters as Row[];
  assertEquals(list.map((x) => [x.id, 'expires_at' in x]), [['a', false], ['b', true], ['c', false]]);
  assert(!JSON.stringify(r).includes('يفوض أبكر'));
});
