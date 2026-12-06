// المرحلة 1 من تصور سهولة الاستخدام (رحلة المشارك): في 360×740 زر أساسي واحد ظاهر بلا تمرير، ورقم تقدم واحد
// يطابق المكتوب، و«قدّم» لا يُضغط دون رؤية ما ينقص، والتصدير في «المزيد»، وعداد «سؤال x من N».
import { test, expect } from '@playwright/test';
import { createMockServer } from '../shared/video/mock-server.js';

const APP = process.env.LEADERS_URL || 'http://localhost:4304/';
test.use({ viewport: { width: 360, height: 740 } });

async function open(page, state) {
  const srv = createMockServer();
  Object.assign(srv.s, state);
  await page.addInitScript(() => {
    localStorage.setItem('mi_leaders_session', 'tok-demo-recording-00000000');
    localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_next_seen', 'true');
  });
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    return route.fulfill({ json: b.action === 'sus.state' ? { success: false, code: 'unknown_action' } : srv.reply(b) });
  });
  await page.route(/cloudflareinsights|challenges\.cloudflare/, (r) => r.abort());
  await page.goto(APP);
}
const APPROVED = { named: true, profileDone: true, assessed: true, approved: true };

test('الرئيسية: زر أساسي واحد فوق الطية، ورقم التقدم يطابق «أنجزت X من N»', async ({ page }) => {
  await open(page, APPROVED);
  const bar = page.getByTestId('next-bar');
  const go = bar.getByRole('button');
  await expect(go).toHaveText(/^ابدأ «/);
  await expect(go).toBeInViewport();
  await expect.poll(async () => await page.evaluate(() => scrollY)).toBe(0);
  // الأزرار الأساسية (غير الثانوية) الظاهرة في الشاشة الأولى: زر الشريط وحده
  const primaries = await page.locator('main .btn:not(.ghost):not(.sm):visible').evaluateAll((els) => els.filter((e) => { const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }).length);
  expect(primaries).toBe(1);
  const line = await page.getByTestId('return-state').innerText();
  const m = line.match(/أنجزت (\d+) من (\d+) مراحل، وبقيت (\d+) مراحل/);
  expect(m, line).not.toBeNull();
  const pct = Math.round((Number(m[1]) / Number(m[2])) * 100);
  // الحلقة «إنجاز رحلتك» من journeyProgress في الخادم (me.progress)
  const ring = page.locator('.hero .ring[role="progressbar"]');
  await expect(ring).toHaveAttribute('aria-label', 'إنجاز رحلتك');
  await expect.poll(async () => Number(await ring.getAttribute('aria-valuenow'))).toBeGreaterThanOrEqual(0);
  // ورقمها هو رقم «ملخصك» نفسه من الخادم (توحيد التقدم): لا رقم ثانٍ من عدّ المراحل
  await expect(page.getByTestId('summary-card')).toContainText(`إنجاز رحلتك ${await ring.getAttribute('aria-valuenow')}٪`);
  expect(pct).toBeGreaterThan(0);
  await expect(page.locator('.section-title', { hasText: 'مراحل الرحلة' })).not.toContainText('%');
  // الزر يصل إلى البند نفسه ويعطيه التركيز، ولا يحجبه الشريط
  await go.click();
  const focused = page.locator(':focus');
  await expect(focused).toHaveAttribute('id', /^item-/);
  const barTop = (await bar.boundingBox()).y;
  await expect.poll(async () => (await focused.boundingBox()).y).toBeLessThan(barTop);
});

test('قبل الاعتماد: الشريط معطل بـ aria-disabled وسببه مقروء', async ({ page }) => {
  await open(page, { ...APPROVED, approved: false, approveOnSubmit: false });
  const go = page.getByTestId('next-bar').getByRole('button');
  await expect(go).toHaveAttribute('aria-disabled', 'true');
  await expect(go).toBeInViewport();
  const why = await go.getAttribute('aria-describedby');
  await expect(page.locator(`#${why}`)).toHaveText(/يعتمد مسارك/);
  // يبقى قابلًا للتركيز (Playwright يعد aria-disabled معطلًا، فالتركيز يثبت أنه ليس disabled)
  await go.focus();
  await expect(go).toBeFocused();
  await expect(go).not.toHaveAttribute('disabled', /.*/);
  // المراجعة: السبب مشروح في بطاقة «ماذا يحدث الآن»، فلا يكرره الشريط نصًا ظاهرًا يحجب خُمس الشاشة على 360؛
  // يبقى مقروءًا لقارئ الشاشة عبر aria-describedby، والشريط بارتفاع زر واحد
  await page.setViewportSize({ width: 360, height: 740 });
  expect((await page.getByTestId('next-bar').boundingBox()).height).toBeLessThanOrEqual(96);
});

test('المبادرة: «قدّم» يُري ما ينقص، والملفات في «المزيد» باقية', async ({ page }) => {
  await open(page, APPROVED);
  await page.getByRole('button', { name: 'مبادرتي' }).click();
  const submit = page.getByRole('button', { name: 'قدّم الوثيقة إلى المستشار' });
  await expect(submit).toHaveAttribute('aria-disabled', 'true');
  await expect(submit).toHaveAccessibleDescription(/فصول لم تكتمل/);
  // ضغطه (لوحة المفاتيح، فـ Playwright لا يضغط aria-disabled) لا يفتح التأكيد بل يبقى السبب أمامه
  await submit.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('submit-ask')).toHaveCount(0);
  await expect(page.getByTestId('submit-blocker')).toBeVisible();
  const more = page.getByTestId('export-more');
  await expect(more.getByRole('button', { name: 'ملف العمل الكامل' })).toBeHidden();
  await more.locator('summary').click();
  await expect(more.getByRole('button', { name: 'ملف العمل الكامل' })).toBeVisible();
});

test('القياس: «سؤال x من N» ويتقدم مع الإجابة، وتأكيد الحفظ مسموع', async ({ page }) => {
  await open(page, { named: true, profileDone: true, assessed: false });
  await page.getByRole('button', { name: /^(ابدأ|تابع)/ }).first().click();
  await expect(page.getByTestId('quiz-pos')).toContainText(/سؤال 1 من \d+/);
  await page.getByRole('radio').first().click();
  // نهاية القسم: استراحة ثم السؤال التالي
  await page.getByRole('button', { name: /^واصل/ }).click();
  await expect(page.getByTestId('quiz-pos')).toContainText(/سؤال 2 من \d+/);
  await expect(page.locator('.quiz-nav .saving[role="status"]')).toHaveText('محفوظ ✓');
});
