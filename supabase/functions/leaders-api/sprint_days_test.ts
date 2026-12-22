// أيام السبرنتات في طلب واحد (admin.days-generate بـscope: sprints): كل نشاط ومجموعة معًا، داخل نوافذ خطة الدفعة، كلها أو لا شيء
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
import { cohortPlan } from './stage-windows.js';
const ND = await import('./nadwa-days.ts');
const { resetSettingsCache } = await import('./settings.ts');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const COHORT = U(1), PROG = U(2), G1 = U(3), G2 = U(4), TR = U(5), W1 = U(11), W2 = U(12), WE = U(13), LEG = U(14);
const ADMIN = { email: 'a@example.sa' };
const DAY = 864e5;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const START = iso(Date.now() + 30 * DAY);
const day = (s: string) => iso(Date.parse(s) + 3 * 36e5);

const stage = (key: string, sort: number, days: number, rules: Row = {}, phase = 'qualification') => ({ program_id: PROG, key, sort, title_ar: `مرحلة ${key}`, duration_days: days, active: true, phase, rules });
const req = (id: string, stage_key: string, config: Row = {}) => ({ id, program_id: PROG, kind: 'workshop', title_ar: 'اليوم الحي', stage_key, code: `C${id.slice(-2)}`, active: true, sort: 1, required: true, config: { sessions_required: 1, verify: 'qr', minutes: 240, ...config } });
function world(extra: Row = {}): Record<string, Row[]> {
  return {
    cohorts: [{ id: COHORT, name: 'دفعة', program_id: PROG, program_version_id: null, advisor_expert_id: null, starts_on: START, ends_on: null, schedule: {}, ...extra }],
    journey_stages: [stage('gate', 1, 5, {}, 'admission'), stage('s1', 2, 14, { sprint: {} }), stage('s2', 3, 14, { sprint: { for: ['M1I1L1'] } }), stage('s3', 4, 14, { sprint: {} }), stage('end', 5, 7), stage('after', 6, 90, {}, 'impact')],
    stage_requirements: [req(W1, 's1'), req(W2, 's3'), req(WE, 'end')],
    cohort_groups: [{ id: G1, cohort_id: COHORT, name: 'المجموعة 1', sort: 1 }, { id: G2, cohort_id: COHORT, name: 'المجموعة 2', sort: 2 }],
    cohort_group_members: [], cohort_experts: [{ cohort_id: COHORT, expert_id: TR }], experts: [], workshop_sessions: [], workshop_attendance: [], audit_log: [],
  };
}
const body = (extra: Row = {}) => ({ cohort_id: COHORT, scope: 'sprints', ...extra });
const call = (b: Row = {}) => ND.generate(ADMIN, body(b)) as Promise<any>;
const code = async (p: Promise<unknown>) => { const e = await assertRejects(() => p) as any; return e.code; };

Deno.test('معاينة بلا كتابة، ثم حفظ واحد لكل الأنشطة والمجموعات داخل نوافذها بلا جمعة ولا سبت', async () => {
  const t = world();
  const fake = installFake(t);
  ND.resetDaysReady();
  const pv = await call({ preview: true });
  assertEquals([pv.preview, pv.days.length, t.workshop_sessions.length], [true, 6, 0]);
  const r = await call();
  assertEquals([r.success, r.written, t.workshop_sessions.length], [true, 6, 6]);
  const w = cohortPlan(t.journey_stages, t.cohorts[0]).windows as Row;
  const at: Row = { [W1]: 's1', [W2]: 's3', [WE]: 'end' };
  for (const s of t.workshop_sessions) {
    const d = day(s.starts_at), win = w[at[s.requirement_id]];
    assert(d >= win.from && d <= win.to, `${d} ${JSON.stringify(win)}`);
    assert(![5, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay()));
    assertEquals(Date.parse(s.ends_at) - Date.parse(s.starts_at), 240 * 6e4);
    assert(s.secret);
  }
  assertEquals(pv.days.map((x: Row) => x.starts_at), r.days.map((x: Row) => x.starts_at));
  assertEquals(r.rows.map((x: Row) => [x.stage_key, x.sprint, x.missing]), [['s1', true, 0], ['s3', true, 0], ['end', false, 0]]);
  // نداء كتابة واحد وسطر سجل واحد
  assertEquals(fake.writes.filter((x: any) => x.table === 'audit_log').length, 1);
  // الإعادة لا تغيّر شيئًا ولا تكتب سجلًا
  const before = structuredClone(t.workshop_sessions);
  const again = await call();
  assertEquals([again.written, again.summary], [0, 'يبقى في موعده 6 أيام']);
  assertEquals([t.workshop_sessions, t.audit_log.length], [before, 1]);
});

