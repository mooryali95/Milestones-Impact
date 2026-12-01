// شبكة الأيام (باني الرحلة v4، المرحلة 1 «الندوة»): المولّد و«كرّر لمجموعة» والإلغاء بلا حذف، والعد بالأيام المختلفة لمجموعة
// المشارك، وقبول يوم مجموعة أخرى بالمفتاح والسعة، والمطابقة: بلا علَم الدفعة أو قبل الترحيل كل شيء كما كان. بقاعدة في الذاكرة
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
import { cleanGenerator, copyDays, crossGroupRefusal, dayCount, generateDays, mergeDays, trainingDays } from './nadwa-days.js';
import { workshopStatus } from './logic.js';
const ND = await import('./nadwa-days.ts');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const COHORT = U(880001), REQ = U(880002), G1 = U(880003), G2 = U(880004), P1 = U(880005), P2 = U(880006), TR = U(880007);
const ADMIN = { email: 'a@example.sa' };

function world(extra: Row = {}) {
  return {
    cohorts: [{ id: COHORT, name: 'الندوة', program_id: 'prog', advisor_expert_id: null, ...extra }],
    stage_requirements: [{ id: REQ, program_id: 'prog', kind: 'workshop', title_ar: 'الأيام التدريبية', stage_key: 'training', active: true, config: { verify: 'qr', sessions_required: 1 } }],
    cohort_groups: [{ id: G1, cohort_id: COHORT, name: 'المجموعة 1', sort: 1 }, { id: G2, cohort_id: COHORT, name: 'المجموعة 2', sort: 2 }],
    cohort_group_members: [{ cohort_id: COHORT, participant_id: P1, group_id: G1 }, { cohort_id: COHORT, participant_id: P2, group_id: G2 }],
    cohort_experts: [{ cohort_id: COHORT, expert_id: TR }],
    experts: [{ id: TR, full_name: 'مدرب', status: 'active', roles: ['coach'] }],
    workshop_sessions: [] as Row[],
    workshop_attendance: [] as Row[],
    audit_log: [] as Row[],
  } as Record<string, Row[]>;
}
const gen = (extra: Row = {}) => ({ cohort_id: COHORT, requirement_id: REQ, group_id: G1, start: '2027-01-03', weekdays: [0, 2], count: 3, time: '09:00', minutes: 360,
  mode: 'in_person', location_ar: 'القاعة', capacity: 25, expert_id: TR, goals: ['هدف 1', 'هدف 2', 'هدف 3'], ...extra });

Deno.test('المولّد النقي: أول ثلاثة أيام من الأحد والثلاثاء بتوقيت الرياض، بمفاتيح «يوم 1» وما بعده وهدف لكل يوم', () => {
  const g = cleanGenerator(gen()) as any;
  const days = generateDays(g);
  assertEquals(days.map((d) => d.day_key), ['يوم 1', 'يوم 2', 'يوم 3']);
  assertEquals(days[0].starts_at, '2027-01-03T06:00:00.000Z');
  assertEquals(days[1].starts_at, '2027-01-05T06:00:00.000Z');
  assertEquals(days[2].starts_at, '2027-01-10T06:00:00.000Z');
  assertEquals(days[2].day_goal_ar, 'هدف 3');
  assert('error' in cleanGenerator({ ...gen(), weekdays: [] }));
  assert('error' in cleanGenerator({ ...gen(), count: 0 }));
});

Deno.test('الدمج لا يحذف: ما فيه حضور يبقى، وما لم يبدأ يُنقل، والزائد يُلغى', () => {
  const next = generateDays(cleanGenerator(gen({ count: 2 })) as any);
  const existing = [
    { id: 'a', day_key: 'يوم 1', starts_at: '2027-01-01T06:00:00Z', active: true },
    { id: 'b', day_key: 'يوم 2', starts_at: '2027-02-01T06:00:00Z', active: true },
    { id: 'c', day_key: 'يوم 3', starts_at: '2027-02-02T06:00:00Z', active: true },
  ];
  const plan = mergeDays(next, existing, { a: 2 }, Date.parse('2026-12-01'));
  assertEquals(plan.map((p) => `${p.op}:${p.id || p.day.day_key}`), ['keep:a', 'update:b', 'cancel:c']);
});

