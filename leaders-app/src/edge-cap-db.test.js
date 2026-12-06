// @vitest-environment node
// T-18: الحارس في قاعدة محلية (PGlite) مبنية من اللقطة المودعة وترحيلاتها
import { describe, expect, it } from 'vitest';
import { localQuery } from '../../scripts/db/local-db.mjs';

const ins = (n, source) => `insert into public.page_views (site, path, visit_id, source) select 'mi-home', '/', 'v' || g, '${source}' from generate_series(1, ${n}) g`;

describe('T-18: سقف عام لصفوف الحافة في القاعدة', () => {
  it('صفوف edge فوق سقف الدقيقة تُسقط وتُعدّ over_cap، وصفوف legacy لا تمس عدّاد الحافة', async () => {
    const q = await localQuery();
    await q(ins(1003, 'edge'));
    expect(Number((await q("select count(*)::int c from public.page_views where source = 'edge'"))[0].c)).toBe(1000);
    expect((await q("select coalesce(sum(n), 0)::int n from public.analytics_rejections where reason = 'over_cap'"))[0].n).toBe(3);
    await q(ins(5, 'legacy'));
    expect(Number((await q("select count(*)::int c from public.page_views where source = 'legacy'"))[0].c)).toBe(5);
    const b = await q("select bucket, n from public.page_views_edge_budget order by bucket");
    // اليوم يعدّ المقبول وحده: 1000 لا 1003
    expect(b.map((r) => r.n).sort((x, y) => x - y)).toEqual([1000, 1003]);
  }, 120000);

  it('سقف اليوم: لا يُقبل صف بعد 60000 مقبول، وإغراق الدقيقة لا يُحتسب على اليوم', async () => {
    const q = await localQuery();
    const day = (await q("select 'd' || to_char((now() at time zone 'Asia/Riyadh')::date, 'YYYYMMDD') d"))[0].d;
    await q(`insert into public.page_views_edge_budget (bucket, n) values ('${day}', 59998)`);
    await q(ins(5, 'edge'));
    expect(Number((await q("select count(*)::int c from public.page_views where source = 'edge'"))[0].c)).toBe(2);
    expect((await q(`select n from public.page_views_edge_budget where bucket = '${day}'`))[0].n).toBe(60000);
    expect((await q("select coalesce(sum(n), 0)::int n from public.analytics_rejections where reason = 'over_cap'"))[0].n).toBe(3);
  }, 120000);
});
