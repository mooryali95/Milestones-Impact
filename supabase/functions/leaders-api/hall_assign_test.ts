// assign في القاعة على قاعدة مزيفة من الذاكرة (نمط katon_hall_test.ts): العضوية بقاعدة hallMembers قبل أي كتابة
import './_test_env.ts';
import { assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';

type Row = Record<string, any>;
const KEYS: Record<string, string[]> = { cohort_roles: ["cohort_id", "participant_id"] };
let tables: Record<string, Row[]> = {};
const writes: { table: string; method: string; body: unknown }[] = [];

// ما يكفي من PostgREST لهذه الطلبات: مرشحات eq/neq/in/is، والتضمين katon_topics!inner، وsingle/maybeSingle، وupsert وupdate
function match(row: Row, url: URL) {
  for (const [k, v] of url.searchParams) {
    if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(k)) continue;
    const [op, ...rest] = v.split('.');
    const val = rest.join('.');
    const cur = row[k] == null ? null : String(row[k]);
    if (op === 'eq' && cur !== val) return false;
    if (op === 'neq' && cur === val) return false;
    if (op === 'in' && !val.replace(/^\(|\)$/g, '').split(',').map((x) => x.replace(/^"|"$/g, '')).includes(String(cur))) return false;
    if (op === 'is' && val === 'null' && cur !== null) return false;
  }
  return true;
}
function embed(table: string, rows: Row[], select: string) {
  if (table !== 'katon_sentences' || !select.includes('katon_topics')) return rows;
  return rows.map((r) => ({ ...r, katon_topics: (tables.katon_topics || []).find((t) => t.id === r.topic_id) || null }))
    .filter((r) => !select.includes('katon_topics!inner') || r.katon_topics);
}
const json = (body: unknown, status = 200) => new Response(body == null ? '' : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
async function postgrest(input: string | URL | Request, init: RequestInit = {}) {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
  const table = url.pathname.replace(/^\/rest\/v1\//, '');
  const headers = new Headers(init.headers);
  const method = (init.method || 'GET').toUpperCase();
  const list = (tables[table] ||= []);
  const one = (headers.get('Accept') || '').includes('vnd.pgrst.object');
  const back = (rows: Row[], status = 200) => {
    if (one) return rows.length === 1 ? json(rows[0], status) : json({ code: 'PGRST116', message: 'not one row' }, 406);
    return json(rows, status);
  };
  if (method === 'GET') return back(embed(table, list.filter((r) => match(r, url)), url.searchParams.get('select') || '*'));
  const body = init.body ? JSON.parse(String(init.body)) : null;
  writes.push({ table, method, body });
  const wantRows = (headers.get('Prefer') || '').includes('return=representation');
  if (method === 'POST') {
    const keys = KEYS[table] || ['id'];
    const out = (Array.isArray(body) ? body : [body]).map((row: Row) => {
      const at = list.findIndex((r) => keys.every((k) => r[k] === row[k]));
      if (at >= 0) { list[at] = { ...list[at], ...row }; return list[at]; }
      list.push({ ...row }); return row;
    });
    return wantRows ? back(out, 201) : json(null, 201);
  }
  if (method === 'PATCH') {
    const hit = list.filter((r) => match(r, url));
    hit.forEach((r) => Object.assign(r, body));
    return wantRows ? back(hit) : json(null, 204);
  }
  return json({ message: `غير مدعوم: ${method}` }, 400);
}
// قبل استيراد core.ts: عميل Supabase يلتقط fetch عند إنشائه
globalThis.fetch = postgrest as typeof fetch;
const { assign, open } = await import('./hall.ts');

const C = 'c1', S = 's1', IN = '11111111-1111-4111-8111-111111111111', OUT = '22222222-2222-4222-8222-222222222222';
const A = { actor: 'admin', email: 'admin@example.org' } as any;
function seed() {
  const p = (id: string) => ({ id, full_name: `مشارك ${id.slice(0, 1)}`, email: `${id.slice(0, 1)}@x.org`, organization_id: null, organization_name: null, job_title: null, status: 'placed', is_test: false, is_demo: false });
  tables = {
    cohorts: [{ id: C, name: 'دفعة', is_default: false, program_id: 'pr1', organization_id: null }, { id: 'c2', name: 'أخرى', is_default: false, program_id: 'pr1', organization_id: null }],
    enrollments: [{ participant_id: IN, cohort_id: C, status: 'enrolled', created_at: '2026-11-01T00:00:00Z' }, { participant_id: OUT, cohort_id: 'c2', status: 'enrolled', created_at: '2026-11-01T00:00:00Z' }],
    participants: [p(IN), p(OUT)],
    placements: [IN, OUT].flatMap((participant_id) => ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id, dimension, level: 'intermediate', approved_at: '2026-11-01T00:00:00Z' }))),
    hall_sessions: [{ id: S, cohort_id: C, mode: 'live', stage: 'enter', version: 1, leader_id: null, persona_id: null }],
    cohort_roles: [], hall_presence: [], audit_log: [], workshop_sessions: [],
  };
  writes.length = 0;
}

Deno.test('تسكين القاعة: عضو الدفعة يُسكَّن ويُجعل قائدًا', async () => {
  seed();
  await assign(A, { session_id: S, participant_id: IN, team: 'lead', leader: true }).catch(() => {});   // الرد الكامل خارج الاختبار
  assertEquals(tables.cohort_roles.some((r) => r.participant_id === IN && r.team === 'lead'), true);
  assertEquals(tables.hall_sessions[0].leader_id, IN);
});

Deno.test('تسكين القاعة: غير العضو يُرد بـ409 قبل أي كتابة (لا مقعد ولا قائد ولا شخصية ولا تدقيق)', async () => {
  seed();
  const err = await assertRejects(() => assign(A, { session_id: S, participant_id: OUT, team: 'lead', leader: true, persona: true }));
  assertEquals((err as any).status, 409);
  assertEquals(writes, []);
  assertEquals([tables.hall_sessions[0].leader_id, tables.hall_sessions[0].persona_id], [null, null]);
});

Deno.test('تسكين القاعة: إلغاء الشخصية عمّن خرج من الدفعة يمر وحده، ويُرد إن صحبه فريق أو قيادة', async () => {
  seed();
  tables.hall_sessions[0].persona_id = OUT;
  await assign(A, { session_id: S, participant_id: OUT, persona: false }).catch(() => {});
  assertEquals(tables.hall_sessions[0].persona_id, null);
  writes.length = 0;
  const err = await assertRejects(() => assign(A, { session_id: S, participant_id: OUT, persona: false, team: 'lead' }));
  assertEquals((err as any).status, 409);
  assertEquals(writes, []);
});

Deno.test('open: قاعة بلا موضوع لا تُفتح ولا يُكتب شيء', async () => {
  writes.length = 0;
  for (const topic_id of [undefined, '', null, 'x']) {
    // deno-lint-ignore no-explicit-any
    await assertRejects(() => open({ email: 'e@example.sa', actor: 'expert' } as any, { cohort_id: '00000000-0000-4000-8000-0000000000c9', mode: 'live', topic_id }), Error, 'اختر موضوع الجلسة');
  }
  assertEquals(writes.length, 0);
});
