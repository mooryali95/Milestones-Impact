// «الإشراف» في بوابة الخبير (S1 إلى S3): قراءة البند والتصرف والتذكير بنطاق القائمة نفسه، وكل قراءة مسجلة، وحد التذكير
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
const { installFake } = await import('./_fake_db.ts');
const SV = await import('./supervisor.ts');
const V: any = await import('./supervisor-view.js');
const { EXPERT_DAILY_AR, XP_SUP_AR } = await import('./labels.js');
const { CONFIG, mailsIdle } = await import('./core.ts');
const F3 = await import('./feedback360.ts');
const AD = await import('./advisor.ts');
const { resetFallbackCache } = await import('./fallback-advisor.ts');
const { resetSettingsCache } = await import('./settings.ts');

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const FB = id(0xfb), ADV = id(0xa1), OK = id(0xa2), P1 = id(1), P2 = id(2), DEMO = id(3), P4 = id(4);
const CARD = id(11), MODEL = id(12), DEMO_CARD = id(13), FRESH = id(14), DONE = id(15), CA = id(0xca), CB = id(0xcb), ORG = id(0xc0);
const ago = (d: number) => new Date(Date.now() - d * 864e5).toISOString();
const expert = (i: string, email: string, name: string) => ({ id: i, full_name: name, email, status: 'active', roles: ['advisor'] });
const fb = expert(FB, 'fb@example.test', 'المشرف'), adv = expert(ADV, 'a@example.test', 'محكّم متأخر'), ok = expert(OK, 'ok@example.test', 'محكّم في وقته');
const charter = { key: 'initiative-charter', title_ar: 'بطاقة المبادرة', kind: 'form', fields: [{ k: 'title', l: 'العنوان', t: 'text' }] };
const reading = { key: 'm2', title_ar: 'نموذج قراءة', kind: 'form', fields: [{ k: 'a', l: 'سؤال', t: 'text' }] };
const sub = (i: string, pid: string, m: any, at: string, extra = {}) => ({ id: i, participant_id: pid, model_id: m.key, status: 'submitted', submitted_at: at, answers: { title: 'مبادرة', a: 'جواب' }, learning_models: m, revision: 1, review_owner: null, return_count: 0, ...extra });
function world(): any {
  return {
    app_settings: [{ key: 'fallback_advisor', value: { expert_id: FB } }, { key: 'feedback360', value: { enabled: true } }], experts: [{ ...fb }, { ...adv }, { ...ok }],
    cohorts: [{ id: 'open', name: 'المفتوحة', is_default: true, status: 'running', advisor_expert_id: null, created_at: '2026-10-01' },
      { id: CA, name: 'دفعة أ', is_default: false, organization_id: ORG, status: 'running', advisor_expert_id: ADV, starts_on: '2026-11-01' },
      { id: CB, name: 'دفعة ب', is_default: false, organization_id: ORG, status: 'running', advisor_expert_id: OK, starts_on: '2026-11-01' }],
    participants: [{ id: P1, full_name: 'سالم', email: 'p1@example.test', is_demo: false }, { id: P2, full_name: 'نورة', email: 'p2@example.test', organization_id: ORG, organization_name: 'جهة أ', is_demo: false },
      { id: DEMO, full_name: 'تجريبي', is_demo: true }, { id: P4, full_name: 'هند', email: 'p4@example.test', organization_id: ORG, is_demo: false }],
    enrollments: [{ id: 'e1', participant_id: P2, cohort_id: CA, status: 'active', created_at: '2026-11-05' }, { id: 'e2', participant_id: P4, cohort_id: CB, status: 'active', created_at: '2026-11-05' }],
    cohort_groups: [], cohort_group_members: [],
    model_submissions: [sub(CARD, P2, charter, ago(9)), sub(MODEL, P2, reading, ago(20)), sub(DEMO_CARD, DEMO, charter, ago(9)), sub(FRESH, P4, charter, ago(0)), sub(DONE, P2, reading, ago(30), { status: 'reviewed' })],
    capstones: [], feedback_cycles: [], peer_requests: [], peer_answers: [], expert_requests: [], final_evaluations: [], audit_log: [], mail_queue: [], mail_log: [],
  };
}
// سجل التدقيق كما في الإنتاج: محفز audit_log_frozen يرفض كل تعديل وحذف. at: ما يجري في القاعدة لحظة الطلب (قرار متزامن)
const setup = (w = world(), at: (table: string, kind: string) => void = () => {}) => { const f: any = installFake(w, { fail: (table, op) => { at(table, op.kind); return table === 'audit_log' && ['update', 'delete'].includes(op.kind) ? { code: '42501', message: 'frozen' } : null; },
  embed: (table, row, all) => (table === 'model_submissions' ? { participants: all.participants.find((p) => p.id === row.participant_id) || null } : null) }); resetFallbackCache(); resetSettingsCache(); return f?.tables || w; };
