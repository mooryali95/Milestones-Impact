// تنزيل بيانات المشاركين (تصور 2026-12-01): مصفوفة الأدوار، والحجب بخلية «غير متاح»، وسطر التدقيق، واستبعاد حساب العرض والاختبار
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
const { participantsExport, coordParticipantsExport } = await import('./participants-export.ts');

const O1 = '11111111-1111-1111-1111-111111111111';
const O2 = '22222222-2222-2222-2222-222222222222';
const C1 = '33333333-3333-3333-3333-333333333333';
const C2 = '44444444-4444-4444-4444-444444444444';
const P = (id: string, x: any = {}) => ({ id, full_name: `م${id}`, job_title: 'مدير', email: `${id}@a.sa`, phone: '0500', organization_id: O1, organization_name: 'هيئة أ', status: 'enrolled', ...x });
const PEOPLE = [P('p1', { org_share_consented_at: '2026-11-01' }), P('p2'), P('p3', { organization_id: O2 }), P('pt', { is_test: true }), P('pd', { is_demo: true, organization_id: null })];

function deps(log: any[]) {
  return {
    members: async (id: string) => (id === C1 ? { cohort: { id: C1 }, ids: ['p1', 'p3'] } : id === C2 ? { cohort: { id: C2, organization_id: O2 }, ids: ['p2'] } : null),
    people: async ({ ids, orgId }: any) => PEOPLE.filter((p) => (!ids || ids.includes(p.id)) && (!orgId || p.organization_id === orgId)),
    advisorCohorts: async (eid: string) => (eid === 'e1' ? [{ id: C1, name: 'دفعة 1' }] : []),
    load: async () => ({
      placements: [{ participant_id: 'p1', dimension: 'leadership', level: 'advanced', approved_at: '2026-10-01' }, { participant_id: 'p2', dimension: 'leadership', level: 'beginner', approved_at: null }],
      baseline: { p1: { leadership: 71.25 } }, compare: { p1: { dimensions: [{ dimension: 'leadership', composite_pre: 70, composite_post: 82, change: 12 }] } },
      finals: { p1: { score: 88, decision: 'pass', status: 'approved' } }, capstones: { p1: { score: 4 } },
      journeys: { p1: { stage: 'التدريب', progress: 40 } }, attendance: { p1: { count: 3, total: 4 }, p2: { count: 0, total: 0 } }, active: {}, cohortOf: {},
    }),
    audit: async (...a: any[]) => { log.push(a); },
  };
}
const ADMIN = { kind: 'admin' as const, actor: 'm@x.sa', role: 'admin' };
const VIEWER = { kind: 'admin' as const, actor: 'v@x.sa', role: 'viewer' };
const coord = (perms: any) => ({ kind: 'coordinator' as const, actor: 'c@a.sa', orgId: O1, perms });
const ADV = { kind: 'advisor' as const, actor: 'e@x.sa', expertId: 'e1' };
const keys = (r: any) => r.columns.map((c: any) => c.key);
const col = (r: any, k: string) => r.rows.map((row: any[]) => row[keys(r).indexOf(k)]);

Deno.test('المدير: كل المجموعات بطلبها، ولا حساب عرض ولا اختبار، وسطر participants_export', async () => {
  const log: any[] = [];
  const r: any = await participantsExport(ADMIN, { scope: 'all', groups: ['identity', 'contact', 'levels', 'results', 'final', 'status'], format: 'csv' }, deps(log));
  assertEquals(col(r, 'name').sort(), ['مp1', 'مp2', 'مp3']);
  for (const k of ['email', 'leadership_score', 'leadership_approved', 'leadership_growth', 'final_score', 'doc_score', 'seen']) assert(keys(r).includes(k), k);
  assertEquals(col(r, 'final_decision')[0], 'اجتاز');
  assertEquals(col(r, 'leadership_growth')[0], 12);
  assertEquals(col(r, 'leadership_approved').slice(0, 2), ['معتمد', 'مبدئي']);
  assertEquals(log.length, 1);
  assertEquals(log[0].slice(0, 5), ['admin', 'm@x.sa', 'participants_export', 'participants', null]);
  assertEquals(log[0][6], { as: 'admin', scope: 'all', organization_id: null, groups: ['identity', 'contact', 'levels', 'results', 'final', 'status'], rows: 3, contact: true, format: 'csv' });
});

Deno.test('المدير: حساب الاختبار باختيار صريح وحده، وحساب العرض لا يدخل أبدًا', async () => {
  const r: any = await participantsExport(ADMIN, { scope: 'all', with_test: true }, deps([]));
  assertEquals(col(r, 'name').sort(), ['مp1', 'مp2', 'مp3', 'مpt']);
});

