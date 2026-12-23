// فتح تطبيق المشارك (me) كان يقطع نحو مئة قراءة في نحو أربعين رحلة متتابعة (قياس الإنتاج 2026-12-23: 109 للطلب، 2.8 ثانية).
// القراءة المتطابقة مرة واحدة (withSharedReads)، والأجزاء المستقلة معًا. هذا الملف يثبت سقف العدد وطول السلسلة، فلا يعود التضخم
// مع ميزة جديدة: من زاد قراءة يراها هنا ويقرر
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
const { db } = await import('./core.ts');
const { mePayload } = await import('./participant.ts');
const { batchActive, freshScope, withSharedReads } = await import('./batch-reads.ts');
type Row = Record<string, any>;

const P: Row = { id: 'p1', email: 's@example.com', full_name: 'سارة', status: 'enrolled', organization_id: null, consented_at: '2026-10-01T08:00:00Z', profile_completed_at: '2026-10-01T08:00:00Z', created_at: '2026-09-30T08:00:00Z', work_scope: 'team' };
const COHORT = { id: 'c1', name: 'الدفعة', is_default: false, organization_id: null, status: 'running', program_id: 'prog', starts_on: '2026-10-01' };
const req = (id: string, stage_key: string, code: string, kind = 'auto') => ({ id, program_id: 'prog', stage_key, code, kind, sort: Number(id.slice(1)), title_ar: code, active: true });
// مشارك معتمد في دفعة، ينتظر وثيقته: أثقل حال لفتح التطبيق (سطر الوثيقة يعدّ أبوابها)
const world = (): Record<string, Row[]> => ({
  participants: [P],
  programs: [{ id: 'prog', is_default: true, name: 'البرنامج', final_eval: null }],
  cohorts: [COHORT],
  enrollments: [{ id: 'e1', participant_id: 'p1', cohort_id: 'c1', status: 'active' }],
  journey_stages: [{ program_id: 'prog', key: 'start', sort: 1, title_ar: 'البداية', active: true }, { program_id: 'prog', key: 'path', sort: 2, title_ar: 'المسار', active: true }],
  stage_requirements: [req('r1', 'start', 'P-INFO'), req('r2', 'start', 'A-DONE'), req('r3', 'path', 'AP-OK'), req('r4', 'path', 'P-PROJECT'), req('r5', 'path', 'P-DOC', 'capstone')],
  program_milestones: [{ id: 'm1', program_id: 'prog', active: true, sort: 1, complete: 'stage', stage_key: 'start', title_ar: 'إتمام البداية' }],
  placements: ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id: 'p1', dimension, level: 'L2', approved_at: '2026-10-05T08:00:00Z' })),
  assessments: [{ id: 'a1', participant_id: 'p1', status: 'submitted', submitted_at: '2026-10-03T08:00:00Z', instruments: { kind: 'baseline' } }],
  capstones: [{ id: 'k1', participant_id: 'p1', status: 'draft', title_ar: 'مبادرة', data: {}, sections: {} }],
  cohort_group_members: [{ cohort_id: 'c1', participant_id: 'p1', group_id: 'g1', cohort_groups: { name: 'المجموعة أ' } }],
});

// قاعدة في الذاكرة ترد على كل ما ينتظر دفعة واحدة، فعدد الدفعات طول السلسلة المتتابعة: عدّ لا توقيت، فلا يتأثر بسرعة الآلة
function install(tables: Record<string, Row[]>) {
  const reads: string[] = [];
  let waves = 0, waiting: (() => void)[] = [];
  const turn = () => new Promise<void>((z) => {
    if (!waiting.length) setTimeout(() => { waves++; const all = waiting; waiting = []; for (const f of all) f(); }, 1);
    waiting.push(z);
  });
  const from = (table: string) => {
    const calls: unknown[] = [];
    const filters: ((r: Row) => boolean)[] = [];
    let head = false, single = false;
    const run = async () => {
      reads.push(`${table} ${JSON.stringify(calls)}`);
      await turn();
      const out = (tables[table] || []).filter((r) => filters.every((f) => f(r)));
      if (head) return { data: null, count: out.length, error: null };
      return { data: single ? structuredClone(out[0] ?? null) : structuredClone(out), error: null };
    };
    const q: any = new Proxy({}, {
      get: (_t, k: string) => {
        if (k === 'then') return (ok: any, bad: any) => run().then(ok, bad);
        return (...a: any[]) => {
          calls.push([k, ...a]);
          if (k === 'select' && a[1]?.head) head = true;
          // عمود غائب عن صف الاختبار لا يُسقطه
          if (k === 'eq' || k === 'is') filters.push((r) => !(a[0] in r) || (r[a[0]] ?? null) === a[1]);
          if (k === 'in') filters.push((r) => !(a[0] in r) || a[1].includes(r[a[0]]));
          if (k === 'maybeSingle' || k === 'single') single = true;
          return q;
        };
      },
    });
    return q;
  };
  const prev = { from: (db as any).from, rpc: (db as any).rpc };
  Object.assign(db as any, { from, rpc: () => Promise.resolve({ data: null, error: null }) });
  return { reads, waves: () => waves, restore: () => { Object.assign(db as any, prev); } };
}

