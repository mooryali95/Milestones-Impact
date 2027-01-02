// مبادرة بدأت في جهة سابقة (المرحلة 1 من «الرحلة وما بعدها»، اعتماد المالك 2027-01-02): الجهة الحالية ترى أنها أُنجزت وحدها، في كل مسار يصلها
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const X = await import('./capstone.ts');
const CE = await import('./cohort-export.ts');
const PE = await import('./participants-export.ts');
const T = await import('./tracking.ts');
const PO = await import('./prior-org.ts');
const { initiativeStart, priorOrg, PRIOR_ORG_AR } = await import('./prior-org.js');
const { Fail } = await import('./core.ts');
const { resetSettingsCache } = await import('./settings.ts');
const { resetFallbackCache } = await import('./fallback-advisor.ts');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(970001), OLD = U(970002), NOW = U(970003), C = U(970010), MC = U(970030);
const TITLE = 'مبادرة الجهة الأولى السرية', GOAL = 'هدف لا يخص الثانية';
const coord = { id: U(970060), organization_id: NOW, email: 'c@example.test', permissions: { list: true, export: true, initiatives: true }, template: 'program' };
const snapshot = { meta: { initiative: TITLE, status: 'approved' }, cost: { withContingency: 750000 }, sections: [], benefits: [], plan: [] };

function world({ moves = [['2026-12-01T00:00:00Z', OLD, NOW]] as [string, string | null, string | null][], approved = true, fail = null as string | null } = {}) {
  const t: Record<string, Row[]> = {
    organizations: [{ id: OLD, name: 'الأولى', status: 'active' }, { id: NOW, name: 'الثانية', status: 'active' }], experts: [], cohort_experts: [], cohort_groups: [], cohort_group_members: [],
    cohorts: [{ id: C, name: 'دفعة', status: 'running', is_default: false, organization_id: NOW, advisor_expert_id: null }],
    participants: [{ id: P, full_name: 'قائد', email: 'p@example.test', organization_id: NOW, organization_name: 'الثانية', is_demo: false, is_test: false, status: 'active' }],
    enrollments: [{ participant_id: P, cohort_id: C, status: 'active', created_at: '2026-12-01T00:00:00Z' }],
    learning_models: [{ id: MC, key: 'initiative-charter', title_ar: 'البطاقة', fields: [{ key: 'title', label: 'الاسم', type: 'text' }, { key: 'objective', label: 'الهدف', type: 'text' }], capstone_sort: 1, dimension: 'milestone', active: true, sort: 1, min_level: 'beginner' }],
    model_submissions: [{ id: U(970040), participant_id: P, model_id: MC, status: 'reviewed', answers: { title: TITLE, objective: GOAL }, submitted_at: '2026-10-05T00:00:00Z', reviewed_at: '2026-10-08T00:00:00Z', updated_at: '2026-10-08T00:00:00Z' }],
    capstones: [{ participant_id: P, status: approved ? 'approved' : 'draft', created_at: '2026-10-09T00:00:00Z', submitted_at: approved ? '2026-11-01T00:00:00Z' : null, approved_at: approved ? '2026-11-10T00:00:00Z' : null, doc_options: {}, snapshot: approved ? snapshot : null }],
    placements: ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: P, dimension, level: 'beginner', approved_at: '2026-10-01T00:00:00Z' })),
    audit_log: moves.map(([created_at, from, to], i) => ({ id: i + 1, entity: 'participants', entity_id: P, action: i % 2 ? 'sponsor.approve' : 'participant.org', created_at, before: from ? { org: from } : null, after: { org: to } })),
    programs: [{ id: 'prog', is_default: true, name: 'البرنامج' }], app_settings: [], final_evaluations: [], capstone_updates: [], capstone_versions: [], capstone_assessments: [], capstone_resets: [],
  };
  installFake(t, { embed: (n, r, all) => (n === 'model_submissions' || n === 'capstones' ? { participants: all.participants.find((p) => p.id === r.participant_id) || null, learning_models: all.learning_models.find((m) => m.id === r.model_id) || null, 'learning_models.key': all.learning_models.find((m) => m.id === r.model_id)?.key } : null),
    fail: (table) => (fail && table === fail ? { code: '57014', message: 'timeout' } : null) });
  resetSettingsCache(); resetFallbackCache();
  return t;
}
const quiet = async <T>(fn: () => Promise<T>) => { const real = console.error; console.error = () => {}; try { return await fn(); } finally { console.error = real; } };
const SECRET = [TITLE, GOAL, '750000'];