Deno.test('كله أو لا شيء: فشل مجموعة لا يترك يومًا، وقبل الترحيل not_migrated بلا أثر', async () => {
  const t = world();
  let n = 0;
  installFake(t, { fail: (table: string) => (table === 'rpc:workshop_days_apply' && ++n === 4 ? { code: 'XX000', message: 'boom' } : null) } as any);
  ND.resetDaysReady();
  await assertRejects(() => call());
  assertEquals([n, t.workshop_sessions.length, t.audit_log.length], [4, 0, 0]);
  const u = world();
  installFake(u, { fail: (table: string) => (table === 'rpc:workshop_days_apply_many' ? { code: 'PGRST202', message: 'no function' } : null) } as any);
  ND.resetDaysReady();
  assertEquals(await code(call()), 'not_migrated');
  assertEquals(u.workshop_sessions.length, 0);
});

Deno.test('ما خرج عن نافذته يعود إليها بمكانه، وما فيه حضور يبقى، والسبرنت الموقوف لا يوم له', async () => {
  const t = world({ schedule: { s3: { off: true } } });
  const far = `${iso(Date.parse(START) + 300 * DAY)}T06:00:00.000Z`, farEnd = `${iso(Date.parse(START) + 300 * DAY)}T10:00:00.000Z`;
  const row = (id: string, requirement_id: string, group_id: string) => ({ id, requirement_id, group_id, cohort_id: COHORT, day_key: 'يوم 1', active: true, title_ar: 'يومي', starts_at: far, ends_at: farEnd, mode: 'in_person', location_ar: `قاعة ${id}`, expert_id: null, capacity: 20, join_url: null, day_goal_ar: 'هدف', invited_at: null });
  t.workshop_sessions.push(row(U(21), W1, G1), row(U(22), WE, G1), row(U(23), W2, G1));
  t.workshop_attendance.push({ session_id: U(22), participant_id: U(99) });
  installFake(t);
  ND.resetDaysReady();
  const r = await call({ group_ids: [G1] });
  const [a, b, c] = t.workshop_sessions;
  const w = cohortPlan(t.journey_stages, t.cohorts[0]).windows as Row;
  assert(day(a.starts_at) >= w.s1.from && day(a.starts_at) <= w.s1.to);
  assertEquals([a.location_ar, a.capacity, a.day_goal_ar, a.title_ar], [`قاعة ${U(21)}`, 20, 'هدف', 'يومي']);
  assertEquals([b.starts_at, c.starts_at, t.workshop_sessions.length], [far, far, 3]);
  assertEquals(r.days.find((x: Row) => x.requirement_id === WE).why, 'attended');
});

Deno.test('نوافذ المعاينة لا تسري في الحفظ، والتعارض يُرفض إلا بسبب', async () => {
  const t = world();
  installFake(t);
  ND.resetDaysReady();
  const windows = { s1: { from: '2040-01-01', to: '2040-01-14' }, s3: { from: '2040-01-15', to: '2040-01-28' }, end: { from: '2040-01-29', to: '2040-02-02' } };
  const pv = await call({ preview: true, windows });
  assert(pv.days.every((x: Row) => x.date.startsWith('2040-')));
  await call({ windows });
  assert(t.workshop_sessions.every((s) => !s.starts_at.startsWith('2040-')));
  // قاعة واحدة لمجموعتين في اليوم نفسه بعد نقلهما
  t.workshop_sessions.forEach((s, i) => { if (s.requirement_id === W1) Object.assign(s, { location_ar: 'القاعة', starts_at: `203${i ? 1 : 0}-01-01T06:00:00.000Z`, ends_at: `203${i ? 1 : 0}-01-01T10:00:00.000Z` }); });
  assertEquals((await call({ preview: true })).conflicts.length, 1);
  const keep = structuredClone(t.workshop_sessions);
  assertEquals(await code(call()), 'day_conflict');
  assertEquals(t.workshop_sessions, keep);
  assertEquals((await call({ override_reason: 'قاعتان متصلتان' })).success, true);
});

