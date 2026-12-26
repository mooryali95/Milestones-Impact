// مركز البريد: الحصة، وتشخيص عنوان، وصندوق «لم يُرسل»، ورابط الدخول اليدوي للمدير الأعلى. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';

const BASE = 'http://localhost:4303/';
const series = Array.from({ length: 14 }, (_, i) => ({ day: `2026-11-${String(i + 1).padStart(2, '0')}`, sent: i, blocked: i === 13 ? 2 : 0, failed: 0 }));
const HOOK = { hook: false, secret: 'LEADERS_RESEND_WEBHOOK_SECRET', url: 'https://p.supabase.co/functions/v1/leaders-hooks?p=resend', events: ['email.delivered', 'email.bounced', 'email.complained', 'email.suppressed', 'email.delivery_delayed', 'email.failed'], last_at: null };
const center = (over = {}) => ({
  success: true, counter_ok: true, budget: { cap: 80, sent: 46, remaining: 34, pct: 58, codes: 6, nonCode: 40, nonCodeLimit: 40, nonCodeLeft: 0, state: 'share' },
  budget_ar: 'حصة الإشعارات انتهت: رموز الدخول وحدها تخرج، والإشعارات تنتظر في الصندوق', next_free_at: null,
  by_kind: { code: 6, notify: 40 }, by_source: { 'leaders-api': 46 }, blocked_24h: 2, failed_24h: 0, series,
  queue: [{ id: 'q1', created_at: '2026-11-14T08:00:00Z', kind: 'notify', to_email: 's@x.com', subject: 'موعد جلستك غدًا', attempts: 0, state: 'waiting', eta: '2099-12-20T05:17:00Z', eta_expires: false }],
  lost: [{ id: 9, at: '2026-11-14T08:00:00Z', kind: 'notify', source: 'leaders-api', status: 'blocked', subject: 'موعد جلستك غدًا', to_domain: 'x.com' }],
  provider: { readable: true, reason: null, domains: [{ name: 'sunkvalue.com', status: 'verified', sender: true }], quota: {}, usage: null },
  delivery: HOOK, retention_days: 180, traceable: true, alert_channel: false, ...over,
});
const trace = {
  success: true, email: 's@x.com', traceable: true, delivery_readable: true,
  account: { participant: { id: 'p1', full_name: 'سارة الأحمد', status: 'enrolled', phone: '0501234567', last_login_at: null }, expert: null, coordinator: null },
  events: [{ id: 1, created_at: '2026-11-14T09:00:00Z', kind: 'code', source: 'leaders-api', status: 'sent', resend_id: 're_1', subject: 'رمز الدخول إلى رحلتك', delivery: { event: 'bounced', label: 'ارتدّ: العنوان لا يستقبل', tone: 'bad' } }],
  waiting: [], diagnosis: { tone: 'bad', title: 'الرسالة ارتدّت: عنوانه لا يستقبل منا', advice: 'اطلب منه بريدًا آخر، أو أنشئ له رابط دخول وأرسله بواتساب.' },
};

// ops: رد صحة البريد. «البريد يعمل» لا يُقال إلا بحكم مقروء، والافتراضي رد بلا حقائق
async function setup(page, role = 'super_admin', over = {}, view = '', ops = { success: true }) {
  const calls = [];
  await page.route(/functions\/v1\/admin-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    const replies = { 'security-status': { success: true, passkeys: [], passkey_only: false, method: 'passkey' }, 'sessions-list': { success: true, sessions: [] } };
    await route.fulfill({ json: replies[b.action] ?? { success: true, contacts: [] } });
  });
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const replies = {
      'admin.mail-center': center(over), 'admin.ops-health': ops, 'admin.mail-trace': trace,
      'admin.mail-queue-body': { success: true, id: 'q1', to: 's@x.com', subject: 'موعد جلستك غدًا', html: '<p>جلستك غدًا 10:00</p>', text: 'جلستك غدًا 10:00', mailto: 'mailto:s%40x.com?subject=x&body=y' },
      'admin.mail-queue-send': { success: true }, 'admin.mail-queue-cancel': { success: true },
      'admin.mail-login-link': { success: true, url: 'https://leaders.example/verify?e=s%40x.com&t=abc', minutes: 15, full_name: 'سارة الأحمد' },
    };
    await route.fulfill({ json: replies[b.action] ?? { success: true } });
  });
  await page.goto(BASE);
  await page.evaluate((r) => {
    sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x.com', role_id: r }, ts: Date.now() }));
    localStorage.clear();
  }, role);
  await page.goto(`${BASE}#/leaders/mailcenter${view}`);
  await page.reload();
  return calls;
}

