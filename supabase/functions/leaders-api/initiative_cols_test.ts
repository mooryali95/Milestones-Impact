// أعمدة المبادرة في قوائم المشاركين وتنزيلاتهم (قرار المالك 2026-12-02): المصدر الواحد initiativeStatusFor، وحجبها على الخادم
// عن مشرف الجهة بلا إذن «المبادرات»
import './_test_env.ts';
import { assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const { participantsExport } = await import('./participants-export.ts');
const { initiativeStatusFor, _completenessBuilder } = await import('./capstone.ts');
const { exportPolicy } = await import('./participants-export.js');

const O1 = '11111111-1111-1111-1111-111111111111';
const PEOPLE = [{ id: 'p1', full_name: 'أ', organization_id: O1, org_share_consented_at: '2026-11-01' }, { id: 'p2', full_name: 'ب', organization_id: O1 }];
const INI = { p1: { initiative: 'مبادرة أ', doc_stage: 'معتمدة', card_state: 'approved', doc_done: true, completion: 100 }, p2: { initiative: null, doc_stage: 'لم يبدأ', doc_done: false, completion: 0 } };
const deps = (seen: string[][]) => ({
  hiddenCards: async () => new Set<string>(), members: async () => null, advisorCohorts: async () => [{ id: 'c1' }],
  people: async () => PEOPLE,
  load: async (_ps: any[], groups: string[]) => { seen.push(groups); return { initiatives: groups.includes('initiative') ? INI : {} }; },
  audit: async () => {},
});
const coord = (perms: any) => ({ kind: 'coordinator' as const, actor: 'c@a.sa', orgId: O1, perms });
const keys = (r: any) => r.columns.map((c: any) => c.key);

Deno.test('مشرف الجهة بلا إذن المبادرات: لا مجموعة ولا عمود مبادرة في الرد، وطلبها وحدها يُرفض', async () => {
  const seen: string[][] = [];
  const r: any = await participantsExport(coord({ list: true, export: true }), { scope: 'all', groups: ['identity', 'initiative'] }, deps(seen));
  assertEquals(r.groups, ['identity']);
  assertEquals(r.withheld, ['initiative']);
  for (const k of ['initiative', 'doc_stage', 'doc_done', 'completion']) assertEquals(keys(r).includes(k), false);
  assertEquals(seen[0].includes('initiative'), false);
  await assertRejects(() => participantsExport(coord({ list: true, export: true }), { scope: 'all', groups: ['initiative'] }, deps([])));
});

Deno.test('مشرف الجهة بإذن المبادرات: الأعمدة الأربعة بقيمها', async () => {
  const r: any = await participantsExport(coord({ list: true, export: true, initiatives: true }), { scope: 'all', groups: ['identity', 'initiative'] }, deps([]));
  // «بطاقة المبادرة» عمود منفصل بعد «حالة الوثيقة» (تصور البطاقة والوثيقة، المرحلة 3)
  assertEquals(keys(r).slice(-5), ['initiative', 'doc_stage', 'card_state', 'doc_done', 'completion']);
  assertEquals(r.rows.map((x: any[]) => x.slice(-5)), [['مبادرة أ', 'معتمدة', 'معتمدة', 'نعم', 100], [null, 'لم يبدأ', null, 'لا', 0]]);
});

Deno.test('الإدارة تصلها المبادرة ولا تُختار افتراضيًا، ومستشار الدفعة لا يصله بلا إذن تمنحه الإدارة', async () => {
  assertEquals(exportPolicy({ kind: 'admin', role: 'viewer' }).groups.includes('initiative'), true);
  assertEquals(exportPolicy({ kind: 'advisor' }).groups.includes('initiative'), false);
  const adv = { kind: 'advisor' as const, actor: 'x@a.sa', expertId: 'e1' };
  const ra: any = await participantsExport(adv as any, { scope: 'all', groups: ['identity', 'initiative'] }, deps([]));
  for (const k of ['initiative', 'doc_stage', 'doc_done', 'completion']) assertEquals(keys(ra).includes(k), false);
  await assertRejects(() => participantsExport(adv as any, { scope: 'all', groups: ['initiative'] }, deps([])));
  const r: any = await participantsExport({ kind: 'admin', actor: 'm@x.sa', role: 'admin' }, { scope: 'all' }, deps([]));
  assertEquals(r.groups.includes('initiative'), false);
});

Deno.test('initiativeStatusFor: الاسم من البطاقة، والحالة من capstoneStage، و«أتمّ» المعتمدة المكتملة، والنسبة من الاكتمال، ولم يبدأ لمن لا بطاقة له', async () => {
  installFake({
    capstones: [{ participant_id: 'p1', status: 'approved', readiness: 96.6, doc_options: {} }, { participant_id: 'p3', status: 'submitted', readiness: 80 }],
    model_submissions: [{ participant_id: 'p1', answers: { title: ' مبادرة أ ' }, learning_models: { key: 'initiative-charter' } }],
    participants: [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }],
  }, { embed: (t, row) => (t === 'model_submissions' ? row : null) });
  // الاكتمال من البناء (docCompleteness، قرار المالك 2026-12-09): المعتمدة مكتملة، والمقدَّمة ناقصة الختاميين
  _completenessBuilder(async (p: any) => (p.id === 'p1' ? { done: 9, total: 9, pct: 100, closing_left: 0 } : { done: 7, total: 9, pct: 78, closing_left: 2 }));
  try {
    const x = await initiativeStatusFor(['p1', 'p2', 'p3']);
    assertEquals(x.p2, { initiative: null, doc_stage: 'لم يبدأ', doc_done: false, completion: 0, stage: 'not_started', readiness: null, doc_submitted: false, completeness: null, fully_complete: false, card_state: null });
    // مفتاح المرحلة (initiativeStageKey) مع الحالة نفسها: إضافة لا تغيّر أعمدة التنزيل
    assertEquals([x.p1.stage, x.p3.stage], ['approved', 'submitted']);
    // «أتمّ» كانت «قُدّمت»: صارت المعتمدة المكتملة، و«قُدّمت» حقل منفصل
    assertEquals([x.p3.doc_done, x.p3.doc_submitted], [false, true]);
    assertEquals([x.p3.completion, x.p3.readiness], [78, 80]);
    assertEquals(x.p1.initiative, 'مبادرة أ');
    assertEquals(x.p1.doc_stage, 'معتمدة');
    assertEquals([x.p1.doc_done, x.p1.completion, x.p1.readiness], [true, 100, 97]);
  } finally { _completenessBuilder(null); }
});

