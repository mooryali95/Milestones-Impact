// علم طبقة الهاتف التجريبية (admin-app/src/mobile-ui.js): مطفأ افتراضيًا، والمالك يشغّله من الإعدادات فتظهر السمة على <html>
// ويطفئه فتزول. ومدير غير المالك لا يرى المفتاح. E2E_ADMIN_URL للتطوير المحلي وحده، كما في admin-desktop-visual.spec.js.
import { test, expect, devices } from '@playwright/test';

const ADMIN = process.env.E2E_ADMIN_URL || 'http://localhost:4303/';
const LABEL = 'واجهة الهاتف الجديدة (تجريبية)';
// ردّ فارغ ثابت لكل نداء كما في حارس الحاسوب، ومعه قوائم نافذة الإعدادات
const EMPTY = { success: true, contacts: [], orgs: [], unassigned: { total: 0, typed: [] }, participants: [], pending_approval: [], submitted: [], total: 0, late: 0, skipped: [], counts: {}, by_tab: {}, items: [], programs: [], cohorts: [], rows: [], flags: {}, passkeys: [], sessions: [], users: [] };
const { defaultBrowserType, ...phone } = devices['iPhone 13'];
test.use(phone);

async function signIn(page, user) {
  await page.route(/^https?:\/\/(?!localhost)/, (r) => (/functions\/v1\//.test(r.request().url()) ? r.fulfill({ json: EMPTY }) : r.abort()));
  await page.goto(`${ADMIN}#/contacts`);
  await page.evaluate((u) => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: u, ts: Date.now() })), user);
  await page.reload();
}
const attr = (page) => page.evaluate(() => document.documentElement.getAttribute('data-mobile-ui'));

test('المالك يبدّل العلم من الإعدادات فتتبدل السمة وتبقى بعد إعادة التحميل', async ({ page }) => {
  await signIn(page, { name: 'مالك', email: 'o@x', role_id: 'admin', is_owner: true });
  expect(await attr(page)).toBeNull();
  await page.getByRole('button', { name: /الإعدادات/ }).first().click();
  const box = page.getByRole('checkbox', { name: LABEL });
  await expect(box).not.toBeChecked();
  await box.check();
  await expect.poll(() => attr(page)).toBe('on');
  await page.reload();
  await expect.poll(() => attr(page)).toBe('on');
  await page.getByRole('button', { name: /الإعدادات/ }).first().click();
  await page.getByRole('checkbox', { name: LABEL }).uncheck();
  await expect.poll(() => attr(page)).toBeNull();
});

test('مدير غير المالك لا يرى المفتاح ولا تظهر السمة', async ({ page }) => {
  await signIn(page, { name: 'مدير', email: 'a@x', role_id: 'admin' });
  await page.evaluate(() => localStorage.setItem('mi_admin_mobile_ui:a@x', 'on'));
  await page.reload();
  expect(await attr(page)).toBeNull();
  await page.getByRole('button', { name: /الإعدادات/ }).first().click();
  await expect(page.getByRole('dialog', { name: 'الإعدادات' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: LABEL })).toHaveCount(0);
});
