// ════════════════════════════════════════════════════════════════
// القراءات المجمّعة في نطاق طلب واحد (بلاغ المالك 2026-12-12: تبويب «الرحلة» في صفحة الجهة يسقط بـ
// "Function failed due to not having enough compute resources")
// ════════════════════════════════════════════════════════════════
// السبب: لوحة الجهة وملف الدفعة يحسبان رحلة كل عضو بـ journeyFor، وكل رحلة نحو أربعين استعلامًا، منها قراءات لا تخص المشارك
// (نسخة البرنامج بكامل بياناتها، وأبواب الكتاب، ومكتبة النماذج، والمنهج، والمعالم، والدفعة العامة) تتكرر لكل عضو. لستين مشاركًا
// يزيد ذلك على ألفي استعلام ويُحلَّل الكتالوج نفسه ستين مرة، فينفد وقت المعالج وذاكرته.
// الإصلاح دون إعادة كتابة الرحلة (فلا تختلف رحلة الجهة عن رحلة المشارك في شيء): في نطاق withBatchedReads
//   1) القراءة المتطابقة حرفيًا (الجدول والمرشحات نفسها) تُنفَّذ مرة واحدة وتُشارك نسخها؛
//   2) قراءة مشارك واحد (eq على participant_id لمعرّف من أعضاء النطاق) تُجمع لكل الأعضاء في استعلام بـ in لكل شريحة،
//      وتُفرز صفوفها لصاحبها. فعدد الاستعلامات بعدد أشكال القراءة لا بعدد المشاركين.
// الحدود الآمنة: ما لا يُعرف شكله (range وlimit وor والعدّ وأي دالة غير مألوفة) يمر كما هو بلا تجميع. والكتابة تمر كما هي وتُسقط
// ما خُزّن من جدولها. وشريحة بلغت سقف الصفوف (max_rows) تُقرأ لكل مشارك وحده فلا يسقط صف بصمت.
// النطاق بـ AsyncLocalStorage: لكل طلب نطاقه، فلا يتسرب إلى طلب متزامن في العامل نفسه.
// النطاق للقراءة: يُلف به حساب يقرأ كثيرًا (رحلات الأعضاء). الكتابة فيه تمر وتُسقط مخزون جدولها، ونداء دالة (db.rpc) يُسقط المخزون كله
// لأن أثره على الجداول غير معلوم. والنتيجة الخاطئة أو المرفوضة لا تُخزَّن، فتُعاد المحاولة في النداء التالي.
import { AsyncLocalStorage } from 'node:async_hooks';

type Scope = { ids: Set<string>; list: string[]; cache: Map<string, Promise<any>>; done?: boolean };
const als = new AsyncLocalStorage<Scope | undefined>();
// النطاق ينتهي بانتهاء عمله. import() متأخر داخل النطاق يترك سياقه في حلقة Deno فيرثه الطلب التالي في العامل نفسه
// (أُثبت 2026-12-23، me_reads_test)، فالمنتهي (done) يُعامل كأنه غير موجود، وكل طلب يبدأ بسياق نظيف (freshScope)
const scope = () => { const s = als.getStore(); return s && !s.done ? s : undefined; };
/** أول كل طلب: بلا نطاق موروث، ولو كان صاحبه ما زال يعمل */
export const freshScope = <T>(fn: () => Promise<T>): Promise<T> => als.run(undefined, fn);

export const BATCH_CHUNK = 20;
export const MAX_ROWS = 1000;
// ما يُجمع ويُخزَّن: المرشحات والترتيب والصف الواحد. وما سواه يمر بلا تجميع
const SAFE = new Set(['select', 'eq', 'neq', 'in', 'is', 'not', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'contains', 'order', 'maybeSingle', 'single']);
// ما يُشارَك متطابقه ولا يُجمع: الحد يخص صفوف قراءة واحدة، فتجميعه للأعضاء يغيّر معناه، ومشاركة القراءة نفسها لا
const SHARE_ONLY = new Set(['limit']);
const WRITES = new Set(['insert', 'update', 'upsert', 'delete']);

