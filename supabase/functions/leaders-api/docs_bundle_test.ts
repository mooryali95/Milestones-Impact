// حزمة الوثائق من القائمة (docs-bundle.ts، تصور ZIP 2026-12-06): النطاق بالفلاتر نفسها، والمحدد محصور فيها، والسقف،
// وسطر admin.docs-bundle واحد بلا أسماء (لا سطر مع dry)، والصيغ المميزة للكاتب وحده. بقاعدة في الذاكرة
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const DB = await import('./docs-bundle.ts');
const { CHARTER_KEY } = await import('./capstone.js');
const { templateHash } = await import('./docs-bundle.js');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const O1 = U(970001), O2 = U(970002), C0 = U(970010), C1 = U(970011), E = U(970020), M = U(970030);
const DAY = 86400000;
const iso = (ms: number) => new Date(Date.now() + ms).toISOString();

// n مشارك على جهتين، ومراحل الوثيقة كلها بالتناوب: لم يبدأ، بطاقة، فصول، مقدَّمة، معادة، مقيَّمة، معتمدة. وحساب عرض لا يُعدّ
function world(n = 130) {
  const people: Row[] = [], caps: Row[] = [], subs: Row[] = [], enr: Row[] = [];
  const cycle = ['none', 'card', 'draft', 'submitted', 'returned', 'accepted', 'approved'];
  for (let i = 1; i <= n; i++) {
    const id = U(971000 + i), kind = cycle[i % cycle.length];
    people.push({ id, full_name: `قائد ${String(i).padStart(3, '0')}`, email: `p${i}@example.sa`, organization_id: i % 2 ? O1 : O2, organization_name: i % 2 ? 'جهة أ' : 'جهة ب', work_scope: 'project', is_demo: false, is_test: false, status: 'enrolled' });
    // جهة أ ملحقة بدفعتها ذات المستشار، وجهة ب في العامة بلا مستشار
    if (i % 2) enr.push({ id: U(973000 + i), participant_id: id, cohort_id: C1, status: 'active', created_at: '2026-01-02T00:00:00Z' });
    if (kind !== 'none') subs.push({ id: U(972000 + i), participant_id: id, model_id: M, answers: { title: `مبادرة ${i}` }, status: 'submitted' });
    if (!['none', 'card'].includes(kind)) {
      caps.push({ id, participant_id: id, status: kind, readiness: 50, revisions: 0, submitted_at: kind === 'draft' ? null : iso(-(i % 20) * DAY), reviewed_at: ['returned', 'accepted', 'approved'].includes(kind) ? iso(-(i % 9) * DAY) : null,
        reviewed_by: ['returned', 'accepted', 'approved'].includes(kind) ? 'adv@example.sa' : null, score: kind === 'accepted' || kind === 'approved' ? 70 : null, sponsor_status: null, doc_options: {} });
    }
  }
  people.push({ id: U(979999), full_name: 'عرض', organization_id: O1, organization_name: 'جهة أ', is_demo: true, is_test: false });
  caps.push({ id: U(979999), participant_id: U(979999), status: 'submitted', submitted_at: iso(-DAY), doc_options: {} });
  const tables: Record<string, Row[]> = {
    participants: people, capstones: caps, model_submissions: subs,
    learning_models: [{ id: M, key: CHARTER_KEY, title_ar: 'بطاقة المبادرة' }],
    cohorts: [
      { id: C0, name: 'العامة', is_default: true, organization_id: null, starts_on: '2026-01-01', ends_on: null, advisor_expert_id: null },
      { id: C1, name: 'دفعة أ', is_default: false, organization_id: O1, starts_on: '2026-01-01', ends_on: null, advisor_expert_id: E },
    ],
    experts: [{ id: E, full_name: 'منى القحطاني', email: 'mona@example.sa', status: 'active', roles: ['advisor'] }],
    enrollments: enr, cohort_group_members: [], cohort_groups: [], app_settings: [], audit_log: [], placements: [],
  };
  installFake(tables, {
    embed: (t, r, all) => (t === 'model_submissions' ? { learning_models: all.learning_models.find((x) => x.id === r.model_id) || null } : null),
  });
  return { tables, n };
}
const W = { email: 'w@example.sa', role: 'admin' as const };
const R = { email: 'r@example.sa', role: 'viewer' as const };
const lines = (t: Record<string, Row[]>) => t.audit_log.filter((x) => x.action === 'admin.docs-bundle');