test('الحصة: المتبقي والحالة والمؤشرات وحالة المزوّد', async ({ page }) => {
  await setup(page, 'super_admin', {}, '', { success: true, at: new Date().toISOString(), mail: { key: true, cap: 80, sent: 46, codes: { sent: 6, failed: 0, blocked: 0 }, queue: { waiting: 1, oldest_minutes: 5 } }, slack: { configured: true, missing: [], readable: true }, alerts: { email: true, webhook: false } });
  const head = page.locator('.stg');
  await expect(head.getByRole('heading', { level: 2 })).toHaveText('البريد يعمل، وبقيت 34 رسالة لرموز الدخول');
  await expect(head).toContainText('حصة الإشعارات انتهت');
  await expect(head).toContainText('رسالة تنتظر دورها');
  await expect(page.getByRole('img', { name: 'البريد في آخر 14 يومًا، واليوم أُرسل 46 من 80' })).toBeVisible();
  await expect(page.getByText('sunkvalue.com', { exact: true })).toBeVisible();
  await expect(page.getByText(/اضبط بوت سلاك .* أو رابطًا في LEADERS_ALERT_WEBHOOK/)).toBeVisible();
});

test('لماذا لم يصل البريد: الحكم، وسجل العنوان، ورابط دخول يدوي بعد تأكيد', async ({ page }) => {
  const calls = await setup(page);
  await page.getByLabel('بريد من لم تصله').fill('S@x.com');
  await page.getByRole('button', { name: 'ابحث', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'الرسالة ارتدّت' })).toBeVisible();
  await expect(page.getByText('ارتدّ: العنوان لا يستقبل')).toBeVisible();
  expect(calls.find((c) => c.action === 'admin.mail-trace').email).toBe('S@x.com');
  await page.getByRole('button', { name: 'أنشئ رابط دخول' }).click();
  expect(calls.some((c) => c.action === 'admin.mail-login-link')).toBe(false);
  await page.getByRole('alertdialog').getByRole('button', { name: 'أنشئ الرابط' }).click();
  await expect(page.getByText('رابط الدخول جاهز')).toBeVisible();
  await expect(page.getByRole('link', { name: 'أرسله بواتساب' })).toHaveAttribute('href', /^https:\/\/wa\.me\/966501234567\?text=/);
  expect(calls.find((c) => c.action === 'admin.mail-login-link')).toMatchObject({ participant_id: 'p1' });
});

test('صندوق «لم يُرسل»: النص، وأرسل الآن بعد تأكيد، وأرسلتها بنفسي', async ({ page }) => {
  const calls = await setup(page, 'super_admin', {}, '/lost');
  await page.getByRole('button', { name: 'النص', exact: true }).click();
  await expect(page.getByRole('link', { name: 'افتحها في بريدي' })).toHaveAttribute('href', /^mailto:/);
  await expect(page.locator('iframe.ml-frame')).toHaveAttribute('sandbox', '');
  await page.getByRole('button', { name: 'أرسل الآن' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'أرسل الآن' }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.mail-queue-send')).toMatchObject({ id: 'q1' });
  await page.getByRole('button', { name: 'أرسلتها بنفسي' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'أغلقها' }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.mail-queue-cancel')).toMatchObject({ id: 'q1', manual: true });
});

test('المدير غير الأعلى لا يرى زر رابط الدخول، والقارئ بلا أفعال', async ({ page }) => {
  await setup(page, 'admin');
  await page.getByLabel('بريد من لم تصله').fill('s@x.com');
  await page.getByRole('button', { name: 'ابحث', exact: true }).click();
  await expect(page.getByRole('button', { name: 'افتح ملفه' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'أنشئ رابط دخول' })).toHaveCount(0);
  await setup(page, 'viewer');
  await expect(page.locator('.stg h2')).toContainText('34');
  await expect(page.getByLabel('بريد من لم تصله')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'النص', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'أرسل الآن' })).toHaveCount(0);
});