Deno.test('العد بالأيام المختلفة: أيام مجموعته مطلوبة، والحضور مع مجموعة أخرى بالمفتاح نفسه يُحتسب', () => {
  const s = (id: string, key: string, group: string, attended = false) => ({ id, day_key: key, group_id: group, attended });
  const live = [s('1', 'يوم 1', G1), s('2', 'يوم 2', G1, true), s('3', 'يوم 1', G2, true), s('4', 'يوم 3', G2, true)];
  const c = dayCount(live, G1);
  assertEquals([c.count, c.total], [2, 2]);
  assertEquals(crossGroupRefusal({ group_id: G2, day_key: 'يوم 1', capacity: 2 }, G1, new Set(['يوم 1']), 1), null);
  assertEquals(crossGroupRefusal({ group_id: G2, day_key: 'يوم 1', capacity: 2 }, G1, new Set(['يوم 1']), 2), 'full');
  assertEquals(crossGroupRefusal({ group_id: G2, day_key: 'يوم 9', capacity: null }, G1, new Set(['يوم 1']), 0), 'other_day');
});

Deno.test('مطابقة: workshopStatus بلا days يطابق النتيجة القديمة حرفيًا ولو حملت الجلسات مفاتيح', () => {
  const now = Date.parse('2027-02-01T00:00:00Z');
  const sessions = [
    { id: '1', requirement_id: REQ, title_ar: 'يوم 1', starts_at: '2027-01-03T06:00:00Z', ends_at: '2027-01-03T12:00:00Z', active: true, mode: 'in_person' },
    { id: '2', requirement_id: REQ, title_ar: 'يوم 2', starts_at: '2027-01-05T06:00:00Z', ends_at: '2027-01-05T12:00:00Z', active: true, mode: 'in_person' },
  ];
  const att = new Set(['1']);
  const before = workshopStatus({ sessions_required: 2 }, sessions, att, now);
  const keyed = sessions.map((s, i) => ({ ...s, day_key: `يوم ${i + 1}`, group_id: G1 }));
  const after = workshopStatus({ sessions_required: 2 }, keyed, att, now);
  assertEquals([after.done, after.count, after.total], [before.done, before.count, before.total]);
  // بلا مجموعة في دفعة أيامها بمجموعات: العد بالأيام المختلفة كذلك
  assertEquals((after as any).by_day, true);
  const days = workshopStatus({ sessions_required: 9 }, keyed, att, now, { group: G1 }) as any;
  assertEquals([days.by_day, days.count, days.total, days.done], [true, 1, 2, false]);
  assertEquals(days.days.map((d: Row) => d.state), ['attended', 'missed']);
});

Deno.test('«تدريبك» يعرض أيام مجموعته وحدها بحالة واحدة، والملغى «أُلغي»', () => {
  const raw = [
    { id: '1', day_key: 'يوم 1', group_id: G1, title_ar: 'أ', starts_at: '2027-01-03T06:00:00Z', ends_at: '2027-01-03T12:00:00Z', active: true, day_goal_ar: 'هدف' },
    { id: '2', day_key: 'يوم 1', group_id: G2, title_ar: 'ب', starts_at: '2027-01-04T06:00:00Z', ends_at: '2027-01-04T12:00:00Z', active: true },
    { id: '3', day_key: 'يوم 2', group_id: G1, title_ar: 'ج', starts_at: '2027-01-05T06:00:00Z', ends_at: '2027-01-05T12:00:00Z', active: false },
  ];
  const t = trainingDays(raw, [{ id: '2', day_key: 'يوم 1', attended: true }], G1, Date.parse('2027-01-10'));
  assertEquals(t.map((d) => [d.key, d.state, d.goal]), [['يوم 1', 'attended', 'هدف'], ['يوم 2', 'cancelled', null]]);
});

