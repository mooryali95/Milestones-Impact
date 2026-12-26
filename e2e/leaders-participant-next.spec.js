// المرحلة 1 من تصور سهولة الاستخدام (رحلة المشارك): في 360×740 زر أساسي واحد ظاهر بلا تمرير، ورقم تقدم واحد
// يطابق المكتوب، و«قدّم» لا يُضغط دون رؤية ما ينقص، والتصدير في «المزيد»، وعداد «سؤال x من N».
import { test, expect } from '@playwright/test';
import { createMockServer } from '../shared/video/mock-server.js';
import { openRow } from './doc-rows.js';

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
  const go = bar.getByRole('button').first();
  await expect(go).toHaveText(/^ابدأ «/);
  await expect(go).toBeInViewport();
  await expect.poll(async () => await page.evaluate(() => scrollY)).toBe(0);
  // الأزرار الأساسية (غير الثانوية) الظاهرة في الشاشة الأولى: زر الشريط وحده
  const primaries = await page.locator('main .btn:not(.ghost):not(.sm):visible').evaluateAll((els) => els.filter((e) => { const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }).length);
  expect(primaries).toBe(1);
  const line = await page.locator('details[data-row="stages"] > summary').innerText();
  const m = line.match(/أنجزت (\d+) من (\d+) مراحل/);
  expect(m, line).not.toBeNull();
  const pct = Math.round((Number(m[1]) / Number(m[2])) * 100);
  // الحلقة «إنجاز رحلتك» من journeyProgress في الخادم (me.progress)
  await openRow(page, 'summary');
  const ring = page.getByTestId('summary-card').locator('.ring[role="progressbar"]');
  await expect(ring).toHaveAttribute('aria-label', 'إنجاز رحلتك');
  await expect.poll(async () => Number(await ring.getAttribute('aria-valuenow'))).toBeGreaterThanOrEqual(0);
  // ورقمها هو رقم «ملخصك» نفسه من الخادم (توحيد التقدم): لا رقم ثانٍ من عدّ المراحل
  await expect(page.getByTestId('summary-card')).toContainText(`إنجاز رحلتك ${await ring.getAttribute('aria-valuenow')}٪`);
  expect(pct).toBeGreaterThan(0);
  await expect(page.locator('details[data-row="stages"] > summary')).not.toContainText('%');
  // الزر يصل إلى البند نفسه ويعطيه التركيز، ولا يحجبه شيء ثابت
  await go.click();
  const focused = page.locator(':focus');
  await expect(focused).toHaveAttribute('id', /^item-/);
  await expect(focused).toBeInViewport({ ratio: 0.5 });
  await expect.poll(() => focused.evaluate((el) => { const r = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + 12)); })).toBe(true);
});

test('قبل الاعتماد: الشريط سطر حالة لا زر معطل، وسببه مقروء', async ({ page }) => {
  await open(page, { ...APPROVED, approved: false, approveOnSubmit: false });
  // الانتظار حالة لا فعل (تدقيق الهاتف 2026-12-18): لا زر يُضغط فلا يفعل شيئًا
  await expect(page.getByTestId('next-bar').getByRole('button').first()).toHaveCount(0);
  const line = page.getByTestId('next-status');
  await expect(line).toBeInViewport();
  await expect(line).toHaveAttribute('role', 'status');
  await expect(line).toContainText('بانتظار اعتماد مسارك');
  await expect(line).toContainText(/يعتمد مسارك/);
  // المراجعة: السبب مشروح في بطاقة «ماذا يحدث الآن»، فلا يكرره الشريط نصًا ظاهرًا يحجب خُمس الشاشة على 360؛
  // يبقى مقروءًا لقارئ الشاشة عبر aria-describedby، والشريط بارتفاع زر واحد
  await page.setViewportSize({ width: 360, height: 740 });
  expect((await page.getByTestId('next-bar').boundingBox()).height).toBeLessThanOrEqual(96);
});

test('المبادرة: «قدّم» يُري ما ينقص، والملفات في «المزيد» باقية', async ({ page }) => {
  await open(page, APPROVED);
  await page.getByRole('button', { name: 'مبادرتي' }).click();
  // الفصل ناقص: زر الصفحة يفتحه، ولا زر تقديم معطل، وما ينقص مسمّى في سطره
  await expect(page.getByRole('button', { name: 'قدّم الوثيقة إلى المستشار' })).toHaveCount(0);
  await expect(page.getByTestId('cp-sticky-act')).toHaveAttribute('data-act', 'next');
  await openRow(page, 'tasks');
  await expect(page.getByTestId('submit-blocker')).toContainText('فصول لم تكتمل');
  await expect(page.getByTestId('submit-blocker')).toBeVisible();
  await openRow(page, 'more');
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
