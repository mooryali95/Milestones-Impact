// ملف الرحلة الموحد، المرحلة 2: من اعتمد كل بند ومن تدخّل في كل مرحلة وصفته ومتى، في admin.participant نفسه بقاعدة في الذاكرة،
// والبريد لا يخرج في الحقول الجديدة، وتعذّر دليل الفريق يعرض «فريق البرنامج» ولا يُفشل الملف. وحالة البند وسطره خالصان.
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
import { publicDb } from './core.ts';

const A = await import('./admin.ts');
const FL = await import('./file.ts');
const who = async (r: any) => ({ ...r, journey: await A.journeyWho(r.participant.id, r.journey, PROG) });
const W = await import('./journey-who.js');
const { resetSettingsCache } = await import('./settings.ts');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const PROG = U(900), P = U(1), DEMO = U(2);
const ADMIN: any = { email: 'admin@example.sa', role: 'admin', id: 'a1', method: 'passkey' };
const VIEWER: any = { email: 'view@example.sa', role: 'viewer', id: 'a2', method: 'passkey' };
const now = new Date().toISOString();

const STAGES: Row[] = [
  ['intro', 'التهيئة', 'admission'], ['training', 'التدريب', 'qualification'], ['ojt', 'التوجيه على رأس العمل', 'qualification'],
  ['consulting', 'الاستشارة', 'qualification'], ['report', 'التقرير', 'impact'],
].map(([key, title_ar, phase], i) => ({ program_id: PROG, key, sort: i + 1, title_ar, phase, rules: {}, active: true, duration_days: 7 }));
const REQS: Row[] = STAGES.map((s, i) => ({ id: U(500 + i), program_id: PROG, stage_key: s.key, code: `X-${i}`, kind: 'check', sort: 1, title_ar: `بند ${s.title_ar}`, required: true, active: true, dimension: null, level: null, config: {} }));
const placed = (pid: string) => ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: pid, dimension, level: 'intermediate', approved_at: '2026-10-05T08:00:00Z' }));
const person = (id: string, extra: Row = {}) => ({ id, full_name: 'سارة', email: `p${id.slice(-1)}@example.sa`, is_demo: false, is_test: false, organization_id: null, status: 'enrolled',
  created_at: '2026-10-01T08:00:00Z', last_login_at: now, profile_completed_at: '2026-10-02T08:00:00Z', consented_at: now, ...extra });

function world() {
  resetSettingsCache();
  const tables: Record<string, Row[]> = {
    participants: [person(P), person(DEMO, { is_demo: true, email: 'demo@demo.milestone-impact.org' })], audit_log: [], mail_queue: [], mail_log: [],
    programs: [{ id: PROG, is_default: true, name: 'برنامج القادة', final_eval: null, cert: {} }],
    cohorts: [{ id: U(901), name: 'الدفعة المفتوحة', is_default: true, organization_id: null, status: 'running', program_id: PROG, starts_on: '2026-11-01', ends_on: '2027-03-01', schedule: {} }],
    enrollments: [], entitlements: [], organizations: [], app_settings: [], payment_settings: [{ id: true, enabled: false }],
    journey_stages: STAGES.map((s) => ({ ...s })), stage_requirements: REQS.map((r) => ({ ...r })),
    placements: [...placed(P), ...placed(DEMO)],
    // أنجز التهيئة ببندها، فموضعه «التدريب»
    participant_requirements: [P, DEMO].map((pid) => ({ participant_id: pid, requirement_id: REQS[0].id, status: 'done', completed_at: '2026-10-10T08:00:00Z' })),
    participant_stage_overrides: [], assessments: [], workshop_attendance: [], coaching_sessions: [], model_submissions: [], capstones: [], participant_observations: [], auth_sessions: [],
  };
  const f = installFake(tables);
  const ov = (pid = P) => Object.fromEntries(f.tables.participant_stage_overrides.filter((o) => o.participant_id === pid).map((o) => [o.stage_key, o.action]));
  return { ...f, ov, restore: () => { f.restore(); resetSettingsCache(); } };
}

