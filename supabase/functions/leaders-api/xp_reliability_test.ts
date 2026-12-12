// موثوقية بوابة الخبير (ملاحظات الخبير 11 و12 ديسمبر 2026): N1 قرار الوثيقة برد خفيف ومنع التكرار، N3 الحقول كما سُئل عنها
// المشارك، N11 عدّاد طلبات الأقران من القائمة المعروضة نفسها
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const V = await import('./advisor.ts');
const PT = await import('./participant.ts');
const PE = await import('./peer.ts');
const { pendingFor, peerQueueView, awaitingExpert } = await import('./peer.js');
const { sameDecision } = await import('./capstone.ts');
const { Fail } = await import('./core.ts');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const C = U(1), LEAD = U(10), OTHER = U(11), P1 = U(100);
const expert = (id: string) => ({ id, full_name: `خبير ${id.slice(-2)}`, email: `e${id.slice(-2)}@example.test`, status: 'active', roles: ['advisor'] });
const codeOf = async (q: Promise<unknown>) => { try { await q; return 'ok'; } catch (e) { return e instanceof Fail ? `${e.status}:${(e as any).code || ''}` : `throw:${(e as Error).message}`; } };

function world(extra: Record<string, Row[]> = {}) {
  const tables: Record<string, Row[]> = {
    cohorts: [{ id: C, name: 'الدفعة', status: 'running', is_default: false, organization_id: null, advisor_expert_id: LEAD, team_enabled: false, visibility: null }],
    participants: [{ id: P1, full_name: 'قائد', email: 'p1@example.test', organization_id: null, is_demo: false, is_test: false, status: 'active', work_scope: null }],
    enrollments: [{ participant_id: P1, cohort_id: C, status: 'active', created_at: '2026-10-01T00:00:00Z' }],
    experts: [expert(LEAD), expert(OTHER)],
    cohort_experts: [], cohort_groups: [], cohort_group_members: [],
    capstones: [{ participant_id: P1, status: 'submitted', revisions: 0, submitted_at: '2026-12-11T08:00:00Z', doc_options: {} }],
    capstone_versions: [], capstone_assessments: [], audit_log: [], app_settings: [], mail_queue: [], mail_events: [], organizations: [],
    participant_notifications: [], model_submissions: [], placements: [],
    programs: [{ id: U(7), is_default: true, name: 'البرنامج', final_eval: null }],
    ...extra,
  };
  const reads: Record<string, number> = {};
  installFake(tables, {
    embed: (t, r, all) => (t === 'cohort_group_members' ? { cohort_groups: all.cohort_groups.find((g) => g.id === r.group_id) || null } : null),
    fail: (t, op) => { if (op.kind === 'select') reads[t] = (reads[t] || 0) + 1; return null; },
  });
  return { tables, reads, ex: (id: string) => tables.experts.find((x) => x.id === id)! };
}

// ── N1 ──
Deno.test('N1: قرار الإعادة من بوابة الخبير يرد بحالته فور حفظه، بلا حمولة الإدارة', async () => {
  const w = world();
  const r: any = await V.capstoneReview(w.ex(LEAD), { participant_id: P1, decision: 'return', note: 'حسّن قسم المخاطر وأضف مؤشرات القياس' });
  assertEquals(r.success, true);
  assertEquals(r.status, 'returned');
  assert(r.reviewed_at, 'وقت القرار يعود مع الرد');
  // الرد الخفيف: لا وثيقة ولا مسار ولا تذكرة (adminGet لم يُبنَ)
  assertEquals(Object.keys(r).sort(), ['reviewed_at', 'status', 'success', 'warning']);
  assertEquals(w.tables.capstones[0].status, 'returned');
  assertEquals(w.tables.audit_log.filter((x) => x.action === 'capstone.return').length, 1);
});

Deno.test('N1: إعادة الإرسال نفسها «محفوظ من قبل» بلا سجل ولا تقييم ولا بريد ثانٍ، وقرار مختلف أو من غيره stale', async () => {
  const w = world();
  const body = { participant_id: P1, decision: 'return', note: 'حسّن قسم المخاطر وأضف مؤشرات القياس' };
  await V.capstoneReview(w.ex(LEAD), body);
  const audits = w.tables.audit_log.length, assess = w.tables.capstone_assessments.length, mails = w.tables.mail_queue.length;
  const again: any = await V.capstoneReview(w.ex(LEAD), body);
  assertEquals(again.success, true);
  assertEquals(again.already, true);
  assertEquals(again.status, 'returned');
  assertEquals(w.tables.audit_log.length, audits);
  assertEquals(w.tables.capstone_assessments.length, assess);
  assertEquals(w.tables.mail_queue.length, mails);
  // قرار مختلف على وثيقة حُسمت: stale (تُعرض الحالة القائمة) لا 409 بلا رمز
  assertEquals(await codeOf(V.capstoneReview(w.ex(LEAD), { participant_id: P1, decision: 'accept', scores: {} })), '409:stale');
});

