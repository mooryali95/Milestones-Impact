// @vitest-environment node
// CI (rls-audit.mjs --from-migrations) يبني بلا LIVE_FUNCTION_DEFAULTS: افتراض Postgres الأسوأ (EXECUTE لـ PUBLIC)، فدالة
// SECURITY DEFINER جديدة نسي ترحيلها السحب من PUBLIC تُكشف في CI ولو خاب استنتاج الافتراض العام في الحية.
// وتوليد اللقطة (liveDefaults) وحده يطبّق ذلك الاستنتاج ليطابق الحية.
import { describe, expect, it } from 'vitest';
import { audit, FUNC_QUERY } from '../db/rls-audit.mjs';
import { localQuery } from '../db/local-db.mjs';

const probe = async (opts) => {
  const q = await localQuery(opts);
  await q(`create function public.zz_probe() returns int language sql security definer set search_path = '' as 'select 1'`);
  return (await q(FUNC_QUERY)).filter((r) => r.schema === 'public' && /^zz_probe\(/.test(r.name));
};

describe('rls-audit --from-migrations: افتراض Postgres الأسوأ', () => {
  it('البناء المحلي الافتراضي يكشف دالة SECURITY DEFINER جديدة بلا سحب صريح', async () => {
    const rows = await probe();
    expect(rows).toHaveLength(1);
    expect(audit(rows).violations.map((v) => v.rule)).toContain('definer-exposed');
  }, 180000);
  it('وتوليد اللقطة (liveDefaults) يطبق الافتراض المستنتج في الحية: لا EXECUTE لـ anon', async () => {
    const rows = await probe({ liveDefaults: true });
    expect(rows).toHaveLength(1);
    expect(audit(rows).violations).toEqual([]);
  }, 180000);
});
