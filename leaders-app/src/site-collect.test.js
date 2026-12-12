// جامع الزيارات عند الحافة (قرار المالك «العمود الأوسط» 2026-11-29): المصنف على عينات User-Agent معروفة، وعدم تخزين عنوان IP
// ولا UA (حارس على الشيفرة والمخطط)، وتدوير الملح اليومي، وحد المعدل لكل مصدر مع عدّ المرفوض مجمّعًا، وترحيل 20261130100000 على PGlite.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';
import { buildRow, classify, netKey, cleanUtm, dailyVisitor, deviceClass, dwellBucket, inAppOf, netType, parseBrowser, parseOs, rateKey, riyadhDay, RULE_VERSION, validate } from '../../workers/collect/classify.js';
import { REJ_MAX_KEYS, handle, kvSalt, rejections, saltCache } from '../../workers/collect/index.js';

const root = join(__dirname, '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');

const UA = {
  gptbot: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.2; +https://openai.com/gptbot',
  claudebot: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)',
  chatgptUser: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot',
  googlebot: 'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.69 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  headless: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36',
  chrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  iphoneWa: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 WhatsApp/2.24.10.80',
  waPreview: 'WhatsApp/2.23.20.0 A',
  safari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  curl: 'curl/8.5.0',
};

describe('المصنف على عينات معروفة', () => {
  it('GPTBot وClaudeBot وكلاء تدريب، وChatGPT-User وكيل نيابة عن مستخدم', () => {
    expect(classify({ ua: UA.gptbot })).toMatchObject({ traffic_class: 'ai_agent', bot_name: 'GPTBot', ai_kind: 'training', confidence: 85 });
    expect(classify({ ua: UA.gptbot, cfVerified: true })).toMatchObject({ traffic_class: 'ai_agent', confidence: 95, reasons: ['cf_verified'] });
    expect(classify({ ua: UA.claudebot })).toMatchObject({ traffic_class: 'ai_agent', bot_name: 'ClaudeBot', ai_kind: 'training' });
    expect(classify({ ua: UA.chatgptUser })).toMatchObject({ traffic_class: 'ai_agent', bot_name: 'ChatGPT-User', ai_kind: 'user' });
  });
  it('Googlebot متحقق منه حين تؤكده Cloudflare وحدها، ومعلن غير متحقق بلا ذلك، وانتحال من شبكة منزلية', () => {
    expect(classify({ ua: UA.googlebot, cfVerified: true })).toMatchObject({ traffic_class: 'verified_bot', bot_name: 'Googlebot', confidence: 95, reasons: ['cf_verified'] });
    expect(classify({ ua: UA.googlebot })).toMatchObject({ traffic_class: 'declared_bot', bot_name: 'Googlebot', reasons: ['ua_bot_list'] });
    expect(classify({ ua: UA.googlebot, net: 'datacenter' }).traffic_class).toBe('declared_bot');
    expect(classify({ ua: UA.googlebot, net: 'residential' })).toMatchObject({ traffic_class: 'suspected_bot', reasons: ['ua_bot_spoof'] });
    expect(classify({ ua: UA.claudebot, net: 'residential' })).toMatchObject({ traffic_class: 'suspected_bot', reasons: ['ua_bot_spoof'] });
    expect(buildRow(validate(visit).ok, { ua: UA.googlebot, cf: { asn: 15169, verifiedBotCategory: 'Search Engine Crawler' } }).traffic_class).toBe('verified_bot');
  });
  it('البوتات العامة خارج القائمة مشتبهة ولو التصق bot بما قبله، وهاتف CUBOT بشري', () => {
    for (const ua of ['Mozilla/5.0 (compatible; SeznamBot/4.0; +https://o-seznam.cz/)', 'MauiBot (crawler.feedback+wc@gmail.com)', 'Mozilla/5.0 (compatible; Barkrowler/0.9; +https://babbar.tech/crawler)', 'SomethingBot/1.0', 'Mozilla/5.0 (compatible; SomeCrawler/2.1)']) {
      expect(classify({ ua }), ua).toMatchObject({ traffic_class: 'suspected_bot', reasons: ['ua_automation'] });
    }
    expect(classify({ ua: 'Mozilla/5.0 (Linux; Android 10; CUBOT X30) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' }).traffic_class).toBe('human');
  });
  it('HeadlessChrome وwebdriver وcurl مشتبهة بأسبابها', () => {
    expect(classify({ ua: UA.headless })).toMatchObject({ traffic_class: 'suspected_bot', confidence: 80, reasons: ['ua_headless'] });
    expect(classify({ ua: UA.chrome, webdriver: true }).reasons).toContain('webdriver');
    expect(classify({ ua: UA.curl }).traffic_class).toBe('suspected_bot');
    expect(classify({ ua: '' }).reasons).toContain('ua_empty');
    expect(classify({ ua: UA.chrome, noOrigin: true }).traffic_class).toBe('suspected_bot');
  });
  it('Chrome حقيقي بشري، بثقة أعلى مع التفاعل، ومركز البيانات وحده لا يقلبه، ومع إشارة ثانية مشتبه', () => {
    expect(classify({ ua: UA.chrome })).toMatchObject({ traffic_class: 'human', confidence: 60, reasons: ['no_signal'] });
    expect(classify({ ua: UA.chrome, engaged: true }).confidence).toBe(80);
    expect(classify({ ua: UA.chrome, net: 'datacenter' })).toMatchObject({ traffic_class: 'human', confidence: 45, reasons: ['datacenter'] });
    expect(classify({ ua: UA.chrome, net: 'datacenter', noLanguages: true })).toMatchObject({ traffic_class: 'suspected_bot', confidence: 60 });
    expect(classify({ ua: UA.chrome, net: 'datacenter', burstSource: true })).toMatchObject({ traffic_class: 'suspected_bot', confidence: 55 });
  });
  it('Safari على iPhone عبر iCloud Private Relay أو WARP (Cloudflare 13335) بشري، وChina Telecom سكني', () => {
    expect(netType({ asn: 13335, asOrganization: 'Cloudflare, Inc.' })).toBe('residential');
    expect(netType({ asn: 36183, asOrganization: 'Akamai Technologies' })).toBe('residential');
    expect(netType({ asn: 4134, asOrganization: 'Chinanet' })).toBe('residential');
    expect(netType({ asn: 16509, asOrganization: 'Amazon.com' })).toBe('datacenter');
    expect(buildRow(validate(visit).ok, { ua: UA.safari, cf: { asn: 13335, asOrganization: 'Cloudflare, Inc.', country: 'SA' } }).traffic_class).toBe('human');
  });
  it('متصفح واتساب المدمج بشري ومدمج، ومعاينة رابط واتساب بوت معلن', () => {
    expect(classify({ ua: UA.iphoneWa }).traffic_class).toBe('human');
    expect(inAppOf(UA.iphoneWa)).toBe('WhatsApp');
    expect(deviceClass(UA.iphoneWa)).toBe('mobile');
    expect(classify({ ua: UA.waPreview })).toMatchObject({ traffic_class: 'declared_bot', bot_name: 'WhatsApp' });
    // معاينة واتساب تأتي من خوادم ميتا، ولا تُعد انتحالًا حتى لو صُنفت شبكتها سكنية
    expect(classify({ ua: UA.waPreview, net: 'residential' }).traffic_class).toBe('declared_bot');
    expect(inAppOf(UA.waPreview)).toBeNull();
  });
  it('المتصفح والنظام ونوع الجهاز', () => {
    expect(parseBrowser(UA.chrome)).toEqual({ browser: 'Chrome', browser_major: 131 });
    expect(parseBrowser(UA.safari)).toEqual({ browser: 'Safari', browser_major: 17 });
    expect(parseBrowser(UA.headless).browser).toBe('Headless Chrome');
    expect(parseOs(UA.chrome)).toBe('Windows');
    expect(parseOs(UA.safari)).toBe('iOS');
    expect(parseOs('', '"Android"')).toBe('Android');
    expect(deviceClass(UA.chrome)).toBe('desktop');
    expect(deviceClass('Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 Chrome/131 Safari/537.36')).toBe('tablet');
  });
  it('نوع الشبكة من ASN، والرقم لا يخرج', () => {
    expect(netType({ asn: 16509, asOrganization: 'Amazon.com' })).toBe('datacenter');
    expect(netType({ asn: 25019, asOrganization: 'Saudi Telecom Company JSC' })).toBe('residential');
    expect(netType({})).toBe('unknown');
  });
  it('UTM بأحرف صغيرة بحد 100، ومعرّف النقر علم بلا قيمة، وشرائح البقاء', () => {
    expect(cleanUtm({ source: 'WhatsApp', medium: 'Social', campaign: 'x'.repeat(150), click: 'gclid' })).toMatchObject({ utm_source: 'whatsapp', utm_medium: 'social', click_id_kind: 'gclid' });
    expect(cleanUtm({ campaign: 'x'.repeat(150) }).utm_campaign).toHaveLength(100);
    expect(cleanUtm({ click: 'abc123' }).click_id_kind).toBeNull();
    expect([dwellBucket(500), dwellBucket(15000), dwellBucket(700000)]).toEqual(['lt2s', '10-30s', 'gt10m']);
  });
});

