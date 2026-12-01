// الحساب المطابق لمشارك (تصور «اعرض كما يراه» 2026-11-30، المرحلة 2)، على الموجّه الحقيقي بقاعدة في الذاكرة.
// يثبت: أن admin.demo-match لا ينسخ اسمًا ولا إجابة ولا نصًا، وأن الهدف صف is_demo دائمًا، وأن السبب يُسجل باسم المدير.
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';

let handler: (req: Request) => Promise<Response> = () => Promise.reject(new Error('no handler'));
(Deno as any).serve = (h: any) => { handler = h; return { finished: Promise.resolve(), shutdown: () => Promise.resolve(), ref() {}, unref() {} }; };
const { db, publicDb, hash, Fail } = await import('./core.ts');
await import('./index.ts');
const D = await import('./demo.ts');
const { resetSettingsCache } = await import('./settings.ts');
const { DEMO_MATCH_AR, DEMO_MATCH_HINT_AR, DEMO_MATCH_NOTE, DEMO_MATCH_REASON_AR, demoMatchPlan } = await import('./demo-stage.js');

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

// ما يحمله المشارك من محتوى شخصي: لا يظهر منه حرف في أي صف للحساب التجريبي ولا في سطر التدقيق
const SECRET = ['سرّ-الاسم', 'سرّ-المسمى', 'سرّ-النبذة', 'سرّ-الإجابة', 'سرّ-النموذج', 'سرّ-الملاحظة'];
function seedReal(w: any) {
  Object.assign(w.tables.participants.find((p: Row) => p.id === REAL3), { full_name: SECRET[0], job_title: SECRET[1], bio: SECRET[2] });
  w.tables.assessment_answers.push({ assessment_id: U(102), question_id: U(960), value: { text: SECRET[3] }, score: 1, answered_at: now });
  w.tables.model_submissions.push({ id: U(700), participant_id: REAL3, model_id: U(601), data: { body: SECRET[4] }, status: 'submitted' });
  w.tables.participant_stage_overrides.push(
    { participant_id: REAL3, program_id: PROG, stage_key: 'training', action: 'complete', note: SECRET[5], by_email: 'adv@example.sa', created_at: now },
    { participant_id: REAL3, program_id: PROG, stage_key: 'report', action: 'open', note: SECRET[5], by_email: 'adv@example.sa', created_at: now },
  );
}
const demoRows = (t: Record<string, Row[]>) => {
  const ids = new Set(t.participants.filter((p) => p.is_demo).map((p) => p.id));
  return JSON.stringify(Object.values(t).flatMap((rows) => rows.filter((x) => ids.has(x.participant_id) || ids.has(x.id) || ids.has(x.entity_id))));
};
const realState = (t: Record<string, Row[]>) => {
  const demo = new Set(t.participants.filter((p) => p.is_demo).map((p) => p.id));
  const demoA = new Set(t.assessments.filter((a) => demo.has(a.participant_id)).map((a) => a.id));
  const mine = (x: Row) => demo.has(x.participant_id) || demo.has(x.id) || demoA.has(x.assessment_id);
  return JSON.parse(JSON.stringify(Object.entries(t).filter(([k]) => k !== 'audit_log' && k !== 'auth_sessions').map(([k, rows]) => [k, rows.filter((x) => !mine(x))]).filter(([, rows]) => rows.length)));
};

Deno.test('المنطق الخالص: الخطة مفاتيح ومستويات وحدها ولو حملت المدخلات نصًا، والمنتهية تخطٍّ لا إنجاز، والنصوص بلا شرطة', () => {
  const plan: any = demoMatchPlan({
    levels: { milestone: 'intermediate', impact: 'beginner', leadership: 'advanced' }, approved: true, profileDone: true,
    journey: [{ key: 'training', status: 'done', title_ar: SECRET[1] }, { key: 'report', status: 'locked' }, { key: 'x', status: 'open' }],
    overrides: [{ stage_key: 'report', action: 'open', note: SECRET[5] }, { stage_key: 'ghost', action: 'open' }, { stage_key: 'x', action: 'complete' }],
  });
  assertEquals(plan, { levels: { milestone: 'intermediate', impact: 'beginner', leadership: 'advanced' }, profile: true,
    stages: [{ stage_key: 'training', action: 'skip' }, { stage_key: 'report', action: 'open' }, { stage_key: 'x', action: 'skip' }] });
  assert(!SECRET.some((s) => JSON.stringify(plan).includes(s)));
  // غير معتمد: لا مستوى ولا مراحل، ويبقى الملف إن اكتمل
  assertEquals(demoMatchPlan({ levels: { milestone: 'beginner' }, approved: false, profileDone: true, journey: [{ key: 'training', status: 'done' }] }), { levels: null, profile: true, stages: [] });
  assertEquals(demoMatchPlan({}), { levels: null, profile: false, stages: [] });
  for (const t of [DEMO_MATCH_AR, DEMO_MATCH_HINT_AR, DEMO_MATCH_NOTE, DEMO_MATCH_REASON_AR]) assert(!DASH.test(t), t);
});

