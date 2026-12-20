// جدول التقدم الموحد (admin.progress-table، تصور جدول التقدم المرحلة 1): كل قيمة من مصدرها القائم فتطابق قائمة الدفعة وقائمة
// المبادرات حرفًا، والعروض الجاهزة والتصفيات الحرة، والصفحات بالمؤشر، والتنزيل بأعمدة الشاشة، والتواصل للكاتب وحده. بقاعدة في الذاكرة
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const PT = await import('./progress-table.ts');
const { invalidateListCache } = await import('./list-cache.ts');
const P = await import('./progress-table.js');
const IL = await import('./initiative-list.ts');
const { adminCohortJourney } = await import('./coordinator.ts');
const { CHARTER_KEY } = await import('./capstone.js');
const { initiativeTracks } = await import('./capstone-stage.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ORG = U(880001), C1 = U(880010), M = U(880030);
const DAY = 864e5;
const iso = (ms: number) => new Date(Date.now() + ms).toISOString();
const ADMIN = { email: 'a@x.sa', role: 'admin' as const } as any;
const VIEWER = { email: 'v@x.sa', role: 'viewer' as const } as any;

// n عضو في دفعة واحدة، ومراحل المبادرة بالتناوب: لم يبدأ، بطاقة بانتظار، بطاقة معتمدة وفصول، مقدَّمة، معادة، معتمدة
function world(n = 12) {
  const people: Row[] = [], caps: Row[] = [], subs: Row[] = [], enr: Row[] = [];
  const cycle = ['none', 'card', 'draft', 'submitted', 'returned', 'approved'];
  for (let i = 1; i <= n; i++) {
    const id = U(881000 + i), kind = cycle[i % cycle.length];
    people.push({ id, full_name: `قائد ${String(i).padStart(3, '0')}`, email: `p${i}@example.sa`, phone: '+966551234567', organization_id: ORG, organization_name: i % 3 ? 'جهة أ' : 'جهة ب',
      work_scope: 'project', is_demo: false, is_test: false, status: 'enrolled', created_at: '2025-01-01T08:00:00Z', profile_completed_at: '2025-01-02T08:00:00Z',
      last_login_at: i % 4 ? iso(-DAY) : iso(-30 * DAY) });
    enr.push({ id: U(883000 + i), participant_id: id, cohort_id: C1, status: 'active', created_at: '2025-01-02T00:00:00Z' });
    if (kind !== 'none') subs.push({ id: U(882000 + i), participant_id: id, model_id: M, answers: { title: `مبادرة ${i}` }, status: kind === 'card' ? 'submitted' : 'reviewed' });
    if (!['none', 'card'].includes(kind)) {
      caps.push({ id, participant_id: id, status: kind, readiness: i % 2 ? 90 : 40, revisions: 0, submitted_at: kind === 'draft' ? null : iso(-(i % 20) * DAY),
        reviewed_at: ['returned', 'approved'].includes(kind) ? iso(-DAY) : null, reviewed_by: ['returned', 'approved'].includes(kind) ? 'adv@example.sa' : null,
        score: kind === 'approved' ? 70 : null, sponsor_status: null, doc_options: {} });
    }
  }
  const tables: Record<string, Row[]> = {
    participants: people, capstones: caps, model_submissions: subs, enrollments: enr,
    learning_models: [{ id: M, key: CHARTER_KEY, title_ar: 'بطاقة المبادرة' }],
    programs: [{ id: 'prog', is_default: true, name: 'برنامج القادة', final_eval: null }],
    cohorts: [{ id: C1, name: 'دفعة أ', is_default: false, organization_id: ORG, status: 'running', program_id: 'prog', starts_on: '2025-01-01', ends_on: null, created_at: '2024-12-01', advisor_expert_id: null }],
    journey_stages: [
      { program_id: 'prog', key: 'profile', sort: 1, title_ar: 'الملف الشخصي', phase: 'admission', duration_days: 0, active: true },
      { program_id: 'prog', key: 'training', sort: 2, title_ar: 'التدريب', phase: 'qualification', duration_days: 5, active: true },
    ],
    stage_requirements: [
      { id: 'r-info', program_id: 'prog', stage_key: 'profile', code: 'P-INFO', kind: 'auto', sort: 1, title_ar: 'أكمل ملفك', active: true, required: true },
      { id: 'r-up', program_id: 'prog', stage_key: 'training', code: 'T-UP', kind: 'upload', sort: 1, title_ar: 'ارفع واجب التدريب', active: true, required: true },
    ],
    participant_requirements: [], cohort_group_members: [], cohort_groups: [], app_settings: [], audit_log: [], placements: [], experts: [], auth_sessions: [],
  };
  const f = installFake(tables, {
    embed: (t, r, all) => (t === 'model_submissions' ? { learning_models: all.learning_models.find((x) => x.id === r.model_id) || null } : null),
  });
  return { tables, f, n };
}
const byId = (rows: Row[]) => new Map<string, any>(rows.map((r) => [r.participant_id ?? r.id, r]));

Deno.test('المطابقة: كل قيمة في الجدول هي قيمتها في قائمة الدفعة وقائمة المبادرات بعينها', async () => {
  world(12);
  const t: any = await PT.adminProgressTable(ADMIN, { cohort_id: C1, export: true });
  const roster: any = await adminCohortJourney(ADMIN, { cohort_id: C1 });
  const list: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 100, cohort: C1 });
  assertEquals(t.total, 12);
  assertEquals(t.rows.length, roster.roster.length);
  const R = byId(roster.roster), L = byId(list.rows);
  for (const row of t.rows) {
    const m: any = R.get(row.participant_id);
    assertEquals([row.name, row.organization, row.state, row.progress, row.late, row.days, row.last_active_at],
      [m.name, m.organization_name, m.state, m.progress, !!m.late, m.days, m.last_active_at || m.last_login_at || null], row.name);
    const l = L.get(row.participant_id);
    assertEquals([row.card_state, row.readiness, row.completeness, row.fully_complete],
      [l?.card_state ?? null, l?.readiness == null ? null : Math.round(l.readiness), l?.completeness ?? null, !!l?.fully_complete], row.name);
  }
  // حالة الوثيقة من initiativeTracks على صف الوثيقة نفسه
  const approved = t.rows.find((r: Row) => r.doc_status === 'approved');
  assertEquals(approved.doc_label, initiativeTracks({ doc: { status: 'approved' } })[0].label);
  assertEquals(t.rows.filter((r: Row) => r.doc_status == null).every((r: Row) => r.doc_state == null), true);
});