Deno.test('المولّد على القاعدة: معاينة بلا كتابة، ثم حفظ يكتب الأيام في معاملة واحدة، وإعادة التوليد لا تحذف', async () => {
  const t = world();
  const f = installFake(t);
  ND.resetDaysReady();
  const pv = await ND.generate(ADMIN, { ...gen(), preview: true }) as any;
  assertEquals(pv.plan.length, 3);
  assertEquals(t.workshop_sessions.length, 0);
  await ND.generate(ADMIN, gen());
  assertEquals(t.workshop_sessions.length, 3);
  assertEquals('day_counting' in t.cohorts[0], false);
  assertEquals((await ND.grid({ cohort_id: COHORT }) as any).by_day, true);
  assert(t.workshop_sessions.every((s) => s.group_id === G1 && s.cohort_id === COHORT && s.secret));
  // حضور في اليوم الأول ثم توليد بيومين: الأول يبقى، والثاني يُنقل، والثالث يُلغى ولا يُحذف
  t.workshop_attendance.push({ session_id: t.workshop_sessions[0].id, participant_id: P1, method: 'qr' });
  await ND.generate(ADMIN, gen({ count: 2, start: '2027-01-10' }));
  assertEquals(t.workshop_sessions.length, 3);
  assertEquals(t.workshop_sessions.find((s) => s.day_key === 'يوم 3')!.active, false);
  assertEquals(t.workshop_sessions.find((s) => s.day_key === 'يوم 1')!.starts_at, '2027-01-03T06:00:00.000Z');
  // «كرّر لمجموعة»: المفاتيح نفسها للمجموعة الثانية، بلا الملغى
  await ND.copy(ADMIN, { cohort_id: COHORT, requirement_id: REQ, from_group_id: G1, to_group_id: G2, shift_days: 1 });
  assertEquals(t.workshop_sessions.filter((s) => s.group_id === G2).map((s) => s.day_key).sort(), ['يوم 1', 'يوم 2']);
  const grid = await ND.grid({ cohort_id: COHORT }) as any;
  assertEquals([grid.ready, grid.groups.length, grid.keys], [true, 2, ['يوم 1', 'يوم 2', 'يوم 3']]);
  assertEquals(grid.trainers, [{ id: TR, full_name: 'مدرب' }]);
  f.restore?.();
});

Deno.test('حارس الحضور: يوم مجموعة أخرى بالمفتاح نفسه يُقبل بسعة، ويُرفض بغيرها، وجلسة بلا مجموعة لا حارس', async () => {
  const t = world();
  t.workshop_sessions.push(
    { id: U(1), requirement_id: REQ, cohort_id: COHORT, group_id: G1, day_key: 'يوم 1', active: true, capacity: 1 },
    { id: U(2), requirement_id: REQ, cohort_id: COHORT, group_id: G2, day_key: 'يوم 1', active: true, capacity: 1 },
    { id: U(3), requirement_id: REQ, cohort_id: COHORT, group_id: G2, day_key: 'يوم 2', active: true, capacity: null },
  );
  installFake(t);
  ND.resetDaysReady();
  await ND.dayGuard({ id: P1 }, t.workshop_sessions[1]);
  await assertRejects(() => ND.dayGuard({ id: P1 }, t.workshop_sessions[2]), Error, 'ليس من أيام مجموعتك');
  t.workshop_attendance.push({ session_id: U(2), participant_id: P2 });
  await assertRejects(() => ND.dayGuard({ id: P1 }, t.workshop_sessions[1]), Error, 'اكتمل');
  await ND.dayGuard({ id: P1 }, { id: U(4), requirement_id: REQ, cohort_id: COHORT, group_id: null, day_key: null, active: true });
  assertEquals(await ND.dayGroupFor(P1, COHORT), G1);
  assertEquals(await ND.dayGroupFor(U(99), COHORT), null);
});

Deno.test('قبل الترحيل: الشبكة «غير مفعّلة بعد»، والكتابة مرفوضة، والعد القديم', async () => {
  const t = world();
  installFake(t, { fail: (table: string, op: any) => (op.kind === 'select' && /day_key/.test(op.cols || '') ? { code: '42703', message: 'column does not exist' } : null) });
  ND.resetDaysReady();
  assertEquals((await ND.grid({ cohort_id: COHORT }) as any).ready, false);
  await assertRejects(() => ND.generate(ADMIN, gen()), Error, 'غير مفعّلة');
  assertEquals(await ND.dayGroupFor(P1, COHORT), null);
  ND.resetDaysReady();
});

