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

// الافتراض العام المستنتج في الحية: الدالة التي ينشئها ترحيل لا يملكها PUBLIC. فحص schema-check الليلي (47817028005) وجد كل
// كتلة دالة في اللقطة تمنح PUBLIC مختلفة عن الحية (عشر دوال محفزات في leaders لم يسحبها أي ترحيل، وplanner_guard_owner)،
// وPUBLIC يُقرأ من نص ACL نفسه في introspect.sql. استنتاج لا قراءة مباشرة (pg_default_acl العام خارج القسم 11)، فيطبقه
// توليد اللقطة وحده (snapshot.mjs) لتطابق الحية. أما rls-audit.mjs وdefiner-privileges.mjs بـ --from-migrations فيبقيان على
// افتراض Postgres الأسوأ (EXECUTE لـ PUBLIC)، فدالة SECURITY DEFINER جديدة بلا سحب صريح تُكشف في CI ولو خاب الاستنتاج.
export const LIVE_FUNCTION_DEFAULTS = 'alter default privileges for role postgres revoke execute on functions from public;';

// يعيد دالة استعلام q(sql) => rows، ومعها q.asOf آخر ترحيل طُبّق.
// fold: ترحيلات عند نقطة اللقطة أو قبلها لم تدخلها (دُمجت برقم أقدم من نقطة لقطة سبقتها)، تُطبَّق على اللقطة أولًا فتُطوى فيها.
// يحرس غيابها scripts/ops/baseline-folds-applied.test.js، والطي: node scripts/db/snapshot.mjs --from-migrations --fold <الاسم>
// liveDefaults: يطبّق LIVE_FUNCTION_DEFAULTS (توليد اللقطة وحده)؛ بدونه يبقى افتراض Postgres الأسوأ لفحوص الأمان.
export async function localQuery({ after, fold = [], liveDefaults = false } = {}) {
  const { PGlite } = await import('@electric-sql/pglite');
  const db = new PGlite();
  await db.exec(PRELUDE);
  if (liveDefaults) await db.exec(LIVE_FUNCTION_DEFAULTS);
  const base = committed();
  await db.exec(base);
  const asOf = after || base.match(AS_OF_RE)?.[1];
  if (!asOf) throw new Error('اللقطة المودعة بلا سطر as-of؛ مرّر --after <اسم آخر ترحيل فيها>');
  const all = migrationNames();
  for (const n of fold) {
    if (!all.includes(n)) throw new Error(`--fold ${n}: لا ترحيل بهذا الاسم`);
    if (n > asOf) throw new Error(`--fold ${n}: بعد نقطة اللقطة (${asOf})، فيطبّقه البناء المحلي بلا طي`);
  }
  const pending = [...fold, ...all.filter((n) => n > asOf)];
  // ترحيلات بيانات محضة تُتخطى في البناء المحلي: القائمة في data-only.mjs (مشتركة مع سير التكامل)
  for (const n of pending) {
    if (DATA_ONLY.has(n)) continue;
    try { await db.exec(readFileSync(new URL(`${n}.sql`, MIGRATIONS), 'utf8')); }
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
