// تقويم المشارك: مواعيده هو وحده، بلا ما يكشف مستواه لمن يفتح تقويمه، ولا ملف ناقص عند تعذّر قراءة
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { captureServe } from '../_shared/_fake_rest.ts';
import { replayable } from '../_shared/action-kinds.js';

const { installFake, withNet } = await import('./_fake_db.ts');
const { calendarToken, myChange, myState } = await import('./calendar-feed.ts');
const { TRACK_KEYS } = await import('./sprint.js');
const handle = await captureServe(() => import('../leaders-hooks/index.ts'));

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const day = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const at = (n: number, h = 9) => `${day(n)}T0${h}:00:00.000Z`;
const P = U(1), Q = U(2);
const stage = (key: string, i: number, title_ar: string, x: Row = {}) => ({ program_id: 'prog', key, sort: 100 + i, title_ar, phase: 'qualification', duration_days: 14, active: true, rules: {}, ...x });
const req = (id: string, stage_key: string, kind: string, x: Row = {}) => ({ id, program_id: 'prog', stage_key, code: id, kind, title_ar: id, config: {}, required: true, active: true, sort: 1, dimension: null, level: null, ...x });
const ses = (id: string, requirement_id: string, n: number, x: Row = {}) => ({ id, requirement_id, cohort_id: 'c1', title_ar: `يوم ${id}`, location_ar: 'القاعة https://maps.example/x', starts_at: at(n), ends_at: at(n, 9).replace('09:', '12:'), active: true, mode: 'in_person', join_url: null, expert_id: null, optional: false, ...x });
const top = TRACK_KEYS.at(-1)!;   // المستوى الأعلى في الأبعاد الثلاثة
const world = (): Record<string, Row[]> => ({
  participants: [P, Q].map((id, i) => ({ id, full_name: `اسم ${i}`, email: `p${i}@x.sa`, status: 'active', is_demo: false, is_test: false, merged_into: null, joined_at: at(-20), created_at: at(-20) })),
  participant_calendar_links: [], admin_calendar_links: [], audit_log: [], app_settings: [], settings: [], participant_due_extensions: [], participant_stage_overrides: [], model_submissions: [], learning_models: [],
  coaching_groups: [], experts: [], cohort_group_members: [], program_versions: [], placements: [P, Q].flatMap((id) => ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: id, dimension, level: 'advanced', approved_at: at(-19) }))),
  programs: [{ id: 'prog', is_default: true, archived_at: null, name: 'البرنامج' }],
  cohorts: [{ id: 'c1', name: 'دفعة', program_id: 'prog', program_version_id: null, is_default: false, status: 'active', starts_on: day(-10), ends_on: day(60), organization_id: null, schedule: {} }],
  enrollments: [P, Q].map((participant_id) => ({ participant_id, cohort_id: 'c1', status: 'active', created_at: at(-20) })),
  journey_stages: [
    stage('s1', 1, 'الجدوى', { rules: { sprint: { unit: 'سبرنت' } } }), stage('s2', 2, 'الصمود السري', { rules: { sprint: { unit: 'سبرنت', for: [top] } } }), stage('end', 3, 'يوم الختام', { duration_days: 1 }),
  ],
  stage_requirements: [req('w1', 's1', 'workshop'), req('w2', 's2', 'workshop'), req('co', 's1', 'coaching', { config: { mode: 'in_person', location_ar: 'المكتب' } })],
  workshop_sessions: [ses('d1', 'w1', 2), ses('d2', 'w2', 8), ses('dx', 'w1', 3, { active: false }), ses('dz', 'w1', 4, { cohort_id: 'other' })],
  coaching_sessions: [
    { id: 'k1', participant_id: P, requirement_id: 'co', expert_id: 'e', status: 'booked', starts_at: at(5), ends_at: at(5).replace('09:', '10:'), coach: 'د. منى', join_url: 'https://meet.example/secret', group_id: null },
    { id: 'k2', participant_id: P, requirement_id: 'co', expert_id: 'e', status: 'cancelled', starts_at: at(6), ends_at: null, group_id: null },
    { id: 'k3', participant_id: Q, requirement_id: 'co', expert_id: 'e', status: 'booked', starts_at: at(7), ends_at: null, group_id: null },
  ],
});
const get = (url: string, headers: Row = {}) => handle(new Request(url, { headers }));
const run = async (fn: (t: Record<string, Row[]>, me: () => Row) => Promise<void>, opts: any = {}) => {
  const t = world(), fake = installFake(t, opts);
  try { await withNet(() => fn(t, () => t.participants[0])); } finally { fake.restore(); }
};
const open = async (p: Row) => ((await myChange(p, { op: 'on' })) as any).url as string;
const text = async (url: string) => { const r = await get(url); return { status: r.status, body: (await r.text()).replace(/\r\n /g, '') }; };