// publicDb (admin_users وadmin_roles) خارج القاعدة المزيفة: يُستبدل في الاختبار ثم يُعاد
function stubPublic(tables: Record<string, Row[]> | null) {
  const saved = (publicDb as any).from;
  (publicDb as any).from = (t: string) => {
    const q: any = { rows: tables ? (tables[t] || []) : null };
    q.select = () => q; q.in = (c: string, v: string[]) => { if (q.rows) q.rows = q.rows.filter((r: Row) => v.includes(r[c])); return q; };
    q.then = (ok: any, bad: any) => (q.rows ? Promise.resolve({ data: q.rows, error: null }) : Promise.reject(new Error('down'))).then(ok, bad);
    return q;
  };
  return () => { (publicDb as any).from = saved; };
}

Deno.test('admin.participant: البند المعتمد يحمل اسم من اعتمده وصفته ووقته، والمرحلة المتدخَّل فيها اسمه وسببه، بلا بريد', async () => {
  const w = world();
  const un = stubPublic({ admin_users: [{ email: 'admin@example.sa', name: 'نورة المدير', role_id: 'admin' }], admin_roles: [{ id: 'admin', name_ar: 'مدير البرنامج' }] });
  try {
    w.tables.participant_requirements.push({ participant_id: P, requirement_id: REQS[1].id, status: 'returned', note: 'ناقص التوقيع', reviewed_by: 'ADMIN@example.sa', reviewed_at: '2026-12-01T22:30:00Z' });
    w.tables.experts = [{ id: U(700), email: 'coach@example.sa', full_name: 'خالد الخبير', roles: ['advisor'], status: 'active' }];
    w.tables.participant_stage_overrides.push({ participant_id: P, program_id: PROG, stage_key: 'ojt', action: 'skip', note: 'خبرة سابقة', by_email: 'coach@example.sa', created_at: '2026-12-02T08:00:00Z' });
    const r: any = await who(await A.participant({ id: P }));
    const training = r.journey.find((s: Row) => s.key === 'training');
    const it = training.items.find((x: Row) => x.id === REQS[1].id);
    assertEquals(it.reviewed, { name: 'نورة المدير', role: 'مدير البرنامج', at: '2026-12-01T22:30:00Z', status: 'returned' });
    const ojt = r.journey.find((s: Row) => s.key === 'ojt');
    assertEquals(ojt.override_by, { name: 'خالد الخبير', role: 'مستشار', at: '2026-12-02T08:00:00Z', note: 'خبرة سابقة', action: 'skip' });
    assert(!JSON.stringify(r.journey).includes('@example.sa'), 'لا بريد في الرحلة');
    // تاريخ الرياض: 22:30 UTC في 1 ديسمبر هو 2 ديسمبر في الرياض
    const fmt = (d: string) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
    assertEquals(W.itemWhoLine(it, fmt), 'أعاده نورة المدير (مدير البرنامج) في 2026-12-02');
    assertEquals(W.stageWhoLine(ojt, fmt), 'أعفاه منها خالد الخبير (مستشار) في 2026-12-02');
  } finally { un(); w.restore(); }
});

Deno.test('admin.participant: تعذّر دليل الفريق لا يُفشل الملف، ويُنسب إلى «فريق البرنامج»', async () => {
  const w = world();
  const un = stubPublic(null);
  try {
    w.tables.participant_requirements.push({ participant_id: P, requirement_id: REQS[1].id, status: 'done', reviewed_by: 'gone@example.sa', reviewed_at: '2026-12-01T08:00:00Z', completed_at: '2026-12-01T08:00:00Z' });
    const r: any = await who(await A.participant({ id: P }));
    const it = r.journey.find((s: Row) => s.key === 'training').items.find((x: Row) => x.id === REQS[1].id);
    assertEquals([it.reviewed.name, it.reviewed.role], ['فريق البرنامج', null]);
    assertEquals(W.itemStateKey(it), 'approved');
  } finally { un(); w.restore(); }
});

Deno.test('الحالة الواحدة للبند: منجز آليًا، ومعتمد بمراجعة، ومعاد، وبانتظار المراجعة، وناقص', () => {
  assertEquals(W.itemStateKey({ status: 'done', auto: true }), 'done');
  assertEquals(W.itemStateKey({ status: 'done', auto: true, reviewed: { name: 'x' } }), 'approved');
  assertEquals(W.itemStateKey({ status: 'done' }), 'done');
  assertEquals(W.itemStateKey({ status: 'done', reviewed: { name: 'x' } }), 'approved');
  assertEquals(W.itemStateKey({ status: 'returned' }), 'returned');
  assertEquals(W.itemStateKey({ status: 'submitted' }), 'submitted');
  assertEquals(W.itemStateKey({ status: 'pending' }), 'missing');
  assertEquals(W.whoEmails([{ reviewed_by: 'A@x' }, { reviewed_by: 'a@x' }, {}], [{ by_email: 'b@x' }]), ['a@x', 'b@x']);
});

