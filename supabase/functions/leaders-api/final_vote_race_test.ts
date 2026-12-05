// تصور قرار الشهادة، المرحلة 1 (DB-N02): اعتماد التقييم الختامي وإعادته وسحبه وإعادة فتحه كتابات مشروطة بالصف كما قُرئ.
// إعادة إنتاج repro-final-vote-race: السباق يُحقن كما في capstone_review_race_test.ts، كتابة «الآخر» على الصف قبل كتابتنا مباشرة.
// قبل الإصلاح كانت الحالات الثلاث تكتب قرارًا متناقضًا (شهادة سارية بقرار لم يُعتمد، أو صوت ضائع)؛ بعده يُرد الثاني 409 stale
import './_test_env.ts';
import { assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake, withNet } from './_fake_db.ts';
const F = await import('./final.ts');
const { Fail } = await import('./core.ts');
const C = await import('./capstone.ts');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(990001), PROG = U(990002);
const T0 = '2026-12-05T10:00:00.000Z';

type Hook = (t: string, op: any) => { code?: string; message: string } | null;
const seen = { raced: false };
function world(record: Row, race: ((r: Row) => void) | null, cfg: Row | null = null, extra: Hook | null = null) {
  const tables: Record<string, Row[]> = {
    participants: [{ id: P, full_name: 'قائد', email: 'p1@example.sa', is_demo: false, is_test: false, status: 'active', organization_id: null }],
    programs: [{ id: PROG, name: 'البرنامج', is_default: true, final_eval: cfg }],
    final_evaluations: [{ participant_id: P, program_id: PROG, adjust: {}, score: 75, decision: 'pass', status: 'pending', votes: [], submitted_by: 'e1@example.sa', submitted_at: T0, updated_at: T0,
      snapshot: { decision: 'pass', score: 75, config_version: 1, large_adjust: false }, ...record }],
    certificate_decision_log: [], certificates: [], capstones: [], assessments: [], audit_log: [], mail_events: [], mail_queue: [], participant_emails: [], points_ledger: [],
    enrollments: [], cohorts: [], app_settings: [], consent_events: [], participant_notifications: [],
  };
  let raced = false;
  seen.raced = false;
  installFake(tables, {
    fail: (t, op) => {
      if (race && !raced && t === 'final_evaluations' && (op.kind === 'update' || op.kind === 'upsert')) { raced = true; seen.raced = true; race(tables.final_evaluations[0]); }
      return extra?.(t, op) ?? null;
    },
  });
  return tables;
}
const stale = (e: any) => [e.status, e.code, e.message];

Deno.test('سحب وتعديل أثناء الاعتماد: الاعتماد يُرد 409، فلا شهادة ولا تغيير لحال المشارك ولا سطر قرار', async () => {
  const t = world({}, (r) => Object.assign(r, { status: 'draft', decision: 'fail', score: 41, snapshot: null, updated_at: '2026-12-05T10:00:01.000Z' }));
  const e = await assertRejects(() => withNet(() => F.vote({ email: 'e2@example.sa' } as any, { participant_id: P, vote: 'approve' })), Fail) as any;
  assertEquals(stale(e), [409, 'stale', C.STALE_DECISION_AR]);
  assertEquals([t.final_evaluations[0].status, t.final_evaluations[0].decision], ['draft', 'fail']);
  assertEquals(t.participants[0].status, 'active');
  assertEquals(t.certificates.length, 0);
  assertEquals(t.certificate_decision_log.length, 0);
  assertEquals(t.audit_log.filter((x) => x.action === 'final.approve').length, 0);
});

