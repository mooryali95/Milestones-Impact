// المسارات الحرجة على Supabase محلي حقيقي (OPS-08، القائمة في critical-actions.json): الشهادة والمحو بطلبات فعلية إلى leaders-api.
// مشارك واحد يمر بالسلسلة كلها: اعتماد وثيقة المبادرة (اللقطة والنقاط)، ثم صوت التقييم الختامي (سطر سجل القرار والشهادة)،
// ثم التحقق العام من الشهادة، ثم تصدير بياناته وطلب الحذف وتنفيذه (الشهادة وسجل القرار يُمحيان معه). يفشل برمز 1 عند أول فرق.
//   DB_URL=... API_URL=http://127.0.0.1:54321 node scripts/integration/critical.mjs
import { createHash, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { RUBRIC } from '../../supabase/functions/leaders-api/capstone.js';

const API = process.env.API_URL || 'http://127.0.0.1:54321';
const DB = process.env.DB_URL;
if (!DB) { console.error('DB_URL مطلوب'); process.exit(2); }
const ENV = Object.fromEntries(readFileSync(new URL('../../supabase/functions/ci.env', import.meta.url), 'utf8').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
const PEPPER = ENV.LEADERS_TOKEN_PEPPER;
const ORIGIN = ENV.LEADERS_ORIGINS.split(',')[0];
const ADMIN_ORIGIN = (ENV.LEADERS_ADMIN_ORIGINS || ORIGIN).split(',')[0];

let fails = 0;
const ok = (cond, msg, extra = '') => { console.log(`${cond ? '✓' : '✗'} ${msg}${cond ? '' : ` ${extra}`}`); if (!cond) fails += 1; };
const sql = (s) => execFileSync('psql', ['-At', '-q', '-v', 'ON_ERROR_STOP=1', DB, '-c', s]).toString().trim();
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const pepper = (v) => createHash('sha256').update(`${PEPPER}:${v}`).digest('hex');
const sha = (v) => createHash('sha256').update(v).digest('hex');
async function send(action, body, token, origin) {
  const r = await fetch(`${API}/functions/v1/leaders-api`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin, ...(process.env.ANON_KEY ? { apikey: process.env.ANON_KEY, Authorization: `Bearer ${process.env.ANON_KEY}` } : {}) },
    body: JSON.stringify({ action, ...body, ...(token ? { token } : {}) }),
  });
  return { status: r.status, ...(await r.json().catch(() => ({}))) };
}
const short = (r) => JSON.stringify(r).slice(0, 300);

// ── البذرة: مشارك بجلسة وتسكين معتمد ووثيقة مقدَّمة، ومدير أعلى بمفتاح مرور (كما في hall-load.mjs) ──
const run = `crit-${Date.now()}`;
const NAME = 'مشارك المسار الحرج';
const pid = sql(`insert into leaders.participants (email, full_name, name_confirmed_at) values (${q(`${run}@demo.milestone-impact.org`)}, ${q(NAME)}, now()) returning id`);
const token = randomBytes(24).toString('base64url');
sql(`insert into leaders.auth_sessions (participant_id, token_hash, method, expires_at) values (${q(pid)}, ${q(pepper(token))}, 'email_code', now() + interval '1 day')`);
sql(`insert into leaders.placements (participant_id, dimension, level, source, approved_at, approved_by) select ${q(pid)}, d, 'intermediate', 'admin', now(), 'critical-test' from unnest(array['milestone','impact','leadership']) d`);
sql(`insert into leaders.capstones (participant_id, status, summary_ar, submitted_at) values (${q(pid)}, 'submitted', 'مبادرة المسار الحرج', now())`);
const adminEmail = `${run}-admin@test.invalid`;
const adminId = sql(`insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at) values (gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', ${q(adminEmail)}, now(), now()) returning id`);
sql(`insert into public.admin_users (id, email, name, role_id, is_active) values (${q(adminId)}, ${q(adminEmail)}, 'Critical Test', 'super_admin', true)`);
const adminToken = randomBytes(32).toString('base64url');
sql(`insert into public.api_sessions (token_hash, kind, subject, meta, expires_at) values (${q(sha(adminToken))}, 'admin', ${q(adminId)}, ${q(JSON.stringify({ email: adminEmail, role: 'super_admin', method: 'passkey' }))}, now() + interval '1 hour')`);
const admin = (action, body = {}) => send(action, body, adminToken, ADMIN_ORIGIN);
const me = (action, body = {}) => send(action, body, token, ORIGIN);

