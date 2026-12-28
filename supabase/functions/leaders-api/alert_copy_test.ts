// تنبيهات الأعطال، الدفعة الثانية (2026-12-28): عنوان عربي وخطوة ومكان إصلاح لكل تنبيه، وما لم يصل يُسجَّل ويُعاد مجموعًا،
// والمهمة الساعية يُعرف توقفها من خارجها
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
Deno.env.set('SUPABASE_URL', 'http://localhost');
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'service');
Deno.env.set('LEADERS_TOKEN_PEPPER', 'test-pepper-test-pepper');
const C: any = await import('../_shared/alert-copy.js');
const { EVENTS, eventOf } = await import('../_shared/notify-routing.js');
const core: any = await import('./core.ts');
const S: any = await import('./system.ts');
const slack: any = await import('../_shared/slack.ts');
const PH: any = await import('./platform-health.js');
const { CONFIG, db } = core;
const PID = '11111111-2222-4333-8444-555555555555';
const AR = /[\u0600-\u06FF]/;

// كل اسم تنبيه يُكتب في الشفرة: من استدعاءات الرفع نفسها
async function raisedKinds() {
  const out = new Set<string>();
  const root = new URL('../', import.meta.url);
  for await (const dir of Deno.readDir(root)) {
    if (!dir.isDirectory) continue;
    for await (const f of Deno.readDir(new URL(`${dir.name}/`, root))) {
      if (!f.isFile || !/\.(ts|js)$/.test(f.name) || f.name.includes('test') || f.name.startsWith('_fake')) continue;
      const src = await Deno.readTextFile(new URL(`${dir.name}/${f.name}`, root));
      for (const m of src.matchAll(/(?:alertOps|raiseAlert|alertWebhook|configAlert\(d, day,|\bAG\.alert|\braise)\(?\s*['`]([a-z][a-z0-9_-]+)[:'`]/g)) out.add(m[1]);
      for (const m of src.matchAll(/(?:alertOps|raiseAlert|d\.alert|AG\.alert)\([^,'`]*\? '([a-z0-9_-]+)' : '([a-z0-9_-]+)'/g)) { out.add(m[1]); out.add(m[2]); }
    }
  }
  return out;
}

Deno.test('كل تنبيه يُرفع في الشفرة له عنوان عربي في الفهرس وخطوة إصلاح', async () => {
  const kinds = await raisedKinds();
  for (const k of ['mail_queue_stuck', 'booking_over_max', 'final_sign_mail', 'agent_spend_cap', 'erase_files_failed', 'agent_model_unknown', 'mail_rejected', 'agent_enabled', 'creem-webhook']) assert(kinds.has(k), `لم يُلتقط: ${k}`);
  for (const k of [...kinds, 'mail_failed', 'mail_unconfigured', 'captcha_unconfigured', 'audit_failed', 'capstone_no_reviewer', 'card_no_reviewer', 'alerts_missed']) {
    assert(!(eventOf(k) as any).unknown, `بلا صف في الفهرس: ${k}`);
    assert(AR.test(C.alertTitle(k)) && C.ALERT_FIX[k], `بلا خطوة إصلاح: ${k}`);
  }
  // ولا خطوة لنوع ليس في الفهرس
  const known = new Set(EVENTS.map((e: any) => e.key));
  for (const k of Object.keys(C.ALERT_FIX)) assert(known.has(k), k);
});

Deno.test('الزر يفتح مكان الإصلاح: العملية أو ملف المشارك حين يُعرف، وإلا شاشة الحدث، ورقم غريب لا يدخل الرابط', () => {
  const href = (k: string, d = {}) => C.alertCopy(k, d).screen;
  assertEquals(href('payment_mismatch', { payment: PID }), `#/leaders/payments/${PID}`);
  assertEquals(href('payment_mismatch', { item: 'x' }), '#/leaders/payments');
  assertEquals(href('final_sign_mail', { participant: PID }), `#/leaders/participants/${PID}`);
  // الإصدار من صفحة الشهادات وحدها: لا زر له في ملف المشارك
  assertEquals(href('certificate_issue', { participant: PID }), '#/leaders/certs');
  assertEquals(href('booking_not_eligible:abc', { participant: PID }), `#/leaders/participants/${PID}`);
  assertEquals(href('erase_request', { participant: PID }), `#/leaders/participants/${PID}?erasure=open`);
  // حساب حُذف: لا يُفتح ملفه
  assertEquals(href('erase_files_failed', { participant: PID }), '#/leaders/health');
  assertEquals(href('final_sign_mail', { participant: '../x' }), C.alertCopy('final_sign_mail').screen);
  assertEquals(href('internal'), '#/leaders/health');
  assertEquals(href('mail_cap'), '#/leaders/mailcenter');
  for (const e of EVENTS as any[]) assert(C.alertCopy(e.key).button, e.key);
  assertEquals(C.alertCopy('mail_failed').button, 'افتح صحة البريد');
  assertEquals(C.alertCopy('final_sign_mail', { participant: PID }).button, 'افتح ملف المشارك');
});

Deno.test('البريد: عنوان عربي وخطوة وزر إلى مكانها، والحقول بأسمائها العربية، والرمز في سطر المطوّر وحده', () => {
  const html = core.alertMail('internal', { ref: 'a1b2c3d4', action: 'me', message: 'boom <b>', build: 'x1' });
  assert(html.includes('<title>خطأ داخلي غير معالج</title>') && html.includes('رقم المرجع') && html.includes('a1b2c3d4'));
  assert(html.includes('#/leaders/health"') && html.includes('افتح صحة المنصة'));
  assert(html.includes('boom &lt;b&gt;') && !html.includes('boom <b>'));
  assert(!/>ref<|>message<|>build</.test(html));
  assert(html.includes('للمطوّر: internal build=x1 fn=leaders-api'));
  const t = C.alertFacts('booking_over_max', { action: 'نص', starts_at: '2026-12-28T10:00:00Z', count: 3, max: null });
  assertEquals(t.rows, [['الموعد', '2026-12-28 13:00 بتوقيت الرياض'], ['العدد', '3']]);
  assertEquals(C.alertFacts('x', { odd_key: true, issues: ['أ', 'ب'], refs: { order: 'o1', checkout: null } }).rows, [['odd_key', 'نعم'], ['ما لا يطابق', 'أ، ب'], ['أرقام العملية', 'order: o1']]);
});

Deno.test('الخطوة بحال التنبيه: مستشار لم يصله البريد غير مشارك بلا مستشار، وخطأ بلا مرجع لا يُطلب رقمه', () => {
  const fix = (k: string, d: any) => C.alertCopy(k, d).fix;
  assert(fix('card_no_reviewer', { reason: 'send_failed' }).includes('أبلغه بنفسك'));
  assert(fix('capstone_no_reviewer', { reason: 'no_recipient' }).startsWith('عيّن مستشارًا'));
  assertEquals(C.alertFacts('card_no_reviewer', { reason: 'send_failed' }).rows, [['السبب', 'تعذر إرسال البريد إلى المستشار']]);
  assert(fix('internal', { ref: 'a' }).includes('رقم المرجع') && !fix('internal', { message: 'x' }).includes('رقم المرجع'));
});

const row = (action: string, entity_id: string, created_at: string, after: any = null) => ({ action, entity_id, created_at, after });
const FILE = `#/leaders/participants/${PID}`;
Deno.test('ما لم يصل: سطر لكل نوع ومكان، الحرج أولًا، ويخرج ما شملته الرسالة وحده', () => {
  const rows = [
    row(C.LOST_ACTION, 'internal', '2026-12-28T09:00:00Z', { screen: '#/leaders/health' }), row(C.LOST_ACTION, 'internal', '2026-12-28T08:00:00Z', { screen: '#/leaders/health' }),
    row(C.LOST_ACTION, 'card_no_reviewer:x', '2026-12-28T07:00:00Z', { screen: FILE }), row(C.LOST_ACTION, 'mail_failed', '2026-12-28T06:10:00Z'), row(C.LOST_ACTION, 'edge_cap:2026-12-27', '2026-12-28T05:00:00Z', { screen: '#/visits' }),
  ];
  const ids = (r: any[]) => C.lostAlerts(r).map((x: any) => x.kind);
  assertEquals(new Set(ids(rows)), new Set(['card_no_reviewer', 'mail_failed', 'internal', 'edge_cap']));
  assertEquals(C.lostAlerts(rows).map((x: any) => x.critical), C.lostAlerts(rows).map((x: any) => x.critical).sort((a: any, b: any) => Number(b) - Number(a)));
  const internal = C.lostAlerts(rows).find((x: any) => x.kind === 'internal');
  assertEquals([internal.since, internal.at], ['2026-12-28T08:00:00Z', '2026-12-28T09:00:00Z']);
  const sent = (done: any, at = '2026-12-28T09:30:00Z') => row(C.RESENT_ACTION, 'alerts_missed', at, { done });
  assert(!ids([...rows, sent({ 'internal #/leaders/health': '2026-12-28T09:00:00Z' })]).includes('internal'));
  // وقوع بعد ما شملته الرسالة يبقى، وما لم تشمله يبقى
  assertEquals(ids([...rows, sent({ 'internal #/leaders/health': '2026-12-28T08:00:00Z' })]).length, 4);
  assertEquals(C.lostAlerts([]), []);
  // استردادان مختلفان في المكان نفسه: سطر يقول إنهما اثنان. والحادث نفسه إن تكرر بلا عدد
  const two = (a: string, b: string) => C.lostAlerts([row(C.LOST_ACTION, `payment_unmatched:${a}`, '2026-12-28T08:20:00Z'), row(C.LOST_ACTION, `payment_unmatched:${b}`, '2026-12-28T08:00:00Z')]).map((x: any) => x.title);
  assertEquals([two('evt_2', 'evt_1').length, two('evt_2', 'evt_1')[0].endsWith('(عددها 2)'), two('evt_1', 'evt_1')[0]], [1, true, C.alertTitle('payment_unmatched')]);
  assertEquals(internal.fix, C.alertCopy('internal').fix);
});

Deno.test('رسالة ما لم يصل تصل سلاك والرابط كاملة: وقت القاعدة بستة أرقام، وعشرة أسطر بروابطها، وما بقي بعدده', () => {
  const list = Array.from({ length: 10 }, (_, i) => ({ title: `تعذر إرسال طلب التوقيع ${i}`, since: '2026-12-28T10:00:00.123456+00:00', screen: `#/leaders/participants/11111111-2222-4333-8444-55555555555${i}` }));
  const line = slack.alertLine('alerts_missed', { count: 12, list, more: 2 });
  for (const x of list) assert(line.includes(x.screen), x.title);
  assert(line.includes('2026-12-28 13:00') && line.includes('تنبيهات أخرى عددها 2') && line.length < 3000);
  assertEquals(C.riyadhTime('غير وقت'), 'غير وقت');
});

const has = (ops: any[], m: string) => ops.some((o) => o[0] === m);
const arg = (ops: any[], m: string, i: number) => ops.find((o) => o[0] === m)?.[1][i];
function world({ rows = [] as any[], finished = undefined as any, cronError = false } = {}) {
  const audits: any[] = [];
  const orig = { from: db.from, rpc: db.rpc };
  const chain = (t: string) => {
    const ops: any[] = [];
    const p: any = new Proxy({}, { get: (_o, k) => (k === 'then' ? (ok: any, no: any) => Promise.resolve(run(t, ops)).then(ok, no) : (...a: any[]) => { ops.push([k, a]); return p; }) });
    return p;
  };
  const run = (t: string, ops: any[]) => {
    if (t === 'audit_log' && has(ops, 'insert')) { audits.push(arg(ops, 'insert', 0)); return { error: null }; }
    if (t === 'audit_log' && ops.some((o) => o[0] === 'in' && o[1][1].includes(C.LOST_ACTION))) return { data: rows, error: null };
    if (t === 'cron_runs') return cronError ? { data: null, error: { message: 'x' } } : { data: finished === undefined ? [] : [{ finished_at: finished }], error: null };
    return { data: [], count: 0, error: null };
  };
  db.from = chain; db.rpc = () => Promise.resolve({ data: null, error: { message: 'x' } });
  return { audits, restore: () => Object.assign(db, orig) };
}
const mails = (calls: any[]) => calls.filter((c) => c.url.includes('api.resend.com')).map((c) => c.body);
async function withFetch(status: () => number, fn: (calls: any[]) => Promise<void>) {
  const calls: any[] = []; const orig = globalThis.fetch;
  globalThis.fetch = ((u: any, i: any) => { calls.push({ url: String(u), body: JSON.parse(i?.body || '{}') }); return Promise.resolve(new Response('{"id":"1"}', { status: status() })); }) as any;
  try { await fn(calls); } finally { globalThis.fetch = orig; }
}

Deno.test('تنبيه لم يصل أي قناة يُسجَّل مرة ما دام باقيًا، وما وصل أو كُبح أو يعيده صاحبه لا يُسجَّل', async () => {
  const saved = { alertEmail: CONFIG.alertEmail, resendKey: CONFIG.resendKey };
  Object.assign(CONFIG, { alertEmail: 'owner@x.sa', resendKey: 're_test' });
  let status = 500;
  const rows: any[] = [];
  const w = world({ rows });
  const lost = () => w.audits.filter((a) => a.action === C.LOST_ACTION).map((a) => [a.entity_id, a.after]);
  try {
    await withFetch(() => status, async (calls) => {
      assertEquals(await core.alertOps('card_no_reviewer', { participant_id: PID, reason: 'send_failed' }, { key: 'a' }), false);
      assertEquals(lost(), [['card_no_reviewer:a', { screen: FILE }]]);
      // المكبوح بالمهلة، وما يعيده صاحبه كل ساعة: بلا سطر
      await core.alertOps('card_no_reviewer', { participant_id: PID }, { key: 'a' });
      await core.alertOps('erase_reminder', { participant: PID, request: 'r', days_left: 3 });
      assertEquals(lost().length, 1);
      // مسجل قريبًا ولم يصل بعد: لا سطر ثانٍ، ومكان آخر أو نوع آخر يُسجَّل
      rows.push(row(C.LOST_ACTION, 'mail_failed', new Date().toISOString(), { screen: '#/leaders/mailcenter' }));
      await core.alertOps('mail_failed', { message: 'x' });
      assertEquals(lost().length, 1);
      status = 200;
      assertEquals(await core.alertOps('cert_key_missing', { note: 'x' }), true);
      assertEquals(lost().length, 1);
      assertEquals(mails(calls).at(-1).subject, 'تنبيه: مفتاح توقيع الشهادات ناقص');
    });
  } finally { w.restore(); Object.assign(CONFIG, saved); }
});

Deno.test('ما لم يصل يُعاد مجموعًا كل ساعة حتى يصل، وما لا تتسع له الرسالة يبقى للتي بعدها', async () => {
  const saved = { alertEmail: CONFIG.alertEmail, resendKey: CONFIG.resendKey };
  Object.assign(CONFIG, { alertEmail: 'owner@x.sa', resendKey: 're_test' });
  const file = (i: number) => `#/leaders/participants/11111111-2222-4333-8444-5555555555${10 + i}`;
  const rows = Array.from({ length: 12 }, (_, i) => row(C.LOST_ACTION, `card_no_reviewer:${i}`, `2026-12-28T07:${10 + i}:00.123456+00:00`, { screen: file(i) }));
  const w = world({ rows });
  let status = 500;
  try {
    await withFetch(() => status, async (calls) => {
      // لم تصل الرسالة المجموعة: لا علامة، ولا تُسجَّل هي نفسها مفقودة
      assertEquals(await core.missedAlerts(), { pending: 12, sent: 0 });
      assertEquals(w.audits.map((a) => a.action), ['system.alert']);
      status = 200;
      assertEquals(await core.missedAlerts(), { pending: 2, sent: 10 });
      const mail = mails(calls).at(-1);
      assertEquals(mail.subject, 'تنبيه: تنبيهات لم تصلك في وقتها');
      assert(mail.html.includes(file(11)) && !mail.html.includes(file(1)) && mail.html.includes('تنبيهات أخرى عددها 2') && mail.html.includes('2026-12-28 10:21'));
      rows.push(row(C.RESENT_ACTION, 'alerts_missed', '2026-12-28T08:17:00Z', w.audits.at(-1).after));
      assertEquals(await core.missedAlerts(), { pending: 0, sent: 2 });
      assert(mails(calls).at(-1).html.includes(file(1)));
      rows.push(row(C.RESENT_ACTION, 'alerts_missed', '2026-12-28T09:17:00Z', w.audits.at(-1).after));
      assertEquals(await core.missedAlerts(), { pending: 0, sent: 0 });
    });
    // بلا أي قناة مضبوطة لا محاولة
    Object.assign(CONFIG, { alertEmail: '', resendKey: '' });
    assertEquals(await core.missedAlerts(), { pending: null, sent: 0 });
  } finally { w.restore(); Object.assign(CONFIG, saved); }
});

Deno.test('المسبار يقول هل اكتمل تشغيل ساعي حديث، وما لم يُقرأ «غير معروف» لا «متأخر»، وصحة المنصة بالحكم نفسه', async () => {
  const ago = (h: number) => new Date(Date.now() - h * 36e5).toISOString();
  for (const [o, want] of [[{ finished: ago(1) }, 'ok'], [{ finished: ago(4) }, 'late'], [{}, 'unknown'], [{ cronError: true }, 'unknown']] as const) {
    const w = world(o as any);
    try { const r = await S.ping(); assertEquals([r.success, r.hourly], [true, want]); } finally { w.restore(); }
  }
  const base = { migrations: { ledger: true, missing: [] }, alertEmail: true, cron: { readable: true, exists: true, active: true, last_status: 'succeeded', last_run: ago(0.5) }, digest: { readable: true, last: ago(3) }, ran: { readable: true, last: ago(3) }, sponsors: { readable: true, without: [] } };
  const cron = (f: any) => PH.platformChecks({ ...base, ...f })[2];
  assertEquals(cron({ finished: ago(1) }).level, 'ok');
  assertEquals(cron({ finished: ago(4) }).level, 'bad');
  assertEquals(cron({ finished: null }).level, 'ok');
  assert(cron({ finished: ago(1) }).line.includes('بتوقيت الرياض'));
  // متأخرة بسجلها: حمراء ولو قالت الجدولة غير ذلك أو تعذّرت قراءتها
  for (const c of [{ readable: false }, { ...base.cron, last_status: 'failed' }]) { const r = cron({ finished: ago(8), cron: c }); assert(r.level === 'bad' && r.line.startsWith('متوقفة'), r.line); assert(cron({ finished: ago(1), cron: c }).level !== 'bad'); }
  assertEquals(cron({ finished: ago(4), cron: { ...base.cron, last_run: ago(5) } }).level, 'bad');
  // قائمة ما لم يصل في رد صحة المنصة
  const w = world({ rows: [row(C.LOST_ACTION, 'mail_failed', ago(1))] });
  try { assertEquals((await S.platformHealth()).undelivered.map((x: any) => [x.title, x.screen, x.button]), [['تعذر إرسال البريد', '#/leaders/mailcenter', 'افتح صحة البريد']]); } finally { w.restore(); }
});