Deno.test('مواعيده هو: السبرنت المشترك باسمه، والخاص لا يدخل الملف، وجلساته بلا اسم خبير ولا رابط', () => run(async (t, me) => {
  const { status, body } = await text(await open(me()));
  assertEquals(status, 200);
  for (const s of ['بداية «الجدوى»', 'نهاية «الجدوى»', 'SUMMARY:يوم d1', 'SUMMARY:يوم الختام', 'SUMMARY:جلسة توجيه', 'LOCATION:المكتب']) assert(body.includes(s), s);
  for (const s of ['السري', 'المبادرة:', 'يوم d2', 'يوم dx', 'يوم dz', 'منى', 'https://meet', 'https://maps', 'اسم 0', 'UID:k2', 'UID:k3']) assert(!body.includes(s), s);
  assertEquals(t.audit_log.map((x) => x.action), ['participant.calendar-on']);
  assert(t.participant_calendar_links[0].last_read_at);
}));

Deno.test('الملف سواء لصاحب المستوى الأعلى ولمن دونه: لا يُعرف المستوى بعدّ المواعيد ولا بعنوان ورشة', () => run(async (t, me) => {
  t.coaching_sessions = [];
  // ورشة لمستوى واحد داخل سبرنت مشترك
  t.stage_requirements.push(req('w9', 's1', 'workshop', { dimension: 'milestone', level: 'advanced' }));
  t.workshop_sessions.push(ses('d9', 'w9', 6, { title_ar: 'ورشة المتقدمين' }));
  t.placements.filter((x) => x.participant_id === Q).forEach((x) => { x.level = 'beginner'; });
  const lines = (s: string) => s.split('\r\n').filter((x) => /^(SUMMARY|DTSTART|DTEND|UID)/.test(x));
  const top_ = await text(await open(me())), low = await text(await open(t.participants[1]));
  assert(lines(low.body).length > 6);
  assertEquals(lines(top_.body), lines(low.body));
}));

Deno.test('يوم مجموعته وحدها، ومن لم يوزَّع لا يُحجز له يوم مجموعة', () => run(async (t, me) => {
  t.workshop_sessions = [ses('gA', 'w1', 2, { group_id: U(71), day_key: 'k1' }), ses('gB', 'w1', 3, { group_id: U(72), day_key: 'k1' })];
  const url = await open(me());
  const none = (await text(url)).body;
  assert(!none.includes('يوم gA') && !none.includes('يوم gB'));
  t.cohort_group_members.push({ cohort_id: 'c1', participant_id: P, group_id: U(72) });
  const mine = (await text(url)).body;
  assert(mine.includes('يوم gB') && !mine.includes('يوم gA'));
}));

Deno.test('حساب دُمج في غيره: رابطه القديم يُرد فارغًا فتزول مواعيده', () => run(async (t, me) => {
  const url = await open(me());
  Object.assign(t.participants[0], { merged_into: Q, status: 'suspended' });
  t.participant_calendar_links[0].participant_id = Q;
  const { status, body } = await text(url);
  assertEquals([status, body.includes('BEGIN:VCALENDAR'), body.includes('BEGIN:VEVENT')], [200, true, false]);
}));

Deno.test('تعذّر النسخة المثبتة في قراءتها الثانية: 503 لا مواعيد المسودة', () => run(async (t, me) => {
  t.program_versions.push({ id: 'v1', program_id: 'prog', number: 1, label: 'x', data: { stages: structuredClone(t.journey_stages), requirements: structuredClone(t.stage_requirements) } });
  t.cohorts[0].program_version_id = 'v1';
  const url = await open(me());
  assertEquals((await text(url)).status, 200);
  const { db } = await import('./core.ts');
  const real = db.from;
  (db as any).from = (name: string) => (name === 'program_versions' ? failing() : (real as any).call(db, name));
  try { assertEquals((await text(url)).status, 503); } finally { (db as any).from = real; }
}));

