// علم طبقة الهاتف (admin-app/src/mobile-ui.js): مشغّل افتراضيًا لكل حساب، ومن أطفأه من الإعدادات زالت السمة عن <html> وعاد إلى القديمة.
// E2E_ADMIN_URL للتطوير المحلي وحده، كما في admin-desktop-visual.spec.js.
import { test, expect, devices } from '@playwright/test';

const ADMIN = process.env.E2E_ADMIN_URL || 'http://localhost:4303/';
const LABEL = 'واجهة الهاتف الجديدة';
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

const toggle = async (page) => {
  await page.getByRole('button', { name: /الإعدادات/ }).first().click();
  return page.getByRole('checkbox', { name: LABEL });
};

test('الجديدة هي الافتراضية لكل حساب، ومن أطفأها عاد إلى القديمة وبقي عليها بعد إعادة التحميل، ثم يشغّلها', async ({ page }) => {
  await signIn(page, { name: 'مشاهد', email: 'v@x', role_id: 'viewer' });
  await expect.poll(() => attr(page)).toBe('on');
  const box = await toggle(page);
  await expect(box).toBeChecked();
  await box.uncheck();
  await expect.poll(() => attr(page)).toBeNull();
  await page.reload();
  await expect.poll(() => attr(page)).toBeNull();
  const again = await toggle(page);
  await expect(again).not.toBeChecked();
  await again.check();
  await expect.poll(() => attr(page)).toBe('on');
});

test('من شغّلها أيام التجربة يبقى عليها، وإطفاء حساب لا يمس غيره', async ({ page }) => {
  await signIn(page, { name: 'مالك', email: 'o@x', role_id: 'admin', is_owner: true });
  await page.evaluate(() => { localStorage.setItem('mi_admin_mobile_ui:o@x', 'on'); localStorage.setItem('mi_admin_mobile_ui:a@x', 'off'); });
  await page.reload();
  await expect.poll(() => attr(page)).toBe('on');
});
