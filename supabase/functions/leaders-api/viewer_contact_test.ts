// الإدارة للقراءة فقط لا تصلها أعمدة التواصل (قرار المالك 2026-12-01)، على الموجّه الحقيقي (index.ts) بقاعدة في الذاكرة:
// ملف المشارك وطلبات الحذف وطلبات الرعاية والمدفوعات وبريد الحساب بلا بريد ولا جوال لحساب «مراقب»، وكما هي للمدير الكاتب.
// جاهزية الإطلاق 2026-12-04: كان الحجب في القائمة وصفحة الجهة ورحلة الدفعة وحدها، فوصل التواصل من بقية نقاط القراءة
import './_test_env.ts';
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';

let handler: (req: Request) => Promise<Response> = () => Promise.reject(new Error('no handler'));
(Deno as any).serve = (h: any) => { handler = h; return { finished: Promise.resolve(), shutdown: () => Promise.resolve(), ref() {}, unref() {} }; };
const { db, publicDb } = await import('./core.ts');
await import('./index.ts');
const { resetSettingsCache } = await import('./settings.ts');

const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(970001), VIEW = U(970002), WRITE = U(970003);
const EMAIL = 'leader@example.sa', PHONE = '+966-5-0000-0001';
const sha = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))), (b) => b.toString(16).padStart(2, '0')).join('');
const TOKENS = { viewer: 'v'.repeat(40), admin: 'w'.repeat(40) };

async function world() {
  const person = { id: P, full_name: 'قائدة', email: EMAIL, phone: PHONE, status: 'enrolled', organization_id: null, organization_name: 'هيئة', is_demo: false, is_test: false };
  const later = new Date(Date.now() + 36e5).toISOString();
  const f = installFake({
    participants: [person],
    admin_users: [
      { id: VIEW, email: 'viewer@x.sa', role_id: 'viewer', is_active: true, passkey_only: false, is_owner: false },
      { id: WRITE, email: 'writer@x.sa', role_id: 'admin', is_active: true, passkey_only: false, is_owner: false },
    ],
    api_sessions: [
      { token_hash: await sha(TOKENS.viewer), kind: 'admin', subject: VIEW, meta: { method: 'passkey' }, expires_at: later },
      { token_hash: await sha(TOKENS.admin), kind: 'admin', subject: WRITE, meta: { method: 'passkey' }, expires_at: later },
    ],
    erasure_requests: [{ id: U(970010), participant_id: P, reason: null, status: 'pending', created_at: new Date().toISOString() }],
    sponsor_requests: [{ id: U(970011), participant_id: P, typed_name: 'هيئة', contact_email: 'hr@org.sa', status: 'pending', created_at: new Date().toISOString() }],
    organizations: [], participant_emails: [{ participant_id: P, email: 'alt@example.sa', verified_at: null }],
    app_settings: [], audit_log: [],
  }, {
    // تضمين PostgREST: participants(...) في الصفوف المرتبطة بالمشارك
    embed: (table, row, t) => (['erasure_requests', 'sponsor_requests'].includes(table) ? { participants: (t.participants || []).find((x) => x.id === row.participant_id) || null } : null),
  });
  const pub = (publicDb as any).from;
  (publicDb as any).from = (db as any).from;
  resetSettingsCache();
  const call = async (who: keyof typeof TOKENS, action: string, body: Record<string, unknown> = {}) => {
    const res = await handler(new Request('http://leaders.test/', {
      method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://leaders.test', 'x-forwarded-for': '203.0.113.9' },
      body: JSON.stringify({ action, token: TOKENS[who], ...body }),
    }));
    return { status: res.status, body: await res.json() };
  };
  return { ...f, call, restore: () => { f.restore(); (publicDb as any).from = pub; resetSettingsCache(); } };
}

const leaks = (v: unknown) => { const s = JSON.stringify(v); return s.includes(EMAIL) || s.includes(PHONE) || s.includes('alt@example.sa') || s.includes('hr@org.sa'); };

for (const [action, body] of [
  ['admin.erasures', {}],
  ['admin.sponsor-requests', {}],
  ['admin.participant-emails', { participant_id: P }],
] as [string, Record<string, unknown>][]) {
  Deno.test(`${action}: المراقب بلا بريد ولا جوال، والمدير الكاتب كما هو`, async () => {
    const w = await world();
    try {
      const v = await w.call('viewer', action, body);
      assertEquals(v.body.success, true, JSON.stringify(v.body));
      assertEquals(leaks(v.body), false, JSON.stringify(v.body));
      const a = await w.call('admin', action, body);
      assertEquals(a.body.success, true, JSON.stringify(a.body));
      assertEquals(leaks(a.body), true);
    } finally { w.restore(); }
  });
}

Deno.test('طلبات الحذف: الصف يبقى بشكله للمراقب (الاسم والمهلة) والبريد فارغ', async () => {
  const w = await world();
  try {
    const v = await w.call('viewer', 'admin.erasures');
    assertEquals(v.body.items.length, 1);
    assertEquals([v.body.items[0].name, v.body.items[0].email], ['قائدة', null]);
  } finally { w.restore(); }
});
