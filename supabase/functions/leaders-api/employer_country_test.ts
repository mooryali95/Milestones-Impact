// جهة العمل الفعلية والدولة (الترحيل 20261130300000، H4/H5/R6): تعديل الإدارة يكتبهما ولا يمسهما غيرهما،
// والدولة رمز ISO وحده، وتقرير «بيانات الجهة الناقصة» يسمّي من ينقصه أحدهما من المحسوبين
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const P = await import('./participant.ts');
const A = await import('./admin.ts');

const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ORG = U(880001);
const ADMIN = { email: 'a@example.sa', role: 'admin' as const, method: 'passkey' };
const base = { full_name: 'سارة أحمد', phone: null, organization_id: ORG, organization_name: 'سفراء', status: 'registered', is_demo: false, is_test: false, created_at: '2026-11-01T00:00:00Z' };
const linked = { ...base, id: U(880100), email: 'linked@example.sa', employer_name: null, country: null };
const done = { ...base, id: U(880101), email: 'done@example.sa', employer_name: 'جمعية السعادة', country: 'SA' };
const free = { ...base, id: U(880102), email: 'free@example.sa', organization_id: null, organization_name: 'شركة أ', employer_name: null, country: 'AE' };
const tester = { ...base, id: U(880103), email: 'test@example.sa', is_test: true, employer_name: null, country: null };

function world() {
  return installFake({
    participants: [structuredClone(linked), structuredClone(done), structuredClone(free), structuredClone(tester)],
    organizations: [{ id: ORG, name: 'سفراء', status: 'active' }], audit_log: [],
  });
}
const status = async (fn: () => Promise<unknown>) => { try { await fn(); return null; } catch (e: any) { return { status: e.status, code: e.code, message: e.message }; } };

Deno.test('تعديل الإدارة: جهة العمل والدولة تُكتبان بتدقيق، واسم الجهة الراعية لا يتغير', async () => {
  const w = world();
  try {
    const r: any = await A.participantSave(ADMIN as any, { participant_id: linked.id, fields: { employer_name: '  جمعية السعادة للتربية والتنمية ', country: 'sa' } });
    assertEquals(r.changed.sort(), ['country', 'employer_name']);
    const row: any = w.tables.participants.find((p: any) => p.id === linked.id);
    assertEquals([row.employer_name, row.country, row.organization_name], ['جمعية السعادة للتربية والتنمية', 'SA', 'سفراء']);
    assert(w.tables.audit_log.some((a: any) => a.action === 'participant.edit' && a.after?.country === 'SA'));
  } finally { w.restore(); }
});

Deno.test('الدولة خارج ISO تُرفض برسالة ولا تُحفظ (الإدارة والمشارك)', async () => {
  const w = world();
  try {
    const a = await status(() => A.participantSave(ADMIN as any, { participant_id: linked.id, fields: { country: 'UK' } }));
    assertEquals([a?.status, a?.code], [400, 'country']);
    const p = await status(() => P.profileSave(structuredClone(linked), { fields: { country: 'السعودية' } }));
    assertEquals([p?.status, p?.code], [400, 'country']);
    assertEquals((w.tables.participants.find((x: any) => x.id === linked.id) as any).country, null);
  } finally { w.restore(); }
});

Deno.test('تقرير بيانات الجهة الناقصة: المرتبط بلا جهة عمل ناقص، وغير المرتبط جهته ما كتب، وحساب الاختبار خارجه', async () => {
  const w = world();
  try {
    const r: any = await A.employerGapsReport({});
    const by = Object.fromEntries(r.rows.map((x: any) => [x.id, x.gaps]));
    assertEquals(by[linked.id], ['employer', 'country']);
    assertEquals(by[done.id], undefined);
    assertEquals(by[free.id], undefined);
    assertEquals(by[tester.id], undefined);
    assertEquals([r.missing, r.missing_employer, r.missing_country], [1, 1, 1]);
  } finally { w.restore(); }
});