const visit = { site: 'mi-home', path: '/pricing.html?x=1', visit_id: '0b8e4a70-1111-4c2b-9a77-123456789abc', lang: 'ar-SA', vw: 390, utm: { source: 'whatsapp' } };

describe('لا تخزين لعنوان IP ولا UA', () => {
  it('الصف المكتوب مشتقات وحدها، ولا يحمل العنوان ولا UA ولا ASN ولا اسم الشبكة', async () => {
    const ip = '203.0.113.77';
    const v = validate(visit).ok;
    const vd = await dailyVisitor('a'.repeat(64), ip, UA.iphoneWa, 'mi-home');
    const row = buildRow(v, { ua: UA.iphoneWa, cf: { country: 'SA', asn: 25019, asOrganization: 'Saudi Telecom', city: 'Riyadh' }, visitorDay: vd });
    const flat = JSON.stringify(row);
    expect(flat).not.toContain(ip);
    expect(flat).not.toContain('25019');
    expect(flat).not.toContain('Saudi Telecom');
    expect(flat).not.toContain('Riyadh');
    expect(flat).not.toContain('AppleWebKit');
    expect(Object.keys(row)).not.toEqual(expect.arrayContaining(['ip']));
    for (const k of Object.keys(row)) expect(k).not.toMatch(/^(ip|ua|user_agent|asn|as_org|city|region)$/);
    expect(row).toMatchObject({ path: '/pricing.html', country: 'SA', net_type: 'residential', inapp: 'WhatsApp', traffic_class: 'human', rule_version: RULE_VERSION, utm_source: 'whatsapp', source: 'edge' });
    expect(row.visitor_day).toMatch(/^[0-9a-f]{16}$/);
  });
  it('حارس الشيفرة: العامل لا يسجل ولا يكتب العنوان ولا UA', () => {
    const src = read('workers/collect/index.js') + read('workers/collect/classify.js');
    expect(src).not.toMatch(/console\.(log|info|warn|error)/);
    expect(src).not.toMatch(/\b(ip|ua)\s*:\s*(ip|ua)\b/);
    expect(src).not.toMatch(/insert\([^)]*\bip\b/);
  });
  it('حارس المخطط: لا عمود لعنوان IP ولا UA ولا ASN في page_views ولا في الجداول الجديدة', () => {
    const sql = read('supabase/migrations/20261130100000_site_analytics_edge.sql') + read('supabase/migrations/20261025200000_site_analytics.sql');
    const cols = [...sql.matchAll(/add column if not exists (\w+)/g)].map((m) => m[1]);
    expect(cols.length).toBeGreaterThan(15);
    for (const c of cols) expect(c).not.toMatch(/^(ip|ip_addr|ip_address|ua|user_agent|asn|as_org|as_organization|city|region|latitude|longitude)$/);
    expect(sql).not.toMatch(/\b(ip_address|user_agent|ip_hash)\s+(text|inet)/);
  });
});

