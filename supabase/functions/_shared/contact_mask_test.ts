// حجب التواصل عن الإدارة للقراءة فقط (قرار المالك 2026-12-01): المفاتيح المحجوبة وما يُستثنى، والعمق، وشكل الرد كما هو
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { contactForRole, isContactKey, maskContact } from './contact-mask.js';

Deno.test('مفاتيح التواصل: البريد والجوال وما ينتهي بهما، لا بريد فريق الإدارة ولا ما يبدأ بهما من غيرها', () => {
  for (const k of ['email', 'phone', 'mobile', 'whatsapp', 'emails', 'contact_email', 'manager_email', 'sponsor_email', 'to_email', 'verify_email', 'Email']) assertEquals(isContactKey(k), true, k);
  for (const k of ['admin_email', 'by_email', 'actor_email', 'user_email', 'reviewer_email', 'email_hash', 'email_verified_at', 'phone_verified', 'full_name', 'emailed_at', 'mail']) assertEquals(isContactKey(k), false, k);
});

Deno.test('الحجب بالعمق: الصفوف المضمّنة والمصفوفات، والمفتاح يبقى بقيمة فارغة، وغير الكائنات كما هي', () => {
  const at = new Date('2026-12-04T00:00:00Z');
  const v = {
    success: true,
    participant: { id: 'p1', full_name: 'سارة', email: 's@a.sa', phone: '0500', email_verified_at: '2026-11-01' },
    items: [{ id: 'e1', participants: { full_name: 'سارة', email: 's@a.sa' }, email: 's@a.sa' }],
    alternates: [{ email: 'x@a.sa', verified_at: null }],
    emails: ['a@a.sa'], history: [{ actor: 'admin@x.sa', by_email: 'admin@x.sa' }], whatsapp: 'https://wa.me/966500', missing: null, at,
  };
  const m: any = maskContact(v);
  assertEquals(m.participant, { id: 'p1', full_name: 'سارة', email: null, phone: null, email_verified_at: '2026-11-01' });
  assertEquals(m.items[0], { id: 'e1', participants: { full_name: 'سارة', email: null }, email: null });
  assertEquals(m.alternates, [{ email: null, verified_at: null }]);
  assertEquals(m.emails, []);
  assertEquals(m.history, [{ actor: 'admin@x.sa', by_email: 'admin@x.sa' }]);
  assertEquals(m.whatsapp, null);
  assertEquals(m.missing, null);
  assertEquals(m.at, at);
  assertEquals(v.participant.email, 's@a.sa');   // الأصل لا يتغير
  assertEquals(maskContact('s@a.sa'), 's@a.sa');
  assertEquals(maskContact(null), null);
});

Deno.test('بالدور: الكاتب يرى الرد نفسه، والمراقب وأي دور آخر بلا تواصل', () => {
  const v = { rows: [{ email: 's@a.sa', phone: '0500' }] };
  assertEquals(contactForRole('admin', v), v);
  assertEquals(contactForRole('super_admin', v), v);
  for (const r of ['viewer', '', undefined, 'unknown']) assertEquals(contactForRole(r, v), { rows: [{ email: null, phone: null }] });
});
