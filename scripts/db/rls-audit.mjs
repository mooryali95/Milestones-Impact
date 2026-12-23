// فحص RLS والصلاحيات المباشرة لكل جدول في المخططات المكشوفة (قراءة فقط):
//   node scripts/db/rls-audit.mjs --from-migrations         على اللقطة المبنية من الترحيلات (PGlite، بلا أسرار) — في CI
//   SUPABASE_ACCESS_TOKEN=... node scripts/db/rls-audit.mjs   على القاعدة الحية — ليليًا في schema-check.yml
//
// المخطط المكشوف: public وleaders دائمًا، وكل مخطط آخر يملك فيه anon أو authenticated صلاحية USAGE،
// عدا sspdf (مجمّد، D13) ومخططات النظام وSupabase. القواعد:
//   no-rls            جدول (أو جدول مقسّم) بلا RLS مفعّلة
//   rls-bypass-grant  منح anon أو authenticated صلاحية TRUNCATE أو REFERENCES أو TRIGGER (لا تخضع لـ RLS)
//   grant-no-policy   منح anon أو authenticated صلاحية على جدول لا سياسة فيه تنطبق على ذلك الدور (منح غير مقصود)
//   view-grant        عرض يملك عليه anon أو authenticated صلاحية وليس security_invoker (يتجاوز RLS الجداول تحته)
//   foreign-grant     جدول أجنبي عليه أي منح لـ anon أو authenticated (لا تنطبق عليه RLS أصلًا)
//   sequence-grant    تسلسل يملك عليه anon أو authenticated USAGE أو UPDATE (يُقرأ أو يُقدَّم)
//   definer-exposed   دالة SECURITY DEFINER ينفذها anon أو authenticated (تتجاوز RLS عبر /rpc) أو بلا search_path مثبت
//   fn-search-path    دالة عادية (ليست SECURITY DEFINER) بلا search_path مثبت: اسم غير مؤهل فيها يُحل بمسار المستدعي
// الاستثناءات في rls-audit-allow.json بالاسم والقاعدة وسبب لكل منها؛ استثناء لا يطابق مخالفة قائمة يُفشل الفحص.
//
// ما يملكه المخطِّط (planner-owned.mjs، مستودع آخر على القاعدة نفسها) يُعرض في قسمه ولا يُفشل، عدا حدود الأمان هذه:
//   planner-anon-exec        دالة SECURITY DEFINER له ينفذها anon (استثناء definer-exposed لا يكفيها)، عدا دوال المحفزات: لا تُستدعى مباشرة
//   planner-definer-leaders  دالة SECURITY DEFINER له يذكر جسمها أو مسارها المخطط leaders (لا يقبل استثناءً)
//   planner-definer-reach    دالة SECURITY DEFINER له يقرأ جسمها أو يكتب علاقة ليست planner_* ولا في auth؛ الاستثناء بالوجهة
//                            نفسها في reaches، فوجهة جديدة تُفشل. ومثله نداء دالة تبلغ leaders أو مخزن الأسرار بما ليس للمستدعي
//                            مباشرة (الوجهة اسمها: public.eco_ref())، إن نفذ دالته anon أو authenticated أو كانت دالة محفز
//   planner-dynamic-sql      دالة SECURITY DEFINER له ينفذها anon أو authenticated وفيها execute لأمر لا يُقرأ كله من نصها
//   planner-trigger-outside  محفز باسمه أو بدالته على جدول ليس له (وauth خارجها: محفز الحساب الجديد)
//   no-rls                   جدول له بلا RLS يملك عليه anon أو authenticated أي صلاحية، ومثله view-grant وforeign-grant
// استثناء لكائن له قائم في الحية وحدها يحمل "live_only": true، فلا يُعد معطوبًا في البناء المحلي الذي لا يحمل الكائن.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { callReach, definerReach, isPlanner, plannerSql } from './planner-owned.mjs';

