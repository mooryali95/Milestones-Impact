// طلب انضمام الخبير مفتوح بلا حساب (server-sec-2، تدقيق 2026-11-11): كان كل طلب ببريد جديد يرسل رسالتين بلا تحقق بشري،
// فعشرون طلبًا آليًا تستنفد نصيب الإشعارات يومًا كاملًا. على قاعدة مزيفة وTurnstile وResend محاكيين: لا أثر بلا تحقق،
// والرد بلا تحقق واحد لمسجل وجديد، ولا رسالة إلى البريد المكتوب، وتنبيه المالك مرة في النافذة جماعيًا.
// ودورة طلب الرعاية وإلغائه محدودة بثلاثة في اليوم فلا تغرق المالك بالتنبيهات.
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
const { db, CONFIG, Fail } = await import('./core.ts');
const E = await import('./experts.ts');
const R = await import('./sponsor.ts');
// إشعار المالك يُطلق بلا انتظار (notify.ts ownerNoticeLater)، فالاختبار ينتظره قبل عدّ البريد
const { noticesIdle } = await import('./notify.ts');
const { resetNotifySettings } = await import('../_shared/notify-settings.ts');

type Row = Record<string, any>;

// جداول في الذاكرة بما تستعمله الشيفرة هنا: eq وgte وnot(in) وorder وlimit وmaybeSingle وsingle والعدّ، والإدراج والتحديث،
// والقيم الافتراضية للأعمدة كما في الترحيلات
const DEFAULTS: Record<string, Row> = { sponsor_requests: { kind: 'claim', status: 'pending' } };
// failUpdate: جدول يُرد تحديثه بخطأ (عمود لم يُرحَّل بعد)
function install(tables: Record<string, Row[]>, { failUpdate = '' } = {}) {
  let seq = 0;
  const from = (table: string) => {
    const filters: ((r: Row) => boolean)[] = [];
    const orders: string[] = [];
    let mode: 'select' | 'insert' | 'update' = 'select';
    let payload: any = null;
    let head = false, single = false, limit = Infinity;
    const run = () => {
      const rows = tables[table] ||= [];
      if (mode === 'insert') {
        const added = (Array.isArray(payload) ? payload : [payload]).map((x) => ({ id: `${table}-${String(++seq).padStart(4, '0')}`, created_at: new Date().toISOString(), ...DEFAULTS[table], ...x }));
        rows.push(...added);
        return { data: single ? added[0] : added, error: null };
      }
      let out = rows.filter((r) => filters.every((f) => f(r)));
      if (mode === 'update' && table === failUpdate) return { data: null, error: { code: '42703', message: 'column does not exist' } };
      if (mode === 'update') { for (const r of out) Object.assign(r, payload); return { data: out, error: null }; }
      if (head) return { data: null, count: out.length, error: null };
      for (const k of [...orders].reverse()) out = [...out].sort((a, b) => String(a[k]).localeCompare(String(b[k])));
      out = out.slice(0, limit);
      return { data: single ? out[0] ?? null : out, error: null };
    };
    const q: any = {
      select: (_c?: string, o?: any) => { if (o?.head) head = true; return q; },
      insert: (x: any) => { mode = 'insert'; payload = x; return q; },
      update: (x: any) => { mode = 'update'; payload = x; return q; },
      eq: (c: string, v: unknown) => { filters.push((r) => r[c] === v); return q; },
      in: (c: string, vs: unknown[]) => { filters.push((r) => vs.includes(r[c])); return q; },
      gte: (c: string, v: string) => { filters.push((r) => String(r[c]) >= v); return q; },
      not: (c: string, op: string, v: string) => { if (op === 'in') { const ks = v.replace(/[()]/g, '').split(','); filters.push((r) => !ks.includes(r[c])); } return q; },
      order: (c: string) => { orders.push(c); return q; },
      limit: (n: number) => { limit = n; return q; },
      maybeSingle: () => { single = true; return q; },
      single: () => { single = true; return q; },
      then: (ok: (x: unknown) => unknown, bad: (e: unknown) => unknown) => Promise.resolve(run()).then(ok, bad),
    };
    return q;
  };
  const real = { from: (db as any).from, schema: (db as any).schema };
  Object.assign(db as any, { from, schema: () => ({ from }) });
  return () => Object.assign(db as any, real);
}

