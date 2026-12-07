// @vitest-environment node
// T-31: بوابة التسجيل تحترم الوسم، وحارس الطلب، وقائمة المعلق، والبوابة الحية تحجب «مسجلًا غير مطبّق حيًا»
import { describe, it, expect } from 'vitest';
import { judgeUnrecorded, report } from '../db/unrecorded-migrations.mjs';
import { recordedWithoutBase } from '../db/manifest-guard.mjs';
import { watch, lineOf, nameTime } from './migration-watch.mjs';
import { classify } from './pending-migrations.mjs';
import { drift } from '../db/applied-manifest.mjs';

const SQL = {
  '20991201000000_block': 'create table x();',
  '20991201000100_tol': '-- deploy-gate: tolerant الدوال تقرؤه متسامحة\nalter table y add column z int;',
  '20991201000200_def': '-- deploy-gate: deferred قرار P-04\nalter table y add column w int;',
};
const read = (n) => SQL[n] ?? 'select 1;';
const manifest = { migrations: { '20991101000000_old': 'aa' } };

describe('بوابة التسجيل (T-31)', () => {
  it('الحاجب غير المسجل يفشل', () => {
    const r = judgeUnrecorded(manifest, ['20991101000000_old', '20991201000000_block'], read);
    expect(r.failing.map((x) => x.name)).toEqual(['20991201000000_block']);
  });
  it('tolerant وdeferred غير المسجلين يمران (حالة #780)', () => {
    const r = judgeUnrecorded(manifest, ['20991101000000_old', '20991201000100_tol', '20991201000200_def'], read);
    expect(r.failing).toEqual([]);
    expect(r.passing.map((x) => x.gate)).toEqual(['tolerant', 'deferred']);
  });
  it('ترحيل مسجل يحمل وسمًا قديمًا لا يُعدّ غير مسجل', () => {
    const r = judgeUnrecorded({ migrations: { '20991201000100_tol': 'bb' } }, ['20991201000100_tol'], read);
    expect(r.rows).toEqual([]);
  });
  it('القائمة تُطبع كلها بصنفها، ولو خرجت بصفر', () => {
    const r = judgeUnrecorded(manifest, ['20991201000100_tol', '20991201000200_def'], read);
    const lines = report(r, 3);
    expect(lines.filter((l) => l.startsWith('•'))).toHaveLength(2);
    expect(lines.at(-1)).toContain('0 حاجب');
    expect(report(judgeUnrecorded(manifest, ['20991101000000_old'], read), 1)).toEqual(['كل ترحيلات المستودع (1) مسجلة مطبقة']);
  });
  it('تغيّر بصمة مسجل يبقى فشلًا (drift بلا مساس)', () => {
    expect(drift({ migrations: { a: 'want' } }, () => 'got')).toHaveLength(1);
  });
});

describe('حارس الطلب: لا تسجيل في الطلب الذي يضيف الترحيل', () => {
  const base = { migrations: { a: '1' } };
  it('تسجيل ترحيل يضيفه الطلب نفسه يفشل', () => {
    expect(recordedWithoutBase(base, { migrations: { a: '1', b: '2' } }, ['a'])).toEqual(['b']);
  });
  it('تسجيل ترحيل في القاعدة قبله يمر (مسار الترحيل قبل الشفرة)', () => {
    expect(recordedWithoutBase(base, { migrations: { a: '1', b: '2' } }, ['a', 'b'])).toEqual([]);
  });
  it('دمج main في الفرع يمر: السطر في القاعدة أصلًا', () => {
    expect(recordedWithoutBase({ migrations: { a: '1', b: '2' } }, { migrations: { a: '1', b: '2' } }, ['a'])).toEqual([]);
  });
});

describe('البوابة الحية بلا مساس', () => {
  it('مسجل في البيان وغير مطبّق حيًا يُعامل حاجبًا فيحجب النشر', () => {
    // أول ترحيل في البيان المودع مسجل؛ نفترض أن السجل الحي لا يحمله
    const name = '20261021120000_security_hardening';
    const pending = classify([name], [], () => '-- deploy-gate: tolerant\nselect 1;');
    expect(pending).toEqual([expect.objectContaining({ name, gate: 'blocking' })]);
  });
});

