// إثبات الحجم (تصور صفحة المبادرات، المرحلة 3): 1000 و5000 مشارك على 5 جهات و3 دفعات وكل المراحل. المشي بصفحات per=50 يعيد
// N معرّفًا فريدًا، ومجموع المراحل يساوي الكل، وعدّ كل علم يساوي طول فلتره، والترتيب مستقر، والقراءة بـrange، وعدد
// الاستعلامات لكل نداء دون 15 في الحجمين (لا قراءة تكبر بعدد الصفوف). الجاهزية الحية للصفحة مضبوطة بقيمة (حسابها لكل
// صف في الصفحة وحدها، per، لا بالمجموعة)
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
import { db } from './core.ts';
const IL = await import('./initiative-list.ts');
const X = await import('./capstone.ts');
const { CHARTER_KEY } = await import('./capstone.js');
const { INITIATIVE_STAGE_KEYS } = await import('./capstone-stage.js');
const { CAP_FLAGS, predicates } = await import('./capstone-views.js') as any;
const { invalidateListCache } = await import('./list-cache.ts');
const FLAG_KEYS: string[] = CAP_FLAGS.map((f: any) => f.key);

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const M = U(950030), PR = U(950040), E = U(950020);
const ORGS = [1, 2, 3, 4, 5].map((i) => U(950000 + i));
const COH = [U(950011), U(950012), U(950013)];
const DAY = 86400000;
const iso = (ms: number) => new Date(Date.now() + ms).toISOString();

function scaleWorld(n: number) {
  const people: Row[] = [], caps: Row[] = [], subs: Row[] = [], enr: Row[] = [];
  const cycle = ['none', 'card', 'draft', 'submitted', 'returned', 'accepted', 'sponsor', 'approved', 'resubmitting'];
  for (let i = 1; i <= n; i++) {
    const id = U(1000000 + i), kind = cycle[i % cycle.length], org = ORGS[i % 5];
    people.push({ id, full_name: `قائد ${String(i).padStart(5, '0')}`, email: `s${i}@example.sa`, organization_id: org, organization_name: `جهة ${i % 5}`, work_scope: 'project', is_demo: false, is_test: false, status: 'enrolled' });
    if (i % 4) enr.push({ id: U(3000000 + i), participant_id: id, cohort_id: COH[i % 3], status: 'active', created_at: '2026-01-02T00:00:00Z' });
    if (kind !== 'none') subs.push({ id: U(2000000 + i), participant_id: id, model_id: M, answers: { title: `مبادرة ${i}` }, status: 'submitted' });
    if (['none', 'card'].includes(kind)) continue;
    const status = kind === 'sponsor' ? 'accepted' : kind === 'resubmitting' ? 'draft' : kind;
    const decided = ['returned', 'accepted', 'approved', 'sponsor'].includes(kind) || kind === 'resubmitting';
    caps.push({ id, participant_id: id, status, readiness: parseInt(id.slice(-3), 10) % 101, revisions: kind === 'resubmitting' ? 1 : 0,
      submitted_at: kind === 'draft' ? null : iso(-(i % 30) * DAY), reviewed_at: decided ? iso(-(i % 20) * DAY) : null, reviewed_by: decided ? 'adv@example.sa' : null,
      score: ['accepted', 'approved', 'sponsor'].includes(kind) ? 60 + (i % 40) : null,
      sponsor_status: kind === 'sponsor' ? 'pending' : null, sponsor_invited_at: kind === 'sponsor' ? iso(-(i % 25) * DAY) : null,
      sponsor_expires_at: kind === 'sponsor' ? iso((i % 2 ? 5 : -2) * DAY) : null, approved_at: kind === 'approved' ? iso(-DAY) : null, doc_options: {} });
  }
  const tables: Record<string, Row[]> = {
    participants: people, capstones: caps, model_submissions: subs,
    learning_models: [{ id: M, key: CHARTER_KEY, title_ar: 'بطاقة المبادرة' }],
    programs: [{ id: PR, is_default: true, capstone_settings: { sponsor_endorsement: true }, final_eval: null }],
    cohorts: [
      { id: U(950010), name: 'العامة', is_default: true, organization_id: null, program_id: PR, starts_on: '2026-01-01', ends_on: null, advisor_expert_id: null },
      ...COH.map((id, k) => ({ id, name: `دفعة ${k + 1}`, is_default: false, organization_id: ORGS[k], program_id: PR, starts_on: '2026-01-01', ends_on: null, advisor_expert_id: k ? E : null })),
    ],
    experts: [{ id: E, full_name: 'منى', email: 'mona@example.sa', status: 'active', roles: ['advisor'] }],
    enrollments: enr, cohort_group_members: [], cohort_groups: [], app_settings: [{ key: 'capstone_readiness_backfilled', value: { done: true } }],
    audit_log: [], placements: [], program_versions: [], tracking: [],
  };
  installFake(tables, {
    embed: (t, r, all) => (t === 'model_submissions' ? { learning_models: all.learning_models.find((x) => x.id === r.model_id) || null } : null),
  });
  // عدّاد الاستعلامات وما قُرئ بـrange: غلاف على from المحاكى
  // cont: صفحة متابعة (range من بعد 0) للقراءة نفسها، حدها 1000 صف في PostgREST فلا تُعدّ استعلامًا جديدًا بل استمرارًا له
  const log: { table: string; range: boolean; cont: boolean }[] = [];
  const inner = (db as any).from;
  (db as any).from = (t: string) => {
    const q = inner(t); const e = { table: t, range: false, cont: false }; log.push(e);
    const r0 = q.range; q.range = (a: number, b: number) => { e.range = true; e.cont = a > 0; return r0(a, b); };
    return q;
  };
  X.resetReadinessBackfillCache();
  return { tables, log };
}
X._readinessBuilder(async (p: any) => parseInt(String(p.id).slice(-3), 10) % 101);

