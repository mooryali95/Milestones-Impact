#!/usr/bin/env node
// ════════════════════════════════════════════════════════════════
// جولة التحقق على الإنتاج (البند 2، قرار المالك 2026-11-28): حسابات تجريبية موسومة تمر بالرحلة كاملة عبر الدوال الحقيقية،
// ثم تُحذف كلها، نجحت الجولة أو فشلت، ويُتحقق باستعلام أن لا أثر بقي.
// ════════════════════════════════════════════════════════════════
// يشغّله سير prod-tour.yml يدويًا وحده (workflow_dispatch في بيئة backup، انظر رأس السير). على غرار scripts/integration/golden.mjs:
// الصفوف تُزرع بـpsql والطلبات تمر بالدوال المنشورة (leaders-api وadmin-api وuser-api) لا بمحاكاة.
//
//   node scripts/ops/prod-tour.mjs --dry-run          الخطة وحدها: لا اتصال بالقاعدة ولا بالدوال
//   node scripts/ops/prod-tour.mjs --dry-run --preflight   والخطة مع فحص قراءة فقط: المتغيرات موجودة وselect 1 ينجح، بلا كتابة
//   node scripts/ops/prod-tour.mjs [--run-id=<id>]    الجولة كاملة ثم الحذف والتحقق
//   node scripts/ops/prod-tour.mjs --cleanup-only=tour-<id>   حذف بقايا جولة سابقة بوسمها، ثم التحقق
//
// المتغيرات: SUPABASE_DB_URL، SUPABASE_SERVICE_ROLE_KEY (مستخدمو Auth)، LEADERS_TOKEN_PEPPER (نسخة من سر الدالة: جلسات
// المشارك والمنسق وروابط المقيّم تُحفظ هاشًا مملحًا به، ولا دخول للحسابات التجريبية بغيره)، SUPABASE_ANON (المفتاح العام).
//
// العزل عن الحقيقي:
// - كل بريد على demo.milestone-impact.org: sendMail في leaders-api لا يرسل إلى هذا النطاق أبدًا (core.ts isDemoMail)،
//   فلا رسالة تخرج لعنوان حقيقي. وحساب الإدارة التجريبي يُزرع بجلسة مباشرة فلا يمر بدخول admin-api البريدي.
// - المشاركان is_test (قرار المالك 2026-11-11، counting.ts counted): خارج الإحصاءات وأعداد الجهات ولوحتها، وحسابان عاديان
//   في الرحلة. لا is_demo: حساب العرض محجوب عن rater.invite وغيره (DEMO_BLOCKED) فلا تكتمل به الرحلة.
// - لا صف في سجل الموافقات المجمّد (consent_events، لا يُحذف منه بمفتاح ولا بغيره): الموافقة تُزرع في صف المشارك نفسه
//   (consented_at وconsent_version = POLICY_VERSION من labels.js) فلا تُستدعى consent.accept، ويُعد أي صف في السجل لمعرّفات
//   الجولة أثرًا باقيًا يُفشل التشغيل. والمنسق لا يحتاج موافقة لـcoord.me (consent_needed علامة لا بوابة).
// - كل اسم يبدأ بـ[tour-<id>] وكل بريد بـtour-<id>-، والحذف يبدأ من هذا الوسم وحده (ROOTS)، ثم يتبع المفاتيح
//   الأجنبية من فهرس القاعدة نفسها (pg_constraint) فيحذف الأبناء قبل الآباء.
// رمز الخروج: 0 الجولة سليمة والحذف تام، 1 فحص فشل أو بقي أثر، 2 خطأ في الاستدعاء.
import { createHash, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PROJECT_REF, FUNCTION_REGION } from './smoke.mjs';
import { POLICY_VERSION } from '../../supabase/functions/leaders-api/labels.js';

export const MAIL_DOMAIN = 'demo.milestone-impact.org';   // = DEMO_MAIL_DOMAIN في leaders-api/core.ts
export const ORIGIN = 'https://leaders.sunkvalue.com';
const TAG_RE = /^tour-[a-z0-9]{4,32}$/;