const HUMAN = 'human-token-0123456789';
// Turnstile يقبل HUMAN وحده، وResend يسجّل كل رسالة (إلى من وبأي عنوان)
async function withServices<T>(fn: (mail: { to: string; subject: string }[], checks: string[]) => Promise<T>) {
  const real = globalThis.fetch;
  const mail: { to: string; subject: string }[] = [];
  const checks: string[] = [];
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    const u = String(url);
    if (u.includes('turnstile')) {
      const token = (init?.body as FormData).get('response');
      checks.push(String(token));
      return new Response(JSON.stringify({ success: token === HUMAN }));
    }
    if (u.includes('resend.com')) {
      const b = JSON.parse(String(init?.body));
      mail.push({ to: b.to[0], subject: b.subject });
      return new Response(JSON.stringify({ id: `re_${mail.length}` }));
    }
    return new Response('ok');
  }) as typeof fetch;
  try { return await fn(mail, checks); } finally { globalThis.fetch = real; }
}

const saved = { secret: CONFIG.turnstileSecret, site: CONFIG.turnstileSite, resend: CONFIG.resendKey, alert: CONFIG.alertEmail };
function configure() {
  Object.assign(CONFIG, { turnstileSecret: 'ts-secret', turnstileSite: 'ts-site', resendKey: 're_key', alertEmail: 'owner@example.com' });
  return () => Object.assign(CONFIG, { turnstileSecret: saved.secret, turnstileSite: saved.site, resendKey: saved.resend, alertEmail: saved.alert });
}

const form = (email: string, extra: Row = {}) => ({
  email, full_name: 'سارة الحربي', title: 'مستشارة محافظ', roles: ['advisor'], dimensions: ['leadership'],
  bio: 'خبرة خمسة عشر عامًا في قيادة محافظ المشاريع الحكومية وتحويلها إلى أثر قابل للقياس، وتدريب القادة في الجهات.', ...extra,
});

Deno.test('بلا تحقق بشري: لا ملف ولا رسالة، والرد نفسه لبريد مسجل وجديد', async () => {
  const unconfig = configure();
  const tables: Record<string, Row[]> = { experts: [{ id: 'old', email: 'known@example.com', source: 'application', created_at: '2026-01-01T00:00:00.000Z' }], audit_log: [], mail_events: [] };
  const restore = install(tables);
  try {
    await withServices(async (mail) => {
      for (const email of ['new@example.com', 'known@example.com']) {
        const e = await assertRejects(() => E.apply(form(email), { ip: '10.0.0.1' }), Fail);
        assertEquals([e.code, e.status, e.extra.site_key], ['captcha', 400, 'ts-site'], email);
      }
      const bad = await assertRejects(() => E.apply(form('new@example.com', { captcha: 'robot-token-0123456789' }), { ip: '10.0.0.1' }), Fail);
      assertEquals(bad.code, 'captcha');
      assertEquals(tables.experts.length, 1);
      assertEquals(tables.audit_log.length, 0);
      assertEquals(mail, []);
    });
  } finally { restore(); unconfig(); }
});

