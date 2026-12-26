// لغة الحركة في لوحة الإدارة (shared/css/app-motion.css): تبديل السياق تلاشٍ بلا تحويل، وتفضيل تقليل الحركة يوقفه.
// الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';

const BASE = 'http://localhost:4303/';
async function open(page) {
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    const replies = {
      'admin.orgs': { success: true, orgs: [], unassigned: {} }, 'admin.participants': { success: true, participants: [] },
      'admin.reviews': { success: true, pending_approval: [], submitted: [] }, 'admin.submissions': { success: true, submissions: [] },
      'admin.inbox': { success: true, total: 0, late: 0, skipped: [], counts: {}, by_tab: {}, items: [] },
      'admin.programs': { success: true, programs: [], cohorts: [] },
    };
    return route.fulfill({ json: replies[b.action] ?? { success: true } });
  });
  await page.goto(BASE);
  await page.evaluate(() => { sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() })); localStorage.clear(); });
  await page.goto(BASE + '#/leaders/participants');
  await page.reload();
  await expect(page.locator('.ctx-bar')).toBeVisible();
}
const screen = (page) => page.locator('#screen-dashboard > .adm-main > :first-child');

test('تبديل السياق: تلاشٍ وحده بلا تحويل', async ({ page }) => {
  await open(page);
  await page.locator('.ctx-tab[data-ctx="contacts"]').click();
  await expect(page.locator('.ctx-tab[data-ctx="contacts"]')).toHaveAttribute('aria-current', 'page');
  // toHaveCSS يعيد المحاولة: الشاشة تُركَّب بعد قطعتها الكسولة
  await expect(screen(page)).toHaveCSS('animation-name', 'mi-backdrop-in');
  await expect(screen(page)).toHaveCSS('transform', 'none');
});

test('تفضيل تقليل الحركة: بلا حركة', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await page.locator('.ctx-tab[data-ctx="contacts"]').click();
  await expect(screen(page)).toHaveCSS('animation-name', 'none');
});