Deno.test('الرفض: برنامج بلا سبرنتات، ودفعة بلا مجموعة أو بلا تاريخ، ومجموعة من دفعة أخرى', async () => {
  const run = async (f: (t: Record<string, Row[]>) => void, b: Row = {}) => { const t = world(); f(t); installFake(t); ND.resetDaysReady(); const c = await code(call(b)); assertEquals(t.workshop_sessions.length, 0); return c; };
  assertEquals(await run((t) => { t.journey_stages = [stage('train', 1, 30)]; t.stage_requirements = [req(LEG, 'train')]; }), 'no_sprints');
  assertEquals(await run((t) => { t.cohort_groups = []; }), 'group');
  assertEquals(await run((t) => { t.cohorts[0].starts_on = null; }), 'undated');
  assertEquals(await run(() => {}, { group_ids: [U(77)] }), 'group');
  assertEquals(await run((t) => { t.stage_requirements = []; }), 'requirement');
});

Deno.test('طريقة الرحلة (default_mode) لليوم الجديد وحده: القائم يبقى بطريقته، وmode الصريح يسري على الكل', async () => {
  const t = world();
  installFake(t);
  ND.resetDaysReady();
  await call({ group_ids: [G1] });
  await call({ default_mode: 'online' });
  const modes = (g: string) => t.workshop_sessions.filter((s) => s.group_id === g).map((s) => s.mode);
  assertEquals([modes(G1), modes(G2)], [['in_person', 'in_person', 'in_person'], ['online', 'online', 'online']]);
  await call({ mode: 'online' });
  assertEquals(modes(G1), ['online', 'online', 'online']);
});

Deno.test('الأيام المحجوبة المحفوظة: لا يوم فيها عند التوليد، ونقل يوم إليها يُرفض إلا بسبب ويُسجَّل', async () => {
  const t = world({ schedule: { s1: { days: 40 } } });
  const w1 = (cohortPlan(t.journey_stages, t.cohorts[0]).windows as Row).s1;
  // المحجوب وسط نافذة الأول، حيث يقع يومه بلا قائمة
  const from = iso(Date.parse(w1.from) + 10 * DAY), to = iso(Date.parse(w1.from) + 29 * DAY);
  installFake(t);
  ND.resetDaysReady(); resetSettingsCache();
  const plain = (await call({ preview: true })).days.filter((x: Row) => x.stage_key === 's1');
  assert(plain.every((x: Row) => x.date >= from && x.date <= to), JSON.stringify(plain));
  t.app_settings = [{ key: 'blackout', value: { ranges: [{ title: 'رمضان', from, to }] } }];
  resetSettingsCache();
  try {
    await call();
    const mine = t.workshop_sessions.filter((s) => s.requirement_id === W1);
    assertEquals(mine.length, 2);
    for (const s of mine) { const d = day(s.starts_at); assert((d < from || d > to) && d >= w1.from && d <= w1.to, d); }
    const move = { id: mine[0].id, starts_at: `${from}T06:00:00.000Z`, ends_at: `${from}T10:00:00.000Z` };
    const pv = await ND.editDay(ADMIN, { ...move, preview: true }) as any;
    assertEquals(pv.conflicts.map((c: Row) => [c.kind, c.title]), [['blocked', 'رمضان']]);
    assertEquals(await code(ND.editDay(ADMIN, move)), 'day_conflict');
    assertEquals((await ND.editDay(ADMIN, { ...move, override_reason: 'لقاء بعد الإفطار' }) as any).success, true);
    assertEquals(t.audit_log.find((a) => a.action === 'workshop.day-conflict')!.after.conflicts[0].kind, 'blocked');
  } finally { resetSettingsCache(); }
});