describe('قائمة المعلق (المرحلة 2)', () => {
  const now = Date.UTC(2099, 11, 20);
  const repo = [
    { name: '20991101000000_old', gate: 'blocking' },
    { name: '20991219000000_fresh', gate: 'blocking' },
    { name: '20991201000100_tol', gate: 'tolerant' },
    { name: '20991218000100_tol2', gate: 'tolerant' },
    { name: '20991201000200_def', gate: 'deferred' },
    { name: '20991201000300_block', gate: 'blocking' },
  ];
  const live = [
    { name: '20991101000000_old', applied_at: '2099-11-01T00:00:00Z' },
    { name: '20991219000000_fresh', applied_at: '2099-12-16T00:00:00Z' },
  ];
  const rows = watch({ repo, recorded: [], live, now });
  const by = Object.fromEntries(rows.map((r) => [r.name, r]));
  it('مطبّق غير مسجل أكثر من 72 ساعة متأخر', () => expect(by['20991219000000_fresh']).toMatchObject({ kind: 'applied_unrecorded', late: true, hours: 96 }));
  it('tolerant غير مطبّق أكثر من 7 أيام متأخر، وأقل منها لا', () => {
    expect(by['20991201000100_tol']).toMatchObject({ kind: 'tolerant_unapplied', late: true });
    expect(by['20991218000100_tol2']).toMatchObject({ late: false });
  });
  it('deferred معفى، والحاجب يُطبع بلا تأخير (البوابة الحية تحجبه)', () => {
    expect(by['20991201000200_def']).toMatchObject({ kind: 'deferred', late: false });
    expect(by['20991201000300_block']).toMatchObject({ kind: 'blocking_unapplied', late: false });
  });
  it('مطبّق ومسجل لا يظهر، وكل سطر مطبوع', () => {
    expect(watch({ repo: [repo[0]], recorded: [repo[0].name], live, now })).toEqual([]);
    expect(rows.map(lineOf).every((l) => /^[✗•] /.test(l))).toBe(true);
  });
  it('حد 72 ساعة عند الحافة لا يُعدّ متأخرًا', () => {
    const at = new Date(now - 72 * 3600e3).toISOString();
    expect(watch({ repo: [repo[1]], recorded: [], live: [{ name: repo[1].name, applied_at: at }], now })[0].late).toBe(false);
  });
  it('تاريخ الاسم', () => expect(nameTime('20991201000100_x')).toBe(Date.UTC(2099, 11, 1, 0, 1, 0)));
});

// ب3 م1: تعذر قراءة السجل الحي في --report (خطوة النشر) تنبيه برمز 0، وفي الليلي فشل
import { spawnSync } from 'node:child_process';
const WATCH = new URL('./migration-watch.mjs', import.meta.url).pathname;
const stub = (body) => `data:text/javascript,${encodeURIComponent(`globalThis.fetch = async () => { ${body} };`)}`;
const runWatch = (fetchBody, report) => spawnSync(process.execPath,
  ['--import', stub(fetchBody), WATCH, ...(report ? ['--report'] : [])],
  { env: { ...process.env, SUPABASE_ACCESS_TOKEN: 'x', GITHUB_STEP_SUMMARY: '' }, encoding: 'utf8' });

describe('migration-watch: تعذر قراءة السجل الحي', () => {
  const NET = "throw new Error('network down');";
  const BADJSON = "return new Response('<html>', { status: 200 });";
  it('خطأ شبكة: --report تنبيه برمز 0، والليلي رمز 1', () => {
    const rep = runWatch(NET, true);
    expect(rep.status).toBe(0);
    expect(rep.stdout).toContain('::warning::');
    expect(runWatch(NET, false).status).toBe(1);
  });
  it('رد 200 بجسم ليس JSON: --report تنبيه برمز 0، والليلي رمز 1', () => {
    const rep = runWatch(BADJSON, true);
    expect(rep.status).toBe(0);
    expect(rep.stdout).toContain('::warning::');
    expect(runWatch(BADJSON, false).status).toBe(1);
  });
});
