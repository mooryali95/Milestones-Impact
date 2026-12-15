// متابعة الفصل في صفحة المبادرة (المرحلة 5، 2026-12-15): «علّمه مقروءًا» يكتب وقت القراءة وحده فلا يمسح الملاحظة ولا التقدير،
// والملاحظة وحدها لا تمسح التقدير، وكلاهما لفصول الوثيقة وحدها، و«عرض فقط» لا يكتب، ولا بريد للقراءة. قاعدة في الذاكرة وشبكة محاكاة
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
const { installFake, withNet, resendCalls } = await import('./_fake_db.ts');
const { CONFIG } = await import('./core.ts');
const A = await import('./admin.ts');
const { chapterSinceView, noteAuthorOf, noteByView } = await import('./chapter-follow.js');

const ADMIN = { email: 'admin@x.sa', role: 'super_admin', method: 'passkey' } as any;
const VIEWER = { email: 'v@x.sa', role: 'viewer', method: 'passkey' } as any;
const P1 = { id: 'p1', full_name: 'سارة', email: 'sara@x.sa', organization_id: null, is_demo: false };
const CH = { id: 'm-raid', key: 'raid', title_ar: 'سجل المخاطر', capstone_sort: 5 };
const CARD = { id: 'm-card', key: 'initiative-charter', title_ar: 'بطاقة المبادرة', capstone_sort: 1 };
const PLAIN = { id: 'm-x', key: 'model-x', title_ar: 'نموذج', capstone_sort: null };
const world = () => ({
  audit_log: [] as any[], participants: [P1], points_ledger: [] as any[], notifications: [] as any[], expert_notes: [] as any[],
  learning_models: [CH, CARD, PLAIN],
  model_submissions: [
    { id: 's1', participant_id: 'p1', model_id: 'm-raid', status: 'reviewed', rating: 3, bonus: 10, feedback_ar: 'أضف مالكًا لكل خطر', reviewed_at: '2026-12-01T00:00:00Z', reviewed_by: 'mona@x.sa', learning_models: CH, participants: P1 },
    { id: 's2', participant_id: 'p1', model_id: 'm-card', status: 'submitted', learning_models: CARD, participants: P1 },
    { id: 's3', participant_id: 'p1', model_id: 'm-x', status: 'submitted', learning_models: PLAIN, participants: P1 },
  ],
});
const saved = { resendKey: CONFIG.resendKey };
const settle = () => new Promise((r) => setTimeout(r, 50));

Deno.test('علّمه مقروءًا: وقت القراءة وحده، والملاحظة والتقدير والنقاط باقية، ولا بريد، وسطر السجل بلا ملاحظة', async () => {
  Object.assign(CONFIG, { resendKey: 're_test' });
  const f = installFake(world());
  try {
    await withNet(async (calls) => {
      const r = await A.reviewSubmission(ADMIN, { id: 's1', status: 'reviewed', mark_read: true }); await settle();
      assert((r as any).success);
      const s = f.tables.model_submissions[0];
      assertEquals([s.feedback_ar, s.rating, s.bonus, s.reviewed_by], ['أضف مالكًا لكل خطر', 3, 10, 'admin@x.sa']);
      assert(s.reviewed_at > '2026-12-01T00:00:00Z');
      assertEquals(resendCalls(calls).length, 0);
      const e = f.tables.audit_log.at(-1) as any;
      assertEquals([e.action, e.after.has_note, e.after.read_only], ['submission.review', false, true]);
      // كاتب الملاحظة لا يُنسب إلى من علّمه مقروءًا: لا سجل لكتابتها هنا فيبقى غير معروف («ملاحظة الخبير» بلا اسم)
      assertEquals(noteAuthorOf([...f.tables.audit_log].reverse(), s)?.by, null);
    });
  } finally { f.restore(); Object.assign(CONFIG, saved); }
});

Deno.test('الملاحظة وحدها (note_only) لا تمسح التقدير، وحذفها بنص فارغ، والسجل يحمل has_note', async () => {
  const f = installFake(world());
  try {
    await withNet(async () => {
      await A.reviewSubmission(ADMIN, { id: 's1', status: 'reviewed', feedback: 'ملاحظة جديدة', note_only: true }); await settle();
      const s = f.tables.model_submissions[0];
      assertEquals([s.feedback_ar, s.rating, s.bonus], ['ملاحظة جديدة', 3, 10]);
      assertEquals((f.tables.audit_log.at(-1) as any).after.has_note, true);
      await A.reviewSubmission(ADMIN, { id: 's1', status: 'reviewed', feedback: '', note_only: true }); await settle();
      assertEquals([s.feedback_ar, s.rating], [null, 3]);
      assertEquals((f.tables.audit_log.at(-1) as any).after.has_note, false);
    });
  } finally { f.restore(); }
});

