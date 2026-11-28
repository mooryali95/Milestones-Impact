#!/usr/bin/env node
// ════════════════════════════════════════════════════════════════
// جولة التحقق على الإنتاج (البند 2، قرار المالك 2026-11-28): حسابات تجريبية موسومة تمر بالرحلة كاملة عبر الدوال الحقيقية،
// ثم تُحذف كلها، نجحت الجولة أو فشلت، ويُتحقق باستعلام أن لا أثر بقي.
// ════════════════════════════════════════════════════════════════
// يشغّله سير prod-tour.yml يدويًا وحده (workflow_dispatch في بيئة production). على غرار scripts/integration/golden.mjs:
// الصفوف تُزرع بـpsql والطلبات تمر بالدوال المنشورة (leaders-api وadmin-api وuser-api) لا بمحاكاة.
//
//   node scripts/ops/prod-tour.mjs --dry-run          الخطة وحدها: لا اتصال بالقاعدة ولا بالدوال
//   node scripts/ops/prod-tour.mjs [--run-id=<id>]    الجولة كاملة ثم الحذف والتحقق
//   node scripts/ops/prod-tour.mjs --cleanup-only=tour-<id>   حذف بقايا جولة سابقة بوسمها، ثم التحقق
//
// المتغيرات: SUPABASE_DB_URL، SUPABASE_SERVICE_ROLE_KEY (مستخدمو Auth)، LEADERS_TOKEN_PEPPER (نسخة من سر الدالة: جلسات
// المشارك والمنسق وروابط المقيّم تُحفظ هاشًا مملحًا به، ولا دخول للحسابات التجريبية بغيره)، SUPABASE_ANON (المفتاح العام).
//
// العزل عن الحقيقي:
// - كل بريد على demo.milestone-impact.org: sendMail في leaders-api لا يرسل إلى هذا النطاق أبدًا (core.ts isDemoMail)،
//   فلا رسالة تخرج لعنوان حقيقي. وحساب الإدارة التجريبي يُزرع بجلسة مباشرة فلا يمر بدخول admin-api البريدي.
// - كل اسم يبدأ بـ[tour-<id>] وكل بريد بـtour-<id>-، والحذف يبدأ من هذا الوسم وحده (ROOTS)، ثم يتبع المفاتيح
//   الأجنبية من فهرس القاعدة نفسها (pg_constraint) فيحذف الأبناء قبل الآباء.
// رمز الخروج: 0 الجولة سليمة والحذف تام، 1 فحص فشل أو بقي أثر، 2 خطأ في الاستدعاء.
import { createHash, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PROJECT_REF, FUNCTION_REGION } from './smoke.mjs';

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
  // سجل الموافقات مجمّد بمشغّل بلا مفتاح صيانة (دليل الموافقة، 20261107160000): لا يُحذف منه شيء، ويُعدّ ويُذكر في التقرير.
  // لا اسم فيه ولا بريد، المعرّف وحده، ومعرّفات الجولة لا تشير بعد الحذف إلى أحد
  { table: 'leaders.consent_events', ledger: true, where: (t, ids) => (ids.length ? `subject_id in (${ids.map(q).join(',')})` : 'false') },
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
export function psql(dbUrl) {
  return (sqlText) => execFileSync('psql', ['-At', '-q', '-v', 'ON_ERROR_STOP=1', dbUrl, '-c', sqlText], { maxBuffer: 64 << 20 }).toString().trim();
}
export function sqlAdapter(sql) {
  const rows = (s) => (s ? s.split('\n') : []);
  return {
    ids: async (table, key, where) => rows(sql(`select ${key}::text from ${table} where ${where}`)),
    values: async (table, key, ids, col) => rows(sql(`select distinct ${col}::text from ${table} where ${key}::text in (${ids.map(q).join(',')}) and ${col} is not null`)),
    del: async (table, col, values) => { for (let i = 0; i < values.length; i += 500) sql(`${MAINT}delete from ${table} where ${col}::text in (${values.slice(i, i + 500).map(q).join(',')})`); },
  };
}
export function fkGraph(sql) {
  const edges = sql(`select n.nspname||'.'||cl.relname, a.attname, pn.nspname||'.'||pc.relname, af.attname, c.confdeltype
    from pg_constraint c join pg_class cl on cl.oid = c.conrelid join pg_namespace n on n.oid = cl.relnamespace
    join pg_class pc on pc.oid = c.confrelid join pg_namespace pn on pn.oid = pc.relnamespace
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    join pg_attribute af on af.attrelid = c.confrelid and af.attnum = c.confkey[1]
    where c.contype = 'f' and cardinality(c.conkey) = 1 and n.nspname in ('leaders', 'public') and pn.nspname in ('leaders', 'public')`)
    .split('\n').filter(Boolean).map((l) => { const [child, column, parent, ref, action] = l.split('|'); return { child, column, parent, ref, action }; });
  const keys = {};
  for (const l of sql(`select n.nspname||'.'||cl.relname, a.attname from pg_index i join pg_class cl on cl.oid = i.indrelid
    join pg_namespace n on n.oid = cl.relnamespace join pg_attribute a on a.attrelid = i.indrelid and a.attnum = i.indkey[0]
    where i.indisprimary and i.indnatts = 1 and n.nspname in ('leaders', 'public')`).split('\n').filter(Boolean)) { const [t, k] = l.split('|'); keys[t] = k; }
  return { edges, keys };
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
  const r = await fetch(`${API}/auth/v1/admin/users/${id}`, { method: 'DELETE', headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } });
  if (!r.ok && r.status !== 404) throw new Error(`حذف مستخدم Auth ${id}: HTTP ${r.status}`);
}