const reads = (t: any) => t.audit_log.filter((a: any) => a.action === 'supervisor.view');
async function withMail(fn: (mail: any[]) => Promise<void>, fail = false) {
  const real = globalThis.fetch, saved = CONFIG.resendKey, mail: any[] = [];
  CONFIG.resendKey = 're_key';
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    if (String(url).includes('resend.com')) { if (fail) return new Response('{}', { status: 422 }); const b = JSON.parse(String(init?.body)); mail.push({ to: [b.to].flat()[0], subject: b.subject, html: b.html }); return new Response(JSON.stringify({ id: `re_${mail.length}` })); }
    return new Response('ok');
  }) as typeof fetch;
  try { await fn(mail); } finally { globalThis.fetch = real; CONFIG.resendKey = saved; }
}
const code = async (fn: () => Promise<unknown>) => { const e: any = await assertRejects(fn); return [e.status, e.code]; };

Deno.test('قراءة البند: ما في القائمة يُفتح بمحتواه، وكل فتح سطر في سجل التدقيق', async () => {
  const t = setup();
  const list: any = await SV.overview(fb);
  assertEquals(list.me, FB);
  assertEquals(Object.keys(list.people[0]).filter((k) => !['id', 'cohort_id', 'org_id', 'judge_id', 'judge_fallback'].includes(k)), [], 'بلا أسماء المشاركين');
  const r: any = await SV.overviewItem(fb, { kind: 'model_gate', id: CARD });
  assertEquals([r.item.participant, r.item.judge, r.mine, r.content.type], ['نورة', 'محكّم متأخر', false, 'submission']);
  assert(r.item.late > 0);
  assertEquals(r.content.submission.answers.title, 'مبادرة');
  assertEquals(reads(t).length, 1);
  assertEquals([reads(t)[0].actor, reads(t)[0].entity, reads(t)[0].entity_id, reads(t)[0].after.participant_id], ['expert:fb@example.test', 'model_submissions', CARD, P2]);
  await SV.overviewItem(fb, { kind: 'model_gate', id: CARD });
  assertEquals(reads(t).length, 2);
  assertEquals(JSON.stringify(r).includes('p2@example.test'), false, 'بلا بريد المشارك');
});

Deno.test('قراءة البند: خارج القائمة مرفوض بلا سطر قراءة (التجريبي، والمقرَّر، والنوع الآخر، والمجهول)', async () => {
  const t = setup();
  assertEquals(await code(() => SV.overviewItem(fb, { kind: 'model_gate', id: DEMO_CARD })), [403, 'out_of_scope']);
  assertEquals(await code(() => SV.overviewItem(fb, { kind: 'model', id: DONE })), [409, 'decided']);
  assertEquals(await code(() => SV.overviewItem(fb, { kind: 'model', id: CARD })), [409, 'decided']);
  assertEquals(await code(() => SV.overviewItem(fb, { kind: 'capstone', id: P2 })), [409, 'decided']);
  assertEquals(await code(() => SV.overviewItem(fb, { kind: 'model', id: id(99) })), [404, 'not_found']);
  for (const kind of ['toString', 'x', '']) assertEquals(await code(() => SV.overviewItem(fb, { kind, id: CARD })), [404, 'not_found']);
  assertEquals(reads(t).length, 0);
});

