// الطبقة القانونية في منصة القادة: شاشة الموافقة لمن سبق تسجيله، وصفحات الخصوصية والشروط
// والاسترداد، ومفتاح مشاركة المستويات مع الجهة من «ملفي». الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { consentState, POLICY_VERSION } from '../supabase/functions/leaders-api/labels.js';

const APP = 'http://localhost:4304/';
const base = {
  success: true,
  participant: { id: 'p1', full_name: 'سارة الأحمد', email: 'sara@x.sa', status: 'enrolled', phone: '0500000000', job_title: 'مديرة', organization_name: 'جهة', organization_linked: true, years_experience: 8 },
  profile: { approved: true, level: 'intermediate', track: { title: 'مسار التنفيذ' } },
  journey: [
    { key: 'profile', title_ar: 'الملف الشخصي', phase: 'admission', status: 'done', items: [], done: 0, total: 0 },
    { key: 'assessment', title_ar: 'تحديد المستوى', phase: 'admission', status: 'done', items: [], done: 0, total: 0 },
  ],
  progress: 30, passkeys: 1, prompt_passkey: false,
};
const signedIn = (page) => page.addInitScript(() => { localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_session', 'tok-consent-0000000000000000'); });

test('من سبق تسجيله يرى شاشة الموافقة مرة، وقبولها يسجَّل ثم تفتح الرحلة', async ({ page }) => {
  const sent = [];
  let consented = null;
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    sent.push(b.action);
    if (b.action === 'consent.accept') consented = '2026-11-05T09:00:00Z';
    // حالة الموافقة كما يحسبها الخادم (participant.ts mePayload)، فالتطبيق لم يعد يشتقها من consented_at وحده
    const me = { ...base, participant: { ...base.participant, consented_at: consented, consent: consentState(consented && POLICY_VERSION, consented) } };
    const r = { me, 'consent.accept': me, certificate: { success: true, certificate: null } }[b.action];
    await route.fulfill({ json: r ?? { success: true } });
  });
  await signedIn(page);
  await page.goto(APP);
  await expect(page.getByRole('heading', { name: 'قبل أن نتابع' })).toBeVisible();
  // رابط واحد داخل جملة الموافقة (الشكل المختصر، قرار المالك 2026-11-23)
  await expect(page.getByRole('main').getByRole('link', { name: 'الشروط وسياسة الخصوصية' })).toHaveAttribute('href', '/legal/privacy');
  await page.getByRole('button', { name: 'أوافق وأتابع' }).click();
  await expect(page.getByRole('heading', { name: 'قبل أن نتابع' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'سارة الأحمد' })).toBeVisible();
  expect(sent).toContain('consent.accept');
  await expect(page.getByRole('contentinfo').getByRole('link', { name: 'الخصوصية والشروط' })).toHaveAttribute('href', '/legal');
});

test('صفحات الخصوصية والشروط والاسترداد بلا دخول، بتبويباتها', async ({ page }) => {
  await page.goto(APP + 'legal/privacy');
  await expect(page.getByRole('heading', { name: 'سياسة خصوصية برنامج القادة' })).toBeVisible();
  await expect(page.getByText('تطّلع على تقدّمك ومستوياتك ونتائجك في البرنامج', { exact: false })).toBeVisible();
  await page.getByRole('link', { name: 'الاسترداد' }).first().click();
  await expect(page.getByRole('heading', { name: 'سياسة الاسترداد لبرنامج القادة' })).toBeVisible();
  await page.goto(APP + 'legal/terms');
  await expect(page.getByRole('heading', { name: 'شروط برنامج القادة' })).toBeVisible();
  await expect(page.getByText('ضريبة القيمة المضافة')).toBeVisible();
});

test('الوثائق: «في هذه الصفحة» روابط تصل إلى أقسامها، و«أعلى الصفحة» يعيد، وسجل التغييرات بلا قائمة', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(APP + 'legal/privacy');
  const list = page.getByRole('navigation', { name: 'في هذه الصفحة' });
  await expect(list).toBeVisible();
  await expect(list.getByRole('link')).toHaveText(await page.locator('.legal h2').allTextContents());
  await list.getByRole('link', { name: 'حقوقك' }).click();
  const head = page.getByRole('heading', { name: 'حقوقك' });
  // تحت الشريط الثابت لا خلفه
  await expect.poll(async () => (await head.boundingBox()).y).toBeGreaterThan(56);
  await expect.poll(async () => (await head.boundingBox()).y).toBeLessThan(300);
  await page.getByRole('link', { name: 'أعلى الصفحة' }).click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  // رابط مباشر إلى قسم: يُهبط عليه والقائمة في مكانها، وتحت شريط «تحديث جديد» إن ظهر
  await page.goto('about:blank');
  await page.goto(APP + 'legal/privacy#s6');
  await expect(list).toBeVisible();
  await expect.poll(async () => Math.round((await page.locator('#s6').boundingBox()).y)).toBeLessThan(120);
  await page.evaluate(() => { document.documentElement.style.setProperty('--strips-h', '60px'); document.getElementById('s6').scrollIntoView(); });
  await expect.poll(async () => Math.round((await page.locator('#s6').boundingBox()).y)).toBeGreaterThan(120);
  await page.goto(APP + 'legal/changes');
  await expect(page.getByRole('link', { name: 'أعلى الصفحة' })).toBeVisible();
  await expect(list).toHaveCount(0);
});