describe('تدوير الملح اليومي', () => {
  it('ملح واحد ليوم الرياض، وينسى ملح الأمس فور تبدل اليوم، والتجزئة لا تتطابق عبر اليومين', async () => {
    let t = Date.parse('2026-11-29T20:59:00Z'); // 23:59 الرياض
    let n = 0;
    const get = saltCache(async () => ({ day: riyadhDay(t), salt: `${++n}`.repeat(64).slice(0, 64) }), () => t);
    const s1 = await get();
    expect(await get()).toBe(s1);
    expect(n).toBe(1);
    t += 2 * 60e3; // 00:01 الرياض اليوم التالي
    const s2 = await get();
    expect(s2).not.toBe(s1);
    expect(n).toBe(2);
    const a = await dailyVisitor(s1, '198.51.100.1', UA.chrome, 'mi-home');
    const b = await dailyVisitor(s2, '198.51.100.1', UA.chrome, 'mi-home');
    expect(a).not.toBe(b);
    expect(await dailyVisitor(s1, '198.51.100.1', UA.chrome, 'mi-home')).toBe(a);
    expect(await dailyVisitor(null, '198.51.100.1', UA.chrome, 'mi-home')).toBeNull();
  });
  it('ملح يصل ليوم آخر لا يُستعمل', async () => {
    const get = saltCache(async () => ({ day: '2000-01-01', salt: 'f'.repeat(64) }), () => Date.parse('2026-11-29T10:00:00Z'));
    expect(await get()).toBeNull();
  });
});

const env = (over = {}) => ({ SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'svc', ALLOWED_ORIGINS: 'https://sunkvalue.com', ...over });
const req = (body, headers = {}) => new Request('https://sunkvalue.com/_mi/c', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { origin: 'https://sunkvalue.com', 'user-agent': UA.chrome, 'cf-connecting-ip': '198.51.100.9', ...headers } });

