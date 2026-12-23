// المراقب الخارجي كل 5 دقائق (المرحلة 0، OPS-01): workers/backup-monitor/uptime.js
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { check, FAILS_TO_ALERT, REALERT_MS, step, targets, UPTIME_CRON, uptimeText } from '../../workers/backup-monitor/uptime.js';

const read = (p) => readFileSync(join(__dirname, '../..', p), 'utf8');
const NOW = Date.parse('2026-12-20T12:00:00Z');
const env = { SUPABASE_URL: 'https://p.supabase.co/', SUPABASE_ANON: 'anon' };

describe('الأهداف', () => {
  it('أربع دوال بطلب حقيقي، وخطافان بفحص صحة، وثلاثة مواقع؛ وبلا عنوان المشروع المواقع وحدها', () => {
    const t = targets(env);
    expect(t.map((x) => x.name)).toEqual(['leaders-api', 'admin-api', 'user-api', 'send-otp', 'creem-webhook', 'leaders-hooks', 'leaders', 'home', 'admin']);
    expect(t[0]).toMatchObject({ url: 'https://p.supabase.co/functions/v1/leaders-api?forceFunctionRegion=ap-south-1', method: 'POST', body: '{"action":"system.ping"}', auth: true });
    expect(targets({}).map((x) => x.name)).toEqual(['leaders', 'home', 'admin']);
  });
  it('تطابق ما يفحصه المسبار الاحتياطي في probe.yml', () => {
    const probe = read('.github/workflows/probe.yml');
    for (const line of ['ping leaders-api system.ping', 'ping admin-api ping', 'ping user-api ping', 'ping send-otp ping', 'health creem-webhook', 'health leaders-hooks',
      'https://leaders.sunkvalue.com/', 'https://mi.sunkvalue.com/', 'https://admin.sunkvalue.com/']) expect(probe).toContain(line);
    const toml = read('workers/backup-monitor/wrangler.toml');
    expect(toml).toContain(`SUPABASE_ANON = "${probe.match(/SUPABASE_ANON: (\S+)/)[1]}"`);
    expect(toml).toContain(`"${UPTIME_CRON}"`);
  });
});

describe('الفحص الواحد', () => {
  const reply = (body, status = 200) => async () => new Response(body, { status });
  it('الدالة تنجح بكلمة النجاح لا برمز 200 وحده، والموقع برمز 200', async () => {
    const [fn, , , , , , site] = targets(env);
    expect(await check(fn, env, reply('{"success":true,"db_ms":4}'))).toMatchObject({ name: 'leaders-api', ok: true });
    expect(await check(fn, env, reply('{"success":false}'))).toMatchObject({ ok: false, why: 'HTTP 200 بلا "success":true' });
    expect(await check(site, env, reply('<html>', 200))).toMatchObject({ name: 'leaders', ok: true });
    expect(await check(site, env, reply('', 503))).toMatchObject({ ok: false, why: 'HTTP 503' });
  });
  it('الرمي والمهلة فشل بسببه، ومفتاح المشروع العام في ترويستي الدالة وحدها', async () => {
    const [fn, , , , hook] = targets(env);
    expect(await check(fn, env, async () => { throw new Error('network down'); })).toMatchObject({ ok: false, why: 'network down' });
    let seen;
    await check(fn, env, async (_u, init) => { seen = init.headers; return new Response('{"success":true}'); });
    expect(seen).toMatchObject({ apikey: 'anon', authorization: 'Bearer anon' });
    await check(hook, env, async (_u, init) => { seen = init.headers; return new Response('{"success":true}'); });
    expect(seen.apikey).toBeUndefined();
  });
});

describe('403 من جدار الحماية', () => {
  const site = (name) => targets(env).find((x) => x.name === name);
  const waf = (alt) => async (u) => (String(u).includes('pages.dev') ? alt : new Response('blocked', { status: 403, headers: { server: 'cloudflare' } }));
  it('يُسأل النشر نفسه على pages.dev، ولا يُقبل إلا بعنوان المنصة؛ وبلا بديل يبقى فشلًا', async () => {
    expect(await check(site('leaders'), env, waf(new Response('<title>Milestone Impact</title>')))).toMatchObject({ ok: true });
    expect(await check(site('admin'), env, waf(new Response('<title>شركة أخرى</title>')))).toMatchObject({ ok: false });
    expect(await check(site('leaders'), env, waf(new Response('', { status: 503 })))).toMatchObject({ ok: false, why: 'HTTP 403، والبديل HTTP 503' });
    expect(await check(site('home'), env, waf(new Response('<title>Milestone Impact</title>')))).toMatchObject({ ok: false, why: 'HTTP 403' });
    // 403 من التطبيق نفسه لا من الجدار تعطل
    expect(await check(site('leaders'), env, async () => new Response('', { status: 403 }))).toMatchObject({ ok: false, why: 'HTTP 403' });
  });
});

