// التنزيل على أجزاء (تصور صفحة مشرف الجهة، المرحلة 1، قرار المالك 2026-12-12): المعاينة فوق الحد تعيد المعرّفات بترتيب الملف،
// وكل جزء يُحصر بالجهة ويُسجَّل برقمه
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
const { coordParticipantsExport } = await import('./participants-export.ts');
const { PEXPORT_STATUS_MAX } = await import('./participants-export.js');

const ORG = '55555555-5555-4555-8555-555555555555';
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const people = Array.from({ length: PEXPORT_STATUS_MAX + 2 }, (_, i) => ({ id: U(i + 1), full_name: `مشارك ${String(i).padStart(4, '0')}`, organization_id: ORG, status: 'active' }));
const deps = (log: any[]) => ({
  orgVis: async () => ({ coord_initiatives: true }),
  members: async () => null,
  people: async ({ ids }: any) => (ids ? people.filter((p) => ids.includes(p.id)) : people),
  load: async () => ({}),
  audit: async (...a: any[]) => { log.push(a); },
});
const coord = { email: 'c@org.sa', organization_id: ORG, permissions: { list: true, export: true, initiatives: true } };

Deno.test('المعاينة فوق الحد تعيد المعرّفات بترتيب الملف، ودونه لا تعيدها، ولا تسجيل للمعاينة', async () => {
  const log: any[] = [];
  const over: any = await coordParticipantsExport(coord, { groups: ['identity', 'status'], preview: true }, deps(log));
  assertEquals([over.preview, over.over, over.count], [true, true, people.length]);
  assertEquals(over.ids.length, people.length);
  assertEquals(over.ids[0], U(1));
  const small: any = await coordParticipantsExport(coord, { groups: ['identity'], preview: true }, deps(log));
  assertEquals(small.over, false);
  assertEquals(small.ids, undefined);
  assertEquals(log, []);
});

Deno.test('الجزء يضيّق نطاق الجهة ولا يوسّعه ويُسجَّل بهدف الجهة ورقمه، والرقم غير الصالح لا يُسجَّل', async () => {
  const log: any[] = [];
  const ids = [U(1), U(2), U(999999)];
  const r: any = await coordParticipantsExport(coord, { groups: ['identity', 'status'], chunk_ids: ids, part: '2/3' }, deps(log));
  assertEquals(r.rows.length, 2);
  assertEquals(log[0][6].part, '2/3');
  assertEquals(log[0][6].rows, 2);
  assertEquals([log[0][3], log[0][4]], ['organizations', ORG]);
  await coordParticipantsExport(coord, { groups: ['identity'], chunk_ids: ids, part: 'x; drop' }, deps(log));
  assert(!('part' in log[1][6]));
});

Deno.test('الجزء لا يُخرج من نطاق الدفعة: المعرّف من خارجها يُسقط والهدف الدفعة نفسها', async () => {
  const log: any[] = [];
  const C = '66666666-6666-4666-8666-666666666666';
  const d = { ...deps(log), members: async (id: string) => (id === C ? { cohort: { id: C, organization_id: ORG }, ids: [U(1), U(2)] } : null),
    people: async ({ ids }: any) => people.filter((p) => !ids || ids.includes(p.id)) };
  const r: any = await coordParticipantsExport(coord, { scope: 'cohort', cohort_id: C, groups: ['identity', 'status'], chunk_ids: [U(1), U(3)], part: '1/2' }, d);
  assertEquals(r.rows.length, 1);
  assertEquals([log[0][3], log[0][4]], ['cohorts', C]);
});

Deno.test('«المعروضون على الشاشة» (only_ids) يضيّق المعاينة والتنزيل داخل الجهة ولا يوسّعه، ويُسجَّل أنه مصفّى', async () => {
  const log: any[] = [];
  const only = [U(1), U(2), '00000000-0000-4000-8000-999999999999', 'x; drop'];
  const pv: any = await coordParticipantsExport(coord, { groups: ['identity', 'status'], only_ids: only, preview: true }, deps(log));
  assertEquals([pv.count, pv.over, pv.ids], [2, false, undefined]);
  const scored = { ...coord, permissions: { ...coord.permissions, scores: true } };
  const r: any = await coordParticipantsExport(scored, { groups: ['identity', 'levels'], only_ids: only }, deps(log));
  assertEquals(r.rows.length, 2);
  assertEquals(log[0][6].filtered, true);
  assert(r.columns.some((c: any) => (c.label || c) === 'المسار'));
  assert(r.columns.some((c: any) => (c.label || c) === 'تاريخ التسجيل'));
  await coordParticipantsExport(coord, { groups: ['identity'] }, deps(log));
  assert(!('filtered' in log[1][6]));
});