Deno.test('تعذّر السؤال عن أعمدة المجموعات وحده: 503 لا أيام كل المجموعات', () => run(async (_t, me) => {
  const { resetDaysReady } = await import('./nadwa-days.ts');
  const { db } = await import('./core.ts');
  const url = await open(me()), real = db.from;
  resetDaysReady();
  (db as any).from = (name: string) => {
    const q = (real as any).call(db, name);
    if (name !== 'workshop_sessions') return q;
    const select = q.select.bind(q);
    q.select = (cols: string) => (cols === 'group_id, day_key, day_goal_ar' ? failing() : select(cols));
    return q;
  };
  try { assertEquals((await text(url)).status, 503); } finally { (db as any).from = real; resetDaysReady(); }
}));

Deno.test('موعد المراجعة مع مديره: التاريخ الصريح وحده، ومن اتفاق مسلَّم', () => run(async (t, me) => {
  const url = await open(me());
  const sub = { id: 'a', participant_id: P, model_id: 'm', status: 'submitted', answers: { review: day(12) }, learning_models: { key: 'learning-agreement' } };
  t.model_submissions = [sub];
  assert((await text(url)).body.includes('مراجعة التطبيق مع المدير'));
  sub.answers.review = 'بعد شهر';
  assert(!(await text(url)).body.includes('مراجعة التطبيق مع المدير'));
}));

Deno.test('استبداله وإيقافه يغلقان ما قبلهما، ورمز المشارك لا يفتح تقويم الإدارة ولا العكس', () => run(async (t, me) => {
  const first = await open(me());
  const second = ((await myChange(me(), { op: 'rotate' })) as any).url;
  assertEquals([(await text(first)).status, (await text(second)).status], [404, 200]);
  t.admin_calendar_links.push({ admin_id: P, version: 2, active: true, last_read_at: null });
  const [, sig] = second.split(`/calendar/p.${P}.2.`);
  assertEquals((await text(second.replace(`/p.${P}.2.${sig}`, `/${P}.2.${sig}`))).status, 404);
  assertEquals((await text(second.replace(`/p.${P}.2.${sig}`, `/p.${await calendarToken(P, 2)}.ics`))).status, 404);
  assertEquals(((await myChange(me(), { op: 'off' })) as any).active, false);
  assertEquals((await text(second)).status, 404);
  assertEquals(((await myState(me())) as any).url, null);
}));

Deno.test('المنسحب: تقويمه يفرغ فتزول مواعيده، ولا ينشئ رابطًا ويوقف القائم', () => run(async (_t, me) => {
  const url = await open(me());
  me().status = 'withdrawn';
  const { status, body } = await text(url);
  assertEquals([status, body.includes('BEGIN:VEVENT')], [200, false]);
  await assertRejects(() => myChange(me(), { op: 'rotate' }), Error, 'خارج البرنامج');
  assertEquals(((await myState(me())) as any).can_open, false);
  assertEquals(((await myChange(me(), { op: 'off' })) as any).active, false);
}));

for (const table of ['placements', 'participant_stage_overrides', 'enrollments', 'cohorts', 'workshop_sessions', 'coaching_sessions', 'model_submissions', 'participant_due_extensions', 'journey_stages', 'participants'])
  Deno.test(`تعذّر قراءة ${table}: 503 لا ملف ناقص`, () => run(async (_t, me) => {
    const url = await open(me());
    const { db } = await import('./core.ts');
    const real = db.from;
    (db as any).from = (name: string) => (name === table ? failing() : (real as any).call(db, name));
    try { assertEquals((await text(url)).status, 503); } finally { (db as any).from = real; }
  }));
// سلسلة تقبل أي استدعاء وتنتهي بخطأ
function failing(): any {
  const res = { data: null, error: { code: '57014', message: 'timeout' } };
  const p: any = new Proxy(function () {}, { get: (_, k) => (k === 'then' ? (ok: any, no: any) => Promise.resolve(res).then(ok, no) : () => p) });
  return p;
}

Deno.test('حساب العرض بلا رابط، ورد الرابط لا يُحفظ لمنع التكرار', () => run(async (_t, me) => {
  assertEquals(((await myState({ ...me(), is_demo: true })) as any).ready, false);
  assertEquals(replayable('leaders-api', 'me.calendar-link-set'), false);
}));
