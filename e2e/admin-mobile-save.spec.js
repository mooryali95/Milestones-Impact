// نموذج الجهة على الهاتف: زر الحفظ داخل الشاشة الظاهرة ويرسل الحفظ (المرحلة 1 من تصور الهاتف 2026-12-03).
// السبب الذي ثبت بإعادة الإنتاج: ارتفاع النافذة كان بالشاشة كاملة داخل غطاء لا يتمرر، فيُقص الرأس والشريط السفلي.
import { test, expect, devices } from '@playwright/test';
import { goSection, openLaNav } from './support/la-nav.js';

// E2E_ADMIN_URL للتطوير المحلي وحده حين يشغل المنفذ 4303 خادم جلسة أخرى، كما في admin-desktop-visual.spec.js
const ADMIN = process.env.E2E_ADMIN_URL || 'http://localhost:4303/';
// طبقة الهاتف (admin-app/src/mobile-ui.js): المراحل 3 و5 و6 مرئية تحت العلم وحده، فتُختبر بمالك شغّله؛
// والمرحلتان 1 و2 وتنبيه إعادة التحميل للجميع، فتُختبر بلا علم. والرجوع يغلق الورقة (المرحلة 4) تحت العلم على الهاتف وحده.
// وآخر الملف يثبت أن الهاتف بلا علم هو الواجهة القديمة
const ADMIN_USER = { name: 'مدير', email: 'a@x', role_id: 'admin' };
const OWNER = { name: 'مالك', email: 'o@x', role_id: 'admin', is_owner: true };
async function signIn(page, flag) {
  await page.goto(ADMIN);
  await page.evaluate(({ u, on }) => {
    sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: u, ts: Date.now() }));
    if (on) localStorage.removeItem(`mi_admin_mobile_ui:${u.email}`); else localStorage.setItem(`mi_admin_mobile_ui:${u.email}`, 'off');
  }, { u: flag ? OWNER : ADMIN_USER, on: !!flag });
  await page.reload();
  // السمة للهاتف وحده: على الحاسوب لا توضع ولو شُغّل العلم
  if (flag) await expect.poll(() => page.evaluate(() => document.documentElement.getAttribute('data-mobile-ui'))).toBe(page.viewportSize().width <= 640 ? 'on' : null);
}
const SHOTS = process.env.MOBILE_SHOTS_DIR;
const org = { id: 'o1', name: 'وزارة التجربة', short_name: 'وت', color: '#2C4148', invite_code: 'wt01', seats: 10, status: 'active', domains: [], stats: { total: 0, registered: 0, pending_approval: 0, active_week: 0 } };

async function openOrg(page, { flag = false } = {}) {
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
  await signIn(page, flag);
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  await goSection(page, 'الجهات');
  // في طبقة الهاتف «تحرير» زر ظاهر في بطاقة الجهة (المرحلة 5)، وخارجها في «إجراءات ▾» كما كان
  const direct = page.locator('[data-org]').getByRole('button', { name: /^تحرير جهة/ });
  await page.locator('[data-org]').first().waitFor();
  // طبقة الهاتف = العلم مع عرض الهاتف (PHONE_MQ: 640 فأقل)؛ يُختار الفرع من الإعداد لا من قراءة لحظية
  if (flag && page.viewportSize().width <= 640) { await expect(direct.first()).toBeVisible(); await direct.first().click(); }
  else {
    await page.locator('[data-org]').getByRole('button', { name: /^إجراءات: جهة/ }).first().click();
    await page.getByRole('menuitem', { name: 'تحرير' }).click();
  }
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
async function openSettings(page, { flag = false } = {}) {
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [], sessions: [], passkeys: [], users: [] } }));
  await page.route(/functions\/v1\/leaders-api/, (r) => r.fulfill({ json: { success: true, orgs: [], participants: [] } }));
  await signIn(page, flag);
  await page.locator('.dash-settings-btn').click();
  const d = page.locator('.settings-modal');
  await expect(d).toBeVisible();
  return d;
}

