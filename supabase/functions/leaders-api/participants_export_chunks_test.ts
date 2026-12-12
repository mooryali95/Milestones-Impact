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

Deno.test('الجزء يُحصر بالجهة ويُسجَّل برقمه، والرقم غير الصالح لا يُسجَّل', async () => {
  const log: any[] = [];
  const ids = [U(1), U(2), U(999999)];
  const r: any = await coordParticipantsExport(coord, { scope: 'filtered', ids, groups: ['identity', 'status'], part: '2/3' }, deps(log));
  assertEquals(r.rows.length, 2);
  assertEquals(log[0][6].part, '2/3');
  assertEquals(log[0][6].rows, 2);
  await coordParticipantsExport(coord, { scope: 'filtered', ids, groups: ['identity'], part: 'x; drop' }, deps(log));
  assert(!('part' in log[1][6]));
});