export const ROLES = ['anon', 'authenticated'];
export const BYPASS = ['TRUNCATE', 'REFERENCES', 'TRIGGER'];
export const SKIP_SCHEMAS = ['sspdf', 'information_schema', 'auth', 'extensions', 'storage', 'graphql', 'graphql_public',
  'realtime', 'vault', 'pgsodium', 'pgsodium_masks', 'net', 'cron', 'pgbouncer', 'supabase_functions', 'supabase_migrations', '_realtime', '_analytics'];

const list = (a) => a.map((x) => `'${x}'`).join(',');
// صف لكل علاقة: الاسم، النوع، RLS، الصلاحيات الممنوحة لكل دور، والأدوار التي تنطبق عليها سياسة
export const QUERY = `
with sch as (
  select n.oid, n.nspname from pg_namespace n
  where n.nspname not like 'pg\\_%' and n.nspname not in (${list(SKIP_SCHEMAS)})
    and (n.nspname in ('public','leaders') or exists (select 1 from pg_roles r where r.rolname in (${list(ROLES)}) and has_schema_privilege(r.oid, n.oid, 'USAGE')))
)
select sch.nspname as schema, c.relname as name, c.relkind::text as kind, c.relrowsecurity as rls,
  coalesce(array_to_string(c.reloptions, ','), '') as options,
  (select coalesce(json_agg(json_build_object('role', g.grantee, 'privilege', g.privilege_type)), '[]'::json)
     from information_schema.role_table_grants g
     where g.table_schema = sch.nspname and g.table_name = c.relname and g.grantee in (${list(ROLES)}))::text as grants,
  (select coalesce(json_agg(distinct rl), '[]'::json) from pg_policies p, unnest(p.roles) rl
     where p.schemaname = sch.nspname and p.tablename = c.relname)::text as policy_roles,
  (case when c.relkind = 'S' then (select coalesce(json_agg(json_build_object('role', r.rolname, 'privilege', pr)), '[]'::json)
     from pg_roles r, unnest(array['USAGE','SELECT','UPDATE']) pr
     where r.rolname in (${list(ROLES)}) and has_sequence_privilege(r.oid, c.oid, pr)) else '[]'::json end)::text as seq_grants,
  (case when c.relkind in ('r','p') and ${plannerSql('sch.nspname', 'c.relname')} then (select coalesce(json_agg(r.rolname), '[]'::json) from pg_roles r
     where r.rolname in (${list(ROLES)}) and (has_table_privilege(r.oid, c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
       or has_any_column_privilege(r.oid, c.oid, 'SELECT,INSERT,UPDATE,REFERENCES'))) else '[]'::json end)::text as reach_roles
from pg_class c join sch on sch.oid = c.relnamespace
where c.relkind in ('r','p','v','m','f','S')
  and not exists (select 1 from pg_depend d where d.objid = c.oid and d.deptype = 'e')
order by 1, 2`;

// صف لكل دالة في المخططات المكشوفة (عدا دوال الامتدادات)، ومعه هل هي SECURITY DEFINER
export const FUNC_QUERY = `
with sch as (
  select n.oid, n.nspname from pg_namespace n
  where n.nspname not like 'pg\\_%' and n.nspname not in (${list(SKIP_SCHEMAS)})
    and (n.nspname in ('public','leaders') or exists (select 1 from pg_roles r where r.rolname in (${list(ROLES)}) and has_schema_privilege(r.oid, n.oid, 'USAGE')))
)
select sch.nspname as schema, p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' as name, 'fn' as kind,
  (select coalesce(json_agg(r.rolname), '[]'::json) from pg_roles r
     where r.rolname in (${list(ROLES)}) and has_function_privilege(r.oid, p.oid, 'EXECUTE'))::text as exec_roles,
  exists (select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) cfg where cfg like 'search_path=%') as search_path,
  p.prosecdef as definer, p.prorettype = 'pg_catalog.trigger'::regtype as trigger_fn,
  (select substr(cfg, 13) from unnest(p.proconfig) cfg where cfg like 'search_path=%' limit 1) as path,
  case when p.prosecdef and ${plannerSql('sch.nspname', 'p.proname')} then case when p.prosqlbody is null then p.prosrc else pg_get_functiondef(p.oid) end end as body
from pg_proc p join sch on sch.oid = p.pronamespace
where not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
order by 1, 2`;

