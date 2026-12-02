// الجاهزية المحفوظة (تصور صفحة المبادرات، المرحلة 1ب): نقطة تحديث واحدة refreshReadiness تكتب ما يحسبه الحساب الحي نفسه،
// للصف القائم بحالة LIVE_READINESS وحده، ولا تنشئ صفًا، ولا تمس ما سُلّم. حفظ إعداد البرنامج والملخص يحدّثانها في الخلفية،
// والفرق المكتشف في القائمة يُشفى من النقطة نفسها. فلتر الجاهزية وترتيبها مخفيان حتى التعبئة الأولى. بقاعدة في الذاكرة
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const X = await import('./capstone.ts');
const IL = await import('./initiative-list.ts');
const CS = await import('./capstone-settings.ts');
const { CHARTER_KEY, LIVE_READINESS } = await import('./capstone.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const M = U(960030), PR = U(960040), PR2 = U(960041), C0 = U(960010), C2 = U(960011), O2 = U(960002);

// المراحل بالتناوب: بطاقة بلا صف، مسودة، معادة، مقدَّمة، مقبولة، ولم يبدأ. القيمة المحفوظة 10 للجميع (قديمة)
let failCapWrites = false;
function world(n = 24) {
  const people: Row[] = [], caps: Row[] = [], subs: Row[] = [], enr: Row[] = [];
  const cycle = ['card', 'draft', 'returned', 'submitted', 'accepted', 'none'];
  for (let i = 1; i <= n; i++) {
    const id = U(961000 + i), kind = cycle[i % cycle.length];
    // الثلث الأخير في دفعة برنامج ثانٍ
    const other = i > (2 * n) / 3;
    people.push({ id, full_name: `قائد ${String(i).padStart(3, '0')}`, email: `r${i}@example.sa`, organization_id: other ? O2 : null, organization_name: other ? 'جهة ب' : 'جهة أ', work_scope: 'project', is_demo: false, is_test: false, status: 'enrolled' });
    if (other) enr.push({ id: U(963000 + i), participant_id: id, cohort_id: C2, status: 'active', created_at: '2026-01-02T00:00:00Z' });
    if (kind !== 'none') subs.push({ id: U(962000 + i), participant_id: id, model_id: M, answers: { title: `مبادرة ${i}` }, status: 'submitted' });
    if (!['none', 'card'].includes(kind)) {
      caps.push({ id, participant_id: id, status: kind, readiness: 10, revisions: 0, submitted_at: ['draft'].includes(kind) ? null : '2026-11-01T00:00:00Z', reviewed_at: null, reviewed_by: null, score: kind === 'accepted' ? 70 : null, doc_options: {} });
    }
  }
  const tables: Record<string, Row[]> = {
    participants: people, capstones: caps, model_submissions: subs,
    learning_models: [{ id: M, key: CHARTER_KEY, title_ar: 'بطاقة المبادرة' }],
    programs: [{ id: PR, is_default: true, capstone_settings: {}, final_eval: null }, { id: PR2, is_default: false, capstone_settings: {}, final_eval: null }],
    cohorts: [
      { id: C0, name: 'العامة', is_default: true, organization_id: null, program_id: PR, starts_on: '2026-01-01', ends_on: null, advisor_expert_id: null },
      { id: C2, name: 'دفعة ب', is_default: false, organization_id: O2, program_id: PR2, starts_on: '2026-01-01', ends_on: null, advisor_expert_id: null },
    ],
    experts: [], enrollments: enr, cohort_group_members: [], cohort_groups: [], app_settings: [], audit_log: [], placements: [], program_versions: [],
  };
  const fake = installFake(tables, {
    fail: (t, op) => (failCapWrites && t === 'capstones' && op.kind === 'update' ? { message: 'db down' } : null),
    embed: (t, r, all) => (t === 'model_submissions' ? { learning_models: all.learning_models.find((x) => x.id === r.model_id) || null } : null),
  }) as any;
  X.resetReadinessBackfillCache();
  return { tables, writes: (fake?.writes || []) as Row[] };
}
// الحساب الحي مضبوط بقيمة لكل مشارك (بدل build الكامل): المصدر الواحد للحي والمحفوظ معًا
let live: Record<string, number | null> = {};
X._readinessBuilder(async (p: any) => (p.id in live ? live[p.id] : 0));
const valueFor = (id: string) => 40 + (parseInt(id.slice(-3), 10) % 50);
const capOf = (t: Record<string, Row[]>, id: string) => t.capstones.find((c) => c.participant_id === id);

Deno.test('refreshReadiness: القيمة المحفوظة هي الحساب الحي، وللصف القائم قيد البناء وحده، ولا صف يُنشأ', async () => {
  const { tables } = world();
  live = Object.fromEntries(tables.participants.map((p) => [p.id, valueFor(p.id)]));
  const before = tables.capstones.length;
  for (const p of tables.participants) await X.refreshReadiness(p);
  assertEquals(tables.capstones.length, before);
  for (const c of tables.capstones) {
    if (LIVE_READINESS.includes(c.status)) assertEquals(c.readiness, valueFor(c.participant_id));
    else assertEquals(c.readiness, 10, `${c.status} لا تُكتب`);
  }
  // البطاقة بلا صف ولم يبدأ: لا شيء يُكتب
  const card = tables.participants.find((p) => !capOf(tables, p.id))!;
  assertEquals(await X.refreshReadiness(card), null);
  assertEquals(capOf(tables, card.id), undefined);
});

Deno.test('ما سُلّم بين القراءة والكتابة لا يُكتب فوقه (شرط الحالة في التحديث نفسه)', async () => {
  const { tables } = world(6);
  const c = tables.capstones.find((x) => x.status === 'draft')!;
  live = { [c.participant_id]: 77 };
  X._readinessBuilder(async (p: any) => { capOf(tables, p.id)!.status = 'submitted'; return live[p.id]; });
  try {
    assertEquals(await X.refreshReadiness({ id: c.participant_id }), null);
    assertEquals(c.readiness, 10);
  } finally { X._readinessBuilder(async (p: any) => (p.id in live ? live[p.id] : 0)); }
});

Deno.test('التطابق مع الحي: بعد التعبئة الجاهزية في القائمة (الحية) تساوي المحفوظة لكل صف قيد البناء', async () => {
  const { tables } = world();
  live = Object.fromEntries(tables.participants.map((p) => [p.id, valueFor(p.id)]));
  const r = await X.backfillReadiness();
  assertEquals(r.rows, tables.capstones.filter((c) => LIVE_READINESS.includes(c.status)).length);
  assertEquals(r.written, r.rows);
  const list: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 100 });
  let checked = 0;
  for (const row of list.rows) {
    const c = capOf(tables, row.participant_id);
    if (c && LIVE_READINESS.includes(c.status)) { assertEquals(row.readiness, c.readiness); checked++; }
  }
  assertEquals(checked, r.rows);
  await X.readinessSettled();
});

