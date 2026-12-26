// قوائم الإجراءات في طبقة ثابتة (ملاحظة المالك 2026-12-01: «إجراءات ▾» في بطاقة الجهة لا يظهر تحتها شيء).
// بطاقة الجهة تقص ما يتجاوزها (overflow:hidden)، فالقائمة تُرسم على body بموضع ثابت من زرها: ظاهرة داخل الشاشة وبنودها قابلة للنقر،
// وتنقلب فوق زرها في أسفل الصفحة. سطح المكتب و390px. الخلفية مُحاكاة.
import { openLaNav } from './support/la-nav.js';
import { test, expect } from '@playwright/test';

const BASE = 'http://localhost:4303/';
const mk = (i) => ({ id: `o${i}`, name: `جهة المثال ${i}`, short_name: `ج${i}`, color: '#2C4148', invite_code: `c${i}`, status: 'active', domains: [], stats: { total: 0, registered: 0, pending_approval: 0, active_week: 0 } });
const orgs = Array.from({ length: 9 }, (_, i) => mk(i + 1));

async function setup(page) {
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    const replies = { 'admin.orgs': { success: true, orgs, unassigned: { total: 0, typed: [] } }, 'admin.participants': { success: true, participants: [] } };
    await route.fulfill({ json: replies[b.action] ?? { success: true } });
  });
  await page.goto(BASE);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() })));
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  await openLaNav(page);
  await page.locator('.la-tabs').getByRole('button', { name: 'الجهات' }).click();
  await expect(page.locator('[data-org]')).toHaveCount(orgs.length);
}

// القائمة كلها داخل الشاشة، وأول بند هو ما تحت نقطته (لا يغطيه شيء ولا يقصه)
async function expectUsable(page, menu) {
  await expect(menu).toBeVisible();
  const vp = page.viewportSize();
  const box = await menu.boundingBox();
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(vp.height + 0.5);
  expect(box.x + box.width).toBeLessThanOrEqual(vp.width + 0.5);
  const items = menu.getByRole('menuitem');
  await expect.poll(async () => await items.count()).toBeGreaterThan(0);
  const hit = await items.first().evaluate((el) => { const r = el.getBoundingClientRect(); const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return el === at || el.contains(at); });
  expect(hit).toBe(true);
  await expect(items.first()).toBeFocused();
}

for (const w of [1280, 390]) {
  test(`«إجراءات» في بطاقة الجهة تظهر كاملة وتعمل بنودها (${w}px)`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 800 });
    await setup(page);
    const card = page.locator('[data-org]').first();
    const btn = card.getByRole('button', { name: /^إجراءات/ });
    await btn.click();
    const menu = page.getByRole('menu');
    await expectUsable(page, menu);
    // في طبقة على body لا داخل البطاقة التي تقص
    expect(await menu.evaluate((m) => m.parentElement === document.body)).toBe(true);
    // Escape يغلق ويعيد التركيز
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(btn).toBeFocused();
    // البند يعمل بالنقر
    await btn.click();
    await menu.getByRole('menuitem').first().click();
    await expect(page.getByRole('menu')).toBeHidden();
  });

  test(`قائمة آخر بطاقة في أسفل الصفحة تنقلب فوق زرها وتبقى داخل الشاشة (${w}px)`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 700 });
    await setup(page);
    const btn = page.locator('[data-org]').last().getByRole('button', { name: /^إجراءات/ });
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await btn.evaluate((b) => b.scrollIntoView({ block: 'end' }));
    await btn.click();
    const menu = page.getByRole('menu');
    await expectUsable(page, menu);
    const b = await btn.boundingBox();
    const m = await menu.boundingBox();
    if (700 - (b.y + b.height) < 240) expect(m.y + m.height).toBeLessThanOrEqual(b.y + 0.5);
  });
}