test.describe('هاتف 390×844: قواعد الهاتف العامة', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('الإعدادات ورقة بملء الشاشة، والخط 16 واللمس 44', async ({ page }) => {
    const d = await openSettings(page, { flag: true });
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
  test('الإعدادات لا تملأ الشاشة على الحاسب ولو شُغّل العلم', async ({ page }) => {
    const d = await openSettings(page, { flag: true });
    const box = await d.boundingBox();
    expect(box.width).toBeLessThanOrEqual(760);   // عرض نافذة «حسابي والدخول» منذ المرحلة الثانية (2027-01)
    expect(box.x).toBeGreaterThan(200); expect(box.x + box.width).toBeLessThan(1440 - 200);   // في الوسط لا على حافة
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/p3-settings-1440x900.png` });
  });
});

// المرحلة 4: حماية العمل. في طبقة الهاتف الرجوع يغلق الورقة لا الصفحة تحتها، ويسأل قبل أن يضيع تعديل، وإعادة التحميل محمية للجميع
const sheetMark = (page) => page.evaluate(() => window.history.state?.adminSheet ?? null);
test.describe('هاتف 390×844: الرجوع يغلق الورقة', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('الرجوع بلا تعديل يغلق النموذج ويبقي الشاشة', async ({ page }) => {
    await openOrg(page, { flag: true });
    const f = page.getByRole('dialog', { name: /وزارة التجربة/ });
    await expect(f).toBeVisible();
    const before = page.url();
    await expect.poll(() => sheetMark(page)).not.toBeNull();
    await page.goBack();
    await expect(f).toBeHidden();
    await expect.poll(() => page.url()).toBe(before);
    await expect(page.locator('[data-org]').first()).toBeVisible();
  });
  test('الرجوع مع تعديل يسأل، والإلغاء يبقي النموذج، والتأكيد يغلقه', async ({ page }) => {
    await openOrg(page, { flag: true });
    const f = page.getByRole('dialog', { name: /وزارة التجربة/ });
    await f.getByRole('textbox', { name: 'اسم الجهة *' }).fill('اسم معدل');
    const unload = await page.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; });
    expect(unload).toBe(true);
    await expect.poll(() => sheetMark(page)).not.toBeNull();
    await page.goBack();
    await expect(page.getByText('لديك تعديلات لم تُحفظ. إغلاق دون حفظ؟')).toBeVisible();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/p4-back-confirm-390x844.png` });
    await page.getByRole('button', { name: 'إلغاء' }).last().click();
    await expect(f).toBeVisible();
    await expect(f.getByRole('textbox', { name: 'اسم الجهة *' })).toHaveValue('اسم معدل');
    await expect.poll(() => sheetMark(page)).not.toBeNull();
    await page.goBack();
    await page.getByRole('button', { name: 'إغلاق دون حفظ' }).click();
    await expect(f).toBeHidden();
  });
  test('الرجوع يغلق ورقة الإعدادات', async ({ page }) => {
    const d = await openSettings(page, { flag: true });
    await expect.poll(() => sheetMark(page)).not.toBeNull();
    await page.goBack();
    await expect(d).toBeHidden();
    await expect(page.locator('.dash-settings-btn')).toBeVisible();
  });
});

test.describe('حاسب 1440×900: الرجوع كما كان', () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test('فتح النافذة لا يضيف قيدًا في سجل المتصفح ولو شُغّل العلم، وتنبيه إعادة التحميل يحمي التعديل', async ({ page }) => {
    await openOrg(page, { flag: true });
    const f = page.getByRole('dialog', { name: /وزارة التجربة/ });
    await expect(f).toBeVisible();
    expect(await sheetMark(page)).toBeNull();
    await f.getByRole('textbox', { name: 'اسم الجهة *' }).fill('اسم معدل');
    const unload = await page.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; });
    expect(unload).toBe(true);
    expect(await sheetMark(page)).toBeNull();
  });
});