try {
  // 1) اعتماد وثيقة المبادرة: القبول بالمعيار كاملًا يعتمدها، فتُجمَّد لقطتها وتُمنح نقاطها مرة واحدة
  const scores = Object.fromEntries(RUBRIC.map((r) => [r.key, 4]));
  const acc = await admin('admin.capstone-review', { participant_id: pid, decision: 'accept', scores, note: 'وثيقة مكتملة' });
  ok(acc.success === true, 'admin.capstone-review يقبل الوثيقة', short(acc));
  const cap = sql(`select status || '|' || (snapshot is not null)::text || '|' || coalesce(score::text, '') from leaders.capstones where participant_id = ${q(pid)}`).split('|');
  ok(cap[0] === 'approved' && cap[1] === 'true', 'الوثيقة معتمدة ولقطتها مجمّدة', cap.join('|'));
  ok(Number(cap[2]) === 100, 'الدرجة من المعيار على الخادم (4 في كل بعد = 100)', cap[2]);
  ok(sql(`select count(*) from leaders.points_ledger where participant_id = ${q(pid)} and source = 'capstone'`) === '1', 'نقاط الاعتماد مُنحت مرة واحدة');
  const again = await admin('admin.capstone-review', { participant_id: pid, decision: 'accept', scores });
  ok(again.success !== true && again.status === 409, 'قرار ثانٍ على وثيقة معتمدة يُرد 409', short(again));

  // 2) صوت التقييم الختامي: تقييم مرفوع من خبير آخر بانتظار الاعتماد، فصوت المدير يعتمده ويكتب سطر سجل القرار ويصدر الشهادة
  const programId = sql(`select id from leaders.programs where is_default order by created_at limit 1`);
  const snap = { decision: 'pass', score: 82, config_version: 1, large_adjust: false };
  sql(`insert into leaders.final_evaluations (participant_id, program_id, adjust, snapshot, score, decision, status, votes, submitted_by, submitted_at)
    values (${q(pid)}, ${q(programId)}, '{}'::jsonb, ${q(JSON.stringify(snap))}::jsonb, 82, 'pass', 'pending', '[]'::jsonb, 'evaluator@test.invalid', now())`);
  const voted = await admin('admin.final-eval-vote', { participant_id: pid, vote: 'approve' });
  ok(voted.success === true && voted.status === 'approved', 'admin.final-eval-vote يعتمد التقييم', short(voted));
  ok(!!voted.certificate?.serial, 'الاعتماد يصدر الشهادة برقمها', short(voted.certificate));
  const log = sql(`select kind || '|' || decision || '|' || score || '|' || method || '|' || evaluated_by || '|' || array_to_string(approved_by, ',') || '|' || self_approved from leaders.certificate_decision_log where participant_id = ${q(pid)}`);
  // في وظيفة بنية الإنتاج قبل تطبيق 20261205160000 لا عمود decided_as فيفشل السطر: يُطبع ولا يُخفى، والتشغيل الكامل يشترطه
  const hasCol = sql(`select count(*) from information_schema.columns where table_schema = 'leaders' and table_name = 'certificate_decision_log' and column_name = 'decided_as'`) === '1';
  if (!hasCol && process.env.PRODUCTION_SCHEMA === '1') console.log('  ⚠ سجل قرار الشهادة بلا عمود decided_as على بنية الإنتاج: السطر لا يُكتب حتى يُطبَّق 20261205160000');
  else ok(log === `approve|pass|82|expert|evaluator@test.invalid|${adminEmail}|false`, 'سطر واحد في سجل قرار الشهادة بمن قيّم ومن اعتمد', log);
  ok(sql(`select status from leaders.final_evaluations where participant_id = ${q(pid)}`) === 'approved', 'التقييم الختامي approved');
  const serial = voted.certificate?.serial || '';
  ok(sql(`select count(*) from leaders.certificates where participant_id = ${q(pid)} and status = 'valid'`) === '1', 'شهادة سارية واحدة في القاعدة');

  // 3) التحقق العام من الشهادة: أصلية سارية باسم صاحبها، ورقم مزيّف لا يوجد
  const ver = await send('cert.verify', { serial }, null, ORIGIN);
  ok(ver.success === true && ver.found === true && ver.authentic === true && ver.status === 'valid', 'cert.verify: الشهادة أصلية سارية', short(ver));
  ok(JSON.stringify(ver.certificate || {}).includes(NAME), 'التحقق يعرض اسم صاحب الشهادة السارية', short(ver.certificate));
  const fake = await send('cert.verify', { serial: 'MI-LDR-2026-ZZZZZZ' }, null, ORIGIN);
  ok(fake.success === true && fake.found === false, 'رقم لا شهادة له: غير موجود', short(fake));

  // 4) التصدير: نسخة بياناته بلا رموز الدخول
  const exp = await me('me.export');
  ok(exp.success === true && exp.export?.participant?.id === pid, 'me.export يعيد نسخة بياناته', short(exp));
  ok(!JSON.stringify(exp).includes(pepper(token)), 'النسخة لا تحمل بصمة رمز الجلسة');

  // 5) طلب الحذف ثم تنفيذه: الشهادة والسجل والصف يُمحون، والطلب يُغلق، والتحقق لا يجد الرقم بعده
  const noConfirm = await me('me.erase-request', { confirm_email: 'other@example.com' });
  ok(noConfirm.success !== true && noConfirm.code === 'confirm', 'طلب الحذف بلا تأكيد البريد يُرفض', short(noConfirm));
  const req = await me('me.erase-request', { confirm_email: `${run}@demo.milestone-impact.org`, reason: 'اختبار المسار الحرج' });
  ok(req.success === true && !!req.erase, 'me.erase-request يسجل الطلب', short(req));
  const requestId = sql(`select id from leaders.erasure_requests where participant_id = ${q(pid)} and status = 'pending'`);
  ok(!!requestId, 'طلب حذف قائم في القاعدة');
  const wrongName = await admin('admin.erasure-execute', { request_id: requestId, confirm_name: 'اسم آخر' });
  ok(wrongName.success !== true && wrongName.code === 'confirm' && sql(`select count(*) from leaders.participants where id = ${q(pid)}`) === '1', 'التنفيذ باسم خاطئ يُرفض ولا يُمس شيء', short(wrongName));
  const done = await admin('admin.erasure-execute', { request_id: requestId, confirm_name: NAME });
  ok(done.success === true, 'admin.erasure-execute ينفذ الحذف', short(done));
  ok(sql(`select count(*) from leaders.participants where id = ${q(pid)}`) === '0', 'صف المشارك حُذف');
  ok(sql(`select count(*) from leaders.certificates where participant_id = ${q(pid)} or serial = ${q(serial)}`) === '0', 'الشهادة حُذفت معه');
  ok(sql(`select count(*) from leaders.certificate_decision_log where participant_id = ${q(pid)}`) === '0', 'سجل قرار الشهادة مُحي معه');
  ok(sql(`select count(*) from leaders.points_ledger where participant_id = ${q(pid)}`) === '0', 'نقاطه حُذفت معه');
  ok(sql(`select status from leaders.erasure_requests where id = ${q(requestId)}`) === 'done', 'الطلب أُغلق منفَّذًا', sql(`select status from leaders.erasure_requests where id = ${q(requestId)}`));
  const after = await send('cert.verify', { serial }, null, ORIGIN);
  ok(after.success === true && after.found === false, 'التحقق بعد المحو: الرقم غير موجود', short(after));
  const dead = await me('me');
  ok(dead.success !== true, 'جلسته لم تعد تفتح شيئًا', short(dead));
} finally {
  sql(`delete from public.api_sessions where subject = ${q(adminId)}`);
  sql(`delete from auth.users where id = ${q(adminId)}`);
  sql(`delete from leaders.participants where id = ${q(pid)}`);
}

console.log(fails ? `\n✗ ${fails} فحوص فشلت` : '\n✓ المسارات الحرجة (الشهادة والمحو) سليمة');
process.exit(fails ? 1 : 0);