Deno.test('الخبير العادي: لا قراءة ولا تذكير، ولو كان البند لمشاركه', async () => {
  const t = setup();
  assertEquals(await code(() => SV.overviewItem(adv, { kind: 'model_gate', id: CARD })), [403, 'forbidden']);
  assertEquals(await code(() => SV.remindReviewer(adv, { expert_id: OK })), [403, 'forbidden']);
  assertEquals((await SV.overview(adv) as any).people, undefined);
  assertEquals(t.audit_log.length, 0);
});

Deno.test('تعذّر كتابة سطر القراءة يمنعها', async () => {
  setup();
  const { db } = await import('./core.ts');
  const from = (db as any).from;
  Object.assign(db as any, { from: (n: string) => (n === 'audit_log' ? { insert: () => Promise.resolve({ error: { message: 'down' } }) } : from(n)) });
  try { await assertRejects(() => SV.overviewItem(fb, { kind: 'model_gate', id: CARD })); } finally { Object.assign(db as any, { from }); }
});

Deno.test('كل نوع بمحتواه: 360 بلا بريد المقيّم، والتوجيه بنصه، والاستشارة بلا نصها، والختامي، وطلب التعديل', async () => {
  const w = world(), C = id(21), G = id(22), R = id(23);
  w.feedback_cycles = [{ id: C, participant_id: P2, status: 'approval', submitted_at: ago(1), created_at: ago(2) }];
  w.raters = [{ id: id(31), cycle_id: C, full_name: 'مقيّم', email: 'secret@example.test', relation: 'peer', verification_flags: [], status: 'nominated', created_at: ago(2) }];
  w.peer_requests = [{ id: G, participant_id: P2, text: 'كيف أبدأ؟', status: 'open', created_at: ago(1) }];
  w.expert_requests = [{ id: R, participant_id: P2, role: 'coach', status: 'unmatched', expert_id: null, note: 'شأن خاص', created_at: ago(1) }];
  w.final_evaluations = [{ id: id(41), participant_id: P2, status: 'pending', score: 80, decision: 'pass', submitted_at: ago(1), created_at: ago(1) }];
  setup(w);
  const kinds = ((await SV.overview(fb)) as any).items.map((x: any) => x.kind);
  for (const [kind, i, type] of [['f360', C, 'raters'], ['guidance', G, 'guidance'], ['consultation', R, 'consultation'], ['final', P2, 'final']]) {
    if (!kinds.includes(kind)) throw new Error(`القائمة بلا ${kind}: ${kinds}`);
    const r: any = await SV.overviewItem(fb, { kind, id: i });
    assertEquals(r.content.type, type);
    assert(!JSON.stringify(r).includes('secret@example.test'));
    assert(!JSON.stringify(r).includes('شأن خاص'));
  }
});

Deno.test('نموذج القراءة: يُعلَّم مقروءًا وحده، ولا يُعتمد ولا يُعاد', async () => {
  const t = setup();
  for (const decision of ['approve', 'return']) await assertRejects(() => SV.overviewAct(fb, { kind: 'model', id: MODEL, decision, note: 'ملاحظة كافية' }), Error, 'إجراء غير متاح لهذا البند');
  const row = t.model_submissions.find((s: any) => s.id === MODEL);
  assertEquals(row.status, 'submitted');
  const r: any = await SV.overviewAct(fb, { kind: 'model', id: MODEL, decision: 'read' });
  assert(r.success && r.read);
  assert(row.status === 'reviewed');
  assert(!row.feedback);
  assertEquals(t.audit_log.filter((a: any) => a.action === 'supervisor.model.read').length, 1);
  assertEquals(await code(() => SV.overviewAct(fb, { kind: 'model', id: MODEL, decision: 'read' })), [409, 'decided']);
  // البطاقة لا تُعلَّم مقروءة، ولا تُعتمد باسم نوع القراءة
  await assertRejects(() => SV.overviewAct(fb, { kind: 'model_gate', id: CARD, decision: 'read' }), Error, 'إجراء غير متاح لهذا البند');
  assertEquals(await code(() => SV.overviewAct(fb, { kind: 'model', id: CARD, decision: 'read' })), [409, 'decided']);
});

