// لوحة السبرنتات (sprints.ts، تصور 2026-12-22 v2) على دوال الخادم نفسها بقاعدة في الذاكرة: القراءة، والإنشاء من القوالب،
// والحفظ (إضافة وتسمية وترتيب ونقل بند وحذف ومستلمون ووحدة)، والتعارض والأخطاء وما قبل الترحيل، وعدد سبرنتات مشارك بعينه.
// ومعها إصلاحات المرحلة صفر: نسخ البرنامج بمعالمه وإعداداته، وترتيب المراحل وإنشاؤها في كتابة واحدة، ومنع نشر توزيع معطوب.
// الدوال الثلاث تحاكى هنا بعقدها (معاملة واحدة، P0006، P0002، القيد الفريد)، وتُختبر على PostgreSQL في sprint-layout-sql.test.js
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';

const S = await import('./sprints.ts');
const A = await import('./admin.ts');
const PG = await import('./programs.ts');
const { resetSprintLoads } = await import('./sprint-library.ts');
const { resetSettingsCache } = await import('./settings.ts');
const { sprintLayout, isSprint, isSprintReading, sprintRule } = await import('./sprint.js');
const { stageWindows } = await import('./stage-windows.js');
const { journeyFor } = await import('./participant.ts');
const FL = await import('./file.ts');
const CTH = await import('./coach-thread.ts');
const { participantsExport } = await import('./participants-export.ts');
const { hideSprintCount, hideSprintMilestones, hideTrainingCount, LOCKED_MILESTONE_AR } = await import('./sprint-veil.js');
const { attendanceOf } = await import('./participants-export.js');
const { passChecklist, trainingFacts } = await import('./pass.js') as any;

type Row = Record<string, any>;
const F = JSON.parse(await Deno.readTextFile(new URL('../../../leaders-app/src/sprint.fixture.json', import.meta.url)));
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const SRC = U(900), P = U(1);
const ADMIN: any = { email: 'admin@example.sa', role: 'admin', id: 'a1', method: 'passkey' };
const VIEWER: any = { email: 'view@example.sa', role: 'viewer', id: 'a2', method: 'passkey' };
const T0 = '2026-12-01T08:00:00Z';
const clone = <T>(x: T): T => structuredClone(x);

// متن الباب بعدد كلمات يعطي حمله في المكتبة الحقيقية (180 كلمة في الدقيقة)
const minutesOf = (id: string) => F.loads.M1I1L1.read[id] || Math.max(...Object.values(F.loads as Row).map((l: any) => l.read[id] || 0));
const MODULES = F.modules.map((m: Row) => ({ ...m, body_md: 'كلمة '.repeat(Math.round(minutesOf(m.id) * 180)), quiz_md: null, reflection_ar: null, updated_at: T0 }));

type World = { tables: Record<string, Row[]>; writes: { table: string; kind: string; value?: any }[]; applies: any[]; restore: () => void };// وزمن الفصل بعدد حقوله النصية (10 دقائق للحقل)
const writeOf = (k: string) => F.loads.M1I1L1.write[k] || Math.max(...Object.values(F.loads as Row).map((l: any) => l.write[k] || 0));
const FIELDS = (k: string) => Array.from({ length: Math.round(writeOf(k) / 10) }, (_, i) => ({ key: `f${i}`, type: 'textarea', label: `حقل ${i}`, required: true }));
function world(opts: { migrated?: boolean; failApply?: { code: string; message: string } } = {}): World {
  resetSettingsCache(); resetSprintLoads();
  const tables: Record<string, Row[]> = {
    programs: [{ id: SRC, name: 'برنامج القادة', is_default: true, archived_at: null, cert: { title: 'شهادة' }, final_eval: { weight: 40 }, katon_points: { lab: 5 }, capstone_settings: { show_ref: false } }],
    journey_stages: F.stages.map((s: Row) => ({ ...clone(s), program_id: SRC, updated_at: T0, updated_by: null })),
    stage_requirements: F.requirements.map((r: Row, i: number) => ({ id: U(5000 + i), ...clone(r), program_id: SRC, updated_at: T0, updated_by: null })),
    program_milestones: [
      { id: U(700), program_id: SRC, stage_key: 'training', title_ar: 'أنهِ التدريب', anchor: 'stage_end', offset_days: 0, complete: 'stage', active: true, sort: 1, created_at: T0, updated_at: T0 },
      { id: U(701), program_id: SRC, stage_key: null, title_ar: 'لقاء الانطلاق', anchor: 'cohort_start', offset_days: 0, complete: 'manual', active: true, sort: 2, created_at: T0, updated_at: T0 },
    ],
    program_versions: [], cohorts: [], audit_log: [], app_settings: [],
    handbook_modules: clone(MODULES), learning_models: F.models.map((m: Row) => ({ ...clone(m), fields: FIELDS(m.key), updated_at: T0 })), lab_items: clone(F.labs), tracks: [],
    participants: [{ id: P, full_name: 'سارة', email: 's@example.sa', is_demo: false, organization_id: null, status: 'enrolled', created_at: T0, last_login_at: T0, profile_completed_at: T0, consented_at: T0 }],
    placements: [], enrollments: [], entitlements: [], organizations: [], payment_settings: [{ id: true, enabled: false }], participant_requirements: [], participant_stage_overrides: [],
    assessments: [], workshop_attendance: [], coaching_sessions: [], model_submissions: [], capstones: [], participant_observations: [], auth_sessions: [], mail_queue: [], mail_log: [],
  };
  const stamp = (pid: string) => JSON.stringify([tables.journey_stages, tables.stage_requirements].map((l) => l.filter((r) => r.program_id === pid).map(({ updated_at: _a, updated_by: _b, ...r }) => r)));
  const applies: any[] = [];
  const layout = (a: any) => {
    const keep = { s: clone(tables.journey_stages), r: clone(tables.stage_requirements), m: clone(tables.program_milestones) };
    const undo = (code: string, message: string) => { tables.journey_stages = keep.s; tables.stage_requirements = keep.r; tables.program_milestones = keep.m; return { data: null, error: { code, message } }; };
    if (a.p_stamp !== stamp(a.p_program)) return undo('P0006', 'changed');
    const at = { updated_at: new Date().toISOString(), updated_by: a.p_by };
    for (const s of a.p_stages) {
      const hit = tables.journey_stages.find((x) => x.program_id === a.p_program && x.key === s.key);
      if (hit) Object.assign(hit, clone(s), at); else tables.journey_stages.push({ ...clone(s), program_id: a.p_program, ...at });
    }
    for (const r of a.p_requirements) {
      if (!tables.journey_stages.some((x) => x.program_id === a.p_program && x.key === r.stage_key)) return undo('23503', 'stage_requirements_stage_fk');
      if (r.id) {
        const hit = tables.stage_requirements.find((x) => x.id === r.id && x.program_id === a.p_program);
        if (!hit) return undo('P0002', 'requirement');
        const { code: _c, kind: _k, ...rest } = clone(r); Object.assign(hit, rest, at);
      } else {
        if (tables.stage_requirements.some((x) => x.program_id === a.p_program && x.code === r.code)) return undo('23505', 'stage_requirements_program_code_key');
        tables.stage_requirements.push({ ...clone(r), id: crypto.randomUUID(), program_id: a.p_program, ...at });
      }
    }
    for (const m of a.p_milestones || []) Object.assign(tables.program_milestones.find((x) => x.id === m.id)!, { stage_key: m.stage_key });
    return { data: stamp(a.p_program), error: null };
  };
  const f = installFake(tables, {
    rpc: (name, a) => {
      if (!['sprint_stamp', 'apply_sprint_layout', 'create_sprint_program'].includes(name)) return null;
      if (opts.migrated === false) return { data: null, error: { code: 'PGRST202', message: 'no function' } };
      if (name === 'sprint_stamp') return { data: stamp(a.p_program), error: null };
      applies.push(a);
      if (opts.failApply) return { data: null, error: opts.failApply };
      if (name === 'apply_sprint_layout') return layout(a);
      const id = crypto.randomUUID();
      tables.programs.push({ id, is_default: false, archived_at: null, ...clone(a.p_program), created_by: a.p_by });
      const r = layout({ p_program: id, p_stamp: stamp(id), p_stages: a.p_stages, p_requirements: a.p_requirements, p_milestones: [], p_by: a.p_by });
      if (r.error) { tables.programs.pop(); return r; }
      tables.program_milestones.push(...a.p_milestones.map((m: Row) => ({ id: crypto.randomUUID(), ...clone(m), program_id: id })));
      return { data: id, error: null };
    },
  });
  return { ...f, applies, restore: () => { f.restore(); resetSettingsCache(); resetSprintLoads(); } };
}
// اللوحة كما تعيدها الواجهة: كل سبرنت بأبوابه وبنوده، وتُعدَّل نسخة منها ثم تُحفظ
const draftOf = (b: any) => ({
  program_id: b.program.id, stamp: b.stamp, settings: { ...b.settings },
  sprints: sprintLayout(b.stages, b.requirements).map((s: any) => ({
    key: s.key, title_ar: s.title_ar, ask: s.ask, duration_days: s.duration_days, for: s.for, reads: [...s.reads],
    items: s.items.filter((r: any) => !isSprintReading(r)).map((r: any) => ({ id: r.id, kind: r.kind, title_ar: r.title_ar, help_ar: r.help_ar, required: r.required, needs_review: r.needs_review, config: r.config, dimension: r.dimension, level: r.level })),
  })) as any[],
});
async function program(extra: Row = {}, w: World = world()) {
  const made: any = await S.sprintCreate(ADMIN, { name: 'قيادي', template: 'leader', ...extra });
  const board: any = await S.sprintBoard({ program_id: made.program.id });
  return { w, made, id: made.program.id as string, board, draft: draftOf(board) };
}
const using = async (fn: (x: Awaited<ReturnType<typeof program>>) => Promise<void>, extra: Row = {}) => { const x = await program(extra); try { await fn(x); } finally { x.w.restore(); } };
const refused = async (p: Promise<unknown>, code: string, msg?: string) => {
  const e: any = await assertRejects(() => p); assertEquals(e.code, code); if (msg) assert(e.message.includes(msg), e.message); return e;
};
const rowsIn = (w: World, id: string) => ({ stages: w.tables.journey_stages.filter((s) => s.program_id === id).sort((a, b) => a.sort - b.sort), reqs: w.tables.stage_requirements.filter((r) => r.program_id === id) });
const liveSprints = (w: World, id: string) => rowsIn(w, id).stages.filter((s) => isSprint(s) && s.active);
const errorsOf = (e: any) => e.extra?.issues || [];