for (const N of [1000, 5000]) {
  Deno.test(`الحجم ${N}: الصفحات والعدادات والأعلام والترتيب وعدد الاستعلامات`, async () => {
    const { log } = scaleWorld(N);
    // نداء أول يملأ ذاكرة المفتاح والمشرف الافتراضي (دقيقة)، ثم يُعدّ ما بعده
    await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 50 });
    // النداء البارد (بلا ذاكرة المجموعة، list-cache.ts) يقرأ المجموعة كلها بصفحات، وما بعده يقرؤها من الذاكرة
    invalidateListCache();
    log.length = 0;
    const first: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 50, sort: 'name' });
    const reads = log.filter((x) => !x.cont);
    assert(reads.length < 15, `استعلامات النداء الواحد ${reads.length}: ${reads.map((x) => x.table).join(',')}`);
    // صفحات المتابعة بقدر الحجم وحده (ceil(N/1000) لكل جدول أساسي)، لا بعدد ما في الصفحة
    for (const t of ['participants', 'capstones', 'model_submissions']) assert(log.filter((x) => x.table === t && x.cont).length <= Math.ceil(N / 1000), t);
    for (const t of ['participants', 'capstones', 'model_submissions']) assert(log.some((x) => x.table === t && x.range), `${t} بـrange`);
    assertEquals(first.total, N);
    assertEquals(Object.keys(first.counts.stages), [...INITIATIVE_STAGE_KEYS]);
    assertEquals(Object.values(first.counts.stages).reduce((a: number, x: any) => a + x, 0), N);
    assert(Object.values(first.counts.stages).every((x: any) => x > 0), 'كل المراحل ممثلة');
    // المشي: N معرّفًا فريدًا، وكل نداء دون 15 استعلامًا
    const seen: string[] = [];
    for (let page = 1; page <= first.pages; page++) {
      log.length = 0;
      const r: any = await IL.listInitiatives({ kind: 'admin' }, { page, per: 50, sort: 'name' });
      assert(log.filter((x) => !x.cont).length < 15, `صفحة ${page}: ${log.filter((x) => !x.cont).map((x) => x.table).join(",")}`);
      seen.push(...r.rows.map((x: Row) => x.participant_id));
    }
    assertEquals(seen.length, N);
    assertEquals(new Set(seen).size, N);
    // مستقر: الترتيب بالجاهزية مع تعادل كثير يعيد الترتيب نفسه، والصفحة الأولى بداية المشي
    const a: any = await IL.listInitiatives({ kind: 'admin' }, { page: 2, per: 50, sort: 'ready', ids: true });
    const b: any = await IL.listInitiatives({ kind: 'admin' }, { page: 2, per: 50, sort: 'ready', ids: true });
    assertEquals(a.ids, b.ids);
    assertEquals(a.rows.map((x: Row) => x.participant_id), a.ids.slice(50, 100));
    assertEquals(seen.slice(0, 50), first.rows.map((x: Row) => x.participant_id));
    // كل علم: عدّه يساوي طول فلتره (الأعلام تتداخل فلا تُجمع)
    for (const flag of FLAG_KEYS) {
      const f: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 1, flag, ids: true });
      assertEquals(first.counts.flags[flag], f.total, flag);
      assertEquals(f.ids.length, Math.min(f.total, IL.IDS_CAP));
    }
    await X.readinessSettled();
  });
}

Deno.test('الشروط المشتركة في الذاكرة: عدّ كل مرحلة بالشرط نفسه يساوي عدادات الخادم', async () => {
  scaleWorld(1000);
  const r: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 100, ids: true });
  for (const stage of INITIATIVE_STAGE_KEYS) {
    const s: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 1, stage });
    assertEquals(s.total, r.counts.stages[stage], stage);
  }
  assert(typeof predicates({ stage: 'submitted' }).stage === 'function');
  await X.readinessSettled();
});