Deno.test('اليوم بعد إعلانه لا يُحذف، ويُلغى ويُعاد بتحريره', async () => {
  const t = world();
  t.workshop_sessions.push({ id: U(9), requirement_id: REQ, cohort_id: COHORT, group_id: G1, day_key: 'يوم 1', title_ar: 'يوم 1', active: true, invited_at: '2026-11-30T00:00:00Z', starts_at: '2027-01-03T06:00:00Z', ends_at: '2027-01-03T12:00:00Z' });
  installFake(t);
  ND.resetDaysReady();
  await assertRejects(() => ND.dayDeleteGuard(U(9)), Error, 'لا يُحذف');
  await ND.editDay(ADMIN, { id: U(9), active: false });
  assertEquals(t.workshop_sessions[0].active, false);
  await ND.editDay(ADMIN, { id: U(9), active: true, starts_at: '2027-01-04T06:00:00Z', ends_at: '2027-01-04T12:00:00Z', day_goal_ar: 'جديد' });
  assertEquals([t.workshop_sessions[0].active, t.workshop_sessions[0].day_goal_ar, t.workshop_sessions.length], [true, 'جديد', 1]);
});

Deno.test('copyDays يحمل المفاتيح ويزيح المواعيد ولا يحمل المعرّف', () => {
  const out = copyDays([{ id: 'x', day_key: 'يوم 1', title_ar: 'أ', starts_at: '2027-01-03T06:00:00Z', ends_at: '2027-01-03T12:00:00Z', active: true }], 2);
  assertEquals(out[0].starts_at, '2027-01-05T06:00:00.000Z');
  assertEquals('id' in out[0], false);
});

Deno.test('تحرير يوم فيه حضور أو بدأ: لا نقل ولا إلغاء، والهدف والعنوان والمدرب تُقبل', async () => {
  const t = world();
  t.workshop_sessions.push({ id: U(11), requirement_id: REQ, cohort_id: COHORT, group_id: G1, day_key: 'يوم 1', title_ar: 'يوم 1', mode: 'in_person', active: true, starts_at: '2027-01-03T06:00:00Z', ends_at: '2027-01-03T12:00:00Z' });
  t.workshop_attendance.push({ session_id: U(11), participant_id: P1, method: 'qr' });
  installFake(t);
  ND.resetDaysReady();
  await assertRejects(() => ND.editDay(ADMIN, { id: U(11), active: false }), Error, 'لا يُنقل');
  await assertRejects(() => ND.editDay(ADMIN, { id: U(11), starts_at: '2027-01-05T06:00:00Z', ends_at: '2027-01-05T12:00:00Z' }), Error, 'لا يُنقل');
  await assertRejects(() => ND.editDay(ADMIN, { id: U(11), cohort_id: U(1), day_goal_ar: 'س' }), Error, 'ليس من هذه الدفعة');
  // الموعد نفسه مع الهدف: يمر
  await ND.editDay(ADMIN, { id: U(11), starts_at: '2027-01-03T06:00:00.000Z', ends_at: '2027-01-03T12:00:00.000Z', day_goal_ar: 'هدف', title_ar: 'عنوان' });
  assertEquals([t.workshop_sessions[0].active, t.workshop_sessions[0].day_goal_ar, t.workshop_sessions[0].title_ar], [true, 'هدف', 'عنوان']);
});

Deno.test('«أضف يومًا»: المفتاح التالي بعد أسبوع من آخر يوم، والقائم لا يُمس', async () => {
  const t = world();
  t.workshop_sessions.push({ id: U(12), requirement_id: REQ, cohort_id: COHORT, group_id: G1, day_key: 'يوم 1', title_ar: 'يوم التدريب 1', mode: 'online', join_url: 'https://x.y', capacity: 9, active: true, starts_at: '2027-01-03T06:00:00Z', ends_at: '2027-01-03T12:00:00Z' });
  installFake(t);
  ND.resetDaysReady();
  const pv = await ND.addDay(ADMIN, { cohort_id: COHORT, requirement_id: REQ, group_id: G1, preview: true }) as any;
  assertEquals(pv.summary, 'يُنشأ يوم واحد');
  await ND.addDay(ADMIN, { cohort_id: COHORT, requirement_id: REQ, group_id: G1 });
  const d = t.workshop_sessions.find((s) => s.day_key === 'يوم 2')!;
  assertEquals([d.title_ar, d.mode, d.capacity, d.starts_at, t.workshop_sessions[0].starts_at], ['يوم التدريب 2', 'online', 9, '2027-01-10T06:00:00.000Z', '2027-01-03T06:00:00Z']);
});