for (const [template, count] of [['leader', 5], ['intensive', 3], ['leader', 7]] as const) {
  Deno.test(`الإنشاء: ${template} بعدد ${count} برنامج كامل بنسخته الأولى، والمصدر كما هو`, async () => {
    const w = world();
    const before = JSON.stringify(rowsIn(w, SRC));
    try {
      const { made, id, board } = await program({ template, count }, w);
      assertEquals(liveSprints(w, id).length, count);
      assertEquals(made.version.number, 1);
      assertEquals([board.ready, board.settings.unit, board.templates.length, board.library.modules.length], [true, 'سبرنت', 3, 27]);
      // كل باب وكل فصل في الوثيقة مرة واحدة
      const l = sprintLayout(board.stages, board.requirements);
      const reads = l.flatMap((s: any) => s.reads);
      assertEquals([reads.length, new Set(reads).size], [27, 27]);
      const pr = w.tables.programs.find((p) => p.id === id)!;
      assertEquals([pr.cert, pr.final_eval, pr.katon_points, pr.capstone_settings], [{ title: 'شهادة' }, { weight: 40 }, { lab: 5 }, { show_ref: false, closing_for: 'all' }]);
      assert(w.tables.program_milestones.some((m) => m.program_id === id && m.title_ar === 'لقاء الانطلاق'));
      assertEquals(w.tables.audit_log.map((a) => a.action), ['program.create', 'program.version']);
      assertEquals(JSON.stringify(rowsIn(w, SRC)), before);
      const codes = rowsIn(w, id).reqs.map((r) => r.code);
      assertEquals(new Set(codes).size, codes.length);
      // ما أُنشئ يُحفظ كما هو بلا كتابة: اللوحة لا ترى فرقًا لم يصنعه أحد
      const n = w.applies.length;
      const r: any = await S.sprintSave(ADMIN, draftOf(board));
      assertEquals([r.success, r.stamp === board.stamp, w.applies.length], [true, true, n]);
    } finally { w.restore(); }
  });
}

Deno.test('الإنشاء: القالب الفارغ بلا نسخة حتى يُملأ، ولا يُنشر قبلها، والمدخل الخاطئ يُرد قبل أي كتابة', () => using(async ({ w, made, id }) => {
  assertEquals([made.version, liveSprints(w, id).length, w.tables.program_versions.length], [null, 1, 0]);
  await refused(PG.programPublish(ADMIN, { id }), 'sprints', 'لا تُحفظ النسخة');
  const n = w.tables.programs.length;
  for (const bad of [{ name: '' }, { name: 'x', count: 0 }, { name: 'x', count: 13 }, { name: 'x', count: 2.5 }, { name: 'x', template: 'none' }, { name: 'x', unit: 'أسبوع'.repeat(20) }, { name: 'x', from: 'nope' }]) {
    await assertRejects(() => S.sprintCreate(ADMIN, bad));
  }
  assertEquals(w.tables.programs.length, n);
}, { template: 'blank' }));

Deno.test('الحفظ: تسمية وسؤال ومدة ووحدة، ولا يُكتب إلا ما تغيّر، وسطر سجل واحد', () => using(async ({ w, id, draft, board }) => {
  Object.assign(draft.sprints[0], { title_ar: 'الانطلاق', ask: 'ماذا نبدأ به؟', duration_days: 10 });
  const r: any = await S.sprintSave(ADMIN, draft);
  assertEquals([w.applies.at(-1).p_stages.length, w.applies.at(-1).p_requirements.length], [1, 0]);
  const s = liveSprints(w, id)[0];
  assertEquals([s.title_ar, sprintRule(s)!.ask, s.duration_days], ['الانطلاق', 'ماذا نبدأ به؟', 10]);
  assert(r.stamp !== board.stamp);
  assertEquals(w.tables.audit_log.filter((a) => a.action === 'program.sprint-save').length, 1);
  // الوحدة إعداد البرنامج كله: تُكتب في كل سبرنت
  const d2 = draftOf({ ...board, ...r, settings: { ...board.settings, unit: 'أسبوع' } });
  await S.sprintSave(ADMIN, d2);
  assertEquals(liveSprints(w, id).map((x) => sprintRule(x)!.unit), Array(5).fill('أسبوع'));
}));

Deno.test('الحفظ: سبرنت جديد في الوسط بباب منقول وبنود جديدة، والترتيب متصل والرموز فريدة', () => using(async ({ w, id, draft }) => {
  const read = draft.sprints[0].reads.pop();
  draft.sprints.splice(2, 0, { key: null, title_ar: 'سبرنت مضاف', ask: 'ما الجديد؟', duration_days: 7, for: null, reads: [read],
    items: [{ id: null, kind: 'workshop', title_ar: 'لقاء حضوري', required: true, config: { sessions_required: 1, verify: 'qr', minutes: 90 }, dimension: null, level: null }] });
  draft.settings.auto = false;
  await S.sprintSave(ADMIN, draft);
  const all = rowsIn(w, id);
  const sp = liveSprints(w, id);
  assertEquals([sp.length, sp[2].title_ar], [6, 'سبرنت مضاف']);
  assertEquals(all.stages.map((s) => s.sort), all.stages.map((_, i) => i + 1));
  assertEquals(all.reqs.filter((r) => r.stage_key === sp[2].key).map((r) => [r.kind, r.sort, r.active]), [['reading', 10, true], ['workshop', 20, true]]);
  assertEquals(all.reqs.find((r) => r.stage_key === sp[2].key && r.kind === 'reading')!.config.module_ids, [read]);
  assertEquals(new Set(all.reqs.map((r) => r.code)).size, all.reqs.length);
}));

Deno.test('الحفظ: تبديل الترتيب ونقل بند يبقيان المفتاح والمعرّف، فيبقى تقدم المشارك', () => using(async ({ w, id, draft }) => {
  draft.settings.auto = false;
  const keys = draft.sprints.map((s) => s.key);
  const at = draft.sprints[0].items.findIndex((x: any) => x.kind === 'model');
  const [doc] = draft.sprints[0].items.splice(at, 1);
  draft.sprints[3].items.push(doc);
  draft.sprints = [draft.sprints[1], draft.sprints[0], ...draft.sprints.slice(2)];
  const n = rowsIn(w, id).reqs.length;
  await S.sprintSave(ADMIN, draft);
  assertEquals(liveSprints(w, id).map((s) => s.key), [keys[1], keys[0], keys[2], keys[3], keys[4]]);
  const row = w.tables.stage_requirements.find((r) => r.id === doc.id)!;
  assertEquals([row.stage_key, row.active, rowsIn(w, id).reqs.length], [keys[3], true, n]);
}));

