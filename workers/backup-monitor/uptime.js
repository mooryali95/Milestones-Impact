// المراقب الخارجي كل 5 دقائق (المرحلة 0، OPS-01): من Cloudflare لا من GitHub ولا Supabase، فيرى تعطل أيٍّ منهما.
// يسأل الدوال طلبًا حقيقيًا يمر بالقاعدة، والخطافين فحص صحة، والمواقع الثلاثة صفحتها. لا يقرأ بيانات ولا يحمل سرًّا:
// المفتاح العام للمشروع علني بطبيعته (في كل متصفح، وفي probe.yml).
// التنبيه عند فشلين متتاليين (نحو 10 دقائق) لا عند أول فشل عابر، ومرة عند العودة، ويُعاد كل 6 ساعات ما دام العطل قائمًا.
export const TICK_MS = 5 * 6e4;
export const FAILS_TO_ALERT = 2;
export const REALERT_MS = 6 * 36e5;
// الحالة تُكتب حين تتغير، ومرة كل ساعة ولو لم تتغير: فيُعرف من /uptime أن الفحص يجري. أقدم من ساعتين يعني أنه توقف
export const HEARTBEAT_MS = 55 * 6e4;
export const STALE_MS = 2 * 36e5;
const TIMEOUT_MS = 20000;
// الهدف الذي لا طلب له: المهمة التي تعمل كل ساعة داخل leaders-api، ويقول ردها على system.ping هل اكتمل تشغيل حديث
export const HOURLY = 'hourly';
const GRACE = 12;
const LATE_WHY = 'لم يكتمل تشغيل منذ أكثر من 3 ساعات';
// اسم كل هدف كما يصل المالك، وما الذي يفعله إن توقف
const FN_FIX = 'افتح حالة Supabase، ثم سجل الدالة في لوحتها.';
const SITE_FIX = 'افتح الموقع بنفسك. إن لم يفتح فآخر نشر في Cloudflare Pages.';
export const NAME_AR = {
  'leaders-api': ['خادم برنامج القادة', FN_FIX, 'https://status.supabase.com'], 'admin-api': ['خادم الإدارة', FN_FIX, 'https://status.supabase.com'],
  'user-api': ['خادم مصفوفة التأثير', FN_FIX, 'https://status.supabase.com'], 'send-otp': ['نموذج التواصل', FN_FIX, 'https://status.supabase.com'],
  'creem-webhook': ['استقبال المدفوعات', FN_FIX, 'https://status.supabase.com'], 'leaders-hooks': ['استقبال الحجوزات', FN_FIX, 'https://status.supabase.com'],
  leaders: ['موقع المشارك', SITE_FIX, 'https://leaders.sunkvalue.com'], home: ['الموقع الرئيسي', SITE_FIX, 'https://mi.sunkvalue.com'], admin: ['لوحة الإدارة', SITE_FIX, 'https://admin.sunkvalue.com'],
  [HOURLY]: ['المهمة التي تعمل كل ساعة', 'التذكيرات والبريد المؤجل متوقفة. افتح صحة المنصة واقرأ سطر «المهمة الساعية».', 'https://admin.sunkvalue.com/#/leaders/health'],
};
const nameAr = (n) => NAME_AR[n]?.[0] || n;
// حد فحص R2 اليومي نفسه (backup-check.mjs في restore-drill.yml). جدولة GitHub تتأخر ساعات، فبين ليلتين ناجحتين حتى نحو 32 ساعة،
// وليلة فائتة تجعلها نحو 48
export const MAX_HOURS = 36;