Deno.test('معاملة واحدة: خطوة تفشل في منتصف التوليد لا تترك يومًا نصف مكتوب', async () => {
  const t = world();
  // يوم قائم بلا مجموعة بالمفتاح «يوم 2» لا يمسه المولّد، ونسخة بالمفتاح نفسه لمجموعة أخرى تُقبل
  t.workshop_sessions.push({ id: U(20), requirement_id: REQ, cohort_id: COHORT, group_id: G2, day_key: 'يوم 1', title_ar: 'ق', active: true, starts_at: '2027-01-03T06:00:00Z', ends_at: '2027-01-03T12:00:00Z' });
  installFake(t, { rpc: (name: string, args: any, tables: any) => {
    if (name !== 'workshop_days_apply') return null;
    // كالقاعدة: تُكتب الخطوات ثم تفشل الأخيرة فتُلغى المعاملة كلها
    const keep = structuredClone(tables.workshop_sessions);
    for (const o of args.p_ops.slice(0, -1)) tables.workshop_sessions.push({ id: crypto.randomUUID(), ...o.day, group_id: args.p_group, cohort_id: args.p_cohort, requirement_id: args.p_requirement });
    tables.workshop_sessions = keep;
    return { data: null, error: { code: '23514', message: 'check violation' } };
  } });
  ND.resetDaysReady();
  await assertRejects(() => ND.generate(ADMIN, gen()), Error, 'لم يُحفظ شيء');
  assertEquals(t.workshop_sessions.length, 1);
  assertEquals(t.audit_log.length, 0);
});

Deno.test('المفتاح المكرر ليوم بلا مجموعة يُرفض، ولا يُكتب شيء من الخطة', async () => {
  const t = world();
  t.workshop_sessions.push({ id: U(21), requirement_id: REQ, cohort_id: COHORT, group_id: null, day_key: 'يوم 2', title_ar: 'ق', active: true });
  installFake(t);
  ND.resetDaysReady();
  const { db } = await import('./core.ts');
  const dup = await (db as any).rpc('workshop_days_apply', { p_cohort: COHORT, p_requirement: REQ, p_group: null, p_ops: [
    { op: 'create', secret: 's', day: { day_key: 'يوم 1', title_ar: 'أ' } }, { op: 'create', secret: 's', day: { day_key: 'يوم 2', title_ar: 'ب' } }] });
  assertEquals(dup.error?.code, '23505');
  assertEquals(t.workshop_sessions.length, 1);
  // ولمجموعة: المفتاح نفسه يُقبل
  const ok = await (db as any).rpc('workshop_days_apply', { p_cohort: COHORT, p_requirement: REQ, p_group: G1, p_ops: [{ op: 'create', secret: 's', day: { day_key: 'يوم 2', title_ar: 'ب' } }] });
  assertEquals([ok.error, t.workshop_sessions.length], [null, 2]);
});

Deno.test('كتابة الأيام بتحقق حفظ الجلسة: موعد مقلوب أو سعة خارج الحد يُرفضان قبل أي كتابة', async () => {
  const t = world();
  t.workshop_sessions.push({ id: U(22), requirement_id: REQ, cohort_id: COHORT, group_id: G1, day_key: 'يوم 1', title_ar: 'ق', mode: 'in_person', active: true, starts_at: '2027-01-03T06:00:00Z', ends_at: '2027-01-03T12:00:00Z' });
  installFake(t);
  ND.resetDaysReady();
  await assertRejects(() => ND.editDay(ADMIN, { id: U(22), starts_at: '2027-01-05T12:00:00Z', ends_at: '2027-01-05T06:00:00Z' }), Error);
  await assertRejects(() => ND.editDay(ADMIN, { id: U(22), capacity: 20000 }), Error);
  assertEquals(t.workshop_sessions[0].starts_at, '2027-01-03T06:00:00Z');
  let threw = false;
  try { ND.checkedDay({ title_ar: '', day_key: 'يوم 1' }); } catch { threw = true; }
  assert(threw);
});