Deno.test('إعادة متأخرة: عضو اعتمد في اللحظة نفسها، فالإعادة تُرد 409 ولا تطمس الاعتماد', async () => {
  const t = world({}, (r) => Object.assign(r, { status: 'approved', votes: [{ by: 'e3@example.sa', vote: 'approve' }], decided_at: T0, updated_at: '2026-12-05T10:00:01.000Z' }));
  const e = await assertRejects(() => withNet(() => F.vote({ email: 'e2@example.sa' } as any, { participant_id: P, vote: 'return', note: 'الأدلة ناقصة في البعد الثاني' })), Fail) as any;
  assertEquals(stale(e)[0], 409);
  assertEquals(t.final_evaluations[0].status, 'approved');
  assertEquals(t.final_evaluations[0].votes.map((v: Row) => v.by), ['e3@example.sa']);
});

Deno.test('صوت ضائع في اللجنة: صوت متزامن لا يطمس صوتًا سبقه', async () => {
  const cfg = { approval: 'committee_majority', committee: ['e2@example.sa', 'e3@example.sa', 'e4@example.sa'], committee_size: 3 };
  const t = world({}, (r) => Object.assign(r, { votes: [{ by: 'e3@example.sa', vote: 'return', note: 'سبب الإعادة هنا' }], updated_at: '2026-12-05T10:00:01.000Z' }), cfg);
  const e = await assertRejects(() => withNet(() => F.vote({ email: 'e2@example.sa' } as any, { participant_id: P, vote: 'approve' })), Fail) as any;
  assertEquals(stale(e), [409, 'stale', C.STALE_DECISION_AR]);
  assertEquals(seen.raced, true);
  assertEquals(t.final_evaluations[0].votes.map((v: Row) => v.by), ['e3@example.sa']);
});

Deno.test('سحب المقيّم بعد اعتماد سبقه: الحفظ يُرد 409 ولا يعيد المعتمد مسودة', async () => {
  const t = world({}, (r) => Object.assign(r, { status: 'approved', decided_at: T0, updated_at: '2026-12-05T10:00:01.000Z' }));
  const e = await assertRejects(() => withNet(() => F.save({ email: 'e1@example.sa' } as any, { participant_id: P, adjust: {} })), Fail) as any;
  assertEquals(stale(e), [409, 'stale', F.FINAL_SAVE_STALE_AR]);
  assertEquals(seen.raced, true);
  assertEquals(t.final_evaluations[0].status, 'approved');
});

Deno.test('بلا سباق: الاعتماد يُكتب ومعه سطر واحد في سجل القرار بالمعرّفات، وإعادة الفتح سطر ثانٍ', async () => {
  const t = world({}, null);
  const r: any = await withNet(() => F.vote({ email: 'E2@example.sa' } as any, { participant_id: P, vote: 'approve' }));
  assertEquals(r.status, 'approved');
  assertEquals(t.final_evaluations[0].status, 'approved');
  assertEquals(t.certificate_decision_log.length, 1);
  const d = t.certificate_decision_log[0];
  assertEquals([d.kind, d.decision, d.method, d.evaluated_by, d.approved_by, d.self_approved, d.formula_version], ['approve', 'pass', 'expert', 'e1@example.sa', ['e2@example.sa'], false, 1]);
  assertEquals('full_name' in d || 'email' in d, false);
  await withNet(() => F.reopen({ email: 'admin@example.sa' } as any, { participant_id: P, note: 'إعادة فتح لتصحيح الدرجة' }));
  assertEquals(t.certificate_decision_log.map((x) => x.kind), ['approve', 'reopen']);
  assertEquals(t.final_evaluations[0].status, 'draft');
});

Deno.test('سجل القرار: اجتماع المقيّم والمعتمد في شخص يُسجَّل', () => {
  const row = F.decisionRow('approve', { participant_id: P, submitted_by: 'e1@example.sa', adjust: {}, decision: 'pass', score: 80, snapshot: { config_version: 2 } }, PROG, null, 'e1@example.sa', [{ by: 'e1@example.sa', vote: 'approve' }]);
  assertEquals(row.self_approved, true);
});