Deno.test('القراءة وحدها والملاحظة وحدها لفصول الوثيقة: البطاقة والنموذج يُرفضان بلا أثر، و«عرض فقط» لا يكتب', async () => {
  const f = installFake(world());
  try {
    await withNet(async () => {
      for (const id of ['s2', 's3']) {
        await assertRejects(() => A.reviewSubmission(ADMIN, { id, status: 'reviewed', mark_read: true }), Error);
        await assertRejects(() => A.reviewSubmission(ADMIN, { id, status: 'reviewed', feedback: 'x', note_only: true }), Error);
      }
      assertEquals(f.tables.model_submissions[1].status, 'submitted');
      assertEquals(f.tables.model_submissions[2].status, 'submitted');
      await assertRejects(() => A.reviewSubmission(VIEWER, { id: 's1', status: 'reviewed', mark_read: true }), Error, 'للعرض فقط');
      assertEquals(f.tables.model_submissions[0].reviewed_by, 'mona@x.sa');
      assertEquals(f.tables.audit_log.length, 0);
    });
  } finally { f.restore(); }
});

Deno.test('السلوك القائم باقٍ: المراجعة بلا العلمين تكتب الملاحظة والتقدير كما كانت (بوابة الخبير)', async () => {
  const f = installFake(world());
  try {
    await withNet(async () => {
      await A.reviewSubmissionBy('mona@x.sa', 'system', { id: 's1', status: 'reviewed', feedback: 'أحسنت', rating: 4 }, 'advisor'); await settle();
      const s = f.tables.model_submissions[0];
      assertEquals([s.feedback_ar, s.rating, s.reviewed_by], ['أحسنت', 4, 'mona@x.sa']);
      assertEquals((f.tables.audit_log.at(-1) as any).after.has_note, true);
    });
  } finally { f.restore(); }
});

Deno.test('كاتب الملاحظة بلا بريد في الرد، وما تغيّر منذ النسخة المسلّمة لحقول الفصل وحده', () => {
  const people = new Map([['mona@x.sa', { name: 'د. منى', kind: 'expert' }]]);
  const ev = [
    { actor: 'admin@x.sa', created_at: '2026-12-10', after: { has_note: false, read_only: true, as: 'admin' } },
    { actor: 'mona@x.sa', created_at: '2026-12-05', after: { has_note: true, as: 'advisor' } },
  ];
  const sub = { feedback_ar: 'x', reviewed_by: 'admin@x.sa', reviewed_at: '2026-12-10' };
  const v = noteByView(noteAuthorOf(ev, sub), people as any, 'admin@x.sa');
  assertEquals(v, { kind: 'expert', name: 'د. منى', mine: false, at: '2026-12-05' });
  assert(!JSON.stringify(v).includes('@'));
  assertEquals(noteAuthorOf([], sub)?.by, 'admin@x.sa');
  assertEquals(noteByView({ by: 'a@x.sa', as: 'admin', at: null }, people as any, 'A@x.sa'), { kind: 'admin', name: null, mine: true, at: null });
  const snap = (val: string) => ({ summary: 's', sections: [{ key: 'k', title: 'K', fields: [{ key: 'f', label: 'F', value: val }, { key: 'g', label: 'G', value: 'ثابت' }] }, { key: 'o', fields: [{ key: 'z', value: val }] }] });
  const r = chapterSinceView({ version: 3, created_at: 'd', snapshot: snap('قديم') }, snap('جديد'), 'k');
  assertEquals(r, { from: { version: 3, at: 'd' }, fields: [{ key: 'f', label: 'F', before: 'قديم', after: 'جديد' }] });
  assertEquals(chapterSinceView(null, snap('x'), 'k'), { from: null, fields: [] });
});

Deno.test('noteByView: unknown author is neutral, never an expert or another person', () => {
  assertEquals(noteByView({ by: null, as: null, at: null }, new Map() as any, 'a@x.sa'), { kind: 'unknown', name: null, mine: false, at: null });
});
