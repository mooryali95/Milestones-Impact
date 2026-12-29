// مكتبة الإدارة (المرحلة 4 من تصور الكتب): قائمة واحدة بكل ما يُقرأ، والنص في العنوان فيعمل الرابط والتحديث والرجوع، والبحث والموضع،
// والكتاب الأم يفتح شاشته، ولا تمرير أفقي ولا هدف لمس دون 44 على الهاتف. الخلفية مُحاكاة. الخادم المحلي: http://localhost:4303
import { test, expect } from '@playwright/test';

const BASE = 'http://localhost:4303/';
const DESKTOP = { width: 1440, height: 900 }, PHONE = { width: 390, height: 844 };
const TITLES = ['كتاب القائد', 'دليل بناء وثيقتك', 'كيف يُقيَّم عملك', 'مبادرة محلولة، الخدمات الحكومية', 'مبادرة محلولة، الصحة', 'مبادرة محلولة، ريادة الأعمال', 'مصطلحات البرنامج',
  'دليل الخبير', 'مهام المحكّم في العرض النهائي', 'دليل مسؤول الجهة', 'دليل المشغّل', 'دليل يوم الجلسة', 'دليل بناء الرحلة'];

async function setup(page, hash, size = DESKTOP) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize(size);
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, (r) => r.fulfill({ json: { success: false, message: 'غير متوقع' } }));
  await page.goto(BASE);
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'you@example.com', role_id: 'viewer' }, ts: Date.now() }));
  });
  await page.goto(BASE + hash);
  await page.reload();
  return errors;
}
const list = (page) => page.getByRole('navigation', { name: 'المكتبة', exact: true });
const text = (page, id) => page.locator(`[data-lib-text="${id}"]`);
const noHScroll = (page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);

test('القائمة: كل نص تحت قارئه، والأدلة بتاريخ مراجعتها، ويقرؤها من له العرض وحده', async ({ page }) => {
  const errors = await setup(page, '#/leaders/library');
  await expect(page.getByRole('heading', { level: 1, name: 'المكتبة' })).toBeVisible();
  await expect(list(page).locator('.toc-ch span')).toHaveText(TITLES);
  await expect(list(page).getByRole('heading', { level: 3 })).toHaveText(['يقرؤها المشارك', 'يقرؤها الخبير', 'يقرؤها مسؤول الجهة', 'تقرؤها الإدارة']);
  for (const name of ['دليل المشغّل', 'دليل مسؤول الجهة']) await expect(list(page).getByRole('button', { name })).toContainText(/روجع في|يحتاج مراجعة/);
  // الفعل الأول في مجال النظر ولو طالت القائمة
  await expect(page.getByRole('button', { name: 'افتح الكتاب' })).toBeInViewport({ ratio: 1 });
  await noHScroll(page);
  expect(errors).toEqual([]);
});

