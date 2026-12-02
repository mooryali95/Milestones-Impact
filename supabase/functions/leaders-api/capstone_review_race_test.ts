// القرار التفاؤلي في وثيقة المبادرة (تصور صفحة المبادرات، المرحلة 1أ): قرار سبقه غيره بين القراءة والكتابة يُرد 409 stale ولا
// يُطمس، والاعتماد المكرر لا يمنح النقاط ولا يرسل البريد مرة ثانية، وتخطي المجدول صامت. السباق يُحاكى بقاعدة في الذاكرة:
// قبل كتابة القرار مباشرة يُكتب قرار «الآخر» على الصف، كما لو وصل طلبه أولًا
import './_test_env.ts';
import { assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake, withNet } from './_fake_db.ts';
const X = await import('./capstone.ts');
const { Fail } = await import('./core.ts');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(980001), C = U(980010);

// race: حالة يكتبها «الآخر» قبل أول كتابة لنا على الصف تحمل status (null: بلا سباق)
function world(status: string, race: string | null, extra: Row = {}) {
  const tables: Record<string, Row[]> = {
    participants: [{ id: P, full_name: 'قائد', email: 'p1@example.sa', is_demo: false, is_test: false, status: 'enrolled', organization_id: null }],
    capstones: [{ id: P, participant_id: P, status, revisions: 0, submitted_at: '2026-11-01T00:00:00Z', reviewed_at: '2026-11-02T00:00:00Z', score: 70, sponsor_status: null, doc_options: { review: { held_at: '2026-11-02T00:00:00Z' } }, ...extra }],
    cohorts: [{ id: C, name: 'العامة', is_default: true, organization_id: null, starts_on: '2026-01-01', ends_on: null, advisor_expert_id: null }],
    enrollments: [], cohort_group_members: [], cohort_groups: [], app_settings: [], model_submissions: [], programs: [], final_evaluations: [],
    audit_log: [], mail_events: [], mail_queue: [], participant_emails: [], participant_notifications: [], participant_mail_prefs: [], points_ledger: [], capstone_versions: [],
  };
  let raced = false;
  const w = installFake(tables, {
    embed: (t, r, all) => (t === 'capstones' ? { participants: all.participants.find((x) => x.id === r.participant_id) || null } : null),
    fail: (t, op) => {
      if (race && !raced && t === 'capstones' && op.kind === 'update' && op.value?.status) { raced = true; tables.capstones[0].status = race; }
      return null;
    },
  });
  return { tables, writes: (w as any)?.writes ?? [] };
}
const decisions = (t: Record<string, Row[]>) => t.audit_log.filter((x) => String(x.action).startsWith('capstone.')).map((x) => x.action);

Deno.test('قرار ثانٍ على الوثيقة نفسها: 409 stale برسالة «قرر غيرك للتو»، وقرار الأول باقٍ بلا تدقيق ولا بريد من الثاني', async () => {
  const { tables } = world('submitted', 'accepted');
  const e = await assertRejects(() => withNet(() => X.adminReview({ email: 'a2@x.sa', role: 'admin' } as any, { participant_id: P, decision: 'return', note: 'حسّن الفصل الثالث' })), Fail) as any;
  assertEquals([e.status, e.code, e.message], [409, 'stale', X.STALE_DECISION_AR]);
  assertEquals(tables.capstones[0].status, 'accepted');
  assertEquals(tables.capstones[0].reviewed_by ?? null, null);
  assertEquals(decisions(tables), []);
});

Deno.test('المجدول: وثيقة اعتمدها غيره بين العدّ والتنفيذ تُتخطى بصمت، فلا لقطة ولا نقاط ولا بريد ولا سطر ولا خطأ في السجل', async () => {
  const { tables } = world('accepted', 'approved');
  const errors: unknown[] = [];
  const real = console.error;
  console.error = (...a: unknown[]) => { errors.push(a); };
  try {
    const r = await withNet(async (calls) => { const out = await X.settleHeldAccepted(); assertEquals(calls.length, 0); return out; });
    assertEquals(r.approved, 0);
  } finally { console.error = real; }
  // لا سطر «capstone settle held» في السجل: التخطي ليس خطأ (سطور الإعداد الافتراضي للعالم الوهمي خارجه)
  assertEquals(errors.filter((a) => String((a as unknown[])[0]).includes('settle held')), []);
  assertEquals(tables.capstones[0].snapshot ?? null, null);
  assertEquals(tables.points_ledger.length, 0);
  assertEquals(tables.capstone_versions.length, 0);
  assertEquals(decisions(tables), []);
});

Deno.test('اعتماد المقبولة المعلقة من الإدارة: ما اعتُمد بين العدّ والتنفيذ يُتخطى ولا يُمنح ولا يُبلَّغ مرتين، والبقية تكمل', async () => {
  const { tables } = world('accepted', 'approved');
  const r: any = await withNet(async (calls) => { const out = await X.adminApprovePending({ email: 'a@x.sa', role: 'admin' } as any, { dry: false }); assertEquals(calls.length, 0); return out; });
  assertEquals(r.approved, 0);
  assertEquals(tables.points_ledger.length, 0);
  assertEquals(decisions(tables), []);
});
