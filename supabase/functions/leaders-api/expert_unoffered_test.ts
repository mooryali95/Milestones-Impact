// المرحلة ج1: طلب الاستشارة «المفتوح» بلا عرض لا يبقى عالقًا. كان يُحفظ ثم يتعذر عرضه (قراءة أو كتابة أو سجل) فيبقى مفتوحًا
// بلا عرض: مرور الساعة يقرأ المعروض المنتهي وحده، والصندوق لا بند له، وطلب المشارك من جديد يُرفض بـ«لديك طلب قائم».
// هنا: المرور يكمل العرض بالمسار نفسه، والصندوق يُظهر ما بقي يتعذر، والمشارك لا يرى خطأً ولا يُرفض طلبه المفتوح
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake, withNet } from './_fake_db.ts';
import { CONFIG } from './core.ts';
import { OPEN_REOFFER_MINUTES, OPEN_UNOFFERED_HOURS } from './logic.js';

const E = await import('./experts.ts');
const A = await import('./admin.ts');
const P = '11111111-1111-4111-8111-111111111111';
const R = '22222222-2222-4222-8222-222222222222';
const X = ['a', 'b', 'c'].map((c) => `${c.repeat(8)}-${c.repeat(4)}-4${c.repeat(3)}-8${c.repeat(3)}-${c.repeat(12)}`);
const ago = (min: number) => new Date(Date.now() - min * 6e4).toISOString();
const expert = (id: string, roles = ['coach']) => ({ id, full_name: `خبير ${id[0]}`, email: `${id[0]}@x.sa`, status: 'active', roles, dimensions: ['milestone'], levels: [], weekly_hours: null });
const me = { id: P, full_name: 'أمادو', email: 'p@x.sa' };
const open = (over: Record<string, unknown> = {}) => ({ id: R, participant_id: P, role: 'coach', dimension: null, status: 'open', tried: [], expert_id: null, note: 'أحتاج موجّهًا', manual_reason: null,
  created_at: ago(OPEN_REOFFER_MINUTES + 5), updated_at: ago(OPEN_REOFFER_MINUTES + 5), ...over });
const seed = (reqs: any[] = [], audit: any[] = []) => ({
  participants: [{ ...me, sector: null, placements: [] }],
  experts: [expert(X[0]), expert(X[1]), expert(X[2], ['specialist'])],
  expert_requests: reqs, audit_log: audit,
  // فريق دفعة المشارك: ما يراه ويختار منه (candidates بنطاق الفريق)
  cohorts: [{ id: 'c1', name: 'دفعة', status: 'running', organization_id: null, advisor_expert_id: null }],
  enrollments: [{ participant_id: P, cohort_id: 'c1', status: 'active', created_at: ago(9999) }],
  cohort_experts: X.map((expert_id) => ({ cohort_id: 'c1', expert_id })),
  coaching_sessions: [], expert_ratings: [], app_settings: [],
});
(CONFIG as any).cronSecret = 'cron-test';
const sweep = () => withNet(() => E.sweepOffers({ secret: 'cron-test' }));
// تعذّر كتابة العرض: ما كان يترك الطلب مفتوحًا بلا عرض
const offerDown = (on: { v: boolean }) => ({ fail: (t: string, op: any) => (on.v && t === 'expert_requests' && op.kind === 'update' && op.value?.status === 'offered' ? { code: '57014', message: 'down' } : null) });

Deno.test('المرور الدوري يكمل عرض المفتوح المنقطع على من اختاره المشارك، ولا يمس المفتوح الحديث', async () => {
  const w = installFake(seed(
    [open(), open({ id: 'fresh', participant_id: 'p-other', updated_at: ago(1), created_at: ago(1) })],
    [{ entity: 'expert_requests', entity_id: R, action: 'expert-request.chosen', after: { expert_id: X[1] }, created_at: ago(20) }],
  ));
  try {
    const r: any = await sweep();
    assertEquals([r.success, r.resumed], [true, 1]);
    const [a, b] = w.tables.expert_requests;
    assertEquals([a.status, a.expert_id], ['offered', X[1]], 'من اختاره المشارك قبل الانقطاع، لا الأول في الترتيب');
    assert(a.expires_at && a.offer_token_hash);
    assertEquals(b.status, 'open', 'طلب ما زال طلبه الأول يعمل لا يُعرض مرتين');
  } finally { w.restore(); }
});

Deno.test('المرور الدوري: بلا اختيار مسجّل يُعرض على الأنسب، ومن لا خبير له يصير «لا خبير مطابق» فيراه الصندوق كما كان', async () => {
  const w = installFake(seed([open(), open({ id: 'none', role: 'mentor' })]));
  try {
    const r: any = await sweep();
    assertEquals(r.resumed, 2);
    assertEquals(w.tables.expert_requests.map((x: any) => x.status), ['offered', 'unmatched']);
    assert(X.slice(0, 2).includes(w.tables.expert_requests[0].expert_id));
    assert(w.tables.audit_log.some((x: any) => x.action === 'expert-request.unmatched' && x.entity_id === 'none'));
  } finally { w.restore(); }
});

