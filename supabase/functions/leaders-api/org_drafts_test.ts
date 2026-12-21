// مسودات المشارك عند الجهة (قرار المالك 2026-12-21): بمفتاح coord_drafts وحده، مطفأ افتراضيًا، بمنطق adv_drafts نفسه وباستثناء الدفعة.
// كل مسار يصل الجهة: السجل، والوثيقة، وتحميلها، وتصدير الدفعة، وتنزيل المشاركين. قاعدة في الذاكرة بلا شبكة
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const X = await import('./capstone.ts');
const CE = await import('./cohort-export.ts');
const PE = await import('./participants-export.ts');
const { resetSettingsCache } = await import('./settings.ts');
const { resetFallbackCache } = await import('./fallback-advisor.ts');
const { VISIBILITY_DEFAULTS } = await import('./visibility.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(950001), ORG = U(950002), C = U(950010), MC = U(950030), MD = U(950031), MS = U(950032);
const TITLE = 'اسم مبادرة لم يُرسل', GOAL = 'هدف لم يُرسل', TEXT = 'نص فصل لم يُرسل', SUM = 'خلاصة لم تُرسل', SENT = 'نص مُرسل';
const model = (id: string, key: string, sort: number, field: string) => ({ id, key, title_ar: key, fields: [{ key: field, label: field, type: 'text' }], capstone_sort: sort, dimension: 'milestone', active: true, sort, min_level: 'beginner' });

function world(o: { global?: boolean; cohort?: boolean; adv?: boolean; card?: string; capSubmitted?: string | null } = {}) {
  const t: Record<string, Row[]> = {
    organizations: [{ id: ORG, name: 'جهة', status: 'active' }], experts: [], cohort_experts: [], cohort_groups: [], cohort_group_members: [],
    cohorts: [{ id: C, name: 'دفعة', status: 'running', is_default: false, organization_id: ORG, advisor_expert_id: null, ...(o.cohort != null ? { visibility: { coord_drafts: o.cohort } } : {}) }],
    participants: [{ id: P, full_name: 'قائد', email: 'p@example.test', organization_id: ORG, organization_name: 'جهة', is_demo: false, is_test: false, status: 'active' }],
    enrollments: [{ participant_id: P, cohort_id: C, status: 'active', created_at: '2026-10-01T00:00:00Z' }],
    learning_models: [{ ...model(MC, 'initiative-charter', 1, 'title'), fields: [{ key: 'title', label: 'الاسم', type: 'text' }, { key: 'objective', label: 'الهدف', type: 'text' }] }, model(MD, 'raid', 2, 'risk'), model(MS, 'milestone-register', 3, 'x')],
    model_submissions: [
      { id: U(950040), participant_id: P, model_id: MC, status: o.card || 'draft', answers: { title: TITLE, objective: GOAL }, submitted_at: null, updated_at: '2026-12-10T00:00:00Z' },
      { id: U(950041), participant_id: P, model_id: MD, status: 'draft', answers: { risk: TEXT }, submitted_at: null, updated_at: '2026-12-10T00:00:00Z' },
      { id: U(950042), participant_id: P, model_id: MS, status: 'submitted', answers: { x: SENT }, submitted_at: '2026-12-09T00:00:00Z', updated_at: '2026-12-09T00:00:00Z' }],
    capstones: [{ participant_id: P, status: 'draft', summary_ar: SUM, submitted_at: o.capSubmitted ?? null, doc_options: {} }],
    app_settings: o.global != null || o.adv != null ? [{ key: 'visibility', value: { ...(o.global != null ? { coord_drafts: o.global } : {}), ...(o.adv != null ? { adv_drafts: o.adv } : {}) } }] : [],
    placements: ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: P, dimension, level: 'beginner', approved_at: '2026-10-01T00:00:00Z' })),
    programs: [{ id: 'prog', is_default: true, name: 'البرنامج' }], audit_log: [], final_evaluations: [], capstone_updates: [], capstone_versions: [], capstone_assessments: [],
  };
  installFake(t, { embed: (n, r, all) => (n === 'model_submissions' ? { participants: all.participants.find((p) => p.id === r.participant_id) || null, learning_models: all.learning_models.find((m) => m.id === r.model_id) || null } : null) });
  resetSettingsCache(); resetFallbackCache();
  return t;
}
const quiet = async <T>(fn: () => Promise<T>) => { const real = console.error; console.error = () => {}; try { return await fn(); } finally { console.error = real; } };
const coord = { id: U(950060), organization_id: ORG, email: 'c@example.test', permissions: { list: true, export: true, initiatives: true }, template: 'program' };
// كل ما يصل الجهة عن المشارك، بمساره
const paths = async (): Promise<Record<string, any>> => quiet(async () => ({
  register: await X.orgList(ORG),
  doc: await X.orgDoc(ORG, { participant_id: P }, coord.permissions, coord),
  file: await X.coordDocExport(coord, { participant_id: P }),
  cohort: await CE.coordExport(coord, { cohort_id: C, include: 'all' }),
  org: await CE.coordExport(coord, { scope: 'organization', include: 'all' }),
  people: await PE.coordParticipantsExport(coord, { scope: 'all', groups: ['identity', 'initiative'] }),
}));
const UNSENT = [TITLE, GOAL, TEXT, SUM];

