// «موعد متابعة»: من يراه ومن يغيّره، وأن نصه لا يبقى في سجل ولا في رد، وما قبل ترحيله، والنسيان والدمج
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';

const { installFake, withNet } = await import('./_fake_db.ts');
const { publicDb } = await import('./core.ts');
const F = await import('./followups.ts');
const { cleanBody, cleanDay, shiftDay } = await import('./followups.js');
const { riyadhDay } = await import('./labels.js');

const P1 = '11111111-1111-4111-8111-111111111111', P2 = '22222222-2222-4222-8222-222222222222', DEMO = '33333333-3333-4333-8333-333333333333';
const admin = (o = {}) => ({ id: 'a', email: 'Hind@x.sa', role: 'admin', method: 'passkey', owner: false, ...o }) as any;
const OTHER = admin({ email: 'nora@x.sa' });
const TODAY = riyadhDay();
const TEXT = 'أتصل لأسأل عن موعد البطاقة';
type T = Record<string, any[]>;
let staff: any[] = [];
async function world(fn: (t: T, writes: any[]) => Promise<void>, opts: any = {}) {
  const t: T = { participant_followups: [], audit_log: [], experts: [], participants: [{ id: P1, full_name: 'سارة', is_demo: false }, { id: P2, full_name: 'خالد', is_demo: false }, { id: DEMO, full_name: 'عرض', is_demo: true }] };
  const fake = installFake(t, { embed: (table: string, row: any, all: T) => (table === 'participant_followups' ? { ...row, participants: all.participants.find((p) => p.id === row.participant_id) } : row), ...opts });
  staff = [{ email: 'hind@x.sa', name: 'هند', role_id: 'admin', is_active: true }, { email: 'nora@x.sa', name: 'نورة', role_id: 'admin', is_active: true }];
  const real = publicDb.from;
  (publicDb as any).from = (table: string) => ({ select: () => ({ in: (_: string, list: string[]) => Promise.resolve(opts.staffDown ? { data: null, error: { message: 'x' } } : { data: table === 'admin_users' ? staff.filter((u) => list.includes(u.email)) : [], error: null }) }) });
  try { await withNet(() => fn(t, fake.writes)); } finally { (publicDb as any).from = real; fake.restore(); }
}
const add = (a = admin(), o = {}) => F.save(a, { participant_id: P1, body: TEXT, due_on: TODAY, ...o }) as Promise<any>;

Deno.test('الموعد في رئيسية كاتبه وحده، وفي الملف للجميع باسم كاتبه بلا بريده', () => world(async (t) => {
  const { id } = await add();
  assertEquals(t.participant_followups.map((x) => [x.author, x.body, x.due_on]), [['hind@x.sa', TEXT, TODAY]]);
  assertEquals((await F.list(admin()) as any).items, [{ id, participant_id: P1, name: 'سارة', body: TEXT, due_on: TODAY }]);
  assertEquals((await F.list(OTHER) as any).items, []);
  assertEquals((await F.list(admin(), { participant_id: P1 }) as any).items, [{ id, body: TEXT, due_on: TODAY, mine: true }]);
  const seen: any = await F.list(admin({ email: 'v@x.sa', role: 'viewer' }), { participant_id: P1 });
  assertEquals([seen.can_act, seen.items], [false, [{ id, body: TEXT, due_on: TODAY, mine: false, by: 'هند' }]]);
  assert(!JSON.stringify(seen).includes('hind@x.sa'));
}));

Deno.test('لا يغيّره ولا ينجزه غير كاتبه، ولا من للعرض، ولا جلسة لم تؤكَّد', () => world(async (t) => {
  const { id } = await add();
  for (const run of [() => F.save(OTHER, { id, due_on: shiftDay(TODAY, 1) }), () => F.done(OTHER, { id })]) assertEquals((await assertRejects(run) as any).code, 'not_author');
  for (const a of [admin({ role: 'viewer' }), admin({ method: 'email' })]) for (const run of [() => add(a, { participant_id: P2 }), () => F.done(a, { id })]) await assertRejects(run);
  assertEquals(t.participant_followups.length, 1);
}));

Deno.test('التأجيل يغيّر اليوم وحده، والتعديل يغيّر النص، والإنجاز يحذف الصف وتكراره نجاح', () => world(async (t) => {
  const { id } = await add();
  await F.save(admin(), { id, due_on: shiftDay(TODAY, 3) });
  assertEquals([t.participant_followups[0].body, t.participant_followups[0].due_on], [TEXT, shiftDay(TODAY, 3)]);
  await F.save(admin(), { id, body: ' أراجع   معه الخطة ', due_on: TODAY });
  assertEquals(t.participant_followups[0].body, 'أراجع معه الخطة');
  assertEquals(await F.done(admin(), { id }), { success: true });
  assertEquals(await F.done(admin(), { id }), { success: true });
  assertEquals(t.participant_followups, []);
  assertEquals((await assertRejects(() => F.save(admin(), { id, due_on: TODAY })) as any).code, 'gone');
}));

Deno.test('السجل يحفظ الواقعة بلا نصها، ولا يعود النص في رد كتابة', () => world(async (t) => {
  const r1 = await add(), r2 = await F.save(admin(), { id: r1.id, body: `${TEXT} غدًا`, due_on: TODAY }), r3 = await F.done(admin(), { id: r1.id });
  assertEquals(t.audit_log.map((x) => [x.action, x.entity, x.entity_id]), [['participant.followup-set', 'participants', P1], ['participant.followup-done', 'participants', P1]]);
  assert(!JSON.stringify([t.audit_log, r1, r2, r3]).includes('أتصل'));
}));

