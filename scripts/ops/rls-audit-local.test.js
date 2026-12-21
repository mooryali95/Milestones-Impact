// @vitest-environment node
// CI (rls-audit.mjs --from-migrations) وتوليد اللقطة (snapshot.mjs --from-migrations) بناء واحد على افتراض Postgres
// (EXECUTE لـ PUBLIC)، وهو ما في الحية (فحص schema-check الليلي 47918764214)، فدالة SECURITY DEFINER جديدة نسي ترحيلها
// السحب من PUBLIC تُكشف في CI. لا خيار في البناء المحلي يسحب PUBLIC افتراضًا (أُزيل LIVE_FUNCTION_DEFAULTS).
import { describe, expect, it } from 'vitest';
import { audit, FUNC_QUERY } from '../db/rls-audit.mjs';
import { localQuery } from '../db/local-db.mjs';

const probe = async (opts) => {
  const q = await localQuery(opts);
  await q(`create function public.zz_probe() returns int language sql security definer set search_path = '' as 'select 1'`);
  return (await q(FUNC_QUERY)).filter((r) => r.schema === 'public' && /^zz_probe\(/.test(r.name));
};

describe('rls-audit --from-migrations: افتراض Postgres الأسوأ', () => {
  it('كل دالة في المخططات المكشوفة بمسار بحث مثبت، ودالة عادية جديدة بلا مسار تُكشف (20261221100000)', async () => {
    const q = await localQuery();
    const before = await q(FUNC_QUERY);
    expect(before.length).toBeGreaterThan(150);
    expect(before.filter((r) => !r.search_path).map((r) => `${r.schema}.${r.name}`)).toEqual([]);
    await q(`create function leaders.zz_plain() returns int language sql as 'select 1'`);
    const rows = (await q(FUNC_QUERY)).filter((r) => /^zz_plain\(/.test(r.name));
    expect(rows).toHaveLength(1);
    expect(audit(rows).violations.map((v) => v.rule)).toEqual(['fn-search-path']);
  }, 180000);
  it('البناء المحلي الافتراضي يكشف دالة SECURITY DEFINER جديدة بلا سحب صريح', async () => {
    const rows = await probe();
    expect(rows).toHaveLength(1);
    expect(audit(rows).violations.map((v) => v.rule)).toContain('definer-exposed');
  }, 180000);
  it('والدالة الجديدة يملكها PUBLIC ومعه anon، فلا خيار يخفي الكشف', async () => {
    // الخيار المُزال (liveDefaults) يُمرَّر عمدًا: لا أثر له
    const rows = await probe({ liveDefaults: true });
    expect(rows).toHaveLength(1);
    expect(JSON.parse(rows[0].exec_roles)).toEqual(expect.arrayContaining(['anon', 'authenticated']));
    expect(audit(rows).violations.map((v) => v.rule)).toContain('definer-exposed');
    expect(Object.keys(await import('../db/local-db.mjs'))).not.toContain('LIVE_FUNCTION_DEFAULTS');
  }, 180000);
});
