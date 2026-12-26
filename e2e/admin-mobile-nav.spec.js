// المرحلة 3 من تصور سهولة الاستخدام: تنقل لوحة الإدارة على الجوال. على 360 كانت الترويسة صفين، وشريط السياقات
// يقص «مصفوفة التأثير» عند حافة الشاشة فلا يُعرف أنه موجود. الآن: الترويسة صف واحد (الاسم في «الإعدادات»)،
// والسياقات كلها ظاهرة كاملة بلا تمرير أفقي، وكل هدف لمس 44 على الأقل. وعلى الحاسوب الحساب آخر القائمة. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { openLaNav } from './support/la-nav.js';

const BASE = 'http://localhost:4303/';
async function open(page) {
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, (r) => r.fulfill({ json: { success: true, orgs: [], unassigned: {}, participants: [], pending_approval: [], submitted: [], total: 0, late: 0, skipped: [], counts: {}, by_tab: {}, items: [], programs: [], cohorts: [] } }));
  await page.goto(BASE);
  await page.evaluate(() => { sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير المنصة', email: 'a@x', role_id: 'admin' }, ts: Date.now() })); localStorage.clear(); });
  await page.goto(BASE + '#/leaders/participants');
  await page.reload();
  await expect(page.getByRole('navigation', { name: page.viewportSize().width < 641 ? 'التنقل السريع' : 'أقسام تطبيق القادة' })).toBeVisible();
}

test.describe('الجوال 360', () => {
  test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
  test('الترويسة صف واحد، والشريط السفلي ظاهر كاملًا بأهداف 44، والسياقات كلها خلف «المزيد»', async ({ page }) => {
    await open(page);
    const inScreen = async (b, name) => {
      const r = await b.boundingBox();
      expect(r.x, name).toBeGreaterThanOrEqual(0);
      expect(r.x + r.width, name).toBeLessThanOrEqual(360);
      expect(r.height, name).toBeGreaterThanOrEqual(44);
    };
    const set = page.getByRole('button', { name: 'الإعدادات' }).first();
    await inScreen(set, 'الإعدادات');
    // الاسم لا يضيع: في «الإعدادات» ولقارئ الشاشة على زرها
    await expect(set).toHaveAttribute('title', /مدير المنصة/);
    const quick = page.getByRole('navigation', { name: 'التنقل السريع' });
    await expect(quick).toBeInViewport({ ratio: 1 });
    await expect(quick.getByRole('button')).toHaveCount(5);
    for (const b of await quick.getByRole('button').all()) await inScreen(b, await b.innerText());
    const all = await openLaNav(page);
    const ctx = all.getByRole('region', { name: 'المنصات الأخرى' });
    await expect(ctx.getByRole('button')).toHaveCount(5);
    for (const b of await all.getByRole('button').all()) { await b.scrollIntoViewIfNeeded(); await inScreen(b, await b.innerText()); }
    await expect(page.getByRole('button', { name: 'خروج' })).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
});

test('الحاسوب: الاسم ظاهر آخر القائمة، والسياقات تحت «كل الأقسام»', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  await expect(page.locator('.dash-user-name')).toBeVisible();
  await expect(page.locator('.dash-user-name')).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: /^كل الأقسام/ }).click();
  await expect(page.getByRole('dialog', { name: 'كل الأقسام' }).getByRole('region', { name: 'المنصات الأخرى' }).getByRole('button')).toHaveCount(5);
});
