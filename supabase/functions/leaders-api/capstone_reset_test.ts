// تصفير المبادرة المؤرشف (قرار المالك 2026-11-30، الخيار ب): الأرشيف قبل الحذف، وتأكيد الاسم، ونماذج المكتبة والنقاط لا تُمس.
// بقاعدة في الذاكرة (_fake_db.ts)
import './_test_env.ts';
import { assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const A = await import('./admin.ts');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(950001), CH = U(950010), RAID = U(950011), AGREE = U(950012);
const admin = { email: 'owner@example.sa', role: 'super_admin' } as any;

function world() {
  const t: Record<string, Row[]> = {
    participants: [{ id: P, full_name: 'يحيى الأحمد' }],
    learning_models: [{ id: CH, key: 'initiative-charter', capstone_sort: null }, { id: RAID, key: 'raid', capstone_sort: 60 }, { id: AGREE, key: 'learning-agreement', capstone_sort: null }],
    model_submissions: [{ participant_id: P, model_id: CH, answers: { title: 'مكتب المشاريع' } }, { id: 's-raid', participant_id: P, model_id: RAID, answers: {} }, { id: 's-agree', participant_id: P, model_id: AGREE, answers: { project: 'س' } }],
    capstones: [{ participant_id: P, status: 'returned', revisions: 1 }],
    capstone_shares: [{ id: U(1), participant_id: P }], capstone_share_notes: [{ share_id: U(1), participant_id: P }],
    capstone_updates: [{ participant_id: P }], capstone_versions: [{ id: U(2), participant_id: P, version: 1 }],
    capstone_assessments: [{ participant_id: P, version_id: U(2), kind: 'expert', decision: 'return' }],
    capstone_change_requests: [{ id: U(3), participant_id: P, scope: 'chapters', chapters: ['raid'], status: 'open', version_id: U(2) }],
    // طلب تعديل البطاقة المعتمدة (المرحلة ب): يُؤرشف ويُحذف مع المبادرة
    card_reopen_requests: [{ id: U(4), participant_id: P, reason: 'تغيّر النطاق', status: 'approved', snapshot: { answers: {} } }],
    // الرأي الثاني وإسناد لجنة التحكيم وملاحظات الفصول: تُحذف بالتسلسل مع الوثيقة، فتدخل الأرشيف قبلها
    capstone_second_opinions: [{ id: U(5), participant_id: P, version_id: U(2), status: 'decided', outcome: 'keep' }, { id: U(6), participant_id: P, version_id: null, status: 'cancelled' }],
    panel_assignments: [{ id: U(7), participant_id: P, version_id: U(2), status: 'submitted' }],
    chapter_notes: [{ id: U(8), participant_id: P, submission_id: 's-raid', body: 'على فصل' }, { id: U(9), participant_id: P, submission_id: 's-agree', body: 'على اتفاق التعلم' }],
    points_ledger: [{ participant_id: P, points: 40 }], capstone_resets: [], audit_log: [],
  };
  installFake(t);
  return t;
}

Deno.test('تصفير المبادرة: الأرشيف كامل أولًا، ثم تُحذف أجزاء المبادرة وحدها', async () => {
  const t = world();
  const r: any = await A.resetInitiative(admin, { participant_id: P, confirm_name: ' يحيى الأحمد ' });
  assertEquals(r.counts, { capstone: 1, submissions: 2, card_reopen_requests: 1, capstone_share_notes: 1, capstone_shares: 1, capstone_updates: 1, capstone_assessments: 1, capstone_change_requests: 1, capstone_versions: 1, capstone_second_opinions: 2, panel_assignments: 1, chapter_notes: 1 });
  // سجل التقييمات يُؤرشف مع النسخ ثم يُحذف قبلها لأنه يشير إليها
  assertEquals(t.capstone_resets[0].archived.capstone_assessments.map((x: Row) => x.decision), ['return']);
  assertEquals(t.capstone_resets[0].archived.capstone_change_requests.map((x: Row) => x.status), ['open']);
  assertEquals(t.capstone_resets.length, 1);
  assertEquals(t.capstone_resets[0].archived.submissions.map((x: Row) => x.model_id).sort(), [CH, RAID].sort());
  assertEquals(t.capstone_resets[0].archived.capstone.status, 'returned');
  assertEquals(t.capstones.length + t.capstone_shares.length + t.capstone_share_notes.length + t.capstone_updates.length + t.capstone_assessments.length + t.capstone_change_requests.length + t.card_reopen_requests.length + t.capstone_versions.length, 0);
  const kept = t.capstone_resets[0].archived;
  assertEquals([kept.capstone_second_opinions.map((x: Row) => x.outcome ?? x.status), kept.panel_assignments.length, kept.chapter_notes.map((x: Row) => x.body)], [['keep', 'cancelled'], 1, ['على فصل']]);
  assertEquals([t.capstone_second_opinions.length, t.panel_assignments.length], [0, 0]);
  assertEquals(t.capstone_resets[0].archived.card_reopen_requests.map((x: Row) => x.status), ['approved']);
  // اتفاق التعلم (نموذج مكتبة لا فصل) والنقاط باقية
  assertEquals(t.model_submissions.map((x) => x.model_id), [AGREE]);
  assertEquals(t.points_ledger.length, 1);
  assertEquals(t.audit_log.map((x) => x.action), ['capstone.reset']);
});

Deno.test('اسم لا يطابق: لا أرشيف ولا حذف', async () => {
  const t = world();
  await assertRejects(() => A.resetInitiative(admin, { participant_id: P, confirm_name: 'يحيى' }));
  assertEquals([t.capstone_resets.length, t.capstones.length, t.model_submissions.length], [0, 1, 3]);
});

Deno.test('مبادرة فارغة: لا أرشيف ولا سطر سجل', async () => {
  const t = world();
  for (const k of ['capstone_second_opinions', 'panel_assignments', 'model_submissions', 'capstones', 'capstone_shares', 'capstone_share_notes', 'capstone_updates', 'capstone_assessments', 'capstone_change_requests', 'card_reopen_requests', 'capstone_versions']) t[k].length = 0;
  const r: any = await A.resetInitiative(admin, { participant_id: P, confirm_name: 'يحيى الأحمد' });
  assertEquals([r.empty, t.capstone_resets.length, t.audit_log.length], [true, 0, 0]);
});

Deno.test('قبل ترحيل سجل التقييمات: التصفير يعمل ويعدّه فارغًا', async () => {
  const t = world();
  delete t.capstone_assessments;
  delete t.capstone_change_requests;
  const missing = new Set(['capstone_assessments', 'capstone_change_requests']);
  installFake(t, { fail: (table) => (missing.has(table) ? { code: 'PGRST205', message: `relation ${table} not found` } : null) });
  const r: any = await A.resetInitiative(admin, { participant_id: P, confirm_name: 'يحيى الأحمد' });
  assertEquals([r.counts.capstone_assessments, r.counts.capstone_change_requests, r.counts.capstone_versions, t.capstone_versions.length], [0, 0, 1, 0]);
});