Deno.test('القاعدة: أول جهة عاشت فيها المبادرة بعد بدئها، لا كل نقل', () => {
  const start = initiativeStart({ created_at: '2026-10-09T00:00:00Z' }, { submitted_at: '2026-10-05T00:00:00Z' });
  assertEquals(start, Date.parse('2026-10-05T00:00:00Z'));
  const at = (moves: [string, string | null][], org: string | null, approved_at: string | null = null) => priorOrg({ org, start, approved_at, moves: moves.map(([a, from]) => ({ at: a, from })) });
  assertEquals(at([['2026-12-01', OLD]], NOW), { done: false });
  assertEquals(at([['2026-12-01', OLD]], NOW, '2026-11-10'), { done: true });
  assertEquals(at([['2026-12-01', OLD]], NOW, '2026-12-20'), { done: false });
  // بدأت بلا جهة ثم دخلت جهة واحدة، ونقل سابق لبدئها، ومن عاد إلى جهته الأولى: لا حجب
  assertEquals([at([['2026-12-01', null]], NOW), at([['2026-09-01', OLD]], NOW), at([['2026-12-01', OLD], ['2026-12-05', NOW]], OLD)], [null, null, null]);
  // بدأت بلا جهة، ثم الأولى، ثم الثانية: تُحجب عن الثانية
  assertEquals(at([['2026-11-01', null], ['2026-12-01', OLD]], NOW), { done: false });
  assertEquals([at([['2026-12-01', OLD]], null), priorOrg({ org: NOW, start: null, moves: [{ at: '2026-12-01', from: OLD }] })], [{ done: false }, null]);
});

Deno.test('أُنجزت في الأولى: الثانية ترى «أُنجز سابقًا» باسم صاحبها وحده، ولا يُعد في معتمدها ولا أثرها', async () => {
  world();
  const [row] = await quiet(() => X.orgList(NOW)) as Row[];
  assertEquals([row.full_name, row.prior_org, row.status, row.stage.label, row.initiative, row.cost, row.tracking, row.approved_at], ['قائد', true, 'prior', PRIOR_ORG_AR.done, null, null, null, null]);
  const st: any = await quiet(() => X.orgInitiativeStats(NOW));
  assertEquals([st.approved ?? 0, st.total ?? 1], [0, 1]);
  assertEquals((await T.orgOutcomes(NOW)).totals.approved, 0);
  for (const fn of [() => X.orgDoc(NOW, { participant_id: P }, coord.permissions, coord), () => X.coordDocExport(coord, { participant_id: P })]) {
    assertEquals(((await assertRejects(() => quiet(fn as () => Promise<unknown>), Fail)) as any).code, 'prior_org');
  }
  const out: any = await quiet(async () => ({
    register: await X.orgList(NOW), cohort: await CE.coordExport(coord, { cohort_id: C, include: 'all' }), org: await CE.coordExport(coord, { scope: 'organization', include: 'all' }),
    people: await PE.coordParticipantsExport(coord, { scope: 'all', groups: ['identity', 'initiative'] }),
  }));
  for (const [k, v] of Object.entries(out)) for (const x of SECRET) assert(!JSON.stringify(v).includes(x), `${k}: ${x}`);
  assert(JSON.stringify(out.people).includes(PRIOR_ORG_AR.done));
  assertEquals(out.cohort.rows.length, 0);
});