Deno.test('بعد التحقق: يُحفظ الطلب، ولا رسالة إلى البريد المكتوب، والمالك يُنبَّه مرة واحدة في النافذة جماعيًا', async () => {
  const unconfig = configure();
  const tables: Record<string, Row[]> = { experts: [], audit_log: [], mail_events: [], mail_queue: [] };
  const restore = install(tables);
  try {
    await withServices(async (mail, checks) => {
      // عشرون طلبًا من شبكات مختلفة، كما في محاكاة التدقيق: كانت أربعين رسالة تستنفد نصيب الإشعارات (40 من 80)
      for (let i = 0; i < 20; i++) {
        assertEquals(await E.apply(form(`x${i}@attacker.test`, { captcha: HUMAN }), { ip: `10.0.${i}.1` }), { success: true, received: true });
      }
      await noticesIdle();
      assertEquals(checks.length, 20);
      assertEquals(tables.experts.length, 20);
      assert(tables.experts.every((r) => r.status === 'applied' && r.source === 'application'));
      assertEquals(mail.filter((m) => m.to !== 'owner@example.com'), [], 'لا رسالة إلى عنوان لم تثبت ملكيته');
      assertEquals(mail, [{ to: 'owner@example.com', subject: 'طلب انضمام خبير: سارة الحربي' }]);
      assertEquals(tables.mail_events.map((r) => [r.kind, r.status]), [['bulk', 'sent']]);
      // بريد مسجل بعد التحقق: الرد نفسه، ولا ملف ثانٍ ولا رسالة
      assertEquals(await E.apply(form('x0@attacker.test', { captcha: HUMAN }), { ip: '10.9.9.9' }), { success: true, received: true });
      await noticesIdle();
      assertEquals(tables.experts.length, 20);
      assertEquals(mail.length, 1);
    });
  } finally { restore(); unconfig(); }
});

Deno.test('طلب جديد في نافذة لاحقة ينبّه المالك من جديد', async () => {
  const unconfig = configure();
  const before = new Date(Date.now() - E.APPLY_ALERT_HOURS * 36e5 - 1000).toISOString();
  const tables: Record<string, Row[]> = { experts: [{ id: 'prev', email: 'prev@example.com', source: 'application', created_at: before }], audit_log: [], mail_events: [] };
  const restore = install(tables);
  try {
    await withServices(async (mail) => {
      await E.apply(form('later@example.com', { captcha: HUMAN }), { ip: '10.1.1.1' });
      await noticesIdle();
      assertEquals(mail.map((m) => m.to), ['owner@example.com']);
    });
  } finally { restore(); unconfig(); }
});

Deno.test('بلا مفتاحي Turnstile: الطلب متوقف برسالة تخصه لا برسالة الدخول', async () => {
  const unconfig = configure();
  Object.assign(CONFIG, { turnstileSecret: '' });
  const tables: Record<string, Row[]> = { experts: [], audit_log: [], mail_events: [] };
  const restore = install(tables);
  try {
    await withServices(async (mail) => {
      const e = await assertRejects(() => E.apply(form('new@example.com', { captcha: HUMAN }), { ip: '10.0.0.1' }), Fail);
      assertEquals([e.code, e.status, e.message], ['captcha_unconfigured', 503, 'استقبال طلبات الانضمام متوقف مؤقتًا، حاول بعد قليل']);
      assertEquals(tables.experts.length, 0);
      assertEquals(mail, []);
    });
  } finally { restore(); unconfig(); }
});

Deno.test('دورة طلب الرعاية وإلغائه: ثلاثة طلبات في اليوم، والرابع يُرفض بلا تنبيه', async () => {
  const unconfig = configure();
  const tables: Record<string, Row[]> = { sponsor_requests: [], audit_log: [], mail_events: [] };
  const restore = install(tables);
  const p = { id: 'p1', full_name: 'عمر', email: 'omar@example.com', organization_id: null };
  try {
    await withServices(async (mail) => {
      for (let i = 0; i < R.SPONSOR_REQUESTS_PER_DAY; i++) {
        assertEquals((await R.request(p, { typed_name: `جهة ${i}` })).success, true);
        await R.cancel(p);
      }
      // طلب مقاعد فتحه الخادم لا يُحتسب على المشارك
      tables.sponsor_requests.push({ id: 'seat', participant_id: 'p1', kind: 'seats', status: 'approved', created_at: new Date().toISOString() });
      const e = await assertRejects(() => R.request(p, { typed_name: 'جهة رابعة' }), Fail);
      assertEquals([e.code, e.status], ['rate', 429]);
      await new Promise((r) => setTimeout(r, 20));   // تنبيه الطلب يُرسل بلا انتظار
      assertEquals(mail.length, R.SPONSOR_REQUESTS_PER_DAY);
      assertEquals(tables.sponsor_requests.filter((r) => r.kind === 'claim').length, R.SPONSOR_REQUESTS_PER_DAY);
    });
  } finally { restore(); unconfig(); }
});