export function withBatchedReads<T>(ids: string[], fn: () => Promise<T>): Promise<T> {
  const list = [...new Set(ids.filter(Boolean))];
  const s: Scope = { ids: new Set(list), list, cache: new Map() };
  return als.run(s, async () => { try { return await fn(); } finally { s.done = true; s.cache.clear(); } });
}
export const batchActive = () => !!scope();

// نطاق طلب واحد لصاحبه (فتح التطبيق): القراءة المتطابقة حرفيًا مرة واحدة، بلا تجميع أعضاء، فالاستعلامات نفسها كما هي.
// وداخل نطاق قائم (قوائم الأعضاء) يبقى النطاق القائم
export const withSharedReads = <T>(fn: () => Promise<T>): Promise<T> => (batchActive() ? fn() : withBatchedReads([], fn));

type Call = [string, any[]];
const replay = (from: (t: string) => any, table: string, calls: Call[]) => calls.reduce((q: any, [m, a]) => q[m](...a), from(table));
const clone = <T>(x: T): T => (x == null ? x : structuredClone(x));

// يغلّف db.from: خارج النطاق يعيد الدالة الخام كما هي، وداخله منشئ استعلام يسجّل السلسلة ثم يقرر عند التنفيذ
export function batchedFrom(raw: (t: string) => any): (t: string) => any {
  return (table: string) => {
    const s = scope();
    if (!s) return raw(table);
    const calls: Call[] = [];
    const exec = () => run(s, raw, table, calls);
    const q: any = new Proxy({}, {
      get: (_t, k: string | symbol) => {
        if (k === 'then') return (ok: any, bad: any) => exec().then(ok, bad);
        if (k === 'catch') return (bad: any) => exec().catch(bad);
        if (k === 'finally') return (f: any) => exec().finally(f);
        if (typeof k !== 'string') return undefined;
        return (...a: any[]) => { calls.push([k, a]); return q; };
      },
    });
    return q;
  };
}

// مخزون النطاق: النتيجة الخاطئة أو المرفوضة تُحذف من المخزون فلا يرثها نداء لاحق
async function cached(s: Scope, key: string, make: () => Promise<any>) {
  let pr = s.cache.get(key);
  if (!pr) { pr = make(); s.cache.set(key, pr); }
  try {
    const r = await pr;
    if (r?.error && s.cache.get(key) === pr) s.cache.delete(key);
    return r;
  } catch (e) {
    if (s.cache.get(key) === pr) s.cache.delete(key);
    throw e;
  }
}

// دوال قراءة وحدها (stable في ترحيلها): لا تكتب شيئًا، فلا تُسقط المخزون. الاسم يُضاف بعد قراءة جسمها
export const READ_RPCS: ReadonlySet<string> = new Set(['eco_origin']);
// نداء دالة في النطاق: يُسقط المخزون كله (أثرها على الجداول غير معلوم)
export function batchedRpc(raw: (...a: any[]) => any): (...a: any[]) => any {
  return (...a: any[]) => { if (!READ_RPCS.has(String(a[0]))) scope()?.cache.clear(); return raw(...a); };
}