Deno.test('لم تُعتمد بعد: يكملها في الثانية، فتظهر مرحلتها وحدها بلا محتوى', async () => {
  world({ approved: false });
  const [row] = await quiet(() => X.orgList(NOW)) as Row[];
  assertEquals([row.prior_org, row.status, row.initiative, row.objective], [true, 'draft', null, null]);
  assert(row.stage.label && row.stage.key !== 'prior');
});

Deno.test('بلا نقل من جهة لا يتغير شيء، وتعذّر قراءة السجل يحجب ولا يكشف', async () => {
  world({ moves: [['2026-12-01T00:00:00Z', null, NOW]] });
  const [row] = await quiet(() => X.orgList(NOW)) as Row[];
  assertEquals([row.initiative, row.status, 'prior_org' in row], [TITLE, 'approved', false]);
  world({ fail: 'audit_log' });
  assertEquals([...(await quiet(() => PO.priorOrgOf([P])))], [[P, { done: false }]]);
  assertEquals((await PO.priorOrgOf([])).size, 0);
});

const resub = (t: Record<string, Row[]>) => Object.assign(t.model_submissions[0], { status: 'submitted', submitted_at: '2026-12-10T00:00:00Z', updated_at: '2026-12-10T00:00:00Z', reviewed_at: null });
Deno.test('بطاقة بدأت في الأولى وأُعيد إرسالها في الثانية: أول مراجعة أو أول نقاط تحفظ بدايتها، ونقاط مبادرة صُفّرت قبلها لا تحجب الجديدة', async () => {
  const bare = () => { const t = world({ approved: false }); t.capstones = []; resub(t); return t; };
  bare();
  assertEquals([...(await PO.priorOrgOf([P]))], []);
  let t = bare();
  t.audit_log.push({ id: 90, entity: 'model_submissions', entity_id: U(970040), action: 'submission.review', created_at: '2026-10-08T00:00:00Z' });
  assertEquals([...(await PO.priorOrgOf([P]))], [[P, { done: false }]]);
  t = bare();
  t.points_ledger = [{ participant_id: P, source: 'model', ref_id: MC, created_at: '2026-10-05T00:00:00Z' }];
  assertEquals((await PO.priorOrgOf([P])).size, 1);
  t.capstone_resets = [{ id: U(970070), participant_id: P, created_at: '2026-12-05T00:00:00Z', archived: {} }];
  assertEquals((await PO.priorOrgOf([P])).size, 0);
});

Deno.test('حساب دُمج في آخر من جهة غيرها: تاريخ المبادرة من الحساب الذي جاءت منه', async () => {
  const DUP = U(970003 + 500), M = U(970080);
  const merged = (from: string | null, brought: boolean, own: [string, string | null, string | null][] = []) => {
    const t = world({ moves: own });
    t.participants.push({ id: DUP, organization_id: from, status: 'suspended' });
    t.participant_merges = [{ id: M, kept_id: P, merged_id: DUP, created_at: '2026-12-02T00:00:00Z', restored_at: null }];
    t.participant_merge_rows = brought ? [{ id: 1, merge_id: M, tbl: 'leaders.model_submissions', col: 'participant_id', ref: { pk: { id: U(970040) } } }] : [];
  };
  merged(OLD, true);
  assertEquals([...(await PO.priorOrgOf([P]))], [[P, { done: true }]]);
  // من الجهة نفسها، أو مبادرة الحساب الباقي: لا حجب. ونقلة الباقي قبل الدمج لا تخص مبادرة جاءت من غيره
  merged(NOW, true); assertEquals((await PO.priorOrgOf([P])).size, 0);
  merged(OLD, false); assertEquals((await PO.priorOrgOf([P])).size, 0);
  merged(NOW, true, [['2026-11-20T00:00:00Z', OLD, NOW]]); assertEquals((await PO.priorOrgOf([P])).size, 0);
});