test('الوثائق: تعذّر حزمة «في هذه الصفحة» لا يحجب نص السياسة', async ({ page }) => {
  let hit = 0;
  await page.route(/LegalGuide-[^/]*\.js/, (r) => { hit += 1; return r.abort(); });
  await page.goto(APP + 'legal/privacy');
  await expect(page.locator('.legal h2').first()).toBeVisible();
  await expect.poll(() => hit).toBeGreaterThan(0);
  await expect(page.locator('.legal h1')).toBeVisible();
});

// قرار المالك 2026-12-02: بطاقة «ماذا ترى جهتك» وخانة الموافقة مخفيتان عن المشارك، ولا يُطلب منه شيء
test('ملفي: لا بطاقة «ماذا ترى جهتك» ولا خانة موافقة للمشارك', async ({ page }) => {
  const sent = [];
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    sent.push(b);
    const r = {
      me: { ...base, participant: { ...base.participant, consented_at: '2026-11-05T09:00:00Z' } },
      'sessions.list': { success: true, sessions: [] }, certificate: { success: true, certificate: null },
    }[b.action];
    await route.fulfill({ json: r ?? { success: true } });
  });
  await signedIn(page);
  await page.goto(APP);
  await page.getByRole('button', { name: 'سارة الأحمد' }).click();
  await expect(page.getByRole('heading').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'ماذا ترى جهتك' })).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: /أوافق على اطلاع/ })).toHaveCount(0);
  expect(sent.some((b) => b.action === 'org.visibility' || b.action === 'org.share-consent')).toBe(false);
});

// إشعار التحديث بسطر واحد (قرار المالك 2026-11-16): لا تفاصيل ولا أرقام نسخ، والشريط يوافق مباشرة بزر «موافق»
test('D18: من وافق على نسخة أقدم يرى سطرًا واحدًا بلا تفاصيل، ويؤجل فتبقى رحلته بشريط، ثم يوافق منه', async ({ page }) => {
  const sent = [];
  let version = '2026-11-06';
  const consentOf = (v) => (v < '2026-11-07'
    ? { needed: 'renew', notice: false, version: v, changes: [{ version: '2026-11-07', material: true, items: ['مكان البيانات: قاعدة البيانات والملفات لدى Supabase على خوادم AWS في مومباي بالهند.'] }] }
    : { needed: null, notice: false, version: v, changes: [] });
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    sent.push(b.action);
    if (b.action === 'consent.accept') version = '2026-11-07';
    const me = { ...base, participant: { ...base.participant, consented_at: '2026-11-06T09:00:00Z', consent: consentOf(version) } };
    const r = { me, 'consent.accept': me, certificate: { success: true, certificate: null } }[b.action];
    await route.fulfill({ json: r ?? { success: true } });
  });
  await signedIn(page);
  await page.goto(APP);
  await expect(page.getByRole('heading', { name: 'حدّثنا سياسة الخصوصية والشروط' })).toBeVisible();
  await expect(page.getByText('وافقت على النسخة', { exact: false })).toHaveCount(0);
  await expect(page.getByText('مومباي بالهند', { exact: false })).toHaveCount(0);
  // التفاصيل في سجل التغييرات وحده (من التذييل)، والشاشة رابط واحد للسياسة
  await expect(page.getByRole('main').getByRole('link', { name: 'الشروط وسياسة الخصوصية' })).toHaveAttribute('href', '/legal/privacy');
  await page.getByRole('button', { name: 'لاحقًا' }).click();
  await expect(page.getByRole('button', { name: 'سارة الأحمد' })).toBeVisible();
  const bar = page.getByRole('status').filter({ hasText: 'حدّثنا سياسة الخصوصية والشروط' });
  await expect(bar).toBeVisible();
  await expect(bar).not.toContainText('جوهري');
  await bar.getByRole('button', { name: 'موافق' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'حدّثنا سياسة الخصوصية والشروط' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'حدّثنا سياسة الخصوصية والشروط' })).toHaveCount(0);
  expect(sent).toContain('consent.accept');
});

test('D18: سجل التغييرات صفحة عامة بنسخها', async ({ page }) => {
  await page.goto(APP + 'legal/changes');
  await expect(page.getByRole('heading', { name: 'سجل تغييرات الوثائق' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'النسخة 2026-11-07 · جوهرية' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'سجل التغييرات' }).first()).toHaveAttribute('aria-current', 'page');
});
