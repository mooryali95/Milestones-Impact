// زمن كل فعل وسجل المهمة الساعية (المرحلة 0): المنطق الخالص، والترحيل يحمل ما تستدعيه الدوال
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { addSample, failedSteps, flushDue, FLUSH_EVERY_MS, hourOf, takeRows } from '../../supabase/functions/leaders-api/action-timing.js';

const read = (p) => readFileSync(join(__dirname, '../..', p), 'utf8');
const AT = Date.UTC(2026, 11, 20, 10, 25);

describe('زمن الأفعال: التجميع', () => {
  it('عينات الفعل الواحد في الساعة الواحدة صف واحد بعدده ومجموعه وأقصاه وعتباته', () => {
    const m = new Map();
    addSample(m, 'me', 120, { at: AT });
    addSample(m, 'me', 900.4, { at: AT + 60e3, cold: true });
    addSample(m, 'me', 3100, { at: AT + 120e3, ok: false });
    expect(takeRows(m)).toEqual([{ hour: '2026-12-20T10:00:00.000Z', action: 'me', n: 3, errors: 1, sum_ms: 4120, max_ms: 3100,
      over_800: 2, over_1500: 1, over_3000: 1, cold: 1, cold_ms: 900, db_n: 0, db_ms: 0, db_max: 0 }]);
    expect(m.size).toBe(0);
  });
  it('عدّ الاستعلامات: يُجمع عددها وزمنها، ويُحفظ أكثر ما بلغه طلب واحد، وطلب بلا عدّاد لا يغيّر شيئًا', () => {
    const m = new Map();
    addSample(m, 'me', 300, { at: AT, db: { n: 12, ms: 180.6 } });
    addSample(m, 'me', 500, { at: AT, db: { n: 31, ms: 420 } });
    addSample(m, 'me', 100, { at: AT });
    addSample(m, 'me', 100, { at: AT, db: { n: NaN, ms: 5 } });
    const [r] = takeRows(m);
    expect([r.n, r.db_n, r.db_ms, r.db_max]).toEqual([4, 43, 601, 31]);
  });
  it('ساعة أخرى أو فعل آخر صف آخر، وما لا اسم له أو لا زمن له لا يُسجَّل', () => {
    const m = new Map();
    addSample(m, 'me', 10, { at: AT }); addSample(m, 'me', 10, { at: AT + 36e5 }); addSample(m, 'admin.overview', 10, { at: AT });
    addSample(m, '', 10, { at: AT }); addSample(m, undefined, 10, { at: AT }); addSample(m, 'me', NaN, { at: AT });
    expect(takeRows(m).map((r) => `${r.hour.slice(11, 13)}|${r.action}|${r.n}`).sort()).toEqual(['10|admin.overview|1', '10|me|1', '11|me|1']);
    expect(hourOf(AT)).toBe('2026-12-20T10:00:00.000Z');
  });
  it('أول دفعة للنسخة فورًا، ثم مرة كل فاصل على الأكثر، ولا دفعة بلا عينات', () => {
    expect(flushDue(1, 0, AT)).toBe(true);
    expect(flushDue(0, 0, AT)).toBe(false);
    expect(flushDue(3, AT, AT + FLUSH_EVERY_MS - 1)).toBe(false);
    expect(flushDue(3, AT, AT + FLUSH_EVERY_MS)).toBe(true);
  });
});

describe('المهمة الساعية: الخطوات الفاشلة', () => {
  it('تلتقط خطأ الخطوة وخطأ المسح في أعلى النتيجة ورسالة الربط الفاشلة، وتترك السليم', () => {
    const r = failedSteps({ offers_error: 'boom', moved: 2, mail_queue: { sent: 0, error: 'x'.repeat(400) }, pay_reminders: { sent: 1 },
      slack_hello: 'failed', daily_digest: { due: false }, edge_cap: null, list: [{ error: 'ليست خطوة' }] });
    expect(r.failed).toEqual(['mail_queue', 'offers', 'slack_hello']);
    expect(r.errors.offers).toBe('boom');
    expect(r.errors.mail_queue).toHaveLength(300);
    expect(failedSteps({ a: { ok: true } })).toEqual({ failed: [], errors: {} });
    expect(failedSteps(null)).toEqual({ failed: [], errors: {} });
  });
});

describe('الربط: الدوال والترحيل', () => {
  const sql = read('supabase/migrations/20261220100000_leaders_action_timings_cron_runs.sql');
  const ts = read('supabase/functions/leaders-api/action-timing.ts');
  const index = read('supabase/functions/leaders-api/index.ts');
  it('كل دالة قاعدة تستدعيها الوحدة معرّفة في الترحيل بمسار بحث مثبّت ولدور الخدمة وحده', () => {
    const called = [...ts.matchAll(/db\.rpc\('([a-z_]+)'/g)].map((m) => m[1]);
    expect(called.sort()).toEqual(['action_timings_add', 'cron_run_begin', 'cron_run_end']);
    for (const f of called) {
      expect(sql).toMatch(new RegExp(`create or replace function leaders\\.${f}\\([^)]*\\)[^$]*set search_path to ''`));
      expect(sql).toMatch(new RegExp(`revoke all on function leaders\\.${f}\\(`));
    }
    for (const t of ['action_timings', 'cron_runs']) {
      expect(sql).toContain(`alter table leaders.${t} enable row level security`);
      expect(sql).toContain(`revoke all on leaders.${t} from public, anon, authenticated`);
    }
    expect(sql.startsWith('-- deploy-gate: tolerant ')).toBe(true);
  });
  it('الجدول لا يحمل إلا الساعة واسم الفعل وأعدادًا: لا مستخدم ولا عنوان', () => {
    const cols = sql.slice(sql.indexOf('create table if not exists leaders.action_timings'), sql.indexOf('alter table leaders.action_timings'));
    expect(cols).not.toMatch(/participant|email|ip|token|user/);
  });
  it('كل رد يُقاس، والفعل المعروف وحده باسمه، والمهمة الساعية داخل قفلها وسجلها', () => {
    expect(index).toContain('AT.observe(TIMED.get(req), res.status, ms, tally)');
    // عدّاد الاستعلامات (المرحلة أ): الطلب كله في نطاقه، وعميلا القاعدة يمران بـ fetch العدّاد
    expect(index).toContain('const [res, tally] = await DC.counted(() => freshScope(async () => advertiseBuild(IK.advertise(await handle(req)))));');
    expect(read('supabase/functions/leaders-api/core.ts').match(/global: \{ fetch: countingFetch \}/g)).toHaveLength(2);
    expect(index).toContain('if (open[action] || participant[action] || coordinator[action] || expert[action] || admin[action]) TIMED.set(req, action);');
    const job = index.slice(index.indexOf("'cron.expert-offers'"), index.indexOf("'xp.auth-start'"));
    expect(job.indexOf('secretEquals')).toBeLessThan(job.indexOf("AT.guarded('hourly'"));
    expect(job.indexOf("AT.guarded('hourly'")).toBeLessThan(job.indexOf('drainMailQueue'));
  });
  it('تعذّر السجل لا يوقف المهمة ولا الطلب: كل كتابة في محاولة صامتة', () => {
    expect(ts.match(/catch \(e\) \{ console\.warn/g)).toHaveLength(3);
    expect(ts).toContain("if (run === 'busy') return { skipped: 'busy' as const };");
  });
});
