// assign في القاعة على قاعدة مزيفة من الذاكرة (نمط katon_hall_test.ts): العضوية بقاعدة hallMembers قبل أي كتابة
import './_test_env.ts';
import { assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';

type Row = Record<string, any>;
const KEYS: Record<string, string[]> = { cohort_roles: ["cohort_id", "participant_id"], hall_presence: ['session_id', 'participant_id'], workshop_attendance: ['session_id', 'participant_id'] };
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
    if (op === 'lt' && !(cur != null && cur < val)) return false;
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
const { adminState, assign, close, join, open, split, state, step } = await import('./hall.ts');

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

// ── ما يخص هذه الجلسة: الإجابة والفريق بعد فتحها ──
const OPEN = '2026-12-20T09:00:00.000Z', OLD = '2026-12-01T09:00:00.000Z', NEW = '2026-12-20T09:30:00.000Z';
const CO = '00000000-0000-4000-8000-0000000000c1', K = ['k1', 'k2'], W = 'w1';
const id = (n: number) => `0000000${n}-0000-4000-8000-000000000000`;
function room(o: Row = {}) {
  const ids = [1, 2, 3, 4].map(id);
  tables = {
    app_settings: [], programs: [], audit_log: [], hall_presence: ids.map((participant_id) => ({ session_id: S, participant_id, last_seen: new Date().toISOString(), hand: false })),
    cohorts: [{ id: CO, name: 'دفعة', is_default: false, program_id: 'pr1', organization_id: null }],
    enrollments: ids.map((participant_id) => ({ participant_id, cohort_id: CO, status: 'enrolled', created_at: OLD })),
    participants: ids.map((x, i) => ({ id: x, full_name: `مشارك ${i + 1}`, email: `p${i}@x.org`, organization_id: null, organization_name: null, job_title: null, status: 'placed', is_test: false, is_demo: false })),
    placements: ids.flatMap((participant_id) => ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id, dimension, level: 'intermediate', approved_at: OLD }))),
    katon_topics: [{ id: 't1', title_ar: 'موضوع', status: 'published' }],
    katon_sentences: K.map((x, i) => ({ id: x, topic_id: 't1', sort: i + 1, question: 'why', text_ar: x, key: 'true', tasks: {} })),
    katon_answers: [], cohort_roles: [], workshop_attendance: [], workshop_sessions: [{ id: W, title_ar: 'اليوم الأول' }],
    hall_sessions: [{ id: S, cohort_id: CO, topic_id: 't1', mode: 'live', stage: 'enter', split_method: null, sentence_id: null, revealed: [], round: 1, version: Math.floor(Math.random() * 1e9), leader_id: null, persona_id: null, workshop_session_id: W, created_at: OPEN, ...o }],
  };
  writes.length = 0;
}
const ans = (n: number, sentence_id: string, updated_at: string) => ({ participant_id: id(n), sentence_id, verdict: 'true', confidence: 2, stances: [], note: null, updated_at });
const role = (n: number, team: string, table_no: number, updated_at = OLD) => ({ cohort_id: CO, participant_id: id(n), team, table_no, updated_at });
const seatsNow = async () => Object.fromEntries((await adminState({ cohort_id: CO }) as any).people.filter((p: Row) => p.team).map((p: Row) => [p.id, `${p.team}${p.table}`]));

Deno.test('الحضور والعدّاد: لا يُعد إلا ما أُرسل بعد فتح القاعة، وصاحب الإجابة السابقة وحده تصله ليؤكدها', async () => {
  room({ stage: 'round', sentence_id: 'k2', revealed: ['k1'] });
  tables.katon_answers = [ans(1, 'k1', NEW), ans(2, 'k1', OLD), ans(1, 'k2', NEW), ans(2, 'k2', OLD)];
  const v = await adminState({ cohort_id: CO }) as any;
  assertEquals([v.answered, v.attendance.eligible, v.distribution.true2], [1, 1, 1]);
  assertEquals(v.people.some((p: Row) => p.before), false);
  const mine = await state({ id: id(2) }, {}) as any;
  assertEquals(mine.people.find((p: Row) => p.id === id(2)).before, { verdict: 'true', confidence: 2, stances: [], note: '' });
  assertEquals(mine.people.filter((p: Row) => p.before).length, 1);
  const other = await state({ id: id(3) }, {}) as any;
  assertEquals(other.people.some((p: Row) => p.before), false);
  const r = await close(A, { session_id: S }) as any;
  assertEquals([r.attendance.written, tables.workshop_attendance.map((x) => x.participant_id)], [1, [id(1)]]);
});