Deno.test('مطفأ افتراضيًا: لا اسم مبادرة ولا هدف ولا نص مسودة في أي مسار، والمُرسل يصل، والصف باقٍ بحالته', async () => {
  assertEquals(VISIBILITY_DEFAULTS.coord_drafts, false);
  world({ adv: true });   // مفتاح الخبير لا يفتح للجهة
  const r = await paths();
  for (const [k, v] of Object.entries(r)) for (const x of UNSENT) assert(!JSON.stringify(v).includes(x), `${k}: ${x}`);
  assertEquals(r.register.length, 1);
  assertEquals([r.register[0].draft_hidden, r.register[0].initiative, r.register[0].objective, r.register[0].full_name], [true, null, null, 'قائد']);
  assertEquals(r.doc.doc.sections.find((s: Row) => s.key === 'raid').draft_hidden, true);
  assert(JSON.stringify(r.doc.doc).includes(SENT) && JSON.stringify(r.file.doc).includes(SENT));
  assertEquals([r.cohort.rows.length, r.org.rows.length, r.people.rows.length], [1, 1, 1]);
});

Deno.test('المفتاح العام أو استثناء الدفعة يفتحها، واستثناء الدفعة يغلقها فوق العام', async () => {
  for (const o of [{ global: true }, { cohort: true }]) {
    world(o);
    const r = await paths();
    assertEquals([r.register[0].initiative, r.register[0].objective, 'draft_hidden' in r.register[0]], [TITLE, GOAL, false]);
    for (const k of ['doc', 'file']) for (const x of [TITLE, TEXT, SUM]) assert(JSON.stringify(r[k]).includes(x), `${k}: ${x}`);
    for (const k of ['cohort', 'org', 'people']) assert(JSON.stringify(r[k]).includes(TITLE), k);
  }
  world({ global: true, cohort: false });
  assertEquals((await quiet(() => X.orgList(ORG)))[0].initiative, null);
});

Deno.test('ما أُرسل مرة لا يُحجب: بطاقة مُرسلة أو وثيقة قُدّمت، بالقاعدة نفسها (draftHidden)', async () => {
  world({ card: 'submitted' });
  assertEquals((await quiet(() => X.orgList(ORG)))[0].initiative, TITLE);
  assertEquals((await X.hiddenOrgCards([P])).size, 0);
  world({ capSubmitted: '2026-12-11T00:00:00Z' });
  const r = await paths();
  assertEquals(r.register[0].initiative, TITLE);
  for (const x of [TITLE, TEXT, SUM]) assert(JSON.stringify(r.doc).includes(x), x);
});
