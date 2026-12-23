// شهادة لكل برنامج (المرحلة 1، اعتماد المالك 2026-12-23): قرار في برنامج لا يمس شهادة برنامج آخر، ومن أنهى برنامجين له شهادتان،
// وشهادة الأول بدفعتها وتواريخها ولو صدرت أو صُحّحت بعد انتقال صاحبها. بقاعدة في الذاكرة (_fake_db.ts)
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { type FakeOpts, installFake } from './_fake_db.ts';
const Z = await import('./certificates.ts');
const { Fail } = await import('./core.ts');

type Row = Record<string, any>;
const P = 'person-1', A = 'program-a', B = 'program-b';
Deno.env.set('LEADERS_CERT_SIGNING_KEY', 'k1-'.padEnd(40, 'a'));
Deno.env.set('LEADERS_CERT_KEY_ID', 'k1');

const cert = (id: string, program: string | null, over: Row = {}) => ({
  id, participant_id: P, serial: `MI-LDR-2026-${id.toUpperCase()}`, status: 'valid', issued_at: '2026-06-01T00:00:00Z', revoked_at: null, revoke_reason: null, replaced_by: null,
  snapshot: { serial: `MI-LDR-2026-${id.toUpperCase()}`, name_ar: 'سارة', program_ar: 'برنامج أ', program_en: 'A', hours: 40, start: '2026-03-01', end: '2026-05-30', cohort_ar: 'دفعة الربيع',
    ...(program ? { kind: 'completion_success', decision: 'pass', formula_version: 3, program_id: program } : {}) },
  ...over,
});
const final = (program_id: string, decided_at: string, decision = 'pass') => ({ participant_id: P, program_id, status: 'approved', decision, decided_at, snapshot: { decision, config_version: 3 }, programs: { name: program_id } });
function world(over: Record<string, Row[]> = {}, opts: FakeOpts = {}) {
  const t: Record<string, Row[]> = {
    certificate_settings: [{ id: 1, enabled: true, program_ar: 'الاسم العام', program_en: 'General', hours: null, signatory: null }],
    participants: [{ id: P, full_name: 'سارة أحمد', name_en: null, email: null, is_demo: false, organization_id: null, created_at: '2026-01-01T00:00:00Z', name_confirmed_at: '2026-05-30T00:00:00Z', name_locked_at: null }],
    programs: [{ id: A, name: 'برنامج أ', is_default: true, cert: { program_ar: 'برنامج أ', hours: 40 } }, { id: B, name: 'برنامج ب', is_default: false, cert: { program_ar: 'برنامج ب', hours: 12 } }],
    cohorts: [
      { id: 'ca', name: 'دفعة الربيع', program_id: A, is_default: false, starts_on: '2026-03-01', ends_on: '2026-05-30', content_release: 'rel-a' },
      { id: 'cb', name: 'دفعة الخريف', program_id: B, is_default: false, starts_on: '2026-09-01', ends_on: '2026-11-30', content_release: 'rel-b' },
    ],
    enrollments: [
      { id: 'e1', participant_id: P, cohort_id: 'ca', status: 'withdrawn', created_at: '2026-02-01T00:00:00Z' },
      { id: 'e2', participant_id: P, cohort_id: 'cb', status: 'active', created_at: '2026-08-01T00:00:00Z' },
    ],
    certificates: [], final_evaluations: [], placements: [], audit_log: [], ...over,
  };
  installFake(t, opts);
  return t;
}
const states = (t: Record<string, Row[]>) => Object.fromEntries(t.certificates.map((c) => [c.id, c.status]));
const pass = (program_id: string) => ({ decision: 'pass', formula_version: 3, program_id });

Deno.test('عدم اجتياز برنامج ثانٍ لا يلغي شهادة الأول، وعدم اجتيازه هو يلغي شهادته وحدها', async () => {
  const t = world({ certificates: [cert('a1', A), cert('b1', B)] });
  assertEquals(await Z.onFinalApproved(P, { decision: 'fail', program_id: B }, 'x@example.sa'), null);
  assertEquals(states(t), { a1: 'valid', b1: 'revoked' });
});