describe('حد المعدل والمرفوض', () => {
  it('ما يتجاوز حد المصدر 429 ويُعدّ مرفوضًا بلا هوية، والأصل الغريب 403', async () => {
    const calls = [];
    globalThis.fetch = async (url, init) => { calls.push({ url: String(url), body: init?.body }); return new Response(JSON.stringify([{ day: riyadhDay(), salt: 'c'.repeat(64) }]), { status: 200 }); };
    let left = 2;
    const keys = [];
    const e = env({ RATE: { limit: async ({ key }) => { keys.push(key); return { success: left-- > 0 }; } } });
    const waits = [];
    const ctx = { waitUntil: (p) => waits.push(p) };
    expect((await handle(req(visit), e, ctx)).status).toBe(204);
    expect((await handle(req(visit), e, ctx)).status).toBe(204);
    expect((await handle(req(visit), e, ctx)).status).toBe(429);
    expect((await handle(req(visit, { origin: 'https://evil.example' }), e, ctx)).status).toBe(403);
    await Promise.all(waits);
    // مفتاح الحد بصمة لا العنوان
    expect(keys.every((k) => /^[0-9a-f]{24}$/.test(k) && !k.includes('198.51'))).toBe(true);
    const inserts = calls.filter((c) => c.url.endsWith('/rest/v1/page_views'));
    expect(inserts).toHaveLength(2);
    for (const c of inserts) { expect(c.body).not.toContain('198.51.100.9'); expect(c.body).not.toContain('Windows NT'); }
    const rej = calls.filter((c) => c.url.endsWith('/rpc/analytics_reject')).map((c) => JSON.parse(c.body));
    expect(rej.map((r) => r.p_reason)).toContain('rate_limited');
    for (const r of rej) expect(JSON.stringify(r)).not.toContain('198.51');
  });
  it('المرفوض يُجمع ويُرسل مرة كل 10 ثوانٍ على الأكثر', async () => {
    let t = 0;
    const sent = [];
    const r = rejections(async (rows) => sent.push(rows), () => t);
    r.add('rate_limited'); r.add('rate_limited'); r.add('bad_site', 'x'); r.add('bad_site', 'y'); r.add('bad_event', 'mi-home');
    await r.maybeFlush();
    // قيمة site من المهاجم تصير «other»، فلا تصنع صفوفًا بلا حد
    expect(sent[0]).toEqual(expect.arrayContaining([{ p_reason: 'rate_limited', p_site: null, p_n: 2 }, { p_reason: 'bad_site', p_site: 'other', p_n: 2 }, { p_reason: 'bad_event', p_site: 'mi-home', p_n: 1 }]));
    expect(sent[0]).toHaveLength(3);
    r.add('rate_limited'); t += 5000;
    expect(await r.maybeFlush()).toBeNull();
    t += 6000;
    await r.maybeFlush();
    expect(sent[1]).toEqual([{ p_reason: 'rate_limited', p_site: null, p_n: 1 }]);
  });
  it('الحمولة الخاطئة ترفض بسببها، والموقع والحدث من قائمة مغلقة', async () => {
    expect(validate({ ...visit, site: 'evil' }).reason).toBe('bad_site');
    expect(validate({ ...visit, event: 'drop_table' }).reason).toBe('bad_event');
    expect(validate({ ...visit, visit_id: 'x' }).reason).toBe('bad_visit');
    expect(validate({ ...visit, path: 'http://x' }).reason).toBe('bad_path');
    globalThis.fetch = async () => new Response('[]');
    expect((await handle(req('{oops'), env())).status).toBe(400);
    expect((await handle(req('x'.repeat(5000)), env())).status).toBe(413);
    expect((await handle(new Request('https://sunkvalue.com/_mi/c', { method: 'PUT' }), env())).status).toBe(405);
    // GET على المسار نفسه صحة العامل (المسارات /_mi/c* في wrangler.toml فيمر /health أيضًا)
    expect((await handle(new Request('https://sunkvalue.com/_mi/c/health'), env())).status).toBe(200);
    // المضيفات المقيسة وحدها (mi وleaders وmatrix)، بلا الجذر: يحرس تطابقها كاملًا tests/home/site-collect.test.js
    expect(read('workers/collect/wrangler.toml')).toMatch(/pattern = "mi\.sunkvalue\.com\/_mi\/c\*"/);
    expect(read('workers/collect/wrangler.toml')).not.toMatch(/pattern = "sunkvalue\.com\//);
    // جسم chunked بلا content-length يُقطع عند الحد
    const big = new ReadableStream({ start(c) { for (let i = 0; i < 10; i++) c.enqueue(new TextEncoder().encode('x'.repeat(1000))); c.close(); } });
    expect((await handle(new Request('https://sunkvalue.com/_mi/c', { method: 'POST', body: big, duplex: 'half', headers: { origin: 'https://sunkvalue.com' } }), env())).status).toBe(413);
  });
  it('المرفوض بسقف 50 مفتاحًا، والمُحيل أصل ومسار بلا استعلام', () => {
    const r = rejections(async () => null, () => 0);
    for (let i = 0; i < 200; i++) r.add(`r${i}`, 'mi-home');
    expect(r.size()).toBeLessThanOrEqual(REJ_MAX_KEYS);
    expect(validate({ ...visit, referrer: 'https://www.google.com/search?q=secret&email=a@b.c#x' }).ok.referrer).toBe('https://www.google.com/search');
    expect(validate({ ...visit, referrer: 'javascript:alert(1)' }).ok.referrer).toBeNull();
  });
  it('مفتاح حد المعدل مملح: البصمة نفسها لا تُعكس بتجزئة العنوان وحده', async () => {
    const a = await rateKey('198.51.100.9', 's1'), b = await rateKey('198.51.100.9', 's2');
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[0-9a-f]{24}$/);
  });
  it('إشارة المصدر: تدوير visit_id من مصدر واحد يعلَّم burst_source بعد حد SOURCE_RATE', async () => {
    const bodies = [];
    globalThis.fetch = async (url, init) => { if (String(url).endsWith('/page_views')) bodies.push(JSON.parse(init.body)); return new Response(JSON.stringify([{ day: riyadhDay(), salt: 'c'.repeat(64) }]), { status: 200 }); };
    let n = 0;
    const e = env({ SOURCE_RATE: { limit: async () => ({ success: n++ < 2 }) } });
    const waits = [];
    const ctx = { waitUntil: (p) => waits.push(p) };
    for (let i = 0; i < 3; i++) await handle(req({ ...visit, visit_id: `rotate-${i}-abcdef` }), e, ctx);
    await Promise.all(waits);
    expect(bodies.map((b) => b.reasons.includes('burst_source'))).toEqual([false, false, true]);
  });
  it('الملح من KV حين يُربط SALTS: يولّده العامل بانتهاء 26 ساعة ولا يطلبه من القاعدة', async () => {
    const store = new Map(), puts = [];
    const kv = { get: async (k) => store.get(k) ?? null, put: async (k, v, o) => { puts.push(o); store.set(k, v); } };
    const get = kvSalt(kv);
    const a = await get(), b = await get();
    expect(a.salt).toMatch(/^[0-9a-f]{64}$/);
    expect(b.salt).toBe(a.salt);
    expect(a.day).toBe(riyadhDay());
    expect(puts).toEqual([{ expirationTtl: 26 * 3600 }]);
  });
});

// ── الترحيل على قاعدة مؤقتة ──
const BEFORE = `
  create role anon; create role authenticated; create role service_role;
  create schema leaders; create table leaders.schema_migrations (name text primary key);
`;
const LOCK = `
  revoke all on public.page_views from anon, authenticated;
  grant insert (site, path, title, referrer, visit_id, device, lang) on public.page_views to anon;
  grant usage on sequence public.page_views_id_seq to anon;
  create function public.page_views_guard() returns trigger language plpgsql security definer set search_path = '' as $$
  begin
    if (select count(*) from public.page_views where created_at > now() - interval '1 minute') >= 600 then return null; end if;
    return new;
  end $$;
  create trigger page_views_guard before insert on public.page_views for each row execute function public.page_views_guard();
`;
const as = async (db, role, sql) => { await db.exec(`set role ${role}`); try { return await db.query(sql); } finally { await db.exec('reset role'); } };
async function fresh() {
  const db = new PGlite();
  await db.exec(BEFORE);
  await db.exec(read('supabase/migrations/20261025200000_site_analytics.sql'));
  await db.exec(LOCK);
  await db.exec(read('supabase/migrations/20261130100000_site_analytics_edge.sql'));
  return db;
}

