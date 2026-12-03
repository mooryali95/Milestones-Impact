// نموذج الجهة على الهاتف: زر الحفظ داخل الشاشة الظاهرة ويرسل الحفظ (المرحلة 1 من تصور الهاتف 2026-12-03).
// السبب الذي ثبت بإعادة الإنتاج: ارتفاع النافذة كان بالشاشة كاملة داخل غطاء لا يتمرر، فيُقص الرأس والشريط السفلي.
import { test, expect, devices } from '@playwright/test';
import { openLaNav } from './support/la-nav.js';

const ADMIN = 'http://localhost:4303/';
const SHOTS = process.env.MOBILE_SHOTS_DIR;
const org = { id: 'o1', name: 'وزارة التجربة', short_name: 'وت', color: '#12414E', invite_code: 'wt01', seats: 10, status: 'active', domains: [], stats: { total: 0, registered: 0, pending_approval: 0, active_week: 0 } };

async function openOrg(page) {
  const calls = [];
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const base = {
      'admin.orgs': { success: true, orgs: [org], unassigned: { total: 0, typed: [] } },
      'admin.participants': { success: true, participants: [] },
      'admin.org': { success: true, org, participants: [], funnel: { registered: 0, withdrawn: 0 }, by_track: {}, by_via: {}, by_campaign: {}, by_site: {} },
      'admin.save': { success: true, row: { id: 'o1' } },
      'admin.coordinator': { success: true, coordinator: null },
    };
    await route.fulfill({ json: base[b.action] ?? { success: true } });
  });
  await page.goto(ADMIN);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() })));
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  await openLaNav(page);
  await page.locator('.la-tabs').getByRole('button', { name: 'الجهات' }).click();
  // «تحرير» زر ظاهر في بطاقة الجهة (المرحلة 5)
  await page.locator('.la-org').getByRole('button', { name: /^تحرير جهة/ }).click();
  return calls;
}

async function inViewport(page, loc) {
  const box = await loc.boundingBox();
  const vp = page.viewportSize();
  expect(box).not.toBeNull();
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(vp.height);
  expect(box.x + box.width).toBeLessThanOrEqual(vp.width);
}

