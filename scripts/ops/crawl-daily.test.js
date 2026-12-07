// قناة الزحف اليومية (البوتات المرحلة 3): التصنيف بالمصدر الواحد للجامع، واقتطاع المسار وإخفاء المعرّف، والتجميع بسقف المسارات،
// واستعلام قراءة وحدها للمواقع الثلاثة بيوم الرياض، والرجوع إلى المنطقة عند رفض صلاحية الحساب، والكتابة بـ analytics_crawl_put.
// ولا UA ولا IP في أي صف يغادر السكربت.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import yaml from 'js-yaml';
import { describe, expect, it } from 'vitest';
import {
  aggregate, buildQuery, classifyRow, crawlPath, dayExists, fetchDay, HOST_SITE, PATHS_PER_SITE, putDay, riyadhDayRange, riyadhYesterday,
} from './crawl-daily.mjs';
import { RULE_VERSION } from '../../workers/collect/classify.js';

const root = join(__dirname, '../..');
const UA = {
  gpt: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.2; +https://openai.com/gptbot',
  oai: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36; compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot',
  google: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  readAloud: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Mobile Safari/537.36 (compatible; Google-Read-Aloud; +https://support.google.com/webmasters/answer/1061943)',
  chrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36',
  wa: 'WhatsApp/2.23.20.0',
  curl: 'curl/8.5.0',
};
const row = (o) => ({ host: 'mi.sunkvalue.com', path: '/', userAgent: UA.chrome, verifiedBotCategory: '', count: 1, ...o });

describe('المضيفات والأيام', () => {
  it('المضيفات الثلاثة من مصدر العناوين الواحد', () => {
    expect(HOST_SITE).toEqual({ 'mi.sunkvalue.com': 'mi-home', 'matrix.sunkvalue.com': 'mi-matrix', 'leaders.sunkvalue.com': 'mi-leaders' });
  });
  it('يوم الرياض بحدّيه العالميين، وأمس الرياض قرب منتصف الليل', () => {
    expect(riyadhDayRange('2026-12-06')).toEqual({ day: '2026-12-06', from: '2026-12-05T21:00:00.000Z', to: '2026-12-06T21:00:00.000Z' });
    expect(() => riyadhDayRange('2026-13-40')).toThrow();
    expect(() => riyadhDayRange('x')).toThrow();
    // 22:00 بالتوقيت العالمي = 01:00 الرياض من اليوم التالي، فالأمس هو يوم العالمي نفسه
    expect(riyadhYesterday(Date.parse('2026-12-06T22:00:00Z'))).toBe('2026-12-06');
    expect(riyadhYesterday(Date.parse('2026-12-06T20:00:00Z'))).toBe('2026-12-05');
  });
});

describe('اقتطاع المسار', () => {
  it('بلا استعلام، مقطعان أولان، والمعرّف مخفي، وحروف المسار وحدها', () => {
    expect(crawlPath('/')).toBe('/');
    expect(crawlPath('/robots.txt')).toBe('/robots.txt');
    expect(crawlPath('/about?utm_source=x')).toBe('/about');
    expect(crawlPath('/invite/3f9a2c1e8b7d4a6f9e0c')).toBe('/invite/:id');
    expect(crawlPath('/r/123e4567-e89b-12d3-a456-426614174000')).toBe('/r/:id');
    expect(crawlPath('/p/1234567')).toBe('/p/:id');
    expect(crawlPath('/a/b/c/d')).toBe('/a/b/*');
    expect(crawlPath('/x"<script>')).toBe('/xscript');
    expect(crawlPath('nope')).toBe('/');
    expect(crawlPath(`/${'a'.repeat(300)}`).length).toBeLessThanOrEqual(120);
    // المقطع العادي (كلمات بشرطة) لا يُخفى
    expect(crawlPath('/programs/leaders-track')).toBe('/programs/leaders-track');
  });
  it('منصة القادة: المقطع الأول وحده، فلا يُخزن اسم قائد ولا رقم شهادة', () => {
    expect(crawlPath('/p/ahmed-ali', 'mi-leaders')).toBe('/p/*');
    expect(crawlPath('/v/cert/MI-LDR-2026-AB12CD', 'mi-leaders')).toBe('/v/*');
    expect(crawlPath('/v/x', 'mi-leaders')).toBe('/v/*');
    expect(crawlPath('/org/team-alpha', 'mi-leaders')).toBe('/org/*');
    expect(crawlPath('/expert', 'mi-leaders')).toBe('/expert');
    expect(crawlPath('/robots.txt', 'mi-leaders')).toBe('/robots.txt');
    expect(classifyRow(row({ host: 'leaders.sunkvalue.com', path: '/p/sara-omar', userAgent: UA.gpt })).path).toBe('/p/*');
    // المواقع الأخرى على قاعدتها
    expect(crawlPath('/p/ahmed-ali', 'mi-home')).toBe('/p/ahmed-ali');
  });
});

describe('التصنيف بقواعد الجامع نفسها', () => {
  it('وكيل ذكاء اصطناعي: الاسم والنوع وسياسة robots من shared/ai-crawlers.json', () => {
    expect(classifyRow(row({ userAgent: UA.gpt, count: 4 }))).toEqual({
      site: 'mi-home', path: '/', traffic_class: 'ai_agent', bot_name: 'GPTBot', ai_kind: 'training', robots: 'disallow', cf_category: '', requests: 4, rule_version: RULE_VERSION,
    });
    expect(classifyRow(row({ userAgent: UA.oai, verifiedBotCategory: 'Search Engine Crawler', path: '/robots.txt' }))).toMatchObject({ traffic_class: 'ai_agent', bot_name: 'OAI-SearchBot', ai_kind: 'search', robots: 'allow', path: '/robots.txt' });
  });
  it('بوت متحقق منه عند Cloudflare: باسمه إن عُرف، وبفئة Cloudflare بلا اسم إن لم يُعرف', () => {
    expect(classifyRow(row({ userAgent: UA.google, verifiedBotCategory: 'Search Engine Crawler' }))).toMatchObject({ traffic_class: 'verified_bot', bot_name: 'Googlebot', robots: 'allow', cf_category: 'Search Engine Crawler' });
    expect(classifyRow(row({ userAgent: UA.google }))).toMatchObject({ traffic_class: 'declared_bot', bot_name: 'Googlebot' });
    expect(classifyRow(row({ userAgent: UA.readAloud, verifiedBotCategory: 'Accessibility' }))).toMatchObject({ traffic_class: 'verified_bot', bot_name: '', cf_category: 'Accessibility' });
  });
  it('معاينة رابط معلنة، وأداة آلية مشتبهة بلا اسم', () => {
    expect(classifyRow(row({ userAgent: UA.wa, host: 'leaders.sunkvalue.com' }))).toMatchObject({ site: 'mi-leaders', traffic_class: 'declared_bot', bot_name: 'WhatsApp' });
    expect(classifyRow(row({ userAgent: UA.curl }))).toMatchObject({ traffic_class: 'suspected_bot', bot_name: '' });
    expect(classifyRow(row({ userAgent: '' }))).toMatchObject({ traffic_class: 'suspected_bot' });
  });
  it('البشري ومضيف خارج القائمة ومسار الجامع والعدّ الصفري: لا صف', () => {
    expect(classifyRow(row({}))).toBeNull();
    expect(classifyRow(row({ userAgent: UA.gpt, host: 'admin.sunkvalue.com' }))).toBeNull();
    expect(classifyRow(row({ userAgent: UA.curl, path: '/_mi/c' }))).toBeNull();
    expect(classifyRow(row({ userAgent: UA.curl, path: '/_mi/c/health' }))).toBeNull();
    expect(classifyRow(row({ userAgent: UA.gpt, count: 0 }))).toBeNull();
  });
  it('لا UA ولا IP في الصف الخارج', () => {
    const r = classifyRow(row({ userAgent: UA.gpt, clientIP: '1.2.3.4' }));
    expect(Object.keys(r).sort()).toEqual(['ai_kind', 'bot_name', 'cf_category', 'path', 'requests', 'robots', 'rule_version', 'site', 'traffic_class']);
    expect(JSON.stringify(r)).not.toMatch(/Mozilla|1\.2\.3\.4/);
  });
});

describe('التجميع', () => {
  it('يجمع المفتاح الواحد، ويطوي ما بعد أعلى المسارات في «*» لكل موقع', () => {
    const rows = [
      classifyRow(row({ userAgent: UA.gpt, path: '/a', count: 5 })),
      classifyRow(row({ userAgent: UA.gpt, path: '/a?x=1', count: 2 })),
      classifyRow(row({ userAgent: UA.gpt, path: '/b', count: 3 })),
      classifyRow(row({ userAgent: UA.gpt, path: '/c', count: 1 })),
      classifyRow(row({ userAgent: UA.gpt, path: '/d', count: 1 })),
      null,
    ];
    const out = aggregate(rows, 2);
    expect(out.map((r) => [r.path, r.requests])).toEqual([['/a', 7], ['/b', 3], ['*', 2]]);
    expect(PATHS_PER_SITE).toBe(200);
  });
  it('ملفات السياسة لا تُطوى في «*» ولو خرجت من أعلى المسارات، فلا تُحسب زحف صفحات', () => {
    const rows = [
      classifyRow(row({ userAgent: UA.gpt, path: '/wp-login.php', count: 50 })),
      classifyRow(row({ userAgent: UA.gpt, path: '/xmlrpc.php', count: 40 })),
      classifyRow(row({ userAgent: UA.gpt, path: '/robots.txt', count: 1 })),
      classifyRow(row({ userAgent: UA.gpt, path: '/llms.txt', count: 1 })),
    ];
    const out = aggregate(rows, 1);
    expect(out.map((r) => [r.path, r.requests])).toEqual([['/wp-login.php', 50], ['*', 40], ['/robots.txt', 1], ['/llms.txt', 1]]);
  });
});

describe('Cloudflare GraphQL: قراءة وحدها', () => {
  const day = riyadhDayRange('2026-12-06');
  it('الاستعلام query لا mutation، بالمضيفات الثلاثة ويوم الرياض والصفحات وملفات السياسة', () => {
    const q = buildQuery({ tag: 'a'.repeat(32), ...day });
    expect(q.startsWith('query {')).toBe(true);
    expect(q).not.toMatch(/mutation/i);
    expect(q).toContain('accounts(filter: {accountTag: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"})');
    expect(q).toContain('datetime_geq: "2026-12-05T21:00:00.000Z", datetime_lt: "2026-12-06T21:00:00.000Z"');
    for (const h of ['mi.sunkvalue.com', 'leaders.sunkvalue.com', 'matrix.sunkvalue.com']) expect(q).toContain(h);
    expect(q).toContain('edgeResponseContentTypeName: "html"');
    expect(q).toContain('"/robots.txt"');
    expect(q).not.toContain('clientIP');
    // عند بلوغ الحد يبقى الأثقل لا جزء عشوائي
    expect(q).toContain('orderBy: [count_DESC]');
    expect(buildQuery({ scope: 'zone', tag: 'b'.repeat(32), ...day })).toContain('zones(filter: {zoneTag:');
    expect(() => buildQuery({ tag: 'x"}) { evil', ...day })).toThrow();
  });
  it('رفض صلاحية الحساب يرجع إلى المنطقة، وغير ذلك يُفشل', async () => {
    const calls = [];
    const fetchImpl = async (url, opts) => {
      const q = JSON.parse(opts.body).query;
      calls.push(q.includes('zones(') ? 'zone' : 'account');
      expect(opts.method).toBe('POST');
      if (q.includes('accounts(')) return { ok: true, status: 200, json: async () => ({ data: null, errors: [{ message: 'no', extensions: { code: 'authz' } }] }) };
      return { ok: true, status: 200, json: async () => ({ data: { viewer: { zones: [{ rows: [{ count: 3, dimensions: { clientRequestHTTPHost: 'mi.sunkvalue.com', clientRequestPath: '/', userAgent: UA.gpt, verifiedBotCategory: '' } }] }] } } }) };
    };
    const r = await fetchDay({ token: 't', accountId: 'a'.repeat(32), zoneId: 'b'.repeat(32), day: '2026-12-06', fetchImpl });
    expect(calls).toEqual(['account', 'zone']);
    expect(r).toEqual({ rows: [{ host: 'mi.sunkvalue.com', path: '/', userAgent: UA.gpt, verifiedBotCategory: '', count: 3 }], truncated: false });
    const bad = async () => ({ ok: false, status: 500, json: async () => ({ errors: [{ message: 'boom com.cloudflare.api.token.abc123' }] }) });
    await expect(fetchDay({ token: 't', accountId: 'a'.repeat(32), zoneId: 'b'.repeat(32), day: '2026-12-06', fetchImpl: bad })).rejects.toThrow(/GraphQL 500: +boom token$/);
  });
  it('الكتابة بـ analytics_crawl_put بمفتاح الخادم واليوم والصفوف', async () => {
    let seen;
    const fetchImpl = async (url, opts) => { seen = { url, opts }; return { ok: true, status: 200, text: async () => '2' }; };
    const n = await putDay({ url: 'https://x.supabase.co', key: 'k', day: '2026-12-06', rows: [{ a: 1 }], fetchImpl });
    expect(n).toBe(2);
    expect(seen.url).toBe('https://x.supabase.co/rest/v1/rpc/analytics_crawl_put');
    expect(seen.opts.headers.Authorization).toBe('Bearer k');
    expect(JSON.parse(seen.opts.body)).toEqual({ p_day: '2026-12-06', p_rows: [{ a: 1 }] });
    const fail = async () => ({ ok: false, status: 400, text: async () => 'day out of range' });
    await expect(putDay({ url: 'u', key: 'k', day: 'd', rows: [], fetchImpl: fail })).rejects.toThrow(/400: day out of range/);
  });
});

describe('اليوم المكتوب قبل', () => {
  it('يقرأ وجود اليوم بمفتاح الخادم من الجدول، ويُفشل عند الخطأ', async () => {
    let seen;
    const has = await dayExists({ url: 'https://x.supabase.co', key: 'k', day: '2026-12-06', fetchImpl: async (url, opts) => { seen = { url, opts }; return { ok: true, json: async () => [{ day: '2026-12-06' }] }; } });
    expect(has).toBe(true);
    expect(seen.url).toBe('https://x.supabase.co/rest/v1/analytics_crawl_daily?select=day&day=eq.2026-12-06&limit=1');
    expect(seen.opts.headers.Authorization).toBe('Bearer k');
    expect(await dayExists({ url: 'u', key: 'k', day: 'd', fetchImpl: async () => ({ ok: true, json: async () => [] }) })).toBe(false);
    await expect(dayExists({ url: 'u', key: 'k', day: 'd', fetchImpl: async () => ({ ok: false, status: 401, text: async () => 'no' }) })).rejects.toThrow(/401/);
  });
});

describe('السير اليومي', () => {
  const wf = yaml.load(readFileSync(join(root, '.github/workflows/crawl-daily.yml'), 'utf8'));
  it('مجدول يوميًا، في بيئة collect-deploy، من main وحده، ويشغّل السكربت', () => {
    expect(wf.on.schedule[0].cron).toMatch(/^\d+ \d+ \* \* \*$/);
    const job = wf.jobs.crawl;
    expect(job.environment).toBe('collect-deploy');
    const runs = job.steps.map((s) => s.run || '').join('\n');
    expect(runs).toMatch(/refs\/heads\/main/);
    expect(runs).toMatch(/node scripts\/ops\/crawl-daily\.mjs/);
    expect(JSON.stringify(job)).toContain('secrets.SUPABASE_SERVICE_ROLE_KEY');
  });
});
