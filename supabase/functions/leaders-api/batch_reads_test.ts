// القراءات المجمّعة (batch-reads.ts): حدود الأمان التي طلبتها المراجعة المستقلة 2026-12-12
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
const { db } = await import('./core.ts');
const { withBatchedReads, MAX_ROWS } = await import('./batch-reads.ts');

type Row = Record<string, any>;
// قاعدة صغيرة: select وeq وin وmaybeSingle وinsert، وكل تنفيذ يُسجَّل. fail: جدول يرد خطأ ما دام القفل قائمًا
function install(tables: Record<string, Row[]>, opts: { fail?: Set<string>; cap?: number } = {}) {
  const reads: string[] = [];
  const from = (table: string) => {
    const filters: ((r: Row) => boolean)[] = [];
    let single = false, insert: Row | null = null;
    const run = () => {
      if (insert) { (tables[table] ||= []).push(insert); return { data: null, error: null }; }
      reads.push(table);
      if (opts.fail?.has(table)) return { data: null, error: { code: 'XX000', message: 'boom' } };
      const out = (tables[table] || []).filter((r) => filters.every((f) => f(r))).slice(0, opts.cap ?? Infinity);
      return { data: single ? out[0] ?? null : out, error: null };
    };
    const q: any = new Proxy({}, {
      get: (_t, k: string) => {
        if (k === 'then') return (ok: any, bad: any) => Promise.resolve(run()).then(ok, bad);
        if (k === 'eq') return (c: string, v: unknown) => { filters.push((r) => r[c] === v); return q; };
        if (k === 'in') return (c: string, vs: unknown[]) => { filters.push((r) => vs.includes(r[c])); return q; };
        if (k === 'maybeSingle') return () => { single = true; return q; };
        if (k === 'insert') return (v: Row) => { insert = v; return q; };
        return () => q;
      },
    });
    return q;
  };
  const prev = { from: (db as any).from, rpc: (db as any).rpc };
  (db as any).from = from;
  (db as any).rpc = () => Promise.resolve({ data: null, error: null });
  return { reads, restore: () => { (db as any).from = prev.from; (db as any).rpc = prev.rpc; } };
}

Deno.test('maybeSingle بأكثر من صف: PGRST116 كما يرده PostgREST، وبصف واحد الصف', async () => {
  const t = install({ x: [{ participant_id: 'a', v: 1 }, { participant_id: 'a', v: 2 }, { participant_id: 'b', v: 3 }] });
  try {
    await withBatchedReads(['a', 'b'], async () => {
      const many: any = await db.from('x').select('*').eq('participant_id', 'a').maybeSingle();
      assertEquals([many.data, many.error?.code, many.status], [null, 'PGRST116', 406]);
      const one: any = await db.from('x').select('*').eq('participant_id', 'b').maybeSingle();
      assertEquals(one.data, { participant_id: 'b', v: 3 });
    });
  } finally { t.restore(); }
});

Deno.test('الكتابة تُسقط مخزون جدولها، ونداء الدالة يُسقط المخزون كله', async () => {
  const t = install({ cat: [{ id: 1 }] });
  try {
    await withBatchedReads(['a'], async () => {
      await db.from('cat').select('*');
      await db.from('cat').select('*');
      assertEquals(t.reads.length, 1);
      await db.from('cat').insert({ id: 2 });
      assertEquals(((await db.from('cat').select('*')) as any).data.length, 2);
      assertEquals(t.reads.length, 2);
      await db.rpc('anything');
      await db.from('cat').select('*');
      assertEquals(t.reads.length, 3);
    });
  } finally { t.restore(); }
});

Deno.test('النتيجة الخاطئة لا تُخزَّن: النداء التالي يعيد المحاولة', async () => {
  const fail = new Set(['cat']);
  const t = install({ cat: [{ id: 1 }] }, { fail });
  try {
    await withBatchedReads(['a'], async () => {
      assert(((await db.from('cat').select('*')) as any).error);
      fail.clear();
      assertEquals(((await db.from('cat').select('*')) as any).data, [{ id: 1 }]);
      assertEquals(t.reads.length, 2);
    });
  } finally { t.restore(); }
});

Deno.test('شريحة بلغت سقف الصفوف تُقرأ لكل مشارك وحده فلا يسقط صف', async () => {
  const rows = Array.from({ length: MAX_ROWS + 50 }, (_, i) => ({ participant_id: i < MAX_ROWS ? 'a' : 'b', i }));
  const t = install({ big: rows }, { cap: MAX_ROWS });
  try {
    await withBatchedReads(['a', 'b'], async () => {
      const b: any = await db.from('big').select('*').eq('participant_id', 'b');
      assertEquals(b.data.length, 50);
      const a: any = await db.from('big').select('*').eq('participant_id', 'a');
      assertEquals(a.data.length, MAX_ROWS);
    });
  } finally { t.restore(); }
});

Deno.test('نطاقان متزامنان معزولان: لكل منهما مخزونه وأعضاؤه', async () => {
  const t = install({ x: [{ participant_id: 'a', v: 1 }, { participant_id: 'b', v: 2 }] });
  try {
    const [ra, rb] = await Promise.all([
      withBatchedReads(['a'], async () => { await new Promise((r) => setTimeout(r, 5)); return ((await db.from('x').select('*').eq('participant_id', 'a')) as any).data; }),
      withBatchedReads(['b'], async () => ((await db.from('x').select('*').eq('participant_id', 'b')) as any).data),
    ]);
    assertEquals(ra, [{ participant_id: 'a', v: 1 }]);
    assertEquals(rb, [{ participant_id: 'b', v: 2 }]);
    assertEquals(t.reads.length, 2);
  } finally { t.restore(); }
});