Deno.test('المرور الدوري: اعتذار ثم انقطاع لا يعيد العرض على من اعتذر، وتعذّر طلب لا يوقف المرور ويُسجَّل', async () => {
  const on = { v: false };
  const w = installFake(seed([open({ tried: [X[0]] })], [
    { entity: 'expert_requests', entity_id: R, action: 'expert-request.chosen', after: { expert_id: X[0] }, created_at: ago(900) },
    { entity: 'expert_requests', entity_id: R, action: 'expert-request.offered', after: { expert_id: X[0] }, created_at: ago(899) },
    { entity: 'expert_requests', entity_id: R, action: 'expert-request.declined', after: { expert_id: X[0] }, created_at: ago(30) },
  ]), offerDown(on));
  try {
    on.v = true;
    const bad: any = await sweep();
    assertEquals([bad.success, bad.resumed, w.tables.expert_requests[0].status], [true, 0, 'open']);
    assert(w.tables.audit_log.some((x: any) => x.action === 'expert-request.offer-failed' && x.after?.via === 'sweep'));
    on.v = false;
    const ok: any = await sweep();
    assertEquals([ok.resumed, w.tables.expert_requests[0].status, w.tables.expert_requests[0].expert_id], [1, 'offered', X[1]]);
  } finally { w.restore(); }
});

Deno.test('المشارك لا يعلق: تعذّر العرض بعد الحفظ رد صادق لا خطأ، وطلبه من جديد يكمل العرض بدل «لديك طلب قائم»', async () => {
  const on = { v: true };
  const w = installFake(seed(), offerDown(on));
  try {
    const top: any = await E.mySuggestions(me, { role: 'coach' });
    const pick = top.candidates[0];
    // الحالة التي كانت تعلق: الحفظ نجح والعرض تعذّر، فكان الرد خطأً والطلب مفتوحًا لا يراه أحد
    const first: any = await withNet(() => E.myChoose(me, { role: 'coach', expert_id: pick.id, note: 'أحتاج موجّهًا' }));
    assertEquals([first.success, first.status, first.expert], [true, 'open', null]);
    const req = w.tables.expert_requests[0];
    assertEquals([w.tables.expert_requests.length, req.status], [1, 'open']);
    // قيد «طلب قائم واحد لكل دور» في القاعدة: الإدراج الثاني يُرفض 23505
    w.restore();
    const w2 = installFake(w.tables, { fail: (t: string, op: any) => (t === 'expert_requests' && op.kind === 'insert' ? { code: '23505', message: 'dup' } : offerDown(on).fail(t, op)) });
    try {
      // طلبه الأول ما زال حديثًا (قد يكون قيد العرض): لا عرض ثانٍ ولا رفض
      const soon: any = await withNet(() => E.myChoose(me, { role: 'coach', expert_id: pick.id }));
      assertEquals([soon.success, soon.status, req.status], [true, 'open', 'open']);
      // مضت المهلة وزال العطل: طلبه من جديد يكمل العرض على من اختاره الآن، وبما كتبه الآن
      Object.assign(req, { updated_at: ago(OPEN_REOFFER_MINUTES + 1), created_at: ago(OPEN_REOFFER_MINUTES + 1) });
      on.v = false;
      const again: any = await withNet(() => E.myChoose(me, { role: 'coach', expert_id: pick.id, note: 'أحتاج موجّهًا في القيادة' }));
      assertEquals([again.success, again.status, again.expert], [true, 'offered', pick.full_name]);
      assertEquals([req.status, req.expert_id, req.note, w.tables.expert_requests.length], ['offered', pick.id, 'أحتاج موجّهًا في القيادة', 1]);
      // والمعروض يبقى على الرفض نفسه: طلب واحد قائم لكل دور
      await assertRejects(() => E.myChoose(me, { role: 'coach', expert_id: pick.id }), Error, 'قائم');
    } finally { w2.restore(); }
  } finally { w.restore(); }
});

Deno.test('«ينتظرني»: المفتوح بلا عرض بعد مهلته بند يقود إلى «يحتاج تدخلًا»، والحديث لا يظهر', async () => {
  const who = { participants: { full_name: 'أمادو', is_demo: false } };
  const w = installFake(seed([
    { ...open({ updated_at: ago(OPEN_UNOFFERED_HOURS * 60 + 5) }), ...who },
    { ...open({ id: 'recent', role: 'mentor', updated_at: ago(OPEN_UNOFFERED_HOURS * 60 - 5) }), ...who },
    { ...open({ id: 'offered', role: 'advisor', status: 'offered', updated_at: ago(9999) }), ...who },
  ]));
  try {
    const b: any = await A.inbox();
    assert(!b.skipped.includes('expert_unoffered'));
    assertEquals(b.counts.expert_unoffered, 1);
    const i = b.items.find((x: any) => x.kind === 'expert_unoffered');
    assertEquals([i.id, i.title, i.sub, i.kind_ar, i.to], [R, 'أمادو', 'موجّه', 'طلب خبير لم يُعرض على أحد', { tab: 'experts', id: null, query: 'view=attention' }]);
  } finally { w.restore(); }
});