describe('ترحيل 20261130100000_site_analytics_edge', () => {
  it('متسامح، وإعادته آمنة، والقناة مولّدة للقديم والجديد', async () => {
    const SQL = read('supabase/migrations/20261130100000_site_analytics_edge.sql');
    expect(SQL.split('\n')[0]).toMatch(/^-- deploy-gate: tolerant/);
    const db = await fresh();
    await db.exec(SQL);
    await db.exec(`insert into public.page_views (site, path, visit_id, referrer) values
      ('mi-home', '/', 'v1', 'https://chatgpt.com/'), ('mi-home', '/', 'v2', 'https://www.google.com/search'), ('mi-home', '/', 'v3', null),
      ('mi-home', '/', 'v4', 'https://wa.me/x'), ('mi-home', '/', 'v5', 'https://leaders.sunkvalue.com/'), ('mi-home', '/', 'v6', 'https://blog.example/a')`);
    await db.exec(`insert into public.page_views (site, path, visit_id, utm_source, utm_medium) values ('mi-home', '/', 'v7', 'newsletter', 'email'), ('mi-home', '/', 'v8', 'google', 'cpc')`);
    const r = (await db.query('select visit_id, channel from public.page_views order by visit_id')).rows.map((x) => x.channel);
    expect(r).toEqual(['ai', 'search', 'direct', 'social', 'internal', 'referral', 'email', 'paid']);
  });

  it('الزائر لا يكتب الفئة ولا المصدر ولا المشتقات، ولا ينادي الدوال', async () => {
    const db = await fresh();
    await as(db, 'anon', "insert into public.page_views (site, path, visit_id) values ('mi-home', '/', 'v1')");
    await expect(as(db, 'anon', "insert into public.page_views (site, path, visit_id, traffic_class) values ('mi-home', '/', 'v1', 'human')")).rejects.toThrow(/permission denied/);
    await expect(as(db, 'anon', "insert into public.page_views (site, path, visit_id, source) values ('mi-home', '/', 'v1', 'edge')")).rejects.toThrow(/permission denied/);
    for (const fn of ['public.analytics_salt()', "public.analytics_reject('bad_site')", "public.analytics_report(now() - interval '1 day', now())", 'public.analytics_retention()']) {
      await expect(as(db, 'anon', `select ${fn}`)).rejects.toThrow(/permission denied/);
      await expect(as(db, 'authenticated', `select ${fn}`)).rejects.toThrow(/permission denied/);
    }
    expect((await db.query("select traffic_class, source from public.page_views")).rows[0]).toEqual({ traffic_class: 'unknown', source: 'legacy' });
  });

  it('الملح: صف ليوم الرياض الجاري وحده، ثابت في يومه، ويتلف ما سواه', async () => {
    const db = await fresh();
    await db.exec("insert into public.analytics_salts values ('2026-01-01', repeat('a', 64))");
    const a = (await as(db, 'service_role', 'select * from public.analytics_salt()')).rows[0];
    const b = (await as(db, 'service_role', 'select * from public.analytics_salt()')).rows[0];
    expect(a.salt).toMatch(/^[0-9a-f]{64}$/);
    expect(b.salt).toBe(a.salt);
    expect((await db.query('select count(*)::int n from public.analytics_salts')).rows[0].n).toBe(1);
  });

  it('المرفوض صف مجمع لكل (دقيقة، سبب، موقع)', async () => {
    const db = await fresh();
    await as(db, 'service_role', "select public.analytics_reject('rate_limited', null, 3)");
    await as(db, 'service_role', "select public.analytics_reject('rate_limited', null, 2)");
    await expect(db.query("select public.analytics_reject('free text')")).rejects.toThrow(/check/);
    expect((await db.query('select reason, site, n from public.analytics_rejections')).rows).toEqual([{ reason: 'rate_limited', site: '', n: 5 }]);
  });

  it('التقرير بالمرشحات: الفئة والقناة والجهاز والمسار والحدث، والسابقة بالإجماليات وحدها', async () => {
    const db = await fresh();
    // الأوقات من منتصف يوم الرياض الجاري، لا من now(): الزائر يُعد لكل يوم رياض، فزيارة تعبر منتصف ليل الرياض (21:00Z) كانت تُعد زائرين
    await db.exec(`insert into public.page_views (site, path, visit_id, event, source, traffic_class, confidence, device_class, utm_source, visitor_day, country, net_type, created_at) values
      ('mi-home', '/', 'h1', 'view', 'edge', 'human', 60, 'mobile', 'whatsapp', 'aaaaaaaaaaaaaaaa', 'SA', 'residential', ((date_trunc('day', now() at time zone 'Asia/Riyadh') + interval '12 hours') at time zone 'Asia/Riyadh') - interval '1 hour'),
      ('mi-home', '/pricing.html', 'h1', 'view', 'edge', 'human', 60, 'mobile', null, 'aaaaaaaaaaaaaaaa', 'SA', 'residential', ((date_trunc('day', now() at time zone 'Asia/Riyadh') + interval '12 hours') at time zone 'Asia/Riyadh') - interval '50 minutes'),
      ('mi-home', '/pricing.html', 'h1', 'cta_click', 'edge', 'human', 60, 'mobile', null, 'aaaaaaaaaaaaaaaa', 'SA', 'residential', ((date_trunc('day', now() at time zone 'Asia/Riyadh') + interval '12 hours') at time zone 'Asia/Riyadh') - interval '49 minutes'),
      ('mi-home', '/', 'h2', 'view', 'edge', 'human', 80, 'desktop', null, 'bbbbbbbbbbbbbbbb', 'AE', 'residential', ((date_trunc('day', now() at time zone 'Asia/Riyadh') + interval '12 hours') at time zone 'Asia/Riyadh') - interval '2 hours'),
      ('mi-home', '/', 'b1', 'view', 'edge', 'ai_agent', 90, 'bot', null, null, 'US', 'datacenter', ((date_trunc('day', now() at time zone 'Asia/Riyadh') + interval '12 hours') at time zone 'Asia/Riyadh') - interval '3 hours'),
      ('mi-matrix', '/', 'm1', 'view', 'edge', 'human', 60, 'desktop', null, 'cccccccccccccccc', 'SA', 'residential', ((date_trunc('day', now() at time zone 'Asia/Riyadh') + interval '12 hours') at time zone 'Asia/Riyadh') - interval '3 hours')`);
    await db.exec("update public.page_views set engaged = true where visit_id = 'h2'");
    await db.exec("update public.page_views set bot_name = 'GPTBot', ai_kind = 'training' where visit_id = 'b1'");
    const rep = async (f, totals = false) => (await as(db, 'service_role', `select public.analytics_report(now() - interval '1 day', now() + interval '1 day', '${JSON.stringify(f)}'::jsonb, ${totals}) r`)).rows[0].r;
    const all = await rep({});
    expect(all.totals).toMatchObject({ views: 5, visits: 4, conversions: 1 });
    const human = await rep({ class: 'human', site: 'mi-home' });
    expect(human.totals).toMatchObject({ views: 3, visits: 2, visitors: 2, engaged: 1 });
    expect(human.classes.find((c) => c.label === 'ai_agent').visits).toBe(1);
    expect(human.bots[0]).toMatchObject({ class: 'ai_agent', label: 'GPTBot', ai_kind: 'training' });
    expect((await rep({ class: 'human', channel: 'social' })).totals.visits).toBe(1);
    expect((await rep({ device: 'desktop' })).totals.visits).toBe(2);
    expect((await rep({ path: '/pricing' })).totals.views).toBe(1);
    expect((await rep({ event: 'cta_click' })).totals.visits).toBe(1);
    expect((await rep({ country: 'AE' })).totals.visits).toBe(1);
    expect((await rep({ landing: '/' })).totals.visits).toBe(4);
    expect((await rep({ min_conf: 80 })).totals.visits).toBe(2);
    const t = await rep({}, true);
    expect(Object.keys(t)).toEqual(['totals']);
    expect(all.dims.find((x) => x.dim === 'net' && x.label === 'datacenter').visits).toBe(1);
  });

  it('الافتراضي likely_human يعد المسار القديم (unknown)، والفئة للزيارة من أول مشاهدة، والمسار حرفي، والساعات الصفرية في خط الأساس', async () => {
    const db = await fresh();
    await db.exec(`insert into public.page_views (site, path, visit_id, created_at) values ('mi-home', '/', 'old1', now() - interval '2 hours'), ('mi-home', '/a_b', 'old2', now() - interval '2 hours'), ('mi-home', '/axb', 'old3', now() - interval '2 hours')`);
    // زيارة مختلطة: أول مشاهدة مشتبهة (burst) ثم صف تفاعل بشري، فتُعد مرة واحدة في فئة أول مشاهدة
    await db.exec(`insert into public.page_views (site, path, visit_id, event, source, traffic_class, confidence, engaged, created_at) values
      ('mi-home', '/x', 'mix', 'view', 'edge', 'suspected_bot', 45, null, now() - interval '1 hour'),
      ('mi-home', '/x', 'mix', 'engage', 'edge', 'human', 80, true, now() - interval '59 minutes'),
      ('mi-home', '/', 'h9', 'view', 'edge', 'human', 60, null, now() - interval '1 hour')`);
    const rep = async (f) => (await as(db, 'service_role', `select public.analytics_report(now() - interval '1 day', now() + interval '1 day', '${JSON.stringify(f)}'::jsonb, false) r`)).rows[0].r;
    expect((await rep({ class: 'likely_human' })).totals.visits).toBe(4);
    expect((await rep({ class: 'human' })).totals.visits).toBe(1);
    const sus = await rep({ class: 'suspected_bot' });
    expect(sus.totals).toMatchObject({ visits: 1, engaged: 1 });
    const cls = Object.fromEntries((await rep({})).classes.map((c) => [c.label, c.visits]));
    expect(cls).toEqual({ unknown: 3, suspected_bot: 1, human: 1 });
    // _ حرفية في بادئة المسار لا محرف بدل
    expect((await rep({ path: '/a_' })).totals.visits).toBe(1);
    const base = (await as(db, 'service_role', `select public.analytics_report_site(now() - interval '1 day', now() + interval '1 day', null) r`)).rows[0].r;
    expect(base.anomalies).toEqual([]);
    expect(read('supabase/migrations/20261130100000_site_analytics_edge.sql')).toMatch(/cron\.schedule\('site-analytics-salt-purge', '1 21 \* \* \*'/);
  });

  it('الاحتفاظ: ما تجاوز 13 شهرًا يُجمع بلا visit_id ثم يُحذف', async () => {
    const db = await fresh();
    await db.exec(`insert into public.page_views (site, path, visit_id, created_at) values ('mi-home', '/', 'old1', now() - interval '14 months'), ('mi-home', '/', 'old2', now() - interval '14 months'), ('mi-home', '/', 'new', now())`);
    await db.exec("insert into public.analytics_rejections values (now() - interval '100 days', 'bad_site', '', 4)");
    const r = (await as(db, 'service_role', 'select public.analytics_retention() r')).rows[0].r;
    expect(r).toMatchObject({ purged: 2, rejections: 1 });
    expect((await db.query('select count(*)::int n from public.page_views')).rows[0].n).toBe(1);
    const roll = (await db.query('select views, visits, channel, country from public.analytics_rollup')).rows;
    expect(roll).toEqual([{ views: 2, visits: 2, channel: 'direct', country: '--' }]);
    expect(Object.keys((await db.query('select * from public.analytics_rollup')).rows[0])).not.toContain('visit_id');
  });

  it('حارس المسار القديم لا يحد الجامع', async () => {
    const db = await fresh();
    await db.exec("insert into public.page_views (site, path, visit_id) select 'mi-home', '/', 'x' from generate_series(1, 600)");
    await db.exec("insert into public.page_views (site, path, visit_id) values ('mi-home', '/', 'drop')");
    await db.exec("insert into public.page_views (site, path, visit_id, source) values ('mi-home', '/', 'edge1', 'edge')");
    const ids = (await db.query("select visit_id from public.page_views where visit_id in ('drop', 'edge1')")).rows.map((x) => x.visit_id);
    expect(ids).toEqual(['edge1']);
  });
});

describe('ترحيل 20261212150000_page_views_close_anon_insert', () => {
  const NAME = 'supabase/migrations/20261212150000_page_views_close_anon_insert.sql';
  it('متسامح بسببه في سطره الأول', () => {
    expect(read(NAME).split('\n')[0]).toMatch(/^-- deploy-gate: tolerant \S/);
  });
  it('بعده لا يدرج anon ولا authenticated في page_views بأي عمود، والخادم يدرج ويقرأ، وإعادته آمنة', async () => {
    const db = await fresh();
    // شرط مسبق: قبل الترحيل كان لـ anon منحة إدراج وسياسته قائمة، فلا يمر الاختبار فارغًا
    expect((await db.query("select has_any_column_privilege('anon', 'public.page_views', 'insert') c")).rows[0].c).toBe(true);
    expect((await db.query("select count(*)::int n from pg_policies where tablename = 'page_views' and policyname = 'anon can insert page views'")).rows[0].n).toBe(1);
    const SQL = read(NAME);
    await db.exec(SQL);
    await db.exec(SQL);
    for (const role of ['anon', 'authenticated']) {
      await expect(as(db, role, "insert into public.page_views (site, path, visit_id) values ('mi-home', '/', 'v1')")).rejects.toThrow(/permission denied/);
      await expect(as(db, role, "insert into public.page_views (site, path, title, referrer, visit_id, device, lang) values ('mi-home', '/', 't', null, 'v1', 'desktop', 'ar')")).rejects.toThrow(/permission denied/);
    }
    const priv = (await db.query(`select
        has_table_privilege('anon', 'public.page_views', 'insert') t_anon,
        has_any_column_privilege('anon', 'public.page_views', 'insert') c_anon,
        has_any_column_privilege('authenticated', 'public.page_views', 'insert') c_auth,
        has_table_privilege('service_role', 'public.page_views', 'insert') t_srv,
        has_table_privilege('service_role', 'public.page_views', 'select') s_srv`)).rows[0];
    expect(priv).toEqual({ t_anon: false, c_anon: false, c_auth: false, t_srv: true, s_srv: true });
    expect((await db.query("select count(*)::int n from pg_policies where tablename = 'page_views' and policyname = 'anon can insert page views'")).rows[0].n).toBe(0);
    await db.exec('alter role service_role bypassrls'); // كما في Supabase: مفتاح الخادم يتجاوز RLS
    await as(db, 'service_role', "insert into public.page_views (site, path, visit_id, source) values ('mi-home', '/', 'e1', 'edge')");
    expect((await as(db, 'service_role', "select visit_id from public.page_views")).rows).toEqual([{ visit_id: 'e1' }]);
    expect((await db.query("select name from leaders.schema_migrations where name = '20261212150000_page_views_close_anon_insert'")).rows).toHaveLength(1);
  });
  it('اللقطة المجمعة بلا سياسة الإدراج العامة ولا منحة anon على page_views', () => {
    const base = read('supabase/schema/baseline.sql');
    expect(base).not.toMatch(/anon can insert page views/);
    expect(base).not.toMatch(/grant insert[^;]*on table public\.page_views to anon/);
  });
});

describe('T-18: مفتاح الحد للشبكة', () => {
  it('IPv6 بالبادئة /64: تبديل العنوان داخلها لا يغيّر المفتاح', async () => {
    expect(netKey('2001:db8:1:2:aaaa::1')).toBe('2001:db8:1:2::/64');
    expect(netKey('2001:0db8:0001:0002:ffff:ffff:ffff:ffff')).toBe('2001:db8:1:2::/64');
    expect(netKey('2001:db8::5')).toBe('2001:db8:0:0::/64');
    expect(await rateKey('2001:db8:1:2::a', 's')).toBe(await rateKey('2001:db8:1:2:9:8:7:6', 's'));
    expect(await rateKey('2001:db8:1:2::a', 's')).not.toBe(await rateKey('2001:db8:1:3::a', 's'));
  });
  it('IPv4 بعنوانه، والمعيّن في IPv6 كعنوانه', async () => {
    expect(netKey('198.51.100.9')).toBe('198.51.100.9');
    expect(netKey('::ffff:198.51.100.9')).toBe('198.51.100.9');
    expect(await rateKey('198.51.100.9', 's')).not.toBe(await rateKey('198.51.100.10', 's'));
  });
});

describe('T-18: سقف عام لصفوف الحافة', () => {
  const sql = read('supabase/migrations/20261206150000_site_analytics_edge_cap.sql');
  it('الحارس لا يستثني صفوف edge بلا سقف، ويعدّ المرفوض', () => {
    expect(sql).not.toMatch(/if new\.source = 'edge' then return new; end if;/);
    expect(sql).toMatch(/nm > 1000/);
    expect(sql).toMatch(/where b\.n < 60000/);
    expect(sql).toMatch(/analytics_reject\('over_cap'/);
    expect(sql).toMatch(/'over_cap'\)\)/);
  });
});

