// المنظومة في تطبيق القادة: معيّن الشعار بوابتها. من لم ينضم يُسأل مرة ويؤكد ما يُربط، ثم مشهد الانتقال فصفحة المنظومة،
// والعودة تعيد التطبيق كما كان. قبل ترحيل المنظومة لا يظهر المعيّن. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { createMockServer } from '../shared/video/mock-server.js';

const APP = 'http://localhost:4304/';
const SHOT = process.env.ECO_SHOTS || '';
test.use({ viewport: { width: 390, height: 844 } });

async function open(page, eco) {
  const srv = createMockServer();
  Object.assign(srv.s, { named: true, profileDone: true, assessed: true, approved: true });
  const calls = [];
  let state = eco;
  await page.addInitScript(() => {
    localStorage.setItem('mi_leaders_session', 'tok-demo-recording-00000000');
    localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_next_seen', 'true');
  });
  await page.route(/functions\/v1\/leaders-api/, (route) => {
    const q = JSON.parse(route.request().postData() || '{}');
    if (q.action === 'eco.state') return route.fulfill({ json: state });
    if (q.action === 'eco.join') {
      calls.push(q);
      state = { ...state, member: true, joined_at: '2026-12-01T08:00:00Z', links: ['leaders', ...(q.links || [])] };
      return route.fulfill({ json: state });
    }
    if (q.action === 'eco.leave') { calls.push(q); state = { ...state, member: false, joined_at: null, links: [] }; return route.fulfill({ json: state }); }
    return route.fulfill({ json: srv.reply(q) });
  });
  await page.route(/cloudflareinsights|challenges\.cloudflare/, (r) => r.abort());
  await page.goto(APP);
  await expect(page.getByRole('heading', { name: 'مراحل الرحلة' })).toBeVisible();
  return calls;
}
const NEW = { success: true, ready: true, member: false, joined_at: null, eligible: false, found: { matrix: false, planner: true, sspdf: true }, links: [] };
const MEMBER = { success: true, ready: true, member: true, joined_at: '2026-11-20T08:00:00Z', eligible: true, found: { matrix: false, planner: true, sspdf: false }, links: ['leaders', 'planner'] };
const door = (page) => page.getByRole('button', { name: 'منظومة Milestone Impact', exact: true });
const hub = (page) => page.getByRole('region', { name: 'منظومة Milestone Impact' });

test('الحاسوب: المعيّن فوق معيّن شعار المنظومة الأم نفسه في آخر الترويسة، وباقي الشعار رابط الموقع الأم', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, MEMBER);
  const d = await door(page).boundingBox(), logo = await page.locator('.topbar-mi img').boundingBox();
  expect(Math.abs(d.x + d.width / 2 - (logo.x + logo.width * 0.0476))).toBeLessThan(1.5);
  expect(Math.abs(d.y + d.height / 2 - (logo.y + logo.height * 0.4505))).toBeLessThan(1.5);
  await expect(page.locator('a.topbar-mi')).toHaveAttribute('target', '_blank');
});

