// «عاين بعين…» لمنسق الجهة والمشرف العام (المرحلة 3 من مستوى الحساب التجريبي): بلا حساب ولا جلسة، والكتابة الوحيدة سطر
// تدقيق باسم المدير بالدور والقالب. المنطق الخالص في admin-app/src/preview-roles.test.js
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
const { installFake } = await import('./_fake_db.ts');
const { adminPreviewAs } = await import('./file.ts');

const PID = '00000000-0000-0000-0000-0000000000a1';
const ORG = '00000000-0000-0000-0000-0000000000b1';
const base = () => ({
  participants: [{ id: PID, full_name: 'سارة', status: 'in_program', organization_id: ORG, email: 's@x.com', is_demo: false, is_test: false, created_at: '2026-11-01T00:00:00Z' }],
  organizations: [{ id: ORG, name: 'جهة' }],
  programs: [{ id: 'program-1', is_default: true }],
});
const ADMIN = { email: 'admin@x.com' };
const onlyAudit = (writes: any[]) => writes.every((w) => w.table === 'audit_log' && w.kind === 'insert');

Deno.test('منسق بقالب تنفيذي: لا اسم، والتدقيق يسمي الدور والقالب، ولا كتابة غيره', async () => {
  const { writes } = installFake(base());
  const r: any = await adminPreviewAs(ADMIN, { participant_id: PID, as: 'coordinator', template: 'executive' });
  assertEquals(r.as, 'coordinator');
  assertEquals(r.template, 'executive');
  assertEquals(r.sees[0].visible, false);
  assert(onlyAudit(writes));
  const a = writes.find((w) => w.table === 'audit_log')!.value;
  assertEquals(a.action, 'admin.preview-as');
  assertEquals(a.after?.as ?? a.meta?.as ?? (a.details || {}).as, 'coordinator');
});

Deno.test('منسق بقالب مدير البرنامج يرى الاسم، وبلا جهة لا يراه أحد', async () => {
  installFake(base());
  const r: any = await adminPreviewAs(ADMIN, { participant_id: PID, as: 'coordinator' });
  assertEquals(r.template, 'program');
  assertEquals(r.sees[0].visible, true);
  const t = base();
  t.participants[0].organization_id = null as any;
  installFake(t);
  const n: any = await adminPreviewAs(ADMIN, { participant_id: PID, as: 'coordinator' });
  assertEquals(n.sees, []);
});

Deno.test('المشرف العام: الحساب التجريبي خارج نظرته، والمعدود يظهر بلا بنود', async () => {
  const t = base();
  t.participants[0].is_demo = true;
  const f1 = installFake(t);
  const d: any = await adminPreviewAs(ADMIN, { participant_id: PID, as: 'supervisor' });
  assertEquals(d.as, 'supervisor');
  assertEquals(d.sees, []);
  assert(onlyAudit(f1.writes));
  installFake(base());
  const r: any = await adminPreviewAs(ADMIN, { participant_id: PID, as: 'supervisor' });
  assert(r.note.includes('لا بند معلق'));
});