// ── الوسم ──
export function tagFor(runId) {
  const tag = `tour-${String(runId || '').toLowerCase().replace(/[^a-z0-9]/g, '')}`;
  if (!TAG_RE.test(tag)) throw new Error(`وسم غير صالح: ${tag}`);
  return tag;
}
export const assertTag = (tag) => { if (!TAG_RE.test(String(tag))) throw new Error(`وسم غير صالح: ${tag}`); return tag; };
export const emailFor = (tag, who) => `${assertTag(tag)}-${who}@${MAIL_DOMAIN}`;
export const nameFor = (tag, label) => `[${assertTag(tag)}] ${label}`;
export const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
// نمط LIKE للوسم: الشرطة السفلية والنسبة لا تقعان في الوسم (TAG_RE)، فالنمط حرفي
export const emailLike = (tag) => q(`${assertTag(tag)}-%@${MAIL_DOMAIN}`);
export const nameLike = (tag) => q(`[${assertTag(tag)}] %`);
// كل ما يرفع رمز الحذف إليه بوسم. جداول غير موجودة تُتخطى (to_regclass)
export const ROOTS = [
  { table: 'leaders.participants', where: (t) => `lower(email) like ${emailLike(t)}` },
  { table: 'leaders.org_coordinators', where: (t) => `lower(email) like ${emailLike(t)}` },
  { table: 'leaders.raters', where: (t) => `lower(email) like ${emailLike(t)}` },
  { table: 'leaders.experts', where: (t) => `lower(email) like ${emailLike(t)}` },
  { table: 'leaders.email_challenges', where: (t) => `lower(email) like ${emailLike(t)}` },
  { table: 'leaders.cohorts', where: (t) => `name like ${nameLike(t)}` },
  { table: 'leaders.organizations', where: (t) => `name like ${nameLike(t)}` },
  { table: 'public.admin_users', where: (t) => `lower(email) like ${emailLike(t)}` },
];
// آثار نصية بلا مفتاح أجنبي: سجل التدقيق يحمل البريد أو المعرّف نصًا. سجلا التدقيق إلحاقيان بمشغّل يقبل الحذف بمفتاح
// الصيانة leaders.audit_maintenance وحده (20261114120000)، فكل حذف هنا يضبطه محليًا في معاملته، وشرطه صفوف الوسم وحدها
export const MAINT = "set local leaders.audit_maintenance = 'on'; ";
export const TRACES = [
  { table: 'leaders.audit_log', where: (t, ids) => `actor like ${emailLike(t)}${ids.length ? ` or actor in (${ids.map(q).join(',')}) or entity_id in (${ids.map(q).join(',')})` : ''}` },
  { table: 'public.admin_audit_log', where: (t) => `lower(user_email) like ${emailLike(t)}` },
  // سجل الموافقات مجمّد بلا مفتاح صيانة (20261107160000): الجولة لا تكتب فيه شيئًا، فأي صف لمعرّفاتها أثر باقٍ يُفشل التشغيل
  { table: 'leaders.consent_events', ledger: true, where: (t, ids) => (ids.length ? `subject_id in (${ids.map(q).join(',')})` : 'false') },
  // طابور البريد: ref نصي participant:<id> أو rater:<id> بلا مفتاح أجنبي، وعنوان المرسل إليه
  { table: 'leaders.mail_queue', where: (t, ids) => `lower(to_email) like ${emailLike(t)}${ids.length ? ` or ref in (${ids.flatMap((i) => [`participant:${i}`, `rater:${i}`]).map(q).join(',')})` : ''}` },
  // جلسة الإدارة: subject نص بلا مفتاح أجنبي إلى admin_users
  { table: 'public.api_sessions', where: (t, ids) => (ids.length ? `subject in (${ids.map(q).join(',')})` : 'false') },
];

// ── ترتيب الحذف ──
// edges: [{ child, column, parent, ref, action }] من pg_constraint (action: a بلا فعل، r تقييد، c تتالٍ، n تصفير، d افتراضي).
// keys: { table: عمود المفتاح الأساسي الواحد أو null }.
// db: { ids(table, key, where) ، values(table, key, ids, col) ، del(table, col, values) }.
// يكتشف كل صف يعتمد على صفوف الوسم (التصفير والافتراضي لا يمنعان الحذف فلا يُتبعان)، ثم يحذف الأبناء قبل الآباء.
export async function discover(db, edges, keys, roots) {
  const found = new Map();   // table -> Set(ids)
  const leaves = [];         // صفوف جداول بلا مفتاح واحد: تُحذف بعمود الربط
  const deps = new Map();    // parent -> Set(child)
  const add = (t, ids) => { const s = found.get(t) || new Set(); const fresh = ids.filter((i) => !s.has(i)); fresh.forEach((i) => s.add(i)); found.set(t, s); return fresh; };
  const queue = [];
  for (const r of roots) { const fresh = add(r.table, r.ids); if (fresh.length) queue.push([r.table, fresh]); }
  while (queue.length) {
    const [table, ids] = queue.shift();
    for (const e of edges.filter((x) => x.parent === table && (x.action === 'a' || x.action === 'r' || x.action === 'c'))) {
      const vals = e.ref === keys[table] ? ids : await db.values(table, keys[table], ids, e.ref);
      if (!vals.length) continue;
      if (e.child !== table) { const s = deps.get(table) || new Set(); s.add(e.child); deps.set(table, s); }
      const ck = keys[e.child];
      if (!ck) { leaves.push({ table: e.child, column: e.column, values: vals, parent: table }); continue; }
      const childIds = await db.ids(e.child, ck, `${e.column} in (${vals.map(q).join(',')})`);
      const fresh = add(e.child, childIds);
      if (fresh.length) queue.push([e.child, fresh]);
    }
  }
  return { found, leaves, deps };
}

