// admin.cohort-export وcoord.cohort-export (تصور تصدير مبادرات الدفعة، المرحلة 1): الدفعة لازمة، المدير يرى الدفعة كلها والمنسق
// جهته وحدها، وكل طلب سطر cohort_export واحد في السجل بعدده ونطاقه، ولا بيانات تواصل في الرد.
import './_test_env.ts';
import { assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
const { cohortExport } = await import('./cohort-export.ts');

const C1 = '11111111-1111-1111-1111-111111111111';
function deps(log: any[]) {
  return {
    hiddenCards: async () => new Set<string>(),
    members: async (id: string) => (id === C1 ? { cohort: { id: C1, name: 'دفعة نوفمبر', organization_id: 'o1' }, ids: ['p1', 'p2'] } : null),
    load: async (ids: string[]) => ({
      people: [{ id: 'p1', full_name: 'سارة', organization_id: 'o1', organization_name: 'هيئة أ', email: 's@a.sa' }, { id: 'p2', full_name: 'أحمد', organization_id: 'o2', organization_name: 'هيئة ب' }].filter((p) => ids.includes(p.id)),
      capstones: [{ participant_id: 'p1', status: 'approved', readiness: 90, approved_at: '2026-11-20', sponsor_name: 'خالد', sponsor_email: 'k@a.sa' }, { participant_id: 'p2', status: 'approved', readiness: 80 }],
      charters: [{ participant_id: 'p1', answers: { title: 'م1', sponsor_phone: '0500' } }],
    }),
    audit: async (...a: any[]) => { log.push(a); },
  };
}

Deno.test('المدير: الدفعة كلها، وسطر cohort_export', async () => {
  const log: any[] = [];
  const r: any = await cohortExport({ kind: 'admin', actor: 'm@x.sa' }, { cohort_id: C1 }, deps(log));
  assertEquals(r.rows.map((x: any) => x.participant_id), ['p2', 'p1']);
  assertEquals(r.cohort, { id: C1, name: 'دفعة نوفمبر' });
  assertEquals(JSON.stringify(r).includes('@'), false);
  assertEquals(JSON.stringify(r).includes('0500'), false);
  assertEquals(log.length, 1);
  assertEquals(log[0].slice(0, 5), ['admin', 'm@x.sa', 'cohort_export', 'cohorts', C1]);
  assertEquals(log[0][6], { count: 2, scope: 'cohort', organization_id: null, volumes: 1, version: 'institutional', include: 'approved', approved: 2, preview: 0 });
});

Deno.test('المنسق: جهته وحدها', async () => {
  const log: any[] = [];
  const r: any = await cohortExport({ kind: 'coordinator', actor: 'c@a.sa', orgId: 'o1' }, { cohort_id: C1 }, deps(log));
  assertEquals(r.rows.map((x: any) => x.participant_id), ['p1']);
  assertEquals(log[0][0], 'coordinator');
  assertEquals(log[0][6].scope, 'organization');
  assertEquals(log[0][6].organization_id, 'o1');
});

Deno.test('منسق بلا جهة يُرفض، ودفعة مفقودة أو غير صحيحة تُرفض، ولا سجل', async () => {
  const log: any[] = [];
  await assertRejects(() => cohortExport({ kind: 'coordinator', actor: 'c@a.sa', orgId: null }, { cohort_id: C1 }, deps(log)));
  await assertRejects(() => cohortExport({ kind: 'admin', actor: 'm' }, { cohort_id: 'x' }, deps(log)));
  await assertRejects(() => cohortExport({ kind: 'admin', actor: 'm' }, { cohort_id: '22222222-2222-2222-2222-222222222222' }, deps(log)));
  assertEquals(log.length, 0);
});

// قرار المالك 2026-12-02: الجاهزية للمنسق بصلاحية المستويات وحدها، بلا شرط موافقة المشارك
Deno.test('المنسق: الجاهزية وحدها بالصلاحية بلا شرط موافقة المشارك، والدرجة لا تصله', async () => {
  const mk = (consent: string | null) => ({
    ...deps([]),
    load: async () => ({
      people: [{ id: 'p1', full_name: 'سارة', organization_id: 'o1', org_share_consented_at: consent }],
      capstones: [{ participant_id: 'p1', status: 'approved', readiness: 90, score: 4 }],
      charters: [],
    }),
  });
  const ask = async (scores: boolean, consent: string | null) =>
    ((await cohortExport({ kind: 'coordinator', actor: 'c', orgId: 'o1', scores }, { cohort_id: C1 }, mk(consent))) as any).rows[0];
  const hidden = await ask(false, '2026-11-01');
  assertEquals([hidden.readiness, hidden.score], [null, null]);
  const noConsent = await ask(true, null);
  assertEquals([noConsent.readiness, noConsent.score], [90, null]);
  const shown = await ask(true, '2026-11-01');
  assertEquals([shown.readiness, shown.score], [90, null]);
  const admin: any = await cohortExport({ kind: 'admin', actor: 'm' }, { cohort_id: C1 }, mk(null));
  assertEquals(admin.rows[0].readiness, 90);
  assertEquals(admin.rows[0].score, 4);
});

// تصور الوثائق 2026-11-29: فلتر الحالة من قائمة بيضاء، والمنسق يصدّر كل وثائق جهته بكل حالاتها بلا شرط الموافقة، والعد المسبق
function mixed(log: any[]) {
  return {
    ...deps(log),
    members: async () => ({ cohort: { id: C1, name: 'د' }, ids: ['p1', 'p2', 'p3', 'p4'] }),
    load: async () => ({
      people: [
        { id: 'p1', full_name: 'سارة', organization_id: 'o1', org_share_consented_at: null },
        { id: 'p2', full_name: 'أحمد', organization_id: 'o1', org_share_consented_at: null },
        { id: 'p3', full_name: 'بدر', organization_id: 'o1' },
        { id: 'p4', full_name: 'خالد', organization_id: 'o2' },
      ],
      capstones: [
        { participant_id: 'p1', status: 'approved', approved_at: '2026-11-20' },
        { participant_id: 'p2', status: 'draft', approved_at: '2026-11-01' },
        { participant_id: 'p4', status: 'submitted' },
      ],
      charters: [],
    }),
  };
}

Deno.test('فلتر الحالة: الافتراضي المعتمدة، وall الكل بشارة الحالة، وقيمة خارج القائمة تعود للمعتمدة', async () => {
  const log: any[] = [];
  const a: any = await cohortExport({ kind: 'admin', actor: 'm' }, { cohort_id: C1 }, mixed(log));
  assertEquals(a.rows.map((r: any) => r.participant_id), ['p1']);
  assertEquals(a.counts, { approved: 1, preview: 0, skipped: 3, merged: 0 });
  const all: any = await cohortExport({ kind: 'admin', actor: 'm' }, { cohort_id: C1, include: 'all' }, mixed(log));
  assertEquals(all.rows.map((r: any) => [r.participant_id, r.doc_status, r.approved_at]), [['p1', 'approved', '2026-11-20'], ['p2', 'preview', null], ['p4', 'preview', null]]);
  assertEquals(all.counts, { approved: 1, preview: 2, skipped: 1, merged: 0 });
  // بلا بطاقة ولا وثيقة: no_card (لم يبدأ)، لا no_doc
  assertEquals(all.skipped, [{ participant_id: 'p3', full_name: 'بدر', reason: 'no_card' }]);
  assertEquals(log[1][6].include, 'all');
  assertEquals([log[1][6].approved, log[1][6].preview], [1, 2]);
  const bad: any = await cohortExport({ kind: 'admin', actor: 'm' }, { cohort_id: C1, include: 'drafts; drop' }, mixed(log));
  assertEquals(bad.include, 'approved');
});

Deno.test('المنسق بإذن المبادرات: كل وثائق جهته بكل حالاتها دون اشتراط الموافقة، ولا شيء من جهة أخرى، ومسجل', async () => {
  const log: any[] = [];
  const r: any = await cohortExport({ kind: 'coordinator', actor: 'c', orgId: 'o1', allStates: true }, { cohort_id: C1, include: 'all' }, mixed(log));
  assertEquals(r.rows.map((x: any) => x.participant_id).sort(), ['p1', 'p2']);
  assertEquals(r.skipped.map((x: any) => x.participant_id), ['p3']);
  assertEquals(log[0][0], 'coordinator');
  assertEquals([log[0][6].scope, log[0][6].organization_id, log[0][6].include], ['organization', 'o1', 'all']);
});

// قرار المالك 2026-12-02 (coordSeesAllStates): بلا إذن «المبادرات» المعتمدة وحدها ولو طُلب الكل، كاللوحة والتحميل،
// والمستثنون بلا سبب فلا يُعرف منهم من له وثيقة لم تُعتمد (جاهزية الإطلاق 2026-12-04)
Deno.test('المنسق بلا إذن المبادرات: المعتمدة وحدها ولو طلب الكل، والمستثنون بلا سبب، والسجل بما صُدّر فعلًا', async () => {
  const log: any[] = [];
  const r: any = await cohortExport({ kind: 'coordinator', actor: 'c', orgId: 'o1' }, { cohort_id: C1, include: 'all' }, mixed(log));
  assertEquals(r.include, 'approved');
  assertEquals(r.rows.map((x: any) => [x.participant_id, x.doc_status]), [['p1', 'approved']]);
  assertEquals(r.counts, { approved: 1, preview: 0, skipped: 2, merged: 0 });
  assertEquals(r.skipped.map((x: any) => x.reason), [null, null]);
  assertEquals(log[0][6].include, 'approved');
});

// التصدير الموحد (قرار المالك 2026-11-30): الجهة بكل دفعاتها، والمنسق جهته وحدها، وسطر تدقيق بالفاعل والصيغة
const O1 = '33333333-3333-3333-3333-333333333333';
const O2 = '44444444-4444-4444-4444-444444444444';
function orgDeps(log: any[]) {
  return {
    ...deps(log),
    orgMembers: async (id: string) => (id === O1 ? { org: { id: O1, name: 'هيئة أ' }, ids: ['p1', 'p3'] } : id === O2 ? { org: { id: O2, name: 'هيئة ب' }, ids: ['p2'] } : null),
    load: async (ids: string[]) => ({
      people: [{ id: 'p1', full_name: 'سارة', organization_id: O1, email: 's@a.sa' }, { id: 'p3', full_name: 'منى', organization_id: O1 }, { id: 'p2', full_name: 'أحمد', organization_id: O2 }].filter((p) => ids.includes(p.id)),
      capstones: [{ participant_id: 'p1', status: 'approved' }, { participant_id: 'p3', status: 'submitted' }, { participant_id: 'p2', status: 'approved' }],
      charters: [],
    }),
  };
}

Deno.test('الجهة بكل دفعاتها: المدير أي جهة، وسطر تدقيق بنطاق الجهة والصيغة', async () => {
  const log: any[] = [];
  const r: any = await cohortExport({ kind: 'admin', actor: 'm@x.sa' }, { scope: 'organization', organization_id: O1, include: 'all', format: 'preview' }, orgDeps(log));
  assertEquals(r.rows.map((x: any) => x.participant_id).sort(), ['p1', 'p3']);
  assertEquals(r.organization, { id: O1, name: 'هيئة أ' });
  assertEquals(JSON.stringify(r).includes('@'), false);
  assertEquals(log.length, 1);
  assertEquals(log[0].slice(0, 5), ['admin', 'm@x.sa', 'cohort_export', 'organizations', O1]);
  assertEquals(log[0][6].scope, 'organization');
  assertEquals(log[0][6].format, 'preview');
});

Deno.test('الجهة: المنسق جهته وحدها، وطلب جهة أخرى يُرفض بلا سجل', async () => {
  const log: any[] = [];
  const r: any = await cohortExport({ kind: 'coordinator', actor: 'c@a.sa', orgId: O1 }, { scope: 'organization' }, orgDeps(log));
  assertEquals(r.rows.map((x: any) => x.participant_id), ['p1']);
  assertEquals(log[0][0], 'coordinator');
  assertEquals(log[0][4], O1);
  await assertRejects(() => cohortExport({ kind: 'coordinator', actor: 'c@a.sa', orgId: O1 }, { scope: 'organization', organization_id: O2 }, orgDeps(log)));
  await assertRejects(() => cohortExport({ kind: 'admin', actor: 'm' }, { scope: 'organization', organization_id: 'x' }, orgDeps(log)));
  assertEquals(log.length, 1);
});

Deno.test('حارس الوثيقة الواحدة: نسخة المالك وWord للمدير ذي الكتابة والمالك، والمعتمدة للمعتمدة وحدها', async () => {
  const { docExportGuard } = await import('./export-plan.js');
  assertEquals(docExportGuard({ kind: 'admin', role: 'viewer' }, {}, 'draft'), { format: null });
  assertEquals(docExportGuard({ kind: 'admin', role: 'viewer' }, { format: 'owner' }, 'approved').error, 'forbidden');
  assertEquals(docExportGuard({ kind: 'admin', role: 'viewer', owner: true }, { format: 'word' }, 'approved'), { format: 'word' });
  assertEquals(docExportGuard({ kind: 'admin', role: 'admin' }, { format: 'owner' }, 'draft'), { format: 'owner' });
  assertEquals(docExportGuard({ kind: 'coordinator', orgId: 'o1' }, { format: 'word' }, 'approved').error, 'forbidden');
  assertEquals(docExportGuard({ kind: 'coordinator', orgId: 'o1' }, { format: 'approved' }, 'submitted').error, 'not_approved');
  assertEquals(docExportGuard({ kind: 'coordinator', orgId: 'o1' }, { format: 'preview' }, 'submitted'), { format: 'preview' });
  assertEquals(docExportGuard({ kind: 'admin', role: 'admin' }, { format: 'excel' }, 'approved').error, 'bad_format');
});

// النسخة بلا علامات (طلب المالك 2026-12-09): صلاحية نسخة المالك نفسها وأهليتها
Deno.test('حارس الوثيقة الواحدة: النسخة بلا علامات للمالك والمدير ذي الكتابة وحدهما ولكل الحالات', async () => {
  const { docExportGuard } = await import('./export-plan.js');
  assertEquals(docExportGuard({ kind: 'admin', role: 'viewer' }, { format: 'bare' }, 'approved').error, 'forbidden');
  assertEquals(docExportGuard({ kind: 'coordinator', orgId: 'o1' }, { format: 'bare' }, 'approved').error, 'forbidden');
  assertEquals(docExportGuard({ kind: 'admin', role: 'viewer', owner: true }, { format: 'bare' }, 'draft'), { format: 'bare' });
  assertEquals(docExportGuard({ kind: 'admin', role: 'admin' }, { format: 'bare' }, 'submitted'), { format: 'bare' });
  assertEquals(docExportGuard({ kind: 'admin', role: 'super_admin' }, { format: 'bare' }, 'approved'), { format: 'bare' });
});

// مجتمع التصدير يطابق قائمة المبادرات (خلل «يدخل 5» والمبادرات 27، 2026-12-09): البطاقة لكل من له بطاقة ولو بلا صف capstones،
// والوثيقة لمن له صف، والمستثنون بأسبابهم، وحسابات الاختبار تُسمّى في الاستثناء
function stages(log: any[]) {
  return {
    ...deps(log),
    orgMembers: async (id: string) => (id === O1 ? { org: { id: O1, name: 'سفراء' }, ids: ['a', 'c', 'n'], tests: [{ id: 't', full_name: 'اختبار', organization_id: O1 }] } : null),
    load: async () => ({
      people: [
        { id: 'a', full_name: 'أمل', organization_id: O1 }, { id: 'c', full_name: 'بشير', organization_id: O1 }, { id: 'n', full_name: 'جود', organization_id: O1 },
      ],
      capstones: [{ participant_id: 'a', status: 'approved', approved_at: '2026-11-20' }],
      // c له بطاقة بلا صف capstones (مرحلة «البطاقة»)، وn لم يبدأ
      charters: [{ participant_id: 'a', answers: { title: 'م أ' } }, { participant_id: 'c', answers: { title: 'م ب' } }],
    }),
  };
}
const ORG = { scope: 'organization', organization_id: O1, include: 'all' };

Deno.test('البطاقة: صاحب البطاقة بلا صف capstones يدخل، ومن لم يبدأ no_card، وحساب الاختبار test', async () => {
  const log: any[] = [];
  const r: any = await cohortExport({ kind: 'admin', actor: 'm' }, { ...ORG, content: 'card' }, stages(log));
  assertEquals(r.rows.map((x: any) => [x.participant_id, x.doc_status, x.initiative]), [['a', 'approved', 'م أ'], ['c', 'preview', 'م ب']]);
  assertEquals(r.skipped.map((x: any) => [x.participant_id, x.reason]), [['n', 'no_card'], ['t', 'test']]);
  assertEquals(r.counts, { approved: 1, preview: 1, skipped: 2, merged: 0 });
  assertEquals(log[0][6].content, 'card');
});

Deno.test('الوثيقة: صاحب البطاقة بلا صف يُستثنى no_doc، والملاحق كذلك', async () => {
  for (const content of ['document', 'annexes']) {
    const r: any = await cohortExport({ kind: 'admin', actor: 'm' }, { ...ORG, content }, stages([]));
    assertEquals(r.rows.map((x: any) => x.participant_id), ['a']);
    assertEquals(r.skipped.map((x: any) => [x.participant_id, x.reason]), [['c', 'no_doc'], ['n', 'no_card'], ['t', 'test']]);
  }
  // بلا content كما كان: الوثيقة
  const legacy: any = await cohortExport({ kind: 'admin', actor: 'm' }, ORG, stages([]));
  assertEquals(legacy.rows.map((x: any) => x.participant_id), ['a']);
});

Deno.test('العد المسبق بالمحتوى والصيغة: بلا سطر cohort_export، والمعتمدة تستثني غير المعتمدة not_approved', async () => {
  const log: any[] = [];
  const card: any = await cohortExport({ kind: 'admin', actor: 'm' }, { ...ORG, content: 'card', format: 'bare', count_only: true }, stages(log));
  assertEquals(card.rows, undefined);
  assertEquals(card.counts, { approved: 1, preview: 1, skipped: 2, merged: 0 });
  const approved: any = await cohortExport({ kind: 'admin', actor: 'm' }, { ...ORG, content: 'card', format: 'approved', count_only: true }, stages(log));
  assertEquals(approved.counts, { approved: 1, preview: 0, skipped: 3, merged: 0 });
  assertEquals(approved.skipped.map((x: any) => [x.participant_id, x.reason]), [['n', 'no_card'], ['t', 'test'], ['c', 'not_approved']]);
  const doc: any = await cohortExport({ kind: 'admin', actor: 'm' }, { ...ORG, content: 'document', format: 'owner', count_only: true }, stages(log));
  assertEquals(doc.counts, { approved: 1, preview: 0, skipped: 3, merged: 0 });
  assertEquals(log.length, 0);
});

Deno.test('المنسق: حسابات الاختبار لا تُذكر له، والأسباب كما كانت بصلاحيته', async () => {
  const who = { kind: 'coordinator' as const, actor: 'c', orgId: O1, allStates: true };
  const r: any = await cohortExport(who, { scope: 'organization', include: 'all', content: 'card' }, stages([]));
  assertEquals(r.skipped.map((x: any) => [x.participant_id, x.reason]), [['n', 'no_card']]);
  const narrow: any = await cohortExport({ ...who, allStates: false }, { scope: 'organization', include: 'all', content: 'card' }, stages([]));
  assertEquals(narrow.rows.map((x: any) => x.participant_id), ['a']);
  assertEquals(narrow.skipped.map((x: any) => x.reason), [null, null]);
});

// الحارس على الحساب نفسه (coord.cohort-export): الصفوف بأسماء المشاركين، فالقائمة والتصدير شرطان قبل قراءة أي شيء
Deno.test('coordExport: قالب «تنفيذي» أو حساب بلا القائمة أو بلا التصدير يُرفض بلا قراءة ولا سجل', async () => {
  const { coordExport } = await import('./cohort-export.ts');
  const { COORD_TEMPLATES } = await import('./logic.js');
  for (const permissions of [COORD_TEMPLATES.executive, { list: false, export: true }, { list: true, export: false }]) {
    const e: any = await assertRejects(() => coordExport({ organization_id: null, email: 'c@a.sa', permissions }, { cohort_id: C1, include: 'all' }));
    assertEquals([e.status, e.code], [403, 'forbidden'], JSON.stringify(permissions));
  }
});

// فتح بوابة الجهة لا يصدّر (عيب التدقيق 2026-12-05): العد المسبق count_only يرد الأعداد والمستثنين بلا صفوف ولا شروط
// الشهادة، ولا يكتب سطر cohort_export لتصدير لم يقع. والتصدير الفعلي يكتب سطره كما كان
Deno.test('العد المسبق: بلا صفوف ولا سطر cohort_export، والتصدير يكتب سطره', async () => {
  const log: any[] = [];
  let tallied = 0;
  const d = { ...deps(log), passTallies: async () => { tallied++; return {}; } };
  const who = { kind: 'coordinator' as const, actor: 'c@a.sa', orgId: 'o1' };
  const pre: any = await cohortExport(who, { cohort_id: C1, count_only: true }, d);
  assertEquals(pre.success, true);
  assertEquals(pre.count_only, true);
  assertEquals(pre.rows, undefined);
  assertEquals(pre.counts, { approved: 1, preview: 0, skipped: 0, merged: 0 });
  assertEquals(pre.cohort, { id: C1, name: 'دفعة نوفمبر' });
  assertEquals(log.length, 0);
  assertEquals(tallied, 0);
  const full: any = await cohortExport(who, { cohort_id: C1 }, d);
  assertEquals(full.rows.length, pre.counts.approved + pre.counts.preview);
  assertEquals(log.length, 1);
  assertEquals(log[0][2], 'cohort_export');
});

// الحساب المدموج في غيره (merged_into، 2026-12-09): خارج مجتمع الجهة والدفعة، وعدد بلا أسماء في العد المسبق والتصدير
Deno.test('المدموج: عدد merged بلا اسم في الاستثناء، ولا صف له', async () => {
  const merged = (log: any[]) => {
    const d = stages(log);
    return { ...d, orgMembers: async (id: string) => ({ ...(await d.orgMembers(id))!, merged: 2 }) };
  };
  const pre: any = await cohortExport({ kind: 'admin', actor: 'm' }, { ...ORG, content: 'card', count_only: true }, merged([]));
  assertEquals(pre.counts.merged, 2);
  assertEquals(pre.skipped.some((x: any) => x.reason === 'merged'), false);
  const log: any[] = [];
  const r: any = await cohortExport({ kind: 'admin', actor: 'm' }, { ...ORG, content: 'card' }, merged(log));
  assertEquals(r.counts, { approved: 1, preview: 1, skipped: 2, merged: 2 });
  // بلا merged من المصدر: صفر
  const none: any = await cohortExport({ kind: 'admin', actor: 'm' }, { ...ORG, content: 'card', count_only: true }, stages([]));
  assertEquals(none.counts.merged, 0);
});