Deno.test('مطابقة العد المشتق مع العلَم القديم: الأيام بمفتاح تعني العد بالأيام، وبلا مفاتيح العد القديم حرفيًا', () => {
  const now = Date.parse('2027-02-01T00:00:00Z');
  const base = [
    { id: '1', requirement_id: REQ, title_ar: 'أ', starts_at: '2027-01-03T06:00:00Z', ends_at: '2027-01-03T12:00:00Z', active: true, mode: 'in_person' },
    { id: '2', requirement_id: REQ, title_ar: 'ب', starts_at: '2027-01-05T06:00:00Z', ends_at: '2027-01-05T12:00:00Z', active: true, mode: 'in_person' },
  ];
  const att = new Set(['1']);
  // بلا مفاتيح (الدفعة لم تولّد، والعلَم القديم مطفأ): المجموعة لا تغيّر شيئًا
  const old = workshopStatus({ sessions_required: 2 }, base, att, now);
  const derived = workshopStatus({ sessions_required: 2 }, base, att, now, { group: G1 });
  assertEquals(derived, old);
  // بمفاتيح (كان المولّد يرفع العلَم مع كتابتها): العد بالأيام كما كان
  const keyed = base.map((s, i) => ({ ...s, day_key: `يوم ${i + 1}`, group_id: G1 }));
  const d = workshopStatus({ sessions_required: 2 }, keyed, att, now, { group: G1 }) as any;
  assertEquals([d.by_day, d.count, d.total], [true, 1, 2]);
  // والأيام كلها ملغاة: العد القديم كما كان العلَم مرفوعًا بلا أيام قائمة
  const gone = keyed.map((s) => ({ ...s, active: false }));
  assertEquals((workshopStatus({ sessions_required: 2 }, gone, att, now, { group: G1 }) as any).by_day, undefined);
});

Deno.test('«أعد توزيع ما لم يبدأ» بالكاتب نفسه: يوم مضى ويوم فيه حضور لا يُمسان، والباقي بعدهما، ولا حذف', async () => {
  const t = world();
  const f = installFake(t);
  ND.resetDaysReady();
  const day = (k: number, at: string) => ({ id: U(881000 + k), cohort_id: COHORT, requirement_id: REQ, group_id: G1, day_key: `يوم ${k}`, title_ar: `يوم التدريب ${k}`,
    starts_at: at, ends_at: new Date(Date.parse(at) + 6 * 36e5).toISOString(), mode: 'in_person', active: true, secret: 's' });
  const tomorrow = Date.now() + 864e5;
  const past = day(1, new Date(Date.now() - 7 * 864e5).toISOString());
  const attended = day(2, new Date(tomorrow + 2 * 864e5).toISOString());
  const free = day(3, new Date(tomorrow + 30 * 864e5).toISOString());
  t.workshop_sessions.push({ ...past }, { ...attended }, { ...free });
  t.workshop_attendance.push({ session_id: attended.id, participant_id: P1, method: 'qr' });
  const body = gen({ start: '2020-01-05', weekdays: [0], count: 5, redistribute: true, every_weeks: 2 });
  const pv = await ND.generate(ADMIN, { ...body, preview: true }) as any;
  assertEquals(t.workshop_sessions.length, 3);
  assertEquals(pv.plan.filter((p: any) => p.op === 'keep').map((p: any) => p.key).sort(), ['يوم 1', 'يوم 2']);
  await ND.generate(ADMIN, body);
  const byKey = (k: string) => t.workshop_sessions.find((s) => s.day_key === k)!;
  assertEquals(byKey('يوم 1').starts_at, past.starts_at);
  assertEquals(byKey('يوم 2').starts_at, attended.starts_at);
  assertEquals(t.workshop_sessions.length, 5);
  for (const k of ['يوم 3', 'يوم 4', 'يوم 5']) assert(Date.parse(byKey(k).starts_at) > Date.parse(attended.starts_at), k);
  assertEquals(byKey('يوم 3').id, free.id);
  f.restore?.();
});