// ما ليس للمخطِّط من العلاقات في كل المخططات، ليُعرف منه ما تبلغه دواله
export const CATALOG_QUERY = `
select n.nspname || '.' || c.relname as id from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind in ('r','p','v','m','f') and n.nspname not like 'pg\\_%' and n.nspname not in ('information_schema', 'auth')
  and not ${plannerSql('n.nspname', 'c.relname')}
order by 1`;

// أجسام الدوال التي قد تناديها دالة للمخطِّط: دوالنا ودواله، بلا دوال الامتدادات والنظام
export const FUNCTION_CATALOG_QUERY = `
select n.nspname || '.' || p.proname as id, p.prosecdef as definer,
  (select coalesce(json_agg(r.rolname), '[]'::json) from pg_roles r
     where r.rolname in (${list(ROLES)}) and has_function_privilege(r.oid, p.oid, 'EXECUTE'))::text as exec_roles,
  (select substr(cfg, 13) from unnest(p.proconfig) cfg where cfg like 'search_path=%' limit 1) as path,
  case when p.prosqlbody is null then p.prosrc else pg_get_functiondef(p.oid) end as body
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where p.prokind in ('f', 'p') and n.nspname not like 'pg\\_%' and n.nspname not in (${list(SKIP_SCHEMAS.filter((s) => s !== 'sspdf'))})
  and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
order by 1`;

// محفزات المخطِّط (باسمها أو بدالتها) على جداول ليست له
export const TRIGGER_QUERY = `
select n.nspname as schema, c.relname as name, 'tg' as kind, t.tgname as trigger, fn.nspname || '.' || p.proname as fn
from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace
  join pg_proc p on p.oid = t.tgfoid join pg_namespace fn on fn.oid = p.pronamespace
where not t.tgisinternal and n.nspname <> 'auth' and (${plannerSql('fn.nspname', 'p.proname')} or starts_with(t.tgname::text, 'planner_'))
  and not ${plannerSql('n.nspname', 'c.relname')}
order by 1, 2, 4`;

const parse = (v) => (typeof v === 'string' ? JSON.parse(v) : v || []);

// قواعد تُفشل ولو كان الكائن للمخطِّط؛ وما سواها عليه ملاحظة في قسمه
export const PLANNER_FAILS = ['planner-anon-exec', 'planner-definer-leaders', 'planner-definer-reach', 'planner-dynamic-sql', 'planner-trigger-outside', 'view-grant', 'foreign-grant'];

function plannerFindings(r, id, catalog, calls) {
  const out = [];
  if (r.kind !== 'fn' || r.definer === false) return out;
  // دالة المحفز لا تُستدعى مباشرة ولا عبر /rpc (ترفضها Postgres)، فمنحها ملاحظة لا انكشاف
  const exec = parse(r.exec_roles);
  if (exec.includes('anon')) out.push(r.trigger_fn
    ? { id, rule: 'planner-anon-trigger', detail: 'anon: EXECUTE على دالة محفز للمخطِّط لا تحتاجه: يُسحب في ترحيل المخطِّط' }
    : { id, rule: 'planner-anon-exec', detail: 'anon: EXECUTE على دالة SECURITY DEFINER للمخطِّط' });
  const reach = definerReach(r.body, { catalog, fns: calls.fns, searchPath: r.path || '' });
  if (reach.leaders) out.push({ id, rule: 'planner-definer-leaders', detail: 'دالة SECURITY DEFINER للمخطِّط تبلغ المخطط leaders' });
  for (const target of reach.relations) out.push({ id, rule: 'planner-definer-reach', target, detail: `دالة SECURITY DEFINER للمخطِّط تبلغ ${target}` });
  // نداء دالة: يُفشل ما يصل به العميل إلى leaders أو الأسرار، ونداء غيره من دوالنا ملاحظة. ودالة المحفز يشغّلها العميل بكتابته
  for (const c of reach.calls) {
    if ((exec.length || r.trigger_fn) && calls.reaches(c, exec.length ? exec : ['authenticated'])) {
      out.push({ id, rule: 'planner-definer-reach', target: `${c}()`, detail: `دالة SECURITY DEFINER للمخطِّط تبلغ leaders أو مخزن الأسرار عبر ${c}()` });
    } else if (!isPlanner(...c.split('.'))) out.push({ id, rule: 'planner-definer-call', detail: `تنادي ${c}() بصلاحية مالكها` });
  }
  if (reach.opaque) out.push({ id, rule: exec.length && !r.trigger_fn ? 'planner-dynamic-sql' : 'planner-dynamic-note', detail: 'SQL مركّب في دالة SECURITY DEFINER، فلا يُعرف كل ما تبلغه من نصها' });
  return out;
}