// نبضة ما بعد النشر (scripts/ops/collect-smoke.mjs): تمر بمسار التحقق والتصنيف الحقيقي، وتُخزن غير بشرية فلا تدخل العدّ
describe('نبضة ما بعد نشر الجامع', async () => {
  const { smokePulse, runSmoke, SMOKE_PATH, PROD_ENDPOINT } = await import('../../scripts/ops/collect-smoke.mjs');
  it('الحمولة والرؤوس تمر validate وhandle، والصف suspected_bot بمسار /_mi/smoke فيُستبعد من likely_human', async () => {
    const p = smokePulse('12345678', 2);
    expect(p.visit_id).toBe('smoke-12345678-2');
    expect(validate(p.body).ok).toMatchObject({ site: 'mi-home', event: 'view', path: SMOKE_PATH, visit_id: p.visit_id });
    const calls = [];
    globalThis.fetch = async (url, init) => { calls.push({ url: String(url), body: init?.body }); return new Response(JSON.stringify([{ day: riyadhDay(), salt: 'c'.repeat(64) }]), { status: 200 }); };
    const waits = [];
    // كما يرسلها node fetch من خادم GitHub: بلا Origin، وشبكة مركز بيانات
    const r = new Request('https://mi.sunkvalue.com/_mi/c', { method: 'POST', body: JSON.stringify(p.body), headers: { ...p.headers, 'cf-connecting-ip': '20.1.2.3' } });
    Object.defineProperty(r, 'cf', { value: { asn: 8075, asOrganization: 'Microsoft Azure' } });
    expect((await handle(r, env(), { waitUntil: (x) => waits.push(x) })).status).toBe(204);
    await Promise.all(waits);
    const ins = calls.filter((c) => c.url.endsWith('/rest/v1/page_views')).map((c) => JSON.parse(c.body));
    expect(ins).toHaveLength(1);
    expect(ins[0]).toMatchObject({ source: 'edge', site: 'mi-home', path: SMOKE_PATH, visit_id: p.visit_id, traffic_class: 'suspected_bot' });
    expect(ins[0].reasons).toEqual(expect.arrayContaining(['ua_automation', 'no_origin']));
    expect(['human', 'unknown']).not.toContain(ins[0].traffic_class);
    // ومن شبكة سكنية أيضًا لا يصير بشريًا
    expect(classify({ ua: p.headers['User-Agent'], net: 'residential', noOrigin: true }).traffic_class).toBe('suspected_bot');
  });
  const fake = (pulse, rows) => {
    const seen = [];
    const f = async (url, init) => {
      seen.push({ url: String(url), method: init?.method || 'GET' });
      if (String(url).endsWith('/_mi/c')) return new Response(null, { status: pulse(String(url)) });
      if (String(url).includes('/page_views')) return new Response(JSON.stringify(rows()), { status: 200 });
      return new Response(JSON.stringify([{ reason: 'over_cap', n: 2 }]), { status: 200 });
    };
    return { f, seen };
  };
  const opts = { supabaseUrl: 'https://db.test', serviceKey: 'svc-secret', runId: '9', attempt: '1', workersUrl: 'https://mi-collect.acct.workers.dev', timeoutMs: 30_000, everyMs: 10_000 };
  it('يصل الصف: ok، والسطور أعداد وحالات بلا مفتاح', async () => {
    let n = 0; let t = 0;
    const { f } = fake(() => 204, () => (++n >= 3 ? [{ visit_id: 'smoke-9-1' }] : []));
    const r = await runSmoke(opts, { fetch: f, wait: async (ms) => { t += ms; }, now: () => t });
    expect(r.outcome).toBe('ok');
    expect(r.lines).toContain('rejections since t0: db_error=0 over_cap=2');
    expect(r.lines.join('\n')).not.toMatch(/svc-secret/);
  });
  it('لا يصل الصف خلال المهلة: failed', async () => {
    let t = 0;
    const { f } = fake(() => 204, () => []);
    expect((await runSmoke(opts, { fetch: f, wait: async (ms) => { t += ms; }, now: () => t })).outcome).toBe('failed');
  });
  it('403 من النطاق يُعاد على workers.dev، و403 من الطريقين «غير متحقق» لا نجاح', async () => {
    const both = fake(() => 403, () => [{ visit_id: 'x' }]);
    expect((await runSmoke(opts, { fetch: both.f, wait: async () => {}, now: () => 0 })).outcome).toBe('unverified');
    expect(both.seen.map((s) => s.url)).toEqual([PROD_ENDPOINT, 'https://mi-collect.acct.workers.dev/_mi/c']);
    const fallback = fake((u) => (u === PROD_ENDPOINT ? 403 : 204), () => [{ visit_id: 'smoke-9-1' }]);
    expect((await runSmoke(opts, { fetch: fallback.f, wait: async () => {}, now: () => 0 })).outcome).toBe('ok');
  });
  it('تعذّر قراءة page_views (401/403/شبكة/غير JSON) نتيجة unreadable بحالتها، لا «لم يصل الصف»', async () => {
    for (const [resp, st] of [[() => new Response('{}', { status: 401 }), 401], [() => new Response('{}', { status: 403 }), 403], [() => { throw new Error('net'); }, 0], [() => new Response('<html>', { status: 200 }), -1]]) {
      let t = 0;
      const f = async (url) => (String(url).endsWith('/_mi/c') ? new Response(null, { status: 204 }) : resp());
      const r = await runSmoke(opts, { fetch: f, wait: async (ms) => { t += ms; }, now: () => t });
      expect(r.outcome).toBe('unreadable');
      expect(r.lines).toContain(`read page_views: unavailable, status ${st}`);
      expect(r.lines.join('\n')).not.toMatch(/row in page_views: no/);
    }
  });
  it('403 مع WORKERS_URL مفقود أو غير صالح: التخطي مذكور في السطور والنتيجة، وأصل workers.dev بشرطة أو مسار يُقبل', async () => {
    for (const [w, why] of [['', 'WORKERS_URL missing'], ['http://x.workers.dev', 'WORKERS_URL not a https workers.dev URL'], ['https://evil.example', 'WORKERS_URL not a https workers.dev URL']]) {
      const k = fake(() => 403, () => []);
      const r = await runSmoke({ ...opts, workersUrl: w }, { fetch: k.f, wait: async () => {}, now: () => 0 });
      expect(r.outcome).toBe('unverified');
      expect(r.retrySkipped).toBe(why);
      expect(r.lines).toContain(`pulse workers.dev: skipped (${why})`);
      expect(k.seen).toHaveLength(1);
    }
    const slash = fake((u) => (u === PROD_ENDPOINT ? 403 : 204), () => [{ visit_id: 'smoke-9-1' }]);
    const r = await runSmoke({ ...opts, workersUrl: 'https://mi-collect.acct.workers.dev/' }, { fetch: slash.f, wait: async () => {}, now: () => 0 });
    expect(r.outcome).toBe('ok');
    expect(slash.seen[1].url).toBe('https://mi-collect.acct.workers.dev/_mi/c');
  });
});
