// صحة البريد والتنبيه على قاعدة مزيفة بلا شبكة: حقائق admin.ops-health للمدير ذي الكتابة وحده بلا قيم الأسرار،
// وحكم الألوان والشريط من العتبات نفسها، وتسجيل آخر نجاح وخطأ لسلاك في ops_status بلا انتظار ومرة في الدقيقة لكل نتيجة.
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
const S = await import('../_shared/slack.ts');
const { db, QUEUE_ALERT_HOURS } = await import('./core.ts');
const { opsHealth } = await import('./system.ts');
const { codeStreak, minutesAr, opsVerdict, OPS, slackHint } = await import('./ops-health.js');
const { MIGRATIONS, MIGRATION_GATES } = await import('./migrations.js');

type Op = { k: string; args: unknown[] };
type Res = { data?: unknown; error?: unknown; count?: number | null };
const has = (ops: Op[], k: string, ...args: unknown[]) => ops.some((o) => o.k === k && args.every((a, i) => JSON.stringify(o.args[i]) === JSON.stringify(a)));
function install(route: (table: string, ops: Op[]) => Res) {
  const seen: { table: string; ops: Op[] }[] = [];
  const from = (table: string) => {
    const ops: Op[] = [];
    seen.push({ table, ops });
    const q: any = new Proxy({}, {
      get(_t, k: string) {
        if (k === 'then') return (ok: (x: Res) => unknown, bad: (e: unknown) => unknown) => Promise.resolve().then(() => route(table, ops)).then(ok, bad);
        return (...args: unknown[]) => { ops.push({ k, args }); return q; };
      },
    });
    return q;
  };
  const saved = (db as any).schema;
  Object.assign(db as any, { from, schema: () => ({ from }) });
  return { seen, restore: () => { delete (db as any).from; (db as any).schema = saved; } };
}
const minsAgo = (m: number) => new Date(Date.now() - m * 6e4).toISOString();

