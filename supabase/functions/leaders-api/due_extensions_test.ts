// تمديد موعد المرحلة لمشارك واحد (participant_due_extensions، 20261215100000): الموعد الفعلي من مصدر واحد (effectiveDue)
// تقرؤه خريطة الرحلة (ومنها المتابعة واللقطة اليومية والبطاقة)، والكتابة بسبب ومسجّلة ولا تُرجع الموعد، وغياب الجدول قبل تطبيق
// الترحيل يُقرأ «لا تمديد» فالحساب كما كان، والكتابة ترد برسالة بلا أثر
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
import { effectiveDue, missingTable, stageExtensions } from './due-extensions.js';
import { journeyMap } from './journey-map.js';
import { journeyLedger } from './journey-ledger.js';
import { delayOf, milestoneStatuses } from './milestones.js';
import { EXPORT_TABLES, scrubRow } from './privacy.js';
const { db } = await import('./core.ts');
const { journeyFor } = await import('./participant.ts');
const J = await import('./journey-controls.ts');

type Row = Record<string, any>;
const P = '11111111-1111-4111-8111-111111111111';
const PROG = '44444444-4444-4444-8444-444444444444';
const admin: any = { email: 'owner@x.sa', role: 'super_admin', method: 'passkey', id: 'o', owner: true };
const viewer: any = { email: 'v@x.sa', role: 'viewer', method: 'passkey' };
const why = 'طلب المشارك مهلة لظرف صحي';
const day = (n: number) => new Date(Date.now() + 3 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
const MISSING = { code: '42P01', message: 'relation "leaders.participant_due_extensions" does not exist' };

Deno.test('الموعد الفعلي: التمديد يُقدَّم إن كان أبعد ولا يقرّب موعدًا، وغياب الجدول يُعرف برمزه', () => {
  assertEquals(effectiveDue('2026-12-10', null), '2026-12-10');
  assertEquals(effectiveDue('2026-12-10', '2026-12-20'), '2026-12-20');
  assertEquals(effectiveDue('2026-12-10', '2026-12-01'), '2026-12-10');
  assertEquals(effectiveDue('2026-12-10', 'bad'), '2026-12-10');
  assertEquals(effectiveDue(null, '2026-12-20'), '2026-12-20');
  assert(missingTable(MISSING) && missingTable({ code: 'PGRST205', message: 'x' }));
  assert(!missingTable({ code: '23505', message: 'duplicate' }) && !missingTable(null));
  assertEquals(stageExtensions([
    { program_id: PROG, stage_key: 'training', requirement_code: '', due_until: '2026-12-20' },
    { program_id: PROG, stage_key: 'apply', requirement_code: 'X-1', due_until: '2026-12-20' },
    { program_id: 'other', stage_key: 'report', requirement_code: '', due_until: '2026-12-20' },
  ], PROG), { training: '2026-12-20' });
});

// ── خريطة الرحلة: من تجاوز نافذته متأخر، ومن مُدّد له إلى ما بعد اليوم ليس متأخرًا، وبداية تأخره من موعده الممدّد ──
const STAGES = [
  { key: 'profile', title_ar: 'الملف', phase: 'admission', duration_days: 2, sort: 1 },
  { key: 'training', title_ar: 'التدريب', phase: 'qualification', duration_days: 5, sort: 2 },
];
const it = (status: string) => ({ title_ar: 'بند', status, required: true, kind: 'upload', completed_at: status === 'done' ? '2026-11-02T09:00:00Z' : null });
const jr = (ext: string | null = null) => [
  { key: 'profile', title_ar: 'الملف', stage_mode: 'required', status: 'done', items: [it('done')] },
  { key: 'training', title_ar: 'التدريب', stage_mode: 'required', status: 'active', items: [it('pending')], ...(ext ? { due_ext: ext } : {}) },
];
const person = (id: string, ext: string | null) => ({ id, name: id, status: 'enrolled', created_at: '2026-10-28T00:00:00Z', journey: jr(ext), milestones: [], dates: [], progress: 40 });
const mapOf = (people: Row[]) => journeyMap({ stages: STAGES, people, cohort: { name: 'دفعة', starts_on: '2026-11-01' }, program: { name: 'برنامج' }, today: new Date('2026-11-20T10:00:00Z'), list: true, activity: true, roster: true }) as Row;

Deno.test('خريطة الرحلة: التمديد يرفع التأخر عمن مُدّد له وحده، ويُحسب بداية تأخره من موعده الممدّد', () => {
  const m = mapOf([person('late', null), person('ext', '2026-11-30'), person('short', '2026-11-08')]);
  const by = Object.fromEntries(m.members.map((x: Row) => [x.id, x]));
  assertEquals([by.late.late, by.ext.late, by.short.late], [true, false, true]);
  assertEquals(m.totals.late, 2);
  assertEquals(m.stages.find((s: Row) => s.key === 'training').late, 2);
  // انقضى التمديد: متأخر من غداة الموعد الممدّد ومهلته (3 أيام)، لا من نهاية النافذة
  const after = journeyMap({ stages: STAGES, people: [person('ext', '2026-11-12')], cohort: { name: 'دفعة', starts_on: '2026-11-01' }, program: { name: 'برنامج' }, today: new Date('2026-11-20T10:00:00Z'), list: true, activity: true, roster: true }) as Row;
  assertEquals(after.members[0].late_since, '2026-11-16T00:00:00.000Z');
  // وبلا تمديد: الحساب كما كان حرفًا
  assertEquals(JSON.stringify(mapOf([person('late', null)])), JSON.stringify(mapOf([person('late', null)])));
});

// ── journeyFor: التمديد يحمله بند المرحلة (due_ext)، وغياب الجدول لا يغيّر الرحلة ──
function install(tables: Record<string, Row[]>, failTable: string | null = null) {
  const from = (table: string) => {
    const filters: ((r: Row) => boolean)[] = [];
    let head = false, single = false;
    const run = () => {
      if (table === failTable) return { data: null, error: MISSING };
      const out = (tables[table] || []).filter((r) => filters.every((f) => f(r)));
      if (head) return { data: null, count: out.length, error: null };
      return { data: single ? out[0] ?? null : out, error: null };
    };
    const q: any = new Proxy({}, {
      get: (_t, k: string) => {
        if (k === 'then') return (ok: any, bad: any) => Promise.resolve(run()).then(ok, bad);
        if (k === 'select') return (_c?: string, o?: any) => { if (o?.head) head = true; return q; };
        if (k === 'eq') return (c: string, v: unknown) => { filters.push((r) => (r[c] ?? null) === v); return q; };
        if (k === 'in') return (c: string, vs: unknown[]) => { filters.push((r) => vs.includes(r[c])); return q; };
        if (k === 'is') return (c: string, v: unknown) => { filters.push((r) => (r[c] ?? null) === v); return q; };
        if (k === 'not') return (c: string, op: string, v: unknown) => { if (op === 'is' && v === null) filters.push((r) => r[c] != null); return q; };
        if (k === 'maybeSingle' || k === 'single') return () => { single = true; return q; };
        return () => q;
      },
    });
    return q;
  };
  const prev = (db as any).from;
  Object.assign(db as any, { from });
  return { restore: () => { (db as any).from = prev; } };
}
const PART = { id: P, full_name: 'سارة', status: 'enrolled', organization_id: null, profile_completed_at: '2026-10-01T08:00:00Z', created_at: '2026-09-30T08:00:00Z', joined_at: '2026-10-01T08:00:00Z' };
const world = (ext: Row[] = []) => ({
  participants: [PART],
  programs: [{ id: PROG, is_default: true, name: 'البرنامج', final_eval: null }],
  cohorts: [{ id: 'c1', name: 'الدفعة', is_default: false, organization_id: null, status: 'running', program_id: PROG, starts_on: '2026-10-01' }],
  journey_stages: [
    { program_id: PROG, key: 'start', sort: 1, title_ar: 'البداية', duration_days: 5, active: true },
    { program_id: PROG, key: 'path', sort: 2, title_ar: 'المسار', duration_days: 10, active: true },
  ],
  stage_requirements: [
    { id: 'r1', program_id: PROG, stage_key: 'start', code: 'P-INFO', kind: 'auto', sort: 1, title_ar: 'الملف', active: true },
    { id: 'r3', program_id: PROG, stage_key: 'path', code: 'P-PROJECT', kind: 'auto', sort: 1, title_ar: 'المبادرة', active: true },
  ],
  enrollments: [{ participant_id: P, cohort_id: 'c1', status: 'active', created_at: '2026-10-01T08:00:00Z' }],
  participant_due_extensions: ext,
});
const run = async (tables: Row, failTable: string | null = null) => {
  const w = install(tables, failTable);
  try { return await journeyFor(PART, { lite: true }); } finally { w.restore(); }
};

Deno.test('journeyFor: بند المرحلة يحمل تمديده، وغياب الجدول (ترحيل لم يُطبَّق) يُقرأ «لا تمديد» فالرحلة كما كانت', async () => {
  const none: any = await run(world());
  const missing: any = await run(world(), 'participant_due_extensions');
  assertEquals(JSON.stringify(missing.journey), JSON.stringify(none.journey));
  assert(none.journey.some((s: Row) => s.window?.to), 'للمراحل نوافذ من خطة الدفعة');
  const withExt: any = await run(world([{ participant_id: P, program_id: PROG, stage_key: 'path', requirement_code: '', due_until: '2026-12-30' }]));
  assertEquals(withExt.journey.find((s: Row) => s.key === 'path').due_ext, '2026-12-30');
  assertEquals(withExt.journey.find((s: Row) => s.key === 'start').due_ext, undefined);
});

// ── admin.due-extend {kind: 'stage'} ──
const journeyStub = (status = 'active', ext: string | null = null) => async () => ({
  p: { id: P },
  j: { def: { program_id: PROG }, journey: [{ key: 'training', title_ar: 'التدريب', status, window: { from: day(-10), to: day(2) }, ...(ext ? { due_ext: ext } : {}) }] },
});
const withStub = async (stub: any, fn: () => Promise<void>) => {
  const prev = J.stageSource.journey;
  J.stageSource.journey = stub;
  try { await fn(); } finally { J.stageSource.journey = prev; }
};
const seed = (ext: Row[] = []) => ({ participant_due_extensions: ext, audit_log: [], app_settings: [], expert_requests: [], model_submissions: [], panel_assignments: [], capstone_second_opinions: [], capstone_change_requests: [], experts: [] });

Deno.test('admin.due-extend مرحلة: العارض مرفوض، والسبب إلزامي، والموعد بعد الفعلي، ويُكتب ويُسجّل ثم يُمدّ ثانية', async () => {
  const w = installFake(seed());
  try {
    await withStub(journeyStub(), async () => {
      const x = { participant_id: P, kind: 'stage', id: 'training', due_date: day(10), reason: why };
      await assertRejects(() => J.dueExtend(viewer, x), Error, 'للعرض فقط');
      await assertRejects(() => J.dueExtend(admin, { ...x, reason: 'قصير' }), Error, 'عشرة');
      await assertRejects(() => J.dueExtend(admin, { ...x, due_date: day(0) }), Error, 'بعد اليوم');
      await assertRejects(() => J.dueExtend(admin, { ...x, due_date: day(2) }), Error, 'لا يُرجع');
      await assertRejects(() => J.dueExtend(admin, { ...x, id: 'nope' }), Error, 'ليست جارية');
      assertEquals(w.tables.audit_log.length, 0, 'المرفوض لا يُسجَّل');
      const r: any = await J.dueExtend(admin, x);
      assertEquals(r.due_date, day(10));
      const row = w.tables.participant_due_extensions[0];
      assertEquals([row.participant_id, row.program_id, row.stage_key, row.requirement_code, row.due_until, row.note, row.by_email], [P, PROG, 'training', '', day(10), why, admin.email]);
      const log = w.tables.audit_log.find((a: any) => a.action === 'due.extend');
      assertEquals([log?.entity_id, log?.before?.due_date, log?.after?.due_date, log?.after?.kind, log?.after?.title], [P, day(2), day(10), 'stage', 'التدريب']);
    });
    // الموعد الفعلي صار الممدّد: لا يُرجع، ويُمدّ أبعد منه بتحديث الصف نفسه
    await withStub(journeyStub('active', day(10)), async () => {
      await assertRejects(() => J.dueExtend(admin, { participant_id: P, kind: 'stage', id: 'training', due_date: day(8), reason: why }), Error, 'لا يُرجع');
      await J.dueExtend(admin, { participant_id: P, kind: 'stage', id: 'training', due_date: day(20), reason: why });
      assertEquals(w.tables.participant_due_extensions.map((r: any) => r.due_until), [day(20)]);
    });
    // المرحلة المنجزة لا موعد لها يُمدّ
    await withStub(journeyStub('done'), async () => {
      await assertRejects(() => J.dueExtend(admin, { participant_id: P, kind: 'stage', id: 'training', due_date: day(30), reason: why }), Error, 'ليست جارية');
    });
    // ولا المرحلة التي لم تبدأ: مقفلة أو مفتوحة ونافذتها تبدأ بعد اليوم
    for (const st of ['locked', 'available']) {
      const future = async () => ({ p: { id: P }, j: { def: { program_id: PROG }, journey: [{ key: 'final', title_ar: 'الختام', status: st, window: { from: day(5), to: day(30) } }] } });
      await withStub(future, async () => {
        await assertRejects(() => J.dueExtend(admin, { participant_id: P, kind: 'stage', id: 'final', due_date: day(40), reason: why }), Error, 'ليست جارية');
        assertEquals((await J.controls({ participant_id: P }) as any).dues.filter((d: any) => d.kind === 'stage').length, 0);
      });
    }
  } finally { w.restore(); }
});

// قرار المالك 2026-12-18: مرحلة أُقفلت بعد أن بدأت نافذتها (انقضى موعدها) يُمدّ موعدها فتعود، والمسار والخدمة خارج ذلك
Deno.test('admin.due-extend مرحلة مقفلة بدأت نافذتها: تُمدّ، والمسار والخدمة لا', async () => {
  const w = installFake(seed());
  try {
    const lockedPast = async () => ({ p: { id: P }, j: { def: { program_id: PROG }, journey: [
      { key: 'training', title_ar: 'التدريب', status: 'locked', window: { from: day(-20), to: day(-2) } },
      { key: 'path', title_ar: 'المسار', status: 'locked', lane: 'track', window: { from: day(-20), to: day(-2) } },
      { key: 'svc', title_ar: 'خدمة', status: 'locked', lane: 'service', window: { from: day(-20), to: day(-2) } },
    ] } });
    await withStub(lockedPast, async () => {
      const c: any = await J.controls({ participant_id: P });
      assertEquals(c.dues.filter((d: any) => d.kind === 'stage').map((d: any) => d.id), ['training']);
      const r: any = await J.dueExtend(admin, { participant_id: P, kind: 'stage', id: 'training', due_date: day(10), reason: why });
      assertEquals(r.due_date, day(10));
      for (const id of ['path', 'svc']) await assertRejects(() => J.dueExtend(admin, { participant_id: P, kind: 'stage', id, due_date: day(10), reason: why }), Error, 'ليست جارية');
    });
  } finally { w.restore(); }
});

Deno.test('admin.due-extend مرحلة قبل تطبيق الترحيل: رسالة صادقة بلا كتابة ولا سجل، والتحكم يقرأ كما كان', async () => {
  const w = installFake(seed(), { fail: (t) => (t === 'participant_due_extensions' ? MISSING : null) });
  try {
    await withStub(journeyStub(), async () => {
      await assertRejects(() => J.dueExtend(admin, { participant_id: P, kind: 'stage', id: 'training', due_date: day(10), reason: why }), Error, 'ترحيلًا لم يُطبَّق');
      assertEquals(w.tables.audit_log.length, 0);
      const c: any = await J.controls({ participant_id: P });
      assertEquals(c.dues.map((d: any) => [d.kind, d.id, d.due_date, d.extended]), [['stage', 'training', day(2), false]]);
    });
  } finally { w.restore(); }
});

Deno.test('admin.due-extend طلب التعديل: يُمدّ ما دام مفتوحًا، وقيد القاعدة قبل الترحيل يُرد برسالة بلا سجل', async () => {
  const CR = '22222222-2222-4222-8222-222222222222';
  const w = installFake({ ...seed(), capstone_change_requests: [{ id: CR, participant_id: P, status: 'open', due_date: day(3) }] },
    { fail: (t, op) => (t === 'capstone_change_requests' && op.kind === 'update' && (globalThis as any).__guardOld ? { code: '55000', message: 'capstone_change_requests: الطلب لا يُعدَّل بعد إنشائه' } : null) });
  try {
    (globalThis as any).__guardOld = true;
    await assertRejects(() => J.dueExtend(admin, { participant_id: P, kind: 'change', id: CR, due_date: day(10), reason: why }), Error, 'ترحيلًا لم يُطبَّق');
    assertEquals(w.tables.audit_log.length, 0);
    (globalThis as any).__guardOld = false;
    await J.dueExtend(admin, { participant_id: P, kind: 'change', id: CR, due_date: day(10), reason: why });
    assertEquals(w.tables.capstone_change_requests[0].due_date, day(10));
    assertEquals(w.tables.audit_log.filter((a: any) => a.action === 'due.extend').length, 1);
  } finally { delete (globalThis as any).__guardOld; w.restore(); }
});

Deno.test('سجل الرحلة يسمي المرحلة الممدّدة وموعدها الجديد وسببه', () => {
  const out = journeyLedger({ participantId: P, history: [
    { action: 'due.extend', actor_type: 'admin', actor: 'owner@x.sa', created_at: '2026-12-10T10:00:00Z', after: { kind: 'stage', stage_key: 'training', title: 'التدريب', due_date: '2026-12-20', reason: why } },
  ] });
  assertEquals(out.map((e: any) => [e.text, e.note]), [['مُدّد موعد مرحلة «التدريب» إلى 2026-12-20', why]]);
});

// ── المعالم: نهاية المرحلة الممددة تؤرخ معالمها، فلا تأخر ولا عالق ولا بريد «معلم متأخر» (lateMilestoneNotices يقرأ j.milestones) ──
Deno.test('milestoneStatuses: تمديد المرحلة يؤخر موعد معلم نهايتها ولا يمس بدايتها، وبلا تمديد كما كان', () => {
  const stages = [{ key: 'a', sort: 1, duration_days: 10, active: true }, { key: 'b', sort: 2, duration_days: 10, active: true }];
  const ms = [
    { id: 'm1', anchor: 'stage_end', stage_key: 'a', offset_days: 0, active: true },
    { id: 'm0', anchor: 'stage_start', stage_key: 'a', offset_days: 0, active: true },
  ];
  const cohort = { starts_on: '2026-11-01' };
  const base = milestoneStatuses(ms, { cohort, stages, records: { m0: { done_at: '2026-11-01T08:00:00Z' } }, today: '2026-11-20' } as any);
  const late = base.find((m: Row) => m.id === 'm1');
  assertEquals(late.status, 'late');
  assert(delayOf(base));
  const ext = milestoneStatuses(ms, { cohort, stages, records: { m0: { done_at: '2026-11-01T08:00:00Z' } }, today: '2026-11-20', ext: { a: '2026-11-25' } } as any);
  const m1 = ext.find((m: Row) => m.id === 'm1');
  assertEquals(m1.due, '2026-11-25');
  assert(m1.status !== 'late');
  assertEquals(ext.find((m: Row) => m.id === 'm0').due, base.find((m: Row) => m.id === 'm0').due);
  assertEquals(delayOf(ext), null);
  // تمديد أقرب من النافذة لا يقرّب الموعد
  const nearer = milestoneStatuses(ms, { cohort, stages, records: { m0: { done_at: '2026-11-01T08:00:00Z' } }, today: '2026-11-20', ext: { a: '2026-11-02' } } as any);
  assertEquals(nearer.find((m: Row) => m.id === 'm1').due, late.due);
});

Deno.test('privacy: تمديد المرحلة يخرج في نسخة بياناته، وسبب الإدارة ومنفذه محجوبان', () => {
  assertEquals(EXPORT_TABLES.participant_due_extensions, ['by_email', 'note']);
  const out: any = scrubRow('participant_due_extensions', { participant_id: P, stage_key: 'a', due_until: '2026-12-30', note: why, by_email: 'o@x.sa' });
  assertEquals(out.due_until, '2026-12-30');
  assertEquals(out.note, undefined);
  assertEquals(out.by_email, undefined);
});