Deno.test('بلا مجموعات مطلوبة: المسموح عدا التواصل', async () => {
  const r: any = await participantsExport(ADMIN, { scope: 'all' }, deps([]));
  assertEquals(r.groups, ['identity', 'levels', 'results', 'final', 'status']);
  assertEquals(keys(r).includes('email'), false);
});

Deno.test('الإدارة للقراءة فقط: التواصل لا يصل ولو طُلب، ويُذكر محجوبًا وفي السجل contact=false', async () => {
  const log: any[] = [];
  const r: any = await participantsExport(VIEWER, { scope: 'all', groups: ['identity', 'contact', 'final'] }, deps(log));
  assertEquals(r.groups, ['identity', 'final']);
  assertEquals(r.withheld, ['contact']);
  assertEquals(JSON.stringify(r.rows).includes('@a.sa'), false);
  assertEquals(log[0][6].contact, false);
});

Deno.test('المنسق: جهته وحدها، والمستوى بلا درجة ولا اعتماد ولو لم يوافق المشارك (قرار المالك 2026-12-02)، ولا نهائية ولا نتائج أبدًا', async () => {
  const log: any[] = [];
  const r: any = await participantsExport(coord({ scores: true, contact: false, activity: false }), { groups: ['identity', 'contact', 'levels', 'results', 'final', 'status'] }, deps(log));
  assertEquals(col(r, 'name'), ['مp1', 'مp2']);
  assertEquals(r.groups, ['identity', 'levels', 'status']);
  assertEquals(r.withheld.sort(), ['contact', 'final', 'results']);
  for (const k of ['leadership_score', 'leadership_approved', 'final_score', 'doc_score', 'email', 'seen']) assertEquals(keys(r).includes(k), false, k);
  assertEquals(col(r, 'leadership_level'), ['احترافي', 'تأسيسي']);
  assertEquals(log[0].slice(0, 5), ['coordinator', 'c@a.sa', 'participants_export', 'organizations', O1]);
  assertEquals(log[0][6].organization_id, O1);
});

Deno.test('المنسق: التواصل بصلاحيته، وبلا صلاحية المستويات لا عمود مستوى', async () => {
  const r: any = await participantsExport(coord({ scores: false, contact: true }), { groups: ['identity', 'contact', 'levels'] }, deps([]));
  assertEquals(r.groups, ['identity', 'contact']);
  assertEquals(col(r, 'email'), ['p1@a.sa', 'p2@a.sa']);
});

Deno.test('المنسق: تضييق بدفعة يبقى داخل جهته، وجهة أخرى تُرفض بلا سجل', async () => {
  const log: any[] = [];
  const r: any = await participantsExport(coord({}), { scope: 'cohort', cohort_id: C1 }, deps(log));
  assertEquals(col(r, 'name'), ['مp1']);
  await assertRejects(() => participantsExport(coord({}), { scope: 'organization', organization_id: O2 }, deps(log)));
  await assertRejects(() => participantsExport(coord({}), { scope: 'cohort', cohort_id: C2 }, deps(log)));
  assertEquals(log.length, 1);
});

Deno.test('مستشار الدفعة: دفعاته وحدها، المستوى والحالة بلا تواصل ولا نهائية', async () => {
  const log: any[] = [];
  const r: any = await participantsExport(ADV, { groups: ['identity', 'contact', 'levels', 'final', 'status'] }, deps(log));
  assertEquals(col(r, 'name'), ['مp1', 'مp3']);
  assertEquals(r.groups, ['identity', 'levels', 'status']);
  assertEquals(keys(r).includes('leadership_score'), false);
  // actor_type مقيد في القاعدة: المستشار يُسجَّل system ودوره في التفاصيل
  assertEquals(log[0][0], 'system');
  assertEquals(log[0][6].as, 'advisor');
  await assertRejects(() => participantsExport(ADV, { scope: 'selected', ids: ['55555555-5555-5555-5555-555555555555'] }, deps(log)));
  await assertRejects(() => participantsExport(ADV, { scope: 'cohort', cohort_id: C2 }, deps(log)));
  await assertRejects(() => participantsExport(ADV, { scope: 'organization', organization_id: O1 }, deps(log)));
  await assertRejects(() => participantsExport({ ...ADV, expertId: 'e2' }, {}, deps(log)));
  assertEquals(log.length, 1);
});

Deno.test('نوع الفاعل في سطر التدقيق من القيم الأربع المسموحة في القاعدة لكل دور', async () => {
  const ok = ['admin', 'participant', 'system', 'coordinator'];
  for (const who of [ADMIN, coord({}), ADV]) {
    const log: any[] = [];
    await participantsExport(who as any, {}, deps(log));
    assert(ok.includes(log[0][0]), String(log[0][0]));
  }
});

