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
  assertEquals(href('certificate_issue', { participant: PID }), `#/leaders/participants/${PID}`);
  assertEquals(href('booking_not_eligible:abc', { participant: PID }), `#/leaders/participants/${PID}`);
  assertEquals(href('erase_request', { participant: PID }), `#/leaders/participants/${PID}?erasure=open`);
  // حساب حُذف: لا يُفتح ملفه
  assertEquals(href('erase_files_failed', { participant: PID }), '#/leaders/health');
  assertEquals(href('certificate_issue', { participant: '../x' }), '#/leaders/certs');
  assertEquals(href('internal'), '#/leaders/health');
  assertEquals(href('mail_cap'), '#/leaders/mailcenter');
  for (const e of EVENTS as any[]) assert(C.alertCopy(e.key).button, e.key);
  assertEquals(C.alertCopy('mail_failed').button, 'افتح صحة البريد');
  assertEquals(C.alertCopy('certificate_issue', { participant: PID }).button, 'افتح ملف المشارك');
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

const row = (action: string, entity_id: string, created_at: string, after: any = null) => ({ action, entity_id, created_at, after });
Deno.test('ما لم يصل: بعد آخر وصول وحده، سطر لكل نوع ومكان بعدده، والحرج أولًا', () => {
  const rows = [
    row(C.LOST_ACTION, 'internal', '2026-12-28T09:00:00Z', { screen: '#/leaders/health' }), row(C.LOST_ACTION, 'internal', '2026-12-28T08:00:00Z', { screen: '#/leaders/health' }),
    row(C.LOST_ACTION, `certificate_issue`, '2026-12-28T07:00:00Z', { screen: `#/leaders/participants/${PID}` }),
    row(C.RESENT_ACTION, 'alerts_missed', '2026-12-28T06:30:00Z', { until: '2026-12-28T06:00:00Z' }),
    row(C.LOST_ACTION, 'mail_failed', '2026-12-28T06:10:00Z'), row(C.LOST_ACTION, 'edge_cap:2026-12-27', '2026-12-28T05:00:00Z'),
  ];
  assertEquals(C.lostAlerts(rows).map((x: any) => [x.kind, x.n, x.critical, x.screen]), [
    ['certificate_issue', 1, true, `#/leaders/participants/${PID}`], ['mail_failed', 1, true, '#/leaders/mailcenter'], ['internal', 2, false, '#/leaders/health'],
  ]);
  assertEquals(C.lostAlerts(rows)[2].at, '2026-12-28T09:00:00Z');
  assertEquals(C.lostAlerts([]), []);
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

Deno.test('تنبيه لم يصل أي قناة يُسجَّل، وما وصل أو كُبح أو يعيده صاحبه لا يُسجَّل، ثم يُعاد مجموعًا حتى يصل مرة', async () => {
  const saved = { alertEmail: CONFIG.alertEmail, resendKey: CONFIG.resendKey };
  Object.assign(CONFIG, { alertEmail: 'owner@x.sa', resendKey: 're_test' });
  let status = 500;
  const w = world();
  const actions = () => w.audits.map((a) => [a.action, a.entity_id]);
  try {
    await withFetch(() => status, async (calls) => {
      assertEquals(await core.alertOps('certificate_issue', { participant: PID, message: 'x' }), false);
      assertEquals(actions(), [['system.alert', 'certificate_issue'], [C.LOST_ACTION, 'certificate_issue']]);
      assertEquals(w.audits[1].after, { screen: `#/leaders/participants/${PID}` });
      // المكبوح بالمهلة، وما يعيده صاحبه كل ساعة: بلا سطر
      await core.alertOps('certificate_issue', { participant: PID });
      await core.alertOps('erase_reminder', { participant: PID, request: 'r', days_left: 3 });
      assertEquals(actions().filter(([a]) => a === C.LOST_ACTION).length, 1);
      status = 200;
      assertEquals(await core.alertOps('cert_key_missing', { note: 'x' }), true);
      assertEquals(actions().filter(([a]) => a === C.LOST_ACTION).length, 1);
      assertEquals(mails(calls).at(-1).subject, 'تنبيه: مفتاح توقيع الشهادات ناقص');
    });
  } finally { w.restore(); }
  const lost = [row(C.LOST_ACTION, 'certificate_issue', '2026-12-28T07:00:00Z', { screen: `#/leaders/participants/${PID}` }), row(C.LOST_ACTION, 'internal', '2026-12-28T06:00:00Z')];
  const w2 = world({ rows: lost });
  try {
    status = 500;
    await withFetch(() => status, async (calls) => {
      // لم تصل الرسالة المجموعة: لا علامة، ولا تُسجَّل هي نفسها مفقودة
      assertEquals(await core.missedAlerts(), { pending: 2, sent: 0 });
      assertEquals(w2.audits.map((a) => a.action), ['system.alert']);
      status = 200;
      assertEquals(await core.missedAlerts(), { pending: 0, sent: 2 });
      const mail = mails(calls).at(-1);
      assertEquals(mail.subject, 'تنبيه: تنبيهات لم تصلك في وقتها');
      assert(mail.html.includes('تعذر إصدار شهادة بعد قرار النجاح') && mail.html.includes(`#/leaders/participants/${PID}`) && mail.html.includes('2026-12-28 10:00'));
      assertEquals(w2.audits.at(-1).after, { until: '2026-12-28T07:00:00Z', count: 2 });
    });
    // بلا أي قناة مضبوطة لا محاولة
    Object.assign(CONFIG, { alertEmail: '', resendKey: '' });
    assertEquals(await core.missedAlerts(), { pending: null, sent: 0 });
  } finally { w2.restore(); Object.assign(CONFIG, saved); }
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
  assertEquals(cron({ finished: ago(4), cron: { ...base.cron, last_run: ago(5) } }).level, 'bad');
  // قائمة ما لم يصل في رد صحة المنصة
  const w = world({ rows: [row(C.LOST_ACTION, 'mail_failed', ago(1))] });
  try { assertEquals((await S.platformHealth()).undelivered.map((x: any) => [x.title, x.n, x.button]), [['تعذر إرسال البريد', 1, 'افتح صحة البريد']]); } finally { w.restore(); }
});
