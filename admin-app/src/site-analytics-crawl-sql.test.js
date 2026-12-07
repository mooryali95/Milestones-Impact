// ترحيل 20261207100000 على قاعدة مؤقتة حقيقية (PGlite): جدول قناة الزحف اليومية بقيوده، والكتابة بيوم كامل تستبدل ولا تضاعف،
// ورفض اليوم الجاري وما خارج احتفاظ Cloudflare والصف المخالف (الدفعة كلها)، وقسم التقرير بالمدة والموقع، ولا وصول لـ anon.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

const SQL = readFileSync(join(__dirname, '../../supabase/migrations/20261207100000_site_analytics_crawl_daily.sql'), 'utf8');
const PRE = `create role anon; create role authenticated; create role service_role;
  create schema leaders; create table leaders.schema_migrations (name text primary key);`;

let db;
const q = async (s, p) => (await db.query(s, p)).rows;
const today = async () => (await q(`select (now() at time zone 'Asia/Riyadh')::date::text as d`))[0].d;
const shift = async (n) => (await q(`select ((now() at time zone 'Asia/Riyadh')::date + $1::int)::text as d`, [n]))[0].d;
const R = (o = {}) => ({ site: 'mi-home', path: '/', traffic_class: 'ai_agent', bot_name: 'GPTBot', ai_kind: 'training', robots: 'disallow', cf_category: '', requests: 3, rule_version: '2026-12-06.1', ...o });
const put = (day, rows) => q('select public.analytics_crawl_put($1::date, $2::jsonb) as n', [day, JSON.stringify(rows)]);
const report = async (from, to, site = null) => (await q(`select public.analytics_crawl_report(($1::date::timestamp at time zone 'Asia/Riyadh'), ($2::date::timestamp at time zone 'Asia/Riyadh'), $3) as r`, [from, to, site]))[0].r;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(PRE);
  await db.exec(SQL);
}, 60_000);

describe('analytics_crawl_daily', () => {
  it('الترحيل مسجل، ولا يُعاد تطبيقه بخطأ', async () => {
    expect(await q(`select name from leaders.schema_migrations`)).toEqual([{ name: '20261207100000_site_analytics_crawl_daily' }]);
    await db.exec(SQL);
  });

  it('كتابة يوم: تستبدل صفوفه ولا تضاعف عند إعادة التشغيل', async () => {
    const d = await shift(-1);
    expect((await put(d, [R(), R({ path: '/robots.txt', requests: 2 })]))[0].n).toBe(2);
    expect((await put(d, [R(), R({ path: '/robots.txt', requests: 2 })]))[0].n).toBe(2);
    expect((await q(`select sum(requests)::int as s from public.analytics_crawl_daily where day = $1`, [d]))[0].s).toBe(5);
    expect((await put(d, [R({ requests: 9 })]))[0].n).toBe(1);
    expect((await q(`select sum(requests)::int as s from public.analytics_crawl_daily where day = $1`, [d]))[0].s).toBe(9);
  });

  it('يرفض اليوم الجاري وما قبل 32 يومًا، والصف المخالف يُفشل الدفعة كلها', async () => {
    await expect(put(await today(), [R()])).rejects.toThrow(/day out of range/);
    await expect(put(await shift(-40), [R()])).rejects.toThrow(/day out of range/);
    const d = await shift(-2);
    await put(d, [R()]);
    for (const bad of [R({ site: 'admin' }), R({ traffic_class: 'human' }), R({ path: 'x' }), R({ path: `/${'a'.repeat(200)}` }), R({ requests: 0 }), R({ ai_kind: 'x' }), R({ robots: 'maybe' }), R({ bot_name: 'x'.repeat(41) })]) {
      await expect(put(d, [R({ path: '/ok' }), bad])).rejects.toThrow();
    }
    // الفشل لا يحذف اليوم القائم (المعاملة كلها تُلغى)
    expect((await q(`select count(*)::int as n from public.analytics_crawl_daily where day = $1`, [d]))[0].n).toBe(1);
    await expect(put(d, Array.from({ length: 3001 }, (_, i) => R({ path: `/p${i}` })))).rejects.toThrow(/at most 3000/);
  });

  it('قسم التقرير: البوتات بالاسم وفئة Cloudflare، والصفحات بلا «*»، واليومي، والطلبات غير ملفات السياسة', async () => {
    const d1 = await shift(-5), d2 = await shift(-4);
    await put(d1, [
      R({ path: '/robots.txt', requests: 4 }),
      R({ site: 'mi-leaders', path: '/', traffic_class: 'verified_bot', bot_name: '', ai_kind: '', robots: '', cf_category: 'Accessibility', requests: 6 }),
      R({ site: 'mi-leaders', path: '*', traffic_class: 'suspected_bot', bot_name: '', ai_kind: '', robots: '', requests: 50 }),
    ]);
    await put(d2, [R({ path: '/about', requests: 2 })]);
    const r = await report(d1, await shift(-3));
    const gpt = r.bots.find((b) => b.label === 'GPTBot');
    expect(gpt).toMatchObject({ class: 'ai_agent', requests: 6, page_requests: 2, paths: 2, days: 2, robots: 'disallow', ai_kind: 'training' });
    expect(r.bots.find((b) => b.cf_category === 'Accessibility')).toMatchObject({ class: 'verified_bot', label: '', requests: 6 });
    expect(r.bots[0]).toMatchObject({ class: 'suspected_bot', requests: 50, paths: 0 });
    expect(r.pages.map((p) => p.label).sort()).toEqual(['/', '/about', '/robots.txt']);
    expect(r.daily).toEqual([{ day: d1, requests: 60, ai: 4 }, { day: d2, requests: 2, ai: 2 }]);
    expect(r.last).toBe(await shift(-1));
    // الموقع والمدة: mi-leaders وحده، ويوم خارج المدة لا يدخل
    const l = await report(d1, d2, 'mi-leaders');
    expect(l.bots.map((b) => b.class).sort()).toEqual(['suspected_bot', 'verified_bot']);
    expect(l.daily).toEqual([{ day: d1, requests: 56, ai: null }]);
  });

  it('لا قراءة ولا كتابة لـ anon وauthenticated، والدالتان لـ service_role وحده', async () => {
    const g = await q(`select grantee, privilege_type from information_schema.role_table_grants where table_name = 'analytics_crawl_daily' and grantee in ('anon', 'authenticated', 'service_role') order by 1, 2`);
    expect(g).toEqual([{ grantee: 'service_role', privilege_type: 'SELECT' }]);
    expect((await q(`select relrowsecurity from pg_class where relname = 'analytics_crawl_daily'`))[0].relrowsecurity).toBe(true);
    for (const fn of ['analytics_crawl_put(date, jsonb)', 'analytics_crawl_report(timestamptz, timestamptz, text)']) {
      const [x] = await q(`select has_function_privilege('anon', 'public.${fn}', 'execute') as a, has_function_privilege('authenticated', 'public.${fn}', 'execute') as u, has_function_privilege('service_role', 'public.${fn}', 'execute') as s`);
      expect(x).toEqual({ a: false, u: false, s: true });
    }
  });
});