export async function cleanup({ sql, tag, serviceKey, log = console.log }) {
  assertTag(tag);
  const db = sqlAdapter(sql);
  const { edges, keys } = fkGraph(sql);
  const roots = await rootsOf(db, sql, keys, tag);
  const allIds = roots.flatMap((r) => r.ids);
  const { done, found } = await purge(db, edges, keys, roots, log);
  const ids = [...new Set([...allIds, ...[...found.values()].flatMap((s) => [...s])])];
  const exists = (t) => sql(`select coalesce(to_regclass(${q(t)})::text, '')`) !== '';
  for (const t of TRACES) if (!t.ledger && exists(t.table)) sql(`${MAINT}delete from ${t.table} where ${t.where(tag, ids)}`);
  for (const id of authIds(sql, tag)) await authDelete(id, serviceKey);
  // التحقق: لا صف بالوسم في الجذور، ولا صف مكتشف باقٍ بمعرّفه، ولا مستخدم Auth، ولا أثر نصي
  const left = [];
  for (const r of await rootsOf(db, sql, keys, tag)) if (r.ids.length) left.push(`${r.table}: ${r.ids.length}`);
  for (const [t, s] of found) { const n = s.size ? (await db.ids(t, keys[t], `${keys[t]}::text in (${[...s].map(q).join(',')})`)).length : 0; if (n) left.push(`${t}: ${n}`); }
  const au = authIds(sql, tag).length; if (au) left.push(`auth.users: ${au}`);
  const kept = [];
  for (const t of TRACES) if (exists(t.table)) { const n = Number(sql(`select count(*) from ${t.table} where ${t.where(tag, ids)}`)); if (n) (t.ledger ? kept : left).push(`${t.table}: ${n}`); }
  return { done, left, kept };
}

// ── الجولة ──
export const PLAN = [
  'حساب إدارة تجريبي: مستخدم Auth + admin_users (admin) + جلسة مفتاح مرور مزروعة',
  'جهة [tour] ودفعة [tour] على برنامج الدفعة الافتراضية، ومنسق للجهة بجلسة',
  'مشاركان أ وب في الجهة والدفعة بجلستين (ببريد demo.milestone-impact.org)',
  'لكل منهما: me، consent.accept، profile.save، القياس المبدئي كاملًا (get/answer/submit)',
  'الاعتماد: admin.approve لكل منهما كما يعتمد المنسق في اللوحة، ثم me يُظهر الرحلة بعد الاعتماد',
  'الكتيب: handbook.toc بعد الاعتماد',
  'المقيّم: أ يدعو مديرًا (rater.invite)، ويفتح المقيّم رابطه ويرى أ وحده',
  'العزل: ب لا يجيب عن قياس أ، وme لكل منهما لا يحمل الآخر، والمنسق يرى مشاركي جهته وحدهم، والمقيّم لا يرى ب',
  'admin-api: me بجلسة الإدارة التجريبية · user-api: ping',
  'الحذف (finally): الجذور بالوسم ثم الأبناء بالمفاتيح الأجنبية، وسجل التدقيق، ومستخدمو Auth، ثم التحقق أن لا أثر',
];

