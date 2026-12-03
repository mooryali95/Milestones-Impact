// العبور بين أدوات المنظومة على Supabase محلي حقيقي (سير integration.yml، وليليًا بجدوله): تذكرة حقيقية تمر بالقاعدة وبخادم
// الدخول نفسه. لا محاكاة، ولا يمس الإنتاج (قرار المالك 2026-12-03: العبور الليلي على قاعدة التكامل لا على الإنتاج).
// يُشغَّل بعد golden.mjs: يأخذ مشاركًا سكّنه المسار الذهبي في الأبعاد الثلاثة ويعتمد مستوياته، فلا يكرر القياس.
//   DB_URL=... API_URL=http://127.0.0.1:54321 ANON_KEY=... node scripts/integration/eco-cross.mjs
import { createHash, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const API = process.env.API_URL || 'http://127.0.0.1:54321';
const DB = process.env.DB_URL, ANON = process.env.ANON_KEY;
if (!DB || !ANON) { console.error('DB_URL وANON_KEY مطلوبان'); process.exit(2); }
const ENV = Object.fromEntries(readFileSync(new URL('../../supabase/functions/ci.env', import.meta.url), 'utf8').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split('=')));
const PEPPER = ENV.LEADERS_TOKEN_PEPPER, ORIGIN = ENV.LEADERS_ORIGINS.split(',')[0];
const CONTRACT = JSON.parse(readFileSync(new URL('../../contracts/eco-crossing.json', import.meta.url), 'utf8'));

let fails = 0;
const ok = (cond, msg, extra = '') => { console.log(`${cond ? '✓' : '✗'} ${msg}${cond ? '' : ` ${extra}`}`); if (!cond) fails += 1; };
const sql = (s) => execFileSync('psql', ['-At', '-q', '-v', 'ON_ERROR_STOP=1', DB, '-c', s]).toString().trim();
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const hash = (v) => createHash('sha256').update(`${PEPPER}:${v}`).digest('hex');
const short = (r) => JSON.stringify(r).slice(0, 220);
async function call(action, body = {}, token = null) {
  const r = await fetch(`${API}/functions/v1/leaders-api`, { method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN, apikey: ANON, Authorization: `Bearer ${ANON}` },
    body: JSON.stringify({ action, ...body, ...(token ? { token } : {}) }) });
  return { status: r.status, ...(await r.json().catch(() => ({}))) };
}
// الوجهة تستبدل رمز الدخول من خادم الدخول نفسه، كما يفعل متصفحها (verifyOtp)
async function signIn(token_hash) {
  const r = await fetch(`${API}/auth/v1/verify`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: ANON }, body: JSON.stringify({ type: 'magiclink', token_hash }) });
  return { status: r.status, ...(await r.json().catch(() => ({}))) };
}

// مشارك غير تجريبي سكّنه المسار الذهبي في الأبعاد الثلاثة: يُعتمد ويوثَّق بريده وتُفتح له جلسة
const pid = sql(`select p.id from leaders.participants p where not p.is_demo and (select count(*) from leaders.placements x where x.participant_id = p.id) = 3 order by p.created_at desc limit 1`);
if (!pid) { console.error('لا مشارك مسكَّن: شغّل golden.mjs أولًا'); process.exit(2); }
sql(`update leaders.placements set approved_at = now() where participant_id = ${q(pid)} and approved_at is null`);
sql(`update leaders.participants set email_verified_at = now() where id = ${q(pid)}`);
const email = sql(`select lower(email) from leaders.participants where id = ${q(pid)}`);
const token = randomBytes(24).toString('base64url');
sql(`insert into leaders.auth_sessions (participant_id, token_hash, method, expires_at) values (${q(pid)}, ${q(hash(token))}, 'email_code', now() + interval '1 hour')`);

// 1) الانضمام من القادة
const joined = await call('eco.join', { links: [] }, token);
ok(joined.success === true && joined.member === true && joined.eligible === true, 'eco.join: عضو ومستحق', short(joined));
const apps = Object.fromEntries((joined.apps || []).map((a) => [a.key, a]));
ok(CONTRACT.apps.destinations.every((k) => apps[k] && apps[k].hop === false), 'وجهات العقد في السجل، وعبور الوجهة مغلق لكل منها (حال الإنتاج)', short(joined.apps));