Deno.test('التصرف خارج النطاق مرفوض كقراءته', async () => {
  const t = setup();
  assertEquals(await code(() => SV.overviewAct(fb, { kind: 'model_gate', id: DEMO_CARD, decision: 'approve' })), [403, 'out_of_scope']);
  assertEquals(t.model_submissions.find((s: any) => s.id === DEMO_CARD).status, 'submitted');
});

Deno.test('«ذكّره»: لمن تجاوز المهلة، بقالب بريده اليومي، ومرة في اليوم أيًا كان، ومسجّل ووقته ظاهر', () => withMail(async (mail) => {
  const t = setup();
  const r: any = await SV.remindReviewer(fb, { expert_id: ADV });
  assert(r.success && r.reminded_at);
  assertEquals([mail.length, mail[0].to, mail[0].subject], [1, 'a@example.test', XP_SUP_AR.remindSubject(1)]);
  assert(mail[0].html.includes('نورة') && mail[0].html.includes(XP_SUP_AR.remindFootnote));
  const rows = () => t.audit_log.filter((a: any) => a.action === V.REMIND_ACTION);
  assertEquals([rows().length, rows()[0].entity_id, rows()[0].after.late], [1, ADV, 1]);
  assertEquals(await code(() => SV.remindReviewer(fb, { expert_id: ADV })), [429, 'limited']);
  assertEquals([mail.length, rows().length], [1, 1]);
  const j = ((await SV.overview(fb)) as any).judges.find((x: any) => x.id === ADV);
  assertEquals(!!j.reminded_at, true);
  assertEquals(V.remindOpen(j.reminded_at), false);
  // بعد النافذة يعود متاحًا
  rows()[0].created_at = ago(1.01);
  assert((await SV.remindReviewer(fb, { expert_id: ADV }) as any).success);
  assertEquals(mail.length, 2);
}));

Deno.test('«ذكّره»: من لا متأخر عنده، والمشرف نفسه، والمجهول: لا بريد ولا سطر', () => withMail(async (mail) => {
  const t = setup();
  assertEquals(await code(() => SV.remindReviewer(fb, { expert_id: OK })), [409, 'none']);
  assertEquals(await code(() => SV.remindReviewer(fb, { expert_id: FB })), [400, 'none']);
  assertEquals(await code(() => SV.remindReviewer(fb, { expert_id: 'x' })), [400, 'none']);
  assertEquals(await code(() => SV.remindReviewer(fb, { expert_id: id(77) })), [409, 'none']);
  assertEquals([mail.length, t.audit_log.filter((a: any) => a.action === V.REMIND_ACTION).length], [0, 0]);
}));

Deno.test('«ذكّره»: تعذّر الإرسال لا يُحسب تذكيرًا ولا يظهر، والسجل لا يُحذف منه، والإعادة متاحة فورًا', async () => {
  const t = setup();
  const err = console.error; console.error = () => {};
  try { await withMail(async () => { assertEquals(await code(() => SV.remindReviewer(fb, { expert_id: ADV })), [502, 'mail_failed']); }, true); } finally { console.error = err; }
  const of = (a: string) => t.audit_log.filter((x: any) => x.action === a);
  assertEquals([of(V.REMIND_ACTION).length, of(V.REMIND_FAILED_ACTION).length], [1, 1]);
  assertEquals([of(V.REMIND_FAILED_ACTION)[0].entity_id, of(V.REMIND_FAILED_ACTION)[0].after.claim], [ADV, of(V.REMIND_ACTION)[0].id]);
  assertEquals(((await SV.overview(fb)) as any).judges.find((x: any) => x.id === ADV).reminded_at, null);
  await withMail(async (mail) => {
    assert((await SV.remindReviewer(fb, { expert_id: ADV }) as any).success);
    assertEquals(mail.length, 1);
    assertEquals(await code(() => SV.remindReviewer(fb, { expert_id: ADV })), [429, 'limited']);
  });
  assert(((await SV.overview(fb)) as any).judges.find((x: any) => x.id === ADV).reminded_at);
});

