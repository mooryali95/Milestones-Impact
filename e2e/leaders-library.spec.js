// مكتبة المشارك (المرحلة 4 من تصور الكتب): تبويبها في «كتابي»، وقارئها، والرجوع، والاستئناف، والبحث، والعلامات، وما يظهر بحسب ما يرسله الخادم
import { test, expect } from '@playwright/test';
import { createMockServer } from '../shared/video/mock-server.js';
import { guardDesign } from './support/design-guard.js';

guardDesign(test);
const APP = 'http://localhost:4304/';
async function open(page, { examples, policy = null } = {}) {
  const srv = createMockServer(), calls = [], errors = [];
  Object.assign(srv.s, { named: true, profileDone: true, assessed: true, approved: true });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route(/functions\/v1\/leaders-api/, (route) => {
    const b = JSON.parse(route.request().postData() || '{}'); calls.push(b.action);
    if (b.action === 'book.notes') return route.fulfill({ json: { success: true, ready: true, can_ask: true, marks: [], questions: [] } });
    const x = srv.reply(b);
    if (b.action === 'handbook.toc' && examples !== undefined) x.library = { examples };
    if (policy && x.participant) x.final_policy = policy;
    return route.fulfill({ json: x });
  });
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_session', 't'.repeat(40)); localStorage.setItem('mi_leaders_welcome_seen', 'true'); });
  await page.goto(APP);
  await page.locator('[data-tour="nav-handbook"]').locator('visible=true').first().click();
  await page.getByRole('tab', { name: 'المكتبة' }).click();
  await expect(page.locator('[data-lib="terms"]')).toBeVisible();
  return { calls, errors };
}
const row = (page, id) => page.locator(`[data-lib="${id}"]`);
const text = (page, id) => page.locator(`[data-lib-text="${id}"]`);

for (const [name, size] of [['حاسوب', { width: 1440, height: 900 }], ['هاتف', { width: 390, height: 844 }]]) {
  test(`المكتبة (${name}): مبادرة محلولة تُفتح عند فصلها، وزر الرجوع يعيد إلى المكتبة، ثم تُستأنف من موضعها`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const { calls, errors } = await open(page, { policy: { weights: { continuous: 30, milestones: 10, project: 40, post: 20 }, thresholds: { pass: 80, pass_notes: 70, extend: 60 }, version: 1 } });
    // اللسان المختار داخل صفه الظاهر
    await expect(page.getByRole('tab', { name: 'المكتبة' })).toBeInViewport({ ratio: 0.9 });
    for (const id of ['guide', 'how', 'example-gov', 'example-health', 'example-startup', 'terms']) await expect(row(page, id)).toHaveCount(1);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    const before = calls.length;
    await row(page, 'example-gov').click();
    await expect(text(page, 'example-gov').getByText('جهة حكومية تصدر التراخيص المهنية، ومتوسط')).toBeVisible();
    await page.locator('.br-now').click();
    await page.getByRole('dialog').getByRole('button', { name: 'سجل المنافع' }).click();
    await expect(page.locator('.br-now')).toContainText('سجل المنافع');
    await expect(page.locator('.lb-rec').filter({ hasText: 'خفض زمن التجديد إلى ما دون مستهدف' }).first()).toBeInViewport();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await page.goBack();
    await expect(row(page, 'example-gov')).toContainText('توقفت هنا');
    await expect(page.locator('.br-cap')).toContainText('توقفت عند «سجل المنافع»');
    await page.getByRole('button', { name: 'تابع القراءة' }).click();
    await expect(page.locator('.br-now')).toContainText('سجل المنافع');
    await page.getByRole('button', { name: '→ المكتبة' }).first().click();
    await expect(row(page, 'terms')).toBeVisible();
    // القراءة هنا على الجهاز وحده: لا طلب إلى الخادم
    expect(calls.slice(before)).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('المكتبة: البحث يفتح القسم، والعلامة تُحفظ وتُفتح، والكتاب نفسه لا يتأثر موضعه', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await page.getByRole('button', { name: 'ابحث في المكتبة' }).click();
  await page.getByRole('searchbox').fill('المسار الحرج');
  await page.getByRole('dialog').getByRole('button').filter({ hasText: 'مصطلحات البرنامج' }).first().click();
  await expect(text(page, 'terms')).toBeVisible();
  await expect(page.locator('.br-now')).toContainText('التخطيط والتكلفة');
  await page.getByRole('button', { name: 'ضع علامة' }).click();
  await expect(page.getByRole('button', { name: 'أزل العلامة' })).toBeVisible();
  await page.getByRole('button', { name: '→ المكتبة' }).click();
  await page.getByRole('button', { name: /علاماتي/ }).click();
  await page.getByRole('dialog').getByRole('button').filter({ hasText: 'التخطيط والتكلفة' }).click();
  await expect(text(page, 'terms')).toBeVisible();
  await page.getByRole('button', { name: '→ المكتبة' }).click();
  await page.getByRole('tab').first().click();
  // لم يُقرأ باب من الكتاب، فلا يقول «تابع القراءة» لأن نصًا من المكتبة فُتح
  await expect(page.getByRole('button', { name: /^ابدأ القراءة/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /علاماتي/ })).toHaveCount(0);
});

test('المكتبة: بلا مبادرات لمن لا يعرضها مساره، وواحدة لمن له واحدة، وآخر صفحة تقول ذلك', async ({ page, browser }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, { examples: null });
  await expect(page.locator('[data-lib^="example-"]')).toHaveCount(0);
  await expect(page.getByText('مبادرات محلولة كاملة')).toHaveCount(0);
  await expect(row(page, 'how')).toHaveCount(0);
  await row(page, 'guide').click();
  await expect(page.locator('.br-pg')).toContainText('1 من');
  const last = page.getByText('هذه آخر صفحة');
  await expect.poll(async () => { await page.getByRole('button', { name: 'الصفحة التالية' }).click(); return last.count(); }).toBe(1);
  await expect(text(page, 'guide')).toBeVisible();
  const p2 = await browser.newPage();
  await open(p2, { examples: { sectors: ['gov', 'health', 'startup'], context: null, one: true } });
  await expect(p2.locator('[data-lib^="example-"]')).toHaveCount(1);
  await p2.close();
});

test('المكتبة: الرجوع من صفحة أخرى يعيد النص إلى موضعه، وزر الرجوع يغلق لوحة النص معه، والتركيز يبقى على اللسان', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  // لوحة المفاتيح: اختيار اللسان لا يفقد التركيز في الدخول والخروج
  await page.getByRole('tab').first().focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-lib="terms"]')).toHaveCount(0);
  await page.getByRole('tab', { name: 'المكتبة' }).focus();
  await page.keyboard.press('Enter');
  await expect(row(page, 'terms')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'المكتبة' })).toBeFocused();
  await row(page, 'guide').click();
  await page.locator('.br-now').click();
  await page.getByRole('dialog').getByRole('button', { name: 'احفظ وأنهِ الفصل' }).click();
  await expect(page.locator('.br-now')).toContainText('احفظ وأنهِ الفصل');
  await page.locator('[data-tour="nav-capstone"]').locator('visible=true').first().click();
  await expect(text(page, 'guide')).toHaveCount(0);
  await page.goBack();
  await expect(text(page, 'guide')).toBeVisible();
  await expect(page.locator('.br-now')).toContainText('احفظ وأنهِ الفصل');
  await page.locator('.br-now').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.goBack();
  await expect(row(page, 'guide')).toContainText('توقفت هنا');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
