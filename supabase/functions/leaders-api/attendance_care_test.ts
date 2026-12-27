// حضور لم يُسجَّل (attendance-care.ts): ما يراه المشارك وما يطلبه، وما ينتظر الإدارة، وخبر التسجيل له، بقاعدة واحدة (attendanceGap)
// على الموجّه الحقيقي (index.ts) بقاعدة في الذاكرة
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';

let handler: (req: Request) => Promise<Response> = () => Promise.reject(new Error('no handler'));
(Deno as any).serve = (h: any) => { handler = h; return { finished: Promise.resolve(), shutdown: () => Promise.resolve(), ref() {}, unref() {} }; };
const { installFake, placeOrgMembers } = await import('./_fake_db.ts');
const { hash } = await import('./core.ts');
await import('./index.ts');
const { resetSettingsCache } = await import('./settings.ts');
const { attendanceItems, FOLD_OVER, tellRecorded, waitingAttendance } = await import('./attendance-care.ts');
const { workshopMark } = await import('./activities.ts');
const { inboxOf } = await import('./inbox.js');
type Row = Record<string, any>;

const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ORG = U(890001), COHORT = U(890002), REQ = U(890006), REQ_SV = U(890007), NEXT = U(890008), D1 = U(890011), D2 = U(890012);
const iso = (h: number) => new Date(Date.now() + h * 36e5).toISOString();
const QUESTIONS = [{ id: 'q1', type: 'text', label_ar: 'ما أهم ما تعلمته؟' }];

async function world({ people = 1, days = [{ id: D1, h: -72 }], needed = 1, attended = [] as [number, string][], verify = 'qr', done = [] as number[], passed = [] as number[] } = {}) {
  const ps: Row[] = Array.from({ length: people }, (_, i) => ({
    id: U(890100 + i), full_name: `مشارك ${i + 1}`, email: `a${i}@example.sa`, organization_id: ORG, organization_name: 'جهة', is_demo: false, is_test: false, is_extra: false, merged_into: null,
    email_verified_at: '2026-10-01T08:00:00Z', profile_completed_at: '2026-10-01T08:00:00Z', created_at: '2026-10-01T08:00:00Z',
    consented_at: '2026-10-01T08:00:00Z', consent_version: null, status: 'enrolled',
  }));
  const tables: Record<string, Row[]> = {
    payment_settings: [{ id: true, enabled: false, currency: 'USD', assessment_cents: 0, program_cents: 0 }],
    participants: ps, organizations: [{ id: ORG, name: 'جهة', short_name: null, status: 'active', seats: 50, contract_cents: 0, show_value: true }], sponsor_requests: [], entitlements: [],
    auth_sessions: await Promise.all(ps.map(async (p) => ({ id: `s-${p.id}`, participant_id: p.id, token_hash: await hash(`token-${p.id}-0123456789`), method: 'email_code', revoked_at: null, created_at: iso(-1), expires_at: iso(24) }))),
    placements: ps.flatMap((p) => ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: p.id, dimension, level: 'intermediate', source: 'admin', approved_at: '2026-10-05T08:00:00Z', participants: p }))),
    programs: [{ id: 'prog', is_default: true, name: 'البرنامج' }],
    cohorts: [{ id: COHORT, name: 'الدفعة الأولى', is_default: false, organization_id: ORG, status: 'running', program_id: 'prog', starts_on: '2026-10-01', delivery: {} }],
    enrollments: ps.map((p) => ({ participant_id: p.id, cohort_id: COHORT, status: 'active', created_at: '2026-10-06T08:00:00Z' })),
    journey_stages: [{ program_id: 'prog', key: 'training', sort: 4, title_ar: 'التدريب', active: true }, { program_id: 'prog', key: 'after', sort: 5, title_ar: 'التطبيق', active: true }],
    stage_requirements: [
      { id: REQ, program_id: 'prog', stage_key: 'training', code: 'T-ATTEND', kind: 'workshop', dimension: null, level: null, sort: 1, required: true, active: true, title_ar: 'حضور الأيام التدريبية', config: { verify, sessions_required: needed } },
      { id: REQ_SV, program_id: 'prog', stage_key: 'training', code: 'T-REACTION', kind: 'survey', dimension: null, level: null, sort: 2, required: true, active: true, title_ar: 'رأيك في أيام التدريب', config: { questions: QUESTIONS } },
      { id: NEXT, program_id: 'prog', stage_key: 'after', code: 'A-DO', kind: 'upload', dimension: null, level: null, sort: 1, required: true, active: true, title_ar: 'خطتك', config: {} },
    ],
    workshop_sessions: days.map((d, i) => ({ id: d.id, requirement_id: REQ, title_ar: `اليوم ${i + 1}`, mode: 'in_person', location_ar: 'القاعة', active: true, cohort_id: COHORT, secret: 'q'.repeat(32), starts_at: iso(d.h), ends_at: iso(d.h + 6), created_at: iso(-1000) })),
    workshop_attendance: attended.map(([i, id]) => ({ participant_id: ps[i].id, session_id: id, method: 'manual', checked_in_at: iso(-60) })),
    participant_requirements: done.map((i) => ({ id: `pr${i}`, participant_id: ps[i].id, requirement_id: REQ, status: 'done' })),
    participant_observations: [], audit_log: [], app_settings: [], participant_stage_overrides: passed.map((i) => ({ participant_id: ps[i].id, program_id: 'prog', stage_key: 'training', action: 'complete' })), coaching_sessions: [], email_queue: [], email_log: [],
  };
  placeOrgMembers(tables);
  const f = installFake(tables, { embed: (table, row, t) => (table === 'participant_observations' ? { participants: t.participants.find((p) => p.id === row.participant_id) } : null) });
  resetSettingsCache();
  const call = async (i: number, action: string, body: Row = {}) => {
    const res = await handler(new Request('http://leaders.test/', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://leaders.test', 'x-forwarded-for': '203.0.113.7' },
      body: JSON.stringify({ action, token: `token-${ps[i].id}-0123456789`, ...body }) }));
    return { status: res.status, ...(await res.json()) } as Row;
  };
  return { ps, tables, call, restore: () => { f.restore(); resetSettingsCache(); } };
}
const mark = (w: any, id: string, present = true) => workshopMark({ email: 'admin@x.sa', role: 'admin' } as any, { session_id: id, participant_id: w.ps[0].id, present, reason: 'من كشف القاعة' });
const claims = (w: any) => w.tables.participant_observations.filter((o: Row) => o.code === 'attendance_claim');

