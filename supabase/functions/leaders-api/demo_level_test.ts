// مستوى الحساب التجريبي (تصور «اعرض كما يراه» 2026-11-30، المرحلة 1)، على الموجّه الحقيقي (index.ts) بقاعدة في الذاكرة.
// يثبت: أن admin.demo-set يعيد الحساب ويمر بزرّي القبول ثم يكتب placements معتمدة لكل بُعد بالمستوى المختار، على صف
// الحساب التجريبي وحده، بسطر demo.level باسم المدير؛ وأن «غيّر المستوى» من الشريط يرد المشارك الحقيقي ولا يكتب له
// شيئًا؛ وأن خيارات المستوى من أعضاء الدفعة المعتمدين بعددهم والافتراضي الأكثر عددًا؛ وأن وثيقة الحساب التأسيسي
// هي وثيقة مشارك تأسيسي حقيقي بالمدخلات نفسها.
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';

let handler: (req: Request) => Promise<Response> = () => Promise.reject(new Error('no handler'));
(Deno as any).serve = (h: any) => { handler = h; return { finished: Promise.resolve(), shutdown: () => Promise.resolve(), ref() {}, unref() {} }; };
const { db, publicDb, hash, Fail } = await import('./core.ts');
await import('./index.ts');
const D = await import('./demo.ts');
const { resetSettingsCache } = await import('./settings.ts');
const { DEMO_LEVEL_ASK_AR, DEMO_LEVEL_CHANGE_AR, DEMO_LEVEL_NONE_AR, demoLevelBadge, demoLevelDefault, demoLevelInput, demoLevelOptions } = await import('./demo-stage.js');