test('من لم ينضم: يُسأل ويؤكد ما يُربط، ثم المشهد فصفحة المنظومة، والعودة تعيد التطبيق', async ({ page }) => {
  const calls = await open(page, NEW);
  // على الهاتف لا شعار للمنظومة الأم في الشريط (العلامة المؤيَّدة)، ويبقى المعيّن وحده بوابة المنظومة في آخره
  await expect(page.locator('.topbar-mi')).toBeHidden();
  const d = await door(page).boundingBox();
  // هدف اللمس 44، بلا كلمة حول المعيّن
  expect(d.width).toBeGreaterThanOrEqual(44); expect(d.height).toBeGreaterThanOrEqual(44);
  await door(page).click();
  await expect(page.locator('.eco-door-hint')).toHaveCount(0);
  const ask = page.getByRole('dialog', { name: 'ادخل المنظومة' });
  await expect(ask).toBeVisible();
  await expect(ask.getByRole('checkbox', { name: 'المخطِّط' })).toBeChecked();
  if (SHOT) await page.screenshot({ path: `${SHOT}/eco-ask.png` });
  await ask.getByRole('checkbox', { name: 'SSPDF' }).uncheck();
  await ask.getByRole('button', { name: 'ادخل المنظومة' }).click();
  await expect(hub(page).getByRole('heading', { level: 1, name: 'أهلًا بك في المنظومة' })).toBeVisible({ timeout: 15000 });
  expect(calls[0]).toMatchObject({ action: 'eco.join', links: ['planner'] });
  // انتهى المشهد: لا طبقة انتقال، وصفحة المنظومة بلا حركة عالقة ولا شفافية
  await expect(page.locator('.eco-intro')).toHaveCount(0, { timeout: 15000 });
  await expect.poll(() => page.locator('.eco-hub').evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
  await expect(page.locator('.eco-pass')).toContainText('عضو المنظومة');
  // لوحة الأدوات بمواصفة الأدوات: القادة أولًا «أنت هنا» ولا يُضغط، والمصفوفة صف هادئ أخير
  const tools = hub(page).getByRole('menu', { name: 'منظومة Milestone Impact' }).locator('.eco-row');
  await expect(tools).toHaveCount(4);
  await expect(tools.nth(0)).toContainText('أنت هنا');
  await expect(tools.nth(0)).toHaveAttribute('aria-current', 'true');
  await expect(tools.nth(1)).toContainText('مفتوح لك');
  // الهوية المفتوحة (قرار المالك 2026-12-05): SSPDF مفتوح لكل عضو، اعتُمد مساره أو لا
  await expect(tools.nth(2)).toContainText('مفتوح لك');
  await expect(tools.nth(2).locator('bdi')).toHaveText('SSPDF');
  await expect(tools.nth(2)).toHaveAttribute('href', /sspdf/);
  // غير المفتوحة له صف للاطلاع لا رابط، فلا تقوده إلى شاشة دخول الأداة
  await expect(tools.nth(3)).toContainText('بعضوية المصفوفة');
  await expect(tools.nth(3)).not.toHaveAttribute('href', /./);
  await expect(tools.nth(3)).toHaveAttribute('aria-disabled', 'true');
  await expect(tools.nth(3)).toHaveClass(/is-quiet/);
  for (const i of [0, 1, 2, 3]) expect((await tools.nth(i).boundingBox()).height).toBeGreaterThanOrEqual(44);
  await expect.poll(async () => await page.evaluate(() => document.getElementById('root').inert)).toBe(true);
  await expect.poll(async () => await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  if (SHOT) await page.screenshot({ path: `${SHOT}/eco-hub.png`, fullPage: false });
  // تبديل الوضع يُحفظ على الجهاز
  await hub(page).getByRole('button', { name: 'الوضع الداكن' }).click();
  await expect(page.locator('.eco-root')).toHaveAttribute('data-theme', 'dark');
  await expect.poll(async () => await page.evaluate(() => localStorage.getItem('mi_eco_theme'))).toBe('dark');
  await page.waitForTimeout(1100);
  if (SHOT) await page.screenshot({ path: `${SHOT}/eco-hub-dark.png` });
  await hub(page).getByRole('button', { name: 'عودة إلى القادة' }).click();
  await expect(page.locator('.eco-root')).toHaveCount(0, { timeout: 8000 });
  await expect(page.getByRole('heading', { name: 'مراحل الرحلة' })).toBeVisible();
  await expect.poll(async () => await page.evaluate(() => [document.getElementById('root').inert, document.body.style.overflow])).toEqual([false, '']);
  await expect(door(page)).toBeFocused();
});

test('العضو يدخل بلا سؤال، وزر الرجوع في المتصفح يغلق المنظومة، ومع تقليل الحركة بلا مشهد', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, MEMBER);
  await door(page).click();
  await expect(page.getByRole('dialog', { name: 'ادخل المنظومة' })).toHaveCount(0);
  await expect(hub(page).getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('.eco-intro')).toHaveCount(0);
  await expect(hub(page).locator('.eco-ledger li b')).toHaveText(['2', '3', '4']);
  await expect(hub(page).locator('.eco-pass')).toContainText('عضو منذ');
  await page.goBack();
  await expect(page.locator('.eco-root')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'مراحل الرحلة' })).toBeVisible();
});