Deno.test('إنجاز لاحق للمراجعة لا يُنسب إلى من أعاده، وتدخّل برنامج سابق لا يظهر', async () => {
  const w = world();
  const un = stubPublic({ admin_users: [{ email: 'admin@example.sa', name: 'نورة المدير', role_id: 'admin' }], admin_roles: [] });
  try {
    w.tables.participant_requirements.push({ participant_id: P, requirement_id: REQS[1].id, status: 'done', reviewed_by: 'admin@example.sa', reviewed_at: '2026-12-01T08:00:00Z', completed_at: '2026-12-05T08:00:00Z' });
    w.tables.participant_stage_overrides.push({ participant_id: P, program_id: U(999), stage_key: 'ojt', action: 'skip', note: 'قديم', by_email: 'admin@example.sa', created_at: '2026-01-01T08:00:00Z' });
    const j: any[] = await A.journeyWho(P, [
      { key: 'training', status: 'done', items: [{ id: REQS[1].id, status: 'done' }] },
      { key: 'ojt', status: 'done', override: 'skip', items: [] },
    ], PROG);
    assertEquals(j[0].items[0].reviewed, undefined);
    assertEquals(W.itemWhoLine(j[0].items[0]), null);
    assertEquals(W.stageWhoLine(j[0]), null);
    assertEquals(j[1].override_by, undefined);
    assertEquals(await A.journeyWho(P, null, PROG), null);
  } finally { un(); w.restore(); }
});

Deno.test('اعتماد يدوي لبند آلي يُظهر من فعله وسببه', () => {
  const it = { status: 'done', auto: true, note: 'دليل خارجي', reviewed: { name: 'نورة', role: 'مدير', at: '2026-12-01', status: 'done' } };
  assertEquals(W.itemWhoLine(it), 'اعتمده يدويًا نورة (مدير) في 2026-12-01 · السبب: دليل خارجي');
});

Deno.test('ملف الخبير بلا reviewed ولا override_by، وملف الإدارة بهما بلا بريد', async () => {
  const w = world();
  const un = stubPublic({ admin_users: [{ email: 'admin@example.sa', name: 'نورة المدير', role_id: 'admin' }], admin_roles: [] });
  try {
    w.tables.participant_requirements.push({ participant_id: P, requirement_id: REQS[1].id, status: 'returned', note: 'x', reviewed_by: 'admin@example.sa', reviewed_at: '2026-12-01T08:00:00Z' });
    w.tables.participant_stage_overrides.push({ participant_id: P, program_id: PROG, stage_key: 'ojt', action: 'skip', note: 'سبب-التدخل', by_email: 'admin@example.sa', created_at: '2026-12-02T08:00:00Z' });
    // المرحلة 5: الخبير يرى «من اعتمد» بالصفة لغيره، بلا سبب التدخّل ولا بريد ولا فاعل خام
    const xp: any = await FL.participantFile(P, 'expert', { advisor: true, viewer: { email: 'coach@example.sa' } });
    const s = JSON.stringify(xp.journey || []);
    const xit = xp.journey.find((x: Row) => x.key === 'training').items.find((x: Row) => x.id === REQS[1].id);
    assertEquals(xit.reviewed, { name: 'الإدارة', role: null, at: '2026-12-01T08:00:00Z', status: 'returned' });
    assertEquals(xp.journey.find((x: Row) => x.key === 'ojt').override_by, { name: 'الإدارة', role: null, at: '2026-12-02T08:00:00Z', note: null, action: 'skip' });
    assert(!s.includes('@') && !s.includes('سبب-التدخل') && !s.includes('"by":'), 'لا بريد ولا سبب ولا فاعل خام للخبير');
    const ad: any = await FL.participantFile(P, 'admin', { viewer: { email: ADMIN.email } });
    const j = JSON.stringify(ad.journey);
    assert(j.includes('"reviewed"') && j.includes('override_by'));
    assert(!j.includes('@example.sa') && !j.includes('by_email') && !j.includes('reviewed_by'));
  } finally { un(); w.restore(); }
});

