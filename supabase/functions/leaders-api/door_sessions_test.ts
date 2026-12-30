// أجهزة الخبير ومسؤول الجهة على الموجّه الحقيقي: كلٌّ يرى جلساته وحدها وينهيها، قبل الموافقة أيضًا، والحالية لا تُنهى
import './_test_env.ts';
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const { hash, newDeviceMail, resetConsentSeen } = await import('./core.ts');
const { newDeviceAt } = await import('./door-sessions.ts');

let handler: (req: Request) => Promise<Response> = () => Promise.reject(new Error('no handler'));
(Deno as any).serve = (h: any) => { handler = h; return { finished: Promise.resolve(), shutdown: () => Promise.resolve(), ref() {}, unref() {} }; };
await import('./index.ts');

type Row = Record<string, any>;
const iso = (ms: number) => new Date(Date.now() + ms).toISOString();
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X) Chrome/120', PHONE = 'Mozilla/5.0 (iPhone) Safari/604';
async function world(status = 'active') {
  resetConsentSeen();
  const row = (id: string, owner: Row, over: Row = {}) => ({ id, ...owner, token_hash: `h-${id}`, user_agent: MAC, method: 'email_code', created_at: iso(-36e5), last_seen_at: iso(-6e4), revoked_at: null, expires_at: iso(864e5), ...over });
  const x = { expert_id: 'x1' }, c = { coordinator_id: 'c1' };
  const tables: Record<string, Row[]> = {
    organizations: [{ id: 'o1', name: 'جهة', status: 'active' }],
    org_coordinators: [{ id: 'c1', email: 'c@o.test', full_name: 'منسق', organization_id: 'o1', status: 'active', permissions: {}, organizations: { id: 'o1', name: 'جهة', status: 'active' } }],
    experts: [{ id: 'x1', email: 'x@x.test', full_name: 'خبير', status, roles: ['coach'], committees: [] }],
    expert_sessions: [row('xs1', x, { token_hash: await hash('xp-token-devices-0123456789') }), row('xs2', x, { user_agent: PHONE }), row('old', x, { expires_at: iso(-1) }), row('other', { expert_id: 'x2' })],
    coordinator_sessions: [row('cs1', c, { token_hash: await hash('co-token-devices-0123456789') }), row('cs2', c), row('cs3', c), row('other', { coordinator_id: 'c2' })],
    consent_events: [], audit_log: [], app_settings: [], participants: [],
  };
  return { ...installFake(tables), tables };
}
const call = async (token: string, action: string, body: Row = {}) => {
  const r = await handler(new Request('https://x.test/leaders-api', { method: 'POST', headers: { origin: 'https://leaders.test', 'content-type': 'application/json' }, body: JSON.stringify({ action, token, ...body }) }));
  return await r.json() as Row;
};
const ids = (r: Row) => (r.sessions || []).map((s: Row) => s.id).sort();

for (const status of ['active', 'invited']) {
  Deno.test(`الخبير (${status}): يرى أجهزته السارية وحدها، ولا ينهي جلسة غيره ولا الحالية`, async () => {
    const f = await world(status);
    try {
      const T = 'xp-token-devices-0123456789';
      const list = await call(T, 'xp.sessions-list');
      assertEquals([list.success, ids(list)], [true, ['xs1', 'xs2']]);
      assertEquals(list.sessions.filter((s: Row) => s.current).map((s: Row) => s.id), ['xs1']);
      assertEquals(ids(await call(T, 'xp.sessions-revoke', { id: 'other' })), ['xs1', 'xs2']);
      assertEquals(f.tables.expert_sessions.find((s: Row) => s.id === 'other')?.revoked_at, null);
      assertEquals(ids(await call(T, 'xp.sessions-revoke', { id: 'xs1' })), ['xs1', 'xs2']);
      assertEquals(ids(await call(T, 'xp.sessions-revoke', { id: 'xs2' })), ['xs1']);
    } finally { f.restore(); }
  });
}

Deno.test('مسؤول الجهة: «اخرج من الأجهزة الأخرى» يبقي جهازه ولا يمس غيره', async () => {
  const f = await world();
  try {
    const T = 'co-token-devices-0123456789';
    assertEquals(ids(await call(T, 'coord.sessions-list')), ['cs1', 'cs2', 'cs3']);
    assertEquals(ids(await call(T, 'coord.sessions-revoke')), ['cs1']);
    assertEquals(f.tables.coordinator_sessions.find((s: Row) => s.id === 'other')?.revoked_at, null);
  } finally { f.restore(); }
});

Deno.test('الجهاز الجديد: لا تنبيه في أول دخول ولا من متصفح معروف، وبريده إلى باب صاحبه', async () => {
  const f = await world();
  try {
    assertEquals(await newDeviceAt('expert', 'x1', MAC), false);
    assertEquals(await newDeviceAt('expert', 'x1', 'Firefox/1'), true);
    assertEquals(await newDeviceAt('org', 'nobody', MAC), false);
    assertEquals(await newDeviceAt('org', 'c1', null), false);
  } finally { f.restore(); }
  const html = (d?: 'expert' | 'org') => newDeviceMail('ريم', 'Mac، Chrome', 'اليوم', d);
  assertEquals([/لوحة الخبير/.test(html('expert')), /\/x\?devices=1/.test(html('expert')), /\/org\?devices=1/.test(html('org')), /رحلتك/.test(html()), /\?tab=profile/.test(html())], [true, true, true, true, true]);
});