Deno.test('dry: كل نتائج الفلتر بالحد الأدنى من الحقول وبلا سطر تدقيق', async () => {
  const { tables } = world(30);
  const r: any = await DB.adminDocsBundle(W, { dry: true, filters: { stage: 'approved' } });
  assert(r.rows.length > 0);
  assert(r.rows.every((x: Row) => x.status === 'approved' && x.doc_status === 'approved'));
  assertEquals(Object.keys(r.rows[0]).sort(), ['approved_at', 'cohort', 'doc_status', 'full_name', 'initiative', 'organization', 'participant_id', 'status']);
  assert(r.rows.some((x: Row) => x.cohort === 'دفعة أ'));
  assert(r.rows.every((x: Row) => /^مبادرة /.test(x.initiative)));
  assertEquals(lines(tables).length, 0);
});

Deno.test('المحدد محصور في نتائج الفلتر، وسطر تدقيق واحد بالفلاتر المنقّحة والعدد وبصمة النموذج بلا أسماء', async () => {
  const { tables } = world(30);
  const all: any = await DB.adminDocsBundle(W, { dry: true, filters: { stage: 'approved' } });
  const pick = [all.rows[0].participant_id, U(999999)];
  const r: any = await DB.adminDocsBundle(W, { ids: pick, filters: { stage: 'approved', q: 'قائد' }, template: { format: 'preview', layout: 'flat' } });
  assertEquals(r.rows.map((x: Row) => x.participant_id), [pick[0]]);
  const l = lines(tables);
  assertEquals(l.length, 1);
  assertEquals(l[0].after.count, 1);
  assertEquals(l[0].after.manual, true);
  assertEquals(l[0].after.format, 'preview');
  assertEquals(l[0].after.template, templateHash({ format: 'preview', layout: 'flat' }));
  assertEquals(l[0].after.filters.q_len, 4);
  assertEquals(JSON.stringify(l[0].after).includes('قائد'), false);
});

Deno.test('السقف: truncated والعدد الكلي', async () => {
  world(30);
  const r: any = await DB.adminDocsBundle(W, { dry: true }, 5);
  assertEquals(r.rows.length, 5);
  assertEquals(r.truncated, true);
  assert(r.total > 5);
});

Deno.test('Word ونسخة المالك للكاتب وحده: نموذج القارئ لا يُقبل، ونموذج معتمد بصيغة مميزة يُرد على القارئ', async () => {
  const { tables } = world(10);
  // بلا نموذج معتمد: ما يرسله القارئ يُهمل، فالحزمة بالافتراض
  const r: any = await DB.adminDocsBundle(R, { dry: true, template: { format: 'word', layout: 'flat' } });
  assertEquals(r.template.format, 'approved');
  assertEquals(r.template.layout, 'org');
  const ok: any = await DB.adminDocsBundle(W, { dry: true, template: { format: 'owner' } });
  assert(ok.success);
  await DB.adminDocsTemplateSave(W, { template: { format: 'word' } });
  await assertRejects(() => DB.adminDocsBundle(R, {}));
  assertEquals(lines(tables).length, 0);
});

Deno.test('الإعادة والمتابعة سطر تدقيق مثله بعلامة retry', async () => {
  const { tables } = world(30);
  const all: any = await DB.adminDocsBundle(W, { dry: true, filters: { stage: 'approved' } });
  await DB.adminDocsBundle(W, { ids: [all.rows[0].participant_id], filters: { stage: 'approved' }, retry: true });
  const l = lines(tables);
  assertEquals(l.length, 1);
  assertEquals(l[0].after.retry, true);
  assertEquals(l[0].after.count, 1);
});

Deno.test('النموذج المعتمد: يُحفظ مفاتيح وحدها بمن ومتى، وتُطبَّق الحزمة به، وطلب بإعدادات أخرى يُرد', async () => {
  const { tables } = world(10);
  assertEquals((await DB.adminDocsTemplate() as any).template, null);
  const s: any = await DB.adminDocsTemplateSave(W, { template: { format: 'preview', layout: 'flat', omit: ['Plan', 'Approval'], secret: 'x', approved_by: 'evil' } });
  assertEquals(s.template, { content: 'document', annexes: [], format: 'preview', layout: 'flat', toc: true, omit: ['Plan'] });
  const row = tables.app_settings.find((x) => x.key === 'doc_export_template')!;
  assertEquals(row.value, s.template);
  assertEquals(row.updated_by, W.email);
  const g: any = await DB.adminDocsTemplate();
  assertEquals(g.approved.by, W.email);
  assertEquals(g.hash, templateHash(s.template));
  assertEquals(tables.audit_log.filter((x) => x.action === 'admin.docs-template').length, 1);
  // بلا نموذج في الطلب (القارئ): المعتمد نفسه
  const r: any = await DB.adminDocsBundle(R, { dry: true });
  assertEquals(r.template.format, 'preview');
  // بالمعتمد نفسه: يمر، وبغيره: 409
  assert((await DB.adminDocsBundle(W, { dry: true, template: { format: 'preview', layout: 'flat', omit: ['Plan'] } }) as any).success);
  await assertRejects(() => DB.adminDocsBundle(W, { dry: true, template: { format: 'approved' } }));
});