// «انضم كخبير محتوى» (تصور أجزاء الكتاب وخبير المحتوى، المرحلة 3): مسار track: 'content' في الطلب العام نفسه، بلا أدوار،
// واللجنة في committees، والإطار شرط للجنة المحتوى، وحقول الرحلة تُرفض. الحد والتحقق البشري كما هما
const contentForm = (email: string, extra: Row = {}) => ({
  track: 'content', email, full_name: 'هند المراجعة', title: 'مصممة تعلم', committees: ['content'], dimensions: ['impact'],
  bio: 'خبرة اثني عشر عامًا في تأليف المحتوى المهني وتصميم برامج التعلم للقادة، وتحكيم الأطر المعرفية في الجهات الحكومية.', captcha: HUMAN, ...extra,
});
Deno.test('مسار المحتوى: يُحفظ بلا أدوار وباللجنة والإطار، ويُنبَّه المالك بـ«طلب عضوية لجنة»، ولا يفتح الكتاب قبل الاعتماد', async () => {
  const unconfig = configure();
  const tables: Record<string, Row[]> = { experts: [], audit_log: [], mail_events: [], mail_queue: [] };
  const restore = install(tables);
  try {
    await withServices(async (mail) => {
      assertEquals(await E.apply(contentForm('hind@example.sa'), { ip: '10.2.0.1' }), { success: true, received: true });
      const row = tables.experts[0];
      assertEquals([row.status, row.source, row.roles, row.committees, row.dimensions], ['applied', 'application', [], ['content'], ['impact']]);
      assertEquals([row.levels, row.sectors, row.weekly_hours], [[], [], null]);
      await noticesIdle();
      assertEquals(mail.map((m) => [m.to, m.subject]), [['owner@example.com', 'طلب عضوية لجنة: هند المراجعة']]);
      assertEquals(tables.audit_log[0].after, { track: 'content', committees: ['content'], dimensions: ['impact'] });
      const { bookAccess } = await import('./master-book.js');
      assertEquals(bookAccess(row), false);
      // لجنة القياس بلا إطار تمر، والرابط غير LinkedIn سطر في آخر النبذة، وLinkedIn في خانته
      await E.apply(contentForm('m@example.sa', { committees: ['measurement'], dimensions: [], work_url: 'example.com/cv' }), { ip: '10.2.0.2' });
      const m = tables.experts[1];
      assertEquals([m.committees, m.dimensions, m.linkedin_url], [['measurement'], [], null]);
      assert(m.bio.endsWith('رابط الأعمال أو السيرة: https://example.com/cv'));
      await E.apply(contentForm('l@example.sa', { work_url: 'https://www.linkedin.com/in/hind' }), { ip: '10.2.0.3' });
      assertEquals(tables.experts[2].linkedin_url, 'https://www.linkedin.com/in/hind');
      assert(!tables.experts[2].bio.includes('linkedin'));
    });
  } finally { restore(); unconfig(); }
});

Deno.test('مسار المحتوى: إن فشل حفظ اللجنة يبقى الطلب محفوظًا، ويُسجَّل الفشل، ولا يذكر بريد المالك لجنة لم تُحفظ', async () => {
  const unconfig = configure();
  const tables: Record<string, Row[]> = { experts: [], audit_log: [], mail_events: [], mail_queue: [] };
  const restore = install(tables, { failUpdate: 'experts' });
  try {
    await withServices(async (mail) => {
      assertEquals(await E.apply(contentForm('hind@example.sa'), { ip: '10.2.1.1' }), { success: true, received: true });
      assertEquals([tables.experts.length, tables.experts[0].committees], [1, undefined]);
      assertEquals(tables.audit_log[0].after, { track: 'content', committees: ['content'], dimensions: ['impact'], committees_saved: false });
      await noticesIdle();
      assertEquals(mail.map((m) => m.subject), ['طلب انضمام خبير: هند المراجعة']);
    });
  } finally { restore(); unconfig(); }
});

