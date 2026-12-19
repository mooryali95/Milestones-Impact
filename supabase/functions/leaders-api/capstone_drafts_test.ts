// مسودات المشارك (تصور صفحة المبادرة، المرحلة ب، قرار المالك 2026-12-16): نص الفصل الذي لم يُرسل تراه الإدارة دائمًا،
// ولا يصل الخبير إلا بمفتاح الرؤية adv_drafts (مطفأ افتراضيًا، عامًا أو لدفعة). قاعدة في الذاكرة (installFake)، بلا شبكة
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const X = await import('./capstone.ts');
const V = await import('./advisor.ts');
const F = await import('./file.ts');
const { resetSettingsCache } = await import('./settings.ts');
const { resetFallbackCache } = await import('./fallback-advisor.ts');
const { draftHidden } = await import('./chapter-phase.js');
const { VISIBILITY_DEFAULTS } = await import('./visibility.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(981001), C = U(981010), XA = U(981020), MD = U(981030), MS = U(981031), SD = U(981040), SS = U(981041);

function world(o: { global?: boolean; cohort?: boolean; capSubmitted?: string | null } = {}) {
  const tables: Record<string, Row[]> = {
    experts: [{ id: XA, full_name: 'خبير', email: 'xa@example.test', status: 'active', roles: ['advisor'] }],
    cohorts: [{ id: C, name: 'دفعة', status: 'running', is_default: false, organization_id: null, advisor_expert_id: XA, ...(o.cohort != null ? { visibility: { adv_drafts: o.cohort } } : {}) }],
    participants: [{ id: P, full_name: 'قائد', organization_id: null, is_demo: false, is_test: false, status: 'active' }],
    enrollments: [{ participant_id: P, cohort_id: C, status: 'active', created_at: '2026-10-01T00:00:00Z' }],
    learning_models: [
      { id: MD, key: 'raid', title_ar: 'المخاطر', fields: [{ key: 'risk', label: 'الخطر', type: 'text' }], capstone_sort: 1, dimension: 'milestone', active: true, sort: 1, min_level: 'beginner' },
      { id: MS, key: 'milestone-register', title_ar: 'المعالم', fields: [{ key: 'x', label: 'س', type: 'text' }], capstone_sort: 2, dimension: 'milestone', active: true, sort: 2, min_level: 'beginner' },
    ],
    model_submissions: [
      { id: SD, participant_id: P, model_id: MD, status: 'draft', answers: { risk: 'نص لم يُرسل' }, updated_at: '2026-12-15T00:00:00Z', submitted_at: null },
      { id: SS, participant_id: P, model_id: MS, status: 'submitted', answers: { x: 'نص مُرسل' }, updated_at: '2026-12-14T00:00:00Z', submitted_at: '2026-12-14T00:00:00Z' },
    ],
    capstones: [{ participant_id: P, status: 'draft', submitted_at: o.capSubmitted ?? null }],
    app_settings: o.global != null ? [{ key: 'visibility', value: { adv_drafts: o.global }, updated_by: 'a', updated_at: '2026-12-16T00:00:00Z' }] : [],
    cohort_groups: [], cohort_group_members: [], cohort_experts: [], audit_log: [], final_evaluations: [], organizations: [],
    programs: [{ id: 'prog', is_default: true, name: 'البرنامج' }],
  };
  installFake(tables, {
    embed: (t, r, all) => (t === 'model_submissions'
      ? { participants: all.participants.find((p) => p.id === r.participant_id) || null, learning_models: all.learning_models.find((m) => m.id === r.model_id) || null }
      : null),
  });
  resetSettingsCache(); resetFallbackCache?.();
  return { tables, ex: tables.experts[0] };
}

// d كما يبنيه build: الفصل وتسليمه، والوثيقة كما يبنيها docOf
const built = (capSubmitted: string | null = null) => ({
  capstone: { status: 'draft', submitted_at: capSubmitted },
  sections: [
    { model: { key: 'raid' }, sub: { status: 'draft' } },
    { model: { key: 'milestone-register' }, sub: { status: 'submitted' } },
    { model: { key: 'cost-plan' }, sub: { status: 'draft' } },
  ],
});
const doc = () => ({
  meta: { status: 'draft' }, cost: { total: 10 },
  sections: [
    { key: 'raid', fields: [{ key: 'risk', value: 'نص لم يُرسل' }] },
    { key: 'milestone-register', fields: [{ key: 'x', value: 'نص مُرسل' }] },
    { key: 'cost-plan', fields: [{ key: 'c', value: 'تكلفة' }] },
  ],
});

Deno.test('المفتاح مطفأ افتراضيًا، والقاعدة: مسودة لم تُقدَّم وثيقتها وحدها تُحجب', () => {
  assertEquals(VISIBILITY_DEFAULTS.adv_drafts, false);
  assertEquals(draftHidden({ status: 'draft' }, null), true);
  assertEquals(draftHidden({ status: null }, { submitted_at: null }), true);
  assertEquals(draftHidden({ status: 'submitted' }, null), false);
  assertEquals(draftHidden({ status: 'returned' }, null), false);
  // فصل وصل المراجع ضمن وثيقة قُدّمت مرة لا يُحجب عنه
  assertEquals(draftHidden({ status: 'draft' }, { submitted_at: '2026-12-01T00:00:00Z' }), false);
  assertEquals(draftHidden(null, null), false);
});

Deno.test('وثيقة الخبير: بلا المفتاح لا يصل نص المسودة ولا ملخص تكلفتها، والمُرسل كما هو', async () => {
  world();
  const r: any = await X.withoutDrafts(doc(), built(), P);
  assertEquals(r.sections[0].draft_hidden, true);
  assertEquals(r.sections[0].fields[0].value, null);
  assertEquals(r.sections[1].fields[0].value, 'نص مُرسل');
  assertEquals(r.sections[1].draft_hidden, undefined);
  assertEquals(r.cost, null);
  assert(!JSON.stringify(r).includes('نص لم يُرسل'));
});

Deno.test('وثيقة الخبير: تفصيل الفحوص المقتبس من المسودة لا يصل بلا المفتاح، ويصل به', async () => {
  world();
  const withChecks = () => ({ ...doc(), checks: [{ key: 'wbs-owner', title: 'الحزم', ok: false, detail: 'حزم بلا مالك: نص لم يُرسل' }] });
  const r: any = await X.withoutDrafts(withChecks(), built(), P);
  assertEquals(r.checks, [{ key: 'wbs-owner', title: 'الحزم', ok: false, detail: null }]);
  assert(!JSON.stringify(r).includes('نص لم يُرسل'));
  world({ global: true });
  assertEquals(((await X.withoutDrafts(withChecks(), built(), P)) as any).checks[0].detail, 'حزم بلا مالك: نص لم يُرسل');
});

Deno.test('وثيقة الخبير: لا تصل نتيجة فحص يقرأ فصلًا محجوبًا (ولا فحص مجهول الفصول)، ويصل غيره بلا تفصيل', async () => {
  world();
  const checks = [
    { key: 'cost-envelope', title: 'التكلفة', ok: true, detail: null },
    { key: 'risk-owner', title: 'المخاطر', ok: false, detail: null },
    { key: 'cost-cover', title: 'تغطية', ok: false, detail: null },
    { key: 'mystery', title: 'مجهول', ok: true, detail: null },
    { key: 'sponsor', title: 'الراعي', ok: true, detail: 'x' },
  ];
  const r: any = await X.withoutDrafts({ ...doc(), checks }, built(), P);
  assertEquals(r.checks, [{ key: 'sponsor', title: 'الراعي', ok: true, detail: null }]);
  world({ global: true });
  assertEquals(((await X.withoutDrafts({ ...doc(), checks }, built(), P)) as any).checks.length, 5);
});

Deno.test('وثيقة الخبير: المفتاح العام أو استثناء الدفعة يفتحها، واستثناء الدفعة يغلقها فوق العام', async () => {
  world({ global: true });
  assertEquals(((await X.withoutDrafts(doc(), built(), P)) as any).sections[0].fields[0].value, 'نص لم يُرسل');
  world({ cohort: true });
  assertEquals(((await X.withoutDrafts(doc(), built(), P)) as any).sections[0].fields[0].value, 'نص لم يُرسل');
  world({ global: true, cohort: false });
  assertEquals(((await X.withoutDrafts(doc(), built(), P)) as any).sections[0].fields[0].value, null);
});

Deno.test('وثيقة قُدّمت مرة: لا حجب ولا قراءة للمفتاح', async () => {
  world();
  const d = doc();
  assertEquals(await X.withoutDrafts(d, built('2026-12-01T00:00:00Z'), P), d);
});

Deno.test('تسليم في «راجع» (reviewItem): المسودة بلا إجابات للخبير ما لم يُفتح المفتاح', async () => {
  const w = world();
  const off: any = await V.reviewItem(w.ex, { id: SD });
  assertEquals(off.item.answers, {});
  assertEquals(off.item.draft_hidden, true);
  assertEquals(((await V.reviewItem(w.ex, { id: SS })) as any).item.answers, { x: 'نص مُرسل' });
  const w2 = world({ global: true });
  const on: any = await V.reviewItem(w2.ex, { id: SD });
  assertEquals(on.item.answers, { risk: 'نص لم يُرسل' });
  assertEquals(on.item.draft_hidden, undefined);
});

Deno.test('قراءة نموذج من ملف المشارك (modelRead): المسودة بلا إجابات للخبير ما لم يُفتح المفتاح', async () => {
  const w = world();
  const off: any = await F.modelRead(w.ex, { participant_id: P, submission_id: SD });
  assertEquals(off.submission.answers, {});
  world({ cohort: true });
  const on: any = await F.modelRead(w.ex, { participant_id: P, submission_id: SD });
  assertEquals(on.submission.answers, { risk: 'نص لم يُرسل' });
});

Deno.test('الإدارة ترى المسودة دائمًا: وثيقة adminGet تحمل نصها وحالتها ولو المفتاح مطفأ', async () => {
  const w = world({ global: false });
  w.tables.placements = ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: P, dimension, level: 'intermediate', approved_at: '2026-10-01T00:00:00Z' }));
  const real = console.error; console.error = () => {};
  let g: any;
  try { g = await X.adminGet({ participant_id: P }, { email: 'a@example.sa', role: 'admin' } as any); } finally { console.error = real; }
  assert(JSON.stringify(g.doc).includes('نص لم يُرسل'), 'نص المسودة في وثيقة الإدارة');
  const raid = (g.sections || []).find((s: any) => s.key === 'raid');
  assertEquals(raid?.status, 'draft');
  // والخبير من الوثيقة نفسها (expertDoc): بلا نصها، ومعها المُرسل
  const e: any = await X.expertDoc(P);
  assert(!JSON.stringify(e).includes('نص لم يُرسل'), 'لا نص مسودة في وثيقة الخبير');
  assert(JSON.stringify(e).includes('نص مُرسل'));
  assertEquals(e.sections.find((s: any) => s.key === 'raid')?.draft_hidden, true);
});