// ترتيب الجداول: كل جدول بعد كل أبنائه (الإشارة إلى الجدول نفسه تُحذف في عبارة واحدة). حلقة بين جدولين مختلفين تُسقط الحذف
export function deleteOrder(found, deps) {
  const tables = [...found.keys()];
  const out = [];
  const state = new Map();
  const visit = (t, path) => {
    if (state.get(t) === 2) return;
    if (state.get(t) === 1) throw new Error(`حلقة مفاتيح أجنبية: ${[...path, t].join(' ← ')}`);
    state.set(t, 1);
    for (const c of deps.get(t) || []) if (c !== t && found.has(c)) visit(c, [...path, t]);
    state.set(t, 2);
    out.push(t);
  };
  for (const t of tables) visit(t, []);
  return out;
}

export async function purge(db, edges, keys, roots, log = () => {}) {
  const { found, leaves, deps } = await discover(db, edges, keys, roots);
  const order = deleteOrder(found, deps);
  const done = [];
  // الأوراق بلا مفتاح قبل كل شيء: أبناء لا أبناء لهم يُعرفون
  for (const l of leaves) { await db.del(l.table, l.column, l.values); done.push({ table: l.table, by: l.column, n: l.values.length }); log(`  حذف ${l.table} بـ${l.column}`); }
  for (const t of order) {
    const ids = [...found.get(t)];
    if (!ids.length) continue;
    await db.del(t, keys[t], ids);
    done.push({ table: t, by: keys[t], n: ids.length });
    log(`  حذف ${ids.length} من ${t}`);
  }
  return { done, found };
}

// ── الاتصال الفعلي ──
const API = `https://${PROJECT_REF}.supabase.co`;
export const FETCH_MS = 30_000;   // كل طلب بمهلة: طلب معلق لا يمنع finally من الحذف
export function psql(dbUrl) {
  return (sqlText) => execFileSync('psql', ['-At', '-q', '-v', 'ON_ERROR_STOP=1', dbUrl, '-c', sqlText], { maxBuffer: 64 << 20 }).toString().trim();
}
export function sqlAdapter(sql) {
  const rows = (s) => (s ? s.split('\n') : []);
  return {
    ids: async (table, key, where) => rows(sql(`select ${key}::text from ${table} where ${where}`)),
    values: async (table, key, ids, col) => rows(sql(`select distinct ${col}::text from ${table} where ${key}::text in (${ids.map(q).join(',')}) and ${col} is not null`)),
    del: async (table, col, values) => { for (const s of deleteStatements(table, col, values)) sql(`${MAINT}${s}`); },
  };
}
export const deleteStatements = (table, col, values) => {
  const out = [];
  for (let i = 0; i < values.length; i += 500) out.push(`delete from ${table} where ${col}::text in (${values.slice(i, i + 500).map(q).join(',')});`);
  return out;
};
// محوّل يجمع عبارات الحذف ولا ينفذها: تُنفذ كلها في معاملة واحدة (transaction)، فإما حذف تام وإما لا شيء
export function batchAdapter(sql) {
  const base = sqlAdapter(sql);
  const statements = [];
  return { ...base, statements, del: async (table, col, values) => { statements.push(...deleteStatements(table, col, values)); } };
}
export const transactionOf = (statements) => ['begin;', "set local leaders.audit_maintenance = 'on';", ...statements, 'commit;'].join('\n');
export function fkGraph(sql) {
  const edges = sql(`select n.nspname||'.'||cl.relname, a.attname, pn.nspname||'.'||pc.relname, af.attname, c.confdeltype
    from pg_constraint c join pg_class cl on cl.oid = c.conrelid join pg_namespace n on n.oid = cl.relnamespace
    join pg_class pc on pc.oid = c.confrelid join pg_namespace pn on pn.oid = pc.relnamespace
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    join pg_attribute af on af.attrelid = c.confrelid and af.attnum = c.confkey[1]
    where c.contype = 'f' and cardinality(c.conkey) = 1 and n.nspname in ('leaders', 'public') and pn.nspname in ('leaders', 'public')`)
    .split('\n').filter(Boolean).map((l) => { const [child, column, parent, ref, action] = l.split('|'); return { child, column, parent, ref, action }; });
  // ما لا يتبعه الحذف: مفتاح مركّب، أو ابن من مخطط آخر (storage وauth...) يشير إلى leaders أو public. إن أشار إلى جدول
  // مكتشف أُسقط الحذف قبل أي كتابة (unsupportedHits)
  const unsupported = sql(`select n.nspname||'.'||cl.relname, c.conname, pn.nspname||'.'||pc.relname, c.confdeltype
    from pg_constraint c join pg_class cl on cl.oid = c.conrelid join pg_namespace n on n.oid = cl.relnamespace
    join pg_class pc on pc.oid = c.confrelid join pg_namespace pn on pn.oid = pc.relnamespace
    where c.contype = 'f' and pn.nspname in ('leaders', 'public') and (cardinality(c.conkey) <> 1 or n.nspname not in ('leaders', 'public'))`)
    .split('\n').filter(Boolean).map((l) => { const [child, name, parent, action] = l.split('|'); return { child, name, parent, action }; });
  const keys = {};
  for (const l of sql(`select n.nspname||'.'||cl.relname, a.attname from pg_index i join pg_class cl on cl.oid = i.indrelid
    join pg_namespace n on n.oid = cl.relnamespace join pg_attribute a on a.attrelid = i.indrelid and a.attnum = i.indkey[0]
    where i.indisprimary and i.indnatts = 1 and n.nspname in ('leaders', 'public')`).split('\n').filter(Boolean)) { const [t, k] = l.split('|'); keys[t] = k; }
  return { edges, keys, unsupported };
}
export async function rootsOf(db, sql, keys, tag) {
  const out = [];
  for (const r of ROOTS) {
    if (sql(`select coalesce(to_regclass(${q(r.table)})::text, '')`) === '' || !keys[r.table]) continue;
    out.push({ table: r.table, ids: await db.ids(r.table, keys[r.table], r.where(tag)) });
  }
  return out;
}

