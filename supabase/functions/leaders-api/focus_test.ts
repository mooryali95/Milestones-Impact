// الدفعة المركزة على المبادرة (focus.js): المطابقة لغير المفعلة، وبقاء البوابات والقياس و360، وفتح الوثيقة، والنسبتان
import { assert, assertEquals, assertStrictEquals, assertThrows } from 'jsr:@std/assert@1.0.19';
import { buildJourney, journeyProgress } from './logic.js';
import { cleanFocus, focusOf, focusProgress, focusStages, focusView } from './focus.js';

const stages = [
  { key: 'profile', title_ar: 'الملف', sort: 1, rules: {} },
  { key: 'assessment', title_ar: 'القياس', sort: 2, rules: {} },
  { key: 'training', title_ar: 'التدريب', sort: 3, rules: {} },
  { key: 'labs', title_ar: 'المختبرات', sort: 4, rules: {} },
  { key: 'feedback', title_ar: '360', sort: 5, rules: {} },
  { key: 'project', title_ar: 'المبادرة', sort: 6, rules: {} },
  { key: 'post', title_ar: 'البعدي', sort: 7, rules: {} },
  { key: 'consult', title_ar: 'استشارة', sort: 8, rules: { lane: 'service' } },
];
const req = (id: string, stage_key: string, extra: any = {}) => ({ id, stage_key, sort: 1, title_ar: id, kind: 'task', code: null, ...extra });
const requirements = [
  req('r1', 'profile', { code: 'P-INFO' }), req('r2', 'assessment', { code: 'A-DONE' }),
  req('r3', 'training'), req('r4', 'labs'), req('r5', 'feedback', { code: 'T-360' }),
  req('r6', 'project', { kind: 'capstone' }), req('r7', 'post', { code: 'E-POST' }), req('r8', 'consult'),
];
const state = { profileCompleted: true, baselineSubmitted: true };
const build = (st: any[]) => buildJourney({ stages: st, requirements, progress: {}, levels: {}, state, today: new Date('2026-11-29') });

Deno.test('بلا محور: المدخل نفسه، فالدفعات غير المفعلة لا يتغير لها حرف', () => {
  assertStrictEquals(focusStages(stages, requirements, null), stages);
  assertStrictEquals(focusStages(stages, requirements, undefined), stages);
  assertEquals(JSON.stringify(build(focusStages(stages, requirements, null))), JSON.stringify(build(stages)));
  assertEquals(focusView(build(stages), null), null);
});

Deno.test('المحور يحتاج قيمة معروفة ودفعة غير المفتوحة العامة', () => {
  assertEquals(focusOf({ focus: 'initiative' }), 'initiative');
  assertEquals(focusOf({ focus: 'initiative', is_default: true }), null);
  assertEquals(focusOf({ focus: 'other' }), null);
  assertEquals(focusOf(null), null);
  assertEquals(cleanFocus(''), null);
  assertEquals(cleanFocus(true), 'initiative');
  assertThrows(() => cleanFocus('sprint'));
});

Deno.test('بلا محور الوثيقة مقفلة خلف التدريب والمختبرات', () => {
  const j = build(stages);
  assertEquals(j.find((s: any) => s.key === 'project').status, 'locked');
});

Deno.test('بالمحور: الوثيقة مفتوحة، والتدريب والمختبرات «متاح لك أيضًا» غير مقفلة، والبوابات والقياس و360 إلزامية', () => {
  const j = build(focusStages(stages, requirements, 'initiative'));
  const by = (k: string) => j.find((s: any) => s.key === k);
  assertEquals(by('training').stage_mode, 'optional');
  assertEquals(by('labs').stage_mode, 'optional');
  assert(by('training').focus_also && by('labs').focus_also);
  assert(by('training').status !== 'locked' && by('labs').status !== 'locked');
  for (const k of ['profile', 'assessment', 'feedback', 'project', 'post']) assertEquals(by(k).stage_mode, 'required', k);
  assertEquals(by('consult').lane, 'service');
  // 360 قبل الوثيقة يبقى إلزاميًا، فالوثيقة تتاح بعده: لا تقفلها المراحل الإضافية
  assertEquals(by('feedback').status, 'active');
  assertEquals(by('project').lock_reason, 'تُفتح بعد اكتمال: 360');
  // بلا 360 قبلها تُفتح الوثيقة مباشرة بعد البوابات
  const no360 = stages.filter((s) => s.key !== 'feedback');
  const j2 = buildJourney({ stages: focusStages(no360, requirements, 'initiative'), requirements, progress: {}, levels: {}, state, today: new Date('2026-11-29') });
  assertEquals(j2.find((s: any) => s.key === 'project').status, 'active');
});

Deno.test('الإلغاء يعيد كل شيء: التقدم المحفوظ لا يُمس', () => {
  const progress = { r3: { status: 'done' } };
  const on = buildJourney({ stages: focusStages(stages, requirements, 'initiative'), requirements, progress, levels: {}, state, today: new Date('2026-11-29') });
  const off = buildJourney({ stages, requirements, progress, levels: {}, state, today: new Date('2026-11-29') });
  assertEquals(on.find((s: any) => s.key === 'training').status, 'done');
  assertEquals(off.find((s: any) => s.key === 'training').status, 'done');
  // الرحلة بعد الإلغاء هي رحلة البرنامج نفسها بالتقدم نفسه
  assertEquals(off.find((s: any) => s.key === 'project').status, 'locked');
  assertEquals(off.find((s: any) => s.key === 'labs').status, 'active');
  assert(!off.some((s: any) => s.focus_also));
});

Deno.test('النسبتان المنفصلتان: الوثيقة من فصولها، والرحلة من journeyProgress', () => {
  const j = build(focusStages(stages, requirements, 'initiative')).map((s: any) => s.key === 'project'
    ? { ...s, items: s.items.map((i: any) => ({ ...i, activity: { sections: [{ saved: true }, { saved: false }, { saved: true }, { saved: false }] } })) } : s);
  const p = focusProgress(j);
  assertEquals(p.document, 50);
  // الرحلة هي journeyProgress نفسها (المصدر الواحد مع الحلقة والمنسق)
  assertEquals(p.journey, journeyProgress(j));
  const v = focusView(j, 'initiative');
  assertEquals(v?.also, ['training', 'labs']);
  // النسبة القائمة لا تتغير صيغتها
  assertEquals(typeof journeyProgress(j), 'number');
});

Deno.test('focus: journeyDefinition passes cohort.focus to def.cohort (reaches journeyFor)', async () => {
  const src = await Deno.readTextFile(new URL('./programs.ts', import.meta.url));
  const m = src.match(/cohort: cohort \? \{[\s\S]*?\} : null,/);
  if (!m || !/focus: cohort\.focus/.test(m[0])) throw new Error('def.cohort lacks focus');
});