Deno.test('مسار المحتوى: الإطار شرط للجنة المحتوى، واللجنة شرط، وحقول الرحلة تُرفض، قبل أي تحقق أو أثر', async () => {
  const unconfig = configure();
  const tables: Record<string, Row[]> = { experts: [], audit_log: [], mail_events: [] };
  const restore = install(tables);
  try {
    await withServices(async (mail, checks) => {
      const why = async (extra: Row) => ((await assertRejects(() => E.apply(contentForm('x@example.sa', extra), { ip: '10.3.0.1' }), Fail)) as any).message;
      assertEquals(await why({ dimensions: [] }), 'اختر الإطار الذي تراجعه في لجنة المحتوى');
      assertEquals(await why({ committees: [] }), 'اختر اللجنة التي تطلب عضويتها');
      for (const extra of [{ roles: ['coach'] }, { levels: ['advanced'] }, { weekly_hours: 5 }, { sectors: 'طاقة' }]) {
        assertEquals(await why(extra), 'طلب عضوية اللجنة لا يسأل عن الأدوار ولا المستويات ولا الساعات ولا القطاعات', JSON.stringify(extra));
      }
      assertEquals(await why({ work_url: 'javascript:alert(1)' }), 'رابط أعمالك أو سيرتك غير صحيح، انسخه كاملًا مثل https://…');
      assertEquals(await why({ bio: 'قصيرة' }), 'عرّف بخبرتك في المحتوى في 80 حرفًا على الأقل');
      assertEquals(await why({ track: 'other' }), 'مسار الطلب غير معروف');
      // مسار الرحلة بلا أدوار يبقى مرفوضًا كما كان، ولو أرسل لجنة
      await assertRejects(() => E.apply(form('y@example.sa', { roles: [], committees: ['content'], captcha: HUMAN }), { ip: '10.3.0.2' }), Fail, 'اختر دورًا واحدًا على الأقل');
      assertEquals([tables.experts.length, tables.audit_log.length, mail.length, checks.length], [0, 0, 0, 0]);
    });
  } finally { restore(); unconfig(); }
});

Deno.test('مسار المحتوى: الحد والتحقق البشري وفحص الجوال كما في مسار الرحلة', async () => {
  const unconfig = configure();
  const recent = new Date().toISOString();
  const tables: Record<string, Row[]> = { experts: Array.from({ length: 5 }, (_, i) => ({ id: `r${i}`, email: `r${i}@x.sa`, applied_ip: '10.4.0.1', created_at: recent })), audit_log: [], mail_events: [] };
  const restore = install(tables);
  try {
    await withServices(async () => {
      assertEquals(((await assertRejects(() => E.apply(contentForm('z@example.sa'), { ip: '10.4.0.1' }), Fail)) as any).code, 'rate');
      assertEquals(((await assertRejects(() => E.apply(contentForm('z@example.sa', { captcha: undefined }), { ip: '10.4.0.9' }), Fail)) as any).code, 'captcha');
      await assertRejects(() => E.apply(contentForm('z@example.sa', { phone: 'abc' }), { ip: '10.4.0.9' }), Fail, 'رقم الجوال غير صحيح');
      assertEquals(tables.experts.length, 5);
    });
  } finally { restore(); unconfig(); }
});

// server-sec-3: المسمى يكتبه صاحب الملف، فلا يدخل بريد المالك وسمًا (رابط تصيّد أو صورة تتبع من مرسل المنصة)
Deno.test('ملف الخبير المدعو: المسمى يصل المالك نصًا مرمّزًا لا رابطًا', async () => {
  const unconfig = configure();
  // «خبير استكمل ملفه» معلوماتي يدخل الملخص اليومي بلا بريد في «متوازن»، فالاختبار يفتح صف البريد في المركز ليرى متنه
  const tables: Record<string, Row[]> = { experts: [{ id: 'ex1', email: 'invited@example.com', status: 'invited', source: 'admin' }], audit_log: [], mail_events: [],
    app_settings: [{ key: 'notifications', value: { preset: 'balanced', rows: { expert_profile_done: { email: true, digest: true } } } }] };
  const restore = install(tables);
  resetNotifySettings();
  const real = globalThis.fetch;
  const sent: { to: string; html: string }[] = [];
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    if (String(url).includes('resend.com')) {
      const b = JSON.parse(String(init?.body));
      sent.push({ to: b.to[0], html: b.html });
      return new Response(JSON.stringify({ id: 're_1' }));
    }
    return new Response('ok');
  }) as typeof fetch;
  try {
    const title = '<a href="https://evil.example/login">راجع الطلب من هنا</a><img src="https://evil.example/t.gif">';
    await E.portalProfileSave(tables.experts[0], form('invited@example.com', { title }));
    await noticesIdle();   // تنبيه المالك يُرسل بلا انتظار
    assertEquals(sent.map((m) => m.to), ['owner@example.com']);
    const html = sent[0].html;
    assert(!html.includes('<a href="https://evil') && !html.includes('<img src="https://evil'), 'لا وسم من المسمى في البريد');
    assert(html.includes('&lt;a href=&quot;https://evil.example/login&quot;&gt;'), 'المسمى يظهر نصًا مرمّزًا');
  } finally { globalThis.fetch = real; restore(); unconfig(); resetNotifySettings(); }
});

