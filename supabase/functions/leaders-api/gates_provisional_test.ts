// الفتح بمستوى مبدئي (level-proof.js، المرحلة أ2): بالموجّه الحقيقي على قاعدة في الذاكرة.
// المفتاح مطفأ: كل شيء كما كان حرفيًا (بانتظار الاعتماد، والبرنامج مغلق). ومفتوح: البرنامج يُفتح فور القياس بمستوى سقفه المتوسط،
// بلا بريد وبلا ادعاء اعتماد، والدفع متاح، وإعادة القياس لا تغلق الرحلة، ولا يُعتمد المبدئي من باب الاعتماد القديم
import './_test_env.ts';
import { installFake } from './_fake_db.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';

let handler: (req: Request) => Promise<Response> = () => Promise.reject(new Error('no handler'));
(Deno as any).serve = (h: any) => { handler = h; return { finished: Promise.resolve(), shutdown: () => Promise.resolve(), ref() {}, unref() {} }; };
const { db, hash } = await import('./core.ts');
await import('./index.ts');
const P = await import('./participant.ts');
const A = await import('./admin.ts');
const PAY = await import('./payments.ts');
const { completionTimes } = await import('./cohort-times.ts');
const { cohortMembers } = await import('./programs.ts');
const { confirmLevel } = await import('./level-proofs.ts');
const { resetSettingsCache } = await import('./settings.ts');
const { PROVISIONAL_HOLD_AR } = await import('./approval.js');
const { PROVISIONAL_STAGE_AR } = await import('./journey.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const DIMS = ['milestone', 'impact', 'leadership'];
const COHORT = U(880001), INST = U(880002);
const OWNER = { email: 'boss@example.sa', role: 'super_admin', method: 'passkey', owner: true } as any;
const DAY = 864e5;
let base = 0;

// قسم المعرفة والمهارة بسؤال لكل إطار، والممارسة بثلاث عبارات. الخيار k: 0 أدنى، 1 نصف، 2 تام
const QUESTIONS = DIMS.flatMap((dimension, d) => [
  ...['knowledge', 'skill'].map((tier, i) => ({ tier, i, kind: 'choice' })), ...[0, 1, 2].map((i) => ({ tier: 'behavior', i: i + 2, kind: 'likert' })),
].map(({ tier, i, kind }) => ({
  id: U(881000 + d * 10 + i), instrument_id: INST, dimension, code: `${dimension}-${i}`, tier, kind, text_ar: 'سؤال', active: true, sort: i, form: null, retro: false,
  options: [{ label: 'أ', score: 0 }, { label: 'ب', score: kind === 'likert' ? 2 : 0.65 }, { label: 'ج', score: kind === 'likert' ? 4 : 1 }],
})));

async function world(mode: 'approval' | 'provisional' | null) {
  base += 10;
  const pid = U(870000 + base), token = `token-${pid}-0123456789`;
  const now = Date.now();
  const stage = (key: string, sort: number, title_ar: string, rules: Row = {}) => ({ id: U(882000 + sort), program_id: 'prog', key, sort, title_ar, active: true, rules });
  const req = (n: number, stage_key: string, code: string, kind = 'auto', extra: Row = {}) => ({
    id: U(883000 + n), program_id: 'prog', stage_key, code, kind, dimension: null, level: null, sort: n, required: true, active: true, title_ar: code, config: {}, ...extra });
  const tables: Record<string, Row[]> = {
    payment_settings: [{ id: true, enabled: false, currency: 'USD', assessment_cents: 100, program_cents: 9900, program_product: 'prod_x', assessment_product: 'prod_y' }],
    participants: [{
      id: pid, full_name: 'سارة الأحمد', email: `p${base}@example.sa`, organization_id: null, organization_name: null, is_demo: false, is_test: false, status: 'profiled', merged_into: null,
      email_verified_at: '2026-10-01T08:00:00Z', profile_completed_at: '2026-10-01T08:00:00Z', created_at: '2026-10-01T08:00:00Z', consented_at: '2026-10-01T08:00:00Z', consent_version: null,
    }],
    auth_sessions: [{ id: `s-${base}`, participant_id: pid, token_hash: await hash(token), method: 'email_code', revoked_at: null, created_at: new Date(now - 36e5).toISOString(), expires_at: new Date(now + DAY).toISOString() }],
    placements: [], entitlements: [], sponsor_requests: [], audit_log: [], participant_notifications: [], mail_queue: [], organizations: [], level_proofs: [], payments: [],
    programs: [{ id: 'prog', is_default: true, name: 'البرنامج', katon_points: null, final_eval: null }],
    cohorts: [{ id: COHORT, name: 'دفعة عامة', is_default: false, organization_id: null, status: 'running', program_id: 'prog', supervision: 'peers_expert', starts_on: '2026-11-01', advisor_expert_id: null }],
    enrollments: [{ participant_id: pid, cohort_id: COHORT, status: 'active', created_at: '2026-10-06T08:00:00Z' }],
    journey_stages: [
      stage('assessment', 1, 'القياس'), stage('approval', 2, 'اعتماد المستوى'), stage('s1', 3, 'السبرنت الأول', { sprint: {} }),
      stage('s2', 4, 'سبرنت المتوسط', { sprint: { for: ['M2I2L2'] } }), stage('s3', 5, 'سبرنت المتقدم', { sprint: { for: ['M3I3L3'] } }),
    ],
    stage_requirements: [
      req(1, 'assessment', 'A-DONE'), req(2, 'approval', 'AP-OK'), req(3, 's1', 'S1-A', 'manual'), req(4, 's2', 'S2-A', 'manual'), req(5, 's3', 'S3-A', 'manual'),
    ],
    instruments: [{ id: INST, key: 'baseline', kind: 'baseline', active: true, title_ar: 'القياس', est_minutes: 35 }],
    questions: QUESTIONS, assessments: [], assessment_answers: [], assessment_results: [], placement_model: [],
    tracks: [], participant_requirements: [], participant_stage_overrides: [], participant_track_history: [], model_submissions: [],
    app_settings: [{ key: 'features', value: { hall: true, katon: true, tools: true } }, ...(mode ? [{ key: 'level_opening', value: { mode } }] : [])],
  };
  const fake = installFake(tables, {
    embed: (table, r, t) => {
      if (table === 'assessments') return { instruments: t.instruments.find((i) => i.id === r.instrument_id) || null };
      if (table === 'participants') return { placements: t.placements.filter((x) => x.participant_id === r.id) };
      if (table === 'placements') return { participants: t.participants.find((x) => x.id === r.participant_id) || null };
      return null;
    },
  });
  // المفتاح الأساسي للجدولين كما في القاعدة: upsert بلا onConflict يحدّث الصف نفسه
  const from = (db as any).from;
  const PK: Record<string, string> = { placements: 'participant_id,dimension', assessment_results: 'assessment_id,dimension' };
  (db as any).from = (t: string) => { const q = from(t); (q as any).overlaps = () => q; if (PK[t]) { const up = q.upsert; q.upsert = (v: any, o?: any) => up(v, o || { onConflict: PK[t] }); } return q; };
  resetSettingsCache();
  const call = async (action: string, body: Row = {}) => {
    const res = await handler(new Request('http://leaders.test/', {
      method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://leaders.test' }, body: JSON.stringify({ action, token, ...body }),
    }));
    return { status: res.status, ...(await res.json()) } as Row;
  };
  let n = 0;
  /** يسلّم قياسًا بالخيار نفسه في كل الأسئلة: 2 متقدم في الأطر كلها، 1 متوسط، 0 تأسيسي */
  const submit = async (k: number, action = true) => {
    const id = U(884000 + base * 10 + n++);
    tables.assessments.push({ id, participant_id: pid, instrument_id: INST, status: 'in_progress', form: null, started_at: new Date(Date.now() - 36e5 + n).toISOString() });
    for (const q of QUESTIONS) tables.assessment_answers.push({ assessment_id: id, question_id: q.id, value: { k }, answered_at: new Date().toISOString() });
    return action ? { id, ...await call('assessment.submit', { assessment_id: id }) } as Row : { id } as Row;
  };
  return {
    pid, tables, call, submit, fake, p: () => tables.participants[0],
    stageOf: (me: Row, key: string) => me.journey.find((s: Row) => s.key === key),
    mails: () => [...tables.participant_notifications, ...tables.mail_queue, ...tables.audit_log.filter((x) => String(x.action).startsWith('mail.'))],
    levels: () => Object.fromEntries(tables.placements.map((x) => [x.dimension, x.level])),
    restore: () => { fake.restore(); resetSettingsCache(); },
  };
}
type W = Awaited<ReturnType<typeof world>>;
async function using(mode: 'approval' | 'provisional' | null, fn: (w: W) => Promise<void>) { const w = await world(mode); try { await fn(w); } finally { w.restore(); } }
const all = (v: string) => Object.fromEntries(DIMS.map((d) => [d, v]));

for (const mode of [null, 'approval'] as const) {
  Deno.test(`المفتاح ${mode ? 'على الاعتماد' : 'بلا صف'}: كما كان. بانتظار الاعتماد بمستوى القياس كما هو، والبرنامج مغلق`, () => using(mode, async (w) => {
    const r = await w.submit(2);
    assertEquals([r.status, r.success], [200, true]);
    assertEquals(w.p().status, 'pending_approval');
    assertEquals(w.levels(), all('advanced'));
    for (const x of w.tables.placements) assertEquals([x.source, x.approved_at, x.approved_by], ['assessment', null, null]);
    assertEquals(r.profile.approved, false);
    assertEquals([r.profile.opened, r.profile.provisional], [false, false]);
    assertEquals([w.stageOf(r, 'approval').status, w.stageOf(r, 'approval').title_ar], ['active', 'اعتماد المستوى']);
    assertEquals(w.stageOf(r, 's1').status, 'locked');
    const gate = await w.call('peer.list');
    assertEquals([gate.status, gate.code, gate.message], [403, 'locked', 'يُفتح هذا بعد اعتماد مسارك']);
    w.tables.payment_settings[0].enabled = true;
    w.tables.entitlements.push({ participant_id: w.pid, item: 'assessment', source: 'paid', revoked_at: null });
    const pay = await w.call('pay.checkout', { item: 'program' });
    assertEquals([pay.status, pay.code], [409, 'pay_wait_approval']);
    assertEquals(w.tables.level_proofs.length, 0);
    assert(!w.tables.audit_log.some((x) => x.action === 'placement.open'));
    // والاعتماد من ملفه كما كان: يفتح البرنامج ويصل بريده
    await A.approve(OWNER, { participant_id: w.pid });
    assertEquals([w.p().status, w.tables.placements.every((x) => x.approved_at)], ['placed', true]);
    const me = await w.call('me');
    assertEquals([me.profile.approved, me.profile.opened, me.profile.provisional], [true, true, false]);
    assertEquals([w.stageOf(me, 'approval').status, w.stageOf(me, 'approval').title_ar], ['done', 'اعتماد المستوى']);
  }));
  Deno.test(`المفتاح ${mode ? 'على الاعتماد' : 'بلا صف'}: إعادة القياس قبل الاعتماد تحذف المستوى وتعيده إلى القياس كما كانت`, () => using(mode, async (w) => {
    await w.submit(1);
    const out = await A.resetAssessment(OWNER, { participant_ids: [w.pid] });
    assertEquals([out.done, out.skipped], [1, 0]);
    assertEquals([w.p().status, w.tables.placements.length], ['profiled', 0]);
    const me = await w.call('me');
    assertEquals([me.profile, 'retake' in me, w.stageOf(me, 'assessment').status], [null, false, 'active']);
  }));
}

Deno.test('المفتاح على المبدئي: البرنامج يُفتح فور القياس، والمتقدم يبدأ متوسطًا، بلا بريد ولا اعتماد', () => using('provisional', async (w) => {
  const r = await w.submit(2);
  assertEquals([r.status, r.success], [200, true]);
  assertEquals(w.p().status, 'placed');
  assertEquals(w.levels(), all('intermediate'));
  for (const x of w.tables.placements) { assertEquals([x.source, x.approved_at, x.assessment_id], ['provisional', null, r.id]); assert(x.decided_at); }
  // مستوى القياس الحقيقي يبقى في نتائجه وفي صف الإثبات، ولا يصل المشارك
  assertEquals(w.tables.assessment_results.map((x) => x.level), ['advanced', 'advanced', 'advanced']);
  assertEquals(w.tables.level_proofs.map((x) => [x.exam_level, x.status]), DIMS.map(() => ['advanced', 'open']));
  assert(!/advanced|احترافي/.test(JSON.stringify(r.profile)), JSON.stringify(r.profile));
  assertEquals([r.profile.approved, r.profile.opened, r.profile.provisional], [false, true, true]);
  // المرحلة منجزة بعنوان محايد وبتاريخ الفتح، والسبرنت الأول مفتوح، وسبرنتات مساره المبدئي وحدها
  const st = w.stageOf(r, 'approval'), item = st.items.find((i: Row) => i.code === 'AP-OK');
  assertEquals([st.status, st.title_ar, item.status, item.title_ar], ['done', PROVISIONAL_STAGE_AR, 'done', PROVISIONAL_STAGE_AR]);
  assertEquals(item.completed_at, new Date(w.tables.placements[0].decided_at).toISOString());
  assertEquals(w.stageOf(r, 's1').status, 'active');
  assertEquals([!!w.stageOf(r, 's2'), !!w.stageOf(r, 's3')], [true, false]);
  assertEquals((await w.call('peer.list')).status, 200);
  assertEquals(w.mails(), []);
  const log = w.tables.audit_log.map((x) => x.action);
  assertEquals([log.includes('placement.open'), log.includes('placement.approve')], [true, false]);
  // عضو في قاعة دفعته لأنها فُتحت له، ولا يُعد معتمدًا
  const [m] = await cohortMembers(w.tables.cohorts[0]) as Row[];
  assertEquals([m.opened, m.approved], [true, false]);
}));

Deno.test('المبدئي بمستوى أدنى من السقف يبقى كما قيس', () => using('provisional', async (w) => {
  await w.submit(0);
  assertEquals(w.levels(), all('beginner'));
  assertEquals(w.p().status, 'placed');
}));

Deno.test('حالة من أنهى أو بدأ تبقى، والمنسحب والموقوف لا يعودان بقياس', async () => {
  for (const [from, to] of [['enrolled', 'enrolled'], ['completed', 'completed'], ['withdrawn', 'withdrawn'], ['suspended', 'suspended'], ['pending_approval', 'placed']]) {
    await using('provisional', async (w) => {
      w.p().status = from;
      const { id } = await w.submit(1, false);
      await P.assessmentSubmit({ ...w.p() }, { assessment_id: id });
      assertEquals([from, w.p().status], [from, to]);
    });
  }
});

Deno.test('حساب العرض يُعتمد فورًا كما كان ولو كان المفتاح على المبدئي', () => using('provisional', async (w) => {
  Object.assign(w.p(), { is_demo: true, email: 'x@demo.milestone-impact.org' });
  const { id } = await w.submit(2, false);
  await P.assessmentSubmit({ ...w.p() }, { assessment_id: id });
  assertEquals([w.p().status, w.levels()], ['placed', all('advanced')]);
  assert(w.tables.placements.every((x) => x.approved_at && x.source === 'assessment'));
  assertEquals(w.tables.level_proofs.length, 0);
}));

Deno.test('المستقل يدفع البرنامج فور مستواه المبدئي، وتذكيره لا يقول إن مساره اعتُمد', () => using('provisional', async (w) => {
  w.tables.payment_settings[0].enabled = true;
  w.tables.entitlements.push({ participant_id: w.pid, item: 'assessment', source: 'paid', revoked_at: null });
  await w.submit(1);
  Deno.env.set('CREEM_API_KEY', 'creem_test_x');
  const real = globalThis.fetch;
  globalThis.fetch = ((u: any) => String(u).includes('/v1/checkouts')
    ? Promise.resolve(new Response(JSON.stringify({ id: 'ch_1', checkout_url: 'https://pay.test/1' }), { status: 200 })) : Promise.resolve(new Response('{}', { status: 200 }))) as typeof fetch;
  try {
    const r = await w.call('pay.checkout', { item: 'program' });
    assertEquals([r.status, r.success, r.url], [200, true, 'https://pay.test/1']);
    // بعد ثلاثة أيام من الفتح: التذكير يخرج بتاريخ الفتح وبنص محايد
    await PAY.payReminders(Date.now() + 3 * DAY + 6e4).catch(() => {});
    const mail = w.mails().map((x) => JSON.stringify(x)).join('\n');
    assert(mail.includes('رحلتك بانتظارك'), mail);
    assert(!/اعتُمد|المعتمد/.test(mail), mail);
  } finally { globalThis.fetch = real; Deno.env.delete('CREEM_API_KEY'); }
}));

Deno.test('إعادة القياس لا تغلق الرحلة: المستوى والحالة والدخول تبقى، والقياس الجديد يحدّث المستوى المبدئي وتاريخ الفتح ثابت', () => using('provisional', async (w) => {
  const first = await w.submit(2);
  const opened = '2026-12-01T08:00:00.000Z';
  for (const x of w.tables.placements) x.decided_at = opened;
  // بدأ سبرنت مساره
  w.tables.participant_requirements.push({ participant_id: w.pid, requirement_id: U(883004), status: 'done', completed_at: '2026-12-10T08:00:00Z' });
  const out = await A.resetAssessment(OWNER, { participant_ids: [w.pid] });
  assertEquals([out.done, out.skipped], [1, 0]);
  assertEquals(w.tables.assessments.find((a) => a.id === first.id)!.status, 'void');
  assertEquals([w.p().status, w.levels()], ['placed', all('intermediate')]);
  const me = await w.call('me');
  assertEquals([me.profile.opened, me.profile.provisional, w.stageOf(me, 'assessment').status, w.stageOf(me, 's1').status], [true, true, 'done', 'active']);
  assert(me.retake?.text.includes('رحلتك مفتوحة') && !me.retake.text.includes('اعتماد مسارك'), me.retake?.text);
  assertEquals((await w.call('peer.list')).status, 200);
  // المفتاح أُعيد إلى الاعتماد: من بدأ مبدئيًا يكمل مبدئيًا
  w.tables.app_settings.find((x) => x.key === 'level_opening')!.value = { mode: 'approval' };
  const again = await w.submit(0);
  assertEquals([again.status, w.p().status, w.levels()], [200, 'placed', all('beginner')]);
  assert(w.tables.placements.every((x) => x.source === 'provisional' && x.decided_at === opened && x.assessment_id === again.id));
  assertEquals(w.tables.level_proofs.map((x) => x.exam_level), DIMS.map(() => 'beginner'));
  // مستواه نزل، والسبرنت الذي بدأه باقٍ في رحلته
  assert(w.stageOf(again, 's2'), 'begun sprint kept');
  assertEquals('retake' in again, false);
}));

Deno.test('المبدئي لا يُعتمد من ملفه ولا جماعيًا: 409 provisional، ولا يتغير شيء', () => using('provisional', async (w) => {
  await w.submit(1);
  const before = structuredClone(w.tables.placements);
  const e: any = await assertRejects(() => A.approve(OWNER, { participant_id: w.pid }));
  assertEquals([e.status, e.code, e.message], [409, 'provisional', PROVISIONAL_HOLD_AR]);
  const bulk: any = await A.approveBulk(OWNER, { participant_ids: [w.pid], dry_run: true });
  assertEquals([bulk.ready.length, bulk.held[0].holds.map((h: Row) => h.key)], [0, ['provisional']]);
  const set: any = await A.approveBulk(OWNER, { participant_ids: [w.pid], mode: 'set', levels: { milestone: 'advanced' }, reason: 'سبب مكتوب كافٍ للتجربة', dry_run: true });
  assertEquals([set.ready.length, set.held[0].holds.map((h: Row) => h.key)], [0, ['provisional']]);
  assertEquals(w.tables.placements, before);
}));

Deno.test('البوابة لا تحفظ المبدئي في العامل: سحب مستواه يغلق البرنامج في الطلب التالي', () => using('provisional', async (w) => {
  await w.submit(1);
  assertEquals((await w.call('peer.list')).status, 200);
  w.tables.placements.length = 0;
  const r = await w.call('peer.list');
  assertEquals([r.status, r.code], [403, 'locked']);
}));

Deno.test('تاريخ البدء (since) من الفتح ولا يتحرك بإثبات المستوى', () => using('provisional', async (w) => {
  await w.submit(1);
  const opened = '2026-12-01T08:00:00.000Z';
  for (const x of w.tables.placements) x.decided_at = opened;
  w.tables.audit_log.find((x) => x.action === 'placement.open')!.created_at = opened;
  assertEquals((await P.approvedState(w.p())).since, opened);
  for (const d of DIMS) await confirmLevel(w.p(), d, d === 'impact' ? 'advanced' : 'intermediate', { type: 'expert', email: 'x@example.sa' });
  assert(w.tables.placements.every((x) => x.approved_at && x.approved_at > opened));
  assertEquals((await P.approvedState(w.p())).since, opened);
  const me = await w.call('me');
  assertEquals([me.profile.approved, me.profile.provisional, w.stageOf(me, 'approval').title_ar], [true, false, 'اعتماد المستوى']);
  const t = await completionTimes([w.pid], { [w.pid]: { approvedAt: '2026-12-20T08:00:00Z', openedAt: opened } });
  assertEquals(t[w.pid].auto['AP-OK'], opened);
}));

Deno.test('ثبت مستواه وطلب إعادة قياسه قائم: رحلته تبقى مفتوحة والطلب ظاهر، والتسليم لا يغيّر المثبت', () => using('provisional', async (w) => {
  await w.submit(1);
  await A.resetAssessment(OWNER, { participant_id: w.pid });
  for (const d of DIMS) await confirmLevel(w.p() as any, d, 'intermediate', { type: 'expert', email: 'mona@x.sa' }, { exam: 'intermediate' });
  for (const r of w.tables.level_proofs) Object.assign(r, { status: 'confirmed', final_level: 'intermediate' });
  const me = await w.call('me');
  assertEquals([w.p().status, me.profile.approved, me.profile.opened], ['placed', true, true]);
  assertEquals([w.stageOf(me, 'assessment').status, w.stageOf(me, 's1').status], ['done', 'active']);
  assert(me.retake?.title);
  await w.submit(2);
  assertEquals([w.levels(), w.p().status], [all('intermediate'), 'placed']);
}));
Deno.test('إعادة قياس من رحلته مفتوحة تلغي المبدئي وحده: بعديُّه يبقى', () => using('provisional', async (w) => {
  await w.submit(1);
  w.tables.instruments.push({ id: U(880009), key: 'post', kind: 'post', active: true, title_ar: 'البعدي' });
  w.tables.assessments.push({ id: U(880010), participant_id: w.pid, instrument_id: U(880009), status: 'submitted', submitted_at: new Date().toISOString(), started_at: new Date().toISOString() });
  await A.resetAssessment(OWNER, { participant_id: w.pid });
  assertEquals(w.tables.assessments.map((x) => x.status), ['void', 'submitted']);
}));
Deno.test('ما ثبّته قارئ أثناء التسليم لا يكتب فوقه القياس الجديد', () => using('provisional', async (w) => {
  await w.submit(1);
  await A.resetAssessment(OWNER, { participant_id: w.pid });
  await confirmLevel(w.p() as any, 'impact', 'beginner', { type: 'expert', email: 'mona@x.sa' }, { exam: 'intermediate' });
  await w.submit(1);
  const impact = w.tables.placements.find((x) => x.dimension === 'impact')!;
  assertEquals([impact.level, impact.approved_by], ['beginner', 'mona@x.sa']);
}));
Deno.test('المدير يعدّل إطارًا ثبت من عمله: صف إثباته يتبع المستوى الجديد', () => using('provisional', async (w) => {
  await w.submit(1);
  for (const d of DIMS) await confirmLevel(w.p() as any, d, 'intermediate', { type: 'expert', email: 'mona@x.sa' }, { exam: 'intermediate' });
  for (const r of w.tables.level_proofs) Object.assign(r, { status: 'confirmed', final_level: 'intermediate' });
  await A.approve(OWNER, { participant_id: w.pid, levels: { impact: 'advanced' }, notes: { impact: 'قرار اللجنة بعد مراجعة عمله كاملًا' } });
  const by = Object.fromEntries(w.tables.level_proofs.map((r) => [r.dimension, [r.final_level, r.decided_by ?? null]]));
  assertEquals([by.impact, by.milestone[0]], [['advanced', OWNER.email], 'intermediate']);
}));

// القياس البعدي الرجعي: «الآن» و«قبل البرنامج» على العبارات نفسها. من قدّر الاثنين ثم بدّل «الآن» إلى «لا ينطبق»
// كان تقديره القديم يبقى محفوظًا لا يراه، ويدخل نسبة «قبل» وحدها فيغيّر فرق ممارسته
const NA_AT = 5;
const RETRO = [0, 1, 2, 3, 4].map((i) => ({
  id: U(885000 + i), instrument_id: U(885900), dimension: 'milestone', code: `retro-${i}`, tier: 'behavior', kind: 'likert', text_ar: `عبارة ${i}`, active: true, sort: i, form: null,
  retro: true, anchor_code: null, min_level: null, options: [0, 1, 2, 3, 4, -1].map((score) => ({ label: `خيار ${score}`, score })),
}));
async function posting(fn: (w: W, id: string, value: (i: number) => any) => Promise<void>) {
  await using('provisional', async (w) => {
    await w.submit(1);
    w.tables.questions = [...w.tables.questions, ...RETRO];
    w.tables.instruments.push({ id: U(885900), key: 'post', kind: 'post', active: true, title_ar: 'البعدي', version: 1 });
    const id = U(885950);
    w.tables.assessments.push({ id, participant_id: w.pid, instrument_id: U(885900), status: 'in_progress', form: null, post_form: 'full', started_at: new Date().toISOString() });
    // مفتاح الجدول الأساسي كما في القاعدة: إعادة الإجابة تحل محل سابقتها
    const from = (db as any).from;
    (db as any).from = (t: string) => { const q = from(t); if (t === 'assessment_answers') { const up = q.upsert; q.upsert = (v: any) => up(v, { onConflict: 'assessment_id,question_id' }); } return q; };
    await fn(w, id, (i) => w.tables.assessment_answers.find((x) => x.assessment_id === id && x.question_id === RETRO[i].id)?.value);
  });
}
const row = (w: W, id: string) => w.tables.assessment_results.find((x) => x.assessment_id === id && x.dimension === 'milestone')!;

Deno.test('البعدي: «لا ينطبق» في الآن يمحو «قبل» المحفوظ، فتُحسب الجهتان على العبارات نفسها', () => posting(async (w, id, value) => {
  const say = (i: number, k: number, before: number | null) => P.assessmentAnswer(w.p(), { assessment_id: id, question_id: RETRO[i].id, k, before });
  for (const i of [0, 1, 2, 3]) await say(i, 2, 1);
  await say(4, 3, 4);
  assertEquals(value(4), { k: 3, before: 4 });
  await say(4, NA_AT, 4);
  assertEquals(value(4), { k: NA_AT, before: null });
  await P.assessmentSubmit({ ...w.p() }, { assessment_id: id });
  assertEquals([row(w, id).behavior_pct, row(w, id).behavior_before_pct], [50, 25]);
}));

Deno.test('البعدي: إجابة حُفظت قبل الإصلاح لا تدخل الحساب عند الإرسال', () => posting(async (w, id) => {
  RETRO.forEach((q, i) => w.tables.assessment_answers.push({ assessment_id: id, question_id: q.id, value: i === 4 ? { k: NA_AT, before: 4 } : { k: 2, before: 1 } }));
  await P.assessmentSubmit({ ...w.p() }, { assessment_id: id });
  assertEquals([row(w, id).behavior_pct, row(w, id).behavior_before_pct], [50, 25]);
}));

Deno.test('البعدي: «لا ينطبق» في «قبل» ليس تقديرًا: لا يُرفض ولا يُحفظ، ويُطلب قبل الإرسال', () => posting(async (w, id, value) => {
  for (const i of [0, 1, 2, 3, 4]) await P.assessmentAnswer(w.p(), { assessment_id: id, question_id: RETRO[i].id, k: 2, before: i ? 1 : NA_AT });
  assertEquals(value(0), { k: 2, before: null });
  const err: any = await assertRejects(() => P.assessmentSubmit({ ...w.p() }, { assessment_id: id }));
  assertEquals([err.code, err.message], ['incomplete', 'بقي تقدير "قبل البرنامج" في 1 من العبارات']);
}));
