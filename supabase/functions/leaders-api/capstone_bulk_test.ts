// الإجراءات الجماعية على المبادرات (تصور صفحة المبادرات، المرحلة 5، قرار المالك 4): المعاينة تساوي التنفيذ، وتعذّر بند لا يوقف
// غيره، وسطر تدقيق لكل بند بـbatch_id والطريقة والصفة بلا أسماء، والمستشار 403 لكل بند خارج نطاقه، ولا جماعي للقبول والإعادة،
// وpendingAccepted يقرأ المقبولة كلها بصفحات ويقرأ الإعداد مرة لكل نسخة برنامج، والاعتماد المكرر لا يمنح مرتين.
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const X = await import('./capstone.ts');
const B = await import('./capstone-bulk.ts');
const { Fail } = await import('./core.ts');
const { approvalMethod, approvalLineAr, capstonePath } = await import('./capstone-path.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const DAY = 864e5;
const iso = (ms: number) => new Date(Date.now() + ms).toISOString();
const ADMIN = { email: 'a@example.test', role: 'admin', method: 'passkey' } as any;
const EXPERT = U(990001);

function world(caps: Row[], extra: Row[] = []) {
  const people = [...caps.map((c) => c.participant_id), ...extra.map((x) => x.id)];
  const tables: Record<string, Row[]> = {
    participants: people.map((id, i) => ({ id, full_name: `قائد ${i}`, email: `l${i}@example.sa`, is_demo: false, is_test: false, status: 'active', organization_id: 'o1' })),
    enrollments: people.map((id) => ({ participant_id: id, cohort_id: 'c1', status: 'active', created_at: iso(-90 * DAY) })),
    cohorts: [{ id: 'c1', is_default: false, organization_id: 'o1', advisor_expert_id: EXPERT, starts_on: '2026-10-01', program_id: 'prog', delivery: {} }],
    programs: [{ id: 'prog', capstone_settings: {} }],
    experts: [{ id: EXPERT, full_name: 'سارة المستشارة', email: 'adv@example.sa', status: 'active', roles: ['advisor'] }],
    final_evaluations: [], participant_emails: [], capstones: caps, consent_events: [], audit_log: [], mail_events: [], mail_queue: [], points_ledger: [],
    cohort_groups: [], cohort_group_members: [], app_settings: [], program_versions: [],
  };
  const reads: Record<string, number> = {};
  installFake(tables, {
    embed: (t, r, all) => (t === 'capstones' ? { participants: all.participants.find((x) => x.id === r.participant_id) || null } : null),
    fail: (t, op) => { if (op.kind === 'select') reads[t] = (reads[t] || 0) + 1; return null; },
  });
  return { tables, reads };
}
const accepted = (n: number, extra: Row = {}) => ({ participant_id: U(n), status: 'accepted', sponsor_status: null, score: 85, reviewed_at: iso(-30 * DAY), doc_options: {}, ...extra });

// فعل الاعتماد بديل: كتابة مشروطة بـaccepted كما في approve() (القرار التفاؤلي)، ونقاط مرة واحدة لمن كُتب له
function fakeApprove(tables: Record<string, Row[]>, failOn: Set<string> = new Set()) {
  B._bulkDoers({
    approve: async (actor: any, p: any) => {
      if (failOn.has(p.id)) throw new Error('boom');
      const c = tables.capstones.find((x) => x.participant_id === p.id);
      if (c?.status !== 'accepted') return 'stale';
      Object.assign(c, { status: 'approved', approved_by: actor.kind === 'admin' ? actor.admin.email : actor.expert.email, approved_role: actor.kind === 'admin' ? 'admin' : 'advisor', approval_method: 'bulk' });
      tables.points_ledger.push({ participant_id: p.id, kind: 'capstone' });
      return 'done';
    },
    remind: async () => 'done',
  });
}

Deno.test('المرحلة 5: المعاينة تعطي المؤهل والمستثنى بسببه، والتنفيذ يعتمد المجموعة المؤهلة نفسها بعينها', async () => {
  const caps = [accepted(1), accepted(2), accepted(3, { status: 'submitted' }), accepted(4, { reviewed_at: iso(-1 * DAY), score: 40, doc_options: { review: { held_at: iso(-1 * DAY) } } })];
  const { tables } = world(caps);
  // دون العتبة ونافذة إعادة التقديم مفتوحة في صيغة الدفعة المركبة: محجوزة
  tables.cohorts[0].delivery = { pass: { formula: 2 } };
  tables.programs[0].capstone_settings = { doc_threshold: 60, resubmit_days: 14, appeal_days: 7 };
  fakeApprove(tables);
  const ids = caps.map((c) => c.participant_id);
  const dry: any = await B.adminBulk(ADMIN, { op: 'approve', ids, dry: true });
  assertEquals([dry.count, dry.eligible], [4, 2]);
  assertEquals(dry.skipped.map((s: any) => [s.id, s.reason]).sort(), [[U(3), 'not_accepted'], [U(4), 'held']]);
  const run: any = await B.adminBulk(ADMIN, { op: 'approve', ids, dry: false });
  assertEquals([run.done, run.failed.length, run.next_offset], [2, 0, null]);
  const approvedIds = tables.capstones.filter((c) => c.status === 'approved').map((c) => c.participant_id).sort();
  assertEquals(approvedIds, [U(1), U(2)]);
  B._bulkDoers(null);
});

Deno.test('المرحلة 5: تعذّر بند لا يوقف البقية، ويُذكر في قائمة التعذر، وسطر التدقيق بـbatch_id والطريقة والصفة بلا أسماء', async () => {
  const caps = [accepted(11), accepted(12), accepted(13)];
  const { tables } = world(caps);
  fakeApprove(tables, new Set([U(12)]));
  const r: any = await B.adminBulk(ADMIN, { op: 'approve', ids: caps.map((c) => c.participant_id), dry: false });
  assertEquals(r.done, 2);
  assertEquals(r.failed.map((f: any) => f.id), [U(12)]);
  const lines = tables.audit_log.filter((a) => a.action === 'capstone.bulk-approve');
  assertEquals(lines.map((a) => a.entity_id).sort(), [U(11), U(13)]);
  for (const a of lines) {
    assertEquals([a.actor_type, a.after.batch_id, a.after.method, a.after.role], ['admin', r.batch_id, 'bulk', 'admin']);
    assert(!JSON.stringify(a).includes('قائد'), 'لا اسم في سطر التدقيق');
  }
  B._bulkDoers(null);
});

Deno.test('المرحلة 5: الدفعات من 50 بـoffset حتى تنفد، والاعتماد المكرر لا يمنح مرتين', async () => {
  const caps = Array.from({ length: 120 }, (_, i) => accepted(2000 + i));
  const { tables } = world(caps);
  fakeApprove(tables);
  let offset = 0, batch: string | undefined, done = 0, calls = 0;
  for (;;) {
    const r: any = await B.adminBulk(ADMIN, { op: 'approve', filters: { stage: 'accepted' }, dry: false, offset, batch_id: batch });
    calls += 1; done += r.done; batch = r.batch_id;
    assert(r.done <= 50);
    if (r.next_offset == null) break;
    offset = r.next_offset;
  }
  assertEquals([done, calls], [120, 3]);
  assertEquals(new Set(tables.audit_log.filter((a) => a.action === 'capstone.bulk-approve').map((a) => a.after.batch_id)).size, 1, 'دفعة واحدة');
  const again: any = await B.adminBulk(ADMIN, { op: 'approve', filters: { stage: 'accepted' }, dry: false });
  assertEquals(again.done, 0);
  assertEquals(tables.points_ledger.length, 120, 'نقاط الاعتماد مرة لكل وثيقة');
  B._bulkDoers(null);
});

Deno.test('المرحلة 5: المستشار يذكّر ويعتمد مشاركيه وحدهم، ومن ليس من مشاركيه 403 لكل بند، وسطره system بصفة المستشار', async () => {
  const caps = [accepted(21), accepted(22)];
  const outsider = { id: U(29) };
  const { tables } = world(caps, [outsider]);
  // الخارج في دفعة لا يستشيرها
  tables.cohorts.push({ id: 'c9', is_default: false, organization_id: 'o9', advisor_expert_id: null, starts_on: '2026-10-01' });
  tables.participants.find((p) => p.id === U(29))!.organization_id = 'o9';
  tables.enrollments.find((e) => e.participant_id === U(29))!.cohort_id = 'c9';
  tables.capstones.push(accepted(29));
  fakeApprove(tables);
  const e = { id: EXPERT, email: 'adv@example.sa', full_name: 'سارة المستشارة', status: 'active', roles: ['advisor'] };
  const dry: any = await B.xpBulk(e, { op: 'approve', ids: [U(21), U(22), U(29)], dry: true });
  assertEquals(dry.eligible, 2);
  assertEquals(dry.skipped.map((s: any) => [s.id, s.reason]), [[U(29), 'forbidden']]);
  assertEquals(dry.skipped[0].name, null); // لا يُكشف اسم مشارك خارج نطاق المستشار
  const r: any = await B.xpBulk(e, { op: 'approve', ids: [U(21), U(22), U(29)], dry: false });
  assertEquals(r.done, 2);
  assertEquals(r.failed.map((f: any) => [f.id, f.code]), [[U(29), 403]]);
  assertEquals(tables.capstones.find((c) => c.participant_id === U(29))!.status, 'accepted', 'لم يُمس');
  const line = tables.audit_log.find((a) => a.action === 'capstone.bulk-approve')!;
  assertEquals([line.actor_type, line.actor, line.after.as, line.after.role, line.after.method], ['system', 'expert:adv@example.sa', 'advisor', 'advisor', 'bulk']);
  await assertRejects(() => B.xpBulk(e, { op: 'assign_reviewer', ids: [U(21)], expert_id: EXPERT, dry: true }), Fail);
  B._bulkDoers(null);
});

Deno.test('المرحلة 5: القبول والإعادة وأي فعل آخر 400، فلا جماعي لهما', async () => {
  world([accepted(31)]);
  for (const action of ['accept', 'return', 'delete', '']) {
    const err = await assertRejects(() => B.adminBulk(ADMIN, { op: action, ids: [U(31)], dry: true }), Fail);
    assertEquals((err as any).status, 400);
  }
});

Deno.test('المرحلة 5: pendingAccepted يقرأ 2500 مقبولة كلها بصفحات، والإعداد مرة لكل نسخة برنامج لا لكل صف', async () => {
  const caps = Array.from({ length: 2500 }, (_, i) => accepted(100000 + i));
  const { reads } = world(caps);
  for (const k of Object.keys(reads)) delete reads[k];
  const all = await X.pendingAccepted();
  assertEquals(all.length, 2500);
  assertEquals(reads.capstones, 3, 'ثلاث صفحات من 1000');
  assertEquals(reads.programs, 1, 'البرامج مرة');
  assertEquals(reads.cohorts, 1, 'الدفعات مرة');
  // الشكل القائم لزر الإدارة لا يتغير
  const dry: any = await X.adminApprovePending(ADMIN, { dry: true });
  assertEquals([dry.count, dry.held], [2500, 0]);
});

Deno.test('المرحلة 5: الطريقة والصفة من عمودي الاعتماد أولًا، والسجل احتياطًا لما قبلهما، وسطر العرض', () => {
  const base = { status: 'approved', approved_at: '2026-12-03T10:00:00Z', approved_by: 'adv@example.sa' };
  assertEquals(approvalMethod({ ...base, approval_method: 'bulk' }, []), 'bulk');
  assertEquals(approvalMethod(base, [{ action: 'capstone.approve-pending', created_at: '2026-12-03' }]), 'bulk', 'احتياطًا من السجل');
  assertEquals(approvalMethod({ ...base, approval_method: 'single' }, [{ action: 'capstone.approve-waived', created_at: '2026-12-03' }]), 'waived');
  const step = capstonePath({ capstone: { ...base, approved_role: 'advisor', approval_method: 'bulk' } }).find((s: any) => s.key === 'approved');
  assertEquals([step?.by_role, step?.method], ['المستشار', 'bulk']);
  assertEquals(approvalLineAr({ role: 'advisor', method: 'bulk', name: 'سارة' }, '3 ديسمبر'), 'اعتمدها سارة (المستشار) في 3 ديسمبر · ضمن دفعة');
  assertEquals(approvalLineAr({ role: 'admin', method: 'single', name: null }, '3 ديسمبر'), 'اعتمدتها الإدارة في 3 ديسمبر · فردي');
  assertEquals(approvalLineAr({ role: 'deputy', method: 'single', name: 'سارة' }, '3 ديسمبر'), 'اعتمدها سارة (نائب قائد الفريق) في 3 ديسمبر · فردي');
  assertEquals(approvalLineAr({ role: 'system', method: 'auto' }, '3 ديسمبر'), 'اعتُمدت تلقائيًا في 3 ديسمبر · تلقائي بعد المهلة');
});
