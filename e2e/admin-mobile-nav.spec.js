// المرحلة 3 من تصور سهولة الاستخدام: تنقل لوحة الإدارة على الجوال. على 360 كانت الترويسة صفين، وشريط السياقات
// يقص «مصفوفة التأثير» عند حافة الشاشة فلا يُعرف أنه موجود. الآن: الترويسة صف واحد (الاسم في «الإعدادات»)،
// والسياقات كلها ظاهرة كاملة بلا تمرير أفقي، وكل هدف لمس 44 على الأقل. وعلى الحاسوب الحساب آخر القائمة. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';

const BASE = 'http://localhost:4303/';
async function open(page) {
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, (r) => r.fulfill({ json: { success: true, orgs: [], unassigned: {}, participants: [], pending_approval: [], submitted: [], total: 0, late: 0, skipped: [], counts: {}, by_tab: {}, items: [], programs: [], cohorts: [] } }));
  await page.goto(BASE);
  await page.evaluate(() => { sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير المنصة', email: 'a@x', role_id: 'admin' }, ts: Date.now() })); localStorage.clear(); });
  await page.goto(BASE + '#/leaders/participants');
  await page.reload();
  await expect(page.getByRole('navigation', { name: 'أقسام تطبيق القادة' })).toBeVisible();
}

test.describe('الجوال 360', () => {
  test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
  test('الترويسة صف واحد، والسياقات كلها ظاهرة كاملة بأهداف 44', async ({ page }) => {
    await open(page);
    const head = await page.locator('.dash-header').boundingBox();
    expect(head.height).toBeLessThanOrEqual(72);
    for (const name of ['الإعدادات', 'خروج']) {
      const b = await page.locator('.dash-header').getByRole('button', { name }).boundingBox();
      expect(b.height, name).toBeGreaterThanOrEqual(44);
    }
    const ctx = page.getByRole('navigation', { name: 'السياق' });
    await expect(ctx).toBeVisible();
    expect(await ctx.evaluate((n) => n.scrollWidth - n.clientWidth)).toBeLessThanOrEqual(1);
    const tabs = ctx.getByRole('button');
    const n = await tabs.count();
    expect(n).toBeGreaterThanOrEqual(4);
    for (let i = 0; i < n; i += 1) {
      const b = await tabs.nth(i).boundingBox();
      expect(b.x, i).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width, i).toBeLessThanOrEqual(360);
      expect(b.height, i).toBeGreaterThanOrEqual(44);
    }
    // الاسم لا يضيع: في «الإعدادات» ولقارئ الشاشة على زرها
    await expect(page.locator('.dash-header').getByRole('button', { name: 'الإعدادات' })).toHaveAttribute('title', /مدير المنصة/);
  });
});

test('الحاسوب: الاسم ظاهر آخر القائمة، والسياقات تحت «كل الأقسام»', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  await expect(page.locator('.dash-user-name')).toBeVisible();
  await expect(page.locator('.dash-user-name')).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: /^كل الأقسام/ }).click();
  await expect(page.getByRole('navigation', { name: 'السياق' }).getByRole('button')).toHaveCount(5);
});