// إكمال التنزيل (2026-12-01)
Deno.test('قبلي واحد في الملف: مع النتائج الكاملة الدرجة قبلي المقارنة لا آخر قبلي، ووحدها تُسمى آخر قياس قبلي', async () => {
  // p1 له قبليان: الأخير 71.25، وقبلي المقارنة المقترن بالبعدي 70
  const both: any = await participantsExport(ADMIN, { scope: 'all', groups: ['identity', 'levels', 'results'] }, deps([]));
  assertEquals(col(both, 'leadership_score')[0], 70);
  assertEquals(col(both, 'leadership_pre')[0], 70);
  // بلا النتائج الكاملة لا تُقرأ المقارنة (needs)، فالقيمة آخر قبلي
  const d = deps([]);
  const noCmp = { ...d, load: async () => ({ ...(await d.load()), compare: {} }) };
  const alone: any = await participantsExport(ADMIN, { scope: 'all', groups: ['identity', 'levels'] }, noCmp);
  assertEquals(col(alone, 'leadership_score')[0], 71.3);
  assert(alone.columns.find((c: any) => c.key === 'leadership_score').label.includes('آخر قياس قبلي'));
});

Deno.test('طلب مجموعات كلها خارج الصلاحية يُرفض برسالة صريحة لا بالافتراضي', async () => {
  await assertRejects(() => participantsExport(coord({ list: true, export: true }), { groups: ['levels'] }, deps([])), Error, 'صلاحيتك لا تشمل المستويات');
  const ok: any = await participantsExport(coord({ list: true, export: true }), { groups: ['levels', 'identity'] }, deps([]));
  assertEquals(ok.groups, ['identity']);
});

Deno.test('الحضور بالأيام من الرحلة: «حضر X من Y» وفارغ بلا أيام', async () => {
  const r: any = await participantsExport(ADMIN, { scope: 'all', groups: ['identity', 'status'] }, deps([]));
  assertEquals(r.columns.find((c: any) => c.key === 'attendance').label, 'الحضور (أيام)');
  assertEquals(col(r, 'attendance').slice(0, 2), ['حضر 3 من 4', null]);
});

Deno.test('المعاينة: العدد بلا قراءة ولا تسجيل، والحالة فوق السقف 413', async () => {
  const log: any[] = [];
  let loaded = 0;
  const d = { ...deps(log), load: async () => { loaded++; return {}; } };
  const p: any = await participantsExport(ADMIN, { scope: 'all', preview: true }, d);
  assertEquals([p.count, p.over, loaded, log.length], [3, false, 0, 0]);
  const many = Array.from({ length: 401 }, (_, i) => P(`x${i}`));
  const big = { ...d, people: async () => many };
  const pv: any = await participantsExport(ADMIN, { scope: 'all', groups: ['status'], preview: true }, big);
  assertEquals(pv.over, true);
  await assertRejects(() => participantsExport(ADMIN, { scope: 'all', groups: ['status'] }, big), Error, 'حدها 400');
  const id: any = await participantsExport(ADMIN, { scope: 'all', groups: ['identity'] }, big);
  assertEquals(id.rows.length, 401);
});

// جاهزية الإطلاق 2026-12-04: مجموعة «المبادرة» للمنسق بإذن «المبادرات» وبمفتاح رؤية الجهة coord_initiatives معًا، كما تُحجب
// المبادرات في لوحة الجهة وتصديرها وتحميل الوثيقة. الإدارة تحجبها للجهة فلا تخرج في Excel
Deno.test('coord.participants-export: المبادرة تُحجب إن حجبتها الإدارة عن الجهة ولو كان للحساب إذن المبادرات', async () => {
  const c = { organization_id: O1, email: 'c@a.sa', template: 'program', permissions: { list: true, export: true, initiatives: true } };
  const asked: any[] = [];
  const withVis = (coord_initiatives: boolean) => ({ ...deps([]), orgVis: async (id: string) => { asked.push(id); return { coord_initiatives }; } });
  const shown: any = await coordParticipantsExport(c, { groups: ['identity', 'initiative'] }, withVis(true));
  assertEquals(shown.groups, ['identity', 'initiative']);
  const hidden: any = await coordParticipantsExport(c, { groups: ['identity', 'initiative'] }, withVis(false));
  assertEquals(hidden.groups, ['identity']);
  assertEquals(hidden.withheld, ['initiative']);
  assertEquals(asked, [O1, O1]);
  // بلا إذن المبادرات لا تُقرأ الرؤية أصلًا، ولا مبادرة
  const none: any = await coordParticipantsExport({ ...c, permissions: { list: true, export: true } }, { groups: ['identity', 'initiative'] }, withVis(true));
  assertEquals(none.groups, ['identity']);
  assertEquals(asked.length, 2);
  // والقائمة والتصدير شرطان كما كانا
  await assertRejects(() => coordParticipantsExport({ ...c, permissions: { list: false, export: true, initiatives: true } }, {}, withVis(true)));
});