Deno.test('الفرق يُشفى من النقطة الواحدة: القائمة تعرض الحي، والمحفوظ يلحقه بعد الرد', async () => {
  const { tables } = world(12);
  live = Object.fromEntries(tables.participants.map((p) => [p.id, valueFor(p.id)]));
  const c = tables.capstones.find((x) => x.status === 'returned')!;
  live[c.participant_id] = 93;
  const list: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 100 });
  assertEquals(list.rows.find((x: Row) => x.participant_id === c.participant_id).readiness, 93);
  await X.readinessSettled();
  assertEquals(c.readiness, 93);
  // المقدَّمة لا تُشفى ولو اختلف الحي
  const s = tables.capstones.find((x) => x.status === 'submitted')!;
  assertEquals(s.readiness, 10);
});

Deno.test('حفظ إعداد البرنامج يحدّث صفوف ذلك البرنامج قيد البناء وحده، في الخلفية', async () => {
  const { tables } = world(24);
  live = Object.fromEntries(tables.participants.map((p) => [p.id, valueFor(p.id)]));
  await CS.save({ email: 'boss@example.sa' } as any, { program_id: PR2, settings: { ready_min: 70 } });
  await X.readinessSettled();
  const inPr2 = new Set(tables.enrollments.map((e) => e.participant_id));
  const liveCaps = tables.capstones.filter((c) => LIVE_READINESS.includes(c.status));
  assert(liveCaps.some((c) => inPr2.has(c.participant_id)) && liveCaps.some((c) => !inPr2.has(c.participant_id)));
  for (const c of liveCaps) assertEquals(c.readiness, inPr2.has(c.participant_id) ? valueFor(c.participant_id) : 10);
});