// المنطق المحض: يعيد { violations, unused, planner } بعد تطبيق الاستثناءات. planner ملاحظات قسم المخطِّط، لا تُفشل.
// catalog مجموعة 'مخطط.علاقة' لما ليس للمخطِّط، وfunctions صفوف FUNCTION_CATALOG_QUERY، وlive هل الصفوف من القاعدة الحية (live_only)
export function audit(rows, allow = {}, { catalog = new Set(), functions = [], live = true } = {}) {
  const found = [];
  const calls = callReach(functions.map((f) => ({ ...f, exec_roles: parse(f.exec_roles) })), catalog);
  for (const r of rows) {
    if (r.kind === 'tg') {
      found.push({ id: `${r.schema}.${r.name}.${r.trigger}`, rule: 'planner-trigger-outside', detail: `محفز للمخطِّط (${r.fn}) على جدول ليس له` });
      continue;
    }
    if (isPlanner(r.schema, r.name)) found.push(...plannerFindings(r, `${r.schema}.${r.name}`, catalog, calls));
    const id = `${r.schema}.${r.name}`;
    const grants = parse(r.grants);
    const policyRoles = parse(r.policy_roles);
    const isTable = r.kind === 'r' || r.kind === 'p';
    if (r.kind === 'fn' && r.definer === false) {
      // دالة عادية تعمل بصلاحية مستدعيها: لا تتجاوز RLS، فيكفيها مسار بحث مثبت
      if (!r.search_path) found.push({ id, rule: 'fn-search-path', detail: 'دالة بلا search_path مثبت' });
    } else if (r.kind === 'fn') {
      const exec = parse(r.exec_roles);
      if (exec.length) found.push({ id, rule: 'definer-exposed', detail: `${exec.join(', ')}: EXECUTE على دالة SECURITY DEFINER` });
      if (!r.search_path) found.push({ id, rule: 'definer-exposed', detail: 'SECURITY DEFINER بلا search_path مثبت' });
    } else if (r.kind === 'f') {
      const roles = [...new Set(grants.map((g) => g.role))].sort();
      if (roles.length) found.push({ id, rule: 'foreign-grant', detail: `${roles.join(', ')} على جدول أجنبي (لا RLS)` });
    } else if (r.kind === 'S') {
      const bad = parse(r.seq_grants).filter((g) => g.privilege === 'USAGE' || g.privilege === 'UPDATE');
      if (bad.length) found.push({ id, rule: 'sequence-grant', detail: [...new Set(bad.map((g) => `${g.role}: ${g.privilege}`))].sort().join('، ') });
    } else if (isTable) {
      if (!r.rls) found.push({ id, rule: 'no-rls', detail: 'RLS غير مفعّلة' });
      for (const role of ROLES) {
        const mine = [...new Set(grants.filter((g) => g.role === role).map((g) => g.privilege))].sort();
        if (!mine.length) continue;
        const bypass = mine.filter((p) => BYPASS.includes(p));
        if (bypass.length) found.push({ id, rule: 'rls-bypass-grant', detail: `${role}: ${bypass.join(', ')}` });
        if (r.rls && !policyRoles.includes(role) && !policyRoles.includes('public'))
          found.push({ id, rule: 'grant-no-policy', detail: `${role}: ${mine.join(', ')} بلا سياسة تنطبق عليه` });
      }
    } else {
      const invoker = /security_invoker=(true|on|1)/i.test(r.options || '');
      const roles = [...new Set(grants.map((g) => g.role))].sort();
      if (roles.length && !invoker) found.push({ id, rule: 'view-grant', detail: `${roles.join(', ')} على عرض ليس security_invoker` });
    }
  }
  const tables = allow.tables || {};
  const allowed = (v) => v.rule !== 'planner-definer-leaders' && (tables[v.id]?.rules || []).includes(v.rule)
    && (!v.target || (tables[v.id].reaches || []).includes(v.target));
  const byId = new Map(rows.map((r) => [`${r.schema}.${r.name}`, r]));
  const fails = (v) => {
    const r = byId.get(v.id);
    if (!r || !isPlanner(r.schema, r.name) || PLANNER_FAILS.includes(v.rule)) return true;
    return v.rule === 'no-rls' && (parse(r.reach_roles).length > 0 || parse(r.grants).length > 0);
  };
  const open = found.filter((v) => !allowed(v));
  const violations = open.filter(fails);
  const planner = open.filter((v) => !fails(v));
  const unused = [];
  for (const [id, e] of Object.entries(tables)) {
    if (!e.reason) unused.push({ id, rule: '*', detail: 'استثناء بلا سبب' });
    if (e.live_only && !id.startsWith('public.planner_')) unused.push({ id, rule: '*', detail: 'live_only للمخطِّط وحده' });
    else if (e.live_only && !live && !byId.has(id)) continue;
    for (const target of e.reaches || []) if (!found.some((v) => v.id === id && v.target === target)) unused.push({ id, rule: 'planner-definer-reach', detail: `وجهة ${target} لا تبلغها الدالة` });
    for (const rule of e.rules || []) if (!found.some((v) => v.id === id && v.rule === rule)) unused.push({ id, rule, detail: 'استثناء لا يطابق مخالفة قائمة' });
  }
  const needsDecision = Object.entries(tables).filter(([, e]) => e.needs_decision).map(([id]) => id);
  return { violations, unused, needsDecision, planner, checked: rows.length };
}

