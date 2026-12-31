// «أرسل تنبيهًا» في مركز البريد: لا إرسال بلا معاينة، والتعديل يلغيها، والسجل يظهر بعد الإرسال، بخادم وهمي
import { test, expect } from '@playwright/test';
const BASE = 'http://localhost:4303/';
const P = (n) => `00000000-0000-4000-8000-00000000000${n}`;
const ITEM = { id: P(9), sent_by: 'a@x.com', audience_kind: 'people', channel: 'both', title: 'تغيّر الموعد', body: 'الورشة يوم الثلاثاء', recipients: 1, who: 'سارة الأحمد', created_at: '2026-12-24T08:00:00Z', finished_at: '2026-12-24T08:00:05Z', delivery: { delivered: 1 }, tally: { sent: 1, queued: 0, platform: 0, muted: 0, failed: 0, pending: 0 } };

async function setup(page, { size, role = 'super_admin' } = {}) {
  const calls = [];
  let sent = false;
  if (size) await page.setViewportSize(size);
  await page.route(/functions\/v1\/admin-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    const replies = { 'security-status': { success: true, passkeys: [], passkey_only: false, method: 'passkey' }, 'sessions-list': { success: true, sessions: [] } };
    await route.fulfill({ json: replies[b.action] ?? { success: true, contacts: [] } });
  });
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    if (b.action === 'admin.broadcast-send') sent = true;
    const replies = {
      'admin.broadcast-options': { success: true, cohorts: [{ id: P(5), name: 'الدفعة الأولى' }], groups: [{ id: P(6), name: 'أ', cohort: 'الدفعة الأولى' }], orgs: [], people: [{ id: P(1), name: 'سارة الأحمد', org: 'جهة الأثر' }, { id: P(2), name: 'خالد العمر', org: null }] },
      'admin.broadcast-preview': { success: true, count: 1, label: null, names: ['سارة الأحمد'], skipped: [{ name: 'منى', why: 'موقوف أو منسحب' }], muted: 0, mails: 1, later: 1, html: '<p dir="rtl">الورشة يوم الثلاثاء</p>' },
      'admin.broadcast-send': { success: true, id: P(9), count: 1 },
      'admin.broadcast-log': { success: true, ready: true, items: sent ? [b.id ? { ...ITEM, people: [{ name: 'سارة الأحمد', result: 'sent', delivery: ['وصل إلى خادم المستلم', 'ok'] }] } : ITEM] : [] },
    };
    await route.fulfill({ json: replies[b.action] ?? { success: true } });
  });
  await page.goto(BASE);
  await page.evaluate((r) => {
    sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x.com', role_id: r }, ts: Date.now() }));
    localStorage.clear();
  }, role);
  await page.goto(`${BASE}#/leaders/mailcenter/send`);
  await page.reload();
  return calls;
}

test('من الاختيار إلى السجل: معاينة لازمة، وتعديل يلغيها، وإرسال بالعدد الذي عُرض', async ({ page }) => {
  const calls = await setup(page);
  const look = page.getByRole('button', { name: 'عاين قبل الإرسال' });
  await look.click();
  await expect(page.locator('.bc-form [role="alert"]')).toHaveText('اختر شخصًا واحدًا على الأقل');
  await page.getByLabel('ابحث بالاسم أو الجهة').fill('ساره');
  await page.getByRole('button', { name: /سارة الأحمد/ }).click();
  await page.getByLabel('العنوان').fill('تغيّر الموعد');
  await page.locator('.bc-form textarea').fill('الورشة يوم الثلاثاء');
  await look.click();
  const pv = page.getByTestId('bc-preview');
  await expect(pv).toContainText('يصل إلى 1');
  await expect(pv).toContainText('منى');
  await expect(pv).toContainText('1 من 1 رسالة تنتظر');
  await expect(page.frameLocator('.bc-frame').getByText('الورشة يوم الثلاثاء')).toBeVisible();
  await page.getByLabel('العنوان').fill('تغيّر موعد الورشة');
  await expect(pv).toHaveCount(0);
  await look.click();
  await pv.getByRole('button', { name: 'أرسل إلى 1' }).click();
  await expect(page.locator('.bc-row')).toContainText('سارة الأحمد');
  const s = calls.find((c) => c.action === 'admin.broadcast-send');
  expect([s.audience.ids, s.expect, s.title, s.channel, s.target]).toEqual([[P(1)], 1, 'تغيّر موعد الورشة', 'both', 'home']);
  expect(s.request_id).toMatch(/^[0-9a-f-]{36}$/);
  await page.locator('.bc-row summary').click();
  await expect(page.locator('.bc-row .bc-skip')).toContainText('خرج بريده، وصل إلى خادم المستلم');
  await expect(page.locator('.bc-row [data-delivery="delivered"]')).toHaveText('وصل إلى خادم المستلم 1');
  await expect(page.getByLabel('العنوان')).toHaveValue('');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/bc-log.png`, fullPage: true });
});

test('على 390: النموذج والمعاينة بلا تمرير أفقي، والدفعة تُختار من قائمة', async ({ page }) => {
  await setup(page, { size: { width: 390, height: 844 } });
  await page.getByRole('radio', { name: 'دفعة' }).check();
  await page.getByLabel('اختر دفعة').selectOption({ label: 'الدفعة الأولى' });
  await page.getByLabel('العنوان').fill('تغيّر الموعد');
  await page.locator('.bc-form textarea').fill('الورشة يوم الثلاثاء');
  await page.getByRole('button', { name: 'عاين قبل الإرسال' }).click();
  await expect(page.getByTestId('bc-preview')).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/bc-390.png`, fullPage: true });
});