Deno.test('العروض الجاهزة: كل عرض بشرطه، والمشتق منها يُحسب للدفعة كلها قبل الصفحات', async () => {
  world(12);
  const base: any = await PT.adminProgressTable(ADMIN, { cohort_id: C1 });
  assertEquals(base.derived, false);
  // ما لا يحتاج المشتق معدود دائمًا، والمشتق لا يُعد قبل حسابه
  assertEquals(base.counts.ready_unsent, null);
  assertEquals(typeof base.counts.late, 'number');
  const card: any = await PT.adminProgressTable(ADMIN, { cohort_id: C1, preset: 'card_ok_doc_not' });
  assert(card.total > 0);
  assert(card.rows.every((r: Row) => r.card_state === 'approved' && r.doc_status !== 'approved'));
  // بطاقة معتمدة ووثيقة معتمدة: عددهما في counts بلا المشتق، ومطابق لتصفية العمود نفسها
  for (const [preset, col] of [['card_ok', 'card'], ['doc_ok', 'doc']]) {
    const viaPreset: any = await PT.adminProgressTable(ADMIN, { cohort_id: C1, preset });
    const viaFilter: any = await PT.adminProgressTable(ADMIN, { cohort_id: C1, [col]: 'approved' });
    assertEquals(viaPreset.derived, false);
    assertEquals(base.counts[preset], viaFilter.total);
    assertEquals(viaPreset.total, viaFilter.total);
  }
  const idle: any = await PT.adminProgressTable(ADMIN, { cohort_id: C1, preset: 'idle' });
  assertEquals(idle.total, 3);
  const ready: any = await PT.adminProgressTable(ADMIN, { cohort_id: C1, preset: 'ready_unsent' });
  assertEquals(ready.derived, true);
  assert(ready.rows.every((r: Row) => r.ready === true && ['draft', 'returned'].includes(r.doc_status)));
  assertEquals(ready.counts.ready_unsent, ready.total);
  // التصفيات الحرة يجمعها «و»
  const both: any = await PT.adminProgressTable(ADMIN, { cohort_id: C1, card: 'approved', org: 'جهة أ' });
  assert(both.rows.every((r: Row) => r.card_state === 'approved' && r.organization === 'جهة أ'));
  const cardOnly: any = await PT.adminProgressTable(ADMIN, { cohort_id: C1, card: 'approved' });
  assert(both.total < cardOnly.total);
});

