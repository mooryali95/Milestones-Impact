// محفز floor للرأي الثاني (P-04 المرحلة 4، م8): الربط في القبول ومسار الراعي والإسناد والأهلية وإعادة التقييم.
// القاعدة مطفأة في الشحن (PASS_FLOOR_FROM = null) ولا مفتاح يفعّلها هنا، فالاختبارات بصف يحمل العلامة أو بأثر لا يحتاج العلم.
// بقاعدة في الذاكرة (_fake_db.ts)
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake, withNet } from './_fake_db.ts';
const X = await import('./capstone.ts');
const S = await import('./capstone-second.ts');
const { RUBRIC } = await import('./capstone.js');
const { PASS_FLOOR_FROM } = await import('./pass.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(980001), C = U(980010), V1 = U(980020), PR = U(980030), E1 = U(980040), E2 = U(980041);
const admin = { email: 'a@example.sa', role: 'admin' } as any;
const ALL = (n: number) => Object.fromEntries(RUBRIC.map((r: Row) => [r.key, n]));
const ONE_LOW = { ...ALL(4), [RUBRIC[0].key]: 1 };
const FLOOR_MARK = { status: 'pending', triggers: ['borderline', 'floor'], at: '2026-12-01T00:00:00Z' };
const expert = (id: string, email: string, name: string) => ({ id, email, full_name: name, status: 'active', roles: ['advisor'] });

function world(o: { settings?: Row; cap?: Row; fail?: (t: string, op: any) => any } = {}) {
  const tables: Record<string, Row[]> = {
    participants: [{ id: P, full_name: 'قائد', email: 'pf@example.sa', is_demo: false, is_test: false, status: 'enrolled', organization_id: null }],
    capstones: [{ id: P, participant_id: P, status: 'submitted', revisions: 0, submitted_at: '2026-11-01T00:00:00Z', score: null, sponsor_status: null, doc_options: {}, ...(o.cap || {}) }],
    cohorts: [{ id: C, name: 'العامة', is_default: true, organization_id: null, starts_on: '2026-01-01', ends_on: null, advisor_expert_id: null, program_id: PR }],
    programs: [{ id: PR, name: 'برنامج', is_default: true, capstone_settings: { second_opinion: false, doc_threshold: 60, ...(o.settings || {}) }, final_eval: null }],
    enrollments: [], cohort_group_members: [], cohort_groups: [], app_settings: [], model_submissions: [], final_evaluations: [], learning_models: [],
    audit_log: [], mail_events: [], mail_queue: [], participant_emails: [], participant_notifications: [], participant_mail_prefs: [], points_ledger: [],
    capstone_versions: [{ id: V1, participant_id: P, version: 1, kind: 'submit', snapshot: { summary: 'خ', sections: [] }, fingerprint: 'AAAA-BBBB-CCCC-DDDD', created_at: '2026-11-01T00:00:00Z' }],
    capstone_assessments: [], capstone_change_requests: [], capstone_second_opinions: [], capstone_ai_evals: [], capstone_ai_eval_items: [],
    experts: [expert(E1, 'a@example.sa', 'المراجع الأول'), expert(E2, 'second@example.sa', 'خبير ثانٍ')],
    placements: ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: P, dimension, level: 'intermediate', approved_at: '2026-10-01T00:00:00Z' })),
  };
  installFake(tables, { fail: o.fail, embed: (t, r, all) => (t === 'capstones' ? { participants: all.participants.find((x) => x.id === r.participant_id) || null } : null) });
  return tables;
}

Deno.test('الشحن مطفأ: لا تاريخ تفعيل', () => assertEquals(PASS_FLOOR_FROM, null));

Deno.test('القبول: الدرجات تصل إلى الحكم (min_level في سطر القبول) ولو كان الحد مطفأً، ولا علامة floor', async () => {
  const t = world();
  await withNet(() => X.adminReview(admin, { participant_id: P, decision: 'accept', scores: ONE_LOW }));
  const row = t.audit_log.find((x) => x.action === 'capstone.accept');
  assertEquals(row?.after?.min_level, 1);
  assertEquals(t.capstones[0].doc_options?.review?.second, undefined);
});