// قبل التوازي والمشاركة: 25 لهذه العيّنة
const CHAIN_MAX = 13;
const SPARE = { sanitizeOps: false, sanitizeResources: false };
Deno.test({ name: 'فتح التطبيق: لا قراءة متطابقة مرتين، وعددها تحت السقف', ...SPARE, fn: async () => {
  const t = install(world());
  try {
    await mePayload(P); // يملأ ذاكرة الإعدادات القصيرة، فلا يدخل إقلاع النسخة في العدّ
    t.reads.length = 0;
    const r: any = await mePayload(P);
    assertEquals(r.profile?.approved, true);
    assert(r.doc_summary, 'العيّنة تشمل سطر الوثيقة، أثقل أجزاء الفتح');
    const twice = [...new Set(t.reads.filter((k, i) => t.reads.indexOf(k) !== i))];
    assertEquals(twice, [], 'قراءة متطابقة تكررت في فتح واحد');
    assert(t.reads.length <= 65, `${t.reads.length} قراءة، والسقف 65`);
  } finally { t.restore(); }
} });

Deno.test({ name: 'فتح التطبيق: الأجزاء المستقلة تُقرأ معًا، فزمنه زمن أطول سلسلة لا مجموعها', ...SPARE, fn: async () => {
  const t = install(world());
  try {
    await mePayload(P);
    const before = t.waves();
    await mePayload(P);
    const chain = t.waves() - before;
    assert(chain <= CHAIN_MAX, `السلسلة ${chain} رحلة متتابعة، والسقف ${CHAIN_MAX}`);
  } finally { t.restore(); }
} });

Deno.test({ name: 'نطاق طلب لا يرثه الطلب التالي ولا المتزامن في العامل نفسه: كل فتح يقرأ جديده', ...SPARE, fn: async () => {
  const t = install(world());
  const inherited: boolean[] = [];
  const srv = Deno.serve({ port: 0, hostname: '127.0.0.1', onListen() {} }, () => freshScope(async () => {
    inherited.push(batchActive());
    const r: any = await mePayload(P);
    return new Response(r.participant.full_name);
  }));
  const open = async () => (await fetch(`http://127.0.0.1:${(srv.addr as Deno.NetAddr).port}/`)).text();
  try {
    await open();
    t.reads.length = 0;
    await open();
    const one = t.reads.length;
    assert(one > 30, `الفتح الثاني يقرأ قراءته كلها لا محفوظ الأول (${one})`);
    t.reads.length = 0;
    await Promise.all([open(), open(), open()]);
    assertEquals(t.reads.length, one * 3, 'ثلاثة فتوح متزامنة: لكل منها قراءته');
    assert(inherited.every((x) => !x), 'لا طلب يبدأ داخل نطاق غيره');
  } finally { await srv.shutdown(); t.restore(); }
} });

Deno.test('نطاق انتهى لا يخدم ما بقي بعده: قراءة متأخرة منه تذهب إلى القاعدة', async () => {
  let late: Promise<boolean> | null = null;
  await withSharedReads(async () => { late = (async () => { await new Promise((z) => setTimeout(z, 5)); return batchActive(); })(); });
  assertEquals(await late, false);
});

Deno.test('المشاركة لا تخفي كتابة: ما كُتب في النطاق يُقرأ بعده جديدًا، وقراءة بدأت أثناء الكتابة لا تبقى', async () => {
  let value = 1, n = 0;
  const prev = (db as any).from;
  (db as any).from = () => {
    let write = false;
    const q: any = new Proxy({}, { get: (_t, k: string) => k === 'then'
      ? (ok: any, bad: any) => (async () => {
        if (write) { await new Promise((z) => setTimeout(z, 15)); value = 2; return { data: null, error: null }; }
        n++; const seen = value; await new Promise((z) => setTimeout(z, 2)); return { data: { v: seen }, error: null };
      })().then(ok, bad)
      : () => { if (k === 'update') write = true; return q; } });
    return q;
  };
  const read = async () => (await db.from('participants').select('v').eq('id', 'x').maybeSingle()).data as any;
  try {
    await withSharedReads(async () => {
      assertEquals((await read()).v, 1);
      assertEquals((await read()).v, 1);
      assertEquals(n, 1, 'المتطابقة مرة واحدة');
      const w = (async () => { await db.from('participants').update({ v: 2 }).eq('id', 'x'); })();
      await new Promise((z) => setTimeout(z, 3));
      await read(); // أثناء الكتابة: القيمة القديمة
      await w;
      assertEquals((await read()).v, 2, 'بعد الكتابة تُقرأ القيمة الجديدة');
    });
  } finally { (db as any).from = prev; }
});