Deno.test('N1: sameDecision يطابق القرار وصاحبه وحدهما', () => {
  const c = { status: 'returned', reviewed_by: 'E10@example.test' };
  assert(sameDecision(c, { decision: 'return' }, 'e10@example.test'));
  assert(sameDecision(c, { decision: 'request' }, 'e10@example.test'));
  assert(!sameDecision(c, { decision: 'accept' }, 'e10@example.test'));
  assert(!sameDecision(c, { decision: 'return' }, 'e11@example.test'));
  assert(sameDecision({ status: 'approved', reviewed_by: 'a@x.test' }, { decision: 'accept' }, 'a@x.test'));
  assert(!sameDecision({ status: 'submitted', reviewed_by: 'a@x.test' }, { decision: 'accept' }, 'a@x.test'));
  assert(!sameDecision(null, { decision: 'return' }, 'a@x.test'));
});

// السباق: الإرسال الأول ما زال يعمل حين تصل إعادته (مهلة العميل 30 ثانية). الإعادة تقرأ «مقدَّمة» ثم يسبقها الأول إلى الكتابة
// المشروطة: ردها «محفوظ من قبل» لا stale يوهم أن غيره قرر، ولا سجل ثانٍ. وإن سبقها قرار غيره فـstale كما كان
const raceWorld = (winner: string) => {
  const w = world();
  const { db } = (globalThis as any).__xpDb;
  const orig = db.from;
  let done = false;
  db.from = (t: string) => {
    const q = orig(t);
    if (t !== 'capstones' || done) return q;
    const up = q.update;
    q.update = (v: any) => { if (!done) { done = true; Object.assign(w.tables.capstones[0], { status: 'returned', reviewed_by: w.ex(winner).email, reviewed_at: '2026-12-12T09:00:00Z' }); } return up.call(q, v); };
    return q;
  };
  return { w, restore: () => { db.from = orig; } };
};
Deno.test('N1: إعادة وصلت والإرسال الأول ما زال يعمل: «محفوظ من قبل» لا stale، وقرار غيره في السباق stale', async () => {
  (globalThis as any).__xpDb = await import('./core.ts');
  const body = { participant_id: P1, decision: 'return', note: 'حسّن قسم المخاطر وأضف مؤشرات القياس' };
  const mine = raceWorld(LEAD);
  try {
    const r: any = await V.capstoneReview(mine.w.ex(LEAD), body);
    assertEquals([r.success, r.already, r.status], [true, true, 'returned']);
    assertEquals(mine.w.tables.audit_log.filter((x) => x.action === 'capstone.return').length, 0, 'الخاسر لا يسجّل شيئًا');
  } finally { mine.restore(); }
  const theirs = raceWorld(OTHER);
  try { assertEquals(await codeOf(V.capstoneReview(theirs.w.ex(LEAD), body)), '409:stale'); } finally { theirs.restore(); }
});

// ── N3 ──
const CHARTER = {
  key: 'initiative-charter', dimension: 'milestone',
  fields: [
    { key: 'title', label: 'العنوان', type: 'text', required: true },
    { key: 'constraints', label: 'القيود والافتراضات', type: 'textarea', required: true, min_level: 'intermediate' },
    { key: 'trade_off', label: 'ما يتنازل عنه صاحب القرار', type: 'textarea', required: true, min_level: 'advanced' },
    { key: 'deliverables', label: 'المخرجات', type: 'table', required: true, columns: ['المخرج', 'معيار القبول', 'الموعد'], columns_beginner: [0, 2] },
  ],
};
const placed = (level: string) => ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: P1, dimension, level, approved_at: '2026-10-02T00:00:00Z' }));

Deno.test('N3: حقول البطاقة كما سُئل عنها التأسيسي: لا قيود ولا تنازل، والمخرجات بأعمدته', async () => {
  world({ placements: placed('beginner') });
  const f = await PT.fieldsAsAsked(P1, CHARTER, { title: 'مبادرة', deliverables: [['تقرير', '', 'الأسبوع 3']] });
  assertEquals(f.map((x: any) => x.key), ['title', 'deliverables']);
  assertEquals(f.find((x: any) => x.key === 'deliverables').cols_view, [0, 2]);
});