test('المراقب يرى السجل ولا يرى نموذج الإرسال', async ({ page }) => {
  const calls = await setup(page, { role: 'viewer' });
  await expect(page.getByRole('heading', { name: 'ما أُرسل' })).toBeVisible();
  await expect(page.locator('.bc-form')).toHaveCount(0);
  expect(calls.some((c) => c.action === 'admin.broadcast-options')).toBe(false);
});

test('من صفحة الدفعة على الهاتف: المستلمون محددون، والعودة إلى الصفحة نفسها، ومن لم يقرأ يُراسَل بمعاينة', async ({ page }) => {
  const calls = await setup(page, { size: { width: 390, height: 844 } });
  const OLD = { ...ITEM, id: P(8), title: 'اقرؤوا الفصل الثالث', who: 'سفراء', reached: 24, read: 15 };
  const c = { id: P(5), name: 'سفراء', is_default: false, members: 24, status: 'running', starts_on: '2026-12-01', delivery: {}, schedule: {} };
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    if (b.action === 'admin.programs') return route.fulfill({ json: { success: true, programs: [], organizations: [], cohorts: [c] } });
    if (b.action === 'admin.broadcast-log') return route.fulfill({ json: { success: true, ready: true, items: [OLD] } });
    return route.fallback();
  });
  await page.goto(`${BASE}#/leaders/programs/${P(5)}`);
  await page.reload();
  await page.locator('.co-stage .stg-more').click();
  await page.getByRole('button', { name: 'أرسل تنبيهًا' }).click();
  await expect(page.locator('.bc-aim')).toContainText('إلى سفراء');
  await expect(page.locator('.bc-aim')).toContainText('24 مشاركًا في الدفعة الآن');
  await expect(page.getByRole('radio', { name: 'دفعة' })).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  for (const el of await page.locator('.bc-back a, .bc-aim button, .bc-acts button').all()) expect((await el.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await expect(page.locator('.bc-row .bc-read')).toHaveText('مقروء في المنصة عند 15 من 24');
  await page.getByRole('button', { name: 'أرسله لمن لم يقرأه' }).click();
  await expect(page.locator('.bc-aim')).toContainText('من لم يقرأ «اقرؤوا الفصل الثالث»');
  await expect(page.getByLabel('العنوان')).toHaveValue('اقرؤوا الفصل الثالث');
  await page.getByRole('button', { name: 'عاين قبل الإرسال' }).click();
  await expect(page.getByTestId('bc-preview')).toBeVisible();
  expect(calls.find((x) => x.action === 'admin.broadcast-preview').audience).toEqual({ kind: 'people', id: '', ids: [], unread_of: P(8) });
  expect(calls.some((x) => x.action === 'admin.broadcast-send')).toBe(false);
  await page.getByRole('link', { name: 'عُد إلى سفراء' }).click();
  await expect(page).toHaveURL(new RegExp(`#/leaders/programs/${P(5)}`));
  await expect(page.locator('.co-stage')).toBeVisible();
});