// p-capstone-4: طلب الاستشارة الذي انتهى «لا خبير مطابق» كان يختفي من «طلباتك» بلا كلمة. يبقى ظاهرًا أسبوعين
// بسببه وما يحدث بعده، ولا يحجز الدور، وما سبقه طلب قائم للدور نفسه لا يظهر
Deno.test('طلبات المشارك: المنتهي بلا خدمة يبقى ظاهرًا بسببه ولا يحجز الدور', async () => {
  const ago = (d: number) => new Date(Date.now() - d * 864e5).toISOString();
  const req = (id: string, role: string, status: string, days: number) => ({ id, participant_id: 'p1', role, status, dimension: null, note: null, expires_at: null, created_at: ago(days + 1), updated_at: ago(days) });
  const tables: Record<string, Row[]> = { expert_requests: [
    req('r-unmatched', 'coach', 'unmatched', 3),
    req('r-cancelled', 'advisor', 'cancelled', 5),
    req('r-old', 'specialist', 'unmatched', E.ENDED_VISIBLE_DAYS + 2),
    req('r-live', 'mentor', 'offered', 1),
    req('r-superseded', 'mentor', 'unmatched', 2),
    { ...req('r-other', 'coach', 'unmatched', 1), participant_id: 'p2' },
  ] };
  const restore = install(tables);
  try {
    // الدور المطلوب له طلب قائم، فلا ترشيح ولا قراءة للخبراء
    const r: any = await E.mySuggestions({ id: 'p1' }, { role: 'mentor' });
    assertEquals(r.requests.map((x: any) => x.id), ['r-live']);
    assertEquals(r.recent.map((x: any) => x.id).sort(), ['r-cancelled', 'r-unmatched']);
    const u = r.recent.find((x: any) => x.id === 'r-unmatched');
    // ما يراه المشارك محايد (قرار المالك 2026-11-30): لا «لا خبير مطابق»
    assertEquals([u.status_ar, u.role_ar], ['لدى فريق البرنامج', 'موجّه']);
    assert(u.hint.includes('يتولاه فريق البرنامج'));
    assert(!/لا خبير|لم يقبله أحد/.test(u.hint));
    assert(r.requests[0].hint.includes('عُرض على خبير ليقبل'));
  } finally { restore(); }
});

// p-capstone-8: عنوان بطاقة التقييم «كيف كانت {what} مع {الخبير}؟»؛ الدور اسم شخص («موجّه») فلا يستقيم بعد «كانت»
Deno.test('تقييم الخبير: الخدمة المكتملة تُسمّى «خدمة «الدور»» لا الدور وحده', async () => {
  const now = new Date().toISOString();
  const tables: Record<string, Row[]> = {
    coaching_sessions: [{ id: 's1', participant_id: 'p1', status: 'attended', expert_id: 'e1', starts_at: now }],
    expert_requests: [{ id: 'q1', participant_id: 'p1', role: 'coach', status: 'completed', expert_id: 'e1', updated_at: now }],
    expert_ratings: [],
  };
  const restore = install(tables);
  try {
    const r: any = await E.pendingRatings({ id: 'p1' });
    assertEquals(r.items.map((x: any) => x.what).sort(), ['جلسة توجيه', 'خدمة «موجّه»'].sort());
  } finally { restore(); }
});
