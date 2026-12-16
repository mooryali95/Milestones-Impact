// المعيار مصدرًا واحدًا (الخيار أ، 2026-12-16): المحلّل الواحد effectiveRubric، وقفل المعيار بعد أول تقييم بسبب مكتوب وتدقيق
// ببصمتين، واشتراط الإطار عند الحفظ مع بقاء المحفوظ قبله، ومعاينة المحرر، وحارس يمنع قراءة المعيار من غير المحلّل
import './_test_env.ts';
import { assert, assertEquals, assertNotEquals, assertRejects, assertThrows } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const CS = await import('./capstone-settings.ts');
const A = await import('./admin.ts');
const C = await import('./capstone.js');
const PS = await import('./pass-settings.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const PR = U(970001), CO = U(970002), CO2 = U(970003), P = U(970010);
const admin = { email: 'a@example.sa', role: 'super_admin', method: 'passkey' } as any;
const viewer = { email: 'v@example.sa', role: 'viewer', method: 'passkey' } as any;
const custom = (dim: string | null = 'impact') => Array.from({ length: 4 }, (_, i) => ({ key: `k${i}`, title: `معيار ${i + 1}`, dimension: i === 0 ? dim : ['milestone', 'impact', 'leadership'][i % 3], anchors: ['أ', 'ب', 'ج', 'د'] }));

function world(o: { assessed?: Row[]; cohortRubric?: any } = {}) {
  const t: Record<string, Row[]> = {
    programs: [{ id: PR, capstone_settings: {}, final_eval: null }],
    cohorts: [
      { id: CO, name: 'أ', program_id: PR, starts_on: '2026-01-01', delivery: o.cohortRubric ? { pass: { rubric: o.cohortRubric } } : {}, updated_at: '2026-12-01T00:00:00Z' },
      { id: CO2, name: 'ب', program_id: PR, starts_on: '2027-01-01', delivery: {}, updated_at: '2026-12-01T00:00:00Z' },
    ],
    enrollments: [{ participant_id: P, cohort_id: CO, status: 'enrolled' }],
    capstone_assessments: o.assessed || [], final_evaluations: [], audit_log: [], learning_models: [], app_settings: [], capstone_ai_evals: [],
    participants: [],
  };
  installFake(t);
  return t;
}
const formal = { id: U(970100), participant_id: P, kind: 'expert', decision: 'accept' };

Deno.test('المحلّل الواحد: الأصل بلا تخصيص، والمخصص من الإعداد أو القائمة، والمعيار بلا إطار تحت «عام» ولا يُضاعف وزنه', () => {
  assertEquals(C.effectiveRubric(null), C.RUBRIC);
  assertEquals(C.effectiveRubric({ rubric: null }), C.RUBRIC);
  const def = custom(null);
  const r = C.effectiveRubric({ rubric: def });
  assertEquals(r[0].dimension, C.GENERAL_DIM);
  assertEquals(C.effectiveRubric(def).map((x: Row) => x.key), def.map((x) => x.key));
  // بمستويات: مرساة المستوى للأصل، ومستوى «عام» فارغ
  const lv = { milestone: 'beginner', impact: 'advanced', leadership: 'intermediate' };
  assertEquals(C.effectiveRubric(null, lv)[0].anchors, C.RUBRIC[0].levels.advanced);
  assertEquals(C.effectiveRubric(def, lv)[0].level, null);
  // وزن الأولوية لا يمس «عام»
  const scores = Object.fromEntries(def.map((x) => [x.key, 4]));
  assertEquals(C.rubricScore(scores, 'impact', def), 100);
  // معيار الفصل من المعيار النافذ لا من الأصل (كان levelCriteria يتجاهل تخصيص الدفعة)
  const crit = C.levelCriteria('impact', lv, custom('impact'));
  assertEquals(crit.map((x: Row) => x.key), ['k0', 'k1']);
  assertEquals(crit[0].anchors.length, 4);
  const view = C.levelsView({ levels: lv, cfg: { rubric: def }, sections: [] }, true);
  assertEquals((view.frameworks.at(-1) as Row).dimension, C.GENERAL_DIM);
  // حالة غير حية بلا معاييرها العامة المحمولة: لا يُخلط بها معيار عام من الإعداد الحالي، والمحمول في الحالة يُقرأ وحده
  assertEquals(C.levelsView({ levels: lv, cfg: { rubric: def }, sections: [] }).frameworks.length, 0);
  const carried = C.levelsView({ levels: lv, cfg: { rubric: null }, sections: [], general_criteria: [{ key: 'g', title: 'محفوظ' }] });
  assertEquals((carried.frameworks[0] as Row).criteria[0].title, 'محفوظ');
});

Deno.test('cleanRubricDef: الحفظ يشترط الإطار لكل معيار، والقراءة تُبقي المحفوظ قبله عاملًا', () => {
  assertThrows(() => C.cleanRubricDef(custom(null), { strict: true }), Error, 'اختر إطار');
  assertEquals(C.cleanRubricDef(custom(null))![0].dimension, null);
  assertEquals(C.capstoneConfig({ rubric: custom(null) }).rubric!.length, 4);
  assertEquals(C.cleanRubricDef(custom('impact'), { strict: true })![0].dimension, 'impact');
});

Deno.test('معاينة المحرر: ما يتغير لكل إطار وفصوله، وأوزان الدرجة بلا أولوية ولكل أولوية ×2، بلا حفظ', () => {
  const same = C.rubricPreview(null, null);
  assertEquals(same.changed, false);
  assertEquals(same.weights[0].rows.every((r: Row) => r.weight === 1), true);
  const p = C.rubricPreview(null, custom('impact'));
  assert(p.changed);
  const impact = p.dims.find((d: Row) => d.dimension === "impact") as Row;
  assert(impact.added.includes('معيار 1'));
  assert(impact.removed.includes('الاتساق الاستراتيجي'));
  const w = p.weights.find((x: Row) => x.priority === "impact") as Row;
  assertEquals(w.rows.filter((r: Row) => r.weight === 2).length, 2);
  assertEquals(Math.round(w.rows.reduce((s: number, r: Row) => s + r.share, 0)), 100);
});

Deno.test('حكم القفل: بلا تغيير يمر، والتغيير المقفل بلا سبب كافٍ يُرد، وبالسبب يعيد بصمتين مختلفتين', () => {
  assertEquals(PS.rubricLockCheck({ locked: true, before: null, after: null }).changed, false);
  assertThrows(() => PS.rubricLockCheck({ locked: true, before: null, after: custom(), reason: 'قصير' }), Error, 'مقفل');
  const ok = PS.rubricLockCheck({ locked: true, before: null, after: custom(), reason: 'تصحيح خطأ في المراسي' });
  assert(ok.override); assertNotEquals(ok.before, ok.after);
  assertEquals(PS.rubricLockCheck({ locked: false, before: null, after: custom() }).override, false);
});

Deno.test('حفظ معيار الدفعة: الصلاحية للكاتب، والقفل بعد أول تقييم رسمي يطلب سببًا، والتجاوز يُدقَّق ببصمتيه', async () => {
  // العارض لا يكتب (المسار نفسه في index.ts: A.writer)
  world({ assessed: [formal] });
  assertThrows(() => A.writer(viewer, CS.cohortPassSave, { cohort_id: CO, pass: { rubric: custom() } }), Error, 'للعرض فقط');
  // بلا تقييم رسمي: يُحفظ بلا سبب
  let t = world({ assessed: [{ ...formal, kind: 'ai', decision: 'suggest' }] });
  await A.writer(admin, CS.cohortPassSave, { cohort_id: CO, pass: { rubric: custom() } });
  assertEquals(t.cohorts[0].delivery.pass.rubric.length, 4);
  assert(!t.audit_log.some((x) => x.action === 'rubric.lock-override'));
  // بعد تقييم رسمي: يُرد بلا سبب، ويُقبل بسبب ويُسجَّل
  t = world({ assessed: [formal] });
  const got: any = await CS.cohortPassGet({ cohort_id: CO });
  assertEquals(got.rubric_lock.locked, true);
  await assertRejects(() => CS.cohortPassSave(admin, { cohort_id: CO, pass: { rubric: custom() } }), Error, 'مقفل');
  await assertRejects(() => CS.cohortPassSave(admin, { cohort_id: CO, pass: { rubric: custom() }, rubric_reason: 'قصير' }), Error, 'مقفل');
  assertEquals(t.cohorts[0].delivery.pass, undefined);
  await CS.cohortPassSave(admin, { cohort_id: CO, pass: { rubric: custom() }, rubric_reason: 'تصحيح مراسي المعيار بقرار اللجنة' });
  const au = t.audit_log.find((x) => x.action === 'rubric.lock-override') as Row;
  assert(au, 'التجاوز مسجَّل');
  assertNotEquals(au.before?.rubric_fingerprint ?? au.old_value?.rubric_fingerprint, au.after?.rubric_fingerprint ?? au.new_value?.rubric_fingerprint);
  // تغيير غير المعيار في الدفعة المقفلة لا يطلب سببًا
  await CS.cohortPassSave(admin, { cohort_id: CO, pass: { rubric: custom(), doc_threshold: 70 } });
  // معيار بلا إطار يُرد عند الحفظ
  world();
  await assertRejects(() => CS.cohortPassSave(admin, { cohort_id: CO, pass: { rubric: custom(null) } }), Error, 'اختر إطار');
});

Deno.test('حفظ معيار البرنامج: يُقفل إن ورثته دفعة قُيِّم فيها عضو، ولا يُقفل إن كان للدفعة المقيَّمة معيارها', async () => {
  let t = world({ assessed: [formal] });
  await assertRejects(() => CS.save(admin, { program_id: PR, settings: { rubric: custom() } }), Error, 'مقفل');
  await CS.save(admin, { program_id: PR, settings: { rubric: custom() }, rubric_reason: 'توحيد المعيار مع البرنامج' });
  assertEquals(t.programs[0].capstone_settings.rubric.length, 4);
  assert(t.audit_log.some((x) => x.action === 'rubric.lock-override'));
  t = world({ assessed: [formal], cohortRubric: custom('milestone') });
  await CS.save(admin, { program_id: PR, settings: { rubric: custom() } });
  assertEquals(t.programs[0].capstone_settings.rubric.length, 4);
});

Deno.test('المعيار المحفوظ قبل اشتراط الإطار: حفظ إعداد آخر يمر دون إجبار الإطار، وتعديل المعيار نفسه يشترطه', async () => {
  const t = world({ cohortRubric: custom(null) });
  await CS.cohortPassSave(admin, { cohort_id: CO, pass: { rubric: custom(null), doc_threshold: 65 } });
  assertEquals(t.cohorts[0].delivery.pass.doc_threshold, 65);
  assertEquals(t.cohorts[0].delivery.pass.rubric[0].dimension, null);
  const edited = custom(null); edited[1] = { ...edited[1], title: 'عنوان جديد' };
  await assertRejects(() => CS.cohortPassSave(admin, { cohort_id: CO, pass: { rubric: edited } }), Error, 'اختر إطار');
  // البرنامج كذلك
  t.programs[0].capstone_settings = { rubric: custom(null) };
  await CS.save(admin, { program_id: PR, settings: { rubric: custom(null), doc_threshold: 70 } });
  assertEquals(t.programs[0].capstone_settings.doc_threshold, 70);
  assertEquals(PS.rubricChanged(custom(null), custom(null)), false);
  assertEquals(PS.rubricChanged(null, custom()), true);
});

Deno.test('قفل البرنامج يُحسب بالدفعات غير المثبتة وحدها، والمثبتة ترث لقطة نسختها في الحال والحفظ', async () => {
  const V = U(970200);
  const t = world({ assessed: [formal] });
  t.cohorts[0].program_version_id = V;
  t.program_versions = [{ id: V, program_id: PR, number: 1, data: { capstone_settings: { rubric: custom('leadership') } } }];
  installFake(t);
  // البرنامج الحي لا تقرؤه الدفعة المثبتة: لا قفل عليه، ويُفحص قفلها عند الترقية
  assertEquals((await CS.programRubricLock(PR)).locked, false);
  const got: any = await CS.cohortPassGet({ cohort_id: CO });
  assertEquals(got.program_rubric[0].dimension, 'leadership');
  // إزالة تخصيص لا وجود له، والموروث من النسخة نفسه: لا تغيير فلا سبب
  await CS.cohortPassSave(admin, { cohort_id: CO, pass: { doc_threshold: 60 } });
  // تخصيص يطابق الموروث من النسخة لا يُعد تغييرًا (وكان يُقارن بالبرنامج الحي فيُرد)
  await CS.cohortPassSave(admin, { cohort_id: CO, pass: { rubric: custom('leadership') } });
  assert(!t.audit_log.some((x) => x.action === 'rubric.lock-override'));
  // تخصيص مختلف عن الموروث من النسخة: مقفل
  await assertRejects(() => CS.cohortPassSave(admin, { cohort_id: CO, pass: { rubric: custom('impact') } }), Error, 'مقفل');
});

Deno.test('الحفظ المرفوض بالقفل لا يكتب المهلة قبله (لا نصف طلب)', async () => {
  const t = world({ assessed: [formal] });
  t.programs[0].final_eval = null;
  await assertRejects(() => CS.save(admin, { program_id: PR, settings: { rubric: custom() }, grace_days: 9 }), Error, 'مقفل');
  assertEquals(t.programs[0].final_eval, null);
  assert(!t.audit_log.length);
});

Deno.test('قفل البرنامج في برنامج كبير: المعرّفات بدفعات محدودة، والقفل يُعرف من أي دفعة', async () => {
  const many = Array.from({ length: 400 }, (_, i) => ({ participant_id: U(980000 + i), cohort_id: CO, status: 'enrolled' }));
  const t = world({ assessed: [{ ...formal, participant_id: U(980399) }] });
  t.enrollments = many;
  installFake(t);
  assertEquals((await CS.programRubricLock(PR)).locked, true);
});

Deno.test('الترقية إلى نسخة بمعيار آخر: الآلية تُبقي الدفعة المقفلة، واليدوية تطلب سببًا وتُدقَّق، والاسترجاع يمر بالقفل', async () => {
  const PG = await import('./programs.ts');
  const V1 = U(970201), V2 = U(970202);
  const t = world({ assessed: [formal] });
  t.cohorts[0].program_version_id = V1; t.cohorts[0].status = 'running';
  t.cohorts.pop();
  t.program_versions = [
    { id: V1, program_id: PR, number: 1, label: '1', created_at: '2026-01-01T00:00:00Z', data: { stages: [], requirements: [] } },
    { id: V2, program_id: PR, number: 2, label: '2', created_at: '2026-06-01T00:00:00Z', data: { stages: [], requirements: [], capstone_settings: { rubric: custom() } } },
  ];
  installFake(t);
  const pre: any = await PG.cohortUpgrade(admin, { id: CO, version_id: V2 });
  assertEquals(pre.rubric_locked, true);
  await assertRejects(() => PG.cohortUpgrade(admin, { id: CO, version_id: V2, confirm: true, auto: true }), Error, 'مقفل');
  await assertRejects(() => PG.cohortUpgrade(admin, { id: CO, version_id: V2, confirm: true }), Error, 'مقفل');
  assertEquals(t.cohorts[0].program_version_id, V1);
  await PG.cohortUpgrade(admin, { id: CO, version_id: V2, confirm: true, rubric_reason: 'ترقية بقرار اللجنة الأكاديمية' });
  assertEquals(t.cohorts[0].program_version_id, V2);
  assert(t.audit_log.some((x) => x.action === 'rubric.lock-override'));
  // الاسترجاع إلى البرنامج الحي يمر بقفل البرنامج (دفعة غير مثبتة قُيِّم فيها عضو)
  t.cohorts[0].program_version_id = null;
  await assertRejects(() => PG.programRestore(admin, { version_id: V2 }), Error, 'مقفل');
  assertEquals(t.program_versions.length, 2);
});

Deno.test('الوثيقة المقيَّمة تُعرض بمعيارها المحفوظ في آخر تقييم رسمي لا بالمعيار بعد تجاوز القفل', async () => {
  const X = await import('./capstone.ts');
  const stored = [{ key: 'old', title: 'معيار قديم', dimension: 'impact' }];
  world({ assessed: [
    { ...formal, rubric: stored, created_at: '2026-10-01T00:00:00Z' },
    { ...formal, id: U(970101), kind: 'ai', decision: 'suggest', rubric: [{ key: 'ai' }], created_at: '2026-11-01T00:00:00Z' },
  ] });
  assertEquals(await X.assessedRubricOf(P), stored);
  world();
  assertEquals(await X.assessedRubricOf(P), null);
});

// حارس المصدر الواحد: لا يقرأ المعيار أحد من الأصل RUBRIC أو rubricFor أو rubricOf مباشرة خارج capstone.js (المحلّل)
Deno.test('حارس: قراءة المعيار من المحلّل الواحد effectiveRubric وحده', async () => {
  const root = new URL('../../../', import.meta.url);
  const dirs = ['supabase/functions/leaders-api', 'admin-app/src', 'leaders-app/src', 'shared', 'src/lib'];
  const bad: string[] = [];
  const walk = async (u: URL, rel: string) => {
    for await (const e of Deno.readDir(u)) {
      if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
      const cu = new URL(e.name + (e.isDirectory ? '/' : ''), u);
      const r = `${rel}/${e.name}`;
      if (e.isDirectory) { await walk(cu, r); continue; }
      if (!/\.(js|jsx|ts|mjs)$/.test(e.name) || /(_test\.ts|\.test\.jsx?|\.spec\.js)$/.test(e.name)) continue;
      if (r.endsWith('supabase/functions/leaders-api/capstone.js')) continue;
      const src = (await Deno.readTextFile(cu)).split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');
      if (/\brubricFor\(|\brubricOf\(/.test(src)) bad.push(`${r}: rubricFor/rubricOf`);
      if (/import\s*\{[^}]*\bRUBRIC\b[^}]*\}\s*from\s*'[^']*capstone\.js'/.test(src)) bad.push(`${r}: RUBRIC`);
    }
  };
  for (const d of dirs) await walk(new URL(`${d}/`, root), d);
  assertEquals(bad, []);
});