Deno.test('initiativeStatusFor للإدارة: المقيَّمة دون العتبة في مهلة إعادة التقديم تأخذ حالة stageFor لا الحالة المجردة', async () => {
  const today = new Date().toISOString().slice(0, 10);
  installFake({
    capstones: [{ participant_id: 'p9', status: 'accepted', score: 40, reviewed_at: today, readiness: 90, doc_options: {} }],
    model_submissions: [], participants: [{ id: 'p9', full_name: 'ط' }], final_evaluations: [],
  }, { embed: (t, row) => (t === 'model_submissions' ? row : null) });
  _completenessBuilder(async () => ({ done: 8, total: 8, pct: 100, closing_left: 0 }));
  try {
    const plain = await initiativeStatusFor(['p9']);
    const adm = await initiativeStatusFor(['p9'], { admin: true, live: false });
    assertEquals(typeof adm.p9.doc_stage, 'string');
    // بلا بناء حي: الجاهزية المحفوظة، والاكتمال للمعتمدة وحدها (المقيَّمة null)
    assertEquals([adm.p9.readiness, adm.p9.completion], [90, null]);
    assertEquals(plain.p9.completion, 100);
    assertEquals(plain.p9.doc_done, adm.p9.doc_done);
  } finally { _completenessBuilder(null); }
});

// إذن «المبادرات» لمستشار الدفعة (قرار المالك 2026-12-02): مفتاح رؤية الدفعة adv_initiatives، مغلق افتراضيًا
const K1 = '55555555-5555-5555-5555-555555555555';
const K2 = '66666666-6666-6666-6666-666666666666';
Deno.test('مستشار الدفعة بإذن المبادرات: الأعمدة الأربعة لمشاركي دفعته الممنوحة وحدها', async () => {
  const { VISIBILITY_DEFAULTS } = await import('./visibility.js');
  assertEquals(VISIBILITY_DEFAULTS.adv_initiatives, false);
  const adv = { kind: 'advisor' as const, actor: 'x@a.sa', expertId: 'e1' };
  const d = {
    ...deps([]),
    advisorCohorts: async () => [{ id: K1 }, { id: K2 }],
    members: async (id: string) => (id === K1 ? { cohort: { id }, ids: ['p1'] } : id === K2 ? { cohort: { id }, ids: ['p2'] } : null),
    people: async ({ ids }: any) => PEOPLE.filter((p) => !ids || ids.includes(p.id)),
    cohortVis: async (id: string) => ({ adv_initiatives: id === K1 }),
  };
  const r: any = await participantsExport(adv as any, { groups: ['identity', 'initiative'] }, d);
  assertEquals(keys(r).slice(-5), ['initiative', 'doc_stage', 'card_state', 'doc_done', 'completion']);
  assertEquals(r.withheld, []);
  assertEquals(r.rows.map((x: any[]) => x.slice(-5)), [['مبادرة أ', 'معتمدة', 'معتمدة', 'نعم', 100], [null, null, null, null, null]]);
  // دفعة غير ممنوحة وحدها: لا مجموعة، وطلبها وحدها 403
  const r2: any = await participantsExport(adv as any, { scope: 'cohort', cohort_id: K2, groups: ['identity', 'initiative'] }, d);
  assertEquals(r2.withheld, ['initiative']);
  assertEquals(keys(r2).includes('initiative'), false);
  const err: any = await participantsExport(adv as any, { scope: 'cohort', cohort_id: K2, groups: ['initiative'] }, d).catch((e) => e);
  assertEquals(err.status, 403);
  const none: any = await participantsExport(adv as any, { groups: ['initiative'] }, { ...d, cohortVis: async () => ({}) }).catch((e) => e);
  assertEquals(none.status, 403);
});

Deno.test('منح المبادرات وسحبها لمستشار الدفعة يُسجَّلان في cohort.visibility', async () => {
  const { widened, cleanVisibility } = await import('./visibility.js');
  assertEquals(widened({ adv_initiatives: false }, { adv_initiatives: true }), ['adv_initiatives']);
  assertEquals(cleanVisibility({ adv_initiatives: false }), { adv_initiatives: false });
});