async function run(s: Scope, raw: (t: string) => any, table: string, calls: Call[]) {
  const names = calls.map(([m]) => m);
  if (names.some((m) => WRITES.has(m))) {
    // الكتابة تُسقط ما خُزّن من جدولها، فلا تُقرأ بعدها نسخة قديمة
    const drop = () => { for (const k of [...s.cache.keys()]) if (k.startsWith(`${table}|`)) s.cache.delete(k); };
    drop();
    // وبعد انتهائها أيضًا: قراءة متزامنة بدأت أثناء الكتابة قد تحمل ما قبلها
    try { return await replay(raw, table, calls); } finally { drop(); }
  }
  const sel = calls.find(([m]) => m === 'select');
  const counting = !!sel?.[1]?.[1];
  if (!sel || counting || !names.every((m) => SAFE.has(m) || SHARE_ONLY.has(m))) return await replay(raw, table, calls);
  const pid = calls.filter(([m, a]) => m === 'eq' && a[0] === 'participant_id');
  const one = pid.length === 1 && !names.some((m) => SHARE_ONLY.has(m)) && s.ids.has(String(pid[0][1][1])) ? String(pid[0][1][1]) : null;
  if (!one) {
    // قراءة متطابقة: مرة واحدة في النطاق، ولكل مستدعٍ نسخته
    const key = `${table}|${JSON.stringify(calls)}`;
    const r = await cached(s, key, () => Promise.resolve(replay(raw, table, calls)));
    return { ...r, data: clone(r.data) };
  }
  const rest = calls.filter((c) => c !== pid[0]);
  const terminal = rest.find(([m]) => m === 'maybeSingle' || m === 'single')?.[0] || null;
  const body = rest.filter(([m]) => m !== 'maybeSingle' && m !== 'single');
  const key = `${table}|batch|${JSON.stringify(body)}`;
  const got = await cached(s, key, () => fetchAll(s, raw, table, body));
  if (got.error) return { data: null, error: got.error, count: null, status: 400 };
  const rows = clone(got.by.get(one) || []).map((r: any) => { if (got.added) delete r.participant_id; return r; });
  // كما يرد PostgREST: أكثر من صف في maybeSingle خطأ PGRST116 لا الصف الأول
  if (terminal === 'maybeSingle') return rows.length <= 1 ? { data: rows[0] ?? null, error: null, status: 200 } : { data: null, error: { code: 'PGRST116', message: 'multiple rows returned for maybeSingle' }, status: 406 };
  if (terminal === 'single') return rows.length === 1 ? { data: rows[0], error: null, status: 200 } : { data: null, error: { code: 'PGRST116', message: 'single row expected' }, status: 406 };
  return { data: rows, error: null, count: rows.length, status: 200 };
}

// كل أعضاء النطاق بشرائح من BATCH_CHUNK، وعمود participant_id يُضاف إلى الأعمدة إن غاب ليُفرز به ثم يُحذف
async function fetchAll(s: Scope, raw: (t: string) => any, table: string, body: Call[]) {
  const cols = String(body.find(([m]) => m === 'select')?.[1]?.[0] ?? '*');
  const top = cols.replace(/\([^()]*(\([^()]*\)[^()]*)*\)/g, '');
  const added = !/(^|,)\s*(\*|participant_id)\s*(,|$)/.test(top);
  const calls: Call[] = body.map(([m, a]) => (m === 'select' ? [m, [added ? `${cols}, participant_id` : cols, ...a.slice(1)]] : [m, a]));
  const by = new Map<string, any[]>();
  for (let i = 0; i < s.list.length; i += BATCH_CHUNK) {
    const chunk = s.list.slice(i, i + BATCH_CHUNK);
    const r: any = await replay(raw, table, [...calls, ['in', ['participant_id', chunk]]]);
    if (r.error) return { error: r.error };
    let rows: any[] = r.data || [];
    // بلغت السقف: تُقرأ الشريحة لكل مشارك وحده، فلا يسقط صف
    if (rows.length >= MAX_ROWS) {
      rows = [];
      for (const id of chunk) {
        const x: any = await replay(raw, table, [...calls, ['eq', ['participant_id', id]]]);
        if (x.error) return { error: x.error };
        rows.push(...(x.data || []));
      }
    }
    for (const row of rows) { const k = String(row.participant_id); if (!by.has(k)) by.set(k, []); by.get(k)!.push(row); }
  }
  return { by, added, error: null };
}