describe('متى يُنبَّه', () => {
  const bad = (name, why = 'HTTP 503') => ({ name, ok: false, why });
  const good = (name) => ({ name, ok: true });
  it('أول فشل لا ينبّه، والثاني المتتالي ينبّه مرة، ثم لا يتكرر قبل 6 ساعات', () => {
    expect(FAILS_TO_ALERT).toBe(2);
    const a = step({}, [bad('leaders-api'), good('home')], NOW);
    expect(a.down).toEqual([]); expect(a.changed).toBe(true); expect(a.state['leaders-api'].fails).toBe(1);
    const b = step(a.state, [bad('leaders-api'), good('home')], NOW + 5 * 6e4);
    expect(b.down).toEqual([{ name: 'leaders-api', why: 'HTTP 503', since: new Date(NOW).toISOString() }]);
    const c = step(b.state, [bad('leaders-api')], NOW + 10 * 6e4);
    expect(c.down).toEqual([]);
    const d = step(c.state, [bad('leaders-api')], NOW + 5 * 6e4 + REALERT_MS);
    expect(d.down).toHaveLength(1);
  });
  it('العودة بعد تنبيه تُبلَّغ بمدة العطل، والفشل العابر يُمحى بلا تنبيه، والسليم لا يكتب حالة', () => {
    const down = step(step({}, [bad('admin')], NOW).state, [bad('admin')], NOW + 5 * 6e4);
    const back = step(down.state, [good('admin')], NOW + 25 * 6e4);
    expect(back.up).toEqual([{ name: 'admin', minutes: 25 }]); expect(back.state).toEqual({}); expect(back.changed).toBe(true);
    const blip = step(step({}, [bad('admin')], NOW).state, [good('admin')], NOW + 5 * 6e4);
    expect(blip.up).toEqual([]); expect(blip.down).toEqual([]); expect(blip.state).toEqual({});
    expect(step({}, [good('admin'), good('home')], NOW)).toEqual({ state: {}, down: [], up: [], changed: false });
  });
  it('هدف لم يعد يُفحص يخرج من الحالة، فلا يبقى /uptime أحمر به', () => {
    const prev = { old: { fails: 9, down_at: new Date(NOW).toISOString(), alerted_at: new Date(NOW).toISOString() } };
    expect(step(prev, [good('home')], NOW)).toEqual({ state: {}, down: [], up: [], changed: true });
  });
  it('نص التنبيه اسم الخدمة وسببها وحدهما', () => {
    expect(uptimeText({ down: [{ name: 'leaders-api', why: 'HTTP 503' }], up: [{ name: 'home', minutes: 12 }] }))
      .toBe('🔴 لا يجيب: leaders-api (HTTP 503). الدليل: RUNBOOK.md §3\n🟢 عاد: home بعد 12 دقيقة');
  });
});

