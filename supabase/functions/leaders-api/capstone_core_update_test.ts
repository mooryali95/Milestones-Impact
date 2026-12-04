// «اقترح تحديثًا» لفصول الجوهر بعد الاعتماد (تصور تعديل الوثيقة بعد التقديم، المرحلة 4، قرار المالك 2026-11-30)
// بقاعدة في الذاكرة (_fake_db.ts)
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const X = await import('./capstone.ts');
const PT = await import('./participant.ts');
const CU = await import('./capstone-core-update.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(950001), COH = U(950101);
const SNAP = { meta: { version: 1 }, summary: 'خلاصة', sections: [], issued: { fingerprint: 'AAAA-BBBB-CCCC-DDDD' } };
const p = { id: P, full_name: 'قائد', email: 'cu1@example.sa', is_demo: false, is_test: false, status: 'enrolled' };

function world(over: Row = {}, ends = '2099-12-31', versions: Row[] = []) {
  const tables: Record<string, Row[]> = {
    participants: [{ ...p }],
    capstones: [{ participant_id: P, status: 'approved', score: 82, scores: { a: 4 }, snapshot: SNAP, approved_at: '2026-10-01T00:00:00Z', pending_update: null, ...over }],
    capstone_versions: versions,
    enrollments: [{ participant_id: P, cohort_id: COH, status: 'active', created_at: '2026-01-01' }],
    cohorts: [{ id: COH, name: 'دفعة', is_default: false, ends_on: ends }],
    certificates: [{ id: U(1), participant_id: P, number: 'C-1' }],
    audit_log: [],
    learning_models: [],
    model_submissions: [],
  };
  installFake(tables);
  return tables;
}

Deno.test('المنطق الخالص: طلب واحد، وسبب إلزامي، ويُغلق بنهاية الدفعة، وبلا أرقام نسخ للمشارك', () => {
  const now = Date.parse('2026-11-30T10:00:00Z');
  assertEquals(CU.coreUpdateState({ status: 'approved', ends: '2026-12-31', now }).can_request, true);
  assertEquals(CU.coreUpdateState({ status: 'approved', pending: { reason: 'س' }, now }).reason, 'already');
  assertEquals(CU.coreUpdateState({ status: 'approved', ends: '2026-11-29', now }).reason, 'closed');
  assertEquals(CU.coreUpdateState({ status: 'approved', ends: '2026-11-30', now }).can_request, true, 'يوم النهاية من الدفعة');
  assertEquals(CU.coreUpdateState({ status: 'approved', used: 1, now }).reason, 'used');
  assertEquals(CU.coreUpdateState({ status: 'submitted', now }).can_request, false);
  // إعداد البرنامج (المرحلة 5): العدد يُقرأ منه، وغير revision_request يغلق الطلب الجديد ويبقي المعلق
  assertEquals(CU.coreUpdateState({ status: 'approved', used: 1, max: 2, now }).can_request, true);
  assertEquals(CU.coreUpdateState({ status: 'approved', max: 0, now }).reason, 'used');
  assertEquals(CU.coreUpdateState({ status: 'approved', edits: 'closing_only', now }).reason, 'off');
  assertEquals(CU.coreUpdateState({ status: 'approved', edits: 'off', now }).reason, 'off');
  assertEquals(CU.coreUpdateState({ status: 'approved', pending: { reason: 'س' }, edits: 'off', now }).editing, true);
  assertEquals(CU.coreUpdateState({ status: 'approved', pending: { reason: 'س', sent_at: 't' }, edits: 'off', now }).pending, true);
  assertEquals(CU.cleanReason('قصير'), null);
  assertEquals(CU.cleanReason('  تغيّر  نطاق المبادرة  '), 'تغيّر نطاق المبادرة');
  const v = CU.participantView({ can_request: false, pending: true, reason: 'already' });
  assertEquals(v, { can_request: false, pending: true, editing: false, pending_ar: 'لديك تحديث قيد المراجعة.' });
  assert(!/\d/.test(JSON.stringify(v)), 'لا رقم نسخة');
  assert(CU.coreEditable('approved', { reason: 'x' }) && !CU.coreEditable('approved', null) && !CU.coreEditable('submitted', { reason: 'x' }));
  // بعد «أرسل التحديث للمراجعة» تُقفل الفصول، ويقرر المستشار فيما أُرسل وحده، والإدارة في كل حال
  assert(!CU.coreEditable('approved', { reason: 'x', sent_at: 't' }));
  assertEquals(CU.coreUpdateState({ status: 'approved', pending: { reason: 'س' }, now }).editing, true);
  assertEquals(CU.coreUpdateState({ status: 'approved', pending: { reason: 'س', sent_at: 't' }, now }).pending, true);
  assertEquals(CU.decisionError({ decision: 'keep', pending: { reason: 'س' } }), 'none');
  assertEquals(CU.decisionError({ decision: 'keep', pending: { reason: 'س' }, admin: true }), null);
  // الإعادة إلى المعتمد: ما تغيّر من فصول الجوهر وحده، والختامي خارج الأساس
  const base = CU.coreBase([{ model_id: 'm1', key: 'k1', answers: { a: 1 } }, { model_id: 'm2', key: 'k2', answers: { b: 1 } }, { model_id: 'm3', key: 'end', answers: { c: 1 } }], 'خلاصة', ['end']);
  assertEquals(Object.keys(base.answers), ['m1', 'm2']);
  assertEquals(CU.restorePlan(base, [{ model_id: 'm1', answers: { a: 2 } }, { model_id: 'm2', answers: { b: 1 } }, { model_id: 'm3', answers: { c: 9 } }]), [{ model_id: 'm1', answers: { a: 1 } }]);
  assertEquals(CU.decisionError({ decision: 'keep', pending: null }), 'none');
  assertEquals(CU.decisionError({ decision: 'x', pending: { sent_at: 't' } }), 'decision');
  assertEquals(CU.decisionError({ decision: 'keep', pending: { sent_at: 't' }, regrade: true }), 'decision');
  assertEquals(CU.decisionError({ decision: 'accept', pending: { sent_at: 't' }, regrade: true, ended: true, admin: true }), 'regrade_closed');
  assertEquals(CU.decisionError({ decision: 'accept', pending: { sent_at: 't' }, ended: true }), 'expert_closed');
  assertEquals(CU.decisionError({ decision: 'accept', pending: { sent_at: 't' }, ended: true, admin: true }), null);
  assertEquals(CU.decisionError({ decision: 'keep', pending: { sent_at: 't' }, ended: true }), null);
  for (const s of Object.values(CU.CORE_UPDATE_AR)) assert(!/[–—]| - /.test(s as string), `بلا شرطات: ${s}`);
  for (const k of ['pending', 'pending_line', 'editing_line', 'sent', 'reason', 'already', 'used', 'off', 'closed']) assert((CU.CORE_UPDATE_AR as any)[k].endsWith('.'), `نقطة: ${k}`);
});

Deno.test('الطلب: السبب إلزامي، ويُكتب معلقًا واحدًا بتدقيق، والثاني يُرفض', async () => {
  const t = world();
  await assertRejects(() => X.requestCoreUpdate(p, { reason: 'قصير' }), Error, 'سبب');
  await X.requestCoreUpdate(p, { reason: 'تغيّر نطاق المبادرة بعد الاعتماد' }).catch(() => null);
  const c = t.capstones[0];
  assertEquals(c.pending_update.reason, 'تغيّر نطاق المبادرة بعد الاعتماد');
  assertEquals([c.status, c.score, c.snapshot.issued.fingerprint], ['approved', 82, 'AAAA-BBBB-CCCC-DDDD'], 'المعتمد والدرجة كما هما');
  assert(t.audit_log.some((r) => r.action === 'capstone.update-request'));
  await assertRejects(() => X.requestCoreUpdate(p, { reason: 'طلب ثانٍ أثناء الأول' }), Error, 'قيد المراجعة');
});

Deno.test('الطلب يُغلق بنهاية الدفعة، وبعد التحديث المتاح', async () => {
  world({}, '2020-01-01');
  await assertRejects(() => X.requestCoreUpdate(p, { reason: 'تغيّر نطاق المبادرة بعد الاعتماد' }), Error, 'انتهت دفعتك');
  world({}, '2099-12-31', [{ participant_id: P, version: 2, kind: 'update', fingerprint: 'X' }]);
  await assertRejects(() => X.requestCoreUpdate(p, { reason: 'تغيّر نطاق المبادرة بعد الاعتماد' }), Error, 'استُعمل');
});

Deno.test('الطلب المعلق يفتح فصول الجوهر نسخةَ عمل، وبلا طلب تبقى مقفلة', async () => {
  world();
  const pick = (e: any) => ({ status: e.status, pending: e.pending });
  assertEquals(pick(await PT.capstoneEdit(p)), { status: 'approved', pending: false });
  world({ pending_update: { reason: 'سبب كافٍ للطلب', at: 'x', by: 'participant' } });
  assertEquals(pick(await PT.capstoneEdit(p)), { status: 'approved', pending: true });
});

Deno.test('إبقاء المعتمدة: يفرغ الطلب ويعيد فصول الجوهر إلى نصها المعتمد، ولا يمس الدرجة ولا اللقطة ولا الشهادة', async () => {
  const base = { summary: 'خلاصة', answers: { M1: { goal: 'المعتمد' }, M2: { x: 1 } } };
  const t = world({ summary_ar: 'خلاصة معدلة', pending_update: { reason: 'سبب كافٍ للطلب', at: 'x', by: 'participant', sent_at: 'y', base } });
  t.model_submissions = [
    { participant_id: P, model_id: 'M1', answers: { goal: 'المقترح' } },
    { participant_id: P, model_id: 'M2', answers: { x: 1 } },
    { participant_id: P, model_id: 'M3', answers: { closing: 'ختامي' } },
  ];
  const r = await X.coreUpdateDecide({ email: 'adv@example.sa' }, { participant_id: P, decision: 'keep' }, 'advisor');
  assertEquals(r.decision, 'keep');
  const c = t.capstones[0];
  assertEquals([c.pending_update, c.score, c.snapshot.issued.fingerprint, c.summary_ar], [null, 82, 'AAAA-BBBB-CCCC-DDDD', 'خلاصة']);
  assertEquals(t.model_submissions.map((x) => x.answers), [{ goal: 'المعتمد' }, { x: 1 }, { closing: 'ختامي' }]);
  assert(!t.capstone_versions.some((v) => !v.outcome), 'لا نسخة معتمدة جديدة');
  assertEquals(t.certificates.length, 1);
  // سجل التقييمات (المرحلة صفر): القرار صف بلا درجات، مربوط بالمقترح المرفوض الذي قُرر فيه
  const kept = t.capstone_versions.find((v) => v.outcome === 'kept');
  assertEquals((t.capstone_assessments || []).map((a) => [a.kind, a.decision, a.scores, a.author_role, a.version_id === (kept?.id ?? null)]), [['expert', 'update_keep', null, 'advisor', true]]);
  const log = t.audit_log.find((x) => x.action === 'capstone.update-keep' && x.actor === 'adv@example.sa');
  assert(log && !JSON.stringify(log).includes('المعتمد"'), 'الأساس لا يُكتب في التدقيق');
  await assertRejects(() => X.coreUpdateDecide({ email: 'adv@example.sa' }, { participant_id: P, decision: 'keep' }, 'advisor'), Error, 'لا تحديث');
});

Deno.test('المستشار لا يقرر قبل الإرسال، والإرسال يقفل الفصول مرة واحدة', async () => {
  const t = world({ pending_update: { reason: 'سبب كافٍ للطلب', at: 'x', by: 'participant' } });
  await assertRejects(() => X.coreUpdateDecide({ email: 'adv@example.sa' }, { participant_id: P, decision: 'keep' }, 'advisor'), Error, 'لا تحديث');
  await X.sendCoreUpdate(p).catch(() => null);
  assert(t.capstones[0].pending_update.sent_at, 'أُرسل');
  assert(t.audit_log.some((r) => r.action === 'capstone.update-send'));
  assertEquals((await PT.capstoneEdit(p)).pending, false, 'مقفلة بعد الإرسال');
  await assertRejects(() => X.sendCoreUpdate(p), Error, 'لا تحديث مفتوح');
});

Deno.test('إشعار المراجع لا يُنشأ لطلب قُرر فيه قبل الإشعار', async () => {
  const t = world({ pending_update: { reason: 'سبب كافٍ للطلب', at: 'x', by: 'participant', sent_at: 'S1' } });
  t.capstones[0].pending_update = null;
  assertEquals(await X.coreRequestMail(p, 'S1'), false);
  t.capstones[0].pending_update = { reason: 'سبب', at: 'x', by: 'participant', sent_at: 'S2' };
  assertEquals(await X.coreRequestMail(p, 'S1'), false, 'إرسال أحدث يملك إشعاره');
});

Deno.test('قرار الإدارة بسبب إلزامي، والمستشار لا يعتمد بعد نهاية الدفعة، ولا إعادة تقييم بعدها', async () => {
  world({ pending_update: { reason: 'سبب كافٍ للطلب', at: 'x', by: 'participant', sent_at: 'y' } });
  await assertRejects(() => X.coreUpdateDecide({ email: 'a@example.sa' }, { participant_id: P, decision: 'keep' }, 'admin'), Error, 'سبب القرار');
  world({ pending_update: { reason: 'سبب كافٍ للطلب', at: 'x', by: 'participant', sent_at: 'y' } }, '2020-01-01');
  await assertRejects(() => X.coreUpdateDecide({ email: 'adv@example.sa' }, { participant_id: P, decision: 'accept' }, 'advisor'), Error, 'للإدارة وحدها');
  await assertRejects(() => X.coreUpdateDecide({ email: 'a@example.sa' }, { participant_id: P, decision: 'accept', regrade: true, reason: 'قرار إداري موثق' }, 'admin'), Error, 'الدرجة مجمدة');
});

Deno.test('التحقق: بصمة نسخة سابقة مسجلة، والحالية أحدث منها', async () => {
  world({ snapshot: { ...SNAP, issued: { fingerprint: 'EEEE-FFFF-GGGG-HHHH' } } }, '2099-12-31', [
    { participant_id: P, version: 1, kind: 'approve', fingerprint: 'AAAA-BBBB-CCCC-DDDD', created_at: '2026-10-01T00:00:00Z', participants: { is_demo: false } },
    { participant_id: P, version: 2, kind: 'submit', fingerprint: 'S', created_at: '2026-11-01T00:00:00Z', participants: { is_demo: false } },
    { participant_id: P, version: 3, kind: 'update', fingerprint: 'EEEE-FFFF-GGGG-HHHH', created_at: '2026-11-20T00:00:00Z', participants: { is_demo: false } },
  ]);
  const r: any = await X.verifyDoc({ fingerprint: 'AAAA-BBBB-CCCC-DDDD' }, { ip: null, ua: null });
  assertEquals([r.found, r.earlier, r.version, r.current_version], [true, true, 1, 2]);
  assert(!JSON.stringify(r).includes('قائد'));
});
