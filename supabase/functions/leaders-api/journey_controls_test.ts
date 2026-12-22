// تحكم الإدارة من تبويب «الرحلة» (المرحلة 6): تمديد الموعد وتغيير المحكّم بسبب مكتوب ومسجّل، والعارض مرفوض، والموعد لا يرجع
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
import { dueExtendBlock, JC_REASON_MIN, riyadhDay } from './journey-controls.js';
import { AUDIT_AR } from './observations.js';
import { journeyLedger, LEDGER_AUDIT_ACTIONS, LEDGER_ENTITY_ACTIONS } from './journey-ledger.js';
import { panelStep } from './panel.js';

const J = await import('./journey-controls.ts');
const P = '11111111-1111-4111-8111-111111111111';
const Q = '99999999-9999-4999-8999-999999999999';
const CR = '22222222-2222-4222-8222-222222222222';
const PA = '33333333-3333-4333-8333-333333333333';
const admin: any = { email: 'owner@x.sa', role: 'super_admin', method: 'passkey', id: 'o', owner: true };
const viewer: any = { email: 'v@x.sa', role: 'viewer', method: 'passkey' };
const day = (n: number) => new Date(Date.now() + 3 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
const why = 'طلب المشارك مهلة لظرف صحي';
const seed = () => ({
  participants: [{ id: P, full_name: 'أمادو', email: 'p@x.sa' }],
  capstone_change_requests: [{ id: CR, participant_id: P, status: 'open', due_date: day(3) }],
  capstone_second_opinions: [{ id: CR, participant_id: P, status: 'open', due_date: day(3), expert_id: null }],
  panel_assignments: [{ id: PA, participant_id: P, cohort_id: Q, version_id: Q, expert_id: Q, status: 'assigned', due_date: `${day(2)}T20:59:59Z` }], expert_requests: [], model_submissions: [], experts: [], audit_log: [], app_settings: [],
});

Deno.test('قاعدة التمديد: بعد الحالي وبعد اليوم وفي الحد، وبسبب', () => {
  assertEquals(dueExtendBlock(day(3), day(10), why), null);
  assert(dueExtendBlock(day(3), day(2), why)?.includes('لا يُرجع'), 'لا يرجع الموعد');
  assert(dueExtendBlock(null, day(-1), why)?.includes('بعد اليوم'));
  assert(dueExtendBlock(null, day(200), why)?.includes('يتجاوز'));
  assert(dueExtendBlock(null, day(5), 'قصير')?.includes('عشرة'));
  assertEquals(JC_REASON_MIN, 10);
  // موعد اللجنة لحظة: يُقارن بتاريخ الرياض لا UTC (22:30Z يوم 20 = 21 بالرياض)
  const now = Date.parse('2026-12-15T09:00:00Z');
  assert(dueExtendBlock('2026-12-20T22:30:00Z', '2026-12-21', why, now)?.includes('لا يُرجع'));
  assertEquals(dueExtendBlock('2026-12-20T22:30:00Z', '2026-12-22', why, now), null);
  assertEquals(riyadhDay('2026-12-20T22:30:00Z'), '2026-12-21');
});

Deno.test('admin.due-extend: العارض مرفوض، والسبب إلزامي، والموعد يُمدّ ويُسجّل على المشارك', async () => {
  const w = installFake(seed());
  try {
    await assertRejects(() => J.dueExtend(admin, { participant_id: P, kind: 'other', id: CR, due_date: day(10), reason: why }), Error, 'بيانات ناقصة');
    await assertRejects(() => J.dueExtend(viewer, { participant_id: P, kind: 'second', id: CR, due_date: day(10), reason: why }), Error, 'للعرض فقط');
    await assertRejects(() => J.dueExtend(admin, { participant_id: P, kind: 'second', id: CR, due_date: day(10), reason: '' }), Error, 'السبب');
    await assertRejects(() => J.dueExtend(admin, { participant_id: P, kind: 'second', id: CR, due_date: day(1), reason: why }), Error, 'لا يُرجع');
    await assertRejects(() => J.dueExtend(admin, { participant_id: Q, kind: 'second', id: CR, due_date: day(10), reason: why }), Error, 'غير موجود');
    assertEquals(w.tables.audit_log.length, 0, 'المرفوض لا يُسجَّل');
    const r: any = await J.dueExtend(admin, { participant_id: P, kind: 'second', id: CR, due_date: day(10), reason: why });
    assertEquals(r.due_date, day(10));
    assertEquals(w.tables.capstone_second_opinions[0].due_date, day(10));
    assertEquals(w.tables.capstone_change_requests[0].due_date, day(3), 'طلب التعديل لم يُمس');
    const log = w.tables.audit_log.find((x: any) => x.action === 'due.extend');
    assertEquals([log?.entity, log?.entity_id, log?.before?.due_date, log?.after?.due_date, log?.after?.reason], ['participants', P, day(3), day(10), why]);
    const p: any = await J.dueExtend(admin, { participant_id: P, kind: 'panel', id: PA, due_date: day(9), reason: why });
    assert(String(p.due_date).startsWith(day(9)), 'موعد اللجنة لحظة في نهاية اليوم');
  } finally { w.restore(); }
});

Deno.test('admin.due-extend: البند المغلق بين القراءة والحفظ لا يُمدّ ولا يُسجَّل', async () => {
  const w = installFake(seed());
  try {
    w.tables.capstone_second_opinions[0].status = 'closed';
    await assertRejects(() => J.dueExtend(admin, { participant_id: P, kind: 'second', id: CR, due_date: day(10), reason: why }), Error, 'ليس مفتوحًا');
    assertEquals(w.tables.audit_log.length, 0);
  } finally { w.restore(); }
});

Deno.test('admin.due-extend: محكّم اللجنة لا يُمدّ بعد نهاية تحكيم البند، والسلّم لا يغلقه قبل موعده الجديد', async () => {
  const other = '44444444-4444-4444-8444-444444444444';
  const w = installFake({ ...seed(), panel_assignments: [
    { id: PA, participant_id: P, cohort_id: Q, version_id: Q, expert_id: Q, status: 'assigned', due_date: `${day(2)}T20:59:59Z`, settings_snapshot: { grace_days: 2 } },
    { id: other, participant_id: P, cohort_id: Q, version_id: Q, expert_id: other, status: 'assigned', due_date: `${day(2)}T20:59:59Z`, settings_snapshot: { grace_days: 2 } },
  ] });
  try {
    await assertRejects(() => J.dueExtend(admin, { participant_id: P, kind: 'panel', id: PA, due_date: day(9), reason: why }), Error, 'نهاية تحكيم البند');
    assertEquals(w.tables.audit_log.length, 0);
    await J.dueExtend(admin, { participant_id: P, kind: 'panel', id: PA, due_date: day(3), reason: why });
    const as = w.tables.panel_assignments;
    const settings = { enabled: true, per_initiative: 2, grace_days: 2 };
    // قبل موعده الجديد بيوم: لا إغلاق ولا إعادة إلى المقرّر الواحد للمحكّم الممدَّد
    const st: any = panelStep({ assignments: as }, Date.parse(`${day(3)}T09:00:00Z`), settings);
    assert(!['close', 'close_provisional', 'route_single'].includes(st.action), JSON.stringify(st));
  } finally { w.restore(); }
});

Deno.test('admin.journey-judge: العارض مرفوض، والسبب إلزامي، والإعادة إلى المجمع مسجّلة على المشارك', async () => {
  const w = installFake(seed());
  try {
    await assertRejects(() => J.journeyJudge(viewer, { participant_id: P, op: 'release', id: PA, reason: why }), Error, 'للعرض فقط');
    await assertRejects(() => J.journeyJudge(admin, { participant_id: P, op: 'release', id: PA, reason: 'قصير' }), Error, 'السبب');
    await J.journeyJudge(admin, { participant_id: P, op: 'release', id: PA, reason: why });
    assertEquals(w.tables.panel_assignments[0].status, 'released');
    const log = w.tables.audit_log.find((x: any) => x.action === 'panel.judge-change');
    assertEquals([log?.entity_id, log?.after?.op, log?.after?.reason], [P, 'release', why]);
  } finally { w.restore(); }
});

Deno.test('admin.journey-controls: يقرأ المواعيد والمحكّمين لهذا المشارك وحده', async () => {
  const w = installFake(seed());
  // مواعيد المراحل من رحلته (stageSource): لا رحلة في هذه القاعدة، فتُختبر في due_extensions_test.ts
  const prev = J.stageSource.journey;
  J.stageSource.journey = async () => ({ p: null, j: null });
  try {
    const c: any = await J.controls({ participant_id: P });
    assertEquals(c.dues.map((d: any) => d.kind).sort(), ['change', 'panel', 'second']);
    assertEquals(c.panel_cohort, Q);
    assertEquals(c.judges.length, 1);
    assertEquals(c.card, null);
  } finally { J.stageSource.journey = prev; w.restore(); }
});

Deno.test('admin.journey-controls: السبرنتات من تعريف دفعته، وتعذّرها لا يُسقط بقية التحكم', async () => {
  const w = installFake(seed());
  const prev = J.stageSource.journey, list = J.sprintSource.list;
  J.stageSource.journey = async () => ({ p: null, j: null });
  try {
    J.sprintSource.list = async (pid: string) => [{ key: 'sp-1', title_ar: pid === P ? 'الجدوى' : '' }];
    assertEquals((await J.controls({ participant_id: P }) as any).sprints, [{ key: 'sp-1', title_ar: 'الجدوى' }]);
    J.sprintSource.list = async () => { throw new Error('تعذّر'); };
    const c: any = await J.controls({ participant_id: P });
    assertEquals([c.sprints, c.dues.length], [[], 3]);
  } finally { J.stageSource.journey = prev; J.sprintSource.list = list; w.restore(); }
});

Deno.test('الأفعال الجديدة مسماة في السجل وفي سجل الرحلة', () => {
  for (const a of ['due.extend', 'panel.judge-change']) {
    assert(AUDIT_AR[a as keyof typeof AUDIT_AR], `${a} مسمّى في AUDIT_AR`);
    assert(LEDGER_AUDIT_ACTIONS.includes(a), `${a} يُقرأ في سجل الرحلة`);
  }
  for (const a of ['card.reassign', 'expert-request.reassign']) {
    assert(AUDIT_AR[a as keyof typeof AUDIT_AR], `${a} مسمّى في AUDIT_AR`);
    assert(LEDGER_ENTITY_ACTIONS.includes(a), `${a} يُقرأ في سجل الرحلة بمعرّف كيانه`);
  }
  const out = journeyLedger({ participantId: P, history: [
    { action: 'due.extend', actor_type: 'admin', actor: 'owner@x.sa', created_at: '2026-12-10T10:00:00Z', after: { kind: 'change', due_date: '2026-12-20', reason: why } },
    { action: 'panel.judge-change', actor_type: 'admin', actor: 'owner@x.sa', created_at: '2026-12-11T10:00:00Z', after: { op: 'release', reason: why } },
    { action: 'card.reassign', actor_type: 'admin', actor: 'owner@x.sa', created_at: '2026-12-12T10:00:00Z', after: { reason: why, to: 'team' } },
    { action: 'expert-request.reassign', actor_type: 'admin', actor: 'owner@x.sa', created_at: '2026-12-13T10:00:00Z', after: { reason: why, expert_id: Q } },
  ] });
  const texts = out.map((e: any) => e.text).join(' | ');
  assert(texts.includes('مُدّد موعد طلب تعديل الوثيقة إلى 2026-12-20'), texts);
  assert(texts.includes('أُعيد محكّم إلى المجمع'), texts);
  assert(texts.includes('أُسندت مراجعة بطاقته إلى الفريق') && texts.includes('غُيّر خبيره'), texts);
  assert(out.every((e: any) => e.note === why));
});