Deno.test('أُرشفت بعد أن اعتُمدت في الثانية وقد بدأت في الأولى: لا اسم ولا كلفة في سجل الثانية ولا أثرها، وتعذّر القراءة يحجب', async () => {
  const arch = (moves: [string, string | null, string | null][], fail: string | null = null) => {
    const t = world({ moves, fail });
    t.capstones = []; t.model_submissions = [];
    t.capstone_resets = [{ id: U(970090), participant_id: P, created_at: '2026-12-30T00:00:00Z', context: { reason: 'new_program', organization_id: NOW }, capstone: { participant_id: P, status: 'approved', created_at: '2026-10-09T00:00:00Z', approved_at: '2026-12-20T00:00:00Z', snapshot }, submissions: [], updates: [] }];
    const real = (t.capstone_resets[0] as Row);
    real['archived->context'] = real.context; real['archived->capstone'] = real.capstone; real.archived = { context: real.context, capstone: real.capstone };
    real.participants = t.participants[0];
  };
  const seen = async () => quiet(async () => [(await T.orgPrevious(NOW)).length, (await T.orgOutcomes(NOW)).totals.approved]);
  arch([['2026-12-01T00:00:00Z', null, NOW]]);
  assertEquals(await seen(), [1, 1]);
  arch([['2026-12-01T00:00:00Z', OLD, NOW]]);
  assertEquals(await seen(), [0, 0]);
  arch([['2026-12-01T00:00:00Z', null, NOW]], 'audit_log');
  assertEquals(await seen(), [0, 0]);
});

Deno.test('دمج حسابين لكل منهما وثيقة: وثيقة الباقي بتاريخه هو، ومن دُمج فيه حساب سبق أن دُمج فيه غيره تُتبع سلسلته', async () => {
  const D = U(970600), E2 = U(970601), M1 = U(970081), M2 = U(970082);
  const both = (org: string | null, own: [string, string | null, string | null][]) => {
    const t = world({ moves: own });
    t.participants.push({ id: D, organization_id: org });
    t.participant_merges = [{ id: M1, kept_id: P, merged_id: D, created_at: '2026-12-10T00:00:00Z', restored_at: null }];
    t.participant_merge_rows = [{ id: 1, merge_id: M1, kind: 'deleted', tbl: 'leaders.capstones', col: 'participant_id', ref: { row: {} } }];
  };
  both(NOW, [['2026-12-01T00:00:00Z', OLD, NOW]]);
  assertEquals([...(await PO.priorOrgOf([P]))], [[P, { done: true }]]);
  both(OLD, []);
  assertEquals((await PO.priorOrgOf([P])).size, 0);
  const t = world({ moves: [] });
  t.participants.push({ id: D, organization_id: NOW }, { id: E2, organization_id: OLD });
  t.participant_merges = [{ id: M1, kept_id: D, merged_id: E2, created_at: '2026-11-20T00:00:00Z', restored_at: null }, { id: M2, kept_id: P, merged_id: D, created_at: '2026-12-10T00:00:00Z', restored_at: null }];
  t.participant_merge_rows = [M1, M2].map((merge_id, i) => ({ id: i, merge_id, kind: 'set', tbl: 'leaders.model_submissions', col: 'participant_id', ref: { pk: { id: U(970040) } } }));
  assertEquals([...(await PO.priorOrgOf([P]))], [[P, { done: true }]]);
});

Deno.test('مبادرة ثانية أُرسلت بطاقتها في الأولى وأُعيدت في الثانية بلا أثر ثابت: لا تُكشف، وما بدأ بعد النقل يظهر', async () => {
  const t = world({ approved: false });
  t.capstones = []; resub(t);
  t.capstone_resets = [{ id: U(970070), participant_id: P, created_at: '2026-11-15T00:00:00Z', archived: {} }];
  assertEquals((await PO.priorOrgOf([P])).size, 1);
  t.capstone_resets[0].created_at = '2026-12-01T00:00:01Z';
  assertEquals((await PO.priorOrgOf([P])).size, 0);
});
