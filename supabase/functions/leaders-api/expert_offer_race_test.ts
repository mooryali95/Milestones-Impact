// سباق العروض (تدقيق 2026-12-05): كل انتقال لحالة طلب الخبير مشروط بالحالة التي قُرئ عليها. كانت الكتابة بالمعرّف وحده،
// فإلغاء الإدارة ثم قبول الخبير المتزامن يعيد الطلب «مقبولًا»، واعتذار بعد قبول يعيده «مفتوحًا» ويعرضه على غيره.
// هنا يتغير الصف بين القراءة والكتابة (كما يفعل طلب متزامن)، فيُرد تعارض 409 (gone) ولا يُكتب فوقه ولا سجل ولا عرض جديد
import './_test_env.ts';
import { assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake, withNet } from './_fake_db.ts';

const E = await import('./experts.ts');
const P = '11111111-1111-4111-8111-111111111111';
const R = '22222222-2222-4222-8222-222222222222';
const X = ['a', 'b'].map((c) => `${c.repeat(8)}-${c.repeat(4)}-4${c.repeat(3)}-8${c.repeat(3)}-${c.repeat(12)}`);
const admin: any = { email: 'owner@x.sa', role: 'super_admin', method: 'passkey', id: 'o', owner: true };
const expert = (id: string) => ({ id, full_name: `خبير ${id[0]}`, email: `${id[0]}@x.sa`, status: 'active', roles: ['coach'], dimensions: ['milestone'], levels: [], weekly_hours: null });
const seed = (status: string) => ({
  participants: [{ id: P, full_name: 'أمادو', email: 'p@x.sa', sector: null, placements: [] }],
  experts: [expert(X[0]), expert(X[1])],
  expert_requests: [{ id: R, participant_id: P, role: 'coach', dimension: null, status, tried: [], expert_id: ['open', 'unmatched'].includes(status) ? null : X[0],
    offer_token_hash: 'h', expires_at: new Date(Date.now() + 36e5).toISOString() }],
  audit_log: [], coaching_sessions: [], expert_ratings: [], app_settings: [], cohort_experts: [], enrollments: [],
});
// طلب متزامن: أول كتابة على الطلب يسبقها تغيير حالته إلى to (مرة واحدة)
const raceTo = (w: { v: any }, to: Record<string, unknown>) => {
  let done = false;
  return { fail: (t: string, op: any) => {
    if (!done && t === 'expert_requests' && op.kind === 'update') { done = true; Object.assign(w.v.tables.expert_requests[0], to); }
    return null;
  } };
};
const actions = (w: any) => w.tables.audit_log.map((x: any) => x.action);

Deno.test('قبول الخبير بعد إلغاء الإدارة المتزامن: تعارض، والطلب يبقى ملغى بلا سجل قبول', async () => {
  const h: { v: any } = { v: null };
  const w = h.v = installFake(seed('offered'), raceTo(h, { status: 'cancelled' }));
  try {
    const err = await assertRejects(() => withNet(() => E.portalRespond({ id: X[0] }, { id: R, accept: true })));
    assertEquals([(err as any).status, (err as any).code], [409, 'gone']);
    assertEquals(w.tables.expert_requests[0].status, 'cancelled');
    assertEquals(actions(w).includes('expert-request.accepted'), false);
  } finally { w.restore(); }
});

Deno.test('اعتذار بعد قبول متزامن: تعارض، والطلب يبقى مقبولًا ولا يُعرض على غيره', async () => {
  const h: { v: any } = { v: null };
  const w = h.v = installFake(seed('offered'), raceTo(h, { status: 'accepted' }));
  try {
    const err = await assertRejects(() => withNet(() => E.portalRespond({ id: X[0] }, { id: R, accept: false })));
    assertEquals((err as any).status, 409);
    assertEquals([w.tables.expert_requests[0].status, w.tables.expert_requests[0].expert_id], ['accepted', X[0]]);
    assertEquals(actions(w).some((a: string) => a === 'expert-request.declined' || a === 'expert-request.offered'), false);
  } finally { w.restore(); }
});

Deno.test('إلغاء الإدارة بعد قبول متزامن من حالة «معروض»: تعارض، ولا يُكتب الإلغاء فوق القبول', async () => {
  const h: { v: any } = { v: null };
  const w = h.v = installFake(seed('offered'), raceTo(h, { status: 'accepted' }));
  try {
    const err = await assertRejects(() => E.adminCancelRequest(admin, { id: R, reason: 'x' }));
    assertEquals((err as any).status, 409);
    assertEquals(w.tables.expert_requests[0].status, 'accepted');
    assertEquals(actions(w).includes('expert-request.cancel'), false);
  } finally { w.restore(); }
});

Deno.test('العرض على طلب أُلغي بين قراءته والعرض: تعارض، ولا عرض ولا بريد ولا سجل', async () => {
  // أعد المحاولة: تفتح الطلب (الكتابة الأولى)، ثم يلغيه طلب متزامن قبل كتابة العرض
  let n = 0;
  const w2 = installFake(seed('unmatched'), { fail: (t: string, op: any) => {
    if (t === 'expert_requests' && op.kind === 'update' && ++n === 2) w2.tables.expert_requests[0].status = 'cancelled';
    return null;
  } });
  try {
    const err = await assertRejects(() => withNet(() => E.adminRetryRequest(admin, { id: R })));
    assertEquals((err as any).status, 409);
    assertEquals([w2.tables.expert_requests[0].status, w2.tables.expert_requests[0].expert_id], ['cancelled', null]);
    assertEquals(actions(w2).includes('expert-request.offered'), false);
  } finally { w2.restore(); }
});

Deno.test('بلا سباق: القبول والإلغاء يعملان كما كانا', async () => {
  const w = installFake(seed('offered'));
  try {
    const r: any = await withNet(() => E.portalRespond({ id: X[0] }, { id: R, accept: true }));
    assertEquals([r.success, r.accepted, w.tables.expert_requests[0].status], [true, true, 'accepted']);
    await E.adminCancelRequest(admin, { id: R });
    assertEquals(w.tables.expert_requests[0].status, 'cancelled');
  } finally { w.restore(); }
});