type Row = Record<string, any>;
const DASH = new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`);
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const PROG = U(900), COHORT = U(901), INST = U(950);
const REAL = U(1), REAL2 = U(2), REAL3 = U(3), TWIN = U(4);
const ADMIN: any = { email: 'admin@example.sa', role: 'admin', id: 'a1' };
const CTX = { ip: '203.0.113.7', ua: 'test-agent' };
const now = new Date().toISOString();
const DIMS = ['milestone', 'impact', 'leadership'];

const STAGES: Row[] = [
  ['profile', 'الملف الشخصي', 'admission', {}], ['assessment', 'تحديد المستوى', 'admission', {}], ['approval', 'اعتماد المستوى', 'admission', {}],
  ['training', 'التدريب', 'qualification', {}], ['report', 'التقرير النهائي', 'impact', {}],
].map(([key, title_ar, phase, rules], i) => ({ program_id: PROG, key, sort: i + 1, title_ar, phase, rules, active: true, duration_days: 7, duration_label: 'أسبوع' }));
const REQS: Row[] = [['profile', 'P-INFO', 'auto'], ['assessment', 'A-DONE', 'auto'], ['approval', 'AP-OK', 'auto'], ['training', 'T-MB', 'check'], ['report', 'R-ISSUE', 'auto']]
  .map(([stage_key, code, kind], i) => ({ id: U(500 + i), program_id: PROG, stage_key, code, kind, sort: i, title_ar: `متطلب ${code}`, required: true, needs_review: false, active: true, dimension: null, level: null, config: {} }));
// فصول وثيقة المبادرة: فصل للجميع، وفصل من المتوسط فأعلى، فتختلف وثيقة التأسيسي عن المتوسط
const chapter = (n: number, key: string, dimension: string, min_level: string) => ({ id: U(600 + n), key, dimension, sort: n, min_level, active: true, scopes: null, capstone_sort: n, title_ar: `فصل ${key}`, icon: null, summary_ar: null, points: 10,
  fields: [{ key: 'body', type: 'textarea', label: 'المحتوى' }] });
// بنك قياس صغير: سؤال اختيار لكل بُعد، فيمر زر «تخطَّ القياس» بالإرسال الحقيقي
const QUESTIONS = DIMS.map((dimension, i) => ({ id: U(960 + i), instrument_id: INST, dimension, code: `${dimension}-k1`, tier: 'knowledge', kind: 'choice', active: true, sort: i, retro: false, form: null, anchor_code: null, min_level: null,
  text_ar: 'سؤال', help_ar: null, options: [{ label: 'أ', score: 1 }, { label: 'ب', score: 0 }] }));
const placed = (pid: string, level: string | string[]) => DIMS.map((dimension, i) => ({ participant_id: pid, dimension, level: Array.isArray(level) ? level[i] : level, approved_at: now, approved_by: 'adv@example.sa', source: 'admin' }));
const person = (id: string, extra: Row = {}) => ({ id, full_name: 'مشاركة حقيقية', email: `p${id.slice(-1)}@example.sa`, is_demo: false, is_test: false, organization_id: null, status: 'enrolled',
  created_at: now, last_login_at: now, profile_completed_at: now, consented_at: now, work_scope: null, ...extra });
const baseline = (participant_id: string, id: string) => ({ id, participant_id, instrument_id: INST, status: 'submitted', submitted_at: now, started_at: now, instruments: { key: 'b', kind: 'baseline', title_ar: 'المبدئي', active: true }, assessment_results: [] });

function world() {
  resetSettingsCache();
  const tables: Record<string, Row[]> = {
    // REAL وREAL2 تأسيسيتان، وREAL3 متوسطة، وTWIN مشاركة تأسيسية بمدخلات الحساب التجريبي نفسها (للمقارنة)
    participants: [person(REAL), person(REAL2), person(REAL3), person(TWIN, { status: 'placed' })],
    auth_sessions: [], demo_links: [], audit_log: [], certificates: [], mail_queue: [], mail_log: [],
    payment_settings: [{ id: true, enabled: false }], programs: [{ id: PROG, is_default: true, name: 'برنامج القادة', katon_points: null, final_eval: null, cert: {} }],
    cohorts: [{ id: COHORT, name: 'الدفعة المفتوحة', is_default: true, organization_id: null, status: 'running', program_id: PROG, starts_on: '2026-11-01', ends_on: '2027-03-01', schedule: {} }],
    enrollments: [REAL, REAL2, REAL3].map((participant_id, i) => ({ id: U(40 + i), participant_id, cohort_id: COHORT, status: 'active', created_at: now })),
    entitlements: [], journey_stages: STAGES.map((s) => ({ ...s })), stage_requirements: REQS.map((r) => ({ ...r })),
    app_settings: [{ key: 'features', value: { hall: true, katon: true, f360: true } }], organizations: [],
    placements: [...placed(REAL, 'beginner'), ...placed(REAL2, 'beginner'), ...placed(REAL3, ['intermediate', 'intermediate', 'beginner']), ...placed(TWIN, 'beginner')],
    instruments: [{ id: INST, key: 'b', kind: 'baseline', active: true, version: 1, title_ar: 'المبدئي', intro_ar: null }], questions: QUESTIONS.map((q) => ({ ...q })),
    assessments: [baseline(REAL, U(100)), baseline(REAL2, U(101)), baseline(REAL3, U(102)), baseline(TWIN, U(103))], assessment_answers: [], assessment_results: [], placement_model: [],
    participant_requirements: [],
    learning_models: [chapter(1, 'milestone-register', 'milestone', 'beginner'), chapter(2, 'value-map', 'impact', 'intermediate')],
    model_submissions: [], capstones: [], capstone_updates: [], participant_stage_overrides: [], workshop_attendance: [], final_evaluations: [], points_ledger: [], handbook_progress: [], reports: [], tracks: [],
  };
  const f = installFake(tables, {
    embed: (t, r, all) => ({
      ...(r.participant_id ? { participants: (all.participants || []).find((p) => p.id === r.participant_id) ?? null } : {}),
      ...(t === 'assessments' && r.instrument_id && !r.instruments ? { instruments: (all.instruments || []).find((i) => i.id === r.instrument_id) ?? null } : {}),
    }),
    // قيم القاعدة الافتراضية لقياس جديد (status in_progress وstarted_at)، فيمر زر القياس بالإرسال الحقيقي
    fail: (table, op) => {
      if (table === 'assessments' && op.kind === 'insert' && op.value && !Array.isArray(op.value)) Object.assign(op.value, { id: op.value.id || crypto.randomUUID(), status: op.value.status || 'in_progress', started_at: op.value.started_at || now });
      return null;
    },
    onDelete: (table, rows, t) => {
      if (table !== 'participants') return;
      for (const k of ['auth_sessions', 'participant_stage_overrides', 'placements', 'assessments', 'participant_requirements', 'model_submissions', 'capstone_updates', 'points_ledger', 'capstones']) t[k] = (t[k] || []).filter((x) => !rows.some((p) => p.id === x.participant_id));
    },
  });
  const pub = (publicDb as any).from;
  (publicDb as any).from = (db as any).from;
  const call = async (action: string, body: Row = {}) => {
    const res = await handler(new Request('http://leaders.test/', {
      method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://leaders.test', 'x-forwarded-for': CTX.ip }, body: JSON.stringify({ action, ...body }),
    }));
    return { status: res.status, ...(await res.json()) } as Row;
  };
  const demo = () => f.tables.participants.find((p) => p.is_demo)!;
  const adminOpen = async () => ((await D.open(ADMIN, {}, CTX)) as any).url.split('#demo=')[1] as string;
  const realSession = async (pid = REAL) => { const token = `real-session-token-${pid}`; f.tables.auth_sessions.push({ id: crypto.randomUUID(), participant_id: pid, token_hash: await hash(token), method: 'code', created_at: now, last_seen_at: now, expires_at: new Date(Date.now() + 864e5).toISOString(), revoked_at: null }); return token; };
  const levelsOf = (pid: string) => Object.fromEntries(f.tables.placements.filter((x) => x.participant_id === pid).map((x) => [x.dimension, x.level]));
  return { ...f, call, demo, adminOpen, realSession, levelsOf, restore: () => { f.restore(); (publicDb as any).from = pub; resetSettingsCache(); } };
}
const realRows = (t: Record<string, Row[]>) => JSON.stringify(['placements', 'assessments', 'participants', 'participant_requirements', 'model_submissions'].map((k) => (t[k] || []).filter((x) => ![x.participant_id, x.id].some((v) => t.participants.find((p) => p.id === v)?.is_demo))));

Deno.test('المنطق الخالص: خيارات كل بُعد من المعتمدين بعددهم، والافتراضي الأكثر عددًا، والطلب يُتحقق منه، والشارة، والنصوص بلا شرطة', () => {
  const members = [{ approved: true, levels: { milestone: 'beginner', impact: 'beginner', leadership: 'beginner' } }, { approved: true, levels: { milestone: 'intermediate', impact: 'beginner', leadership: 'beginner' } },
    { approved: true, levels: { milestone: 'intermediate', impact: 'beginner', leadership: 'advanced' } }, { approved: false, levels: { milestone: 'advanced', impact: 'advanced', leadership: 'advanced' } }];
  const o: any = demoLevelOptions(members);
  assertEquals(o.milestone.map((x: Row) => [x.level, x.count]), [['beginner', 1], ['intermediate', 2], ['advanced', 0]]);
  assertEquals(o.milestone.map((x: Row) => x.title), ['تأسيسي', 'متوسط', 'احترافي']);
  // التعادل للأدنى، وبلا معتمدين لا افتراضي
  assertEquals(demoLevelDefault(o), { milestone: 'intermediate', impact: 'beginner', leadership: 'beginner' });
  assertEquals(demoLevelDefault(demoLevelOptions([])), { milestone: null, impact: null, leadership: null });
  assertEquals(demoLevelInput({ level: 'beginner' }), { milestone: 'beginner', impact: 'beginner', leadership: 'beginner' });
  assertEquals(demoLevelInput({ levels: { milestone: 'advanced', impact: 'beginner', leadership: 'intermediate' } }), { milestone: 'advanced', impact: 'beginner', leadership: 'intermediate' });
  for (const bad of [{}, { level: 'expert' }, { levels: { milestone: 'beginner' } }, { level: "beginner' or 1=1" }]) assertEquals(demoLevelInput(bad), null);
  assertEquals(demoLevelBadge({ milestone: 'beginner', impact: 'beginner', leadership: 'beginner' }), 'تأسيسي');
  assertEquals(demoLevelBadge({ milestone: 'beginner', impact: 'advanced', leadership: 'beginner' }), 'إدارة المشروعات تأسيسي، تحويل المشروع إلى أثر احترافي، تمكين القائد تأسيسي');
  assertEquals(demoLevelBadge({ milestone: 'beginner' }), '');
  for (const t of [DEMO_LEVEL_ASK_AR, DEMO_LEVEL_CHANGE_AR, DEMO_LEVEL_NONE_AR]) assert(!DASH.test(t), t);
});

Deno.test('admin.demo-set: يعيد الحساب ويمر بالملف والقياس، ويكتب placements معتمدة لكل بُعد على صفه وحده، بسطر demo.level باسم المدير', async () => {
  const w = world();
  try {
    await w.adminOpen();
    const d = w.demo();
    // ما كان على الحساب قبل الضبط يُمسح (كـ«أعد من البداية»)
    w.tables.participant_stage_overrides.push({ participant_id: d.id, program_id: PROG, stage_key: 'training', action: 'skip' });
    const before = realRows(w.tables);
    const r: any = await D.setLevel(ADMIN, { level: 'beginner' });
    assertEquals([r.success, r.level, r.status], [true, 'تأسيسي', 'placed']);
    assertEquals(w.levelsOf(d.id), { milestone: 'beginner', impact: 'beginner', leadership: 'beginner' });
    assert(w.tables.placements.filter((x) => x.participant_id === d.id).every((x) => x.approved_at && x.approved_by === D.DEMO_LEVEL_BY));
    assertEquals(w.tables.participant_stage_overrides.filter((x) => x.participant_id === d.id), []);
    // قياس مبدئي مرسل حقيقي (بوابة A-DONE) وملف مكتمل
    assert(w.tables.assessments.some((a) => a.participant_id === d.id && a.status === 'submitted'));
    assert(w.demo().profile_completed_at);
    // سطر التدقيق باسم المدير، ولا يمس صفًا حقيقيًا
    assertEquals(w.tables.audit_log.filter((x) => x.action === 'demo.level').map((x) => [x.actor_type, x.actor, x.entity_id, x.after.levels.milestone]), [['admin', ADMIN.email, d.id, 'beginner']]);
    assertEquals(realRows(w.tables), before);
    // الرحلة كما يراها: معتمد المسار، والمراحل بعد الاعتماد ظاهرة
    const me = await w.call('me', { token: await w.adminOpen() });
    assertEquals([me.status, me.profile.approved, me.participant.demo_levels], [200, true, { milestone: 'beginner', impact: 'beginner', leadership: 'beginner' }]);
    // مستوى لكل بُعد، وطلب فاسد يُرد بلا كتابة
    await D.setLevel(ADMIN, { levels: { milestone: 'advanced', impact: 'beginner', leadership: 'intermediate' } });
    assertEquals(w.levelsOf(d.id), { milestone: 'advanced', impact: 'beginner', leadership: 'intermediate' });
    const e = (await assertRejects(() => D.setLevel(ADMIN, { level: 'expert' }), Fail)) as any;
    assertEquals([e.status, e.code], [400, 'bad_level']);
    assertEquals(w.tables.audit_log.filter((x) => x.action === 'demo.level').length, 2);
    // المشارك الحقيقي لا يرى حقل المستوى التجريبي
    assert(!('demo_levels' in (await w.call('me', { token: await w.realSession() })).participant));
  } finally { w.restore(); }
});

Deno.test('يرفض صفًا ليس is_demo: «غيّر المستوى» من جلسة مشارك حقيقي يُرد بلا كتابة، ولو أرسل معرّف غيره', async () => {
  const w = world();
  try {
    await w.adminOpen();
    const before = realRows(w.tables);
    const token = await w.realSession(REAL);
    const r = await w.call('demo.set-level', { token, level: 'advanced', participant_id: w.demo().id });
    assertEquals([r.status, r.code], [403, 'demo_only']);
    const e = (await assertRejects(() => D.levelFromBar(w.tables.participants.find((p) => p.id === REAL2), { level: 'advanced' }, 'x'), Fail)) as any;
    assertEquals([e.status, e.code], [403, 'demo_only']);
    assertEquals(realRows(w.tables), before);
    assertEquals(w.tables.audit_log.filter((x) => x.action === 'demo.level').length, 0);
  } finally { w.restore(); }
});

Deno.test('«غيّر المستوى» من الشريط: على صف صاحب الجلسة وحده، والسطر باسم المدير الذي فتحها، والرد رحلته الجديدة', async () => {
  const w = world();
  try {
    const token = await w.adminOpen();
    const r = await w.call('demo.set-level', { token, level: 'intermediate' });
    assertEquals([r.status, r.success, r.participant.demo_levels], [200, true, { milestone: 'intermediate', impact: 'intermediate', leadership: 'intermediate' }]);
    assertEquals(w.tables.audit_log.filter((x) => x.action === 'demo.level').map((x) => [x.actor_type, x.actor, x.after.by.admin]), [['admin', ADMIN.email, ADMIN.email]]);
    assertEquals((await w.call('demo.set-level', { token, level: 'nope' })).code, 'bad_level');
    // الجلسة باقية
    assertEquals((await w.call('me', { token })).status, 200);
  } finally { w.restore(); }
});

Deno.test('خيارات المستوى في حالة الدفعة: من أعضائها المعتمدين بعددهم (بلا الحساب التجريبي)، والافتراضي الأكثر عددًا', async () => {
  const w = world();
  try {
    await w.adminOpen();
    await D.setLevel(ADMIN, { level: 'advanced' });
    const s: any = await D.cohortStatus({ cohort_id: COHORT });
    assertEquals(s.members_approved, 3);
    assertEquals(Object.fromEntries(DIMS.map((d) => [d, s.level_options[d].map((o: Row) => o.count)])), { milestone: [2, 1, 0], impact: [2, 1, 0], leadership: [3, 0, 0] });
    assertEquals(s.level_default, { milestone: 'beginner', impact: 'beginner', leadership: 'beginner' });
    assertEquals([s.level, s.current_levels.milestone], ['احترافي', 'advanced']);
  } finally { w.restore(); }
});

Deno.test('وثيقة الحساب التأسيسي هي وثيقة مشارك تأسيسي حقيقي بالمدخلات نفسها، والمتوسط غيرها', async () => {
  const w = world();
  try {
    const token = await w.adminOpen();
    await D.setLevel(ADMIN, { level: 'beginner' });
    // التوأم: مشارك حقيقي بما يكتبه زر الملف نفسه، ومساره تأسيسي معتمد، وقياسه مرسل
    const dm = w.demo();
    // ونتائج قياسه المبدئي نفسها (منها محور الأولوية): المدخلات نفسها لا قيم ثابتة
    const demoBase = w.tables.assessments.find((a) => a.participant_id === dm.id && a.status === 'submitted')!;
    w.tables.assessment_results.push(...w.tables.assessment_results.filter((r) => r.assessment_id === demoBase.id).map((r) => ({ ...r, id: crypto.randomUUID(), assessment_id: U(103) })));
    Object.assign(w.tables.participants.find((p) => p.id === TWIN)!, Object.fromEntries(['job_title', 'organization_name', 'sector', 'years_experience', 'work_scope', 'bio', 'status'].map((k) => [k, dm[k]])));
    const strip = (x: Row) => JSON.parse(JSON.stringify(x.doc, (k, v) => (['participant', 'ref', 'name', 'full_name', 'name_en', 'email', 'id', 'participant_id', 'generated_at', 'at', 'since', 'fingerprint', 'approved_at', 'updated_at', 'created_at', 'org', 'organization'].includes(k) ? undefined : v)));
    const demoDoc = await w.call('capstone.doc', { token });
    const twinDoc = await w.call('capstone.doc', { token: await w.realSession(TWIN) });
    assertEquals([demoDoc.status, twinDoc.status], [200, 200]);
    assertEquals(strip(demoDoc), strip(twinDoc));
    // وبمستوى متوسط تختلف (فصل المتوسط فأعلى يدخلها): المقارنة تقيس المستوى لا شيئًا ثابتًا
    await w.call('demo.set-level', { token, level: 'intermediate' });
    assert(JSON.stringify(strip(await w.call('capstone.doc', { token }))) !== JSON.stringify(strip(twinDoc)));
  } finally { w.restore(); }
});