Deno.test('سجل الرحلة (المرحلة 3): للإدارة وحدها، الأحدث أولًا، بالفاعل وصفته بلا بريد، وملف الخبير بلا سجل', async () => {
  const w = world();
  const un = stubPublic({ admin_users: [{ email: 'admin@example.sa', name: 'نورة المدير', role_id: 'admin' }], admin_roles: [{ id: 'admin', name_ar: 'مدير البرنامج' }] });
  try {
    w.tables.learning_models = [{ id: U(600), key: 'vision', title_ar: 'نموذج الرؤية', dimension: 'leadership', points: 10, capstone_sort: null }];
    w.tables.model_submissions.push({ id: U(610), participant_id: P, model_id: U(600), status: 'returned', answers: { q1: 'إجابة خاصة لا تخرج' }, submitted_at: '2026-11-03T08:00:00Z', updated_at: '2026-11-04T08:00:00Z' });
    w.tables.audit_log.push({ id: 1, entity: 'model_submissions', entity_id: U(610), action: 'submission.review', actor_type: 'admin', actor: 'admin@example.sa', after: { status: 'returned' }, created_at: '2026-11-04T08:00:00Z' });
    w.tables.participant_requirements.push({ participant_id: P, requirement_id: REQS[1].id, status: 'returned', note: 'ناقص التوقيع', reviewed_by: 'admin@example.sa', reviewed_at: '2026-11-06T08:00:00Z' });
    w.tables.participant_stage_overrides.push({ participant_id: P, program_id: PROG, stage_key: 'ojt', action: 'skip', note: 'خبرة سابقة', by_email: 'admin@example.sa', created_at: '2026-11-08T08:00:00Z' });
    const ad: any = await FL.participantFile(P, 'admin', { viewer: { email: ADMIN.email } });
    const L: any[] = ad.journey_ledger;
    assert(Array.isArray(L) && L.length >= 3, 'السجل حاضر');
    assertEquals(L.map((e) => e.at), [...L.map((e) => e.at)].sort().reverse());
    assertEquals(L[0].kind, 'override_skip');
    assertEquals(L[0].who, { name: 'نورة المدير', role: 'مدير البرنامج' });
    const book = L.filter((e) => e.domain === 'book');
    assertEquals(book.map((e) => e.kind), ['returned', 'submitted']);
    // القاعدة المزيفة لا تضمّ learning_models: العنوان الاحتياطي من labels.js، والعنوان نفسه في اختبار vitest
    assert(book[0].text.startsWith('أُعيد «'));
    assertEquals(book[1].who.name, 'المشارك');
    const s = JSON.stringify(L);
    assert(!s.includes('@'), 'لا بريد في السجل');
    assert(!s.includes('إجابة خاصة'), 'لا نص إجابات المشارك');
    assert(!s.includes('"by"') && !s.includes('"kind":"admin"'), 'لا فاعل خام في سجل الإدارة');
    // المرحلة 5: مستشار الدفعة يرى السجل بأبوابه، بالصفة لغيره، وملاحظة الإعادة التي يراها المشارك، بلا سبب التدخّل
    const xp: any = await FL.participantFile(P, 'expert', { advisor: true, viewer: { email: 'coach@example.sa' } });
    const XL: any[] = xp.journey_ledger;
    assert(Array.isArray(XL) && XL.length === L.length, 'سجل المستشار كاملًا');
    assertEquals(XL[0].who, { name: 'الإدارة', role: null });
    assertEquals(XL[0].note, null);
    assertEquals(XL.find((e) => e.kind === 'req_returned').note, 'ناقص التوقيع');
    const xs = JSON.stringify(XL);
    assert(!xs.includes('@') && !xs.includes('نورة') && !xs.includes('خبرة سابقة') && !xs.includes('"by"'), 'لا بريد ولا اسم ولا سبب');
    // الخبير المسند (لا مستشار ولا يرى المبادرة): المراحل والمعالم وحدها، وكتاب القائد بلا ما راجعه غيره
    const asg: any = await FL.participantFile(P, 'expert', { advisor: false, viewer: { email: 'mentor@example.sa' } });
    assert(Array.isArray(asg.journey_ledger) && asg.journey_ledger.every((e: Row) => e.domain === 'stage' || e.domain === 'milestone'), 'المسند بلا أبواب المبادرة');
  } finally { un(); w.restore(); }
});