Deno.test('فرق الجلسة السابقة: لا تصل المشارك قبل التقسيم، ويعرفها الخبير، وزر الإبقاء يعيدها بطاولاتها', async () => {
  room();
  tables.cohort_roles = [role(1, 'lead', 1), role(2, 'support', 4), role(3, 'guide', 7)];
  const p = await state({ id: id(2) }, {}) as any;
  assertEquals([p.people.some((x: Row) => x.team || x.table || x.was), 'previous' in p, p.tables], [false, false, []]);
  const x = await adminState({ cohort_id: CO }) as any;
  assertEquals([x.previous, x.people.find((q: Row) => q.id === id(2)).was, x.people.some((q: Row) => q.team)], [3, 'support', false]);
  await split(A, { session_id: S, method: 'keep' });
  assertEquals([tables.hall_sessions[0].stage, tables.hall_sessions[0].split_method, tables.hall_sessions[0].leader_id], ['split', 'manual', id(1)]);
  assertEquals(await seatsNow(), { [id(1)]: 'lead1', [id(2)]: 'support4', [id(3)]: 'guide7' });
  assertEquals((await adminState({ cohort_id: CO }) as any).previous, 0);
  await assertRejects(() => split(A, { session_id: S, method: 'keep' }), Error, 'لا فرق من جلسة سابقة');
});

Deno.test('إلى الجولة بلا تقسيم تبقى الفرق السابقة، وبعد اختيار أحد فريقه لا يعود غيره إلى فريقه القديم', async () => {
  room();
  tables.cohort_roles = [role(1, 'lead', 1), role(2, 'support', 4)];
  await step(A, { session_id: S, stage: 'round' });
  assertEquals(await seatsNow(), { [id(1)]: 'lead1', [id(2)]: 'support4' });
  // يدوي: نُقل واحد، والباقون في فرقهم السابقة، وأرقام الطاولات لهذه الجلسة بلا تصادم
  room({ stage: 'split', split_method: 'manual' });
  tables.cohort_roles = [role(1, 'lead', 1), role(2, 'support', 4), role(3, 'guide', 1, NEW)];
  await step(A, { session_id: S, stage: 'round' });
  assertEquals(await seatsNow(), { [id(3)]: 'guide1', [id(1)]: 'lead2', [id(2)]: 'support3' });
  room({ stage: 'split', split_method: 'choose' });
  tables.cohort_roles = [role(1, 'lead', 1), role(2, 'support', 4), role(3, 'guide', 2, NEW)];
  await step(A, { session_id: S, stage: 'round' });
  assertEquals(await seatsNow(), { [id(3)]: 'guide2' });
});

Deno.test('المتأخر بعد توزيع آلي يُلحق بطاولة من هذه الجلسة لا بفريقه القديم، ولا إبقاء بعد التوزيع', async () => {
  room({ stage: 'split', split_method: 'mixed' });
  tables.cohort_roles = [role(1, 'lead', 1, NEW), role(2, 'support', 2, NEW), role(3, 'eval', 3, NEW), role(4, 'guide', 9)];
  tables.katon_answers = [];
  await join({ id: id(4) });
  const now = await seatsNow();
  assertEquals(now[id(4)], 'support2');
  await assertRejects(() => split(A, { session_id: S, method: 'keep' }), Error, 'وُزّعت الفرق في هذه الجلسة');
});

Deno.test('المسار الذاتي يبقى على ما سبقه: إجاباته وفرقه', async () => {
  room({ mode: 'self', stage: 'round', sentence_id: 'k1' });
  tables.katon_answers = [ans(1, 'k1', OLD)];
  tables.cohort_roles = [role(1, 'lead', 1)];
  const v = await adminState({ cohort_id: CO }) as any;
  assertEquals([v.answered, v.previous, v.people.find((p: Row) => p.id === id(1)).team], [1, 0, 'lead']);
});

Deno.test('طلبات التوجيه: فريق الجلسة السابقة لا يُقال للمشارك وقاعته قائمة بلا تقسيم، ويعود حين تُبقى أو تُغلق', async () => {
  const { list } = await import('./peer.ts');
  room();
  tables.cohort_roles = [role(1, 'lead', 1)];
  tables.app_settings = [{ key: 'features', value: { hall: true } }];
  const team = async () => (await list({ id: id(1) }) as any).team;
  assertEquals(await team(), null);
  await split(A, { session_id: S, method: 'keep' });
  assertEquals(await team(), 'lead');
  room({ stage: 'closed' });
  tables.cohort_roles = [role(1, 'lead', 1)];
  assertEquals(await team(), 'lead');
});