Deno.test('اجتياز برنامج ثانٍ يصدر شهادته بدفعته، وتبقى شهادة الأول سارية', async () => {
  const t = world({ certificates: [cert('a1', A)] });
  const r: any = await Z.onFinalApproved(P, pass(B), 'x@example.sa');
  assert(r.serial);
  const fresh = t.certificates[1];
  assertEquals([t.certificates[0].status, fresh.snapshot.program_id, fresh.snapshot.program_ar, fresh.snapshot.cohort_ar, fresh.snapshot.hours, fresh.snapshot.start, fresh.snapshot.content_release],
    ['valid', B, 'برنامج ب', 'دفعة الخريف', 12, '2026-09-01', 'rel-b']);
  // واعتماد ثانٍ للبرنامج نفسه لا يصدر ثالثة
  t.certificates[1].status = 'valid';
  assertEquals(await Z.onFinalApproved(P, pass(B), 'x@example.sa'), null);
  assertEquals(t.certificates.length, 2);
});

Deno.test('إعادة فتح ختامي برنامج تعلّق شهادته وحدها', async () => {
  const t = world({ certificates: [cert('a1', A), cert('b1', B)] });
  await Z.suspendForReopen(P, 'x@example.sa', 'تصحيح', B);
  assertEquals(states(t), { a1: 'valid', b1: 'suspended' });
});

Deno.test('شهادة قديمة بلا برنامج: يُشتق برنامجها من ختاميها فلا تُلغى بغيره، وإن لم يُعرف بقي السلوك السابق', async () => {
  const known = world({ certificates: [cert('old', null)], final_evaluations: [final(A, '2026-05-31T00:00:00Z'), final(B, '2026-12-01T00:00:00Z', 'fail')] });
  await Z.onFinalApproved(P, { decision: 'fail', program_id: B }, 'x@example.sa');
  assertEquals(states(known), { old: 'valid' });
  const r: any = await Z.onFinalApproved(P, pass(B), 'x@example.sa');
  assert(r.serial);
  assertEquals(known.certificates[0].status, 'valid');
  const unknown = world({ certificates: [cert('old', null)] });
  assertEquals(await Z.onFinalApproved(P, pass(B), 'x@example.sa'), null);
  await Z.onFinalApproved(P, { decision: 'fail', program_id: B }, 'x@example.sa');
  assertEquals(states(unknown), { old: 'revoked' });
});

// الفهرس القديم (قبل 20261223120000) يرفض السارية الثانية: تعذّر معلن لا null صامت، فلا يَعِد البريد بشهادة
const oneValid: FakeOpts = { fail: (table, op) => (table === 'certificates' && op.kind === 'insert' ? { code: '23505', message: 'duplicate key value violates unique constraint "certificates_one_valid"' } : null) };
Deno.test('الفهرس القديم يمنع شهادة البرنامج الثاني: يُرفع خطأ، وسباق البرنامج نفسه يبقى بلا خطأ', async () => {
  const t = world({ certificates: [cert('a1', A)] }, oneValid);
  const e: any = await assertRejects(() => Z.onFinalApproved(P, pass(B), 'x@example.sa'), Fail);
  assertEquals(e.code, 'cert_index_old');
  assertEquals(states(t), { a1: 'valid' });
  // السباق: السارية للبرنامج نفسه تظهر بين القراءة والإدراج
  const race = world({}, { fail: (table, op) => {
    if (table !== 'certificates' || op.kind !== 'insert') return null;
    race.certificates.push(cert('b1', B));
    return oneValid.fail!(table, op);
  } });
  assertEquals(await Z.onFinalApproved(P, pass(B), 'x@example.sa'), null);
});

Deno.test('تأكيد الاسم يصدر شهادة كل برنامج معتمد بدفعته، وشهادة الأول بعد انتقال صاحبها تحمل دفعته وتواريخه وساعاته', async () => {
  const t = world({ final_evaluations: [final(B, '2026-12-01T00:00:00Z'), final(A, '2026-05-31T00:00:00Z')] });
  const r: any = await Z.issueAfterNameConfirm(P);
  assertEquals(t.certificates.map((c) => [c.snapshot.program_id, c.snapshot.program_ar, c.snapshot.cohort_ar, c.snapshot.start, c.snapshot.end, c.snapshot.hours, c.snapshot.content_release]), [
    [A, 'برنامج أ', 'دفعة الربيع', '2026-03-01', '2026-05-30', 40, 'rel-a'],
    [B, 'برنامج ب', 'دفعة الخريف', '2026-09-01', '2026-11-30', 12, 'rel-b'],
  ]);
  assertEquals(r.serial, t.certificates[1].serial);
});