Deno.test('سجل الرحلة: معالم التسكين والراعي باستعلام موجّه لا يقصّه نشاط المشارك، وبريد الراعي لا يخرج', async () => {
  const w = world();
  const un = stubPublic({ admin_users: [{ email: 'admin@example.sa', name: 'نورة المدير', role_id: 'admin' }], admin_roles: [{ id: 'admin', name_ar: 'مدير البرنامج' }] });
  try {
    w.tables.audit_log.push({ id: 1, entity: 'participants', entity_id: P, action: 'placement.approve', actor_type: 'admin', actor: 'admin@example.sa', after: {}, created_at: '2026-10-02T08:00:00Z' });
    w.tables.audit_log.push({ id: 2, entity: 'capstones', entity_id: P, action: 'capstone.sponsor-decline', actor_type: 'system', actor: 'boss@org.sa', after: {}, created_at: '2026-10-03T08:00:00Z' });
    // نشاط المشارك نفسه بعدها يملأ الخط الزمني العام (150 صفًا)
    for (let i = 0; i < 160; i++) w.tables.audit_log.push({ id: 10 + i, entity: 'participants', entity_id: 'x', action: 'login', actor_type: 'participant', actor: P, after: {}, created_at: `2026-11-${String(1 + (i % 28)).padStart(2, '0')}T08:00:00Z` });
    const ad: any = await FL.participantFile(P, 'admin', { viewer: { email: ADMIN.email } });
    const L: any[] = ad.journey_ledger;
    assertEquals(L.find((e) => e.kind === 'placement')?.who, { name: 'نورة المدير', role: 'مدير البرنامج' });
    assert(L.some((e) => e.kind === 'sponsor-decline'), 'رفض الراعي حاضر');
    assert(!JSON.stringify(L).includes('@'), 'لا بريد');
  } finally { un(); w.restore(); }
});

Deno.test('المرحلة 5: الخبير يرى اسمه هو فيما فعله، وصفة غيره', async () => {
  const w = world();
  const un = stubPublic({ admin_users: [], admin_roles: [] });
  try {
    w.tables.experts = [{ id: U(700), email: 'coach@example.sa', full_name: 'خالد الخبير', roles: ['advisor'], status: 'active' }, { id: U(701), email: 'other@example.sa', full_name: 'سلمان', roles: ['mentor'], status: 'active' }];
    w.tables.participant_requirements.push({ participant_id: P, requirement_id: REQS[1].id, status: 'returned', note: 'أعد الرفع', reviewed_by: 'coach@example.sa', reviewed_at: '2026-12-01T08:00:00Z' });
    w.tables.participant_requirements.push({ participant_id: P, requirement_id: REQS[2].id, status: 'returned', note: 'ناقص', reviewed_by: 'other@example.sa', reviewed_at: '2026-12-03T08:00:00Z' });
    const xp: any = await FL.participantFile(P, 'expert', { advisor: true, viewer: { email: 'COACH@example.sa' } });
    const L: any[] = xp.journey_ledger;
    assertEquals(L.find((e) => e.at === '2026-12-01T08:00:00Z').who, { name: 'خالد الخبير', role: 'مستشار' });
    assertEquals(L.find((e) => e.at === '2026-12-03T08:00:00Z').who, { name: 'مرشد', role: null });
    const s = JSON.stringify(xp);
    assert(!s.includes('سلمان') && !s.includes('other@example.sa'), 'لا اسم الخبير الآخر ولا بريده');
  } finally { un(); w.restore(); }
});

Deno.test('المرحلة 5: xp.participant لمشارك ليس من مشاركيه يُرفض قبل أي ملف', async () => {
  const w = world();
  try {
    w.tables.experts = [{ id: U(700), email: 'coach@example.sa', full_name: 'خالد', roles: ['advisor'], status: 'active' }];
    w.tables.expert_requests = [];
    const e = { id: U(700), email: 'coach@example.sa', roles: ['advisor'], status: 'active' };
    let err: any = null;
    try { await FL.participant(e, { id: P }); } catch (x) { err = x; }
    assert(err && /ليس من مشاركيك|403/.test(String(err.message) + String(err.status)), `رُفض: ${err?.message}`);
  } finally { w.restore(); }
});