test('صندوق «لم يُرسل»: موعد الإرسال المتوقع لكل منتظر، والممسَك، والمؤرخ الذي يُترك، وبلا قاعدة اليومين', async ({ page }) => {
  await setup(page, 'super_admin', { queue: [
      { id: 'q1', created_at: '2026-11-16T05:27:00Z', kind: 'notify', to_email: 's@x.com', subject: 'اعتُمد مستواك في برنامج القادة', attempts: 0, state: 'waiting', eta: '2099-12-20T05:17:00Z', eta_expires: false },
      { id: 'q2', created_at: '2026-11-16T05:00:00Z', kind: 'bulk', to_email: 'r@x.com', subject: 'طلب تقدير من سارة', attempts: 0, state: 'waiting', held: true },
      { id: 'q3', created_at: '2026-11-16T04:00:00Z', kind: 'bulk', to_email: 'h@x.com', subject: 'جلستك التدريبية بعد ساعة', attempts: 0, state: 'waiting', eta: '2099-12-20T05:17:00Z', eta_expires: true },
      { id: 'q4', created_at: '2026-11-12T04:00:00Z', kind: 'bulk', to_email: 'o@x.com', subject: 'جلستك التدريبية غدًا', attempts: 0, state: 'stale' },
    ] }, '/lost');
  const row = (t) => page.locator('li[data-queue]', { hasText: t }).locator('[data-eta]');
  await expect(row('اعتُمد مستواك')).toHaveText('يُتوقع إرساله 2099-12-20 نحو 08:17');
  await expect(row('طلب تقدير')).toContainText('ممسَك');
  await expect(row('بعد ساعة')).toContainText('يُترك: يمضي موعده');
  await expect(row('جلستك التدريبية غدًا')).toHaveText('فات أوانه');
  const box = page.locator('[data-section="waiting"]');
  await expect(box).toContainText('ينتظر هنا حتى يُرسل');
  await expect(box).not.toContainText('يومين');
});

// من ملف المشارك (تحليل الإدارة 2026-12-23): الرابط يحمل المعرّف لا البريد، والبحث يجري فور الفتح وهو أول الصفحة
test('«لم يصله بريد؟» من ملف المشارك: يفتح مركز البريد والحكم حاضر، ولا بريد في العنوان', async ({ page }) => {
  const calls = await setup(page);
  await page.goto(`${BASE}#/leaders/overview`);
  await page.goto(`${BASE}#/leaders/mailcenter?who=p1`);
  await expect(page.locator('.ml-verdict')).toContainText('الرسالة ارتدّت');
  await expect.poll(() => calls.find((c) => c.action === 'admin.mail-trace')).toMatchObject({ participant_id: 'p1' });
  await expect(page).not.toHaveURL(/@/);
  await expect(page.getByLabel('بريد من لم تصله')).toHaveValue('s@x.com');
  // البحث أول الورقة، قبل تفصيل اليوم
  await expect(page.locator('.ml-trace ~ .ml-today')).toBeVisible();
});

test('العناوين المرتدة: من صاحبها وما جرى، و«أعد المحاولة» بعد تأكيد، والمراقب يرى النطاق بلا فعل', async ({ page }) => {
  const items = [
    { id: 41, at: '2026-12-24T08:00:00Z', delivery: 'bounced', subject: 'خطوتك التالية', to_domain: 'x.com', who: { kind: 'participant', id: 'p1', name: 'سارة الأحمد', email: 's@x.com' } },
    { id: 42, at: '2026-12-24T07:00:00Z', delivery: 'complained', subject: null, to_domain: 'y.com', who: null }];
  const calls = await setup(page, 'super_admin', { bounced: { ready: true, items } }, '/lost');
  const box = page.locator('[data-section="bounced"]');
  await expect(box.locator('[data-bounced]')).toHaveCount(2);
  await expect(box.locator('[data-bounced="41"]')).toContainText('ارتدّ: العنوان لا يستقبل');
  await expect(box.locator('[data-bounced="42"]')).toContainText('y.com');
  if (process.env.SHOT) await box.screenshot({ path: `${process.env.SHOT}/bounced.png` });
  await box.locator('[data-bounced="41"]').getByRole('button', { name: 'أعد المحاولة' }).click();
  await expect(page.getByText('إعادة البريد إلى سارة الأحمد؟')).toBeVisible();
  expect(calls.some((c) => c.action === 'admin.mail-bounce-retry')).toBe(false);
  await page.getByRole('button', { name: /تأكيد|نعم|متابعة/ }).first().click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.mail-bounce-retry')?.id).toBe(41);
});