Deno.test('ترحيل سجل القرار: للإضافة وحدها: لا صلاحية تعديل ومحفز يرد التعديل', async () => {
  const sql = await Deno.readTextFile(new URL('../../migrations/20261205150000_leaders_certificate_decision_log.sql', import.meta.url));
  assertEquals(/grant select, insert, delete on leaders\.certificate_decision_log to service_role;/.test(sql), true);
  assertEquals(/before update on leaders\.certificate_decision_log/.test(sql), true);
  // دمج الحسابين: نقل participant_id وحده، لا صلاحية تعديل على الجدول كله
  assertEquals(/grant update \(participant_id\) on leaders\.certificate_decision_log to service_role;/.test(sql), true);
  assertEquals(/grant[^;(]*\bupdate\b(?!\s*\()[^;]*certificate_decision_log/i.test(sql), false);
  assertEquals(/\(to_jsonb\(new\) - 'participant_id'\) = \(to_jsonb\(old\) - 'participant_id'\)/.test(sql), true);
});

Deno.test('دمج حساب مكرر له سطر قرار: merge_participants تنقل كل جدول يشير إلى المشارك ديناميكيًا بأمر update، والصلاحية تكفيه', async () => {
  // لا قاعدة حية في الاختبار: نتحقق أن الدمج يكتشف الجداول من pg_constraint (فيشمل السجل بلا ذكر اسمه)، وأن صلاحية العمود ممنوحة
  const base = await Deno.readTextFile(new URL('../../schema/baseline.sql', import.meta.url));
  const merge = base.slice(base.indexOf('FUNCTION leaders.merge_participants('));
  assertEquals(/pg_constraint/.test(merge.slice(0, 20000)), true);
  assertEquals(/certificate_decision_log_participant_id_fkey FOREIGN KEY \(participant_id\) REFERENCES leaders\.participants\(id\)/.test(base), true);
  const sql = await Deno.readTextFile(new URL('../../migrations/20261205150000_leaders_certificate_decision_log.sql', import.meta.url));
  assertEquals(sql.includes('grant update (participant_id) on leaders.certificate_decision_log to service_role;'), true);
});

Deno.test('إعادة فتح متزامنة مع قرار: تُرد 409 ولا تُعلَّق شهادة ولا سطر قرار ولا تغيير لحال المشارك', async () => {
  const t = world({ status: 'approved', decided_at: T0 }, (r) => Object.assign(r, { votes: [{ by: 'e3@example.sa', vote: 'approve' }], updated_at: '2026-12-05T10:00:01.000Z' }));
  const e = await assertRejects(() => withNet(() => F.reopen({ email: 'admin@example.sa' } as any, { participant_id: P, note: 'إعادة فتح لتصحيح الدرجة' })), Fail) as any;
  assertEquals(stale(e), [409, 'stale', C.STALE_DECISION_AR]);
  assertEquals(seen.raced, true);
  assertEquals(t.final_evaluations[0].status, 'approved');
  assertEquals(t.certificate_decision_log.length, 0);
  assertEquals(t.participants[0].status, 'active');
});

const quiet = async <T>(f: () => Promise<T>, sink: unknown[][] = []) => { const real = console.error; console.error = (...a: unknown[]) => { sink.push(a); }; try { return await f(); } finally { console.error = real; } };

Deno.test('أول حفظين متزامنين: الثاني يصطدم بالمفتاح الفريد فيُرد 409 stale، وأي خطأ آخر لا يُحوَّل إلى stale', async () => {
  const t = world({}, null, null, (tb, op) => (tb === 'final_evaluations' && op.kind === 'insert' ? { code: '23505', message: 'duplicate key' } : null));
  t.final_evaluations.splice(0);
  const e = await assertRejects(() => quiet(() => withNet(() => F.save({ email: 'e1@example.sa' } as any, { participant_id: P, adjust: {} }))), Fail) as any;
  assertEquals(stale(e), [409, 'stale', F.FINAL_SAVE_STALE_AR]);
  const t2 = world({}, null, null, (tb, op) => (tb === 'final_evaluations' && op.kind === 'insert' ? { code: '08006', message: 'connection lost' } : null));
  t2.final_evaluations.splice(0);
  const e2 = await assertRejects(() => quiet(() => withNet(() => F.save({ email: 'e1@example.sa' } as any, { participant_id: P, adjust: {} }))), Fail) as any;
  assertEquals(e2.code === 'stale', false);
  assertEquals(e2.status, 500);
});

for (const [label, err, alerted] of [['خطأ عام', { code: '57014', message: 'timeout' }, true], ['الجدول غائب (قبل الترحيل)', { code: '42P01', message: 'relation does not exist' }, false]] as const) {
  Deno.test(`تعذّر سطر القرار (${label}): الاعتماد يمضي والشهادة تصدر، ولا يُرد القرار`, async () => {
    const t = world({}, null, null, (tb, op) => (tb === 'certificate_decision_log' && op.kind === 'insert' ? err : null));
    const logs: unknown[][] = [];
    const r: any = await quiet(() => withNet(() => F.vote({ email: 'e2@example.sa' } as any, { participant_id: P, vote: 'approve' })), logs);
    assertEquals(r.status, 'approved');
    assertEquals(t.final_evaluations[0].status, 'approved');
    assertEquals(!!r.certificate?.failed, false);
    assertEquals(t.certificate_decision_log.length, 0);
    assertEquals(logs.some((a) => String(a[0]).startsWith(alerted ? 'final: decision log' : 'final: certificate_decision_log missing')), true);
  });
}

Deno.test('سجل القرار يحفظ صفة من قرّر (المستشار من بوابة الخبير lead، والمدير افتراضيًا)', () => {
  const rec = { participant_id: P, submitted_by: 'e1@example.sa', adjust: {}, decision: 'pass', score: 80, snapshot: { config_version: 2 } };
  const asLead = F.decisionRow('approve', rec, PROG, null, 'e1@example.sa', [{ by: 'e1@example.sa', vote: 'approve' }], 'lead');
  if (asLead.decided_as !== 'lead') throw new Error('lead role not recorded');
  const asAdmin = F.decisionRow('reopen', rec, PROG, null, 'admin@example.sa');
  if (asAdmin.decided_as !== 'admin') throw new Error('admin default not recorded');
});

Deno.test('صوت المستشار من البوابة يُسجَّل decided_as = lead (قرار 8.6)', async () => {
  const { finalVoteActor } = await import('./file.ts');
  const t = world({}, null);
  await withNet(() => F.vote(finalVoteActor({ email: 'e2@example.sa' }) as any, { participant_id: P, vote: 'approve' }));
  assertEquals(t.final_evaluations[0].status, 'approved');
  assertEquals(t.certificate_decision_log.length, 1);
  assertEquals(t.certificate_decision_log[0].decided_as, 'lead');
});

Deno.test('من قيّم يشمل مقرر الوثيقة: اعتماد من قرر الوثيقة يُسجَّل self_approved', () => {
  const rec = { participant_id: P, submitted_by: 'e1@example.sa', adjust: {}, decision: 'pass', score: 80, snapshot: { config_version: 2 } };
  const votes = [{ by: 'doc@example.sa', vote: 'approve' }];
  assertEquals(F.decisionRow('approve', rec, PROG, null, 'doc@example.sa', votes, 'lead').self_approved, false);
  assertEquals(F.decisionRow('approve', rec, PROG, null, 'doc@example.sa', votes, 'lead', 'Doc@example.sa').self_approved, true);
  assertEquals(F.decisionRow('approve', rec, PROG, null, 'doc@example.sa', votes, 'lead', 'system').self_approved, false);
  assertEquals(F.decisionRow('approve', rec, PROG, null, 'doc@example.sa', votes, 'lead', 'doc@example.sa').evaluated_by, 'e1@example.sa');
});