async function check(page, name) {
  const calls = await openOrg(page);
  const f = page.getByRole('dialog', { name: /وزارة التجربة/ });
  await expect(f).toBeVisible();
  // كروم المحاكي يساوي فيه 100vh الشاشة الظاهرة فلا يُظهر قص سفاري؛ فنثبت الآليتين اللتين تمنعانه: ارتفاع بالوحدة الديناميكية وغطاء يتمرر
  const guard = await page.evaluate(() => {
    const rules = [];
    const walk = (list) => { for (const r of list) { if (r.selectorText) rules.push(r); if (r.cssRules) walk(r.cssRules); } };
    for (const sh of document.styleSheets) { try { walk(sh.cssRules); } catch { /* ورقة من أصل آخر */ } }
    const dvh = rules.some((r) => r.selectorText.replace(/\s/g, '').includes('.of-ov>.of') && /100dvh/.test(r.cssText));
    return { dvh, overflow: getComputedStyle(document.querySelector('.of-ov')).overflowY };
  });
  expect(guard).toEqual({ dvh: true, overflow: 'auto' });
  const fs = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.of-field input:not([type=checkbox]):not([type=color])')).fontSize));
  expect(fs).toBeGreaterThanOrEqual(16);
  await inViewport(page, f.getByRole('button', { name: 'إغلاق' }));
  await f.getByRole('button', { name: 'زيادة' }).click();
  const saveBtn = f.getByRole('button', { name: 'حفظ التعديلات' });
  await expect(saveBtn).toBeEnabled();
  await inViewport(page, saveBtn);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/p1-${name}.png` });
  await saveBtn.click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.save')).toMatchObject({ entity: 'organizations' });
}

test.describe('هاتف 390×745', () => {
  test.use({ viewport: { width: 390, height: 745 }, hasTouch: true, isMobile: true });
  test('زر الحفظ والإغلاق داخل الشاشة والحفظ يُرسل', async ({ page }) => { await check(page, '390x745'); });
});

test.describe('محاكاة آيفون', () => {
  const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
  test.use({ ...iphone, locale: 'ar-SA' });
  test('زر الحفظ والإغلاق داخل الشاشة والحفظ يُرسل', async ({ page }) => { await check(page, 'iphone13'); });
});

// المرحلة 2: لا حفظ صامت. خطأ التحقق يُظهر سطر حالة ويركّز أول حقل غير صالح، ولا لوحة مفاتيح عند الفتح، ولا طلب منسق بلا تغيير
test.describe('هاتف 390×745: لا حفظ صامت', () => {
  test.use({ viewport: { width: 390, height: 745 }, hasTouch: true, isMobile: true });
  test('خطأ التحقق يظهر ويركّز الحقل، والتاريخ بعرض عموده', async ({ page }) => {
    const calls = await openOrg(page);
    const f = page.getByRole('dialog', { name: /وزارة التجربة/ });
    const name = f.getByRole('textbox', { name: 'اسم الجهة *' });
    await expect(name).toBeVisible();
    await expect(name).not.toBeFocused();
    const date = f.locator('input[type="date"]').first();
    await date.scrollIntoViewIfNeeded();
    const [dw, cw] = await date.evaluate((el) => [el.getBoundingClientRect().width, el.closest('.of-field').getBoundingClientRect().width]);
    expect(dw).toBeGreaterThanOrEqual(cw - 2);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/p2-date.png` });
    await name.fill('');
    await f.getByRole('button', { name: 'حفظ التعديلات' }).click();
    await expect(f.locator('.of-status')).toHaveText('تعذّر الحفظ: راجع حقلًا واحدًا');
    await expect(f.locator('.of-status')).toHaveAttribute('aria-live', 'polite');
    await expect(name).toBeFocused();
    await inViewport(page, name);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/p2-error.png` });
    expect(calls.some((c) => c.action === 'admin.save')).toBe(false);
    await name.fill('وزارة التجربة الجديدة');
    await expect(f.locator('.of-status')).toBeHidden();
    await f.getByRole('button', { name: 'حفظ التعديلات' }).click();
    await expect.poll(() => calls.find((c) => c.action === 'admin.save')).toMatchObject({ entity: 'organizations' });
    expect(calls.some((c) => c.action === 'admin.coordinator-save')).toBe(false);
  });
});

// المرحلة 3: قواعد الهاتف العامة. نافذة الإعدادات ورقة مشتركة بملء الشاشة الظاهرة، وحقولها 16 بكسل، وأزرار الأيقونات 44 بكسل
async function openSettings(page) {
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [], sessions: [], passkeys: [] } }));
  await page.route(/functions\/v1\/leaders-api/, (r) => r.fulfill({ json: { success: true, orgs: [], participants: [] } }));
  await page.goto(ADMIN);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() })));
  await page.reload();
  await page.locator('.dash-settings-btn').click();
  const d = page.locator('.settings-modal');
  await expect(d).toBeVisible();
  return d;
}

test.describe('هاتف 390×844: قواعد الهاتف العامة', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('الإعدادات ورقة بملء الشاشة، والخط 16 واللمس 44', async ({ page }) => {
    const d = await openSettings(page);
    const box = await d.boundingBox();
    expect(Math.round(box.width)).toBe(390);
    expect(Math.round(box.height)).toBe(844);
    const close = d.getByRole('button', { name: 'إغلاق' });
    await inViewport(page, close);
    const cb = await close.boundingBox();
    expect(cb.width).toBeGreaterThanOrEqual(44);
    expect(cb.height).toBeGreaterThanOrEqual(44);
    const small = await page.evaluate(() => [...document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([type=file]), select, textarea')]
      .filter((el) => el.offsetParent && parseFloat(getComputedStyle(el).fontSize) < 16).length);
    expect(small).toBe(0);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/p3-settings-390x844.png` });
    await close.click();
    await expect(d).toBeHidden();
  });
});