// مستخدمو Auth بالوسم (حساب الإدارة التجريبي): يُقرؤون من القاعدة ويُحذفون بواجهة Auth الإدارية
const authIds = (sql, tag) => sql(`select id::text from auth.users where lower(email) like ${emailLike(tag)}`).split('\n').filter(Boolean);
async function authDelete(id, serviceKey) {
  const r = await fetch(`${API}/auth/v1/admin/users/${id}`, { method: 'DELETE', headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` }, signal: AbortSignal.timeout(FETCH_MS) });
  if (!r.ok && r.status !== 404) throw new Error(`حذف مستخدم Auth ${id}: HTTP ${r.status}`);
}

// الروابط غير المدعومة التي تشير إلى جدول مكتشف: الحذف يسقط عليها في منتصفه، فيُرفض قبل أي كتابة
export const unsupportedHits = (unsupported, found) => unsupported.filter((u) => found.has(u.parent) && u.action !== 'n' && u.action !== 'd');

export async function cleanup({ sql, tag, serviceKey, log = console.log }) {
  assertTag(tag);
  const errors = [];
  let done = [];
  let found = new Map();
  let ids = [];
  const exists = (t) => sql(`select coalesce(to_regclass(${q(t)})::text, '')`) !== '';
  const { edges, keys, unsupported } = fkGraph(sql);
  const base = sqlAdapter(sql);
  try {
    // الاكتشاف قراءة وحدها، ثم الحذف كله (الجذور والأبناء والآثار النصية) في معاملة واحدة
    const db = batchAdapter(sql);
    const roots = await rootsOf(base, sql, keys, tag);
    const r = await purge(db, edges, keys, roots, log);
    done = r.done; found = r.found;
    ids = [...new Set([...roots.flatMap((x) => x.ids), ...[...found.values()].flatMap((s) => [...s])])];
    const hits = unsupportedHits(unsupported, found);
    if (hits.length) throw new Error(`روابط لا يتبعها الحذف تشير إلى صفوف الجولة: ${hits.map((h) => `${h.child} (${h.name}) ← ${h.parent}`).join('، ')}`);
    const traces = TRACES.filter((t) => !t.ledger && exists(t.table)).map((t) => `delete from ${t.table} where ${t.where(tag, ids)};`);
    sql(transactionOf([...db.statements, ...traces]));
  } catch (e) { errors.push(String(e?.message || e)); log(`  تعذّر حذف القاعدة (لم يُحذف منها شيء): ${errors.at(-1)}`); }
  // مستخدمو Auth في محاولتهم المستقلة: يُحذفون أيًا كان مصير المعاملة (حساب الإدارة التجريبي لا يبقى قادرًا على الدخول)
  try { for (const id of authIds(sql, tag)) await authDelete(id, serviceKey); } catch (e) { errors.push(String(e?.message || e)); }
  // التحقق: لا صف بالوسم في الجذور، ولا صف مكتشف باقٍ بمعرّفه، ولا مستخدم Auth، ولا أثر نصي، ولا صف في سجل الموافقات
  const left = [];
  for (const r of await rootsOf(base, sql, keys, tag)) if (r.ids.length) left.push(`${r.table}: ${r.ids.length}`);
  for (const [t, s] of found) { const n = s.size ? (await base.ids(t, keys[t], `${keys[t]}::text in (${[...s].map(q).join(',')})`)).length : 0; if (n) left.push(`${t}: ${n}`); }
  const au = authIds(sql, tag).length; if (au) left.push(`auth.users: ${au}`);
  for (const t of TRACES) if (exists(t.table)) { const n = Number(sql(`select count(*) from ${t.table} where ${t.where(tag, ids)}`)); if (n) left.push(`${t.table}: ${n}`); }
  return { done: errors.length ? [] : done, left, error: errors.join('؛ ') || undefined };
}

// ── الجولة ──
export const PLAN = [
  'حساب إدارة تجريبي: مستخدم Auth + admin_users (admin) + جلسة مفتاح مرور مزروعة',
  'جهة [tour] ودفعة [tour] على برنامج الدفعة الافتراضية، ومنسق للجهة بجلسة',
  'مشاركان أ وب (is_test: خارج الإحصاءات) في الجهة والدفعة بجلستين، والموافقة مزروعة في صفهما (لا صف في سجل الموافقات المجمّد)',
  'لكل منهما: me، profile.save، القياس المبدئي كاملًا (get/answer/submit)، التسكين',
  'الاعتماد: admin.approve لكل منهما كما في لوحة الإدارة (لا مسار اعتماد للمنسق)، ثم me يُظهر الرحلة بعد الاعتماد',
  'الكتيب: handbook.toc بعد الاعتماد',
  'المقيّمان: أ يدعو مديره وب يدعو مديره (rater.invite)، وكل مقيّم يفتح رابطه ويرى صاحبه وحده',
  'العزل: ب لا يجيب عن قياس أ، وme لكل منهما لا يحمل الآخر، ومقيّم أ لا يرى ب ولا العكس، ولوحة المنسق وأعداد الجهة في admin.orgs لا تعدّ حسابي الاختبار، ومجموع الجهات الحقيقية لم يتغير',
  'البريد: لا صف في طابور البريد منذ بدء الجولة يخص معرّفاتها أو يذكر وسمها، إلا لعناوين demo التي لا يُرسل إليها',
  'خارج هذه الجولة: دورة 360 (f360.*) ووثيقة الختام، لأنهما يحتاجان دورة مفتوحة وقبول المستشار لقائمة المرشحين',
  'admin-api: me بجلسة الإدارة التجريبية · user-api: ping',
  'الحذف (finally): الجذور بالوسم ثم الأبناء بالمفاتيح الأجنبية، وسجل التدقيق، ومستخدمو Auth، ثم التحقق أن لا أثر',
];

function makeClient({ anon, fetchImpl = fetch }) {
  const fn = async (name, body, headers = {}) => {
    const r = await fetchImpl(`${API}/functions/v1/${name}?forceFunctionRegion=${FUNCTION_REGION}`, {
      method: 'POST', signal: AbortSignal.timeout(FETCH_MS), headers: { 'Content-Type': 'application/json', Origin: ORIGIN, apikey: anon, Authorization: `Bearer ${anon}`, ...headers }, body: JSON.stringify(body),
    });
    return { status: r.status, ...(await r.json().catch(() => ({}))) };
  };
  return { fn, call: (action, body = {}, token = null) => fn('leaders-api', { action, ...body, ...(token ? { token } : {}) }) };
}

export async function tour({ sql, tag, pepper, serviceKey, anon, log = console.log }) {
  const results = [];
  const ok = (cond, msg, extra = '') => { results.push({ ok: !!cond, msg }); log(`${cond ? '✓' : '✗'} ${msg}${cond ? '' : ` ${String(extra).slice(0, 300)}`}`); return !!cond; };
  const { call, fn } = makeClient({ anon });
  const hash = (v) => createHash('sha256').update(`${pepper}:${v}`).digest('hex');
  const sha = (v) => createHash('sha256').update(v).digest('hex');
  const token = () => randomBytes(24).toString('base64url');
  const one = (s) => sql(s).split('\n')[0];
  const startedAt = one('select now()::text');
  // مجموع مشاركي الجهات كما تعدّه النظرة العامة، قبل الزرع: حسابا الاختبار لا يغيّرانه
  const orgTotal = (o) => (o?.orgs || []).reduce((n, x) => n + Number(x.stats?.total || 0), 0);

  // الإدارة: مستخدم Auth (admin_users.id يشير إليه) ثم صف المدير وجلسته
  const adminEmail = emailFor(tag, 'admin');
  const ar = await fetch(`${API}/auth/v1/admin/users`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: serviceKey, Authorization: `Bearer ${serviceKey}` }, body: JSON.stringify({ email: adminEmail, email_confirm: true }), signal: AbortSignal.timeout(FETCH_MS) });
  const au = await ar.json().catch(() => ({}));
  if (!ok(ar.ok && au.id, 'مستخدم Auth للإدارة التجريبية', `${ar.status} ${JSON.stringify(au)}`)) return results;
  sql(`insert into public.admin_users (id, email, name, role_id, is_active, is_owner) values (${q(au.id)}, ${q(adminEmail)}, ${q(nameFor(tag, 'مدير الجولة'))}, 'admin', true, false)`);
  const adminToken = token();
  sql(`insert into public.api_sessions (token_hash, kind, subject, meta, expires_at) values (${q(sha(adminToken))}, 'admin', ${q(au.id)}, ${q(JSON.stringify({ email: adminEmail, method: 'passkey' }))}::jsonb, now() + interval '2 hours')`);
  const orgsBefore = await call('admin.orgs', {}, adminToken);
  const adminMe = await fn('admin-api', { action: 'me', token: adminToken });
  ok(adminMe.success === true, 'admin-api يقبل جلسة الإدارة التجريبية (me)', JSON.stringify(adminMe));
  const uping = await fn('user-api', { action: 'ping' });
  ok(uping.status < 500, 'user-api يرد على ping', JSON.stringify(uping));

  // الجهة والدفعة والمنسق
  const orgId = one(`insert into leaders.organizations (name) values (${q(nameFor(tag, 'جهة الجولة'))}) returning id`);
  const programId = one(`select program_id from leaders.cohorts where is_default limit 1`);
  const cohortId = one(`insert into leaders.cohorts (name, organization_id, program_id, status) values (${q(nameFor(tag, 'دفعة الجولة'))}, ${q(orgId)}, ${q(programId)}, 'running') returning id`);
  const coordId = one(`insert into leaders.org_coordinators (organization_id, email, status) values (${q(orgId)}, ${q(emailFor(tag, 'coord'))}, 'active') returning id`);
  const coordToken = token();
  sql(`insert into leaders.coordinator_sessions (coordinator_id, token_hash, method, expires_at) values (${q(coordId)}, ${q(hash(coordToken))}, 'email_code', now() + interval '2 hours')`);

  // المشاركان
  const seed = (who, name) => {
    const pid = one(`insert into leaders.participants (email, full_name, organization_id, source, is_test, consented_at, consent_version) values (${q(emailFor(tag, who))}, ${q(nameFor(tag, name))}, ${q(orgId)}, 'admin', true, now(), ${q(POLICY_VERSION)}) returning id`);
    sql(`insert into leaders.enrollments (participant_id, cohort_id, status) values (${q(pid)}, ${q(cohortId)}, 'active') on conflict do nothing`);
    const t = token();
    sql(`insert into leaders.auth_sessions (participant_id, token_hash, method, expires_at) values (${q(pid)}, ${q(hash(t))}, 'email_code', now() + interval '2 hours')`);
    return { pid, token: t, name: nameFor(tag, name) };
  };
  const A = seed('a', 'مشارك أ'), B = seed('b', 'مشارك ب');

  const journey = async (P, label) => {
    const me = await call('me', {}, P.token);
    ok(me.success === true && me.participant?.id === P.pid, `${label}: الدخول (me)`, JSON.stringify(me).slice(0, 300));
    const s = await call('profile.save', { fields: { job_title: 'مدير جولة', organization_name: 'جهة الجولة', sector: 'government', years_experience: 8, work_scope: 'organization' } }, P.token);
    ok(s.success === true, `${label}: حفظ الملف`, JSON.stringify(s).slice(0, 300));
    let get = await call('assessment.get', {}, P.token);
    if (get.code === 'profile') { sql(`update leaders.participants set profile_completed_at = now() where id = ${q(P.pid)}`); get = await call('assessment.get', {}, P.token); }
    if (!ok(get.success === true && get.questions?.length > 0, `${label}: فتح القياس`, JSON.stringify(get).slice(0, 300))) return null;
    let answered = 0;
    for (const qn of get.questions) {
      const opts = (qn.options || []).filter((o) => !o.na);
      const pick = opts[Math.min(1, opts.length - 1)];
      const r = await call('assessment.answer', { assessment_id: get.assessment.id, question_id: qn.id, k: pick.k, ...(qn.retro ? { before: pick.k } : {}) }, P.token);
      if (r.success) answered += 1; else { log(`  إجابة مرفوضة ${qn.id}: ${JSON.stringify(r)}`); break; }
    }
    ok(answered === get.questions.length, `${label}: أُجيبت الأسئلة كلها (${answered})`);
    const sub = await call('assessment.submit', { assessment_id: get.assessment.id }, P.token);
    ok(sub.success === true, `${label}: إرسال القياس`, JSON.stringify(sub).slice(0, 300));
    ok(one(`select count(*) from leaders.placements where participant_id = ${q(P.pid)}`) === '3', `${label}: التسكين في الأبعاد الثلاثة`);
    return get;
  };
  const getA = await journey(A, 'أ');
  await journey(B, 'ب');

  // الاعتماد كما في اللوحة
  for (const [P, label] of [[A, 'أ'], [B, 'ب']]) {
    const r = await call('admin.approve', { participant_id: P.pid }, adminToken);
    ok(r.success === true, `اعتماد ${label} (admin.approve)`, JSON.stringify(r));
    const me = await call('me', {}, P.token);
    ok(me.success === true && Array.isArray(me.journey) && me.journey.length > 0, `${label}: الرحلة بعد الاعتماد`, JSON.stringify(me).slice(0, 300));
    const toc = await call('handbook.toc', {}, P.token);
    ok(toc.success === true, `${label}: الكتيب بعد الاعتماد (handbook.toc)`, JSON.stringify(toc).slice(0, 300));
  }

  // المقيّمان: كل مشارك يدعو مديره، والرابط يُزرع برمز معروف (الحقيقي يصل بالبريد ولا يُقرأ)
  const rater = async (P, who, label) => {
    const inv = await call('rater.invite', { email: emailFor(tag, who), full_name: nameFor(tag, `مدير ${label}`), phase: 'pre', relation: 'manager' }, P.token);
    if (!ok(inv.success === true, `${label} يدعو مقيّمًا (rater.invite)`, JSON.stringify(inv))) return null;
    const rid = one(`select id from leaders.raters where participant_id = ${q(P.pid)} and lower(email) = ${q(emailFor(tag, who))} order by invited_at desc limit 1`);
    const rt = token();
    sql(`update leaders.raters set token_hash = ${q(hash(rt))}, status = 'invited' where id = ${q(rid)}`);
    const rg = await call('rater.get', { t: rt });
    ok(rg.success === true && JSON.stringify(rg).includes(P.name), `مقيّم ${label} يفتح رابطه ويرى ${label}`, JSON.stringify(rg).slice(0, 300));
    return rg;
  };
  const rgA = await rater(A, 'ratera', 'أ'), rgB = await rater(B, 'raterb', 'ب');
  if (rgA) ok(!JSON.stringify(rgA).includes(B.pid) && !JSON.stringify(rgA).includes(B.name), 'مقيّم أ لا يرى شيئًا من ب');
  if (rgB) ok(!JSON.stringify(rgB).includes(A.pid) && !JSON.stringify(rgB).includes(A.name), 'مقيّم ب لا يرى شيئًا من أ');

  // العزل
  if (getA) {
    const cross = await call('assessment.answer', { assessment_id: getA.assessment.id, question_id: getA.questions[0].id, k: 0 }, B.token);
    ok(cross.success !== true, 'ب لا يجيب عن قياس أ', JSON.stringify(cross));
  }
  const meA = JSON.stringify(await call('me', {}, A.token)), meB = JSON.stringify(await call('me', {}, B.token));
  ok(!meA.includes(B.pid) && !meA.includes(B.name), 'me لأ لا يحمل شيئًا من ب');
  ok(!meB.includes(A.pid) && !meB.includes(A.name), 'me لب لا يحمل شيئًا من أ');
  // لوحة الجهة لا تعدّ حساب الاختبار (counted)، فلوحة المنسق التجريبي صفر ولا تحمل غير جهته
  const cm = await call('coord.me', { with_dashboard: true }, coordToken);
  const total = cm.preload?.dashboard?.journey_map?.totals?.total;
  ok(cm.success === true && Number(total ?? 0) === 0, 'لوحة منسق الجهة التجريبية لا تعدّ حسابي الاختبار', JSON.stringify(cm).slice(0, 300));
  const orgs = await call('admin.orgs', {}, adminToken);
  const row = (orgs.orgs || []).find((o) => o.id === orgId);
  ok(orgs.success === true && row && Number(row.stats?.total) === 0, 'الجهة التجريبية في قائمة الجهات بلا مشاركين معدودين', JSON.stringify(row || orgs).slice(0, 300));
  ok(orgsBefore.success === true && orgTotal(orgs) === orgTotal(orgsBefore), 'مجموع مشاركي الجهات في النظرة العامة لم يتغير بالجولة', `${orgTotal(orgsBefore)} ← ${orgTotal(orgs)}`);

  // البريد: كل صف في الطابور منذ البدء يخص الجولة (بالمرجع أو بذكر وسمها أو أسمائها)، لأي مرسل إليه
  const ids = [A.pid, B.pid, coordId, orgId, cohortId];
  const refs = [...ids.map((i) => `participant:${i}`), ...ids.map((i) => `rater:${i}`)];
  const about = `created_at >= ${q(startedAt)}::timestamptz and (lower(to_email) like ${emailLike(tag)} or ref in (${refs.map(q).join(',')})
    or ref in (select 'rater:' || id::text from leaders.raters where participant_id in (${q(A.pid)}, ${q(B.pid)}))
    or subject like ${q(`%${tag}%`)} or html like ${q(`%${tag}%`)})`;
  const real = Number(one(`select count(*) from leaders.mail_queue where ${about} and lower(to_email) not like ${q(`%@${MAIL_DOMAIN}`)}`) || 0);
  ok(real === 0, 'لا رسالة عن الجولة في طابور البريد لعنوان حقيقي', String(real));
  const queued = Number(one(`select count(*) from leaders.mail_queue where ${about} and sent_at is not null and lower(to_email) like ${q(`%@${MAIL_DOMAIN}`)}`) || 0);
  ok(queued === 0, 'لا رسالة أُرسلت فعلًا لعناوين الجولة', String(queued));
  return results;
}

export function summary(tag, results, clean) {
  const fails = results.filter((r) => !r.ok);
  const lines = [`## جولة الإنتاج ${tag}`, '', `الفحوص: ${results.length - fails.length} من ${results.length} سليمة`, '', '| | الفحص |', '|---|---|',
    ...results.map((r) => `| ${r.ok ? '✓' : '✗'} | ${r.msg} |`), '', '### الحذف', '',
    ...(clean?.done || []).map((d) => `- ${d.table}: ${d.n}`), '',
    '### خارج هذه الجولة', '', '- دورة 360 (f360.*) ووثيقة الختام: لم تُختبرا، وتحتاجان جولة ثانية', '- consent.accept: لم يُستدع، كي لا يُكتب في سجل الموافقات المجمّد ما لا يُحذف', '- يظهر حسابا الاختبار في القوائم التشغيلية بشارة «اختبار» مدة الجولة وحدها، ولا يدخلان الإحصاءات', '',
    clean?.error ? `**تعذّر الحذف:** ${clean.error}` : clean?.left?.length ? `**بقي أثر:** ${clean.left.join('، ')}` : 'لم يبق أثر للوسم.'];
  return lines.join('\n');
}

async function main(argv) {
  const arg = (k) => argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1];
  const dry = argv.includes('--dry-run');
  const only = arg('cleanup-only');
  const tag = only ? assertTag(only) : tagFor(arg('run-id') || `${Date.now().toString(36)}${randomBytes(2).toString('hex')}`);
  if (dry && argv.includes('--preflight')) {
    const env = ['SUPABASE_DB_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'LEADERS_TOKEN_PEPPER', 'SUPABASE_ANON'];
    const miss = env.filter((k) => !process.env[k]);
    if (miss.length) { console.error(`الفحص المسبق: متغيرات ناقصة: ${miss.join('، ')}`); return 2; }
    try { if (psql(process.env.SUPABASE_DB_URL)('select 1') !== '1') throw new Error('select 1'); } catch (e) { console.error(`الفحص المسبق: تعذّر الاتصال بالقاعدة: ${String(e?.message || e).slice(0, 200)}`); return 2; }
    console.log('الفحص المسبق سليم: المتغيرات موجودة والقاعدة ترد (قراءة وحدها، لا كتابة)\n');
  }
  if (dry) {
    console.log(`الوسم: ${tag}\nالمشروع: ${PROJECT_REF}\nالبريد: ${emailFor(tag, '<who>')} (لا يُرسل إليه: isDemoMail)\n\nالخطوات:`);
    PLAN.forEach((p, i) => console.log(`  ${i + 1}. ${p}`));
    console.log('\nجذور الحذف:');
    for (const r of ROOTS) console.log(`  ${r.table} where ${r.where(tag)}`);
    for (const t of TRACES) console.log(`  أثر: ${t.table} where ${t.where(tag, [])}`);
    return 0;
  }
  const { SUPABASE_DB_URL: dbUrl, SUPABASE_SERVICE_ROLE_KEY: serviceKey, LEADERS_TOKEN_PEPPER: pepper, SUPABASE_ANON: anon } = process.env;
  const missing = [['SUPABASE_DB_URL', dbUrl], ['SUPABASE_SERVICE_ROLE_KEY', serviceKey], ...(only ? [] : [['LEADERS_TOKEN_PEPPER', pepper], ['SUPABASE_ANON', anon]])].filter(([, v]) => !v).map(([k]) => k);
  if (missing.length) { console.error(`متغيرات ناقصة: ${missing.join('، ')}`); return 2; }
  const sql = psql(dbUrl);
  let results = [];
  let clean = null;
  try {
    if (!only) results = await tour({ sql, tag, pepper, serviceKey, anon });
  } catch (e) {
    results.push({ ok: false, msg: `توقفت الجولة: ${String(e?.message || e).slice(0, 300)}` });
    console.error(e);
  } finally {
    console.log('\nالحذف:');
    try { clean = await cleanup({ sql, tag, serviceKey }); } catch (e) { clean = { done: [], left: [], error: String(e?.message || e) }; console.error(e); }
  }
  const text = summary(tag, results, clean);
  console.log(`\n${text}`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
  return results.some((r) => !r.ok) || clean?.error || clean?.left?.length ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exit(await main(process.argv.slice(2)));
