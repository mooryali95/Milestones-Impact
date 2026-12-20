// المراقب الخارجي كل 5 دقائق (المرحلة 0، OPS-01): من Cloudflare لا من GitHub ولا Supabase، فيرى تعطل أيٍّ منهما.
// يسأل الدوال طلبًا حقيقيًا يمر بالقاعدة، والخطافين فحص صحة، والمواقع الثلاثة صفحتها. لا يقرأ بيانات ولا يحمل سرًّا:
// المفتاح العام للمشروع علني بطبيعته (في كل متصفح، وفي probe.yml).
// التنبيه عند فشلين متتاليين (نحو 10 دقائق) لا عند أول فشل عابر، ومرة عند العودة، ويُعاد كل 6 ساعات ما دام العطل قائمًا.
export const UPTIME_CRON = '*/5 * * * *';
export const FAILS_TO_ALERT = 2;
export const REALERT_MS = 6 * 36e5;
const TIMEOUT_MS = 20000;

/** الأهداف من متغيرات العامل: SUPABASE_URL وSUPABASE_ANON للدوال، والمواقع ثابتة. */
export function targets(env) {
  const base = String(env.SUPABASE_URL || '').replace(/\/+$/, '');
  const fn = (name) => `${base}/functions/v1/${name}`;
  const post = (name, action) => ({ name, url: fn(name), method: 'POST', body: JSON.stringify({ action }), expect: '"success":true', auth: true });
  const get = (name) => ({ name, url: fn(name), method: 'GET', expect: '"success":true' });
  const site = (name, url) => ({ name, url, method: 'GET', status: 200 });
  return [
    ...(base && env.SUPABASE_ANON ? [post('leaders-api', 'system.ping'), post('admin-api', 'ping'), post('user-api', 'ping'), post('send-otp', 'ping')] : []),
    ...(base ? [get('creem-webhook'), get('leaders-hooks')] : []),
    site('leaders', 'https://leaders.sunkvalue.com/'), site('home', 'https://mi.sunkvalue.com/'), site('admin', 'https://admin.sunkvalue.com/'),
  ];
}

export async function check(t, env, fetcher = fetch) {
  const t0 = Date.now();
  try {
    const headers = { 'user-agent': 'MilestoneImpactProbe/1.0 (+https://mi.sunkvalue.com)' };
    if (t.method === 'POST') Object.assign(headers, { 'content-type': 'application/json', origin: 'https://leaders.sunkvalue.com' });
    if (t.auth) Object.assign(headers, { apikey: env.SUPABASE_ANON, authorization: `Bearer ${env.SUPABASE_ANON}` });
    const r = await fetcher(t.url, { method: t.method, headers, body: t.body, signal: AbortSignal.timeout(TIMEOUT_MS) });
    const ms = Date.now() - t0;
    if (t.expect) {
      const text = await r.text();
      return text.includes(t.expect) ? { name: t.name, ok: true, ms } : { name: t.name, ok: false, ms, why: `HTTP ${r.status} بلا ${t.expect}` };
    }
    return r.status === t.status ? { name: t.name, ok: true, ms } : { name: t.name, ok: false, ms, why: `HTTP ${r.status}` };
  } catch (e) {
    return { name: t.name, ok: false, ms: Date.now() - t0, why: String(e?.name === 'TimeoutError' ? 'مهلة 20 ثانية' : e?.message || e).slice(0, 120) };
  }
}

/**
 * الحالة التالية وما يُنبَّه له. خالصة: prev = { [name]: { fails, down_at, alerted_at } }
 * @returns {{ state: object, down: {name:string, why:string, since:string}[], up: {name:string, minutes:number}[], changed: boolean }}
 */
export function step(prev, results, now = Date.now()) {
  const state = {}, down = [], up = [];
  let changed = false;
  for (const r of results) {
    const p = prev?.[r.name] || { fails: 0 };
    if (r.ok) {
      if (p.alerted_at) up.push({ name: r.name, minutes: Math.max(1, Math.round((now - Date.parse(p.down_at)) / 6e4)) });
      if (p.fails) changed = true;
      continue;
    }
    const s = { fails: p.fails + 1, down_at: p.down_at || new Date(now).toISOString(), alerted_at: p.alerted_at || null, why: r.why };
    const due = s.fails >= FAILS_TO_ALERT && (!s.alerted_at || now - Date.parse(s.alerted_at) >= REALERT_MS);
    if (due) { down.push({ name: r.name, why: r.why, since: s.down_at }); s.alerted_at = new Date(now).toISOString(); }
    state[r.name] = s;
    changed = true;
  }
  return { state, down, up, changed };
}

export function uptimeText({ down, up }) {
  const lines = [];
  if (down.length) lines.push(`🔴 لا يجيب: ${down.map((d) => `${d.name} (${d.why})`).join('، ')}. الدليل: RUNBOOK.md §3`);
  if (up.length) lines.push(`🟢 عاد: ${up.map((u) => `${u.name} بعد ${u.minutes} دقيقة`).join('، ')}`);
  return lines.join('\n');
}