test.describe('حاسب 1440×900: الإعدادات نافذة عائمة كما كانت', () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test('الإعدادات لا تملأ الشاشة على الحاسب', async ({ page }) => {
    const d = await openSettings(page);
    const box = await d.boundingBox();
    expect(box.width).toBeLessThanOrEqual(520);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/p3-settings-1440x900.png` });
  });
});

// المرحلة 4: حماية العمل. الرجوع يغلق الورقة لا الصفحة تحتها، ويسأل قبل أن يضيع تعديل، وإعادة التحميل محمية
test.describe('هاتف 390×844: الرجوع يغلق الورقة', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('الرجوع بلا تعديل يغلق النموذج ويبقي الشاشة', async ({ page }) => {
    await openOrg(page);
    const f = page.getByRole('dialog', { name: /وزارة التجربة/ });
    await expect(f).toBeVisible();
    const before = page.url();
    await page.goBack();
    await expect(f).toBeHidden();
    expect(page.url()).toBe(before);
    await expect(page.locator('.la-org').first()).toBeVisible();
  });
  test('الرجوع مع تعديل يسأل، والإلغاء يبقي النموذج، والتأكيد يغلقه', async ({ page }) => {
    await openOrg(page);
    const f = page.getByRole('dialog', { name: /وزارة التجربة/ });
    await f.getByRole('textbox', { name: 'اسم الجهة *' }).fill('اسم معدل');
    const unload = await page.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; });
    expect(unload).toBe(true);
    await page.goBack();
    await expect(page.getByText('لديك تعديلات لم تُحفظ. إغلاق دون حفظ؟')).toBeVisible();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/p4-back-confirm-390x844.png` });
    await page.getByRole('button', { name: 'إلغاء' }).last().click();
    await expect(f).toBeVisible();
    await expect(f.getByRole('textbox', { name: 'اسم الجهة *' })).toHaveValue('اسم معدل');
    await page.goBack();
    await page.getByRole('button', { name: 'إغلاق دون حفظ' }).click();
    await expect(f).toBeHidden();
  });
  test('الرجوع يغلق ورقة الإعدادات', async ({ page }) => {
    const d = await openSettings(page);
    await page.goBack();
    await expect(d).toBeHidden();
    await expect(page.locator('.dash-settings-btn')).toBeVisible();
  });
});