Deno.test('صحة البريد: الحقائق للمدير ذي الكتابة وحده، بأسماء الأسرار لا قيمها، وبلا مسح كامل', async () => {
  Deno.env.set('LEADERS_SLACK_BOT_TOKEN', 'xoxb-secret-value');
  Deno.env.delete('LEADERS_SLACK_CHANNEL');
  Deno.env.set('LEADERS_ALERT_WEBHOOK', 'https://hooks.example/secret');
  const codes = [{ status: 'failed', created_at: minsAgo(2) }, { status: 'blocked', created_at: minsAgo(9) }, { status: 'failed', created_at: minsAgo(20) }, { status: 'sent', created_at: minsAgo(40) }];
  const { seen, restore } = install((t, ops) => {
    if (t === 'mail_events' && has(ops, 'order')) return { data: codes, error: null };
    if (t === 'mail_events' && has(ops, 'eq', 'kind', 'code') && has(ops, 'eq', 'status', 'failed')) return { count: 2, error: null };
    if (t === 'mail_events' && has(ops, 'eq', 'kind', 'code') && has(ops, 'eq', 'status', 'blocked') && has(ops, 'eq', 'source', 'user-api')) return { count: 6, error: null };
    if (t === 'mail_events' && has(ops, 'eq', 'kind', 'code') && has(ops, 'eq', 'status', 'blocked') && has(ops, 'neq', 'source', 'user-api')) return { count: 1, error: null };
    if (t === 'mail_events' && has(ops, 'eq', 'kind', 'code')) return { count: 7, error: null };
    if (t === 'mail_events' && has(ops, 'eq', 'status', 'sent')) return { count: 30, error: null };
    if (t === 'mail_events' && has(ops, 'eq', 'status', 'failed')) return { count: 4, error: null };
    if (t === 'mail_events') return { count: 5, error: null };
    if (t === 'mail_queue' && has(ops, 'order')) return { data: [{ created_at: minsAgo(90) }], error: null };
    if (t === 'mail_queue') return { count: 3, error: null };
    if (t === 'ops_status') return { data: { ok_at: minsAgo(30), error_at: minsAgo(5), error: 'not_in_channel' }, error: null };
    return { data: [], count: 0, error: null };
  });
  try {
    for (const role of ['viewer'] as const) {
      const e: any = await assertRejects(() => opsHealth({ email: 'v@x.sa', role }));
      assertEquals(e.code, 'forbidden');
    }
    // المدير بلا عامل ثان يقرأ (قراءة لا تعديل)
    const r: any = await opsHealth({ email: 'a@x.sa', role: 'admin', method: 'email' });
    assertEquals(r.mail.codes, { sent: 7, failed: 2, blocked: 1, matrix_blocked: 6 });
    // رموز المصفوفة المحجوبة بنصيبها لا تدخل سلسلة الرموز، ولا يُعد ما سوى الرموز مرتين
    assert(seen.some((s) => s.table === 'mail_events' && has(s.ops, 'order') && has(s.ops, 'or', 'source.neq.user-api,status.neq.blocked')));
    for (const s of seen.filter((x) => x.table === 'mail_events' && !has(x.ops, 'eq', 'kind', 'code') && !has(x.ops, 'order') && (has(x.ops, 'eq', 'status', 'failed') || has(x.ops, 'eq', 'status', 'blocked')))) assert(has(s.ops, 'neq', 'kind', 'code'));
    assertEquals(r.alerts.slack, false);
    assertEquals(r.mail.code_streak.count, 3);
    assertEquals(r.mail.failed_24h, 4);
    assertEquals(r.mail.blocked_24h, 5);
    assertEquals(r.mail.queue.waiting, 3);
    assert(r.mail.queue.oldest_minutes >= 89 && r.mail.queue.oldest_minutes <= 91);
    assertEquals(r.slack.configured, false);
    assertEquals(r.slack.missing, ['LEADERS_SLACK_CHANNEL']);
    assertEquals(r.slack.error, 'not_in_channel');
    assertEquals(r.alerts.webhook, true);
    const text = JSON.stringify(r);
    assertEquals(text.includes('xoxb-secret-value') || text.includes('hooks.example'), false);
    // كل قراءة من mail_events مقيدة بنافذة (حصة اليوم من بداية يوم المزوّد، وما سواها آخر 24 ساعة)، وقائمة الرموز محدودة
    for (const s of seen.filter((x) => x.table === 'mail_events')) assert(s.ops.some((o) => o.k === 'gte' && o.args[0] === 'created_at'));
    assert(seen.some((s) => s.table === 'mail_events' && has(s.ops, 'limit', OPS.codeWindow)));
    // والحكم من الحقائق نفسها: ثلاثة رموز متتالية لم تصل خلال الساعة أحمر
    // (المفتاح غير مضبوط في بيئة الاختبار فيُضبط هنا، وإلا تقدّمه في الشريط)
    assertEquals(opsVerdict(r).issues[0].key, 'mail_key');
    const v = opsVerdict({ ...r, mail: { ...r.mail, key: true } });
    assertEquals(v.level, 'red');
    assertEquals(v.banner, 'البريد متوقف: رموز الدخول لا تصل');
    assertEquals(v.bannerSince, 'منذ 20 دقيقة');
  } finally {
    restore();
    Deno.env.delete('LEADERS_SLACK_BOT_TOKEN');
    Deno.env.delete('LEADERS_ALERT_WEBHOOK');
  }
});

Deno.test('صحة البريد: جدول ops_status غائب (قبل الترحيل) لا يُسقط البطاقة', async () => {
  const { restore } = install((t) => (t === 'ops_status' ? { data: null, error: { code: 'PGRST205', message: "Could not find the table 'leaders.ops_status'" } } : { data: [], count: 0, error: null }));
  try {
    const r: any = await opsHealth({ email: 's@x.sa', role: 'super_admin' });
    assertEquals(r.slack.readable, false);
    assertEquals(r.slack.ok_at, null);
    assertEquals(r.mail.queue, { waiting: 0, oldest_minutes: 0 });
    assertEquals(r.mail.code_streak.count, 0);
  } finally { restore(); }
});