Deno.test('فصل مسودة في وثيقة قُدّمت مرة: reviewItem وmodelRead يعرضان نصه كما expertDoc', async () => {
  const w = world({ capSubmitted: '2026-12-01T00:00:00Z' });
  const r: any = await V.reviewItem(w.ex, { id: SD });
  assertEquals(r.item.answers, { risk: 'نص لم يُرسل' });
  assertEquals(r.item.draft_hidden, undefined);
  const m: any = await F.modelRead(w.ex, { participant_id: P, submission_id: SD });
  assertEquals(m.submission.answers, { risk: 'نص لم يُرسل' });
});

Deno.test('بطاقة مسودة: لا تصل قيمها من meta ولا من الحقول المربوطة في فصل مُرسل', async () => {
  world();
  const d = {
    capstone: { status: 'draft', submitted_at: null },
    sections: [
      { model: { key: 'initiative-charter' }, sub: { status: 'draft', answers: { title: 'عنوان مسودة' } }, fields: [] },
      { model: { key: 'milestone-register' }, sub: { status: 'submitted', answers: { mine: 'كتبته' } },
        fields: [{ key: 'name', bind: 'initiative' }, { key: 'mine', bind: 'initiative', keep: true }, { key: 'x' }] },
    ],
  };
  const dc = {
    meta: { status: 'draft', initiative: 'عنوان مسودة', host: 'جهة', context: 'سياق', sponsor: 'راع', start: '2026-01-01', end: '2026-06-01', ref: 'R' },
    sections: [
      { key: 'initiative-charter', fields: [{ key: 'title', value: 'عنوان مسودة' }] },
      { key: 'milestone-register', fields: [{ key: 'name', value: 'عنوان مسودة' }, { key: 'mine', value: 'كتبته' }, { key: 'x', value: 'نص مُرسل' }] },
    ],
  };
  const r: any = await X.withoutDrafts(dc, d, P);
  assert(!JSON.stringify(r).includes('عنوان مسودة'));
  for (const k of ['initiative', 'host', 'context', 'sponsor', 'start', 'end']) assertEquals(r.meta[k], null, k);
  assertEquals(r.meta.ref, 'R');
  assertEquals(r.sections[1].fields.map((f: any) => f.value), [null, 'كتبته', 'نص مُرسل']);
  // بالمفتاح: كما هي
  world({ global: true });
  assertEquals(await X.withoutDrafts(dc, d, P), dc);
});