Deno.test('الصفحات: 50 صفًا بمؤشر، بلا تداخل ولا سقوط، والدفعة التي تسعها دفعة إثراء واحدة تُثرى مرة', async () => {
  world(120);
  const seen: string[] = [];
  let cursor: string | null = null, pages = 0;
  do {
    const r: any = await PT.adminProgressTable(ADMIN, { cohort_id: C1, cursor });
    assert(r.rows.length <= 50);
    assert(r.rows.every((x: Row) => x.derived === true));
    seen.push(...r.rows.map((x: Row) => x.participant_id));
    cursor = r.next_cursor; pages += 1;
  } while (cursor);
  assertEquals(pages, 3);
  assertEquals(new Set(seen).size, 120);
  assertEquals(P.offsetOf(P.cursorOf(50)), 50);
  assertEquals(P.offsetOf('garbage!'), 0);
});

Deno.test('التنزيل: النقطة نفسها بلا صفحات، والبريد والجوال للكاتب وحده، وسطر تدقيق', async () => {
  const { tables } = world(12);
  const w: any = await PT.adminProgressTable(ADMIN, { cohort_id: C1, export: true });
  assertEquals(w.next_cursor, null);
  assert(w.rows.every((r: Row) => r.email && r.phone));
  const v: any = await PT.adminProgressTable(VIEWER, { cohort_id: C1, export: true });
  assert(v.rows.every((r: Row) => r.email === null && r.phone === null));
  // الصفحة لا تحمل التواصل أصلًا
  const page: any = await PT.adminProgressTable(ADMIN, { cohort_id: C1 });
  assert(page.rows.every((r: Row) => !('email' in r) && !('phone' in r)));
  assertEquals(tables.audit_log.filter((x: Row) => x.action === 'progress-table.export').length, 2);
});

Deno.test('الدفعة مطلوبة وموجودة، والاستعلام بالمفاتيح المعروفة وحدها', async () => {
  world(3);
  await assertRejects(() => PT.adminProgressTable(ADMIN, {}), Error, 'حدد الدفعة');
  await assertRejects(() => PT.adminProgressTable(ADMIN, { cohort_id: U(1) }), Error, 'الدفعة غير موجودة');
  assertEquals(P.cleanQuery({ preset: 'nope', sort: 'evil', state: 'late', x: 1 }), { state: 'late' });
  assertEquals(P.needsDerived({ ready: '1' }), true);
  assertEquals(P.needsDerived({ card: 'approved' }), false);
});