Deno.test('صحة البريد: العتبات من مصدر واحد', () => {
  assertEquals(OPS.queueWatchHours, QUEUE_ALERT_HOURS);
  assertEquals(codeStreak([{ status: 'blocked', created_at: 'b' }, { status: 'failed', created_at: 'a' }]).open, true);
  assertEquals(minutesAr(20), '20 دقيقة');
  assert(slackHint('invalid_auth').includes('LEADERS_SLACK_BOT_TOKEN'));
});

Deno.test('صحة البريد: ترحيل ops_status في القائمة ومتسامح بتعليل', () => {
  assert(MIGRATIONS.includes('20261115140000_leaders_ops_status'));
  assertEquals((MIGRATION_GATES as any)['20261115140000_leaders_ops_status'][0], 'tolerant');
});

// سلاك: كل نتيجة نشر تُرسل إلى ops_status بلا انتظار، ولا تحجبها ذاكرة النسخة (نجاح بعد خطأ نسخة أخرى يصل)؛
// إسقاط المكرر خلال دقيقة وإبقاء الأحدث في مشغّل القاعدة (admin-app/src/ops-status-sql.test.js)
Deno.test('سلاك: كل نتيجة نشر تُسجَّل في ops_status بعمودها وحده، ولا تُحجب في النسخة', async () => {
  S.resetSlack();
  Object.assign(S.SLACK, { timeoutMs: 4000, gapMs: 0 });
  Deno.env.set('LEADERS_SLACK_BOT_TOKEN', 'xoxb-test');
  Deno.env.set('LEADERS_SLACK_CHANNEL', 'C0TEST');
  const writes: any[] = [];
  const from = (table: string) => {
    const q: any = {
      select: () => q, eq: () => q, maybeSingle: () => q, limit: () => q,
      insert: () => ({ then: (ok: any) => ok({ error: { code: 'PGRST205', message: 'no slack_threads' } }) }),
      upsert: (row: any, opt: any) => { writes.push({ table, row, opt }); return Promise.resolve({ error: null }); },
      then: (ok: any) => ok({ data: null, error: { code: 'PGRST205', message: 'no slack_threads' } }),
    };
    return q;
  };
  const client = { from, schema: () => ({ from }) };
  let mode = 'ok';
  const real = globalThis.fetch;
  globalThis.fetch = (() => Promise.resolve(new Response(mode === 'ok' ? '{"ok":true,"ts":"1.1"}' : '{"ok":false,"error":"channel_not_found"}'))) as typeof fetch;
  try {
    for (let i = 0; i < 3; i++) { await S.slackPost('alerts', `حدث ${i}`, { client }); await S.slackIdle(); }
    assertEquals(writes.length, 3);
    assertEquals(writes[0].table, 'ops_status');
    assertEquals(writes[0].opt, { onConflict: 'channel' });
    assert(writes[0].row.ok_at && !('error' in writes[0].row));
    mode = 'error';
    await S.slackPost('alerts', 'حدث خطأ', { client }); await S.slackIdle();
    await S.slackPost('alerts', 'حدث خطأ ثان', { client }); await S.slackIdle();
    assertEquals(writes.length, 5);
    assertEquals(writes[3].row.error, 'channel_not_found');
    assert(writes[3].row.error_at && !('ok_at' in writes[3].row));
    mode = 'ok';
    await S.slackPost('alerts', 'عاد', { client }); await S.slackIdle();
    assertEquals(writes.length, 6);
    assert(writes[5].row.ok_at && !('error_at' in writes[5].row));
  } finally {
    globalThis.fetch = real;
    S.resetSlack();
    Deno.env.delete('LEADERS_SLACK_BOT_TOKEN');
    Deno.env.delete('LEADERS_SLACK_CHANNEL');
  }
});