test('الخروج من المنظومة بتأكيد، ويعود التطبيق والمعيّن باقٍ للعودة', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const calls = await open(page, MEMBER);
  await door(page).click();
  await hub(page).getByRole('button', { name: 'الخروج من المنظومة' }).click();
  await expect(hub(page).locator('.eco-foot').getByRole('status')).toContainText('تبقى حساباتك وبياناتك');
  await hub(page).getByRole('button', { name: 'اخرج من المنظومة' }).click();
  await expect(page.locator('.eco-root')).toHaveCount(0);
  expect(calls.map((c) => c.action)).toEqual(['eco.leave']);
  await door(page).click();
  await expect(page.getByRole('dialog', { name: 'ادخل المنظومة' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.eco-root')).toHaveCount(0);
});

test('قبل ترحيل المنظومة لا يظهر المعيّن، ورمز رحلة القادة باقٍ في الشريط', async ({ page }) => {
  await open(page, { success: true, ready: false, member: false });
  await expect(door(page)).toHaveCount(0);
  await expect(page.locator('.topbar-home .pm-symbol')).toBeVisible();
});

test('العبور: الأداة التي تستقبل التذكرة تُفتح بها في جزء الرابط بعد #، والأدوات من سجل الخادم', async ({ page, context }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const apps = [{ key: 'leaders', name: 'القادة', about: '', url: 'https://leaders.sunkvalue.com', gate: 'home', sso: false },
    { key: 'planner', name: 'المخطِّط', about: '', url: 'http://localhost:4304/legal/terms', gate: 'program', sso: true },
    { key: 'notes', name: 'المذكرات', about: '', url: 'http://localhost:4304/legal/privacy', gate: 'free', sso: false }];
  await open(page, { ...MEMBER, apps });
  const asked = [];
  await page.route(/functions\/v1\/leaders-api/, (route) => {
    const q = JSON.parse(route.request().postData() || '{}');
    if (q.action === 'eco.ticket') { asked.push(q.app); return route.fulfill({ json: { success: true, ticket: 'T'.repeat(43), url: 'http://localhost:4304/legal/terms' } }); }
    return route.fallback();
  });
  await door(page).click();
  const tools = hub(page).locator('.eco-row');
  await expect(tools).toHaveCount(3);
  await expect(tools.nth(2)).toContainText('مفتوح لك');
  const [tab] = await Promise.all([context.waitForEvent('page'), tools.nth(1).click()]);
  await tab.waitForURL(/legal\/terms/);
  expect(new URL(tab.url()).hash).toBe(`#eco=${'T'.repeat(43)}`);
  expect(asked).toEqual(['planner']);
});

test('مشهد الدخول: كامل في أول مرة ثم مضغوط، وEscape يتخطاه، والعبور المتعذّر يغلق تبويبه بجملة واحدة', async ({ page, context }) => {
  const apps = [{ key: 'leaders', name: 'القادة', about: '', url: 'https://leaders.sunkvalue.com', gate: 'home', sso: false },
    { key: 'planner', name: 'المخطِّط', about: '', url: 'http://localhost:4304/legal/terms', gate: 'program', sso: true }];
  await open(page, { ...MEMBER, apps });
  await page.route(/functions\/v1\/leaders-api/, (route) => {
    const q = JSON.parse(route.request().postData() || '{}');
    if (q.action === 'eco.ticket') return route.fulfill({ status: 503, body: '' });
    return route.fallback();
  });
  // أول مرة: المشهد كاملًا، ويُتخطى بEscape إلى صفحة المنظومة
  await door(page).click();
  await expect(page.locator('.eco-intro')).toHaveCount(1);
  await expect.poll(async () => await page.evaluate(() => localStorage.getItem('mi_eco_scene_seen'))).toBe('1');
  await page.keyboard.press('Escape');
  await expect(page.locator('.eco-intro')).toHaveCount(0, { timeout: 1500 });
  await expect(hub(page).getByRole('heading', { level: 1 })).toBeVisible();
  // العبور المتعذّر: ثلاث محاولات ثم يُغلق التبويب وتُعرض الجملة
  const [tab] = await Promise.all([context.waitForEvent('page'), hub(page).locator('.eco-row').nth(1).click()]);
  await expect(page.locator('.eco-brand')).toHaveClass(/is-crossing/);
  expect(await tab.evaluate(() => !!document.querySelector('.eco-frame > i'))).toBe(true);
  await expect(hub(page).getByRole('alert')).toHaveText('لم يكتمل العبور، أعد المحاولة بعد لحظة', { timeout: 8000 });
  expect(tab.isClosed()).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.locator('.eco-root')).toHaveCount(0, { timeout: 8000 });
  await expect(door(page)).toBeFocused();
  // المرة الثانية: التسلسل نفسه في نحو ثانيتين
  const t0 = Date.now();
  await door(page).click();
  await expect(page.locator('.eco-intro')).toHaveCount(1);
  await expect(page.locator('.eco-intro')).toHaveCount(0, { timeout: 4000 });
  expect(Date.now() - t0).toBeLessThan(3500);
});