// لوحة الفجوات (م3): ما ينقص كل فصل يصل مع الوثيقة، والفصل المحجوب لا يُعلن ما ينقصه ولا أسماء حقوله
const gapsD = () => ({ ...built(), sections: built().sections.map((s, i) => ({ ...s, state: { complete: i === 1, missing: i === 1 ? [] : [`حقل ${s.model.key}`] } })) });
Deno.test('ما ينقص كل فصل: المحجوب بلا اكتمال ولا أسماء، والمُرسل بأسمائه', async () => {
  world();
  const { withChapterGaps } = await import('./capstone.js');
  const r: any = await X.withoutDrafts(withChapterGaps(doc(), gapsD()), gapsD(), P);
  assertEquals(r.sections[0].gap, { complete: null, missing: [], missing_keys: [] });
  assertEquals(r.sections[1].gap, { complete: true, missing: [], missing_keys: [] });
  assertEquals(r.sections[2].gap, { complete: null, missing: [], missing_keys: [] });
  assert(!JSON.stringify(r).includes('حقل raid'));
});
Deno.test('ما ينقص كل فصل: بالمفتاح المفتوح تصل الأسماء كما هي، ووثيقة قُدّمت لا حجب', async () => {
  world({ global: true });
  const { withChapterGaps } = await import('./capstone.js');
  const on: any = await X.withoutDrafts(withChapterGaps(doc(), gapsD()), gapsD(), P);
  assertEquals(on.sections[0].gap, { complete: false, missing: ['حقل raid'], missing_keys: [] });
  world();
  const sub = { ...gapsD(), capstone: { status: 'draft', submitted_at: '2026-12-01T00:00:00Z' } };
  const r: any = await X.withoutDrafts(withChapterGaps(doc(), sub), sub, P);
  assertEquals(r.sections[0].gap, { complete: false, missing: ['حقل raid'], missing_keys: [] });
});
Deno.test('وثيقة بلا gap (لقطة معتمدة): الحجب لا يضيف gap', async () => {
  world();
  const r: any = await X.withoutDrafts(doc(), built(), P);
  assertEquals('gap' in r.sections[0], false);
});
Deno.test('expertDoc وadminGet: المحجوب في وثيقة الخبير بلا أسماء ناقصة، والإدارة تراها، وصف الإدارة بأسماء حقوله', async () => {
  const w = world();
  w.tables.placements = ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: P, dimension, level: 'intermediate', approved_at: '2026-10-01T00:00:00Z' }));
  const real = console.error; console.error = () => {};
  let g: any, r: any;
  try { g = await X.adminGet({ participant_id: P }, { email: 'a@example.sa', role: 'admin' } as any); r = await X.expertDoc(P); } finally { console.error = real; }
  const ad = Object.fromEntries(g.doc.sections.map((s: any) => [s.key, s]));
  assertEquals(ad.raid.gap?.complete, true);
  assert(Array.isArray(ad.raid.gap?.missing));
  assert(Array.isArray((g.sections || []).find((s: any) => s.key === 'raid')?.missing_fields));
  const by = Object.fromEntries(r.sections.map((s: any) => [s.key, s]));
  assertEquals(by.raid.draft_hidden, true);
  assertEquals(by.raid.gap, { complete: null, missing: [], missing_keys: [] });
  assertEquals(by['milestone-register'].gap?.complete, true);
  assert(!JSON.stringify(r).includes('نص لم يُرسل'));
});