// النسخة قد تُسترد بعد ردها: كتابة ops_status تُسجَّل في EdgeRuntime.waitUntil كالنشر، فلا تضيع نتيجة آخر نشر
Deno.test('سلاك: كتابة ops_status تُسلَّم إلى waitUntil لا تُترك معلقة بعد انتهاء الضخ', async () => {
  S.resetSlack();
  Object.assign(S.SLACK, { timeoutMs: 4000, gapMs: 0 });
  Deno.env.set('LEADERS_SLACK_BOT_TOKEN', 'xoxb-test');
  Deno.env.set('LEADERS_SLACK_CHANNEL', 'C0TEST');
  let release!: () => void;
  const held = new Promise<void>((r) => { release = r; });
  let written = false;
  const from = (table: string) => {
    const q: any = {
      select: () => q, eq: () => q, maybeSingle: () => q, limit: () => q,
      insert: () => ({ then: (ok: any) => ok({ error: { code: 'PGRST205', message: 'no slack_threads' } }) }),
      upsert: () => held.then(() => { written = table === 'ops_status'; return { error: null }; }),
      then: (ok: any) => ok({ data: null, error: { code: 'PGRST205', message: 'no slack_threads' } }),
    };
    return q;
  };
  const client = { from, schema: () => ({ from }) };
  const kept: Promise<unknown>[] = [];
  const g = globalThis as any;
  const savedRt = g.EdgeRuntime;
  g.EdgeRuntime = { waitUntil: (p: Promise<unknown>) => { kept.push(p); } };
  const real = globalThis.fetch;
  globalThis.fetch = (() => Promise.resolve(new Response('{"ok":false,"error":"invalid_auth"}'))) as typeof fetch;
  try {
    await S.slackPost('alerts', 'رمز تعذّر', { client });
    // الضخ انتهى والكتابة ما زالت معلقة: يجب أن تكون بين ما سُلّم إلى waitUntil
    assertEquals(written, false);
    assert(kept.length >= 2, 'الضخ وكتابة الحالة كلاهما في waitUntil');
    release();
    await Promise.all(kept);
    assertEquals(written, true);
  } finally {
    release();
    globalThis.fetch = real;
    if (savedRt === undefined) delete g.EdgeRuntime; else g.EdgeRuntime = savedRt;
    await S.slackIdle();
    S.resetSlack();
    Deno.env.delete('LEADERS_SLACK_BOT_TOKEN');
    Deno.env.delete('LEADERS_SLACK_CHANNEL');
  }
});

// ردود بلا مستلم: عدّ سطور تدقيق chapter_note.reply_unrouted في آخر 30 يومًا، وnull عند التعذّر لا صفر
Deno.test('صحة المحكّمين: «ردود بلا مستلم» عدّ التدقيق في 30 يومًا، والتعذّر null', async () => {
  for (const [res, want] of [[{ count: 4, error: null }, 4], [{ count: null, error: { message: 'down' } }, null]] as const) {
    const { seen, restore } = install((t, ops) => (t === 'audit_log' && has(ops, 'eq', 'action', 'chapter_note.reply_unrouted') ? res as any : { data: [], count: 0, error: null }));
    try {
      const r: any = await opsHealth({ email: 's@x.sa', role: 'super_admin' });
      assertEquals(r.coverage.unrouted_replies_30d, want);
      const q = seen.find((x) => x.table === 'audit_log')!;
      const since = Date.parse(String(q.ops.find((o) => o.k === 'gte')!.args[1]));
      assert(Math.abs(Date.now() - 30 * 864e5 - since) < 60e3);
    } finally { restore(); }
  }
});

Deno.test('صحة المحكّمين: إنذار المشرف الافتراضي وسطر «بلا أحد» برقم واحد بلا حسابات الاختبار', () => {
  const v = opsVerdict({ coverage: { fallback: 'missing', nobody: 3, affected: 2, nobody_cohorts: [] } });
  const fb = v.issues.find((i: any) => i.key === 'fallback_advisor');
  const un = v.issues.find((i: any) => i.key === 'uncovered');
  assert(fb && un);
  assert(un.text.startsWith('مشاركان'), un.text);
  assert(!un.text.includes('3') && !un.text.startsWith('3'));
  // الخادم الأقدم بلا affected: العدد من nobody
  assert(opsVerdict({ coverage: { fallback: 'ok', nobody: 3, nobody_cohorts: [] } }).issues.find((i: any) => i.key === 'uncovered').text.startsWith('3'));
});