// 2) من القادة إلى المخطِّط: تذكرة بشكل العقد، تُستبدل مرة واحدة، ورمزها يفتح جلسة حقيقية بالبريد نفسه
const TICKET = new RegExp(CONTRACT.shapes.ticket);
const t1 = await call('eco.ticket', { app: 'planner' }, token);
ok(t1.success === true && TICKET.test(t1.ticket || '') && /^https:\/\//.test(t1.url || ''), 'eco.ticket إلى المخطِّط: تذكرة وعنوان من السجل', short(t1));
ok(sql(`select count(*) from public.eco_tickets where created_at > now() - interval '1 minute'`) !== '0', 'التذكرة محفوظة في القاعدة');
const wrong = await call('eco.redeem', { app: 'sspdf', ticket: t1.ticket });
ok(wrong.success === true && wrong.ok === false, 'تذكرة المخطِّط لا تُستبدل في أداة أخرى', short(wrong));
const r1 = await call('eco.redeem', { app: 'planner', ticket: t1.ticket });
ok(r1.ok === true && typeof r1.token_hash === 'string', 'eco.redeem في المخطِّط: رمز دخول', short(r1));
const again = await call('eco.redeem', { app: 'planner', ticket: t1.ticket });
ok(again.ok === false, 'التذكرة لمرة واحدة', short(again));
const s1 = await signIn(r1.token_hash);
ok(!!s1.access_token && String(s1.user?.email || '').toLowerCase() === email, 'خادم الدخول يفتح جلسة بالبريد نفسه', short({ status: s1.status, email: !!s1.user?.email, msg: s1.msg || s1.error_description }));

// 3) من داخل المخطِّط: الحال بجلسة الدخول، ثم العبور إلى SSPDF
const st = await call('eco.tool.state', { from: 'planner', access_token: s1.access_token });
ok(st.ready === true && st.member === true && (st.apps || []).some((a) => a.key === 'sspdf' && a.open === true && a.cross === true), 'eco.tool.state من المخطِّط: عضو، وSSPDF مفتوح ويُعبر إليه', short(st));
const t2 = await call('eco.tool.ticket', { from: 'planner', app: 'sspdf', access_token: s1.access_token });
ok(t2.success === true && TICKET.test(t2.ticket || ''), 'eco.tool.ticket إلى SSPDF', short(t2));
const r2 = await call('eco.redeem', { app: 'sspdf', ticket: t2.ticket });
const s2 = r2.ok ? await signIn(r2.token_hash) : {};
ok(r2.ok === true && !!s2.access_token && String(s2.user?.email || '').toLowerCase() === email, 'SSPDF يستبدلها ويفتح جلسة بالبريد نفسه', short(r2));

// 4) العبور الذي تبدؤه الوجهة مغلق في الخادم: لا عنوان مصدر ولا تذكرة مربوطة
const origin = await call('eco.origin', { app: 'leaders', to: 'planner' });
ok(origin.success === true && origin.url === null, 'eco.origin: null ما دام المفتاح مغلقًا', short(origin));
const bound = await call('eco.ticket', { app: 'planner', challenge: CONTRACT.vector.challenge }, token);
ok(bound.success !== true && bound.code === 'eco_failed', 'التذكرة المربوطة تُرفض ما دام المفتاح مغلقًا', short(bound));

// 5) بلا جلسة وبلا عضوية
const anon = await call('eco.tool.ticket', { from: 'planner', app: 'sspdf', access_token: 'x' });
ok(anon.success !== true && anon.status === 401, 'بلا جلسة دخول: لا تذكرة', short(anon));
const left = await call('eco.leave', {}, token);
const after = await call('eco.ticket', { app: 'planner' }, token);
ok(left.member === false && after.success !== true && after.code === 'eco_not_member', 'بعد الخروج من المنظومة: لا عبور', short(after));

console.log(fails ? `\n✗ ${fails} فرق في العبور` : '\n✓ العبور الحقيقي سليم');
process.exit(fails ? 1 : 0);