// الفحوص المفتوحة لعضو واحد (admin.progress-readiness): تُحسب عند الطلب من readinessChecksFor (build وsubmitTasks)، بقاعدة الجدول
Deno.test('خلية الجاهزية: المشارك مطلوب وموجود، ومسار غير معتمد يرد سبب build نفسه، والفعل قراءة مسجلة كالجدول', async () => {
  const { tables } = world(3);
  await assertRejects(() => PT.adminProgressReadiness(ADMIN, {}), Error, 'حدد المشارك');
  await assertRejects(() => PT.adminProgressReadiness(ADMIN, { participant_id: U(1) }), Error, 'المشارك غير موجود');
  // بلا تسكين معتمد: build يمنع بسببه، فالفعل يمر بالبناء نفسه لا بحساب ثانٍ
  await assertRejects(() => PT.adminProgressReadiness(VIEWER, { participant_id: U(881001) }), Error, 'بعد اعتماد مسارك');
  assertEquals(tables.audit_log.length, 0);
  const { LEADERS_ADMIN_LOGGED_READS, isReadAction } = await import('../_shared/action-kinds.js');
  assert(LEADERS_ADMIN_LOGGED_READS.has('admin.progress-readiness'));
  assertEquals(isReadAction('leaders-api', 'admin.progress-readiness'), isReadAction('leaders-api', 'admin.progress-table'));
  const src = await Deno.readTextFile(new URL('./index.ts', import.meta.url));
  assert(src.includes("'admin.progress-readiness': PT.adminProgressReadiness"));
});

Deno.test('خلية الجاهزية: الرد قائمتا submitTasks نفسها (ما يمنع وما لم يُعالج) والجاهزية وحدها', async () => {
  const { tables } = world(3);
  const id = U(881002);
  tables.placements.push(...['strategic', 'execution', 'human'].map((dimension) => ({ participant_id: id, dimension, level: 'beginner', approved_at: '2025-01-03T00:00:00Z' })));
  const r: any = await PT.adminProgressReadiness(ADMIN, { participant_id: id });
  assertEquals(r.success, true);
  assertEquals(r.participant_id, id);
  assert(Array.isArray(r.required) && Array.isArray(r.improve));
  assert(r.required.every((x: Row) => x.key && x.title && 'detail' in x));
  assertEquals(typeof r.ready_min, 'number');
  assertEquals(tables.audit_log.length, 0);
});

Deno.test('ذاكرة أساس الدفعة: تغيير التصفية لا يعيد قراءة القاعدة، والكتابة وطلب fresh والتنزيل يعيدونها', async () => {
  const { f, tables } = world(12);
  const reads = () => f.stats.trips;
  const first: any = await PT.adminProgressTable(ADMIN, { cohort_id: C1 });
  const afterFirst = reads();
  assert(afterFirst > 0);
  // تصفية وترتيب وعرض مشتق: من المحفوظ، بلا قراءة أساس جديدة (المشتق يُحسب مرة مع أول طلب لدفعة صغيرة)
  const late: any = await PT.adminProgressTable(ADMIN, { cohort_id: C1, sort: '-progress' });
  const again: any = await PT.adminProgressTable(ADMIN, { cohort_id: C1 });
  assertEquals(reads(), afterFirst);
  assertEquals(late.total, first.total);
  assertEquals(again.rows, first.rows);
  // تغيّر في القاعدة لا يظهر من المحفوظ، ويظهر بعد إفراغه (أي كتابة تصل النسخة، index.ts) وبطلب fresh وفي التنزيل
  tables.participants[0].full_name = 'اسم جديد';
  const stale: any = await PT.adminProgressTable(ADMIN, { cohort_id: C1 });
  assert(!stale.rows.some((x: Row) => x.name === 'اسم جديد'));
  const fresh: any = await PT.adminProgressTable(ADMIN, { cohort_id: C1, fresh: 1 });
  assert(fresh.rows.some((x: Row) => x.name === 'اسم جديد'));
  tables.participants[1].full_name = 'اسم ثانٍ';
  invalidateListCache();
  const cleared: any = await PT.adminProgressTable(ADMIN, { cohort_id: C1 });
  assert(cleared.rows.some((x: Row) => x.name === 'اسم ثانٍ'));
  tables.participants[2].full_name = 'اسم ثالث';
  const dump: any = await PT.adminProgressTable(ADMIN, { cohort_id: C1, export: true });
  assert(dump.rows.some((x: Row) => x.name === 'اسم ثالث'));
  // الفشل لا يُحفظ
  await assertRejects(() => PT.adminProgressTable(ADMIN, { cohort_id: U(999) }));
  await assertRejects(() => PT.adminProgressTable(ADMIN, { cohort_id: U(999) }));
});