Deno.test('موعد واحد لكل كاتب على المشارك، ولزميله موعده، وحساب العرض لا موعد له', () => world(async (t) => {
  await add(); await add(OTHER);
  assertEquals((await assertRejects(() => add()) as any).code, 'exists');
  await assertRejects(() => add(admin(), { participant_id: DEMO }));
  assertEquals(t.participant_followups.length, 2);
}));

Deno.test('اليوم والنص: ما يُقبل وما يُرد، والتراجع يعيد يومًا فات', () => {
  const ok = (d: string, o = {}) => (cleanDay(d, TODAY, o) as any).due_on === d;
  assertEquals([ok(TODAY), ok(shiftDay(TODAY, 366)), ok(shiftDay(TODAY, -1)), ok(shiftDay(TODAY, 367)), ok('2026-02-30'), ok('')], [true, true, false, false, false, false]);
  assertEquals([ok(shiftDay(TODAY, -30), { undo: true }), ok(shiftDay(TODAY, -31), { undo: true })], [true, false]);
  assertEquals([cleanBody('  ab '), cleanBody('م'.repeat(201)), cleanBody('أ\nب ج')].map((x: any) => x.body ?? null), [null, null, 'أ ب ج']);
});

Deno.test('قبل الترحيل: لا يظهر شيء والحفظ يقول غير متاح، وتعذّر غيره خطأ لا قائمة فارغة', async () => {
  const gone = { fail: (table: string) => (table === 'participant_followups' ? { code: 'PGRST205', message: 'x' } : null) };
  await world(async () => {
    assertEquals([(await F.list(admin()) as any).ready, (await F.list(admin(), { participant_id: P1 }) as any).ready], [false, false]);
    assertEquals((await assertRejects(() => add()) as any).code, 'not_ready');
    await F.followMerged(P2, P1);
  }, gone);
  await world(async () => { await assertRejects(() => F.list(admin())); await assertRejects(() => F.followMerged(P2, P1)); }, { fail: (table: string) => (table === 'participant_followups' ? { code: '57014', message: 'timeout' } : null) });
});

Deno.test('ما نُسي يُحذف بعد 30 يومًا من موعده، ودمج الحسابين ينقل الموعد', () => world(async (t) => {
  const row = (id: string, due_on: string) => ({ id, participant_id: P2, author: 'hind@x.sa', body: TEXT, due_on });
  t.participant_followups.push(row('old', shiftDay(TODAY, -31)), row('edge', shiftDay(TODAY, -30)), row('now', TODAY));
  const { purge } = await import('./system.ts');
  assertEquals((await purge() as any).participant_followups, 1);
  await F.followMerged(P2, P1);
  assertEquals(t.participant_followups.map((x) => [x.id, x.participant_id]), [['edge', P1], ['now', P1]]);
}));

Deno.test('من لم يعد يكتب في اللوحة: موعده يغلقه أي مدير، ولا يعدّله أحد، ولا يُعد غائبًا إن تعذّرت القراءة', async () => {
  for (const gone of [() => { staff[0].role_id = 'viewer'; }, () => { staff[0].is_active = false; }, () => { staff = staff.slice(1); }]) await world(async (t) => {
    const { id } = await add();
    assertEquals((await F.list(OTHER, { participant_id: P1 }) as any).items[0].orphan, undefined);
    gone();
    assertEquals((await F.list(OTHER, { participant_id: P1 }) as any).items[0].orphan, true);
    assertEquals((await assertRejects(() => F.save(OTHER, { id, due_on: TODAY })) as any).code, 'not_author');
    await F.done(OTHER, { id });
    assertEquals([t.participant_followups.length, t.audit_log.at(-1).actor], [0, 'nora@x.sa']);
  });
  const down: any = { staffDown: true };
  await world(async (t) => {
    const { id } = await add();
    assertEquals((await F.list(OTHER, { participant_id: P1 }) as any).items[0].orphan, undefined);
    assertEquals((await assertRejects(() => F.done(OTHER, { id })) as any).code, 'not_author');
    assertEquals(t.participant_followups.length, 1);
  }, down);
});

Deno.test('علامات القوائم: من يتابع ومتى لكل مشارك، بلا نص الموعد ولا بريد كاتبه، ومن لم يعد يكتب لا يُعد متابعًا', () => world(async (t) => {
  await add(admin(), { due_on: shiftDay(TODAY, 2) }); await add(OTHER); await add(OTHER, { participant_id: P2 });
  const seen: any = await F.list(admin(), { marks: true });
  assertEquals(seen.people, { [P1]: [{ mine: false, by: 'نورة', due_on: TODAY }, { mine: true, due_on: shiftDay(TODAY, 2) }], [P2]: [{ mine: false, by: 'نورة', due_on: TODAY }] });
  assert(!/البطاقة|x\.sa/.test(JSON.stringify(seen)));
  staff[1].is_active = false;
  assertEquals((await F.list(admin(), { marks: true }) as any).people, { [P1]: [{ mine: true, due_on: shiftDay(TODAY, 2) }] });
  assertEquals(Object.keys((await F.list(admin({ email: 'v@x.sa', role: 'viewer' }), { marks: true }) as any).people), [P1]);
  // من صار حسابه للعرض لا يُعد متابعًا ولو كان السطر سطره
  assertEquals((await F.list(admin({ role: 'viewer' }), { marks: true }) as any).people, {});
  assertEquals(t.participant_followups.length, 3);
}));
