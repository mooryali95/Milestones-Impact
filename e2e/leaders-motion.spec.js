// لغة الحركة في تطبيق القادة: التنقل بين الأقسام يعيد حركة الدخول (shared/css/app-motion.css وshared/ui/view-enter.js)،
// وأول رسم بلا حركة، ومن يفضّل تقليل الحركة لا يرى شيئًا منها. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { createMockServer } from '../shared/video/mock-server.js';

const APP = 'http://localhost:4304/';
test.use({ viewport: { width: 390, height: 844 } });

async function open(page) {
  const srv = createMockServer();
  Object.assign(srv.s, { named: true, profileDone: true, assessed: true, approved: true });
  await page.addInitScript(() => {
    localStorage.setItem('mi_leaders_session', 'tok-demo-recording-00000000');
    localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_next_seen', 'true');
  });
  await page.route(/functions\/v1\/leaders-api/, (route) => route.fulfill({ json: srv.reply(JSON.parse(route.request().postData() || '{}')) }));
  await page.route(/cloudflareinsights|challenges\.cloudflare/, (r) => r.abort());
  await page.goto(APP);
  await expect(page.getByRole('heading', { name: 'مراحل الرحلة' })).toBeVisible();
}
const animation = (page) => page.locator('#main').evaluate((el) => getComputedStyle(el).animationName);

test('التنقل يعيد حركة دخول القسم، وزر الرجوع كذلك، وأول رسم بلا حركة', async ({ page }) => {
  await open(page);
  const main = page.locator('#main');
  await expect(main).not.toHaveAttribute('data-enter', /./);
  await page.locator('nav.tabbar').getByRole('button', { name: 'ملفي' }).click();
  await expect(page.getByRole('heading', { name: 'ملفي الشخصي' })).toBeVisible();
  await expect(main).toHaveAttribute('data-enter', 'a');
  expect(await animation(page)).toBe('mi-view-in-a');
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'مراحل الرحلة' })).toBeVisible();
  await expect(main).toHaveAttribute('data-enter', 'b');
  expect(await animation(page)).toBe('mi-view-in-b');
  // بعد انتهاء الحركة لا يبقى على main تحويل ولا شفافية، فلا يتأثر ما هو ثابت الموضع داخله
  await expect.poll(() => main.evaluate((el) => el.getAnimations().length)).toBe(0);
  expect(await main.evaluate((el) => { const s = getComputedStyle(el); return [s.transform, s.opacity]; })).toEqual(['none', '1']);
});

test('تفضيل تقليل الحركة: التنقل بلا حركة', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await page.locator('nav.tabbar').getByRole('button', { name: 'ملفي' }).click();
  await expect(page.getByRole('heading', { name: 'ملفي الشخصي' })).toBeVisible();
  expect(await animation(page)).toBe('none');
});

test('لحظة الشهادة: البطاقة الصادرة تحمل الحركة، وقيد الإصدار بلا حركة', async ({ page }) => {
  const mount = async (certificate) => {
    const srv = createMockServer();
    Object.assign(srv.s, { named: true, profileDone: true, assessed: true, approved: true });
    await page.addInitScript(() => {
      localStorage.setItem('mi_leaders_session', 'tok-demo-recording-00000000');
      localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_next_seen', 'true');
    });
    await page.unrouteAll();
    await page.route(/functions\/v1\/leaders-api/, (route) => {
      const q = JSON.parse(route.request().postData() || '{}');
      if (q.action === 'certificate') return route.fulfill({ json: { success: true, certificate } });
      const r = srv.reply(q);
      if (r?.participant) r.participant.status = 'completed';
      return route.fulfill({ json: r });
    });
    await page.route(/cloudflareinsights|challenges\.cloudflare/, (r) => r.abort());
    await page.goto(APP);
    await expect(page.locator('.cert-card')).toBeVisible();
  };
  await mount({ serial: 'MI-LDR-2026-000142' });
  await expect(page.locator('.cert-card')).toHaveClass(/is-issued/);
  expect(await page.locator('.cert-card .cert-mark').evaluate((el) => getComputedStyle(el).animationName)).toBe('mi-cert-halo');
  await mount(null);
  await expect(page.locator('.cert-card')).not.toHaveClass(/is-issued/);
  expect(await page.locator('.cert-card .cert-mark').evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
});