Deno.test('بلا مجموعة في دفعة أيامها بمجموعات: كل مفتاح يوم مرة واحدة عبر المجموعات، لا مجموع الجلسات', () => {
  const now = Date.parse('2027-02-01T00:00:00Z');
  const day = (id: string, key: string, g: string, d: number) => ({ id, requirement_id: REQ, title_ar: key, day_key: key, group_id: g, starts_at: `2027-01-0${d}T06:00:00Z`, ends_at: `2027-01-0${d}T12:00:00Z`, active: true, mode: 'in_person' });
  const sessions = [day('1', 'يوم 1', G1, 3), day('2', 'يوم 2', G1, 5), day('3', 'يوم 1', G2, 4), day('4', 'يوم 2', G2, 6)];
  // حضر يوم 1 مع المجموعة 1 ويوم 2 مع المجموعة 2: اكتمل
  const done = workshopStatus({ sessions_required: 4 }, sessions, new Set(['1', '4']), now) as any;
  assertEquals([done.by_day, done.count, done.total, done.done], [true, 2, 2, true]);
  assertEquals(done.days.map((d: Row) => d.key), ['يوم 1', 'يوم 2']);
  // يوم واحد في مجموعتين يُحتسب مرة
  const twice = workshopStatus({ sessions_required: 4 }, sessions, new Set(['1', '3']), now, null) as any;
  assertEquals([twice.count, twice.total, twice.done], [1, 2, false]);
});

Deno.test('حفظ الجلسة من «الحضور والجلسات» لا يتجاوز قواعد اليوم: لا نقل عن الدفعة، ولا نقل أو إلغاء ليوم مقفل', async () => {
  const t = world();
  const locked = { id: U(21), requirement_id: REQ, cohort_id: COHORT, group_id: G1, day_key: 'يوم 1', title_ar: 'يوم 1', mode: 'in_person', active: true, starts_at: '2027-01-03T06:00:00Z', ends_at: '2027-01-03T12:00:00Z' };
  const free = { ...locked, id: U(22), day_key: 'يوم 2', starts_at: '2027-03-03T06:00:00Z', ends_at: '2027-03-03T12:00:00Z' };
  t.workshop_sessions.push(locked, free);
  t.workshop_attendance.push({ session_id: U(21), participant_id: P1, method: 'qr' });
  installFake(t);
  ND.resetDaysReady();
  const code = async (p: Promise<unknown>) => { try { await p; return null; } catch (e) { return [(e as any).status, (e as any).code]; } };
  assertEquals(await code(ND.dayEditGuard(locked, { active: false })), [409, 'day_locked']);
  assertEquals(await code(ND.dayEditGuard(locked, { starts_at: '2027-01-05T06:00:00Z', ends_at: '2027-01-05T12:00:00Z' })), [409, 'day_locked']);
  assertEquals(await code(ND.dayEditGuard(free, { cohort_id: U(1) })), [409, 'day_cohort']);
  // الموعد نفسه والعنوان: يمر، ويوم لم يبدأ يُنقل، وجلسة بلا مفتاح لا حارس
  assertEquals(await code(ND.dayEditGuard(locked, { cohort_id: COHORT, active: true, starts_at: '2027-01-03T06:00:00.000Z', ends_at: '2027-01-03T12:00:00.000Z', title_ar: 'جديد' })), null);
  assertEquals(await code(ND.dayEditGuard(free, { starts_at: '2027-03-04T06:00:00Z', ends_at: '2027-03-04T12:00:00Z' })), null);
  assertEquals(await code(ND.dayEditGuard({ ...locked, day_key: null }, { cohort_id: U(1), active: false })), null);
  // ومن workshopSave نفسه
  const V = await import('./activities.ts');
  const row = { id: U(21), requirement_id: REQ, cohort_id: COHORT, title_ar: 'يوم 1', mode: 'in_person', starts_at: locked.starts_at, ends_at: locked.ends_at, active: false };
  assertEquals(await code(V.workshopSave(ADMIN, { row })), [409, 'day_locked']);
  assertEquals(t.workshop_sessions[0].active, true);
  assertEquals(await code(V.workshopSave(ADMIN, { row: { ...row, id: U(22), starts_at: free.starts_at, ends_at: free.ends_at, active: true, cohort_id: U(1) } })), [409, 'day_cohort']);
  assertEquals(t.workshop_sessions[1].cohort_id, COHORT);
});