Deno.test('حفظ الملخص يحدّث الجاهزية في الخلفية', async () => {
  const { tables } = world(6);
  const c = tables.capstones.find((x) => x.status === 'draft')!;
  live = { [c.participant_id]: 64 };
  await X.saveSummary({ id: c.participant_id, email: 'x@example.sa' }, { summary: 'ملخص' });
  await X.readinessSettled();
  assertEquals(c.readiness, 64);
});

Deno.test('البوابة: فلتر الجاهزية وترتيبها مخفيان حتى التعبئة، ثم يعملان، والبطاقة بلا صف «لم تُقس» وآخر الترتيب', async () => {
  const { tables } = world(24);
  live = Object.fromEntries(tables.participants.map((p) => [p.id, valueFor(p.id)]));
  const off: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 100, ready: '80p', sort: '-ready' });
  assertEquals(off.ready_enabled, false);
  assertEquals(off.total, tables.participants.length);
  assert(off.sort !== '-ready');
  // العدّ وحده لا يكتب ولا يفتح البوابة
  const dry = await X.backfillReadiness({ dry: true });
  assertEquals(dry.written, 0);
  assertEquals(tables.app_settings.length, 0);
  await X.backfillReadiness();
  assertEquals(tables.app_settings.find((s) => s.key === X.READINESS_BACKFILL_KEY)?.value?.done, true);
  assert(tables.audit_log.some((a) => a.action === 'capstones.readiness-backfill'));
  const on: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 100, sort: '-ready' });
  assertEquals(on.ready_enabled, true);
  assertEquals(on.sort, '-ready');
  // الترتيب بالمحفوظة (ما بلا صف: لم تُقس فآخرًا)، والعرض حي
  const vals = on.rows.map((r: Row) => capOf(tables, r.participant_id)?.readiness ?? null);
  const firstNull = vals.findIndex((v: any) => v == null);
  assert(firstNull > 0 && vals.slice(firstNull).every((v: any) => v == null), 'ما لم يُقس آخرًا');
  const nums = vals.slice(0, firstNull);
  assertEquals(nums, [...nums].sort((a: number, b: number) => b - a));
  const band: any = await IL.listInitiatives({ kind: 'admin' }, { page: 1, per: 100, ready: '50_79' });
  assert(band.total > 0);
  assert(band.rows.every((r: Row) => r.readiness >= 50 && r.readiness <= 79));
  assert(band.rows.every((r: Row) => capOf(tables, r.participant_id)), 'البطاقة بلا صف خارج الشرائح');
  await X.readinessSettled();
});

Deno.test('التعبئة مع تعذّر الكتابة: لا يُكتب المفتاح (يبقى الفلتر مخفيًا) إلا بإذن allowPartial، والعدد في السجل', async () => {
  const { tables } = world(12);
  live = Object.fromEntries(tables.participants.map((p) => [p.id, valueFor(p.id)]));
  const rows = tables.capstones.filter((c) => LIVE_READINESS.includes(c.status)).length;
  failCapWrites = true;
  try {
    const r = await X.backfillReadiness();
    assertEquals(r.success, false);
    assertEquals(r.failed, rows);
    assertEquals(r.flag, false);
    assertEquals(tables.app_settings.length, 0);
    assertEquals(await X.readinessBackfilled(), false);
    assertEquals(tables.audit_log.find((a) => a.action === 'capstones.readiness-backfill')?.after?.failed, rows);
    const p = await X.backfillReadiness({ allowPartial: true });
    assertEquals(p.flag, true);
    assertEquals(tables.app_settings.find((s) => s.key === X.READINESS_BACKFILL_KEY)?.value?.failed, rows);
  } finally { failCapWrites = false; X.resetReadinessBackfillCache(); }
  // بعد زوال التعذّر: تعبئة ناجحة
  const ok = await X.backfillReadiness();
  assertEquals([ok.success, ok.failed, ok.written], [true, 0, rows]);
});
