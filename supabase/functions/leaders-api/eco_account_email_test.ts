// حساب القادة لصاحب جلسة الأداة (eco.ts toolAccount) يُقرأ بالمساعد الواحد participantByEmail (account-emails.ts):
// البريد مطبَّع (trim + lower) والبديل يدل على حسابه، كما في الدخول. قبله كان استعلامًا مستقلًا بالبريد الأساسي وحده،
// فصاحب البريد البديل يُعامل كمن لا حساب له ولا استحقاق. بقاعدة في الذاكرة وبلا شبكة.
import './_test_env.ts';
import { assertEquals } from 'jsr:@std/assert@1.0.19';

const { db } = await import('./core.ts');
const ECO = await import('./eco.ts');

type Row = Record<string, any>;
const TABLES: Record<string, Row[]> = {
  participants: [{ id: 'p1', email: 'owner@x.sa', status: 'enrolled', is_demo: false, is_test: false }],
  participant_emails: [{ participant_id: 'p1', email: 'alias@x.sa' }],
  placements: ['a', 'b', 'c'].map((d) => ({ participant_id: 'p1', dimension: d, level: 2, approved_at: '2026-11-01T00:00:00Z' })),
};

function install(userEmail: string) {
  const from = (table: string) => {
    const where: [string, unknown][] = [];
    const rows = () => (TABLES[table] || []).filter((r) => where.every(([c, v]) => r[c] === v));
    const q: any = new Proxy({}, {
      get: (_t, k: string) => {
        if (k === 'then') return (ok: any, bad: any) => Promise.resolve({ data: rows(), error: null }).then(ok, bad);
        if (k === 'maybeSingle') return () => Promise.resolve({ data: rows()[0] || null, error: null });
        if (k === 'eq') return (c: string, v: unknown) => { where.push([c, v]); return q; };
        return () => q;
      },
    });
    return q;
  };
  const rpc = (name: string) => {
    if (name === 'eco_member_state') return Promise.resolve({ data: { member: true, apps: [{ key: 'sspdf', gate: 'program', sso: true }] }, error: null });
    return Promise.resolve({ data: null, error: { message: 'unknown rpc ' + name } });
  };
  const real = { from: (db as any).from, schema: (db as any).schema, rpc: (db as any).rpc, auth: (db as any).auth };
  Object.assign(db as any, { from, rpc, schema: () => ({ from, rpc }),
    auth: { getUser: () => Promise.resolve({ data: { user: { id: 'u1', email: userEmail, email_confirmed_at: 'now' } }, error: null }) } });
  return () => { Object.assign(db as any, real); };
}

const TOKEN = 'goodaaaaaaaa.bbbbbbbbbbbb.cccccccccccc';
const opts = { sanitizeOps: false, sanitizeResources: false };
const sspdfOpen = async (email: string) => {
  const restore = install(email);
  try {
    const s: any = await ECO.toolState({ from: 'planner', access_token: TOKEN });
    return s.apps.find((a: any) => a.key === 'sspdf')?.open;
  } finally { restore(); }
};

Deno.test('eco: البريد الأساسي بحالة أحرف وفراغات مختلفة يجد حسابه فيستحق', opts, async () => {
  assertEquals(await sspdfOpen('  Owner@X.SA '), true);
});

Deno.test('eco: البريد البديل يدل على حسابه فيستحق كصاحب الأساسي (participantByEmail)', opts, async () => {
  assertEquals(await sspdfOpen('Alias@X.sa'), true);
});

Deno.test('eco: بريد لا حساب له لا يستحق', opts, async () => {
  assertEquals(await sspdfOpen('nobody@x.sa'), false);
});