Deno.test('تأكيد الاسم: شهادة أُلغيت في برنامج لا تعود، ولا تمنع شهادة الآخر', async () => {
  const t = world({ final_evaluations: [final(A, '2026-05-31T00:00:00Z'), final(B, '2026-12-01T00:00:00Z')], certificates: [cert('a1', A, { status: 'revoked', revoked_at: '2026-07-01T00:00:00Z', revoke_reason: 'استرداد الرسوم' })] });
  await Z.issueAfterNameConfirm(P);
  assertEquals(t.certificates.map((c) => [c.snapshot.program_id, c.status ?? 'new']), [[A, 'revoked'], [B, 'new']]);
});

Deno.test('تصحيح شهادة الأول بعد الانتقال: الاسم وحده يتغير، والدفعة والبرنامج والتواريخ والساعات كما صدرت', async () => {
  const t = world({ certificates: [cert('a1', A), cert('b1', B)] });
  await Z.reissue({ email: 'x@example.sa' }, { id: 'a1', reason: 'تصحيح الاسم', name_ar: 'سارة أحمد العلي' });
  const fresh = t.certificates[2].snapshot, old = t.certificates[0].snapshot;
  assertEquals([t.certificates[0].status, t.certificates[1].status, fresh.name_ar], ['replaced', 'valid', 'سارة أحمد العلي']);
  for (const k of ['program_ar', 'program_en', 'hours', 'start', 'end', 'cohort_ar', 'program_id', 'decision', 'formula_version']) assertEquals(fresh[k], old[k], k);
  assert(t.certificates[2].signature.startsWith('k1:'));
});

Deno.test('استرداد رسم البرنامج الثاني يلغي ما صدر بعد دفعه وحده، والوقت المجهول يلغي كما كان', async () => {
  const both = () => world({ certificates: [cert('a1', A), cert('b1', B, { issued_at: '2026-12-01T00:00:00Z' })] });
  let t = both();
  await Z.revokeForRefund(P, '2026-08-01T00:00:00Z');
  assertEquals(states(t), { a1: 'valid', b1: 'revoked' });
  t = both();
  await Z.revokeForRefund(P);
  assertEquals(states(t), { a1: 'revoked', b1: 'revoked' });
});

Deno.test('للمشارك: الأحدث في الحقل نفسه، والقائمة بكل السارية، والملغاة ليست فيها', async () => {
  world({ certificates: [cert('a1', A), cert('b1', B, { issued_at: '2026-12-01T00:00:00Z' }), cert('x1', 'program-c', { status: 'revoked', issued_at: '2026-12-02T00:00:00Z' })] });
  const r: any = await Z.mine({ id: P, name_locked_at: 'x' });
  assertEquals([r.certificate.serial, r.certificates.map((c: any) => c.serial)], ['MI-LDR-2026-B1', ['MI-LDR-2026-B1', 'MI-LDR-2026-A1']]);
  world();
  assertEquals(await Z.mine({ id: P }), { success: true, certificate: null, certificates: [], name_locked: false } as any);
});

Deno.test('«لم تصدر شهاداتهم»: شهادة الأول لا تُخرجه من انتظار شهادة الثاني', async () => {
  const people = { full_name: 'سارة', name_confirmed_at: '2026-05-30T00:00:00Z', is_demo: false };
  world({ certificates: [{ ...cert('a1', A) }], final_evaluations: [{ ...final(A, '2026-05-31T00:00:00Z'), participants: people }, { ...final(B, '2026-12-01T00:00:00Z'), participants: people }] });
  assertEquals((await Z.heldCertificates()).map((h: any) => [h.participant_id, h.program, h.awaiting_name]), [[P, B, false]]);
});