Deno.test('الحفظ: سبرنت محذوف وبند محذوف يُخفيان ولا يُمحيان، والمراجع والمعالم إلى أقرب باقٍ، والإعادة بالمعرّف تعيدهما', () => using(async ({ w, id, draft, board }) => {
  draft.settings.auto = false;
  const gone = draft.sprints[2], prev = draft.sprints[1];
  // مرحلة تنتظر المحذوف، ومعلم عليه
  const closing = rowsIn(w, id).stages.find((s) => s.phase === 'impact')!;
  closing.rules = { ...closing.rules, unlock: 'stages', after: [gone.key] };
  w.tables.program_milestones.push({ id: U(777), program_id: id, stage_key: gone.key, title_ar: 'معلم' });
  const fresh: any = await S.sprintBoard({ program_id: id });
  draft.stamp = fresh.stamp;
  const system = new Set((await import('./content-lock.js')).SYSTEM_REQUIREMENT_CODES);
  const code = (x: any) => board.requirements.find((r: any) => r.id === x.id).code;
  draft.sprints.splice(2, 1);
  prev.reads.push(...gone.reads);
  prev.items.push(...gone.items.filter((x: any) => system.has(code(x)) || x.kind === 'model'));
  const dropped = gone.items.filter((x: any) => !system.has(code(x)) && x.kind !== 'model');
  assert(dropped.length > 0);
  const n = rowsIn(w, id).reqs.length;
  await S.sprintSave(ADMIN, draft);
  const all = rowsIn(w, id);
  assertEquals(all.stages.find((s) => s.key === gone.key)!.active, false);
  assertEquals([all.reqs.length, all.reqs.filter((r) => dropped.some((d: any) => d.id === r.id)).every((r) => r.active === false)], [n, true]);
  assertEquals(all.stages.find((s) => s.key === closing.key)!.rules.after, [prev.key]);
  assertEquals(w.tables.program_milestones.find((m) => m.id === U(777))!.stage_key, prev.key);
  assertEquals(liveSprints(w, id).length, 4);
  // إعادته بمفتاحه: الصف نفسه لا جديد
  const back = draftOf(await S.sprintBoard({ program_id: id }));
  back.sprints.push({ ...gone, reads: [], items: dropped });
  await S.sprintSave(ADMIN, back);
  assertEquals([liveSprints(w, id).length, liveSprints(w, id)[4].key, rowsIn(w, id).reqs.length], [5, gone.key, n]);
}));

Deno.test('الحفظ: المستلمون باليد كما اختارهم المدير، والآلي يحسبه الخادم ولا يأخذ ما أُرسل', () => using(async ({ w, id, draft }) => {
  const auto = draft.sprints.map((s) => s.for);
  draft.sprints.forEach((s) => { s.for = ['M3I3L3']; });
  await S.sprintSave(ADMIN, draft);
  assertEquals(liveSprints(w, id).map((s) => sprintRule(s)!.for ?? null), auto);
  const d2 = draftOf(await S.sprintBoard({ program_id: id }));
  d2.settings.auto = false;
  const some = ['M3I3L3', 'M3I3L2'];
  d2.sprints.forEach((s, i) => { s.for = i === 4 ? some : null; });
  const r: any = await S.sprintSave(ADMIN, d2);
  assertEquals(liveSprints(w, id).map((s) => sprintRule(s)!.for?.length ?? null), [null, null, null, null, 2]);
  assertEquals(r.issues.every((x: any) => x.level === 'warn'), true);
}));

Deno.test('الحفظ: كل خطأ يُرد 400 بقائمة issues ومعه موضعه، ولا يُكتب شيء', () => using(async ({ w, id, draft }) => {
  const before = JSON.stringify(rowsIn(w, id)), n = w.applies.length;
  const bad = async (edit: (d: any) => void, code: string, at?: number) => {
    const d = clone(draft); edit(d);
    const e: any = await assertRejects(() => S.sprintSave(ADMIN, d));
    assertEquals(e.status, 400);
    assert(errorsOf(e).some((x: any) => x.code === code && (at === undefined || x.at === at)), `${code}: ${JSON.stringify(errorsOf(e))}`);
  };
  await bad((d) => { d.sprints = []; }, 'none');
  await bad((d) => { d.sprints[1].title_ar = ' '; }, 'title', 1);
  await bad((d) => { d.sprints[1].title_ar = 'خطة 3 أسابيع'; }, 'hardcoded', 1);
  await bad((d) => { d.sprints[1].ask = 'كم {duration}؟'; }, 'hardcoded', 1);
  await bad((d) => { d.sprints[1].duration_days = 0; }, 'duration', 1);
  await bad((d) => { d.sprints[1].reads.push(d.sprints[0].reads[0]); }, 'duplicate');
  await bad((d) => { d.sprints[1].reads.push(U(1)); }, 'scope', 1);
  await bad((d) => { d.sprints[1].items.push({ id: U(5000), kind: 'check', title_ar: 'بند غيره' }); }, 'scope', 1);
  await bad((d) => { d.sprints[1].items.push(d.sprints[0].items[0]); }, 'scope', 1);
  await bad((d) => { d.sprints[1].items.push({ id: null, kind: 'model', title_ar: 'نموذج', config: { model_key: 'nope-x' } }); }, 'scope', 1);
  await bad((d) => { d.sprints[1].items.push({ id: null, kind: 'auto', title_ar: 'آلي', config: {} }); }, 'kind', 1);
  await bad((d) => { d.sprints[1].items.push({ id: null, kind: 'check', title_ar: 'بند', level: 'advanced' }); }, 'level', 1);
  await bad((d) => { d.sprints[1].key = 'training'; }, 'scope', 1);
  await bad((d) => { d.sprints[1].key = d.sprints[0].key; }, 'scope', 1);
  await bad((d) => { d.settings.cap = 'كثير'; }, 'settings');
  await bad((d) => { d.settings.auto = false; d.sprints[1].for = []; }, 'nobody', 1);
  await bad((d) => { d.settings.auto = false; d.sprints.forEach((s: any) => { s.for = ['M1I1L1']; }); }, 'track_none');
  // بند يحسمه النظام لا يخرج من التوزيع
  const system = w.tables.stage_requirements.find((r) => r.program_id === id && r.active && ['T-360', 'T-REACT'].includes(r.code) && draft.sprints.some((s) => s.key === r.stage_key))!;
  await bad((d) => { d.sprints.forEach((s: any) => { s.items = s.items.filter((x: any) => x.id !== system.id); }); }, 'system');
  assertEquals([JSON.stringify(rowsIn(w, id)), w.applies.length], [before, n]);
}));

Deno.test('الحفظ: بصمة قديمة تُرد 409 قبل الكتابة، وتعديل يقع في لحظتها يرده القفل، وفشل القاعدة لا يترك أثرًا', () => using(async ({ w, id, draft }) => {
  draft.sprints[0].title_ar = 'اسم';
  await refused(S.sprintSave(ADMIN, { ...draft, stamp: 'old' }), 'conflict');
  await refused(S.sprintSave(ADMIN, { ...draft, stamp: undefined }), 'conflict');
  w.tables.stage_requirements.find((r) => r.program_id === id)!.title_ar = 'عدّله زميل';
  const before = JSON.stringify(rowsIn(w, id));
  await refused(S.sprintSave(ADMIN, draft), 'conflict');
  assertEquals([JSON.stringify(rowsIn(w, id)), w.tables.audit_log.some((a) => a.action === 'program.sprint-save')], [before, false]);
}));
Deno.test('الحفظ: P0006 من الدالة تعارض، وغيره خطأ قاعدة بلا سطر سجل', async () => {
  for (const [code, want] of [['P0006', 'conflict'], ['23514', 'db_error'], ['PGRST202', 'not_migrated']]) {
    const opts: any = {};
    const w = world(opts);
    try {
      const { draft } = await program({}, w);
      opts.failApply = { code, message: 'x' };
      draft.sprints[0].title_ar = 'اسم';
      await refused(S.sprintSave(ADMIN, draft), want);
      assertEquals(w.tables.audit_log.some((a) => a.action === 'program.sprint-save'), false);
    } finally { w.restore(); }
  }
});

Deno.test('قبل الترحيل: اللوحة للقراءة برسالة، والحفظ والإنشاء not_migrated بلا كتابة', async () => {
  const w = world({ migrated: false });
  try {
    const b: any = await S.sprintBoard({ program_id: SRC });
    assertEquals([b.ready, b.stamp, b.stages.length, !!b.message], [false, '', 10, true]);
    await refused(S.sprintSave(ADMIN, { program_id: SRC, stamp: 'x', sprints: [] }), 'not_migrated');
    await refused(S.sprintCreate(ADMIN, { name: 'x', template: 'leader' }), 'not_migrated');
    assertEquals(w.writes.length, 0);
  } finally { w.restore(); }
});

