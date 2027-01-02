// متابعة المبادرة السابقة تكمل إلى نهايتها (المرحلة 1 من «الرحلة وما بعدها»، 2027-01-02): من بدأ برنامجًا آخر يحدّث مبادرته المعتمدة ويؤكدها راعيه
// ويُذكَّر بها، وتُكتب في صف أرشيفها وحده، ولا تمسها مبادرته الجارية
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { type FakeOpts, installFake, withNet } from './_fake_db.ts';
const T = await import('./tracking.ts');
const TA = await import('./tracking-archive.ts');
const { Fail, hash } = await import('./core.ts');
const { resetSettingsCache } = await import('./settings.ts');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(980001), Q = U(980002), AR = U(980010), ERASED = U(980011), CUR = U(980020);
const ago = (d: number) => new Date(Date.now() - d * 864e5).toISOString();
const TITLE = 'مبادرته السابقة';
const snapshot = { meta: { initiative: TITLE, sponsor: 'الراعي', sponsor_email: 'sponsor@x.test' }, sections: [], benefits: [], plan: [] };
const me = { id: P, email: 'p@x.test', full_name: 'قائد', is_demo: false, status: 'enrolled' };

function world({ approved = ago(40), updates = [] as Row[], opts = {} as FakeOpts } = {}) {
  const t: Record<string, Row[]> = {
    participants: [me, { ...me, id: Q, email: 'q@x.test' }],
    capstones: [{ participant_id: P, status: 'approved', approved_at: ago(3), snapshot: { ...snapshot, meta: { initiative: 'الجارية' } }, tracking_reminded_at: new Date().toISOString() }],
    capstone_updates: [{ id: CUR, participant_id: P, period: '2026-01', narrative: 'الجارية كما هي' }],
    capstone_resets: [
      { id: AR, participant_id: P, created_at: ago(5), archived: { context: { reason: 'new_program', program_name: 'أ' }, capstone: { participant_id: P, status: 'approved', approved_at: approved, snapshot, sponsor_email: 'sponsor@x.test', sponsor_name: 'الراعي' }, capstone_updates: updates, capstone_versions: [] } },
      // تصفير عادي، لا مبادرة أُنجزت قبل برنامج جديد: لا متابعة له
      { id: ERASED, participant_id: P, created_at: ago(5), archived: { context: { reason: 'admin_reset' }, capstone: { participant_id: P, status: 'approved', approved_at: approved, snapshot }, capstone_updates: [] } }],
    points_ledger: [], audit_log: [], consent_events: [], mail_events: [], mail_queue: [], participant_mail_prefs: [], participant_notifications: [], app_settings: [], organizations: [], cohorts: [], enrollments: [],
  };
  installFake(t, { ...opts, embed: (n, r, all) => (n !== 'capstone_resets' ? (n === 'capstones' ? { participants: all.participants.find((p) => p.id === r.participant_id) } : null) : {
    'archived->context': r.archived.context, 'archived->capstone': r.archived.capstone, 'archived->capstone_updates': r.archived.capstone_updates, context: r.archived.context, capstone: r.archived.capstone, updates: r.archived.capstone_updates, versions: [], participants: all.participants.find((p) => p.id === r.participant_id) }) });
  resetSettingsCache();
  return t;
}
const archive = (t: Record<string, Row[]>) => t.capstone_resets.find((r) => r.id === AR)!.archived;
const code = async (fn: () => Promise<unknown>) => ((await assertRejects(fn, Fail)) as any).code;

Deno.test('صاحبها وحده يفتحها، والتصفير العادي والمعرّف الغريب لا متابعة لهما', async () => {
  world();
  assertEquals((await T.previousTracking(P)).map((x: Row) => [x.archive_id, x.title]), [[AR, TITLE]]);
  assertEquals((await T.mine(me, { archive_id: AR })).success, true);
  for (const [who, id] of [[{ ...me, id: Q }, AR], [me, ERASED], [me, 'x'], [me, U(999999)]] as const) assertEquals(await code(() => T.mine(who, { archive_id: id })), 'not_approved');
  assertEquals(await T.previousTracking(Q), []);
});

