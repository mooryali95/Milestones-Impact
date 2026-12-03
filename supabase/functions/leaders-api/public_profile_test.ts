// «صفحة القائد» العامة (تصور صفحة القائد، اعتمده المالك 2026-11-29): الحارس الأول أن لا يخرج للزائر شيء لم يختره القائد
// ولا شيء خارج القائمة البيضاء ولو اختير؛ ثم الإتاحة بعد اعتماد الوثيقة، والإيقاف الفوري، والإيقاف الإداري، وحساب العرض.
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const PP = await import('./public-profile.ts');
const { availability, cleanFields, newSlug, publicView, PUBLIC_FIELDS, SLUG_RE } = await import('./public-profile.js');
const { Fail } = await import('./core.ts');

const P = 'p-1';
const SECRETS = ['secret@example.com', 'PHONE-SECRET-77', 'REVIEW-NOTE-X', 'SCORE-97', 'SPONSOR-MAIL@x.com', 'NUMBERS-123', 'CHAPTER-ANSWER', 'SIGNATURE-Z', 'سارة المراجِعة'];
function world(over: Record<string, any> = {}) {
  return {
    participants: [{ id: P, full_name: 'ليلى القائدة', name_en: 'Layla', email: SECRETS[0], phone: SECRETS[1], bio: 'نبذة ليلى', linkedin_url: 'https://www.linkedin.com/in/layla',
      status: 'active', is_demo: false, is_test: false, organization_id: 'o-1', org_share_consented_at: '2026-11-01T00:00:00Z', ...over.participant }],
    organizations: [{ id: 'o-1', name: 'جهة سفراء' }],
    certificates: over.certificates ?? [{ participant_id: P, status: 'valid', signature: SECRETS[7],
      snapshot: { serial: 'MI-LDR-2026-ABCDEF', name_ar: 'ليلى القائدة', program_ar: 'برنامج القادة', track_ar: 'متوسط', decision: SECRETS[3], scores: { milestone: 97 }, email: SECRETS[0] } }],
    capstones: [{ participant_id: P, status: over.capstoneStatus ?? 'approved', summary_ar: 'ملخص المبادرة', review_note: SECRETS[2],
      snapshot: { meta: { initiative: 'مبادرة الأثر', reviewer: SECRETS[8] }, chapters: { a: SECRETS[6] } } }],
    capstone_updates: [
      { participant_id: P, checkpoint: 'd90', verify_status: 'confirmed', verify_at: '2026-11-20T10:00:00Z', verify_email: SECRETS[4], benefits: { b0: { value: SECRETS[5] } }, verify_note: SECRETS[2] },
      { participant_id: P, checkpoint: 'd180', verify_status: 'pending', verify_at: null, verify_email: SECRETS[4] },
      { participant_id: P, checkpoint: null, verify_status: 'disputed', verify_at: '2026-11-21T10:00:00Z' },
    ],
    public_profiles: over.profiles ?? [],
    public_profile_checks: [], consent_events: [], audit_log: [],
  };
}
const ALL = Object.fromEntries(PUBLIC_FIELDS.map((k: string) => [k, true]));
const leaks = (o: unknown) => SECRETS.filter((s) => JSON.stringify(o).includes(s));

Deno.test('الحارس: لا يتسرب للزائر بريد ولا جوال ولا درجة ولا ملاحظة مراجعة ولا أرقام أثر ولا بريد الراعي، ولو اختيرت الحقول كلها', async () => {
  const t = world({ profiles: [{ participant_id: P, slug: 'abcdefgh12345678', enabled: true, fields: { ...ALL, email: true, phone: true, scores: true } }] });
  installFake(t);
  const r: any = await PP.get({ slug: 'abcdefgh12345678' }, { ip: '1.2.3.4' });
  assertEquals(r.found, true);
  assertEquals(leaks(r), []);
  // المفاتيح المسموحة وحدها
  const allowed = ['slug', 'name_ar', 'name_en', 'program_ar', 'track_ar', 'indexable', 'bio', 'linkedin_url', 'initiative', 'initiative_summary', 'impact', 'competencies', 'certificate_serial', 'org'];
  assertEquals(Object.keys(r.profile).filter((k) => !allowed.includes(k)), []);
  // الأثر المؤكد وحده، بتاريخه ونقطته
  assertEquals(r.profile.impact, [{ checkpoint: 'd90', confirmed_at: '2026-11-20' }]);
  assertEquals(r.profile.org, 'جهة سفراء');
  assertEquals(r.profile.indexable, false);
  // عنوان الزائر لا يُحفظ: بصمته وحدها
  assert(!JSON.stringify(t.public_profile_checks).includes('1.2.3.4'));
});

Deno.test('ما لم يختره القائد لا يخرج، والجهة باسمها بلا موافقة مشاركة (قرار المالك 2026-12-03)، و«جهة راعية» إن لم توجد', () => {
  const t = world({ participant: { org_share_consented_at: null } });
  const v: any = publicView({ profile: { slug: 's', fields: { org: true } }, participant: t.participants[0], certificate: t.certificates[0], capstone: t.capstones[0], updates: t.capstone_updates, orgName: 'جهة سفراء' });
  for (const k of ['bio', 'linkedin_url', 'initiative', 'initiative_summary', 'impact', 'competencies', 'certificate_serial']) assert(!(k in v), k);
  assertEquals(v.org, 'جهة سفراء');
  const none: any = publicView({ profile: { slug: 's', fields: { org: true } }, participant: t.participants[0], certificate: t.certificates[0], capstone: t.capstones[0], updates: t.capstone_updates, orgName: null });
  assertEquals(none.org, 'جهة راعية');
  const off: any = publicView({ profile: { slug: 's', fields: {} }, participant: t.participants[0], certificate: t.certificates[0], capstone: t.capstones[0], updates: t.capstone_updates, orgName: 'جهة سفراء' });
  assert(!('org' in off), 'لم يخترها القائد');
  assertEquals(cleanFields({ bio: 'yes', email: true, impact: true }), { impact: true });
});