test('النص في العنوان: الرجوع إلى القائمة، والتحديث يبقيه، والرابط يفتحه، والموضع يُحفظ', async ({ page }) => {
  await setup(page, '#/leaders/library');
  await list(page).getByRole('button', { name: 'دليل المشغّل' }).click();
  await expect(page).toHaveURL(/#\/leaders\/library\/operator$/);
  await expect(text(page, 'operator')).toBeVisible();
  await page.goBack();
  await expect(list(page)).toBeVisible();
  // آخر ما قُرئ يعود إلى الصفحة الأولى، وحال مراجعته تبقى في القائمة
  await expect(page.getByRole('button', { name: 'تابع القراءة' })).toBeVisible();
  await expect(list(page).getByRole('button', { name: 'دليل المشغّل' })).toContainText(/روجع في|يحتاج مراجعة/);
  await page.goForward();
  await expect(text(page, 'operator')).toBeVisible();
  await page.reload();
  await expect(text(page, 'operator')).toBeVisible();
  await page.getByRole('button', { name: '→ المكتبة' }).first().click();
  await expect(page).toHaveURL(/#\/leaders\/library$/);
  // رابط نص لا وجود له يعرض القائمة
  await page.evaluate(() => { location.hash = '#/leaders/library/none'; });
  await expect(list(page)).toBeVisible();
});

test('التقليب والبحث: الأسهم تقلب، ونتيجة البحث تفتح نصها على قسمها، والأدلة قبل الأمثلة', async ({ page }) => {
  await setup(page, '#/leaders/library/session');
  await expect(text(page, 'session')).toContainText('1 من');
  await page.keyboard.press('ArrowLeft');
  await expect(text(page, 'session').locator('.br-pg')).toContainText('2 من');
  await page.getByRole('button', { name: 'ابحث', exact: true }).click();
  await page.getByRole('dialog').getByRole('searchbox').fill('رمز الدخول');
  await page.getByRole('dialog').getByRole('listitem').getByRole('button').filter({ hasText: 'دليل مسؤول الجهة' }).first().click();
  await expect(page).toHaveURL(/#\/leaders\/library\/oguide$/);
  await expect(text(page, 'oguide')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('كتاب القائد يفتح شاشة مراجعته، والرجوع يعيد المكتبة', async ({ page }) => {
  await setup(page, '#/leaders/library');
  await page.getByRole('button', { name: 'افتح الكتاب' }).click();
  await expect(page).toHaveURL(/#\/leaders\/book$/);
  await page.goBack();
  await expect(list(page)).toBeVisible();
});

test('الهاتف: القائمة والقراءة بلا تمرير أفقي، وكل هدف 44 فأكثر، ولا نص دون 14', async ({ page }) => {
  const errors = await setup(page, '#/leaders/library', PHONE);
  const fit = () => page.locator('.lbs').evaluate((el) => {
    const seen = (x) => x.checkVisibility({ visibilityProperty: true }) && x.getBoundingClientRect().width > 1;
    const own = (x) => [...x.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    const all = [...el.querySelectorAll('*')].filter(seen);
    return { short: all.filter((x) => x.tagName === 'BUTTON' && x.getBoundingClientRect().height < 43.5).length, small: all.filter((x) => own(x) && parseFloat(getComputedStyle(x).fontSize) < 14).length };
  });
  await expect(list(page)).toBeVisible();
  await expect.poll(fit).toEqual({ short: 0, small: 0 });
  await noHScroll(page);
  await page.getByRole('button', { name: 'ابحث في المكتبة' }).click();
  await page.keyboard.press('Escape');
  await list(page).getByRole('button', { name: 'دليل يوم الجلسة' }).click();
  await expect(text(page, 'session')).toBeVisible();
  await expect.poll(fit).toEqual({ short: 0, small: 0 });
  await noHScroll(page);
  expect(errors).toEqual([]);
});

const spot = (page) => page.locator('.br-now span').first();

test('الموضع يبقى: بالرجوع ثم التقدم، وحين تضيق النافذة عن صفحتين ثم تتسع', async ({ page }) => {
  await setup(page, '#/leaders/library', { width: 1440, height: 900 });
  await list(page).getByRole('button', { name: 'دليل المشغّل' }).click();
  await expect(text(page, 'operator').locator('.br-pg')).toContainText('1 من');
  const first = await spot(page).textContent();
  for (const n of [2, 3, 4]) { await page.keyboard.press('ArrowLeft'); await expect(text(page, 'operator').locator('.br-pg')).toContainText(`${n} من`); }
  // القسم المقروء ما حُفظ موضعه
  const saved = () => page.evaluate(() => Object.values(localStorage).map((v) => { try { return JSON.parse(v)?.lib?.section; } catch { return ''; } }).find(Boolean) || '');
  await expect.poll(async () => (await spot(page).textContent()) === await saved()).toBe(true);
  const read = await spot(page).textContent();
  expect(read).not.toBe(first);
  await page.goBack();
  await expect(list(page)).toBeVisible();
  await page.goForward();
  await expect(spot(page)).toHaveText(read);
  for (const width of [1100, 1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(spot(page)).toHaveText(read);
    await expect(text(page, 'operator').getByRole('heading', { name: read, exact: true })).toBeInViewport();
  }
});

test('الموضع يبقى حين يكبر الخط، في الكتاب المفتوح وفي التمرير', async ({ page }) => {
  for (const width of [1440, 1100]) {
    await setup(page, '#/leaders/library/operator', { width, height: 900 });
    await page.locator('.br-now').click();
    await page.getByRole('dialog').getByRole('button', { name: 'رتّب الجلسات وسجّل الحضور' }).click();
    await expect(spot(page)).toHaveText('رتّب الجلسات وسجّل الحضور');
    await page.getByRole('button', { name: 'شكل النص' }).click();
    const size = () => page.locator('.bt-t').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    const before = await size();
    await page.getByRole('dialog').locator('input[name="br-size"]').last().check({ force: true });
    await page.keyboard.press('Escape');
    await expect.poll(size).toBeGreaterThan(before);
    await expect(spot(page)).toHaveText('رتّب الجلسات وسجّل الحضور');
    await expect(text(page, 'operator').getByRole('heading', { name: 'رتّب الجلسات وسجّل الحضور' })).toBeInViewport();
  }
});

test.describe('الهاتف الداكن', () => {
  test.use({ colorScheme: 'dark' });
  test('عناوين الغلاف والمحتويات والقراءة والبحث واضحة على خلفيتها', async ({ page }) => {
    await setup(page, '#/leaders/library', PHONE);
    // الغلاف صورة فوق ليل الهوية: يُقاس نصه عليه، وغيره على أقرب خلفية ملونة
    const ratio = (css) => page.locator(css).first().evaluate((el) => {
      const rgb = (c) => { const x = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); x.fillStyle = c; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3); };
      const lum = (c) => rgb(c).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
      let b = el; while (b && /^(transparent|rgba\(0, 0, 0, 0\))$/.test(getComputedStyle(b).backgroundColor)) b = b.parentElement;
      const [x, y] = [lum(getComputedStyle(el).color), lum(getComputedStyle(b).backgroundColor)].sort((m, n) => n - m);
      return (x + 0.05) / (y + 0.05);
    });
    await expect(list(page)).toBeVisible();
    for (const css of ['.br-cap h2', '.br-toc h2', '.br-toc h3', '.br-toc .toc-ch span', '.br-toc .toc-ch em']) expect(await ratio(css), css).toBeGreaterThanOrEqual(4.5);
    await list(page).getByRole('button', { name: 'دليل يوم الجلسة' }).click();
    await expect(text(page, 'session')).toBeVisible();
    for (const css of ['.br-now span', '.bt-x h3', '.bt-x li']) expect(await ratio(css), css).toBeGreaterThanOrEqual(4.5);
    await page.locator('.br-now').click();
    const panel = page.getByRole('dialog');
    for (const css of ['.br-pn h2', '.br-pn button']) expect(await ratio(css), css).toBeGreaterThanOrEqual(4.5);
    await expect(panel).toBeVisible();
  });
});