function makeClient({ anon, fetchImpl = fetch }) {
  const fn = async (name, body, headers = {}) => {
    const r = await fetchImpl(`${API}/functions/v1/${name}?forceFunctionRegion=${FUNCTION_REGION}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Origin: ORIGIN, apikey: anon, Authorization: `Bearer ${anon}`, ...headers }, body: JSON.stringify(body),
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

  // الإدارة: مستخدم Auth (admin_users.id يشير إليه) ثم صف المدير وجلسته
  const adminEmail = emailFor(tag, 'admin');
  const ar = await fetch(`${API}/auth/v1/admin/users`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: serviceKey, Authorization: `Bearer ${serviceKey}` }, body: JSON.stringify({ email: adminEmail, email_confirm: true }) });
  const au = await ar.json().catch(() => ({}));
  if (!ok(ar.ok && au.id, 'مستخدم Auth للإدارة التجريبية', `${ar.status} ${JSON.stringify(au)}`)) return results;
  sql(`insert into public.admin_users (id, email, name, role_id, is_active, is_owner) values (${q(au.id)}, ${q(adminEmail)}, ${q(nameFor(tag, 'مدير الجولة'))}, 'admin', true, false)`);
  const adminToken = token();
  sql(`insert into public.api_sessions (token_hash, kind, subject, meta, expires_at) values (${q(sha(adminToken))}, 'admin', ${q(au.id)}, ${q(JSON.stringify({ email: adminEmail, method: 'passkey' }))}::jsonb, now() + interval '2 hours')`);
  const adminMe = await fn('admin-api', { action: 'me', token: adminToken });
  ok(adminMe.success === true, 'admin-api يقبل جلسة الإدارة التجريبية (me)', JSON.stringify(adminMe));
  const uping = await fn('user-api', { action: 'ping' });
  ok(uping.status < 500, 'user-api يرد على ping', JSON.stringify(uping));

  // الجهة والدفعة والمنسق
  const orgId = one(`insert into leaders.organizations (name) values (${q(nameFor(tag, 'جهة الجولة'))}) returning id`);
  const programId = one(`select program_id from leaders.cohorts where is_default limit 1`);
  const cohortId = one(`insert into leaders.cohorts (name, organization_id, program_id, status) values (${q(nameFor(tag, 'دفعة الجولة'))}, ${q(orgId)}, ${q(programId)}, 'running') returning id`);
  const coordId = one(`insert into leaders.org_coordinators (organization_id, email, status) values (${q(orgId)}, ${q(emailFor(tag, 'coord'))}, 'active') returning id`);
  sql(`insert into leaders.consent_events (subject, subject_id, kind, version) values ('coordinator', ${q(coordId)}, 'accept', '9999-12-31')`);
  const coordToken = token();
  sql(`insert into leaders.coordinator_sessions (coordinator_id, token_hash, method, expires_at) values (${q(coordId)}, ${q(hash(coordToken))}, 'email_code', now() + interval '2 hours')`);

  // المشاركان
  const seed = (who, name) => {
    const pid = one(`insert into leaders.participants (email, full_name, organization_id, source) values (${q(emailFor(tag, who))}, ${q(nameFor(tag, name))}, ${q(orgId)}, 'admin') returning id`);
    sql(`insert into leaders.enrollments (participant_id, cohort_id, status) values (${q(pid)}, ${q(cohortId)}, 'active') on conflict do nothing`);
    const t = token();
    sql(`insert into leaders.auth_sessions (participant_id, token_hash, method, expires_at) values (${q(pid)}, ${q(hash(t))}, 'email_code', now() + interval '2 hours')`);
    return { pid, token: t, name: nameFor(tag, name) };
  };
  const A = seed('a', 'مشارك أ'), B = seed('b', 'مشارك ب');

  const journey = async (P, label) => {
    const me = await call('me', {}, P.token);
    ok(me.success === true && me.participant?.id === P.pid, `${label}: الدخول (me)`, JSON.stringify(me).slice(0, 300));
    const c = await call('consent.accept', {}, P.token);
    ok(c.success === true, `${label}: الموافقة على السياسة`, JSON.stringify(c).slice(0, 300));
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

  // المقيّم: أ يدعو مديره، والرابط يُزرع برمز معروف (الحقيقي يصل بالبريد ولا يُقرأ)
  const inv = await call('rater.invite', { email: emailFor(tag, 'rater'), full_name: nameFor(tag, 'مدير أ'), phase: 'pre', relation: 'manager' }, A.token);
  if (ok(inv.success === true, 'أ يدعو مقيّمًا (rater.invite)', JSON.stringify(inv))) {
    const rid = one(`select id from leaders.raters where participant_id = ${q(A.pid)} and lower(email) = ${q(emailFor(tag, 'rater'))} order by invited_at desc limit 1`);
    const rt = token();
    sql(`update leaders.raters set token_hash = ${q(hash(rt))} where id = ${q(rid)}`);
    const rg = await call('rater.get', { t: rt });
    ok(rg.success === true && rg.participant === A.name, 'المقيّم يفتح رابطه ويرى أ', JSON.stringify(rg).slice(0, 300));
    ok(!JSON.stringify(rg).includes(B.pid) && !JSON.stringify(rg).includes(B.name), 'المقيّم لا يرى شيئًا من ب');
  }

  // العزل
  if (getA) {
    const cross = await call('assessment.answer', { assessment_id: getA.assessment.id, question_id: getA.questions[0].id, k: 0 }, B.token);
    ok(cross.success !== true, 'ب لا يجيب عن قياس أ', JSON.stringify(cross));
  }
  const meA = JSON.stringify(await call('me', {}, A.token)), meB = JSON.stringify(await call('me', {}, B.token));
  ok(!meA.includes(B.pid) && !meA.includes(B.name), 'me لأ لا يحمل شيئًا من ب');
  ok(!meB.includes(A.pid) && !meB.includes(A.name), 'me لب لا يحمل شيئًا من أ');
  const cm = await call('coord.me', { with_dashboard: true }, coordToken);
  const total = cm.preload?.dashboard?.journey_map?.totals?.total;
  ok(cm.success === true && total === 2, 'منسق الجهة التجريبية يرى مشاركيها الاثنين وحدهما', JSON.stringify(cm).slice(0, 300));
  const orgs = await call('admin.orgs', {}, adminToken);
  const row = (orgs.organizations || orgs.orgs || orgs.rows || []).find?.((o) => o.id === orgId);
  ok(orgs.success === true && (!row || [row.participants, row.count, row.total].filter((n) => n != null).every((n) => Number(n) <= 2)), 'الجهة التجريبية لا تحمل في قائمة الجهات إلا مشاركيها', JSON.stringify(row || {}).slice(0, 300));
  const mails = Number(one(`select count(*) from leaders.mail_queue where lower(to_email) like ${emailLike(tag)}`) || 0);
  ok(mails === 0, 'لا رسالة في طابور البريد لعناوين الجولة', String(mails));
  return results;
}

export function summary(tag, results, clean) {
  const fails = results.filter((r) => !r.ok);
  const lines = [`## جولة الإنتاج ${tag}`, '', `الفحوص: ${results.length - fails.length} من ${results.length} سليمة`, '', '| | الفحص |', '|---|---|',
    ...results.map((r) => `| ${r.ok ? '✓' : '✗'} | ${r.msg} |`), '', '### الحذف', '',
    ...(clean?.done || []).map((d) => `- ${d.table}: ${d.n}`), '',
    ...(clean?.kept?.length ? [`أُبقي بالتصميم في سجل مجمّد (معرّفات بلا اسم ولا بريد): ${clean.kept.join('، ')}`, ''] : []),
    clean?.error ? `**تعذّر الحذف:** ${clean.error}` : clean?.left?.length ? `**بقي أثر:** ${clean.left.join('، ')}` : 'لم يبق أثر للوسم.'];
  return lines.join('\n');
}

async function main(argv) {
  const arg = (k) => argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1];
  const dry = argv.includes('--dry-run');
  const only = arg('cleanup-only');
  const tag = only ? assertTag(only) : tagFor(arg('run-id') || `${Date.now().toString(36)}${randomBytes(2).toString('hex')}`);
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