Deno.test('طلب المراجعة: يصل الإدارة مرة واحدة باسم صاحبه وسببه، ولا يسجّل حضورًا ولا يظهر له تنبيهًا', async () => {
  const w = await world();
  try {
    const first = await w.call(0, 'me');
    assertEquals(first.attendance, { requirement_id: REQ, asked: null }, 'لا خطوة بيده، فيُقال له ما ينتظره');
    const r = await w.call(0, 'workshop.ask', { kind: 'attended' });
    assertEquals([r.success, r.attendance.asked.kind], [true, 'attended'], r.message);
    await w.call(0, 'workshop.ask', { kind: 'attended' });
    assertEquals(claims(w).length, 1);
    assertEquals(w.tables.workshop_attendance.length, 0);
    const me = await w.call(0, 'me');
    assertEquals([me.attendance.asked.kind, (me.notices || []).length], ['attended', 0]);
    const rows = await waitingAttendance();
    assertEquals(rows.map((x: Row) => [x.name, x.claim, x.reason, x.session_id]), [['مشارك 1', 'attended', 'طلب مراجعة التسجيل. حضوره لم يُسجَّل ولا يوم قادم له', D1]]);
    const box = inboxOf({ attendance_check: attendanceItems(rows) });
    assertEquals([box.total, box.items[0].kind_ar, box.items[0].participant_id, box.items[0].to.tab], [1, 'حضور لم يُسجَّل', w.ps[0].id, 'activities']);
    const q = new URLSearchParams(box.items[0].to.query!);
    assertEquals([q.get('sub'), q.get('cohort'), q.get('req'), q.get('sheet')], ['workshops', COHORT, REQ, D1]);
  } finally { w.restore(); }
});

Deno.test('غيّر رأيه: يبقى الأخير وحده، ومن فاته يوم يُفتح ملفه لا ورقة اليوم', async () => {
  const w = await world();
  try {
    await w.call(0, 'workshop.ask', { kind: 'attended' });
    await w.call(0, 'workshop.ask', { kind: 'missed' });
    assertEquals(claims(w).map((o: Row) => o.ref.split(':').pop()), ['missed']);
    const [item] = inboxOf({ attendance_check: attendanceItems(await waitingAttendance()) }).items;
    assertEquals([item.sub, item.to], ['يوم فائت وسؤال عن البديل. حضوره لم يُسجَّل ولا يوم قادم له', { tab: 'participants', id: w.ps[0].id }]);
    assertEquals((await w.call(0, 'workshop.ask', { kind: 'x' })).success, false);
  } finally { w.restore(); }
});