describe('العامل: الجدولة والحالة', () => {
  const bucket = (store = {}) => ({ store, get: async (k) => (store[k] ? { text: async () => store[k] } : null), put: async (k, v) => { store[k] = v; } });
  const withFetch = async (replies, fn) => {
    const calls = []; const orig = globalThis.fetch;
    globalThis.fetch = async (url, init) => { calls.push(String(url)); return replies(String(url), init); };
    try { await fn(); } finally { globalThis.fetch = orig; }
    return calls;
  };
  const E = (b) => ({ ...env, BACKUPS: b, SLACK_BOT_TOKEN: 't', SLACK_CHANNEL: 'C1' });
  const downFor = (name) => (url) => (url.includes('slack.com') ? new Response('{"ok":true}') : url.includes(name) ? new Response('', { status: 503 }) : new Response('{"success":true}'));
  it('جدولة الخمس دقائق تفحص الأهداف ولا تمس فحص النسخ، وينبَّه في سلاك عند الفشل الثاني', async () => {
    const { default: w } = await import('../../workers/backup-monitor/index.js');
    const b = bucket();
    const tick = async () => { const waits = []; await w.scheduled({ cron: UPTIME_CRON }, E(b), { waitUntil: (p) => waits.push(p) }); await Promise.all(waits); };
    const first = await withFetch(downFor('admin-api'), tick);
    expect(first.filter((u) => u.includes('slack.com'))).toEqual([]);
    expect(first).toHaveLength(9);
    const second = await withFetch(downFor('admin-api'), tick);
    expect(second.filter((u) => u.includes('slack.com'))).toHaveLength(1);
    expect(Object.keys(JSON.parse(b.store['monitor/uptime.json']).state)).toEqual(['admin-api']);
    const res = await w.fetch(new Request('https://x/uptime'), E(b));
    expect(res.status).toBe(503);
    expect((await res.json()).down).toEqual(['admin-api']);
    await withFetch(() => new Response('{"success":true,"ok":true}'), tick);
    expect(JSON.parse(b.store['monitor/uptime.json']).state).toEqual({});
    expect((await w.fetch(new Request('https://x/uptime'), E(b))).status).toBe(200);
  });
  it('تعليق بوابة الدوال كلها لا يُظهر المواقع متوقفة: لا يتجاوز الفحص ست طلبات معلّقة معًا، والمواقع أولًا', async () => {
    const { uptime } = await import('../../workers/backup-monitor/index.js');
    const b = bucket(); const queue = []; let open = 0, peak = 0;
    // ستة اتصالات كحد Cloudflare: السابع ينتظر خانة، ومهلته تجري (abort يرميه وهو في الطابور)
    const slots = async () => { if (open >= 6) await new Promise((r) => queue.push(r)); open++; peak = Math.max(peak, open); };
    const done = () => { open--; queue.shift()?.(); };
    const orig = { fetch: globalThis.fetch, timeout: AbortSignal.timeout };
    AbortSignal.timeout = () => orig.timeout.call(AbortSignal, 200);
    globalThis.fetch = (url, init) => {
      if (String(url).includes('slack.com')) return Promise.resolve(new Response('{"ok":true}'));
      const aborted = new Promise((_, no) => init.signal.addEventListener('abort', () => no(init.signal.reason)));
      const work = slots().then(() => (String(url).includes('supabase.co') ? aborted : new Promise((r) => setTimeout(() => r(new Response('<html>')), 20)))).finally(done);
      work.catch(() => {});
      return Promise.race([work, aborted]);
    };
    try {
      await uptime(E(b), NOW);
      const r = await uptime(E(b), NOW + 5 * 6e4);
      expect(r.down.map((d) => d.name).sort()).toEqual(['admin-api', 'creem-webhook', 'leaders-api', 'leaders-hooks', 'send-otp', 'user-api']);
      expect(peak).toBeLessThanOrEqual(6);
    } finally { globalThis.fetch = orig.fetch; AbortSignal.timeout = orig.timeout; }
  });
  it('تنبيه لم يصل من أي قناة لا يُحسب، فيُعاد في الفحص التالي', async () => {
    const { uptime } = await import('../../workers/backup-monitor/index.js');
    const b = bucket();
    const slackDown = (url) => (url.includes('slack.com') ? new Response('{"ok":false,"error":"x"}') : url.includes('send-otp') ? new Response('', { status: 500 }) : new Response('{"success":true}'));
    await withFetch(slackDown, () => uptime(E(b), NOW));
    await withFetch(slackDown, () => uptime(E(b), NOW + 5 * 6e4));
    expect(JSON.parse(b.store['monitor/uptime.json']).state['send-otp'].alerted_at).toBeNull();
    const third = await withFetch(downFor('send-otp'), () => uptime(E(b), NOW + 10 * 6e4));
    expect(third.filter((u) => u.includes('slack.com'))).toHaveLength(1);
  });
  it('بلاغ عودة لم يصل يُعاد بمدة العطل نفسها، ولا يعدّه /uptime متوقفًا، وعطل بعده يُحسب من أوله', async () => {
    const { uptime, default: w } = await import('../../workers/backup-monitor/index.js');
    const b = bucket(); const t0 = Date.now(); const min = 6e4;
    const down = downFor('admin-api');
    await withFetch(down, () => uptime(E(b), t0 - 30 * min));
    await withFetch(down, () => uptime(E(b), t0 - 25 * min));
    const slackOff = (url) => new Response(url.includes('slack.com') ? '{"ok":false}' : '{"success":true}');
    await withFetch(slackOff, () => uptime(E(b), t0 - 20 * min));
    expect(JSON.parse(b.store['monitor/uptime.json']).state['admin-api'].up_at).toBeTruthy();
    const res = await w.fetch(new Request('https://x/uptime'), E(b));
    expect(res.status).toBe(200); expect((await res.json()).down).toEqual([]);
    const bodies = [];
    const up = (url, init) => { if (url.includes('slack.com')) bodies.push(JSON.parse(init.body).text); return new Response('{"success":true,"ok":true}'); };
    const pending = b.store['monitor/uptime.json'];
    await withFetch(up, () => uptime(E(b), t0 - 10 * min));
    expect(bodies).toEqual(['🟢 عاد: admin-api بعد 10 دقيقة']);
    expect(JSON.parse(b.store['monitor/uptime.json']).state).toEqual({});
    // العطل الجديد قبل وصول بلاغ العودة: فشل أول لا ينبّه
    const c = bucket({ 'monitor/uptime.json': pending });
    const calls = await withFetch(down, () => uptime(E(c), t0 - 10 * min));
    expect(calls.filter((u) => u.includes('slack.com'))).toEqual([]);
    expect(JSON.parse(c.store['monitor/uptime.json']).state['admin-api']).toMatchObject({ fails: 1, alerted_at: null });
    // وبلا قناة تعمل يسقط البلاغ بعد 6 ساعات ولا يبقى معلقًا
    const d = bucket({ 'monitor/uptime.json': pending });
    await withFetch(slackOff, () => uptime(E(d), t0 - 20 * min + REALERT_MS));
    expect(JSON.parse(d.store['monitor/uptime.json']).state).toEqual({});
  });
  it('/uptime لا يقول «سليم» قبل أول فحص ولا بعد توقف الجدولة، والسليم يكتب نبضة كل ساعة لا كل خمس دقائق', async () => {
    const { uptime, default: w } = await import('../../workers/backup-monitor/index.js');
    const b = bucket(); const up = () => new Response('{"success":true}');
    const ask = async () => { const r = await w.fetch(new Request('https://x/uptime'), E(b)); return { status: r.status, body: await r.json() }; };
    expect(await ask()).toMatchObject({ status: 503, body: { ok: false, reason: 'لم يجر فحص بعد' } });
    const t0 = Date.now();
    await withFetch(up, () => uptime(E(b), t0 - 3 * 36e5));
    expect(await ask()).toMatchObject({ status: 503, body: { ok: false, reason: 'لم يجر فحص منذ ساعتين' } });
    await withFetch(up, () => uptime(E(b), t0 - 70 * 6e4));
    const first = b.store['monitor/uptime.json'];
    await withFetch(up, () => uptime(E(b), t0 - 65 * 6e4));
    expect(b.store['monitor/uptime.json']).toBe(first);
    await withFetch(up, () => uptime(E(b), t0 - 10 * 6e4));
    expect(b.store['monitor/uptime.json']).not.toBe(first);
    expect(await ask()).toMatchObject({ status: 200, body: { ok: true, down: [] } });
  });
});

