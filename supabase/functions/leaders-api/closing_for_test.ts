// تقرير الأثر وقصة التحول بعد التنفيذ لكل المستويات (closing_for، تصور رحلة السبرنتات 2026-12-22): الإعداد من نسخة الدفعة المجمدة
// لا من البرنامج الحي، والمستويات الثلاثة بالاتجاهين: التقديم بلا الفصلين، وقفل الحفظ حتى يُفتحا، واكتمال متطلبهما في الرحلة
// بعد تسليمهما، والتنبيه بفتحهما. والافتراض كما كان: التأسيسي وحده. بقاعدة في الذاكرة
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
// مفتاح وهمي وشبكة محاكاة طوال الملف: لا يخرج بريد حقيقي، ولا من عمل الخلفية بعد الرد
Deno.env.set('RESEND_API_KEY', 're_test');
globalThis.fetch = (() => Promise.resolve(new Response('{"id":"re_1"}', { status: 200 }))) as typeof fetch;
// بعد المفتاح: core.ts يقرؤه عند أول استيراد
const { installFake } = await import('./_fake_db.ts');
const X = await import('./capstone.ts');
const Part = await import('./participant.ts');
const Act = await import('./activities.ts');
const Pr = await import('./programs.ts');
const CS = await import('./capstone-settings.ts');
const { CHARTER_KEY, CLOSING_CHAPTERS } = await import('./capstone.js');
Deno.env.delete('RESEND_API_KEY');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(970001), PR = U(970002), V = U(970003), C = U(970004), CARD = U(970010), RAID = U(970011), IMPACT = U(970012), STORY = U(970013);
const LEVELS = ['beginner', 'intermediate', 'advanced'];
const day = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const LONG = 'نص كامل واضح يصف ما تحقق في المبادرة بجملة تامة مفهومة';

// frozen: إعداد نسخة الدفعة، وlive: البرنامج الحي (عكسه، فلا يُقرأ). ends: نهاية الدفعة أو null (لا نهاية معروفة)
function world(level: string, frozen: Row, { live = {}, ends = null as string | null, status = 'draft' } = {}) {
  const model = (id: string, key: string, title_ar: string, dimension: string, capstone_sort: number, fields: Row[]) =>
    ({ id, key, title_ar, dimension, sort: capstone_sort, min_level: 'beginner', active: true, scopes: [], capstone_sort, points: 10, icon: null, summary_ar: null, fields });
  const text = (key: string, label: string) => ({ key, label, type: 'textarea' });
  const tables: Record<string, Row[]> = {
    participants: [{ id: P, full_name: 'قائد', email: 'c1@example.sa', work_scope: 'project', is_demo: false, is_test: false, status: 'enrolled', created_at: '2026-01-01T00:00:00Z' }],
    placements: ['milestone', 'impact', 'leadership'].map((dimension, i) => ({ id: U(970020 + i), participant_id: P, dimension, level, approved_at: '2026-01-05T00:00:00Z' })),
    programs: [{ id: PR, name: 'برنامج', is_default: true, capstone_settings: live, final_eval: null }],
    program_versions: [{ id: V, program_id: PR, number: 1, data: { stages: [], requirements: [], capstone_settings: frozen } }],
    cohorts: [{ id: C, name: 'دفعة', is_default: false, organization_id: null, program_id: PR, program_version_id: V, starts_on: day(-30), ends_on: ends, status: 'running', delivery: {} }],
    enrollments: [{ id: U(970030), participant_id: P, cohort_id: C, status: 'active', created_at: '2026-01-02T00:00:00Z' }],
    learning_models: [
      model(CARD, CHARTER_KEY, 'بطاقة المبادرة', 'milestone', 10, [{ key: 'title', label: 'اسم المبادرة', type: 'text' }]),
      model(RAID, 'raid', 'سجل المخاطر', 'milestone', 100, [text('note', 'المخاطر')]),
      model(IMPACT, CLOSING_CHAPTERS[0], 'تقرير الأثر', 'impact', 160, [text('changes', 'ما الذي تغيّر؟')]),
      model(STORY, CLOSING_CHAPTERS[1], 'قصة التحول القيادي', 'leadership', 170, [text('story', 'قصتك')]),
    ],
    model_submissions: [
      { id: U(970040), participant_id: P, model_id: CARD, status: 'reviewed', answers: { title: 'مبادرة القراءة' }, submitted_at: '2026-01-10T00:00:00Z', reviewed_at: '2026-01-11T00:00:00Z', updated_at: '2026-01-10T00:00:00Z' },
      { id: U(970041), participant_id: P, model_id: RAID, status: 'submitted', answers: { note: LONG }, submitted_at: '2026-01-12T00:00:00Z', updated_at: '2026-01-12T00:00:00Z' },
    ],
    capstones: [{ id: P, participant_id: P, status, revisions: 0, readiness: 0, doc_options: {}, summary_ar: null, submitted_at: null, approved_at: status === 'approved' ? '2026-02-01T00:00:00Z' : null }],
    audit_log: [], app_settings: [], tracks: [], points_ledger: [], capstone_versions: [], capstone_assessments: [], experts: [], organizations: [], final_evaluations: [],
    cohort_groups: [], cohort_group_members: [], assessments: [], assessment_results: [], capstone_change_requests: [], capstone_updates: [], notifications: [],
  };
  installFake(tables, { embed: (t, r, all) => (t === 'model_submissions' ? { learning_models: all.learning_models.find((x) => x.id === r.model_id) || null } : null) });
  return { tables, p: tables.participants[0] as any };
}
const ALL = { closing_for: 'all' };
const write = (p: any, id: string, field: string) => Part.modelSave(p, { id, answers: { [field]: LONG }, submit: true });