/** الأهداف من متغيرات العامل: SUPABASE_URL وSUPABASE_ANON للدوال، والمواقع ثابتة. */
export function targets(env) {
  const base = String(env.SUPABASE_URL || '').replace(/\/+$/, '');
  // المنطقة المثبتة نفسها التي يطلبها العملاء والمسبار (src/lib/api.js)
  const fn = (name) => `${base}/functions/v1/${name}?forceFunctionRegion=ap-south-1`;
  const post = (name, action) => ({ name, url: fn(name), method: 'POST', body: JSON.stringify({ action }), expect: '"success":true', auth: true });
  const get = (name) => ({ name, url: fn(name), method: 'GET', expect: '"success":true' });
  const site = (name, url, fallback) => ({ name, url, fallback, method: 'GET', status: 200 });
  return [
    ...(base && env.SUPABASE_ANON ? [post('leaders-api', 'system.ping'), post('admin-api', 'ping'), post('user-api', 'ping'), post('send-otp', 'ping')] : []),
    ...(base ? [get('creem-webhook'), get('leaders-hooks')] : []),
    site('leaders', 'https://leaders.sunkvalue.com/', 'https://mi-leaders.pages.dev/'), site('home', 'https://mi.sunkvalue.com/'),
    site('admin', 'https://admin.sunkvalue.com/', 'https://mi-admin.pages.dev/'),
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
      const hourly = /"hourly":"(ok|late|unknown)"/.exec(text)?.[1];
      return text.includes(t.expect) ? { name: t.name, ok: true, ms, ...(hourly ? { hourly } : {}) } : { name: t.name, ok: false, ms, why: `HTTP ${r.status} بلا ${t.expect}` };
    }
    // 403 من جدار حماية النطاق لعنوان الفاحص ليس تعطلًا (كما في probe.yml): يُسأل النشر نفسه على pages.dev، ولا يُقبل إلا بعنوان المنصة
    if (r.status === 403 && t.fallback && /cloudflare/i.test(r.headers.get('server') || '')) {
      const f = await fetcher(t.fallback, { method: 'GET', headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
      const ok = f.status === 200 && /<title>[^<]*Milestone Impact/i.test(await f.text());
      return ok ? { name: t.name, ok: true, ms: Date.now() - t0 } : { name: t.name, ok: false, ms: Date.now() - t0, why: `HTTP 403، والبديل HTTP ${f.status}` };
    }
    return r.status === t.status ? { name: t.name, ok: true, ms } : { name: t.name, ok: false, ms, why: `HTTP ${r.status}` };
  } catch (e) {
    return { name: t.name, ok: false, ms: Date.now() - t0, why: String(e?.name === 'TimeoutError' ? 'مهلة 20 ثانية' : e?.message || e).slice(0, 120) };
  }
}

/**
 * نتيجة المهمة الساعية من رد leaders-api. ما لا يُعرف (الخادم لا يجيب، أو نسخة لا تقولها، أو سجل لم يُقرأ) لا يُحكم به:
 * skip يبقي حالته السابقة كما هي، فلا إنذار كاذب ولا «عاد» كاذبة، وتعطل الخادم له تنبيهه وحده. وتوقف معروف لا يُقرأ سجله
 * يُعاد التنبيه به كل 6 ساعات كغيره. ونسخة تجيب بلا الكلمة (تراجع إلى نشر أقدم) تُخرج الهدف من الحالة، فلا يبقى متوقفًا بلا نهاية.
 * وبعد عودة الخادم تُمهل المهمة موعدها التالي (GRACE فحصًا كل 5 دقائق، فوق ساعة): تأخرها حينها من تعطله، لا عطل ثانٍ.
 * lag: ما مضى على التوقف قبل أن يُعرف، فمدة العطل عند العودة من أوله.
 */
export function hourlyResult(results) {
  const r = results.find((x) => x.name === 'leaders-api');
  if (r?.hourly === 'late') return { name: HOURLY, ok: false, why: LATE_WHY, lag: 3 * 36e5 };
  if (r?.hourly === 'ok') return { name: HOURLY, ok: true };
  return { name: HOURLY, skip: true, ...(r?.ok && !r.hourly ? { gone: true } : {}), ...(r?.hourly === 'unknown' ? { blind: true } : {}) };
}

/**
 * الحالة التالية وما يُنبَّه له. خالصة: prev = { [name]: { fails, down_at, alerted_at, up_at? } }
 * up_at: خدمة عادت ولم يصل بلاغ عودتها (يبقيها uptime في index.js)، فيُعاد البلاغ بمدة العطل نفسها، ويسقط بعد 6 ساعات.
 * @returns {{ state: object, down: {name:string, why:string, since:string}[], up: {name:string, minutes:number}[], changed: boolean }}
 */
export function step(prev, results, now = Date.now()) {
  const state = {}, down = [], up = [];
  // هدف لم يعد يُفحص يخرج من الحالة، وإلا بقي /uptime يعده متوقفًا إلى الأبد
  let changed = Object.keys(prev || {}).some((n) => !results.some((r) => r.name === n));
  for (const r of results) {
    const was = prev?.[r.name];
    if (r.skip) {
      if (!was) continue;
      if (r.gone) { changed = true; continue; }
      state[r.name] = was;
      if (r.blind && was.alerted_at && !was.up_at && now - Date.parse(was.alerted_at) >= REALERT_MS) {
        down.push({ name: r.name, why: 'كانت متوقفة، وتعذرت قراءة سجلها الآن', since: was.down_at });
        state[r.name] = { ...was, alerted_at: new Date(now).toISOString() };
        changed = true;
      }
      continue;
    }
    if (r.ok) {
      if (!was) continue;
      changed = true;
      const upAt = was.up_at ? Date.parse(was.up_at) : now;
      if (was.alerted_at && now - upAt < REALERT_MS) up.push({ name: r.name, minutes: Math.max(1, Math.round((upAt - Date.parse(was.down_at)) / 6e4)) });
      continue;
    }
    // عطل بعد عودة لم يُبلَّغ بها عطل جديد يُحسب من أوله
    const p = was && !was.up_at ? was : { fails: r.name === HOURLY && prev?.['leaders-api'] ? -GRACE : 0 };
    const s = { fails: p.fails + 1, down_at: p.down_at || new Date(now - (r.lag || 0)).toISOString(), alerted_at: p.alerted_at || null, why: r.why };
    const due = s.fails >= FAILS_TO_ALERT && (!s.alerted_at || now - Date.parse(s.alerted_at) >= REALERT_MS);
    if (due) { down.push({ name: r.name, why: r.why, since: s.down_at }); s.alerted_at = new Date(now).toISOString(); }
    state[r.name] = s;
    changed = true;
  }
  return { state, down, up, changed };
}

/** ما لا يجيب الآن من الحالة المحفوظة: العائد الذي لم يصل بلاغه ليس متوقفًا */
export const downNow = (state) => Object.keys(state || {}).filter((n) => !state[n].up_at);

const unitAr = (n, one, two, few, many) => (n === 1 ? one : n === 2 ? two : `${n} ${n % 100 >= 3 && n % 100 <= 10 ? few : many}`);
const minAr = (n) => unitAr(n, 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة');
const minutesAr = (n) => (n < 60 ? minAr(n) : `${unitAr(Math.floor(n / 60), 'ساعة', 'ساعتين', 'ساعات', 'ساعة')}${n % 60 ? ` و${minAr(n % 60)}` : ''}`);
export function uptimeText({ down, up }) {
  return [
    ...down.map((d) => { const [name, fix, link] = NAME_AR[d.name] || [d.name, 'الدليل: RUNBOOK.md §3', '']; return `🔴 متوقف: ${name}\n${fix}${link ? `\n${link}` : ''}\nالسبب: ${d.why} (${d.name})`; }),
    ...up.map((u) => `🟢 عاد: ${nameAr(u.name)}، وكان متوقفًا ${minutesAr(u.minutes)}`),
  ].join('\n\n');
}