Deno.test('غير متاحة بالرد نفسه: مغلقة، أو موقوفة إداريًا، أو قبل الاعتماد، أو حساب العرض، أو معرّف خاطئ', async () => {
  const cases: [string, any][] = [
    ['مغلقة', world({ profiles: [{ participant_id: P, slug: 'abcdefgh12345678', enabled: false, fields: ALL }] })],
    ['موقوفة', world({ profiles: [{ participant_id: P, slug: 'abcdefgh12345678', enabled: true, hidden_at: '2026-11-28', fields: ALL }] })],
    ['قبل الاعتماد', world({ capstoneStatus: 'submitted', profiles: [{ participant_id: P, slug: 'abcdefgh12345678', enabled: true, fields: ALL }] })],
    ['حساب العرض', world({ participant: { is_demo: true }, profiles: [{ participant_id: P, slug: 'abcdefgh12345678', enabled: true, fields: ALL }] })],
  ];
  for (const [name, t] of cases) {
    installFake(t);
    const r: any = await PP.get({ slug: 'abcdefgh12345678' }, { ip: null });
    assertEquals([r.found, r.profile], [false, undefined], name);
    assertEquals(leaks(r), [], name);
  }
  installFake(world());
  assertEquals(((await PP.get({ slug: "x' or 1=1" }, { ip: null })) as any).found, false);
});

Deno.test('قبل الترحيل: الزائر يرى «غير متاحة» ولا يُفتح شيء', async () => {
  installFake(world(), { fail: (table) => (table === 'public_profiles' ? { code: '42P01', message: 'missing' } : null) });
  assertEquals(((await PP.get({ slug: 'abcdefgh12345678' }, { ip: null })) as any).found, false);
  const s: any = await PP.state({ id: P });
  assertEquals([s.ready, s.enabled], [false, false]);
});

Deno.test('القائد: لا نشر قبل اعتماد الوثيقة، والنشر والإيقاف في سجل الموافقات والإيقاف فوري', async () => {
  installFake(world({ capstoneStatus: 'submitted' }));
  assertEquals(((await assertRejects(() => PP.set({ id: P }, { enabled: true }), Fail)) as any).code, 'capstone_pending');
  const t = world();
  installFake(t);
  const on: any = await PP.set({ id: P }, { enabled: true, fields: { bio: true, initiative: true } });
  assertEquals([on.enabled, on.status], [true, 'on']);
  assert(SLUG_RE.test(on.slug));
  assertEquals(on.preview.bio, 'نبذة ليلى');
  assertEquals(t.consent_events.map((e: any) => e.kind), ['public_on']);
  assertEquals(((await PP.get({ slug: on.slug }, { ip: null })) as any).found, true);
  const off: any = await PP.set({ id: P }, { enabled: false });
  assertEquals(off.enabled, false);
  assertEquals(t.consent_events.map((e: any) => e.kind), ['public_on', 'public_off']);
  assertEquals(((await PP.get({ slug: on.slug }, { ip: null })) as any).found, false);
});

Deno.test('الإدارة توقف بسبب مسجّل ولا تنشر، والقائد لا يعيد فتح صفحة أوقفتها', async () => {
  const t = world({ profiles: [{ participant_id: P, slug: 'abcdefgh12345678', enabled: true, fields: ALL }] });
  installFake(t);
  const a = { email: 'admin@x', role: 'admin' as const };
  await assertRejects(() => PP.adminAct(a, { participant_id: P, do: 'hide' }), Fail);
  await PP.adminAct(a, { participant_id: P, do: 'hide', reason: 'نبذة مخالفة' });
  assertEquals(((await PP.get({ slug: 'abcdefgh12345678' }, { ip: null })) as any).found, false);
  await PP.set({ id: P }, { enabled: false });
  assertEquals(((await assertRejects(() => PP.set({ id: P }, { enabled: true }), Fail)) as any).code, 'hidden');
  await assertRejects(() => PP.adminAct(a, { participant_id: P, do: 'publish' }), Fail);
  await PP.adminAct(a, { participant_id: P, do: 'unhide' });
  // إلغاء الإيقاف لا ينشر: القائد أوقفها، فتبقى مغلقة حتى يفتحها هو
  assertEquals(((await PP.get({ slug: 'abcdefgh12345678' }, { ip: null })) as any).found, false);
});

Deno.test('المعرّف عشوائي بستة عشر حرفًا، والإتاحة تُحسب من الشروط وحدها', () => {
  const a = newSlug(), b = newSlug();
  assert(SLUG_RE.test(a) && a !== b);
  assertEquals(availability({ profile: { enabled: true }, participant: { status: 'suspended' }, capstone: { status: 'approved' } }), 'missing');
  assertEquals(availability({ profile: { enabled: true }, participant: {}, capstone: { status: 'approved' } }), 'on');
  assertEquals(availability({ profile: { enabled: true }, participant: { erase_pending: true }, capstone: { status: 'approved' } }), 'missing');
});