Deno.test('«ذكّره»: طلبان متزامنان: يمضي الأسبق وحده ببريد واحد، ويُرفض الآخر وحده', () => withMail(async (mail) => {
  const t = setup();
  const r = await Promise.allSettled([SV.remindReviewer(fb, { expert_id: ADV }), SV.remindReviewer(fb, { expert_id: ADV })]);
  assertEquals(t.audit_log.filter((a: any) => a.action === V.REMIND_ACTION).length, 2, 'كلاهما بلغ الكتابة قبل أن يقرأ الآخر');
  assertEquals(r.map((x) => x.status).sort(), ['fulfilled', 'rejected']);
  assertEquals((r.find((x) => x.status === 'rejected') as any).reason.code, 'limited');
  assertEquals(mail.length, 1);
  assertEquals(await code(() => SV.remindReviewer(fb, { expert_id: ADV })), [429, 'limited']);
}));

Deno.test('«ذكّره»: متنه من نظرة المراجع نفسه: الختامي المنتظر له يُعدّ مرة كما في صندوقه، بلا استشارة معروضة على غيره', () => withMail(async (mail) => {
  const w = world();
  w.expert_requests = [{ id: id(61), participant_id: P2, role: 'coach', status: 'offered', expert_id: OK, created_at: ago(1) }];
  w.final_evaluations = [{ id: id(41), participant_id: P2, status: 'pending', score: 80, decision: 'pass', submitted_at: ago(1), created_at: ago(1) }];
  const t = setup(w);
  await SV.remindReviewer(fb, { expert_id: ADV });
  const own: any = await SV.overview(adv);
  assertEquals([own.blocking, own.reading, own.fyi], [2, 1, 0]);
  assert(mail[0].html.includes(EXPERT_DAILY_AR.header(2, 1, 0)));
  assert(!mail[0].html.includes(EXPERT_DAILY_AR.consultation));
  // وما عُرض عليه هو يُذكر
  t.audit_log.length = 0;
  t.expert_requests.push({ id: id(62), participant_id: P2, role: 'coach', status: 'offered', expert_id: ADV, created_at: ago(1) });
  await SV.remindReviewer(fb, { expert_id: ADV });
  assert(mail[1].html.includes(EXPERT_DAILY_AR.header(2, 1, 1)));
  // وما أعدّه هو لا ينتظره
  t.final_evaluations[0].submitted_by = adv.email;
  assertEquals(((await SV.overview(adv)) as any).blocking, 1);
}));