Deno.test('admin.demo-match: ينسخ المستوى والمرحلة والفتح إلى الحساب التجريبي وحده، بلا اسم ولا إجابة ولا نص، والسبب في سطر demo.match', async () => {
  const w = world();
  try {
    seedReal(w);
    const before = realState(w.tables);
    const r = await w.call('admin.demo-match', { token: 'x', participant_id: REAL3, reason: 'شكوى عن ظهور المرحلة' });
    // الموجّه يطلب جلسة مدير: الدالة نفسها بعده
    assert(r.status >= 400);
    const m: any = await D.matchParticipant(ADMIN, { participant_id: REAL3, reason: '  شكوى عن ظهور المرحلة  ' });
    const d = w.demo();
    assertEquals([m.success, m.level, m.stages, d.is_demo], [true, 'إدارة المشروعات متوسط، تحويل المشروع إلى أثر متوسط، تمكين القائد تأسيسي', 2, true]);
    assertEquals(w.levelsOf(d.id), { milestone: 'intermediate', impact: 'intermediate', leadership: 'beginner' });
    const ov = w.tables.participant_stage_overrides.filter((x) => x.participant_id === d.id).map((x) => [x.stage_key, x.action, x.note, x.by_email]);
    assertEquals(ov.sort(), [['report', 'open', DEMO_MATCH_NOTE, 'حساب تجريبي'], ['training', 'skip', DEMO_MATCH_NOTE, 'حساب تجريبي']]);
    // لا اسم ولا مسمى ولا نبذة ولا إجابة ولا نموذج ولا ملاحظة: لا في صفوف الحساب ولا في سطر التدقيق
    const all = demoRows(w.tables);
    for (const s of SECRET) assert(!all.includes(s), s);
    assertEquals(d.full_name, 'مشارك تجريبي');
    assertEquals(w.tables.model_submissions.filter((x) => x.participant_id === d.id), []);
    const line = w.tables.audit_log.filter((x) => x.action === 'demo.match');
    assertEquals(line.map((x) => [x.actor_type, x.actor, x.entity_id, x.after.participant, x.after.reason]), [['admin', ADMIN.email, d.id, REAL3, 'شكوى عن ظهور المرحلة']]);
    assert(!SECRET.some((s) => JSON.stringify(line).includes(s)));
    // المشارك نفسه لم يُمس
    assertEquals(realState(w.tables), before);
  } finally { w.restore(); }
});

Deno.test('الهدف is_demo دائمًا: السبب إلزامي، والحساب التجريبي لا يُطابق، والمعرّف الفاسد يُرد، ولا كتابة في أي منها', async () => {
  const w = world();
  try {
    seedReal(w);
    await w.adminOpen();
    const before = realState(w.tables);
    for (const [body, status, code] of [[{ participant_id: REAL3 }, 400, 'reason_required'], [{ participant_id: REAL3, reason: '   ' }, 400, 'reason_required'],
      [{ participant_id: 'nope', reason: 'س' }, 404, undefined], [{ participant_id: U(999), reason: 'س' }, 404, undefined], [{ participant_id: w.demo().id, reason: 'س' }, 409, 'already_demo']] as [Row, number, string | undefined][]) {
      const e = (await assertRejects(() => D.matchParticipant(ADMIN, body), Fail)) as any;
      assertEquals(e.status, status); if (code) assertEquals(e.code, code);
    }
    assertEquals(realState(w.tables), before);
    assertEquals(w.tables.audit_log.filter((x) => x.action === 'demo.match').length, 0);
    // كل كتابة الفعل على صف تجريبي: صفوف المشاركين الحقيقيين لا تتغير، وكل تسكين أو تجاوز جديد لصف is_demo
    const pl0 = w.tables.placements.length, ov0 = w.tables.participant_stage_overrides.length;
    await D.matchParticipant(ADMIN, { participant_id: REAL, reason: 'عرض' });
    const demoIds = new Set(w.tables.participants.filter((p) => p.is_demo).map((p) => p.id));
    assert(w.tables.placements.slice(pl0).every((x) => demoIds.has(x.participant_id)));
    assert(w.tables.participant_stage_overrides.slice(ov0).every((x) => demoIds.has(x.participant_id)));
    assertEquals(realState(w.tables), before);
    // ومشارك لم يُعتمد مساره: يُعاد الحساب ويُملأ ملفه وحده، بلا مستوى
    w.tables.placements = w.tables.placements.filter((x) => x.participant_id !== REAL2);
    const m: any = await D.matchParticipant(ADMIN, { participant_id: REAL2, reason: 'عرض' });
    assertEquals([m.level, m.stages], [null, 0]);
    assertEquals(w.levelsOf(w.demo().id), {});
  } finally { w.restore(); }
});