Deno.test('التحديث يُكتب في الأرشيف وحده، ومبادرته الجارية لا تُمس، وما انقضت مدتها تُقفل', async () => {
  const t = world();
  const r: any = await T.save(me, { archive_id: AR, narrative: 'تقدّم الشهر في مبادرتي السابقة' });
  assertEquals([r.success, archive(t).capstone_updates.length, archive(t).capstone_updates[0].narrative, archive(t).tracking_rev], [true, 1, 'تقدّم الشهر في مبادرتي السابقة', 1]);
  assertEquals(t.capstone_updates, [{ id: CUR, participant_id: P, period: '2026-01', narrative: 'الجارية كما هي' }]);
  // الشهر نفسه يُعدَّل ولا يتكرر
  await T.save(me, { archive_id: AR, narrative: 'تقدّم معدّل' });
  assertEquals([archive(t).capstone_updates.length, archive(t).capstone_updates[0].narrative, archive(t).tracking_rev], [1, 'تقدّم معدّل', 2]);
  world({ approved: ago(600) });
  assertEquals(await code(() => T.save(me, { archive_id: AR, narrative: 'متأخر' })), 'closed');
  assertEquals(await T.previousTracking(P), []);
});

Deno.test('كتابتان متزامنتان لا تمحو إحداهما الأخرى، وما أكّده الراعي لا يُكتب فوقه', async () => {
  const t = world({ updates: [{ id: 'u1', period: '2026-11', verify_status: 'confirmed', narrative: 'مؤكد' }] });
  let first = true;
  await TA.patchArchive(AR, (a) => {
    // بين القراءة والكتابة كتب غيره: تُعاد المحاولة على ما كُتب
    if (first) { first = false; archive(t).other = 'كتابة الراعي'; archive(t).tracking_rev = 7; }
    return { ...a, mine: 'كتابتي' };
  });
  assertEquals([archive(t).other, archive(t).mine, archive(t).tracking_rev], ['كتابة الراعي', 'كتابتي', 8]);
  assertEquals(await code(() => TA.putArchivedUpdate(AR, '2026-11', { narrative: 'تبديل' })), 'verifying');
  assertEquals(archive(t).capstone_updates[0].narrative, 'مؤكد');
  assertEquals(await TA.patchArchive(ERASED, (a) => a), false);
});

Deno.test('رابط الراعي يعمل بعد الأرشفة: يقرأ أرقامها ويؤكد مرة واحدة', async () => {
  const token = 'K'.repeat(43);
  const t = world({ updates: [{ id: U(980030), participant_id: P, period: '2026-12', checkpoint: 'd90', milestones: {}, benefits: {}, narrative: 'أرقام المراجعة', verify_status: 'pending', verify_token_hash: await hash(token), verify_email: 'sponsor@x.test', verify_expires_at: new Date(Date.now() + 864e5).toISOString() }] });
  const g: any = await T.verifyGet({ t: token });
  assertEquals([g.initiative, g.narrative, g.leader], [TITLE, 'أرقام المراجعة', 'قائد']);
  assertEquals((await withNet(() => T.verifySubmit({ t: token, decision: 'confirm' })) as any).decision, 'confirmed');
  assertEquals(archive(t).capstone_updates[0].verify_status, 'confirmed');
  assertEquals(await code(() => T.verifySubmit({ t: token, decision: 'dispute', note: 'تراجع' })), 'done');
  assertEquals(await code(() => T.verifyGet({ t: 'X'.repeat(43) })), 'invalid');
});

Deno.test('التذكير الشهري يصلها مرة في الشهر، وتعذّر قراءة الأرشيف لا يوقف تذكير الجارية', async () => {
  const t = world();
  const { result } = await withNet(async () => ({ result: await T.reminders() })) as any;
  assertEquals(result.sent, 1);
  assert(archive(t).capstone.tracking_reminded_at);
  assertEquals((await withNet(() => T.reminders()) as any).sent, 0);
  const real = console.error; console.error = () => {};
  try {
    const f = world({ opts: { fail: (table) => (table === 'capstone_resets' ? { code: '57014', message: 'timeout' } : null) } });
    f.capstones[0].approved_at = ago(40); f.capstones[0].tracking_reminded_at = null;
    assertEquals((await withNet(() => T.reminders()) as any).sent, 1);
  } finally { console.error = real; }
});
