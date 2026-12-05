// مراجع المبادرة المُسنَد (قرار المالك 2026-12-04): المستوى الرابع والأعلى لمراجعة المبادرة وحدها. المُسنَد المعتمد يغلب، وغير
// المعتمد يُرجع إلى المستشار؛ وصلاحية القرار والنطاق تنتقل إليه وتخرج من المستشار الأصلي لتلك المبادرة وحدها؛ والإرشاد باقٍ على
// advisorOf؛ والإسناد الجماعي والفردي بالدالة الواحدة: المعاينة تساوي التنفيذ، والتدقيق بالمعرّفات، وغير المبدوءة تُستثنى.
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const B = await import('./capstone-bulk.ts');
const V = await import('./advisor.ts');
const { Fail } = await import('./core.ts');
const { initiativeReviewer, reviewerState } = await import('./model-review.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ADMIN = { email: 'a@example.test', role: 'admin', method: 'passkey' } as any;
const ADV = U(990001), OTHER = U(990002), RETIRED = U(990003);
const P1 = U(1), P2 = U(2), P3 = U(3);

function world(caps: Row[]) {
  const people = [P1, P2, P3];
  const tables: Record<string, Row[]> = {
    participants: people.map((id, i) => ({ id, full_name: `قائد ${i}`, email: `l${i}@example.sa`, is_demo: false, is_test: false, status: 'active', organization_id: 'o1' })),
    enrollments: people.map((id) => ({ participant_id: id, cohort_id: 'c1', status: 'active', created_at: '2026-09-01T00:00:00Z' })),
    cohorts: [{ id: 'c1', is_default: false, organization_id: 'o1', advisor_expert_id: ADV, starts_on: '2026-10-01', program_id: 'prog', delivery: {} }],
    programs: [{ id: 'prog', capstone_settings: {} }],
    experts: [
      { id: ADV, full_name: 'سارة المستشارة', email: 'adv@example.sa', status: 'active', roles: ['advisor'] },
      { id: OTHER, full_name: 'خالد المراجع', email: 'other@example.sa', status: 'active', roles: ['advisor'] },
      { id: RETIRED, full_name: 'بلا خدمة', email: 'ret@example.sa', status: 'active', roles: [] },
    ],
    capstones: caps, audit_log: [], mail_events: [], mail_queue: [], app_settings: [], cohort_groups: [], cohort_group_members: [],
    final_evaluations: [], participant_emails: [], consent_events: [], points_ledger: [], program_versions: [], model_submissions: [], learning_models: [],
  };
  installFake(tables, { embed: (t, r, all) => (t === 'capstones' ? { participants: all.participants.find((x) => x.id === r.participant_id) || null } : null) });
  return tables;
}
const cap = (pid: string, extra: Row = {}) => ({ participant_id: pid, status: 'draft', revisions: 0, doc_options: {}, ...extra });
const person = (t: Record<string, Row[]>, id: string) => t.participants.find((p) => p.id === id)! as any;

Deno.test('initiativeReviewer: المُسنَد يغلب بحالة assigned_override، وبلاه الافتراضي كما هو', () => {
  assertEquals(initiativeReviewer({ id: 'x', full_name: 'خ' }, { id: 'a' }), { id: 'x', full_name: 'خ', via: 'assigned' });
  assertEquals(initiativeReviewer(null, { id: 'a' }), { id: 'a' });
  assertEquals(initiativeReviewer(null, undefined), undefined);
  assertEquals(reviewerState({ id: 'x', via: 'assigned' }), 'assigned_override');
  assertEquals(reviewerState({ id: 'a' }), 'assigned');
});

Deno.test('initiativeReviewerOf: المُسنَد المعتمد يغلب، وغير المعتمد يُرجع إلى المستشار، والإرشاد (advisorOf) لا يتغير', async () => {
  const t = world([cap(P1, { reviewer_expert_id: OTHER }), cap(P2, { reviewer_expert_id: RETIRED }), cap(P3)]);
  const r1: any = await V.initiativeReviewerOf(person(t, P1));
  assertEquals([r1.id, r1.via], [OTHER, 'assigned']);
  assertEquals((await V.initiativeReviewerOf(person(t, P2)) as any).id, ADV, 'غير المعتمد للرحلة يُرجع إلى الافتراضي');
  assertEquals((await V.initiativeReviewerOf(person(t, P3)) as any).id, ADV);
  assertEquals((await V.advisorOf(person(t, P1)) as any).id, ADV, 'المستشار في الرحلة باقٍ');
  // المجمّع بالقاعدة نفسها، ومعه الافتراضي للعرض
  const m = await V.initiativeReviewersOf(t.participants as any);
  assertEquals([m.get(P1)!.expert.id, m.get(P1)!.default.id, m.get(P2)!.expert.id, m.get(P3)!.expert.id], [OTHER, ADV, ADV, ADV]);
});

Deno.test('النطاق والصلاحية تنتقلان إلى المُسنَد وتخرجان من المستشار الأصلي لتلك المبادرة وحدها', async () => {
  const t = world([cap(P1, { reviewer_expert_id: OTHER, status: 'submitted' }), cap(P2, { status: 'submitted' })]);
  assertEquals((await V.myInitiativeParticipantIds(OTHER)).sort(), [P1]);
  assertEquals((await V.myInitiativeParticipantIds(ADV)).sort(), [P2, P3]);
  assertEquals((await V.myParticipantIds(ADV)).sort(), [P1, P2, P3], 'نطاق الإرشاد لا يتغير');
  const adv = t.experts[0], other = t.experts[1];
  const e1 = await assertRejects(() => V.capstoneReview(adv, { participant_id: P1, decision: 'return', note: 'x' }), Fail);
  assertEquals([(e1 as any).status, (e1 as any).message], [403, 'هذا المشارك ليس من دفعتك']);
  const e2 = await assertRejects(() => V.capstoneReview(other, { participant_id: P2, decision: 'return', note: 'x' }), Fail);
  assertEquals((e2 as any).status, 403);
  // الإجراء الجماعي للمستشار: المُسنَدة لغيره خارج نطاقه
  const dry: any = await B.xpBulk(adv, { op: 'remind', ids: [P1, P2], dry: true });
  assertEquals(dry.skipped.filter((s: any) => s.reason === 'forbidden').map((s: any) => s.id), [P1]);
  const dry2: any = await B.xpBulk(other, { op: 'remind', ids: [P1, P2], dry: true });
  assertEquals(dry2.skipped.filter((s: any) => s.reason === 'forbidden').map((s: any) => s.id), [P2]);
  // المُسنَد يقرر فيما أُسند إليه: يتجاوز فحص الصلاحية (ما بعده من قواعد القرار ليس موضوع هذا الاختبار)
  const ok = await V.capstoneReview(other, { participant_id: P1, decision: 'return', note: 'يحتاج تفصيلًا أكثر في الأثر' }).then(() => null, (e) => e);
  assert(!ok || (ok as any).message !== 'هذا المشارك ليس من دفعتك', `المُسنَد لا يُرفض بالصلاحية: ${(ok as any)?.message}`);
});

Deno.test('الإسناد الجماعي: المعاينة تساوي التنفيذ، وغير المبدوءة not_started، والتدقيق بالمعرّفات، والإعادة إلى الافتراضي', async () => {
  const t = world([cap(P1), cap(P2, { status: 'returned' })]);
  const ids = [P1, P2, P3];
  const dry: any = await B.adminBulk(ADMIN, { op: 'assign_reviewer', ids, expert_id: OTHER, dry: true });
  assertEquals([dry.eligible, dry.expert?.name], [2, 'خالد المراجع']);
  assertEquals(dry.skipped.map((s: any) => [s.id, s.reason]), [[P3, 'not_started']]);
  const run: any = await B.adminBulk(ADMIN, { op: 'assign_reviewer', ids, expert_id: OTHER, dry: false });
  assertEquals([run.done, run.failed.length], [2, 0]);
  assertEquals(t.capstones.map((c) => c.reviewer_expert_id), [OTHER, OTHER]);
  assertEquals(t.capstones.length, 2, 'لا صف يُنشأ');
  const lines = t.audit_log.filter((a) => a.action === 'capstone.bulk-assign_reviewer');
  assertEquals(lines.length, 2);
  for (const a of lines) {
    assertEquals([a.after.batch_id, a.after.method, a.after.role, a.after.expert_id, a.after.prev_expert_id], [run.batch_id, 'bulk', 'admin', OTHER, null]);
    assert(!JSON.stringify(a).includes('خالد') && !JSON.stringify(a).includes('قائد'), 'معرّفات وحدها');
  }
  const back: any = await B.adminBulk(ADMIN, { op: 'assign_reviewer', ids: [P1], expert_id: null, dry: false });
  assertEquals(back.done, 1);
  assertEquals(t.capstones[0].reviewer_expert_id, null);
  assertEquals(t.audit_log.at(-1)!.after.prev_expert_id, OTHER);
});

Deno.test('الإسناد: خبير غير معتمد 400، ومجهول 404، والمستشار لا يملك الفعل 400', async () => {
  const t = world([cap(P1)]);
  const e1 = await assertRejects(() => B.adminBulk(ADMIN, { op: 'assign_reviewer', ids: [P1], expert_id: RETIRED, dry: true }), Fail);
  assertEquals((e1 as any).status, 400);
  const e2 = await assertRejects(() => B.adminBulk(ADMIN, { op: 'assign_reviewer', ids: [P1], expert_id: U(777), dry: true }), Fail);
  assertEquals((e2 as any).status, 404);
  const e3 = await assertRejects(() => B.xpBulk(t.experts[0], { op: 'assign_reviewer', ids: [P1], expert_id: OTHER, dry: true }), Fail);
  assertEquals((e3 as any).status, 400);
});

Deno.test('الإسناد الفردي بالدالة نفسها (method single)، وغير المبدوءة 409، والمقدَّمة يصل مراجعها الجديد إشعار', async () => {
  const t = world([cap(P1, { status: 'submitted' })]);
  const r: any = await B.adminSetReviewer(ADMIN, { participant_id: P1, expert_id: OTHER });
  assertEquals([r.changed, r.reviewer.state, r.reviewer.name, r.reviewer.default.name], [true, 'assigned_override', 'خالد المراجع', 'سارة المستشارة']);
  const line = t.audit_log.find((a) => a.action === 'capstone.assign_reviewer')!;
  assertEquals([line.after.method, line.after.role, line.after.expert_id], ['single', 'admin', OTHER]);
  const mailed = [...t.mail_queue, ...t.mail_events].some((m) => JSON.stringify(m).includes('other@example.sa'))
    || t.audit_log.some((a) => a.action === 'capstone.reviewer-mail-skipped');
  assert(mailed, 'إشعار المراجع الجديد أو تسجيل تعذّره');
  const e = await assertRejects(() => B.adminSetReviewer(ADMIN, { participant_id: P2, expert_id: OTHER }), Fail);
  assertEquals((e as any).status, 409);
});

Deno.test('قائمة المبادرات: عمود المراجع «مُسنَد» بالمُسنَد والافتراضي معه، والفلتر، ونطاق الخبير بالمساعد نفسه', async () => {
  world([cap(P1, { reviewer_expert_id: OTHER, status: 'submitted', submitted_at: '2026-12-01T00:00:00Z' }), cap(P2, { status: 'submitted', submitted_at: '2026-12-01T00:00:00Z' })]);
  const IL = await import('./initiative-list.ts');
  const r: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 50 });
  const row = (id: string) => r.rows.find((x: any) => x.participant_id === id);
  assertEquals(row(P1).reviewer, { state: 'assigned_override', name: 'خالد المراجع', default_name: 'سارة المستشارة' });
  assertEquals(row(P2).reviewer.state, 'assigned');
  assert(r.facets.reviewers.some((o: any) => o.id === OTHER), 'المُسنَد في خيارات الفلتر');
  const f: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 50, reviewer: 'assigned_override' });
  assertEquals(f.rows.map((x: any) => x.participant_id), [P1]);
  const mine: any = await IL.listInitiatives({ kind: 'xp', expertId: OTHER } as any, { page: 1, per: 50 });
  assertEquals(mine.rows.map((x: any) => x.participant_id), [P1]);
  const adv: any = await IL.listInitiatives({ kind: 'xp', expertId: ADV } as any, { page: 1, per: 50 });
  assert(!adv.rows.some((x: any) => x.participant_id === P1), 'المستشار الأصلي لا يرى المُسنَدة لغيره');
});