Deno.test('مسار تأييد الراعي: قبول ثانٍ ناجح يطوي علامة floor المعلقة، ثم يمضي التنازل', async () => {
  const t = world({ settings: { sponsor_endorsement: true }, cap: { doc_options: { review: { second: FLOOR_MARK } } } });
  await withNet(() => X.adminReview(admin, { participant_id: P, decision: 'accept', scores: ALL(4), waive_sponsor: 'سبب كافٍ للاعتماد دون تأييد' }));
  assertEquals(t.capstones[0].doc_options.review.second.status, 'superseded');
  assertEquals(t.capstones[0].status, 'approved');
});

Deno.test('لوحة الراعي ورابطه: علامة floor معلقة تمنع التنازل والدعوة', async () => {
  world({ settings: { sponsor_endorsement: true }, cap: { status: 'accepted', score: 80, scores: ONE_LOW, reviewed_at: '2026-12-01T00:00:00Z', doc_options: { review: { second: FLOOR_MARK } } } });
  await assertRejects(() => withNet(() => X.adminSponsor(admin, { participant_id: P, waive: 'سبب كافٍ للاعتماد دون تأييد' })), Error);
  // وبلا floor (علامة مطوية) يمضي التنازل
  const t = world({ settings: { sponsor_endorsement: true }, cap: { status: 'accepted', score: 80, scores: ALL(4), reviewed_at: '2026-12-01T00:00:00Z', doc_options: { review: { second: { ...FLOOR_MARK, status: 'superseded' } } } } });
  await withNet(() => X.adminSponsor(admin, { participant_id: P, waive: 'سبب كافٍ للاعتماد دون تأييد' }));
  assertEquals(t.capstones[0].status, 'approved');
});

Deno.test('الأهلية: علامة floor على وثيقة معتمدة (بعد إعادة تقييم) تؤهل الإسناد ولا القرار', async () => {
  world({ cap: { status: 'approved', score: 80, scores: ONE_LOW, doc_options: { review: { second: FLOOR_MARK } } } });
  const g: any = await S.secondPanelFor({ id: P }, { status: 'approved', doc_options: { review: { second: FLOOR_MARK } } }, { second_opinion: false });
  assert(g);
  assertEquals([g.eligible, g.can_decide], [true, false]);
  assertEquals(g.triggers.map((x: Row) => x.key), ['borderline', 'floor']);
});

Deno.test('الإسناد يتحمل القيد القديم: 23514 لـfloor يُعاد بلا floor', async () => {
  const t = world({
    cap: { status: 'accepted', score: 80, scores: ONE_LOW, reviewed_at: '2026-12-01T00:00:00Z', doc_options: { review: { second: FLOOR_MARK } } },
    fail: (tb, op) => (tb === 'capstone_second_opinions' && op.kind === 'insert' && (op.value?.triggers || []).includes('floor')
      ? { code: '23514', message: 'new row violates check constraint "capstone_second_opinions_triggers_check"' } : null),
  });
  t.capstone_assessments.push({ id: U(980050), participant_id: P, version_id: V1, kind: 'expert', decision: 'accept', author: 'a@example.sa', scores: ONE_LOW, created_at: '2026-12-01T00:00:00Z' });
  const real = console.error; console.error = () => {};
  try { await withNet(() => S.adminSecondRequest(admin, { participant_id: P, expert_id: E2 })); } finally { console.error = real; }
  assertEquals(t.capstone_second_opinions.length, 1);
  assertEquals(t.capstone_second_opinions[0].triggers, ['borderline']);
});

Deno.test('إعادة التقييم في قبول تحديث جوهري: درجة لا ترسب بالحد تطوي علامة floor المعلقة في الكتابة نفسها', async () => {
  const t = world({ cap: { status: 'approved', score: 80, scores: ONE_LOW, approved_at: '2026-11-10T00:00:00Z', snapshot: { meta: { version: 1 }, summary: 'خ', sections: [], issued: { fingerprint: 'AAAA-BBBB-CCCC-DDDD' } },
    pending_update: { reason: 'سبب كافٍ للطلب', at: '2026-12-02T00:00:00Z', by: 'participant', sent_at: '2026-12-02T00:00:00Z', base: {} }, doc_options: { review: { second: FLOOR_MARK } } } });
  t.cohorts[0].ends_on = '2099-12-31';
  await withNet(() => X.coreUpdateDecide({ email: 'a@example.sa' }, { participant_id: P, decision: 'accept', regrade: true, scores: ALL(4), reason: 'قرار إداري موثق' }, 'admin'));
  assertEquals(t.capstones[0].pending_update, null);
  assertEquals(t.capstones[0].doc_options.review.second.status, 'superseded');
});
