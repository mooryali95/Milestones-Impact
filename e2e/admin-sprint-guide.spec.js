// دليل لوحة السبرنتات: الجولة تظهر وحدها أول مرة وتعود بطلب، والشرح سطر بجوار كل قرار. GUIDE_SHOTS: مجلد اللقطات إن ضُبط
// الخادم المحلي: http://localhost:4303 (منه تُعرف مجموعته في scripts/ops/e2e-groups.mjs)
import { test, expect } from '@playwright/test';
import { boardScene } from './support/board-scene.js';

const SHOTS = process.env.GUIDE_SHOTS || '';
const shot = async (page, name) => { if (SHOTS) { await page.waitForTimeout(300); await page.screenshot({ path: `${SHOTS}/${name}-${page.viewportSize().width}.png` }); } };
const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
test.use({ deviceScaleFactor: 2 });

for (const width of [1440, 390]) {
  test(`الجولة: أول مرة وحدها، وخمس خطوات تشير إلى مواضعها، ثم بطلب (${width})`, async ({ page }) => {
    const st = await boardScene(page, { width, tour: true });
    const tour = page.getByTestId('sb-tour');
    const board = page.getByTestId('sprint-board');
    // أُعيد التحميل في المشهد بعد الفتح الأول: لم تعد وحدها
    await expect(board).toBeVisible();
    await page.evaluate(() => localStorage.removeItem('la.sprint.tour'));
    await page.reload();
    await expect(tour).toContainText('1 من 5');
    await expect(tour.getByRole('heading')).not.toBeFocused();
    await shot(page, 'tour-1');
    for (const at of ['set', 'view', 'iss', 'board', 'top']) {
      await expect(board).toHaveAttribute('data-tour', at);
      expect(await noOverflow(page)).toBe(true);
      if (at !== 'set') await expect(tour.getByRole('heading')).toBeFocused();
      if (at === 'board') await shot(page, 'tour-4');
      await tour.getByRole('button', { name: at === 'top' ? 'ابدأ البناء' : 'التالي' }).click();
    }
    await expect(tour).toHaveCount(0);
    await page.reload();
    await expect(board).toBeVisible();
    await expect(tour).toHaveCount(0);
    // بطلب، وEscape يغلقها ويعيد التركيز
    await page.getByRole('button', { name: 'الجولة', exact: true }).click();
    await expect(tour.getByRole('heading')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(tour).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'اشرح القرارات' })).toBeFocused();
    expect(st.calls.some((c) => /save|version/.test(c.action))).toBe(false);
  });

  test(`الشرح: سطر بجوار كل قرار يتبع المسودة، ويبقى كما تركه المدير (${width})`, async ({ page }) => {
    await boardScene(page, { width });
    await expect(page.getByTestId('sb-tour')).toHaveCount(0);
    await expect(page.locator('.sg-line')).toHaveCount(0);
    await page.getByRole('button', { name: 'اشرح القرارات' }).click();
    await expect(page.locator('.sg-line')).toHaveCount(4);
    await expect(page.getByTestId('sg-each').locator('dt')).toHaveCount(5);
    const cap = page.locator('.sg-cell', { has: page.getByTestId('sb-cap') });
    await expect(cap).toContainText('هذا هو الموصى به.');
    await page.getByRole('button', { name: 'زد سقف الساعات' }).click();
    await expect(cap).toContainText('الموصى به 4.5');
    expect(await noOverflow(page)).toBe(true);
    await shot(page, 'guide');
    await page.reload();
    await expect(page.locator('.sg-line')).toHaveCount(4);
    await page.getByRole('button', { name: 'أخفِ الشرح' }).click();
    await expect(page.locator('.sg-line')).toHaveCount(0);
  });
}