const CYC = id(21);
function f360World() {
  const w = world();
  w.feedback_cycles = [{ id: CYC, participant_id: P2, status: 'approval', submitted_at: ago(1), created_at: ago(2) }];
  w.raters = [{ id: id(31), cycle_id: CYC, full_name: 'مقيّم', email: 'rater@example.test', relation: 'peer', verification_flags: [], status: 'nominated', created_at: ago(2) }];
  return w;
}
Deno.test('360: قرار سبقه بين القراءة والكتابة يُرد 409 بلا دعوة ولا بريد ولا سجل', () => withMail(async (mail) => {
  for (const [other, who, body] of [['nominating', 'sup', { decision: 'approve' }], ['open', 'sup', { decision: 'return', note: 'ملاحظة كافية' }], ['nominating', 'adv', { decision: 'approve' }], ['open', 'adv', { decision: 'return', note: 'ملاحظة كافية' }]] as [string, string, any][]) {
    const w = f360World();
    const t = setup(w, (table, kind) => { if (table === 'feedback_cycles' && kind === 'update') w.feedback_cycles[0].status = other; });
    assertEquals(await code(() => who === 'sup' ? SV.overviewAct(fb, { kind: 'f360', id: CYC, ...body }) : F3.advisorDecide(adv, { cycle_id: CYC, ...body })), [409, 'decided']);
    assertEquals([t.feedback_cycles[0].status, t.raters[0].status, t.audit_log.length], [other, 'nominated', 0]);
  }
  assertEquals(mail.length, 0);
}));
Deno.test('360: اعتماد المشرف وإعادة المراجع معًا: يُحفظ واحد بأثره وحده', () => withMail(async (mail) => {
  const t = setup(f360World());
  const r = await Promise.allSettled([SV.overviewAct(fb, { kind: 'f360', id: CYC, decision: 'approve' }), F3.advisorDecide(adv, { cycle_id: CYC, decision: 'return', note: 'ملاحظة كافية' })]);
  assertEquals(r.map((x) => x.status).sort(), ['fulfilled', 'rejected']);
  const approved = r[0].status === 'fulfilled';
  assertEquals([t.feedback_cycles[0].status, t.raters[0].status], approved ? ['open', 'invited'] : ['nominating', 'nominated']);
  assertEquals(t.audit_log.filter((a: any) => /^f360\./.test(a.action)).map((a: any) => a.action), [approved ? 'f360.approve' : 'f360.return']);
  assertEquals(mail.map((m) => m.to), [approved ? 'rater@example.test' : 'p2@example.test']);
}));

Deno.test('البطاقة: قراران معًا لا يكتب أحدهما فوق الآخر، من المشرف أو من المراجع', () => withMail(async (mail) => {
  // المتأخر من أيهما: 409 قبل أي أثر
  for (const [who, decision, other] of [['sup', 'approve', 'returned'], ['sup', 'return', 'reviewed'], ['adv', 'approve', 'returned'], ['adv', 'return', 'reviewed']] as string[][]) {
    const w = world();
    const card = w.model_submissions[0];
    const t = setup(w, (table, kind) => { if (table === 'model_submissions' && kind === 'update') Object.assign(card, { status: other, feedback_ar: 'قرار سبق', reviewed_by: 'first@example.test' }); });
    const feedback = 'حدّد المؤشر';
    assertEquals(await code(() => who === 'sup' ? SV.overviewAct(fb, { kind: 'model_gate', id: CARD, decision, note: feedback, rating: 3 })
      : AD.review(adv, { id: CARD, status: decision === 'approve' ? 'reviewed' : 'returned', feedback, rating: 3 })), [409, 'decided']);
    assertEquals([card.status, card.feedback_ar, card.reviewed_by, t.audit_log.length], [other, 'قرار سبق', 'first@example.test', 0]);
  }
  // شاشة المراجع القديمة: بطاقة أعادها المشرف قبل ذلك
  const old = setup();
  old.model_submissions[0].status = 'returned';
  assertEquals(await code(() => AD.review(adv, { id: CARD, status: 'reviewed', rating: 3 })), [409, 'decided']);
  assertEquals(old.model_submissions[0].status, 'returned');
  await mailsIdle();
  assertEquals(mail.length, 0);
  const t = setup();
  const r = await Promise.allSettled([SV.overviewAct(fb, { kind: 'model_gate', id: CARD, decision: 'approve', rating: 3 }), AD.review(adv, { id: CARD, status: 'returned', feedback: 'حدّد المؤشر' })]);
  assertEquals(r.map((x) => x.status).sort(), ['fulfilled', 'rejected']);
  assertEquals(t.audit_log.filter((a: any) => a.action === 'submission.review').length, 1);
  assertEquals(t.model_submissions[0].status, r[0].status === 'fulfilled' ? 'reviewed' : 'returned');
  await mailsIdle();
  assertEquals(mail.length, 1);
}));