test('العناوين المرتدة: لا عنوان، وقبل الترحيل، ومفتاح لا يقرأ التسليم', async ({ page }) => {
  await setup(page, 'super_admin', { bounced: { ready: true, items: [] } }, '/lost');
  await expect(page.locator('[data-section="bounced"]')).toContainText('لا عنوان مرتد');
  await setup(page, 'super_admin', { bounced: { ready: false, items: [] } }, '/lost');
  await expect(page.locator('[data-section="bounced"]')).toContainText('بعد تطبيق ترحيل');
  await setup(page, 'super_admin', { bounced: { ready: true, items: [] }, provider: { readable: false, reason: 'للإرسال وحده', domains: [], quota: {}, usage: null } }, '/lost');
  const box = page.locator('[data-section="bounced"]');
  await expect(box).toContainText('لم تُفعَّل');
  await box.getByText('كيف تُفعَّل؟').click();
  await expect(box.getByText('LEADERS_RESEND_WEBHOOK_SECRET')).toBeVisible();
  await expect(box.getByText('https://p.supabase.co/functions/v1/leaders-hooks?p=resend')).toBeVisible();
  if (process.env.SHOT) await box.screenshot({ path: `${process.env.SHOT}/hook-off.png` });
  // بعد تفعيل الإشعار الفوري، والمفتاح للإرسال وحده
  await setup(page, 'super_admin', { bounced: { ready: true, items: [] }, provider: { readable: false, reason: 'للإرسال وحده', domains: [], quota: {}, usage: null }, delivery: { ...HOOK, hook: true, last_at: '2026-12-24T09:00:00Z' } }, '/lost');
  await expect(box).toContainText('لا عنوان مرتد');
  await expect(box).toContainText('آخر حالة وصلت');
});

// المشهد يقول ما يحتاج إصلاحًا: المرتد وما تعذّر إرساله، وزره الذهبي يفتح «لم تصل»، ولا يُعد المنتظر دوره منه
test('لم تصل: العدد في المشهد وتبويبه، وأسبابها في الحالة، والزر يفتحها', async ({ page }) => {
  const who = { kind: 'participant', id: 'p1', name: 'سارة الأحمد', email: 's@x.com' };
  await setup(page, 'super_admin', {
    bounced: { ready: true, items: [{ id: 41, at: '2026-12-24T08:00:00Z', delivery: 'bounced', subject: 'خطوتك التالية', to_domain: 'x.com', who }] },
    queue: [{ id: 'q1', created_at: '2026-11-14T08:00:00Z', kind: 'notify', to_email: 't@x.com', subject: 'تذكير بالقياس', attempts: 3, state: 'gave_up' },
      { id: 'q2', created_at: '2026-11-14T08:00:00Z', kind: 'notify', to_email: 'z@x.com', subject: 'موعد جلستك', attempts: 0, state: 'waiting', eta: '2099-12-20T05:17:00Z' }],
  });
  await expect(page.locator('.stg')).toContainText('رسالتان لم تصلا، ورسالة تنتظر دورها');
  const three = page.getByRole('region', { name: 'ما لم يصل' });
  await expect(three.getByRole('heading', { name: 'تعذّر الإرسال بعد 3 محاولات' })).toBeVisible();
  await expect(three.getByRole('listitem')).toHaveCount(2);
  await page.getByRole('button', { name: 'أصلح الاثنتين' }).click();
  await expect(page).toHaveURL(/#\/leaders\/mailcenter\/lost$/);
  await expect(page.getByRole('tab', { name: /^لم تصل/ })).toContainText('2');
  await expect(page.getByRole('button', { name: 'أصلح الاثنتين' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'تعذّر إرسالها' })).toBeVisible();
});