// ── عدد سبرنتات مشارك بعينه ──
async function enrolled(starts_on: string) {
  const x = await program();
  const { w, id } = x;
  w.tables.cohorts.push({ id: U(901), name: 'دفعة', is_default: false, organization_id: null, status: 'running', program_id: id, starts_on, ends_on: '2027-12-01', schedule: {} });
  w.tables.enrollments.push({ participant_id: P, cohort_id: U(901), status: 'active', created_at: T0 });
  // مسار التأسيس كله: يستلم أقل عدد
  w.tables.placements.push(...['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: P, dimension, level: 'beginner', approved_at: T0 })));
  const mine = async () => { const p = w.tables.participants[0]; return (await PG.personalDefinition(p, await PG.journeyDefinition(p))).stages.filter(isSprint).map((s: any) => s.key); };
  const act = (key: string, stage_action: string | null, note?: string, who = ADMIN) => A.stageOverride(who, { participant_id: P, stage_key: key, stage_action, note });
  return { ...x, mine, act };
}
Deno.test('زيادة سبرنت لمشارك وإنقاصه: بسبب مكتوب، له وحده، وسطر سجل، والإلغاء يعيد عدده', async () => {
  const { w, id, mine, act } = await enrolled('2030-01-06');
  try {
    const all = liveSprints(w, id).map((s) => s.key);
    const base = await mine();
    assert(base.length < all.length, `${base.length}`);
    const extra = all.find((k) => !base.includes(k))!;
    await refused(act(extra, 'include', 'قصير'), 'note');
    await assertRejects(() => act(extra, 'include', 'طلب جهته سبرنتًا إضافيًا', VIEWER));
    await assertRejects(() => act(base[0], 'include', 'طلب جهته سبرنتًا إضافيًا'), Error, 'أصلًا');
    await assertRejects(() => act(extra, 'exclude', 'طلب جهته سبرنتًا أقل'), Error, 'أصلًا');
    await assertRejects(() => act('profile', 'include', 'طلب جهته سبرنتًا إضافيًا'), Error, 'الجميع');
    await refused(act(extra, 'open'), 'sprint');
    assertEquals(w.tables.participant_stage_overrides.length, 0);
    await act(extra, 'include', 'طلب جهته سبرنتًا إضافيًا');
    assertEquals((await mine()).length, base.length + 1);
    // تدخل آخر فوق الإضافة يبقي السبرنت في رحلته، وإلغاؤه يعيده إلى عدده
    await act(extra, 'open');
    assertEquals((await mine()).length, base.length + 1);
    await act(extra, null);
    assertEquals(await mine(), base);
    await act(extra, 'include', 'طلب جهته سبرنتًا إضافيًا');
    // نقله إلى ما بعد السبرنت المضاف لا يُسقطه من رحلته
    await A.stageMove(ADMIN, { participant_id: P, stage_key: rowsIn(w, id).stages.filter((s) => s.phase === 'impact').at(-1)!.key, reason: 'طلب جهته', notify: false });
    assertEquals((await mine()).length, base.length + 1);
    w.tables.participant_stage_overrides.splice(0);
    await act(extra, 'include', 'طلب جهته سبرنتًا إضافيًا');
    await act(extra, null);
    assertEquals(await mine(), base);
    await act(base[1], 'exclude', 'يكفيه ما أنجزه في جهته');
    assertEquals(await mine(), base.filter((k: string) => k !== base[1]));
    assertEquals(w.tables.audit_log.slice(-3).map((a) => a.action), ['stage.include', 'stage.reset', 'stage.exclude']);
    // لا تبقى الرحلة بلا سبرنت
    const left = await mine();
    for (const k of left.slice(1)) await act(k, 'exclude', 'يكفيه ما أنجزه في جهته');
    await assertRejects(() => act(left[0], 'exclude', 'يكفيه ما أنجزه في جهته'), Error, 'وحده');
  } finally { w.restore(); }
});
Deno.test('مراجعة المستشار للعدد: تُفتح في آخر أسبوع من الثاني، بواحد عن عدد مستواه، بالرفض نفسه وباسمه', async () => {
  const { w, id, mine } = await enrolled('2030-01-06');
  const real = Date.now;
  try {
    const p = w.tables.participants[0], c = w.tables.cohorts.find((r) => r.id === U(901))!;
    const by = { email: 'advisor@example.com' };
    const def: any = await PG.journeyDefinition(p);
    const win = stageWindows(def.stages, c) as Record<string, { from: string; to: string }>;
    const base = await mine();
    const extra = liveSprints(w, id).map((s) => s.key).find((k) => !base.includes(k))!;
    const at = (d: string, n = 0) => { Date.now = () => Date.parse(`${d}T09:00:00Z`) + n * 864e5; };
    const card = async () => S.sprintReviewCard(p, (await journeyFor(p, { lite: true })).journey) as any;
    const save = (b: any) => S.sprintReviewSave(by, p, b);
    // قبل آخر أسبوع من الثاني لا بطاقة ولا قرار
    at(win[base[1]].to, -8);
    assertEquals(await card(), null);
    await refused(save({ choice: 'keep' }), 'review_closed');
    at(win[base[1]].to, -3);
    const a = await card();
    assertEquals([a.count, a.base, a.reviewed, a.more.no, a.less.no], [base.length, base.length, null, '', '']);
    await save({ choice: 'keep' });
    assertEquals((await card()).reviewed.choice, 'keep');
    assertEquals(w.tables.participant_stage_overrides.length, 0);
    await refused(save({ choice: 'more', count: base.length, note: 'قصير' }), 'note');
    await refused(save({ choice: 'more', count: base.length + 1, note: 'مبادرته أكبر من مستواه' }), 'stale');
    await save({ choice: 'more', count: base.length, note: 'مبادرته أكبر من مستواه' });
    assert((await mine()).includes(extra));
    assertEquals(w.tables.participant_stage_overrides.map((o) => [o.stage_key, o.action, o.by_email]), [[extra, 'include', by.email]]);
    const last = w.tables.audit_log.at(-1)!;
    assertEquals([last.action, last.actor_type, last.actor, last.after.choice, last.after.count, last.after.stage], ['sprint.review', 'expert', by.email, 'more', base.length + 1, extra]);
    // لا زيادة ثانية فوق عدد مستواه، والإنقاص يعيده
    assertEquals((await card()).more, null);
    await refused(save({ choice: 'more', count: base.length + 1, note: 'مبادرته أكبر من مستواه' }), 'review_limit');
    await save({ choice: 'less', count: base.length + 1, note: 'رجع نطاق مبادرته كما كان' });
    assertEquals(await mine(), base);
    // بعد بداية آخر سبرنت يُقال سبب المنع قبل الضغط، ويرفضه الحفظ نفسه
    at(win[base.at(-1)!].from, 1);
    const b = await card();
    assert(b.less.no.includes('بدأ'), b.less.no);
    await refused(save({ choice: 'less', count: base.length, note: 'رجع نطاق مبادرته كما كان' }), 'sprint_started');
    at(win[base.at(-1)!].to, 1);
    assertEquals(await card(), null);
  } finally { Date.now = real; w.restore(); }
});
Deno.test('مراجعة العدد: الحفظ يرى رحلة البطاقة نفسها لمن انضم متأخرًا، وفتح سبرنت أضافته الإدارة لا يرفع عدد مستواه', async () => {
  const { w, id, mine, act } = await enrolled('2030-01-06');
  const real = Date.now;
  try {
    const p = w.tables.participants[0], c = w.tables.cohorts.find((r) => r.id === U(901))!, ADV = U(77);
    c.advisor_expert_id = ADV;
    const me = { id: ADV, email: 'advisor@example.com', status: 'active', roles: ['advisor'] };
    w.tables.experts = [...(w.tables.experts || []), me];
    p.joined_at = '2030-01-26T08:00:00Z'; p.created_at = p.joined_at;
    const own = async () => (await journeyFor(p, { lite: true })).journey;
    const last = (await own()).filter((s: any) => s.sprint).at(-1);
    const def: any = await PG.journeyDefinition(p);
    const shared = (stageWindows(def.stages, c) as Record<string, Row>)[last.key].to;
    assert(last.window.to > shared, `${last.window.to} ${shared}`);
    // بعد نهاية نافذة الدفعة وقبل نهاية نافذته هو: البطاقة ظاهرة، فالحفظ يقبل
    Date.now = () => Date.parse(`${last.window.to}T09:00:00Z`) - 864e5;
    assert(await S.sprintReviewCard(p, await own()));
    assertEquals((await FL.sprintReview(me, { participant_id: P, choice: 'keep' })).success, true);
    Date.now = real;
    const base = await mine(), extra = liveSprints(w, id).map((s) => s.key).find((k) => !base.includes(k))!;
    await act(extra, 'include', 'طلب جهته سبرنتًا إضافيًا');
    Object.assign(w.tables.participant_stage_overrides.find((o) => o.stage_key === extra)!, { action: 'open' });
    Date.now = () => Date.parse(`${last.window.to}T09:00:00Z`) - 864e5;
    const card: any = await S.sprintReviewCard(p, await own());
    assertEquals([card.count, card.base, card.more], [base.length + 1, base.length, null]);
  } finally { Date.now = real; w.restore(); }
});
Deno.test('قائمة المستشار: مراجعة العدد بند لمن حان وقته ولو بعد الستين، ومن لم يبدأ قياسه يبقى بين الساكنين، وتغيّر الرحلة تنبيه واحد', async () => {
  const { w, id, mine } = await enrolled('2030-01-06');
  try {
    const p = w.tables.participants[0], c = w.tables.cohorts.find((r) => r.id === U(901))!, ADV = U(77);
    c.advisor_expert_id = ADV;
    const me = { id: ADV, email: 'advisor@example.com', status: 'active', roles: ['advisor'] };
    w.tables.experts = [...(w.tables.experts || []), me];
    const base = await mine();
    const win = stageWindows(((await PG.journeyDefinition(p)) as any).stages, c) as Record<string, { from: string; to: string }>;
    const due = async () => (await S.sprintReviews([P])).size;
    // الدفعة تُؤرَّخ ليكون اليوم آخر أسبوع من سبرنتها الثاني
    const shift = Math.round((Date.parse(new Date().toISOString().slice(0, 10)) + 2 * 864e5 - Date.parse(win[base[1]].to)) / 864e5);
    c.starts_on = new Date(Date.parse(c.starts_on) + shift * 864e5).toISOString().slice(0, 10);
    p.joined_at = p.created_at = `${c.starts_on}T00:00:00Z`;
    const q = async () => { FL.invalidateQueue(); return (await FL.participants(me)) as any; };
    const one = await q();
    assertEquals(one.items[0].sprint_review, true);
    assert(JSON.stringify(one.queue).includes('sprint_review'), 'بند في الصندوق');
    // ستون قبله في القائمة: صفه مقطوع وبنده باقٍ
    for (let i = 0; i < 64; i++) {
      w.tables.participants.push({ ...p, id: U(3000 + i), full_name: `زميل ${i}`, email: `z${i}@x.sa` });
      w.tables.enrollments.push({ participant_id: U(3000 + i), cohort_id: U(901), status: 'active', created_at: T0 });
      w.tables.placements.push(...['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: U(3000 + i), dimension, level: 'beginner', approved_at: T0 })));
    }
    const many = await q();
    const has = JSON.stringify(many.queue).match(/"[a-z_]+":"sprint_review"/g) || [];
    assertEquals([many.items.length, has.length], [60, 65]);
    // قياسه المبدئي لم يُسلَّم: يبقى بين الساكنين ولا يُحسب «سلّم ما عليه»
    assert(many.queue.idle.some((x: any) => x.participant_id === P));
    // قرار «كما هو» بلا تنبيه، والزيادة تنبيه واحد بلا سبب ولا بريد
    const seen = () => w.tables.participant_observations.filter((o) => o.participant_id === P && o.code === 'journey_changed');
    await S.sprintReviewSave(me, p, { choice: 'keep' });
    assertEquals([seen().length, await due()], [0, 1]);
    await S.sprintReviewSave(me, p, { choice: 'more', count: base.length, note: 'مبادرته أكبر من مستواه' });
    assertEquals(seen().length, 1);
    assert(!JSON.stringify(seen()).includes('أكبر من مستواه'));
    assert(id);
  } finally { w.restore(); }
});
Deno.test('قبل قراءة دليل المستوى: لا عدد ولا سبرنت لم يُفتح ولا مراجعة عدد عند مستشاره، وتعود كلها بعد القراءة', async () => {
  const { w, id, mine, act } = await enrolled('2030-01-06');
  try {
    const p = w.tables.participants[0], c = w.tables.cohorts.find((r) => r.id === U(901))!, ADV = U(78);
    c.advisor_expert_id = ADV;
    const me = { id: ADV, email: 'advisor2@example.com', full_name: 'مستشار', status: 'active', roles: ['advisor'] };
    w.tables.experts = [...(w.tables.experts || []), me];
    const base = await mine(), all = liveSprints(w, id);
    const title = (k: string) => all.find((s) => s.key === k)!.title_ar as string;
    // معلم على آخر سبرنت، وتدخل بسبب على سبرنت خارج عدده: كلاهما يدل على ما بعد المفتوح
    w.tables.program_milestones.push({ id: U(777), program_id: id, stage_key: base.at(-1), title_ar: 'معلم آخر سبرنت', anchor: 'stage_end', offset_days: 0, complete: 'stage', active: true, sort: 9, created_at: T0, updated_at: T0 });
    const extra = all.map((s) => s.key).find((k) => !base.includes(k))!;
    await act(extra, 'include', 'طلب جهته سبرنتًا إضافيًا');
    const total = (await mine()).length;
    const win = stageWindows(((await PG.journeyDefinition(p)) as any).stages, c) as Record<string, { from: string; to: string }>;
    const shift = Math.round((Date.parse(new Date().toISOString().slice(0, 10)) + 2 * 864e5 - Date.parse(win[base[1]].to)) / 864e5);
    c.starts_on = new Date(Date.parse(c.starts_on) + shift * 864e5).toISOString().slice(0, 10);
    p.joined_at = p.created_at = `${c.starts_on}T00:00:00Z`;
    w.tables.placements.forEach((x) => Object.assign(x, { source: 'provisional', approved_at: null }));
    const proofs = (x: Row) => { w.tables.level_proofs = ['milestone', 'impact', 'leadership'].map((dimension, i) => ({ id: U(780 + i), participant_id: P, dimension, status: 'submitted', submitted_at: T0, created_at: T0, read_at: null, answer: 'إجابة', ...x })); };
    // دليل الفريق يُقرأ من مخطط آخر لا تحاكيه القاعدة هنا، فلا يُطلب
    w.tables.participant_stage_overrides.forEach((o) => { o.by_email = null; });
    w.tables.coaching_sessions = [{ id: U(790), participant_id: P, expert_id: ADV, group_id: null, status: 'booked', starts_at: T0, ends_at: T0, commitment: null }];
    const look = async () => { FL.invalidateQueue(); return { f: await FL.participant(me, { id: P }) as any, r: await FL.participants(me) as any, b: await CTH.brief(me, { id: U(790) }) as any }; };
    const sprints = (f: any) => f.journey.filter((s: any) => s.sprint);

    proofs({});
    const no = await look();
    assertEquals([no.f.level_hidden, no.f.journey_cut, 'sprint_review' in no.f], [true, true, false]);
    assert(sprints(no.f).length > 0 && sprints(no.f).length < total, `${sprints(no.f).length} ${total}`);
    assert(sprints(no.f).every((s: any) => s.sprint.of === null && s.status !== 'locked' && s.sprint.n > 0));
    const text = JSON.stringify(no.f);
    for (const x of [title(base.at(-1)!), title(extra), 'معلم آخر سبرنت', base.at(-1)!, extra]) assert(!text.includes(`"${x}`) && !text.includes(`«${x}`), x);
    assertEquals(no.f.milestone_summary.total, no.f.milestones.length);
    assertEquals(no.f.needs.map((n: any) => n.key).filter((k: string) => ['proof', 'sprint_review'].includes(k)), ['proof']);
    assertEquals([no.r.items[0].sprint_review, no.r.items[0].sprint?.of ?? null, JSON.stringify(no.r.queue).includes('sprint_review')], [undefined, null, false]);
    assert(no.b.now.no && !no.b.now.no.includes('من'), no.b.now.no);
    await refused(FL.sprintReview(me, { participant_id: P, choice: 'keep' }), 'level_hidden');
    assertEquals(w.tables.audit_log.filter((x) => x.action === 'sprint.review'), []);

    // تعذّر قراءة أدلته: الموجز بلا سطر رحلته. وتعذّر سؤال «هل وصل دليله» وحده: يغيب سطره، والملف محجوب كما هو
    const { db } = await import('./core.ts');
    const from = db.from;
    let reads = 0, bad = (_n: number) => false;
    (db as any).from = (t: string) => { if (t === 'level_proofs' && bad(++reads)) throw new Error('انقطع'); return (from as any).call(db, t); };
    try {
      await FL.participant(me, { id: P });
      const last = reads;
      reads = 0; bad = (n) => n === last;
      const f = await FL.participant(me, { id: P }) as any;
      assertEquals([f.level_hidden, f.journey_cut, f.needs.some((n: any) => n.key === 'proof'), JSON.stringify(f.journey)], [true, true, false, JSON.stringify(no.f.journey)]);
      bad = () => true;
      const b = await CTH.brief(me, { id: U(790) }) as any;
      assertEquals([b.success, b.file, b.now], [true, true, null]);
    } finally { (db as any).from = from; }

    // أنهى ما فُتح له وما يليه لم يُفتح: موضعه بلا اسمه في الملف والقائمة والموجز والتنزيل، ولا يُقال إنه في مرحلة بعده
    const WAIT = 'انتظار ما يُفتح له', day = c.starts_on;
    c.starts_on = new Date(Date.parse(day) + (Date.parse(win[base[1]].from) + shift * 864e5 < Date.now() ? 14 : 0) * 864e5).toISOString().slice(0, 10);
    p.joined_at = p.created_at = `${c.starts_on}T00:00:00Z`;
    const first = sprints(await FL.participantFile(P, 'admin', { viewer: { email: 'm@x.sa' } }))[0];
    const before = w.tables.participant_requirements;
    w.tables.participant_requirements = w.tables.stage_requirements.filter((x) => x.program_id === id && (x.stage_key === first.key || !all.some((k) => k.key === x.stage_key))).map((x, i) => ({ id: U(8000 + i), participant_id: P, requirement_id: x.id, status: 'done', completed_at: T0, reviewed_at: T0 }));
    const gap = await look();
    assertEquals([gap.f.stage_now.stage, gap.f.stage_now.label, gap.r.items[0].stage, 'sprint' in gap.r.items[0]], [WAIT, `المرحلة الحالية: ${WAIT}`, WAIT, false]);
    assertEquals([sprints(gap.f).map((s: any) => s.status), gap.b.now], [['done'], { title: WAIT, no: '', ask: '', left: [], review: [] }]);
    for (const x of [gap.f, gap.r, gap.b]) for (const k of base.slice(1)) assert(!JSON.stringify(x).includes(title(k)), title(k));
    const cell = async (key = 'stage') => { const x: any = await participantsExport({ kind: 'advisor', actor: me.email, expertId: ADV } as any, { scope: 'cohort', cohort_id: U(901), groups: ['identity', 'status'] }); return x.rows[0][x.columns.findIndex((k: any) => k.key === key)]; };
    const att = (f: any) => { const a = attendanceOf(f.journey); return `حضر ${a.count} من ${a.total}`; };
    const early = await cell('attendance');
    assertEquals([await cell(), early], [WAIT, att(gap.f)]);
    proofs({ status: 'talk', read_at: T0 });
    const full = (await look()).f;
    assertEquals([await cell(), full.stage_now, await cell('attendance')], [title(base[1]), undefined, att(full)]);
    assert(early !== att(full), early);
    w.tables.participant_requirements = before; c.starts_on = day; p.joined_at = p.created_at = `${day}T00:00:00Z`;

    // لم يرسل دليله بعد: محجوب كذلك، ولا يُطلب من المستشار قراءة ما لم يصل
    proofs({ status: 'open', submitted_at: null });
    const wait = (await look()).f;
    assertEquals([wait.level_hidden, wait.needs.some((n: any) => n.key === 'proof'), 'sprint_review' in wait], [true, false, false]);

    proofs({ status: 'talk', read_at: T0 });
    const yes = await look();
    assertEquals(['level_hidden' in yes.f, 'journey_cut' in yes.f, sprints(yes.f).length, sprints(yes.f)[0].sprint.of], [false, false, total, total]);
    assert(yes.f.milestones.some((m: any) => m.title_ar === 'معلم آخر سبرنت'));
    assertEquals([yes.f.sprint_review.count, yes.f.needs.map((n: any) => n.key).includes('sprint_review'), yes.r.items[0].sprint_review], [total, true, true]);
    assert(JSON.stringify(yes.r.queue).includes('sprint_review'));
    assert(yes.b.now.no.includes(`من ${total}`), yes.b.now.no);
    assertEquals((await FL.sprintReview(me, { participant_id: P, choice: 'keep' })).success, true);

    // الإدارة ترى الرحلة كلها قبل القراءة وبعدها
    proofs({});
    const adm: any = await FL.participantFile(P, 'admin', { viewer: { email: 'm@x.sa' } });
    assertEquals([sprints(adm).length, sprints(adm)[0].sprint.of, 'journey_cut' in adm], [total, total, false]);
  } finally { w.restore(); }
});
Deno.test('معالم رحلته قبل القراءة: المنجز كما هو، والمتأخر من مرحلة مقفلة يبقى تأخره بلا اسمها، والقادم منها يسقط', () => {
  const m = (id: string, stage_key: string, status: string) => ({ id, stage_key, status, done: status === 'done', late_days: status === 'late' ? 9 : 0, title_ar: `معلم ${id}`, description_ar: `عرض ${id} في الصمود`, approve_block: status === 'late' ? 'مرحلته «الصمود» لم تُفتح للمشارك بعد' : null });
  const out = hideSprintMilestones([m('1', 's1', 'on_time'), m('2', 's4', 'done'), m('3', 's4', 'late'), m('4', 's5', 'not_open')], (k: string) => k === 's1');
  assertEquals(out.map((x: any) => [x.id, x.title_ar, x.late_days]), [['1', 'معلم 1', 0], ['2', 'معلم 2', 0], ['3', LOCKED_MILESTONE_AR, 9]]);
  assertEquals([out[0].description_ar, out[2].description_ar], ['عرض 1 في الصمود', null]);
  assert(!JSON.stringify(out[2]).includes('الصمود') && !JSON.stringify(out[2]).includes('s4'));
});
Deno.test('ما بقي من رحلته قبل القراءة: بنوده بلا اسم السبرنت الذي انطوت منه، وحضوره مما فُتح له، وشرط التدريب بلا عدد', () => {
  const day = (id: string, extra: Row = {}) => ({ id, kind: 'workshop', required: true, status: 'pending', activity: { type: 'workshop', count: 0, total: 1 }, ...extra });
  const j = [{ key: 's1', sprint: { n: 1, of: 2 }, status: 'active', items: [day('a', { folded_from: 's3' })] }, { key: 's2', sprint: { n: 2, of: 2 }, status: 'locked', items: [day('b'), day('c')] }];
  const v = hideSprintCount(j);
  assertEquals([v.journey.map((s: any) => s.key), 'folded_from' in v.journey[0].items[0], v.journey[0].items[0].id], [['s1'], false, 'a']);
  assertEquals([attendanceOf(j).total, attendanceOf(v.journey).total], [3, 1]);
  const list = passChecklist({ formula: 2, days: 60, training: trainingFacts(j), document: { enabled: true, status: 'draft', score: null, threshold: 70 } });
  const out = hideTrainingCount(list);
  assertEquals([list.items[0].label, out.items[0].label], ['أتممت التدريب المطلوب (0 من 3)', 'أتممت التدريب المطلوب']);
  assertEquals([out.items.slice(1), out.done, out.total, hideTrainingCount(null)], [list.items.slice(1), list.done, list.total, null]);
});
Deno.test('مراجعة العدد لمستشار دفعته وحده', async () => {
  const { w } = await enrolled('2030-01-06');
  try { await assertRejects(() => FL.sprintReview({ id: U(77), email: 'x@example.com', status: 'active', roles: ['advisor'] }, { participant_id: P, choice: 'keep' }), Error, 'ليس في دفعة أنت مستشارها'); assertEquals(w.tables.audit_log.filter((a) => a.action === 'sprint.review').length, 0); } finally { w.restore(); }
});
Deno.test('الإنقاص يُرد بعد بداية السبرنت، وبعد عمل للمشارك فيه، والتدخل قبل الترحيل not_migrated', async () => {
  const a = await enrolled('2026-01-04');
  try { await refused(a.act((await a.mine())[0], 'exclude', 'يكفيه ما أنجزه في جهته'), 'sprint_started'); } finally { a.w.restore(); }
  const b = await enrolled('2030-01-06');
  try {
    const key = (await b.mine())[1];
    const item = b.w.tables.stage_requirements.find((r) => r.program_id === b.id && r.stage_key === key && r.active)!;
    b.w.tables.participant_requirements.push({ participant_id: P, requirement_id: item.id, status: 'done', completed_at: T0 });
    await refused(b.act(key, 'exclude', 'يكفيه ما أنجزه في جهته'), 'sprint_progress');
    assertEquals(b.w.tables.participant_stage_overrides.length, 0);
  } finally { b.w.restore(); }
  // القيد القديم يرفض القيمة الجديدة، فيُقال السبب ولا يُكتب شيء
  const c = await enrolled('2030-01-06');
  try {
    const { db } = await import('./core.ts');
    const from = db.from;
    (db as any).from = (t: string) => { const q = (from as any)(t); if (t === 'participant_stage_overrides') q.upsert = () => Promise.resolve({ data: null, error: { code: '23514', message: 'action_check' } }); return q; };
    try { await refused(c.act((await c.mine())[1], 'exclude', 'يكفيه ما أنجزه في جهته'), 'not_migrated'); } finally { (db as any).from = from; }
    assertEquals(c.w.tables.audit_log.some((x) => x.action === 'stage.exclude'), false);
  } finally { c.w.restore(); }
});

Deno.test('لا يُضاف سبرنت انتهى موعده، وتغيير المستوى لا يُخرج سبرنتًا بدأه', async () => {
  const a = await enrolled('2026-01-04');
  try {
    const base = await a.mine();
    const extra = liveSprints(a.w, a.id).map((s) => s.key).find((k) => !base.includes(k))!;
    await refused(a.act(extra, 'include', 'طلب جهته سبرنتًا إضافيًا'), 'sprint_ended');
  } finally { a.w.restore(); }
  const levels = (l: string) => ({ milestone: l, impact: l, leadership: l });
  const why = 'اتفقنا في مقابلة التحقق على هذا المستوى';
  const notes = { milestone: why, impact: why, leadership: why };
  for (const [starts, stays] of [['2026-01-04', true], ['2030-01-06', false]] as const) {
    const b = await enrolled(starts);
    try {
      b.w.tables.placements.forEach((p) => { p.level = 'advanced'; });
      const full = await b.mine();
      await A.approve(ADMIN, { participant_id: P, levels: levels('beginner'), notes });
      const now = await b.mine();
      assertEquals(now.length === full.length, stays, `${starts}: ${now.length} من ${full.length}`);
      assertEquals(b.w.tables.participant_stage_overrides.length > 0, stays);
      assertEquals(b.w.tables.audit_log.some((x) => x.action === 'sprint.keep'), stays);
    } finally { b.w.restore(); }
  }
});
Deno.test('حفظ اللوحة لا يحرك معالم دفعة جارية، والنشر يُبقي الدفعة التي بدأت على نسختها إن تغيّرت سبرنتاتها', async () => {
  const x = await enrolled('2026-12-01');
  try {
    const { w, id, draft } = x;
    const c = w.tables.cohorts.find((r) => r.id === U(901))!;
    c.program_version_id = w.tables.program_versions.find((v) => v.program_id === id)!.id;
    const p = w.tables.participants[0];
    const at = async () => (await PG.journeyDefinition(p)).milestones.map((m: any) => [m.id, m.stage_key]);
    const was = await at();
    const last = draft.sprints.at(-1)!.key;
    assert(was.some(([, k]: any) => k === last));
    // السبرنت الأخير يخرج من التوزيع وينطوي محتواه في الذي قبله
    const [cut] = draft.sprints.splice(-1);
    const to = draft.sprints.at(-1)!;
    to.reads.push(...cut.reads); to.items.push(...cut.items);
    await S.sprintSave(ADMIN, draft);
    assert(!w.tables.program_milestones.some((m) => m.program_id === id && m.stage_key === last));
    assertEquals(await at(), was);
    // المعاينة قبل الضغط تقول ما سيفعله النشر بعينه، ولا تكتب شيئًا
    const n = w.tables.program_versions.length;
    const pre: any = await PG.programPublishPreview({ id });
    assertEquals(w.tables.program_versions.length, n);
    const pub: any = await PG.programPublish(ADMIN, { id });
    assertEquals([pub.upgraded, pub.held.length], [[], 1]);
    assertEquals(pre.cohorts.map((k: any) => [k.id, k.upgrades, k.reason]), [[pub.held[0].id, false, pub.held[0].reason]]);
    assertEquals(pre.number, pub.version.number);
    assert(c.program_version_id !== pub.version.id);
    // دفعة لم تبدأ تُرقّى وحدها كما كانت
    c.starts_on = '2030-01-06';
    assertEquals(((await PG.programPublishPreview({ id })) as any).cohorts.map((k: any) => [k.name, k.upgrades, k.reason]), [['دفعة', true, '']]);
    const again: any = await PG.programPublish(ADMIN, { id });
    assertEquals([again.upgraded, again.held], [['دفعة'], []]);
    assert(!(await at()).some(([, k]: any) => k === last));
  } finally { x.w.restore(); }
});

// ── المرحلة صفر ──
Deno.test('نسخ برنامج ينقل معالمه وتقييمه الختامي ونقاطه وإعداد وثيقته، ومن نسخة محفوظة ما جُمّد فيها', async () => {
  const w = world();
  try {
    const r: any = await PG.programSave(ADMIN, { name: 'نسخة', from: SRC });
    const pr = w.tables.programs.find((p) => p.id === r.program.id)!;
    assertEquals([pr.cert, pr.final_eval, pr.katon_points, pr.capstone_settings], [{ title: 'شهادة' }, { weight: 40 }, { lab: 5 }, { show_ref: false }]);
    const ms = w.tables.program_milestones.filter((m) => m.program_id === pr.id);
    assertEquals(ms.map((m) => [m.stage_key, m.title_ar]), [['training', 'أنهِ التدريب'], [null, 'لقاء الانطلاق']]);
    assert(ms.every((m) => ![U(700), U(701)].includes(m.id)));
    // نسخة أقدم من مرحلة «التدريب»: معلمها لا يُنقل
    const rows = rowsIn(w, SRC);
    w.tables.program_versions.push({ id: U(800), program_id: SRC, number: 1, label: 'النسخة 1', data: { stages: rows.stages.filter((s) => s.key !== 'training'), requirements: rows.reqs.filter((q) => q.stage_key !== 'training'), capstone_settings: { show_ref: true } } });
    const v: any = await PG.programSave(ADMIN, { name: 'من نسخة', from_version: U(800) });
    const vp = w.tables.programs.find((p) => p.id === v.program.id)!;
    assertEquals([vp.capstone_settings, vp.katon_points, w.tables.program_milestones.filter((m) => m.program_id === vp.id).length], [{ show_ref: true }, { lab: 5 }, 1]);
  } finally { w.restore(); }
});
Deno.test('ترتيب المراحل وإنشاؤها في كتابة واحدة بالصفوف كاملة، وحفظ زميل بينهما يُرد 409 بلا كتابة', async () => {
  const w = world();
  try {
    const keys = rowsIn(w, SRC).stages.map((s) => s.key);
    await A.reorder(ADMIN, { entity: 'journey_stages', ids: [...keys].reverse(), program_id: SRC });
    const stageWrites = () => w.writes.filter((x) => x.table === 'journey_stages');
    assertEquals(stageWrites().map((x) => [x.kind, x.value.length]), [['upsert', keys.length]]);
    assertEquals(rowsIn(w, SRC).stages.map((s) => s.key), [...keys].reverse());
    assertEquals(rowsIn(w, SRC).stages.map((s) => s.title_ar).sort(), F.stages.map((s: Row) => s.title_ar).sort());
    await A.reorder(ADMIN, { entity: 'journey_stages', ids: keys, program_id: SRC });
    const r: any = await A.stageCreate(ADMIN, { program_id: SRC, title_ar: 'مرحلة', phase: 'qualification', duration_days: 7 });
    assertEquals(stageWrites().length, 3);
    const after = rowsIn(w, SRC).stages;
    assertEquals([after.length, new Set(after.map((s) => s.sort)).size, after.findIndex((s) => s.key === r.row.key)], [keys.length + 1, keys.length + 1, 7]);
  } finally { w.restore(); }
  // زميل يحفظ بين القراءة والكتابة
  const c = world();
  try {
    let reads = 0;
    const { db } = await import('./core.ts');
    const from = db.from;
    (db as any).from = (t: string) => { if (t === 'journey_stages' && ++reads === 2) c.tables.journey_stages[0] = { ...c.tables.journey_stages[0], updated_at: '2026-12-22T09:00:00Z' }; return (from as any)(t); };
    try { await refused(A.reorder(ADMIN, { entity: 'journey_stages', ids: rowsIn(c, SRC).stages.map((s) => s.key).reverse(), program_id: SRC }), 'conflict'); } finally { (db as any).from = from; }
    assertEquals(c.writes.length, 0);
  } finally { c.restore(); }
});
Deno.test('النشر يُرد إن عطب محرر الرحلة توزيع السبرنتات، وبرنامج بلا سبرنتات لا يقرأ المكتبة', () => using(async ({ w, id }) => {
  const s = liveSprints(w, id)[1];
  s.title_ar = '';
  await refused(PG.programPublish(ADMIN, { id }), 'sprints');
  let touched = 0;
  const { db } = await import('./core.ts');
  const from = db.from;
  (db as any).from = (t: string) => { if (['handbook_modules', 'learning_models', 'lab_items', 'tracks'].includes(t)) touched++; return (from as any)(t); };
  try { await PG.programPublish(ADMIN, { id: SRC }); } finally { (db as any).from = from; }
  assertEquals(touched, 0);
}));

// ── ما كشفته المراجعة ──
Deno.test('يوم في سبرنت لا يصل الجميع: من لا يتلقاه ليس من متوقعيه، ويومٌ للجميع كما كان', async () => {
  const { w, id, mine } = await enrolled('2030-01-06');
  try {
    const got = await mine();
    const partial = liveSprints(w, id).find((s) => !got.includes(s.key))!;
    const cohort = w.tables.cohorts[0];
    w.tables.stage_requirements.push({ id: U(950), program_id: id, stage_key: partial.key, code: 'S9-DAY', kind: 'workshop', title_ar: 'يوم', required: true, active: true, sort: 99, config: {} });
    const everyone = w.tables.stage_requirements.find((r) => r.program_id === id && r.stage_key === got[0] && r.kind === 'workshop')!;
    assertEquals([...await PG.sprintAbsent(U(950), cohort, [P])], [P]);
    assertEquals([...await PG.sprintAbsent(everyone.id, cohort, [P])], []);
    // من أُضيف له السبرنت يصير من متوقعيه
    await A.stageOverride(ADMIN, { participant_id: P, stage_key: partial.key, stage_action: 'include', note: 'طلب جهته سبرنتًا إضافيًا' });
    assertEquals([...await PG.sprintAbsent(U(950), cohort, [P])], []);
  } finally { w.restore(); }
});
Deno.test('حفظ سبرنت من نموذج المرحلة لا يمحو إعداده', async () => {
  const { w, id } = await program();
  try {
    const s = liveSprints(w, id).find((x) => x.rules.sprint.for)!;
    const before = clone(s.rules.sprint);
    await A.save(ADMIN, { entity: 'journey_stages', row: { key: s.key, program_id: id, title_ar: 'اسم من النموذج', rules: { mode: 'required', unlock: 'previous' } } });
    const after = w.tables.journey_stages.find((x) => x.program_id === id && x.key === s.key)!;
    assertEquals([after.title_ar, after.rules.sprint], ['اسم من النموذج', before]);
  } finally { w.restore(); }
});

Deno.test('حالات اللوحة: قبل أول نسخة، ثم منشور، ثم محفوظ ولم يُنشر بعد أول تعديل؛ والمعلم باسمه ومرحلته وحدهما', () => using(async ({ w, id, board, draft }) => {
  const last = w.tables.program_versions.filter((v) => v.program_id === id).sort((a, b) => b.number - a.number)[0];
  assertEquals(board.published, last ? { number: last.number, same: true } : { number: 0, same: false });
  for (const m of board.milestones) assertEquals(Object.keys(m).sort(), ['id', 'stage_key', 'title_ar']);
  // الترتيب و«يعتمده المستشار» وموضع المعلم لا تصل الدفعات قبل النشر، فلا تُسمى منشورة
  if (last) {
    const rows = () => ({ stages: w.tables.journey_stages.filter((x) => x.program_id === id), requirements: w.tables.stage_requirements.filter((x) => x.program_id === id) });
    const pr = w.tables.programs.find((x) => x.id === id), same = async () => (await PG.publishedState(pr, rows())).same;
    const docs = rows().requirements.filter((x) => x.active !== false && x.kind === 'model' && x.stage_key === rows().requirements.find((y) => y.kind === 'model')!.stage_key);
    assert(docs.length > 1);
    const [a, b] = docs, was = [a.sort, b.sort, a.needs_review];
    [a.sort, b.sort] = [b.sort, a.sort]; assertEquals(await same(), false);
    [a.sort, b.sort] = was; assertEquals(await same(), true);
    a.needs_review = !a.needs_review; assertEquals(await same(), false);
    a.needs_review = was[2]; assertEquals(await same(), true);
    const m = w.tables.program_milestones.find((x) => x.program_id === id && x.stage_key);
    if (m) { const k = m.stage_key; m.stage_key = draft.sprints.find((s: Row) => s.key !== k).key; assertEquals(await same(), false); m.stage_key = k; assertEquals(await same(), true); }
  }
  draft.sprints[0].title_ar = 'بداية أخرى';
  const r: any = await S.sprintSave(ADMIN, draft);
  assertEquals(r.published, { number: last?.number ?? 0, same: false });
  const again: any = await S.sprintSave(ADMIN, { ...draft, stamp: r.stamp });
  assertEquals(again.published.same, false);
}));

// ── جهة المشاركين لا تستنتج المستوى: الدوال التي تقرؤها الجهة نفسها، على خادم واحد (org-journey.js) ──
// اثنان أنجزا السبرنتات المشتركة نفسها: مستوى التأسيس ومستوى الريادة. ما يخرج عنهما سواء، ولا اسم سبرنت خاص ولا نموذج في أي منها
Deno.test('الجهة: اللوحة والصفحة والسجل والتصدير والتذكير وصف الدفعة سواء لصاحب ثلاثة سبرنتات وخمسة', async () => {
  const CO = await import('./coordinator.ts');
  const NU = await import('./nudges.ts');
  const SC = await import('./scorecard.ts');
  const EX = await import('./participants-export.ts');
  const x = await program();
  const { w, id } = x, t = w.tables;
  try {
    const ORG = U(950), A1 = U(951), B1 = U(952), T = Date.now(), day = (n: number) => new Date(T + n * 864e5).toISOString();
    t.organizations.push({ id: ORG, name: 'جهة', short_name: 'جهة', status: 'active', coord_nudges: true, seats: 5 });
    t.cohorts.push({ id: U(953), name: 'دفعة الجهة', is_default: false, organization_id: ORG, status: 'running', program_id: id, starts_on: day(-46).slice(0, 10), ends_on: day(60).slice(0, 10), schedule: {}, created_at: day(-60) });
    const person = (pid: string, name: string) => ({ id: pid, full_name: name, email: `${pid}@example.sa`, is_demo: false, is_test: false, organization_id: ORG, status: 'enrolled', created_at: day(-60), last_login_at: day(-20), profile_completed_at: day(-59), consented_at: day(-60) });
    t.participants.push(person(A1, 'أ'), person(B1, 'ب'));
    // القاعدة في الذاكرة ترتب الأرقام نصًا
    for (const st of t.journey_stages) if (st.program_id === id) st.sort += 100;
    const stages = liveSprints(w, id), own = stages.filter((s) => sprintRule(s)?.for), shared = new Set(stages.filter((s) => !sprintRule(s)?.for).map((s) => s.key));
    for (const [pid, level] of [[A1, 'beginner'], [B1, 'advanced']]) {
      t.enrollments.push({ participant_id: pid, cohort_id: U(953), status: 'active', created_at: day(-60) });
      t.placements.push(...['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: pid, dimension, level, approved_at: day(-50) })));
      t.assessments.push({ id: `as-${pid}`, participant_id: pid, status: 'submitted', submitted_at: day(-55), started_at: day(-56), instruments: { key: 'pre', kind: 'baseline' } });
      for (const r of t.stage_requirements.filter((q) => q.program_id === id && shared.has(q.stage_key))) t.participant_requirements.push({ participant_id: pid, requirement_id: r.id, status: 'done', completed_at: day(-10), reviewed_by: 'advisor@example.sa', reviewed_at: day(-10) });
    }
    const real = async (pid: string) => (await journeyFor(t.participants.find((p) => p.id === pid), { lite: true }) as any).journey.filter((s: any) => s.sprint).map((s: any) => `${s.key}:${s.status}`);
    const [ra, rb] = [await real(A1), await real(B1)];
    assertEquals([ra.length, rb.length], [3, 5], 'المستويان لا يختلفان في عدد السبرنتات');
    assertEquals(rb.slice(0, 3).every((s: string) => s.endsWith(':done')) && rb[3].endsWith(':active'), true, rb.join(' '));

    const c = { id: U(960), organization_id: ORG, email: 'c@example.sa', permissions: { list: true, activity: true, export: true }, template: null };
    const secret = (o: unknown, where: string) => { const s = JSON.stringify(o); for (const st of own) { assert(!s.includes(st.title_ar), `${where}: ${st.title_ar}`); assert(!s.includes(`"${st.key}"`), `${where}: ${st.key}`); } };
    const strip = (o: any) => JSON.parse(JSON.stringify(o).replaceAll(A1, 'ID').replaceAll(B1, 'ID').replaceAll('"أ"', '"NAME"').replaceAll('"ب"', '"NAME"'));
    const d: any = await CO.dashboardFor(c);
    secret(d, 'اللوحة');
    const [pa, pb] = [A1, B1].map((pid) => strip(d.participants.find((p: any) => p.id === pid)));
    assertEquals(pa, pb);
    assertEquals(pa.stage, 'العمل على المبادرات');
    assertEquals(d.asks[0].title, 'العمل على المبادرات');
    // تعذّر قراءة المواعيد يُسمّى بدفعته، ولا يُرد قائمة فارغة تعني «لا شيء مطلوب»، وبقية اللوحة كما هي
    assertEquals(d.asks_failed, []);
    const { db } = await import('./core.ts');
    const from = db.from, bad: any = { then: (ok: any) => Promise.resolve({ data: null, error: { code: 'XX000', message: 'boom' } }).then(ok) };
    for (const k of ['select', 'in', 'gte']) bad[k] = () => bad;
    (db as any).from = (name: string) => (name === 'workshop_sessions' ? bad : (from as any).call(db, name));
    try {
      const f: any = await CO.dashboardFor(c);
      assertEquals([f.asks, f.asks_failed, f.success, f.kpis.total], [null, [U(953)], true, 2]);
    } finally { (db as any).from = from; }
    // والإدارة ترى السبرنتات كلها باسمها في خريطة الجهة نفسها
    assert(JSON.stringify((await CO.adminJourney(ADMIN, { organization_id: ORG }) as any).journey_map).includes(own[0].title_ar));

    t.model_submissions.push(...[A1, B1].map((pid, i) => ({ id: U(970 + i), participant_id: pid, status: 'submitted', submitted_at: day(-9), learning_models: { key: `m${i}`, title_ar: `نموذج سري ${i}` } })));
    const detail = async (pid: string) => (await CO.participantDetail(c, { participant_id: pid, ledger: true }) as any).participant;
    const [da, dbb] = [await detail(A1), await detail(B1)];
    secret(da, 'الصفحة'); secret(dbb, 'الصفحة');
    assert(!JSON.stringify([da.ledger, dbb.ledger]).includes('نموذج سري'));
    assertEquals(strip(da), strip(dbb));

    const one = async (pid: string) => await NU.coordRemindOne(c, { participant_id: pid });
    assertEquals(await one(A1), await one(B1));
    assertEquals((await one(A1) as any).skipped, { team: 1 });
    const pv: any = await NU.coordPreview(c, { group: 'stale' });
    assertEquals([pv.count, pv.skipped], [0, { team: 2 }]);

    const own4 = t.stage_requirements.find((r) => r.program_id === id && r.stage_key === own[0].key && r.kind === 'workshop');
    if (own4) (t.workshop_sessions ||= []).push({ id: U(980), requirement_id: own4.id, cohort_id: U(953), active: true, starts_at: day(-1), ends_at: day(-1) });
    const sc: any = await SC.coordScorecard(c, {});
    secret(sc, 'صف الدفعة');
    assertEquals([sc.cohorts[0].completion, sc.cohorts[0].in_map, sc.cohorts[0].attendance ?? null], [null, true, null]);
    const ex: any = await EX.coordParticipantsExport(c, { groups: ['basic', 'status'] });
    secret(ex, 'التصدير');
    const list = ex.rows || ex.sheets?.[0]?.rows;
    assertEquals(list.length, 2);
    assertEquals(strip(list[0]), strip(list[1]));
  } finally { w.restore(); }
});