Deno.test('محكّم مستقل ليس مراجعه: لا تقييم غيره في أي نوع، ولا قرار منه', async () => {
  const secret = 'ملاحظة مراجع سابق';
  const w = world();
  const prior = { feedback_ar: secret, reviewed_at: ago(12), reviewed_by: 'a@example.test' };
  Object.assign(w.model_submissions[0], prior);
  Object.assign(w.model_submissions[1], prior, { learning_models: { ...reading, capstone_sort: 5 } });
  w.final_evaluations = [{ id: id(41), participant_id: P2, status: 'pending', score: 83, decision: 'pass', submitted_at: ago(1), created_at: ago(1) }];
  w.capstones = [{ id: P2, participant_id: P2, status: 'submitted', submitted_at: ago(1) }];
  w.audit_log = [CARD, MODEL, P2].map((x) => ({ id: crypto.randomUUID(), action: x === P2 ? 'final.return' : 'submission.review', entity_id: x, after: { status: 'returned' }, created_at: ago(12) }));
  Object.assign(w, { panel_assignments: [], capstone_second_opinions: [], capstone_assessments: [] });
  const t = setup(w);
  const items = [['model_gate', CARD], ['model', MODEL], ['final', P2]];
  // قبل المهمة: يصله ما سيُسقط، فالاختبار يفحص ما أُسقط فعلًا
  const before = await Promise.all(items.map(([kind, i]) => SV.overviewItem(fb, { kind, id: i }))) as any[];
  assertEquals(before.map((r) => [!!r.blind, r.history.length, r.item.actions.length > 0]), [[false, 1, true], [false, 1, true], [false, 1, false]]);
  assertEquals([before[0].content.submission.prev.note, before[2].content.score], [secret, 83]);
  assert('thread' in before[1].content.submission);
  t.panel_assignments.push({ id: id(71), participant_id: P2, version_id: id(72), expert_id: FB, status: 'assigned' });
  for (const [kind, i] of items) {
    const r: any = await SV.overviewItem(fb, { kind, id: i });
    assertEquals([r.success, r.blind, r.mine, r.history, r.item.actions], [true, true, false, [], []]);
    const text = JSON.stringify(r);
    for (const x of [secret, 'decision_ar', '"prev"', '"thread"']) assert(!text.includes(x), `${kind}: ${x}`);
    // الدرجة قيمةً مستقلة: أجزاء الثانية في وقت التسليم قد تحمل الرقمين نفسيهما
    assert(!/(?<![\w.])83(?!\w)/.test(text), `${kind}: 83`);
  }
  const act = (kind: string, i: string, decision: string) => code(() => SV.overviewAct(fb, { kind, id: i, decision, note: 'ملاحظة كافية', rating: 3 }));
  for (const [kind, i, decision] of [['capstone', P2, 'return'], ['model_gate', CARD, 'approve'], ['model_gate', CARD, 'return'], ['model', MODEL, 'read']]) assertEquals(await act(kind, i, decision), [403, 'independent']);
  assertEquals([t.capstones[0].status, t.model_submissions[0].status, t.model_submissions[1].status], ['submitted', 'submitted', 'submitted']);
  // انتهت مهمته: يعود كما كان
  t.panel_assignments.length = 0;
  assertEquals((await SV.overviewItem(fb, { kind: 'final', id: P2 }) as any).content.score, 83);
});

Deno.test('التصفية عند العميل تساوي تصفية الخادم، وما خرج بقرار يخرج من الأعداد', async () => {
  setup();
  const d: any = await SV.overview(fb);
  for (const f of [{}, { judge: ADV }, { kind: 'model' }, { cohort: CB }, { org: ORG }]) {
    const s: any = await SV.overview(fb, f), c = V.overviewRefine(d, f);
    assertEquals(c.items.map((x: any) => x.id), s.items.map((x: any) => x.id));
    assertEquals([c.blocking, c.blocking_late, c.reading, c.fyi, c.total], [s.blocking, s.blocking_late, s.reading, s.fyi, s.total]);
    assertEquals(c.judges.map((j: any) => [j.id, j.pending, j.late, j.oldest_days, j.participants]), s.judges.map((j: any) => [j.id, j.pending, j.late, j.oldest_days, j.participants]));
  }
  const after = V.overviewRefine(d, {}, new Set([`model_gate:${CARD}`]));
  assertEquals(after.blocking, d.blocking - 1);
});