Deno.test('صندوق الخبير ونظرته يتبعان مراجع المبادرة: المُسنَد يرى الوثيقة ويقرر فيها، والمستشار الأصلي لا يراها', async () => {
  const at = '2026-12-01T00:00:00Z';
  const t = world([cap(P1, { reviewer_expert_id: OTHER, status: 'submitted', submitted_at: at }), cap(P2, { status: 'submitted', submitted_at: at })]);
  Object.assign(t, { expert_requests: [], feedback_cycles: [], peer_requests: [] });
  const adv = t.experts[0], other = t.experts[1];
  const S = await import('./supervisor.ts');
  // نظرة المُسنَد: وثيقة P1 وحدها، ومحكّمها هو، ولا شيء غيرها من P1 (ليس من مشاركيه)
  const o: any = await S.overview(other);
  assertEquals(o.items.map((x: any) => [x.kind, x.participant_id, x.judge_id]), [['capstone', P1, OTHER]]);
  // نظرة المستشار الأصلي: وثيقة P2 لا P1، فلا بند يرفضه capstoneReview بـ403
  const a: any = await S.overview(adv);
  assertEquals(a.items.filter((x: any) => x.kind === 'capstone').map((x: any) => [x.participant_id, x.judge_id]), [[P2, ADV]]);
  // صندوق المُسنَد (xp.queue): بند الوثيقة لـP1 بلا دخول قائمة «مشاركوك»
  const F = await import('./file.ts');
  F.invalidateQueue();
  const q: any = await F.queue(other);
  assertEquals(q.items.filter((x: any) => x.type === 'capstone').map((x: any) => x.participant_id), [P1]);
  assertEquals(q.by_type.capstone, 1);
  const r: any = await F.participants(other);
  assertEquals(r.items, [], 'ليس من مشاركيه');
  F.invalidateQueue();
});