// المرحلة 5 (الكثافة والمعمارية): شريط السياق سطر واحد على الهاتف، ونموذج الجهة يبدأ بالأساسيات،
// والأقسام النادرة مطوية بملخص قيمتها، والبرنامج والدفعة للقراءة، و«تحرير» ظاهر في بطاقة الجهة
test.describe('هاتف 390×844: الكثافة', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('الترويسة سطر واحد، وكل سياق في متناوله من «المزيد»', async ({ page }) => {
    await openOrg(page, { flag: true });
    const f = page.getByRole('dialog', { name: /وزارة التجربة/ });
    await expect(f).toBeVisible();
    await f.getByRole('button', { name: 'إغلاق' }).click();
    await expect(f).toBeHidden();
    // العلامة وحدها في الترويسة، والسياقات الستة الأخرى في «المزيد» مرة واحدة لكل منها
    const bar = page.locator('.adm-side');
    const tabs = bar.locator('.ctx-tab:visible');
    await expect(tabs).toHaveCount(1);
    expect((await bar.locator('.dash-header').boundingBox()).height).toBeLessThanOrEqual(61);
    const more = bar.locator('.la-nav-toggle');
    await expect(more).toHaveAttribute('aria-expanded', 'false');
    await more.click();
    const all = page.getByRole('dialog', { name: 'كل الأقسام' });
    for (const n of ['طلبات التواصل', 'مصفوفة التأثير', 'المخطِّط', 'SSPDF', 'زيارات الموقع', 'المنظومة']) await expect(all.getByRole('button', { name: n, exact: true })).toHaveCount(1);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/p5-ctx-open-390x844.png` });
    await all.getByRole('button', { name: 'طلبات التواصل', exact: true }).click();
    await expect(all).toHaveCount(0);
    await expect(more).toHaveAttribute('aria-expanded', 'false');
    await expect(page).toHaveURL(/#\/contacts/);
    await more.click();
    await expect(all.getByRole('button', { name: 'طلبات التواصل', exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(tabs).toHaveCount(1);
  });
  test('نموذج الجهة يبدأ بالأساسيات والنادرة مطوية بملخصها', async ({ page }) => {
    await openOrg(page, { flag: true });
    const f = page.getByRole('dialog', { name: /وزارة التجربة/ });
    // allTextContents لا ينتظر: قبل أن يرسم النموذج تعود قائمة فارغة، فالقراءة بالاستطلاع
    await expect.poll(async () => (await f.locator('.of-body > .of-sec h4').allTextContents()).slice(0, 3)).toEqual(['بيانات الجهة', 'مسؤول الجهة', 'الدعوة والانتساب']);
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
  test('العلم مشغّل والحاسوب كما كان: السياقات السبعة في القائمة بلا زر «المزيد»، و«تحرير» في القائمة، والنموذج بترتيبه القديم', async ({ page }) => {
    await openOrg(page, { flag: true });
    const f = page.getByRole('dialog', { name: /وزارة التجربة/ });
    await expect(f).toBeVisible();
    await expect(page.locator('.la-nav-toggle')).toHaveCount(0);
    await expect(page.locator('.og-edit')).toHaveCount(0);
    await expect(f.locator('.of-fold')).toHaveCount(0);
    await expect.poll(async () => (await f.locator('.of-body > .of-sec h4').allTextContents()).slice(0, 2)).toEqual(['بيانات الجهة', 'الهوية']);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/p5-orgform-1440x900.png` });
    // نافذة الجهة فوق القائمة: تُغلق أولًا، ثم المنصات الخمس في «كل الأقسام» واثنتان في العمود
    await page.keyboard.press('Escape');
    await expect(f).toHaveCount(0);
    const all = await openLaNav(page);
    await expect(page.locator('.ctx-bar .ctx-tab:visible')).toHaveCount(2);
    await expect(all.getByRole('region', { name: 'المنصات الأخرى' }).getByRole('button')).toHaveCount(5);
  });
});