Deno.test('التسجيل من الورقة: يخرج من الصندوق، ويصله خبر واحد بلا بريد، والسحب يسحب خبره', async () => {
  const w = await world({ days: [{ id: D1, h: -72 }, { id: D2, h: -48 }], needed: 2 });
  try {
    await w.call(0, 'workshop.ask', { kind: 'attended' });
    await mark(w, D1);
    // سُجّل يوم وبقي يوم: ما طلبه عن حاله السابقة أُجيب، ويبقى في الصندوق بحاله الجديدة
    assertEquals((await waitingAttendance()).map((x: Row) => [x.claim, x.reason, x.session_id]), [[null, 'سُجّل له 1 من 2 ولا يوم قادم له', D2]]);
    await mark(w, D2);
    assertEquals(await waitingAttendance(), []);
    const me = await w.call(0, 'me');
    assertEquals([me.attendance ?? null, me.notices.map((n: Row) => n.title)], [null, ['سُجّل حضورك']]);
    assert(me.notices[0].body.includes('اليوم 2'));
    assertEquals(w.tables.email_queue.length, 0);
    await mark(w, D2, false);
    assertEquals(w.tables.participant_observations.some((o: Row) => o.code === 'attendance_recorded' && o.ref === D2), false);
    assertEquals((await waitingAttendance()).length, 1);
  } finally { w.restore(); }
});

Deno.test('ما لا ينتظر أحدًا: يوم قادم، ومكتمل باعتماد، ومن حضر، وتوثيق آلي. ومن له خطوة لا يُقبل طلبه', async () => {
  for (const o of [{ days: [{ id: D1, h: -72 }, { id: D2, h: 48 }], needed: 2 }, { done: [0] }, { passed: [0] }, { attended: [[0, D1]] as [number, string][] }, { verify: 'auto' }]) {
    const w = await world(o as any);
    try {
      assertEquals(await waitingAttendance(), [], JSON.stringify(o));
      const r = await w.call(0, 'workshop.ask', { kind: 'attended' });
      assertEquals([r.success, r.code, claims(w).length], [false, 'no_hold', 0], JSON.stringify(o));
    } finally { w.restore(); }
  }
});

Deno.test('ورقة لم تُملأ: سطر واحد للدفعة، ومن طلب المراجعة يبقى باسمه', async () => {
  const w = await world({ people: FOLD_OVER + 3 });
  try {
    await w.call(0, 'workshop.ask', { kind: 'attended' });
    const items = attendanceItems(await waitingAttendance());
    assertEquals(items.map((i: Row) => i.title), ['مشارك 1', 'الدفعة الأولى']);
    assertEquals(items[1].sub, `${FOLD_OVER + 2} مشاركين بلا حضور مسجَّل في «حضور الأيام التدريبية»`);
  } finally { w.restore(); }
});

Deno.test('المطلوب أكثر مما أُقيم: يُقال السبب للإدارة، والتسجيل في القاعة نفسها لا خبر له', async () => {
  const w = await world({ needed: 2, attended: [[0, D1]] });
  try {
    assertEquals((await waitingAttendance()).map((x: Row) => [x.reason, x.session_id]), [['حضر 1 من 2 ولم تُقم أيام أكثر', null]]);
    await tellRecorded({ id: D2, ends_at: iso(2), title_ar: 'اليوم' }, [w.ps[0].id], []);
    assertEquals(w.tables.participant_observations.length, 0);
  } finally { w.restore(); }
});

Deno.test('مرحلة اختيارية أو خدمة: لا يقف أحد على حضورها، فلا تنتظر الإدارة', async () => {
  for (const rules of [{ mode: 'optional' }, { mode: 'on_demand' }, { lane: 'service' }]) {
    const w = await world();
    try {
      w.tables.journey_stages[0].rules = rules;
      assertEquals([(await w.call(0, 'me')).attendance ?? null, (await waitingAttendance()).length], [null, 0], JSON.stringify(rules));
    } finally { w.restore(); }
  }
});

Deno.test('دفعة أُغلقت: من طلب المراجعة يصل باسمه، ومن لم يطلب لا يُسأل عنه', async () => {
  const w = await world({ people: 2 });
  try {
    w.tables.cohorts[0].status = 'closed';
    assertEquals(await waitingAttendance(), []);
    assertEquals((await w.call(0, 'workshop.ask', { kind: 'attended' })).success, true);
    assertEquals((await waitingAttendance()).map((x: Row) => [x.name, x.claim]), [['مشارك 1', 'attended']]);
  } finally { w.restore(); }
});
