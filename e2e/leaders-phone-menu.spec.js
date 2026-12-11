// قائمة الحساب على الهاتف والتابلت (TopBar.jsx): زر واحد في آخر الترويسة يفتح لوحًا فيه الاسم والدور والرسائل
// والمنظومة الأم والخصوصية و«خروج». الحاسوب بلا زر ولا تغيير. لا تمرير أفقي على 360 و390 و768 و1023.
// ولقطات الهاتف (390×844) للمشارك والخبير مغلقة ومفتوحة عند PHONE_MENU_SHOTS. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { createMockServer } from '../shared/video/mock-server.js';

const APP = 'http://localhost:4304/';
const SHOTS = process.env.PHONE_MENU_SHOTS || '';
const XP = {
  success: true,
  expert: { full_name: 'د. سارة الحربي', title: 'مستشارة', roles: ['advisor'], bio: 'خبرة', weekly_hours: 4, dimensions: ['impact'], levels: ['beginner'] },
  stats: { hours: 0, participants: 0, attended: 0, upcoming: 0, no_show: 0 },
  rating: { count: 0, min: 5 }, requests: [], sessions: [], criteria: {}, advisor_cohorts: [],
};

async function participant(browser, viewport) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, hasTouch: viewport.width < 1024, locale: 'ar-SA' });
  const page = await ctx.newPage();
  const srv = createMockServer();
  Object.assign(srv.s, { named: true, profileDone: true, assessed: true, approved: true });
  await page.route(/functions\/v1\/leaders-api/, async (route) => route.fulfill({ json: srv.reply(JSON.parse(route.request().postData() || '{}')) }));
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_session', 'tok-demo-recording-000000000000'); localStorage.setItem('mi_leaders_welcome_seen', 'true'); });
  await page.goto(APP);
  await expect(page.locator('.topbar')).toBeVisible();
  await expect(page.locator('[data-tour^="nav-"]').first()).toBeAttached();
  return { ctx, page };
}

async function expert(browser, viewport) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, hasTouch: true, locale: 'ar-SA' });
  const page = await ctx.newPage();
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    if (b.action === 'xp.dashboard') return route.fulfill({ json: XP });
    return route.fulfill({ json: { success: true, items: [] } });
  });
  await page.addInitScript(() => localStorage.setItem('mi_leaders_expert_session', 'x'.repeat(40)));
  await page.goto(`${APP}x`);
  await expect(page.getByRole('heading', { name: /أهلًا د. سارة الحربي/ })).toBeVisible();
  return { ctx, page };
}

const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

test('الحاسوب: لا زر قائمة، و«خروج» والرسائل في الترويسة كما كانت', async ({ browser }) => {
  const { ctx, page } = await participant(browser, { width: 1440, height: 900 });
  await expect(page.locator('.pm-btn')).toHaveCount(0);
  await expect(page.locator('.pm-head, .pm-row')).toHaveCount(0);
  await expect(page.locator('.topbar .logout')).toBeVisible();
  await expect(page.locator('.topbar .msgs-btn')).toBeVisible();
  await expect(page.locator('.topbar .topbar-mi')).toBeVisible();
  await ctx.close();
});

test('الهاتف: القائمة تفتح وتغلق بالنقر خارجها وبـ Escape، وفيها المنظومة الأم وخروج', async ({ browser }) => {
  const { ctx, page } = await participant(browser, { width: 390, height: 844 });
  const btn = page.getByRole('button', { name: 'قائمة الحساب' });
  await expect(btn).toBeVisible();
  const b = await btn.boundingBox(); expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44);
  await expect(page.locator('.topbar .logout')).toBeHidden();
  await expect(page.locator('.topbar .msgs-btn')).toBeHidden();
  await btn.click();
  await expect(btn).toHaveAttribute('aria-expanded', 'true');
  const menu = page.getByRole('menu', { name: 'قائمة الحساب' });
  await expect(menu).toBeVisible();
  await expect(menu.locator('.pm-role')).toHaveText('مشارك');
  const master = menu.getByRole('menuitem', { name: /المنظومة الأم/ });
  await expect(master).toHaveAttribute('target', '_blank');
  await expect(master).toHaveAttribute('rel', 'noopener');
  await expect(menu.getByRole('menuitem', { name: 'الخصوصية والشروط' })).toBeVisible();
  await expect(menu.locator('.logout')).toBeVisible();
  await expect(menu.locator('.msgs-btn')).toBeVisible();
  // باب «ملفي» يبقى في القائمة على كل عرض حتى 1023 (التبويبات السفلية تختفي فوق 759)
  await expect(menu.locator('.who .who-menu')).toBeVisible();
  const heights = await menu.locator(':scope > *:visible').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
  expect(Math.min(...heights), `ارتفاعات الصفوف: ${heights}`).toBeGreaterThanOrEqual(44);
  expect(await overflow(page)).toBeLessThanOrEqual(1);
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(btn).toBeFocused();
  await btn.click();
  await expect(menu).toBeVisible();
  await page.mouse.click(200, 600);
  await expect(menu).toBeHidden();
  await ctx.close();
});

for (const width of [360, 390, 768, 1023]) {
  test(`لا تمرير أفقي على ${width} والقائمة مغلقة ومفتوحة`, async ({ browser }) => {
    const { ctx, page } = await participant(browser, { width, height: 800 });
    expect(await overflow(page)).toBeLessThanOrEqual(1);
    await page.getByRole('button', { name: 'قائمة الحساب' }).click();
    await expect(page.getByRole('menu')).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(1);
    const r = await page.getByRole('menu').boundingBox();
    expect(r.x).toBeGreaterThanOrEqual(0);
    expect(r.x + r.width).toBeLessThanOrEqual(width);
    await ctx.close();
  });
}

test('الهاتف، الخبير: الاسم والدور وخروج في القائمة', async ({ browser }) => {
  const { ctx, page } = await expert(browser, { width: 390, height: 844 });
  if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: `${SHOTS}/expert-closed.png` }); }
  await page.getByRole('button', { name: 'قائمة الحساب' }).click();
  const menu = page.getByRole('menu');
  await expect(menu.locator('.pm-name')).toHaveText('د. سارة الحربي');
  await expect(menu.locator('.pm-role')).toHaveText('لوحة الخبير');
  await expect(menu.locator('.logout')).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: /المنظومة الأم/ })).toHaveAttribute('target', '_blank');
  expect(await overflow(page)).toBeLessThanOrEqual(1);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/expert-open.png` });
  await ctx.close();
});

test('لقطات المشارك على الهاتف', async ({ browser }) => {
  test.skip(!SHOTS, 'اللقطات عند PHONE_MENU_SHOTS وحده');
  mkdirSync(SHOTS, { recursive: true });
  const { ctx, page } = await participant(browser, { width: 390, height: 844 });
  await page.screenshot({ path: `${SHOTS}/participant-closed.png` });
  await page.getByRole('button', { name: 'قائمة الحساب' }).click();
  await expect(page.getByRole('menu')).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/participant-open.png` });
  await ctx.close();
});
