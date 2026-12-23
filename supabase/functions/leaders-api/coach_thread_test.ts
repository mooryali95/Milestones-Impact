// خيط الجلسات الفردية: الخبير يؤكد جلسته هو وحدها في وقتها، ولا يغيّر ما أكده غيره، والخطوة لا تصل إلى غير أصحابها
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const CT = await import('./coach-thread.ts');
const { nothingAtHand } = await import('./journey-map.js');
const { lastWorkAt } = await import('./cohort-times.ts');
const { cleanStep, lastStep, markState, STEP_MAX, briefOf } = await import('./coach-thread.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const NOW = Date.now(), HOUR = 36e5, DAY = 864e5;
const iso = (ms: number) => new Date(NOW + ms).toISOString();
const ME = { id: U(1), email: 'coach@x.sa', status: 'active', roles: ['coach'], contracted_at: '2026-01-01', full_name: 'د. منى' } as Row;
const OTHER = U(2), P = U(10);
const ses = (n: number, x: Row = {}) => ({ id: U(100 + n), participant_id: P, expert_id: ME.id, group_id: null, status: 'booked', starts_at: iso(-2 * HOUR), ends_at: iso(-HOUR), commitment: null, confirmed_by: null, updated_at: iso(0), ...x });
const world = (rows: Row[]) => installFake({
  participants: [{ id: P, full_name: 'سارة', email: 's@x.sa', status: 'active', is_demo: true }], experts: [ME], cohorts: [], cohort_experts: [], cohort_groups: [],
  expert_requests: [{ participant_id: P, expert_id: ME.id, status: 'accepted', role: 'coach' }], coaching_sessions: rows, audit_log: [], participant_observations: [], enrollments: [],
  programs: [{ id: 'prog', is_default: true, archived_at: null, name: 'البرنامج' }], journey_stages: [], stage_requirements: [], placements: [],
}) as any;
const T = (db: any, t: string): Row[] => db.tables[t];

Deno.test('متى يؤكد: بعد بدئها وحتى أسبوع، وجلسته لا الجماعية، وما أكده غيره تُكتب خطوته وحدها', () => {
  assertEquals(markState(ses(1), ME.email), 'confirm');
  assertEquals(markState(ses(1, { starts_at: iso(HOUR), ends_at: iso(2 * HOUR) }), ME.email), null);
  assertEquals(markState(ses(1, { starts_at: iso(-9 * DAY), ends_at: iso(-8 * DAY) }), ME.email), null);
  assertEquals(markState(ses(1, { group_id: U(5) }), ME.email), null);
  assertEquals(markState(ses(1, { status: 'attended', confirmed_by: 'COACH@x.sa' }), ME.email), 'edit');
  assertEquals(markState(ses(1, { status: 'attended', confirmed_by: 'admin@x.sa' }), ME.email), 'step');
  assertEquals(markState(ses(1, { status: 'no_show', confirmed_by: 'admin@x.sa' }), ME.email), null);
  assertEquals(markState(ses(1, { status: 'cancelled' }), ME.email), null);
});

Deno.test('آخر خطوة: من آخر جلسة حضرها، والجلسة التي بلا خطوة تطوي ما قبلها', () => {
  const old = ses(1, { status: 'attended', starts_at: iso(-9 * DAY), commitment: 'قديمة' });
  assertEquals(lastStep([old])?.text, 'قديمة');
  assertEquals(lastStep([old, ses(2, { status: 'attended' })]), null);
  assertEquals(lastStep([old, ses(2, { status: 'no_show' })])?.text, 'قديمة');
  assertEquals(cleanStep('  يعرض \n الخطة  '), 'يعرض الخطة');
  assertEquals(cleanStep('س'.repeat(900)).length, STEP_MAX);
});

Deno.test('الموجز: سبرنته وسؤاله وما بيده بالاسم وما ينتظر المراجعة، بلا الاختياري', () => {
  const it = (title_ar: string, x: Row = {}) => ({ id: title_ar, title_ar, kind: 'model', required: true, status: 'pending', ...x });
  const b = briefOf([{ key: 'a', title_ar: 'الجدوى', status: 'active', sprint: { n: 1, of: 3, unit: 'سبرنت', ask: 'هل تستحق؟' }, items: [it('البطاقة'), it('الفرضية', { status: 'submitted' }), it('الباب', { status: 'done' }), it('إضافي', { required: false })] }]);
  assertEquals(b, { title: 'الجدوى', no: 'سبرنت 1 من 3', ask: 'هل تستحق؟', left: ['البطاقة'], review: ['الفرضية'] });
});

Deno.test('يؤكد جلسته بخطوة، ويعدّلها، والسجل بلا نص الخطوة', async () => {
  const db = world([ses(1)]);
  const r = await CT.expertMark(ME, { id: U(101), status: 'attended', step: ' يعرض الخطة على مديره ' });
  assertEquals([r.status, r.step], ['attended', 'يعرض الخطة على مديره']);
  const s = T(db, 'coaching_sessions')[0];
  assertEquals([s.status, s.commitment, s.confirmed_by], ['attended', 'يعرض الخطة على مديره', ME.email]);
  await CT.expertMark(ME, { id: U(101), status: 'attended', step: '' });
  assertEquals(T(db, 'coaching_sessions')[0].commitment, null);
  assert(!JSON.stringify(T(db, 'audit_log')).includes('مديره'));
});

Deno.test('جلسة غيره والمعرّف المجهول برد واحد، والجماعية والمغلقة وما أكده الفريق تُرفض', async () => {
  const db = world([ses(1, { expert_id: OTHER }), ses(2, { group_id: U(9) }), ses(3, { starts_at: iso(-9 * DAY), ends_at: iso(-8 * DAY) }), ses(4, { status: 'attended', confirmed_by: 'admin@x.sa' })]);
  const mark = (n: number, x: Row = {}) => CT.expertMark(ME, { id: U(n), status: 'attended', ...x });
  const a = await assertRejects(() => mark(101)) as Error, b = await assertRejects(() => mark(999)) as Error;
  assertEquals(a.message, b.message);
  await assertRejects(() => mark(102), Error, 'جماعية');
  await assertRejects(() => mark(103), Error, 'أيام');
  await assertRejects(() => mark(104, { status: 'no_show' }), Error, 'فريق الإدارة');
  await assertRejects(() => mark(104, { status: 'cancelled' }), Error, 'غير صالحة');
  await mark(104, { step: 'خطوة' });
  const s = T(db, 'coaching_sessions')[3];
  assertEquals([s.status, s.confirmed_by, s.commitment], ['attended', 'admin@x.sa', 'خطوة']);
});

Deno.test('لم يحضر: لا خطوة، وتنبيه واحد للمشارك، والتصحيح يسحبه ثم يُسجَّل غياب جديد', async () => {
  const db = world([ses(1, { commitment: 'سابقة' })]);
  await CT.expertMark(ME, { id: U(101), status: 'no_show', step: 'لا تُكتب' });
  await CT.expertMark(ME, { id: U(101), status: 'no_show' });
  assertEquals(T(db, 'coaching_sessions')[0].commitment, null);
  assertEquals(T(db, 'participant_observations').length, 1);
  await CT.expertMark(ME, { id: U(101), status: 'attended', step: 'خطوة' });
  assertEquals(T(db, 'participant_observations'), []);
  await CT.expertMark(ME, { id: U(101), status: 'no_show' });
  assertEquals(T(db, 'participant_observations').length, 1);
});

Deno.test('خطوة خبير آخر لا يراها المسند في الموجز، والمشارك يرى آخر خطوة واسم صاحبها', async () => {
  world([ses(1, { starts_at: iso(DAY), ends_at: iso(DAY + HOUR) }), ses(2, { expert_id: OTHER, status: 'attended', commitment: 'مع غيره' })]);
  const b: any = await CT.brief({ ...ME, id: ME.id }, { id: U(101) });
  assertEquals(b.last, null);
  await assertRejects(() => CT.brief(ME, { id: U(102) }), Error, 'ليست من جلساتك');
  assertEquals((await CT.stepFor(P))?.text, 'مع غيره');
});

Deno.test('لكل خبير خيطه: جلسة غيره بلا خطوة لا تمحو خطوته، وخطوة قديمة أو كُتبت قبل الميزة لا تُعرض', async () => {
  const mine = ses(1, { status: 'attended', starts_at: iso(-3 * DAY), commitment: 'خطوة المستشار' });
  assertEquals(lastStep([mine, ses(2, { expert_id: OTHER, status: 'attended' })])?.text, 'خطوة المستشار');
  assertEquals(lastStep([{ ...mine, updated_at: '2026-11-01T00:00:00Z' }]), null);
  world([{ ...mine, starts_at: iso(-60 * DAY) }]);
  assertEquals(await CT.stepFor(P), null);
  // للمستشار خطوة غيره منسوبة إلى غيره، وخطوته هو أولًا
  const next = ses(3, { starts_at: iso(DAY), ends_at: iso(DAY + HOUR) }), other = ses(2, { expert_id: OTHER, status: 'attended', commitment: 'مع غيره' });
  const db = world([next, other]);
  T(db, 'cohorts').push({ id: U(50), name: 'د', status: 'active', advisor_expert_id: ME.id, is_default: false, program_id: 'prog', schedule: {} });
  T(db, 'enrollments').push({ participant_id: P, cohort_id: U(50), status: 'active', created_at: iso(-DAY) });
  assertEquals(((await CT.brief({ ...ME, roles: ['advisor'] }, { id: U(103) })) as any).last.mine, false);
  T(db, 'coaching_sessions').push(mine);
  assertEquals(((await CT.brief({ ...ME, roles: ['advisor'] }, { id: U(103) })) as any).last, { text: 'خطوة المستشار', at: mine.starts_at, mine: true });
});

Deno.test('من ليس مستشاره ولا مسندًا له: خطوته هو وحدها، بلا موجز رحلته', async () => {
  const db = world([ses(1, { starts_at: iso(DAY), ends_at: iso(DAY + HOUR) }), ses(2, { status: 'attended', commitment: 'خطوتي' })]);
  T(db, 'expert_requests').splice(0);
  const b: any = await CT.brief(ME, { id: U(101) });
  assertEquals([b.file, b.now, b.last?.text], [false, null, 'خطوتي']);
});

Deno.test('سبقه المدير في اللحظة نفسها: يُرد ولا يُكتب فوقه', async () => {
  const db = world([ses(1)]);
  const { db: core } = await import('./core.ts');
  const from = core.from;
  (core as any).from = (t: string) => { const q = (from as any).call(core, t); if (t === 'coaching_sessions') { const up = q.update.bind(q); q.update = (r: Row) => { T(db, 'coaching_sessions')[0].status = 'cancelled'; return up(r); }; } return q; };
  try { await assertRejects(() => CT.expertMark(ME, { id: U(101), status: 'attended' }), Error, 'قبل حفظك'); } finally { (core as any).from = from; }
  assertEquals(T(db, 'coaching_sessions')[0].status, 'cancelled');
});

Deno.test('الموجز: جلستكما القادمة لا تحجب ما فُتح بعد سبرنتها، ومن لم يملأ ملفه لم «يسلّم ما عليه»', () => {
  const sp = (n: number) => ({ n, of: 3, unit: 'سبرنت', ask: '' });
  const co = { id: 'c', title_ar: 'جلسة', kind: 'coaching', required: true, status: 'pending', activity: { type: 'coaching', sessions: [{ status: 'booked', starts_at: iso(DAY) }] } };
  const b: any = briefOf([{ key: 'a', title_ar: 'الجدوى', status: 'active', sprint: sp(1), items: [co] }, { key: 'b', title_ar: 'البناء', status: 'active', sprint: sp(2), items: [{ id: 'k', title_ar: 'خطة القياس', kind: 'model', required: true, status: 'pending' }] }] as any);
  assertEquals([b.title, b.left], ['البناء', ['خطة القياس']]);
  const auto = (code: string) => [{ key: 'p', title_ar: 'ملفك', status: 'active', items: [{ id: code, code, title_ar: code, kind: 'form', auto: true, required: true, status: 'pending' }] }, { key: 'a', title_ar: 'الجدوى', status: 'locked', sprint: sp(1), items: [] }] as any;
  for (const code of ['P-INFO', 'A-DONE', 'E-POST']) assertEquals([nothingAtHand(auto(code)), briefOf(auto(code))?.left], [false, [code]], code);
  assertEquals(nothingAtHand(auto('AP-OK')), true);
});

Deno.test('آخر عمل: وقت تسليمه لا وقت اعتماد المراجع، وما أتمه بلا مراجع بوقت إتمامه', async () => {
  const db = world([]);
  T(db, 'participants');
  db.tables.participant_requirements = [
    { participant_id: P, requirement_id: U(30), status: 'done', submitted_at: iso(-20 * DAY), completed_at: iso(-DAY), reviewed_by: 'a@x.sa' },
    { participant_id: P, requirement_id: U(31), status: 'done', submitted_at: null, completed_at: iso(-25 * DAY), reviewed_by: null }];
  assertEquals((await lastWorkAt([P])).get(P), iso(-20 * DAY));
});
