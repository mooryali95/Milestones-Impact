// قرار المالك 2026-12-02: مسؤول الجهة يرى وثائق مشاركي جهته بكل حالاتها بإذن «المبادرات» الفردي، ويحمّل بصلاحية التصدير،
// وبلا وسم بإذن «تحميل بلا وسم» وحده. الخادم يفحص ذلك قبل بناء أي وثيقة
import './_test_env.ts';
import { assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const X = await import('./capstone.ts');

const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(930001), ORG = U(930002);
function world(status: string) {
  const tables: Record<string, any[]> = {
    participants: [{ id: P, full_name: 'قائد', email: 'l@example.sa', organization_id: ORG, is_demo: false, is_test: false }],
    capstones: [{ participant_id: P, status }], audit_log: [],
  };
  installFake(tables);
  return tables;
}

Deno.test('بلا إذن المبادرات: غير المعتمدة لا تُعرض للجهة، كما كانت', async () => {
  world('submitted');
  const e = await assertRejects(() => X.orgDoc(ORG, { participant_id: P }, { list: true }, { email: 'c@o.sa', template: 'program' }));
  assertEquals((e as any).code, 'not_approved');
});

Deno.test('التحميل بصلاحية التصدير، وبلا وسم بإذنه وحده', async () => {
  const t = world('approved');
  const c = { organization_id: ORG, email: 'c@o.sa', permissions: { export: false, initiatives: true } };
  assertEquals(((await assertRejects(() => X.coordDocExport(c, { participant_id: P }))) as any).code, 'export');
  const c2 = { ...c, permissions: { export: true, initiatives: true } };
  assertEquals(((await assertRejects(() => X.coordDocExport(c2, { participant_id: P, clean: true }))) as any).code, 'clean_download');
  assertEquals(t.audit_log.length, 0);
});

Deno.test('تحميل غير المعتمدة يتبع بوابة العرض: بلا إذن المبادرات، أو بلا القائمة، لا يُبنى ملف', async () => {
  const t = world('submitted');
  const c = { organization_id: ORG, email: 'c@o.sa', permissions: { export: true } };
  assertEquals(((await assertRejects(() => X.coordDocExport(c, { participant_id: P }))) as any).code, 'not_approved');
  const c2 = { ...c, permissions: { export: true, initiatives: true, list: false } };
  // بلا القائمة لا تحميل أصلًا (جاهزية الإطلاق 2026-12-04): الوثيقة باسم المشارك
  assertEquals(((await assertRejects(() => X.coordDocExport(c2, { participant_id: P }))) as any).code, 'list');
  // وعرضها كذلك: القائمة قبل الحالة، بالحارس نفسه
  assertEquals(((await assertRejects(() => X.orgDoc(ORG, { participant_id: P }, { initiatives: true, list: false }, { email: 'c@o.sa' }))) as any).code, 'list');
  assertEquals(t.audit_log.length, 0);
});

Deno.test('تحميل الوثيقة المعتمدة نفسها يُرفض لحساب بلا القائمة، ولا يُبنى ملف ولا سجل', async () => {
  const t = world('approved');
  const c = { organization_id: ORG, email: 'c@o.sa', permissions: { export: true, list: false } };
  const e: any = await assertRejects(() => X.coordDocExport(c, { participant_id: P }));
  assertEquals([e.status, e.code], [403, 'list']);
  assertEquals(t.audit_log.length, 0);
});

Deno.test('عرض الوثيقة المعتمدة نفسها يُرفض لحساب بلا القائمة كتحميلها، ولا سجل', async () => {
  const t = world('approved');
  const e: any = await assertRejects(() => X.orgDoc(ORG, { participant_id: P }, { list: false }, { email: 'c@o.sa', template: 'executive' }));
  assertEquals([e.status, e.code], [403, 'list']);
  assertEquals(t.audit_log.length, 0);
});
