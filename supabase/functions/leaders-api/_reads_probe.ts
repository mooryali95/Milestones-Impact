// عدّاد القراءات والرحلات المتتابعة لاختبارات السرعة (me_reads_test وcapstone_reads_test)
import './_test_env.ts';
const { db } = await import('./core.ts');
type Row = Record<string, any>;

// قاعدة في الذاكرة ترد على كل ما ينتظر دفعة واحدة، فعدد الدفعات طول السلسلة المتتابعة: عدّ لا توقيت، فلا يتأثر بسرعة الآلة
export function install(tables: Record<string, Row[]>) {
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