Deno.test('N3: ما كتبه قبل رفع مستواه يبقى ظاهرًا غير مطلوب، والمتقدم يرى الحقول كلها', async () => {
  world({ placements: placed('beginner') });
  const kept = await PT.fieldsAsAsked(P1, CHARTER, { title: 'مبادرة', constraints: 'ميزانية محدودة' });
  const c = kept.find((x: any) => x.key === 'constraints');
  assert(c, 'المكتوب لا يُخفى');
  assertEquals(c.required, false);
  world({ placements: placed('advanced') });
  assertEquals((await PT.fieldsAsAsked(P1, CHARTER, {})).map((x: any) => x.key), ['title', 'constraints', 'trade_off', 'deliverables']);
});

Deno.test('N3: مسار غير معتمد أو قراءة متعذرة: الحقول الخام كما كانت (قراءة لا قرار)', async () => {
  world({ placements: [] });
  assertEquals((await PT.fieldsAsAsked(P1, CHARTER, {})).length, CHARTER.fields.length);
  assertEquals(await PT.fieldsAsAsked(P1, null, {}), []);
});

Deno.test('N3: xp.review-item يرد الحقول كما سُئل عنها المشارك', async () => {
  const S = U(300), M = U(301);
  const w = world({ placements: placed('beginner') });
  w.tables.learning_models = [{ id: M, ...CHARTER }];
  w.tables.model_submissions = [{ id: S, participant_id: P1, model_id: M, status: 'submitted', answers: { title: 'مبادرة' } }];
  installFake(w.tables, {
    embed: (t, r, all) => (t === 'model_submissions' ? { learning_models: all.learning_models.find((m) => m.id === r.model_id) || null, participants: all.participants.find((p) => p.id === r.participant_id) || null } : null),
  });
  const r: any = await V.reviewItem(w.ex(LEAD), { id: S });
  assertEquals(r.item.fields.map((x: any) => x.key), ['title', 'deliverables']);
});

// ── N11 ──
Deno.test('N11: طلب مؤكَّد بإجابة وفيه إجابتان تنتظران: العدّاد 2 والقائمة تعرضه، والمغلق صفر في كل مكان', () => {
  const answers = [{ status: 'confirmed' }, { status: 'pending' }, { status: 'pending' }, { status: 'hidden' }];
  assertEquals(pendingFor({ status: 'confirmed' }, answers), 2);
  assert(awaitingExpert({ status: 'confirmed' }, answers));
  assertEquals(pendingFor({ status: 'closed' }, answers), 0);
  const items = [
    { id: 'a', status: 'confirmed', pending: 2 },
    { id: 'b', status: 'confirmed', pending: 0 },
    { id: 'c', status: 'open', pending: 0 },
    { id: 'd', status: 'answered', pending: 1 },
    { id: 'e', status: 'closed', pending: 3 },
  ];
  const v = peerQueueView(items);
  assertEquals(v.shown.map((x) => x.id), ['a', 'c', 'd']);
  assertEquals(v.pending, 3);
  // لا عدّاد بلا قائمة: ما يعدّه العدّاد كله في المعروض
  assertEquals(peerQueueView([{ status: 'confirmed', pending: 0 }]).pending, 0);
});

Deno.test('N11: forParticipant لا يعدّ إجابات طلب مغلق في «بانتظار تأكيدك»', async () => {
  const R1 = U(400), R2 = U(401);
  world({
    peer_requests: [
      { id: R1, participant_id: P1, cohort_id: C, status: 'confirmed', text: 'طلب', created_at: '2026-12-01T00:00:00Z' },
      { id: R2, participant_id: P1, cohort_id: C, status: 'closed', text: 'مغلق', created_at: '2026-12-02T00:00:00Z' },
    ],
    peer_answers: [
      { id: U(410), request_id: R1, status: 'confirmed', text: 'أ', created_at: '2026-12-01T01:00:00Z' },
      { id: U(411), request_id: R1, status: 'pending', text: 'ب', created_at: '2026-12-01T02:00:00Z' },
      { id: U(412), request_id: R2, status: 'pending', text: 'ج', created_at: '2026-12-02T01:00:00Z' },
    ],
  });
  const r: any = await PE.forParticipant(P1, true);
  assertEquals(r.pending_answers.length, 1);
});