describe('قنوات التنبيه: مضبوطة وواصلة، بلا قيم', () => {
  const store = {};
  const b = { get: async (k) => (store[k] ? { text: async () => store[k] } : null), put: async (k, v) => { store[k] = v; } };
  const sent = async (E, ok = true) => {
    const { default: w, HOURLY_CRON } = await import('../../workers/backup-monitor/index.js');
    store['latest.json'] = JSON.stringify({ at: new Date().toISOString(), files: [] });
    const calls = []; const orig = globalThis.fetch; const waits = [];
    globalThis.fetch = async (url) => { calls.push(new URL(url).host); return new Response(JSON.stringify({ ok }), { status: ok ? 200 : 500 }); };
    try { await w.scheduled({ cron: HOURLY_CRON }, E, { waitUntil: (p) => waits.push(p) }); await Promise.all(waits); } finally { globalThis.fetch = orig; }
    return calls;
  };
  const health = async (E) => { const { default: w } = await import('../../workers/backup-monitor/index.js'); return (await w.fetch(new Request('https://x/health'), E)).text(); };
  it('/health صح أو خطأ لكل قناة، ونصف الزوج ليس قناة، ولا قيمة سر في الرد', async () => {
    expect(read('workers/backup-monitor/wrangler.toml')).toContain('"17 * * * *"');
    expect(JSON.parse(await health({ BACKUPS: b, SLACK_BOT_TOKEN: 'xoxb-secret' })).alerts).toEqual({ slack: false, mail: false, delivered: { slack: false, mail: false } });
    const text = await health({ BACKUPS: b, SLACK_BOT_TOKEN: 'xoxb-secret', SLACK_CHANNEL: 'C777', RESEND_API_KEY: 're_secret', ALERT_TO: 'ops@example.com' });
    expect(JSON.parse(text).alerts).toEqual({ slack: true, mail: true, delivered: { slack: false, mail: false } });
    expect(text).not.toMatch(/xoxb|C777|re_secret|example\.com/);
  });
  it('تنبيه حقيقي لم يصل قناة يُسقط إثباتها وحدها، وتعود رسالة التحقق حتى تصل', async () => {
    const { uptime } = await import('../../workers/backup-monitor/index.js');
    const both = { SUPABASE_URL: env.SUPABASE_URL, SUPABASE_ANON: 'anon', BACKUPS: b, SLACK_BOT_TOKEN: 't', SLACK_CHANNEL: 'C1', RESEND_API_KEY: 'k', ALERT_TO: 'ops@example.com' };
    const delivered = async () => JSON.parse(await health(both)).alerts.delivered;
    const during = async (E, fn) => { const orig = globalThis.fetch; globalThis.fetch = E; try { await fn(); } finally { globalThis.fetch = orig; } };
    await sent(both);
    expect(await delivered()).toEqual({ slack: true, mail: true });
    const revoked = async (url) => (String(url).includes('slack.com') ? new Response('{"ok":false,"error":"invalid_auth"}') : String(url).includes('resend.com') ? new Response('{}') : new Response('', { status: 503 }));
    await during(revoked, async () => { await uptime(both, NOW); await uptime(both, NOW + 5 * 6e4); });
    expect(await delivered()).toEqual({ slack: false, mail: true });
    expect(await sent(both)).toEqual(['slack.com']);
    expect(await delivered()).toEqual({ slack: true, mail: true });
    // والتنبيه بتأخر النسخة كذلك
    const { default: w, HOURLY_CRON } = await import('../../workers/backup-monitor/index.js');
    store['latest.json'] = JSON.stringify({ at: '2026-11-01T00:00:00Z', files: [] });
    await during(revoked, async () => { const waits = []; await w.scheduled({ cron: HOURLY_CRON }, both, { waitUntil: (p) => waits.push(p) }); await Promise.all(waits); });
    expect(await delivered()).toEqual({ slack: false, mail: true });
    for (const k of Object.keys(store)) delete store[k];
  });
  it('رسالة تحقق واحدة لكل قناة من الجدولة، وتُعاد إن لم تصل أو أُعيد ضبط القناة، ولا مسار عام يرسلها', async () => {
    const slack = { BACKUPS: b, SLACK_BOT_TOKEN: 't', SLACK_CHANNEL: 'C1' };
    expect(await sent({ BACKUPS: b })).toEqual([]);
    expect(await sent(slack, false)).toEqual(['slack.com']);
    expect(await sent(slack)).toEqual(['slack.com']);
    expect(await sent(slack)).toEqual([]);
    expect(JSON.parse(await health(slack)).alerts).toMatchObject({ slack: true, mail: false, delivered: { slack: true, mail: false } });
    const both = { ...slack, RESEND_API_KEY: 'k', ALERT_TO: 'ops@example.com' };
    expect(await sent(both)).toEqual(['api.resend.com']);
    await sent({ BACKUPS: b });
    expect(await sent(slack)).toEqual(['slack.com']);
    const { default: w } = await import('../../workers/backup-monitor/index.js');
    const orig = globalThis.fetch; let out = 0; globalThis.fetch = async () => { out++; return new Response('{}'); };
    try {
      for (const p of ['test', 'prove', 'alert', 'health', 'uptime']) for (const method of ['GET', 'POST']) await w.fetch(new Request(`https://x/${p}`, { method }), { BACKUPS: b, ...both });
    } finally { globalThis.fetch = orig; }
    expect(out).toBe(0);
  });
});