Deno.test('الإعداد الساري من نسخة الدفعة المجمدة، لا من البرنامج الحي', async () => {
  assertEquals((await Pr.capstoneSettingsOf(world('advanced', ALL, { live: {} }).p)).closing_for, 'all');
  assertEquals((await Pr.capstoneSettingsOf(world('advanced', {}, { live: ALL }).p)).closing_for, 'beginner');
});

for (const level of LEVELS) for (const all of [true, false]) {
  const deferred = all || level === 'beginner';
  const tag = `${level}، ${all ? 'لكل المستويات' : 'الافتراض'}`;

  Deno.test(`التقديم بلا الفصلين (${tag}): ${deferred ? 'يمر، وهما بعد التنفيذ' : 'يُمنع ويسميهما كما كان'}`, async () => {
    const { tables, p } = world(level, all ? ALL : {}, { live: all ? {} : ALL });
    const d: any = await X.get(p);
    const closing = d.sections.filter((s: Row) => CLOSING_CHAPTERS.includes(s.key));
    assertEquals(closing.map((s: Row) => [!!s.closing, !!s.deferred, s.optional]), closing.map(() => [deferred, deferred, false]));
    // آخر الوثيقة، ولا يدخلان ما يلزم، ومستوى الفصل مستواه الحقيقي
    assertEquals(d.sections.slice(-2).map((s: Row) => s.key), [...CLOSING_CHAPTERS]);
    assertEquals(d.sections.map((s: Row) => s.level), d.sections.map(() => level));
    assertEquals(d.tasks.required.some((t: Row) => CLOSING_CHAPTERS.includes(t.section)), !deferred);
    assertEquals(d.tasks.deferred.length, deferred ? 2 : 0);
    if (deferred) {
      await X.submit(p, { attest: true });
      assertEquals(tables.capstones[0].status, 'submitted');
    } else {
      const e: any = await assertRejects(() => X.submit(p, { attest: true }));
      assert(e.message.includes('تقرير الأثر'), e.message);
      assertEquals(tables.capstones[0].status, 'draft');
    }
  });

  Deno.test(`حفظ الفصل قبل فتحه (${tag}): ${deferred ? 'مقفل' : 'متاح كما كان'}`, async () => {
    for (const ends of [null, day(60)]) {
      const { tables, p } = world(level, all ? ALL : {}, { live: all ? {} : ALL, ends });
      if (deferred) {
        const e: any = await assertRejects(() => write(p, IMPACT, 'changes'));
        assertEquals(e.code, 'chapter_locked');
        assertEquals(tables.model_submissions.length, 2);
      } else assertEquals((await write(p, IMPACT, 'changes') as any).success, true);
    }
  });

  Deno.test(`يُفتح في آخر أسبوعين (${tag})`, async () => {
    const { p } = world(level, all ? ALL : {}, { ends: day(5) });
    assertEquals((await write(p, IMPACT, 'changes') as any).success, true);
    // والوثيقة قبل تقديمها تقبل الإرسال وأحدهما فارغ
    const d: any = await X.get(p);
    assertEquals(d.sections.find((s: Row) => s.key === CLOSING_CHAPTERS[1]).deferred, undefined);
    assertEquals(d.tasks.required.length === 0, deferred);
  });

  Deno.test(`بعد الاعتماد (${tag}): ${deferred ? 'يُكتبان ويكتمل متطلبهما في الرحلة' : 'الوثيقة مقفلة كما كانت'}`, async () => {
    const { p, tables } = world(level, all ? ALL : {}, { status: 'approved' });
    const reqs = CLOSING_CHAPTERS.map((k, i) => ({ id: U(970050 + i), kind: 'model', stage_key: 'last', active: true, required: true, dimension: null, level: null, config: { model_key: k, accept: 'submitted' } }));
    const levels = Object.fromEntries(['milestone', 'impact', 'leadership'].map((x) => [x, level]));
    const done = async () => { const ev: Row = await Act.evidenceFor(p, reqs, levels, true); return reqs.map((r) => ev[r.id].done); };
    assertEquals(await done(), [false, false]);
    assertEquals((await Part.modelGet(p, { id: IMPACT }) as any).capstone.locked, !deferred);
    if (!deferred) { assertEquals(((await assertRejects(() => write(p, IMPACT, 'changes'))) as any).code, 'capstone_locked'); return; }
    await write(p, IMPACT, 'changes');
    await write(p, STORY, 'story');
    assertEquals(await done(), [true, true]);
    assertEquals(tables.capstones[0].status, 'approved');
  });

  Deno.test(`تنبيه الفتح (${tag})`, async () => {
    const { tables } = world(level, all ? ALL : {}, { ends: day(5) });
    const r = await X.closingOpenings();
    assertEquals(r, { sent: deferred ? 1 : 0, skipped: 0 });
    assertEquals(tables.audit_log.filter((a) => a.action === X.CLOSING_OPEN_ACTION).length, deferred ? 1 : 0);
  });
}

Deno.test('شاشة الإعداد: يُحفظ all وحده، والوقت المحسوب بلا الفصلين لكل المستويات', async () => {
  const { tables } = world('advanced', {}, { live: {} });
  const before: any = await CS.get({ program_id: PR });
  assertEquals(before.settings.closing_for, 'beginner');
  const after: any = await CS.save({ email: 'boss@example.sa' } as any, { program_id: PR, settings: { ...before.settings, closing_for: 'all' } });
  await X.readinessSettled();
  assertEquals(tables.programs[0].capstone_settings, ALL);
  const min = (r: any, level: string) => r.preview.find((x: Row) => x.level === level).minutes.project;
  assertEquals(min(after, 'beginner'), min(before, 'beginner'));
  for (const l of ['intermediate', 'advanced']) assert(min(after, l) < min(before, l), l);
  await CS.save({ email: 'boss@example.sa' } as any, { program_id: PR, settings: { ...after.settings, closing_for: 'beginner' } });
  await X.readinessSettled();
  assertEquals(tables.programs[0].capstone_settings, {});
});
