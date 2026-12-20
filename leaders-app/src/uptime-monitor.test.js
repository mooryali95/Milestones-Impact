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
    expect(t[0]).toMatchObject({ url: 'https://p.supabase.co/functions/v1/leaders-api', method: 'POST', body: '{"action":"system.ping"}', auth: true });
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
});
