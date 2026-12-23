// حماية الدفعة (المرحلة الأولى، 2026-12-23): المعالم وقواعد التقييم داخل نسخة البرنامج، و«ثبّت هذه الدفعة»، وقفل القواعد على
// دفعة بدأت. قاعدة في الذاكرة بلا شبكة، وقطع الترحيل الحقيقي يُختبر في version-rules-sql.test.js
import './_test_env.ts';
import { installFake as fakeDb } from './_fake_db.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
const { Fail } = await import('./core.ts');
const G = await import('./programs.ts');
const F = await import('./final.ts');
const R = await import('./version-rules.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const PR = U(1), C1 = U(2), P1 = U(3), M1 = U(4), M2 = U(5), R1 = U(6);
const boss = { email: 'boss@x.sa', role: 'super_admin' as const }, admin = { email: 'a@x.sa', role: 'admin' as const };
const WHY = 'خفض وزن القياس عند إغلاق المبدئي';
const mark = (id: string, o: Row = {}) => ({ id, program_id: PR, stage_key: 's1', title_ar: `معلم ${id.slice(-1)}`, description_ar: null, anchor: 'stage_end', offset_days: 0, fixed_date: null, complete: 'manual', weight: null, active: true, sort: 1, created_at: 'x', updated_at: 'x', ...o });
const weights = (w: Row) => ({ weights: { continuous: 30, milestones: 20, project: 30, post: 20, ...w } });

function world(starts = '2026-01-01', cohort: Row = {}) {
  const tables: Record<string, Row[]> = {
    programs: [{ id: PR, name: 'القادة', is_default: true, archived_at: null, final_eval: { ...weights({}), approval: 'expert', version: 3 }, capstone_settings: {} }],
    program_versions: [],
    journey_stages: [{ program_id: PR, key: 's1', title_ar: 'التدريب', sort: 1, active: true, rules: {} }],
    stage_requirements: [{ id: R1, program_id: PR, stage_key: 's1', code: 'A-ONE', title_ar: 'بند', kind: 'check', required: true, active: true, sort: 1, config: {} }],
    program_milestones: [mark(M1), mark(M2, { sort: 2, weight: 10 })],
    cohorts: [{ id: C1, name: 'دفعة', program_id: PR, program_version_id: null, status: 'running', starts_on: starts, ends_on: '2031-01-01', organization_id: null, hidden_requirements: [], schedule: {}, delivery: {}, stage_modes: {}, version_locked: false, created_at: '2026-01-01', ...cohort }],
    enrollments: [{ participant_id: P1, cohort_id: C1, status: 'active', created_at: '2026-01-01' }],
    participants: [{ id: P1, organization_id: null, is_demo: false, is_test: false, status: 'enrolled' }],
    participant_requirements: [], participant_milestones: [], cohort_experts: [], audit_log: [], final_evaluations: [],
  };
  return tables;
}
const using = (tables: Record<string, Row[]>, fn: (t: Record<string, Row[]>) => Promise<void>) => async () => {
  const f = fakeDb(tables);
  try { await fn(tables); } finally { f.restore(); }
};
const pin = async (t: Record<string, Row[]>) => {
  const p: any = await G.programPublish(boss, { id: PR, label: 'الأولى' });
  t.cohorts[0].program_version_id = p.version.id;
  return p.version;
};
const me = () => G.journeyDefinition({ id: P1 });
const code = async (fn: () => Promise<unknown>) => ((await assertRejects(fn, Fail)) as any).code;

Deno.test('النسخة تحمل المعالم الفعّالة وقواعد التقييم، بلا من يعتمد', using(world(), async (t) => {
  t.program_milestones.push(mark(U(7), { active: false }));
  t.programs[0].final_eval.committee = ['who@x.sa'];
  const v = await pin(t);
  const d = t.program_versions.find((x) => x.id === v.id)!.data;
  assertEquals(d.milestones.map((m: Row) => m.id), [M1, M2]);
  assert(!('program_id' in d.milestones[0]) && !('created_at' in d.milestones[0]));
  assertEquals([d.final_eval.weights.project, 'committee' in d.final_eval, 'approval' in d.final_eval], [30, false, false]);
}));

Deno.test('تعديل المعالم والأوزان بعد التثبيت لا يصل المشارك، ومن يعتمد يسري فورًا', using(world(), async (t) => {
  await pin(t);
  await G.milestoneSave(admin, { program_id: PR, row: { id: M2, title_ar: 'معلم 5', stage_key: 's1', anchor: 'stage_end', offset_days: 30, complete: 'manual', weight: 90 } });
  await G.milestoneSave(admin, { program_id: PR, row: { title_ar: 'جديد', stage_key: 's1', anchor: 'stage_end', complete: 'manual' } });
  // المعلم المثبّت في نسخة يُعطَّل في المسودة ولا يُحذف صفه، فيبقى إنجازه قابلًا للتسجيل
  assertEquals((await G.milestoneDelete(admin, { id: M1 }) as any).disabled, true);
  t.programs[0].final_eval = { ...t.programs[0].final_eval, ...weights({ post: 5 }), approval: 'committee_majority' };
  const j: any = await me();
  assertEquals(j.milestones.map((m: Row) => [m.id, m.offset_days, m.weight]), [[M1, 0, null], [M2, 0, 10]]);
  const ms = async (b: Row) => ((await G.milestones({ program_id: PR, ...b })) as any).milestones.filter((m: Row) => m.active !== false).map((m: Row) => m.offset_days);
  // تبويب الرحلة في ملف الدفعة يعرض معالمها هي، ومحرر البرنامج يعرض المسودة
  assertEquals([await ms({ cohort_id: C1 }), (await ms({})).includes(30)], [[0, 0], true]);
  assertEquals([j.final_eval.weights.post, j.final_eval.approval], [20, 'committee_majority']);
  assertEquals((await G.finalEvalOfCohort(t.cohorts[0])).weights.post, 20);
  assertEquals((await G.finalEvalMany([t.participants[0]]))(P1, PR).weights.post, 20);
}));

Deno.test('نسخة أقدم بلا الحقلين تقرأ البرنامج الحي كما كانت، وتقييم برنامج سابق يُقرأ منه', using(world(), async (t) => {
  await pin(t);
  const d = t.program_versions[0].data; delete d.milestones; delete d.final_eval;
  t.programs[0].final_eval = weights({ post: 5 });
  t.program_milestones[1].offset_days = 30;
  const j: any = await me();
  assertEquals([j.final_eval.weights.post, j.milestones[1].offset_days], [5, 30]);
  t.programs.push({ id: U(20), name: 'سابق', final_eval: weights({ post: 44 }) });
  assertEquals((await G.finalEvalOfCohort(t.cohorts[0], U(20))).weights.post, 44);
}));

Deno.test('دفعة بدأت: تغيّر معلم أو وزن يبقيها على نسختها، والاسم وحده يصل تلقائيًا', using(world(), async (t) => {
  await pin(t);
  t.program_milestones[0].title_ar = 'اسم أوضح';
  const p1: any = await G.programPublish(admin, { id: PR });
  assertEquals([p1.upgraded, p1.held], [['دفعة'], []]);
  t.program_milestones[0].offset_days = 7;
  const pre: any = await G.programPublishPreview({ id: PR });
  assertEquals([pre.cohorts[0].upgrades, pre.cohorts[0].reason.includes('معالمها')], [false, true]);
  const p2: any = await G.programPublish(admin, { id: PR });
  assertEquals([p2.upgraded.length, p2.held.length], [0, 1]);
  // والمراجعة من ملفها تسمّي المعلم، ثم تنتقل بتأكيد المدير
  const view: any = await G.cohortUpgrade(admin, { id: C1 });
  assertEquals([view.diff.milestones.changed.map((x: Row) => x.title), view.marks_move, view.rules_locked], [['اسم أوضح (موعده من «نهاية مرحلة» إلى «نهاية مرحلة وبعدها 7 أيام»)'], true, undefined]);
  await G.cohortUpgrade(admin, { id: C1, confirm: true });
  assertEquals((await me() as any).milestones[0].offset_days, 7);
}));

Deno.test('قواعد التقييم على دفعة بدأت: المدير الأعلى وسبب مكتوب، ويُسجَّل ما تغيّر', using(world(), async (t) => {
  await pin(t);
  // المسودة تُحفظ لأي مدير: لا تصل أحدًا، ويقولها الرد
  const saved: any = await F.config(admin as any, { program_id: PR, config: { ...t.programs[0].final_eval, ...weights({ post: 5 }) } });
  assertEquals([saved.draft, (await me() as any).final_eval.weights.post], [true, 20]);
  const p: any = await G.programPublish(boss, { id: PR });
  assertEquals([p.upgraded.length, p.held[0].reason.includes('قواعد التقييم')], [0, true]);
  assertEquals(await code(() => G.cohortUpgrade(admin, { id: C1, confirm: true, rules_reason: WHY })), 'cohort_running');
  assertEquals(await code(() => G.cohortUpgrade(boss, { id: C1, confirm: true, rules_reason: 'قصير' })), 'rules_locked');
  await G.cohortUpgrade(boss, { id: C1, confirm: true, rules_reason: WHY });
  assertEquals((await me() as any).final_eval.weights.post, 5);
  const log = t.audit_log.filter((x) => x.action === 'cohort.upgrade').at(-1)!;
  assertEquals([log.after.rules_reason, log.after.rules], [WHY, ['وزن «القياس النهائي» من 20 إلى 5']]);
}));

Deno.test('مدة مرحلة تتغير تحرّك مواعيد معالمها: دفعة بدأت تبقى على نسختها، ومدتها المكتوبة في الدفعة لا تتأثر', using(world(), async (t) => {
  t.journey_stages[0].duration_days = 30;
  t.journey_stages.push({ program_id: PR, key: 's2', title_ar: 'التطبيق', sort: 2, active: true, rules: {}, duration_days: 30 });
  t.stage_requirements.push({ ...t.stage_requirements[0], id: U(8), stage_key: 's2', code: 'A-TWO' });
  await pin(t);
  t.journey_stages[0].duration_days = 10;
  const p: any = await G.programPublish(admin, { id: PR });
  assertEquals([p.upgraded, p.held[0]?.reason.includes('مواعيدها')], [[], true]);
  assertEquals((await G.cohortUpgrade(admin, { id: C1 }) as any).marks_move, true);
}));

Deno.test('حد وثيقة المبادرة قاعدة اجتياز: يُعرض ويُقفل على دفعة بدأت، وحد خاص بالدفعة لا يتأثر', using(world(), async (t) => {
  await pin(t);
  t.programs[0].capstone_settings = { doc_threshold: 85 };
  const p: any = await G.programPublish(boss, { id: PR });
  assertEquals([p.upgraded.length, p.held[0].reason.includes('قواعد التقييم')], [0, true]);
  const v: any = await G.cohortUpgrade(boss, { id: C1 });
  assertEquals([v.rules_locked, v.diff.rules.length, v.diff.rules[0].endsWith('إلى 85')], [true, 1, true]);
  assertEquals(await code(() => G.cohortUpgrade(admin, { id: C1, confirm: true, rules_reason: WHY })), 'cohort_running');
  // وإعداد اجتياز الدفعة يعرض ما ترثه من نسختها لا من المسودة
  const S = await import('./capstone-settings.ts');
  assert((await S.cohortPassGet({ cohort_id: C1 }) as any).program_threshold !== 85);
  await G.cohortUpgrade(boss, { id: C1, confirm: true, rules_reason: WHY });
  assertEquals((await S.cohortPassGet({ cohort_id: C1 }) as any).program_threshold, 85);
}));

Deno.test('الترقية إلى نسخة لا تحمل القواعد لا تفلت من القفل، والتلقائي يعيد فحص التثبيت لحظة الكتابة', using(world(), async (t) => {
  await pin(t);
  t.program_versions.push({ id: U(90), program_id: PR, number: 9, label: 'قديمة', data: { stages: t.program_versions[0].data.stages, requirements: t.program_versions[0].data.requirements } });
  t.programs[0].final_eval = { ...t.programs[0].final_eval, ...weights({ post: 5 }) };
  assertEquals((await G.cohortUpgrade(boss, { id: C1, version_id: U(90) }) as any).rules_locked, true);
  assertEquals(await code(() => G.cohortUpgrade(admin, { id: C1, version_id: U(90), confirm: true })), 'cohort_running');
  t.programs[0].final_eval = { ...t.programs[0].final_eval, ...weights({}) };
  t.cohorts[0].version_locked = true;
  assertEquals(await code(() => G.cohortUpgrade(admin, { id: C1, version_id: U(90), confirm: true, auto: true })), 'held');
}));

Deno.test('دفعة لم تبدأ تنتقل وحدها ولو تغيّرت المعالم والأوزان', using(world('2030-01-06'), async (t) => {
  await pin(t);
  t.program_milestones[0].offset_days = 7;
  t.programs[0].final_eval = weights({ post: 5 });
  const p: any = await G.programPublish(admin, { id: PR });
  assertEquals([p.upgraded, p.held], [['دفعة'], []]);
}));

Deno.test('قفل الإعداد باقٍ لما يصل دفعة جارية فورًا: من يعتمد، ودفعة تقرأ البرنامج الحي', using(world(), async (t) => {
  await pin(t);
  const cfg = t.programs[0].final_eval;
  assertEquals(await code(() => F.config(admin as any, { program_id: PR, config: { ...cfg, committee_size: 5 } })), 'cohort_running');
  delete t.program_versions[0].data.final_eval;
  assertEquals(await code(() => F.config(admin as any, { program_id: PR, config: { ...cfg, ...weights({ post: 5 }) } })), 'cohort_running');
  await F.config(boss as any, { program_id: PR, config: { ...cfg, ...weights({ post: 5 }) }, reason: WHY });
  assertEquals(t.programs[0].final_eval.weights.post, 5);
}));

Deno.test('«ثبّت هذه الدفعة»: النشر الآمن لا ينقلها، والترقية من ملفها باقية، وإلغاؤه يعيد التحديث التلقائي', using(world('2030-01-06'), async (t) => {
  const first = await pin(t);
  await G.cohortSave(admin, { id: C1, version_locked: true });
  t.stage_requirements[0].title_ar = 'بند أوضح';
  const p: any = await G.programPublish(admin, { id: PR });
  assertEquals([p.upgraded, p.held.length, t.cohorts[0].program_version_id], [[], 1, first.id]);
  assert(p.held[0].reason.includes('ثبّتها'));
  await G.cohortUpgrade(admin, { id: C1, confirm: true });
  assertEquals([t.cohorts[0].program_version_id, t.cohorts[0].version_locked], [p.version.id, true]);
  await G.cohortSave(admin, { id: C1, version_locked: false });
  t.stage_requirements[0].title_ar = 'بند أوضح جدًا';
  assertEquals((await G.programPublish(admin, { id: PR }) as any).upgraded, ['دفعة']);
}));

Deno.test('قبل الترحيل: التثبيت يرد برسالة ولا يكتب شيئًا', using(world(), async (t) => {
  await pin(t);
  delete t.cohorts[0].version_locked;
  assertEquals(await code(() => G.cohortSave(admin, { id: C1, version_locked: true })), 'not_migrated');
  assert(!('version_locked' in t.cohorts[0]));
}));

Deno.test('الاسترجاع يعيد المعالم والأوزان إلى المسودة ويعطّل ما زاد، ولا يمس الدفعة', using(world(), async (t) => {
  const v = await pin(t);
  t.program_milestones[1].weight = 77;
  t.program_milestones.push(mark(U(9), { sort: 3 }));
  t.programs[0].final_eval = { ...weights({ post: 5 }), approval: 'committee_majority', version: 9 };
  await G.programRestore(boss, { version_id: v.id });
  assertEquals(t.program_milestones.map((m) => [m.id, m.weight, m.active]), [[M1, null, true], [M2, 10, true], [U(9), null, false]]);
  const fe = t.programs[0].final_eval;
  assertEquals([fe.weights.post, fe.approval, fe.version], [20, 'committee_majority', 10]);
  assertEquals(t.cohorts[0].program_version_id, v.id);
}));

Deno.test('برنامج جديد من نسخة محفوظة: معالمه وأوزانه كما جُمّدت لا كما صارت في المسودة', using(world(), async (t) => {
  const v = await pin(t);
  t.program_milestones[1].weight = 77;
  t.programs[0].final_eval = weights({ post: 5 });
  const r: any = await G.programSave(admin, { name: 'من نسخة', from_version: v.id });
  assertEquals(t.program_milestones.filter((m) => m.program_id === r.program.id).map((m) => m.weight), [null, 10]);
  assertEquals(t.programs.find((x) => x.id === r.program.id)!.final_eval.weights.post, 20);
}));

Deno.test('الفرق يُقرأ باسم ما تغيّر، ومن يعتمد ليس فرقًا، وحكم المسودة يشمل المعالم والقواعد', () => {
  assertEquals(R.rulesDiff(weights({}), { ...weights({}), approval: 'committee_majority', version: 8 }), []);
  assertEquals(R.rulesDiff({}, { thresholds: { pass: 75 } }), ['حد «اجتاز» من 70 إلى 75']);
  assertEquals(R.milestonesDiff({ stages: [] }, { milestones: [] }), null);
  const m = { id: 'a', title_ar: 'الختام', anchor: 'date', fixed_date: '2027-01-05', weight: null }, moved = { ...m, fixed_date: '2027-02-01', weight: 20 };
  assertEquals(R.milestonesDiff({ milestones: [m] }, { milestones: [moved] })!.changed[0].title, 'الختام (موعده من «2027-01-05» إلى «2027-02-01»، وزنه من التلقائي إلى 20)');
  assertEquals([R.diffTouched({ added: [], removed: [], changed: [], stages: {}, milestones: { added: [], removed: [], changed: [{}] } }), R.diffTouched({ stages: {}, rules: [] })], [true, false]);
});

Deno.test('التقييم الختامي وشروط الشهادة يُحسبان بأوزان نسخة الدفعة، لا بأوزان المسودة', using(world(), async (t) => {
  await pin(t);
  t.programs[0].final_eval = { ...weights({ post: 5, continuous: 45 }), thresholds: { pass: 95 }, approval: 'committee_majority', version: 9 };
  const f: any = await F.get({ participant_id: P1 }, { email: 'x@x.sa' });
  const w = Object.fromEntries((f.live.components || []).map((c: Row) => [c.key, c.weight]));
  assertEquals([w.post, w.continuous], [20, 30]);
  const { mePayload } = await import('./participant.ts');
  const me: any = await mePayload(t.participants[0], 'admin');
  assertEquals([me.final_policy.weights.post, me.final_policy.thresholds.pass], [20, 70]);
}));
