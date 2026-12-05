// حذف معيار التسكين بقفل الحفظ نفسه (D07): أثناء دفعة جارية لا يحذفه إلا المدير الأعلى بتعليل مكتوب،
// والصف المحذوف يُسجَّل في «قبل» السجل فلا تضيع النسخة السابقة
import './_test_env.ts';
import { assertEquals } from 'jsr:@std/assert@1.0.19';
const { db, Fail } = await import('./core.ts');
const { remove } = await import('./admin.ts');

type Row = Record<string, any>;
function install(tables: Record<string, Row[]>) {
  const from = (table: string) => {
    const filters: ((r: Row) => boolean)[] = [];
    let mode: 'select' | 'insert' | 'delete' = 'select';
    let payload: any = null;
    let single = false;
    const run = () => {
      const rows = tables[table] ||= [];
      if (mode === 'insert') { rows.push(...(Array.isArray(payload) ? payload : [payload])); return { data: null, error: null }; }
      const out = rows.filter((r) => filters.every((f) => f(r)));
      if (mode === 'delete') { tables[table] = rows.filter((r) => !out.includes(r)); return { data: out, error: null }; }
      return { data: single ? out[0] ?? null : out, error: null };
    };
    const q: any = new Proxy({}, {
      get: (_t, k: string) => {
        if (k === 'then') return (ok: any, bad: any) => Promise.resolve(run()).then(ok, bad);
        if (k === 'insert') return (x: any) => { mode = 'insert'; payload = x; return q; };
        if (k === 'delete') return () => { mode = 'delete'; return q; };
        if (k === 'eq') return (c: string, v: unknown) => { filters.push((r) => (r[c] ?? null) === v); return q; };
        if (k === 'in') return (c: string, vs: unknown[]) => { filters.push((r) => vs.includes(r[c])); return q; };
        if (k === 'maybeSingle' || k === 'single') return () => { single = true; return q; };
        return () => q;   // lte وor وlimit: الدفعة في الجدول جارية أصلًا
      },
    });
    return q;
  };
  const prev = { from: (db as any).from };
  Object.assign(db as any, { from });
  return () => Object.assign(db as any, prev);
}

const today = new Date().toISOString().slice(0, 10);
const world = () => ({
  placement_model: [{ id: 1, w_knowledge: 0.3, w_skill: 0.3, w_behavior: 0.4, min_intermediate: 50 }],
  cohorts: [{ name: 'الدفعة الأولى', status: 'running', starts_on: '2020-01-01', ends_on: null }],
  audit_log: [] as Row[],
});
const admin = { email: 'a@x.sa', role: 'admin', method: 'passkey' } as any;
const sup = { email: 's@x.sa', role: 'super_admin', method: 'passkey' } as any;
const codeOf = async (f: () => Promise<unknown>) => { try { await f(); return 'ok'; } catch (e) { return e instanceof Fail ? (e as any).code : String(e); } };

Deno.test('D07: حذف معيار التسكين أثناء دفعة جارية مقفل كحفظه، والسجل يحفظ الصف السابق', async () => {
  const t = world();
  const restore = install(t);
  try {
    // مدير عادي، ثم مدير أعلى بلا تعليل: مرفوضان والمعيار باقٍ
    assertEquals(await codeOf(() => remove(admin, { entity: 'placement_model', id: 1, reason: 'سبب مكتوب كافٍ للتغيير' })), 'cohort_running');
    assertEquals(await codeOf(() => remove(sup, { entity: 'placement_model', id: 1 })), 'cohort_running');
    assertEquals(t.placement_model.length, 1);
    assertEquals(t.audit_log.length, 0);
    // المدير الأعلى بتعليل: يُحذف، والسجل يحمل الصف السابق والتغيير الجاري
    assertEquals(await codeOf(() => remove(sup, { entity: 'placement_model', id: 1, reason: 'تصحيح خطأ في الأوزان بعد المراجعة' })), 'ok');
    assertEquals(t.placement_model.length, 0);
    const del = t.audit_log.find((r) => r.action === 'placement_model.delete');
    assertEquals(del?.before?.w_behavior, 0.4);
    assertEquals(del?.before?.id, 1);
    const run = t.audit_log.find((r) => r.action === 'placement_model.running-change');
    assertEquals(run?.after?.reason, 'الدفعة الأولى: تصحيح خطأ في الأوزان بعد المراجعة');
  } finally { restore(); }
});

Deno.test('D07: بلا دفعة جارية يبقى الحذف للمدير كما كان، ويُسجَّل الصف السابق', async () => {
  const t = { ...world(), cohorts: [{ name: 'قديمة', status: 'running', starts_on: '2020-01-01', ends_on: '2020-02-01' }] };
  const restore = install(t);
  try {
    assertEquals(today > '2020-02-01', true);
    assertEquals(await codeOf(() => remove(admin, { entity: 'placement_model', id: 1 })), 'ok');
    assertEquals(t.placement_model.length, 0);
    assertEquals(t.audit_log[0].before?.min_intermediate, 50);
    assertEquals(t.audit_log.some((r) => r.action === 'placement_model.running-change'), false);
  } finally { restore(); }
});

Deno.test('حذف جهة: السجل يحفظ صفها السابق بلا بيانات التواصل الشخصية', async () => {
  const t: Record<string, Row[]> = {
    organizations: [{ id: 'o1', name: 'جهة', logo: 'l.png', contact_name: 'فلان', contact_email: 'f@x.sa', contact_phone: '0500', status: 'active' }],
    participants: [], reports: [], audit_log: [],
  };
  const restore = install(t);
  try {
    assertEquals(await codeOf(() => remove(sup, { entity: 'organizations', id: 'o1' })), 'ok');
    assertEquals(t.organizations.length, 0);
    const del = t.audit_log.find((r) => r.action === 'organizations.delete');
    assertEquals(del?.before?.name, 'جهة');
    assertEquals(['contact_name', 'contact_email', 'contact_phone'].filter((k) => k in (del?.before || {})), []);
  } finally { restore(); }
});