// المرحلة 6 (التنقل والصقل): الأقسام على الهاتف قائمة مجمّعة بحسب المهمة خلف زر «الأقسام»، والشريط على الحاسب كما هو،
// والرد الناقص حالة فارغة هادئة لا رسالة عطل
test.describe('هاتف 390×844: التنقل', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('زر «المزيد» يفتح القائمة المجمّعة واختيار قسم يطويها، بلا تمرير أفقي', async ({ page }) => {
    await openOrg(page, { flag: true });
    await page.getByRole('dialog', { name: /وزارة التجربة/ }).getByRole('button', { name: 'إغلاق' }).click();
    const toggle = page.locator('.la-nav-toggle');
    const nav = page.getByRole('dialog', { name: 'كل الأقسام' });
    await expect(toggle).toHaveClass(/\bon\b/);   // «الجهات» ليست في الشريط السفلي، فالمضاء «المزيد»
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(nav).toBeHidden();
    expect((await toggle.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await toggle.click();
    await expect(nav).toBeVisible();
    const groups = nav.getByRole('region');
    await expect.poll(async () => await groups.count()).toBeGreaterThan(1);
    const nb = await nav.boundingBox();
    expect(nb.x + nb.width).toBeLessThanOrEqual(390);
    expect(await nav.evaluate((n) => n.scrollWidth <= n.clientWidth + 1)).toBe(true);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/p6-nav-open-390x844.png`, fullPage: true });
    await nav.getByRole('button', { name: 'الخبراء' }).click();
    await expect(nav).toBeHidden();
    await expect(page).toHaveURL(/#\/leaders\/experts/);
    await page.getByRole('navigation', { name: 'التنقل السريع' }).getByRole('button', { name: 'المشاركون' }).click();
    await expect(toggle).not.toHaveClass(/\bon\b/);
    await expect(page.getByRole('navigation', { name: 'التنقل السريع' }).getByRole('button', { name: 'المشاركون' })).toHaveAttribute('aria-current', 'page');
    await expect.poll(async () => await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  });
});

test.describe('حاسب 1440×900: التنقل', () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test('العمود الجانبي ظاهر بلا زر الأقسام ولو شُغّل العلم', async ({ page }) => {
    await openOrg(page, { flag: true });
    await page.getByRole('dialog', { name: /وزارة التجربة/ }).getByRole('button', { name: 'إغلاق' }).click();
    await expect(page.locator('.la-nav-toggle')).toHaveCount(0);
    await expect(page.getByRole('navigation', { name: 'أقسام تطبيق القادة' })).toBeVisible();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/p6-nav-1440x900.png` });
  });
});

// من أطفأ العلم على الهاتف: الواجهة القديمة كما هي، بلا شيء من طبقة الهاتف المرئية (المراحل 3 و5 و6)
test.describe('هاتف 390×844 لمن عاد إلى القديمة من الإعدادات', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('لا زر «المزيد» ولا «تحرير» ظاهر، والنموذج بترتيبه بلا طي', async ({ page }) => {
    await openOrg(page);
    await expect.poll(async () => await page.evaluate(() => document.documentElement.getAttribute('data-mobile-ui'))).toBeNull();
    const f = page.getByRole('dialog', { name: /وزارة التجربة/ });
    await expect(f).toBeVisible();
    await expect.poll(async () => (await f.locator('.of-body > .of-sec h4').allTextContents()).slice(0, 2)).toEqual(['بيانات الجهة', 'الهوية']);
    await expect(f.locator('.of-fold')).toHaveCount(0);
    await expect(f.getByText('بداية العقد')).toBeVisible();
    // الرجوع كما كان بلا علم: فتح النافذة لا يضيف قيدًا في سجل المتصفح
    expect(await sheetMark(page)).toBeNull();
    await f.getByRole('button', { name: 'إغلاق' }).click();
    await expect(f).toBeHidden();
    await expect(page.locator('.la-nav-toggle')).toHaveCount(0);
    await expect(page.locator('.og-edit')).toHaveCount(0);
    await expect(page.getByRole('navigation', { name: 'أقسام تطبيق القادة' })).toBeVisible();
    const all = await openLaNav(page);
    await expect(page.locator('.ctx-bar .ctx-tab:visible')).toHaveCount(2);
    await expect(all.getByRole('region', { name: 'المنصات الأخرى' }).getByRole('button')).toHaveCount(5);
    // تباين التلميح القديم باقٍ بلا علم
    const [light, base] = await page.evaluate(() => { const cs = getComputedStyle(document.body); return [cs.getPropertyValue('--ink-light').trim(), cs.getPropertyValue('--brand-muted-light').trim()]; });
    expect(light).toBe(base);
  });
  test('الإعدادات نافذة عائمة كما كانت، لا ورقة بملء الشاشة', async ({ page }) => {
    const d = await openSettings(page);
    await expect.poll(async () => await page.evaluate(() => document.documentElement.getAttribute('data-mobile-ui'))).toBeNull();
    const box = await d.boundingBox();
    expect(box.width).toBeLessThan(390);
    expect(box.height).toBeLessThan(844);
  });
});