export const loadAllow = (path = fileURLToPath(new URL('./rls-audit-allow.json', import.meta.url))) => JSON.parse(readFileSync(path, 'utf8'));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { localQuery, liveQuery } = await import('./local-db.mjs');
  let q;
  const live = !process.argv.includes('--from-migrations');
  if (!live) q = await localQuery();
  else {
    const token = process.env.SUPABASE_ACCESS_TOKEN;
    if (!token) { console.error('SUPABASE_ACCESS_TOKEN مطلوب (أو استعمل --from-migrations للبناء المحلي)'); process.exit(2); }
    q = liveQuery(token);
  }
  const rows = [...(await q(QUERY)), ...(await q(FUNC_QUERY)), ...(await q(TRIGGER_QUERY))];
  const catalog = new Set((await q(CATALOG_QUERY)).map((r) => r.id));
  const { violations, unused, needsDecision, planner, checked } = audit(rows, loadAllow(), { catalog, functions: await q(FUNCTION_CATALOG_QUERY), live });
  for (const v of violations) console.log(`مخالفة [${v.rule}] ${v.id}: ${v.detail}`);
  for (const v of unused) console.log(`استثناء معطوب [${v.rule}] ${v.id}: ${v.detail}`);
  if (needsDecision.length) console.log(`::warning::استثناءات تحتاج قرار المالك: ${needsDecision.join('، ')}`);
  if (planner.length) {
    console.log(`── قسم المخطِّط (public.planner_*، مستودع آخر): ${planner.length} ملاحظة، للعلم ولا تُفشل الفحص ──`);
    for (const v of planner) console.log(`ملاحظة [${v.rule}] ${v.id}: ${v.detail}`);
    console.log(`::warning::المخطِّط: ${planner.length} ملاحظة على صلاحيات كائناته في القاعدة المشتركة، لا تُفشل الفحص (التفصيل في السجل)`);
  }
  const ok = !violations.length && !unused.length;
  console.log(ok ? `فحص RLS نظيف: ${checked} علاقة ودالة في المخططات المكشوفة` : `فحص RLS فشل: ${violations.length} مخالفة، ${unused.length} استثناء معطوب`);
  process.exit(ok ? 0 : 1);
}
