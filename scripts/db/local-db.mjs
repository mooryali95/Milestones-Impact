// بناء محلي لقاعدة البيانات في PGlite من اللقطة المودعة والترحيلات الأحدث من نقطتها (بلا أسرار).
// يستعمله snapshot.mjs --from-migrations وrls-audit.mjs --from-migrations.
import { readdirSync, readFileSync } from 'node:fs';
import { DATA_ONLY } from './data-only.mjs';

export const BASELINE = new URL('../../supabase/schema/baseline.sql', import.meta.url);
export const MIGRATIONS = new URL('../../supabase/migrations/', import.meta.url);
export const AS_OF_RE = /^-- as-of migration: (\S+)$/m;
export const committed = () => { try { return readFileSync(BASELINE, 'utf8'); } catch { return ''; } };
export const migrationNames = () => readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).map((f) => f.replace(/\.sql$/, '')).sort();

// ما توفره Supabase لكل مشروع قبل أي ترحيل (كما في baseline-schema.test.js)
export const PRELUDE = `create role anon; create role authenticated; create role service_role; create schema auth; create schema extensions;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql as 'select null::uuid';
  create function auth.role() returns text language sql as 'select null::text';
  create function auth.jwt() returns jsonb language sql as 'select null::jsonb';`;

// يعيد دالة استعلام q(sql) => rows، ومعها q.asOf آخر ترحيل طُبّق.
// fold: ترحيلات عند نقطة اللقطة أو قبلها لم تدخلها (دُمجت برقم أقدم من نقطة لقطة سبقتها)، تُطبَّق على اللقطة أولًا فتُطوى فيها.
// يحرس غيابها scripts/ops/baseline-folds-applied.test.js، والطي: node scripts/db/snapshot.mjs --from-migrations --fold <الاسم>
// apply: ملفات SQL لحالة في الحية لم يُنشئها ترحيل في هذا المستودع (منتج آخر في المشروع نفسه، كمنح المخطط)، تُطبَّق على
// اللقطة قبل الطي والترحيلات فتدخلها وتبقى فيها نقطةً ثابتة. الترحيل بعدها يغلبها.
// الدوال تبقى على افتراض Postgres (EXECUTE لـ PUBLIC ما لم يُسحب صراحةً) في كل بناء، وهو ما في الحية: الصلاحيات الافتراضية
// لمخطط بعينه (القسم 11 في introspect.sql) تضيف ولا تسحب ما لـ PUBLIC عمومًا. استنتاج سابق بعكس ذلك (LIVE_FUNCTION_DEFAULTS،
// #782) نزع PUBLIC من اثنتي عشرة دالة تملكه في الحية (فحص schema-check الليلي 47918764214) فأُزيل.
export async function localQuery({ after, fold = [], apply = [] } = {}) {
  const { PGlite } = await import('@electric-sql/pglite');
  const db = new PGlite();
  await db.exec(PRELUDE);
  const base = committed();
  await db.exec(base);
  const asOf = after || base.match(AS_OF_RE)?.[1];
  if (!asOf) throw new Error('اللقطة المودعة بلا سطر as-of؛ مرّر --after <اسم آخر ترحيل فيها>');
  const all = migrationNames();
  for (const n of fold) {
    if (!all.includes(n)) throw new Error(`--fold ${n}: لا ترحيل بهذا الاسم`);
    if (n > asOf) throw new Error(`--fold ${n}: بعد نقطة اللقطة (${asOf})، فيطبّقه البناء المحلي بلا طي`);
  }
  for (const f of apply) {
    try { await db.exec(readFileSync(f, 'utf8')); }
    catch (e) { throw new Error(`--apply ${f}: ${e.message}`); }
  }
  const pending = [...fold, ...all.filter((n) => n > asOf)];
  // ترحيلات بيانات محضة تُتخطى في البناء المحلي: القائمة في data-only.mjs (مشتركة مع سير التكامل)
  for (const n of pending) {
    if (DATA_ONLY.has(n)) continue;
    // ترحيل «-- migrate: no-transaction» يُطبَّق في الإنتاج خارج معاملة لفهارسه المتزامنة؛ exec في PGlite يلف النص كله
    // في معاملة ضمنية، فتُزال كلمة concurrently محليًا وحده (الفهرس الناتج هو نفسه، والقاعدة المحلية بلا تزامن)
    const raw = readFileSync(new URL(`${n}.sql`, MIGRATIONS), 'utf8');
    const sql = /^--\s*migrate:\s*no-transaction\b/m.test(raw) ? raw.replace(/\b(index|reindex[^;]*?)\s+concurrently\b/gi, '$1') : raw;
    try { await db.exec(sql); }
    catch (e) { throw new Error(`فشل تطبيق ${n} محليًا: ${e.message}`); }
    // كل ترحيل يُطبَّق في الإنتاج بجلسة مستقلة؛ دواله المؤقتة (pg_temp) لا تبقى للتالي
    await db.exec('discard temp').catch(() => {});
  }
  console.error(`بناء محلي: اللقطة (${asOf}) + ${pending.length} ترحيلًا`);
  const q = async (sql) => (await db.query(sql)).rows;
  // الطي لا يحرك النقطة: هي آخر ترحيل بعدها، أو هي نفسها
  q.asOf = pending.length > fold.length ? pending[pending.length - 1] : asOf;
  return q;
}

// القاعدة الحية عبر Management API (قراءة فقط بحسب الاستعلام)
export function liveQuery(token, ref = process.env.SUPABASE_PROJECT_REF || 'eormhcupwgwpllhrfxxg') {
  return async (sql) => {
    const r = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query: sql }),
    });
    if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
    return r.json();
  };
}