test.describe('حاسب 1440×900: الرجوع يغلق النافذة', () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test('الرجوع مع تعديل يسأل على الحاسب أيضًا', async ({ page }) => {
    await openOrg(page);
    const f = page.getByRole('dialog', { name: /وزارة التجربة/ });
    await f.getByRole('textbox', { name: 'اسم الجهة *' }).fill('اسم معدل');
    await page.goBack();
    await expect(page.getByText('لديك تعديلات لم تُحفظ. إغلاق دون حفظ؟')).toBeVisible();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/p4-back-confirm-1440x900.png` });
    await page.keyboard.press('Escape');
    await expect(f).toBeVisible();
  });
});

// المرحلة 5 (الكثافة والمعمارية): شريط السياق سطر واحد على الهاتف، ونموذج الجهة يبدأ بالأساسيات،
// والأقسام النادرة مطوية بملخص قيمتها، والبرنامج والدفعة للقراءة، و«تحرير» ظاهر في بطاقة الجهة
test.describe('هاتف 390×844: الكثافة', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('شريط السياق سطر واحد يتوسع، وكل سياق في متناوله', async ({ page }) => {
    await openOrg(page);
    const f = page.getByRole('dialog', { name: /وزارة التجربة/ });
    await expect(f).toBeVisible();
    await f.getByRole('button', { name: 'إغلاق' }).click();
    await expect(f).toBeHidden();
    const bar = page.locator('.ctx-bar');
    const tabs = bar.locator('.ctx-tab:visible');
    await expect(tabs).toHaveCount(1);
    expect((await bar.boundingBox()).height).toBeLessThanOrEqual(60);
    const more = bar.getByRole('button', { name: 'كل السياقات' });
    await expect(more).toHaveAttribute('aria-expanded', 'false');
    await more.click();
    await expect(tabs).toHaveCount(7);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/p5-ctx-open-390x844.png` });
    await bar.locator('.ctx-tab[data-ctx="contacts"]').click();
    await expect(bar.locator('.ctx-tab[data-ctx="contacts"]')).toHaveAttribute('aria-current', 'page');
    await expect(tabs).toHaveCount(1);
  });
  test('نموذج الجهة يبدأ بالأساسيات والنادرة مطوية بملخصها', async ({ page }) => {
    await openOrg(page);
    const f = page.getByRole('dialog', { name: /وزارة التجربة/ });
    const heads = await f.locator('.of-body > .of-sec h4').allTextContents();
    expect(heads.slice(0, 3)).toEqual(['بيانات الجهة', 'منسق الجهة', 'الدعوة والانتساب']);
    const contract = f.locator('.of-fold', { hasText: 'العقد والقيمة' });
    await expect(contract).not.toHaveAttribute('open', '');
    await expect(contract.locator(':scope > summary')).toContainText('السعر المعلن');
    await expect(f.locator('.of-sec', { hasText: 'البرنامج والدفعة' }).locator('select, input')).toHaveCount(0);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/p5-orgform-390x844.png` });
    await contract.locator(':scope > summary').click();
    await expect(contract.getByText('بداية العقد')).toBeVisible();
  });
});

test.describe('حاسب 1440×900: الكثافة', () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test('شريط السياق كامل بلا زر توسيع، و«تحرير» ظاهر في البطاقة', async ({ page }) => {
    await openOrg(page);
    await expect(page.getByRole('dialog', { name: /وزارة التجربة/ })).toBeVisible();
    await expect(page.locator('.ctx-bar .ctx-tab:visible')).toHaveCount(7);
    await expect(page.locator('.ctx-more')).toBeHidden();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/p5-orgform-1440x900.png` });
  });
});

// المرحلة 6 (التنقل والصقل): الأقسام على الهاتف قائمة مجمّعة بحسب المهمة خلف زر «الأقسام»، والشريط على الحاسب كما هو،
// والرد الناقص حالة فارغة هادئة لا رسالة عطل
test.describe('هاتف 390×844: التنقل', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('زر الأقسام يفتح القائمة المجمّعة واختيار قسم يطويها، بلا تمرير أفقي', async ({ page }) => {
    await openOrg(page);
    await page.getByRole('dialog', { name: /وزارة التجربة/ }).getByRole('button', { name: 'إغلاق' }).click();
    const toggle = page.locator('.la-nav-toggle');
    const nav = page.getByRole('navigation', { name: 'أقسام تطبيق القادة' });
    await expect(toggle).toContainText('الجهات');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(nav).toBeHidden();
    expect((await toggle.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await toggle.click();
    await expect(nav).toBeVisible();
    const groups = nav.locator('.la-tab-group');
    expect(await groups.count()).toBeGreaterThan(1);
    const nb = await nav.boundingBox();
    expect(nb.x + nb.width).toBeLessThanOrEqual(390);
    expect(await nav.evaluate((n) => n.scrollWidth <= n.clientWidth + 1)).toBe(true);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/p6-nav-open-390x844.png`, fullPage: true });
    await nav.getByRole('button', { name: 'المشاركون' }).click();
    await expect(nav).toBeHidden();
    await expect(toggle).toContainText('المشاركون');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  });
});

test.describe('حاسب 1440×900: التنقل', () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test('العمود الجانبي ظاهر بلا زر الأقسام', async ({ page }) => {
    await openOrg(page);
    await page.getByRole('dialog', { name: /وزارة التجربة/ }).getByRole('button', { name: 'إغلاق' }).click();
    await expect(page.locator('.la-nav-toggle')).toBeHidden();
    await expect(page.getByRole('navigation', { name: 'أقسام تطبيق القادة' })).toBeVisible();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/p6-nav-1440x900.png` });
  });
});
