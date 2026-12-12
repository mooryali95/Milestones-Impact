// تطبيق مصفوفة التأثير matrix.sunkvalue.com — يُبنى من src/ ويُخدم بـ vite preview
import { test, expect } from '@playwright/test';

const BASE = 'http://localhost:4302';
const FN = /supabase\.co\/functions\/v1\/user-api/;

// يحاكي دالة user-api: إرسال الرمز، ثم التحقق وإصدار جلسة، ثم الحفظ.
async function mockUserApi(page, { failVerify = false } = {}) {
  const calls = [];
  await page.route(FN, async (route) => {
    const body = route.request().postDataJSON();
    calls.push(body);
    let res = { success: true };
    if (body.action === 'register-send') res = { success: true, mode: 'new' };
    if (body.action === 'verify') res = failVerify
      ? { success: false, message: 'رمز التحقق غير صحيح' }
      : { success: true, mode: 'new', token: 'test-token',
          registration: { id: 'r1', name: body.name, phone: body.phone, email: body.email, dates: {}, confirmed: {} } };
    if (body.action === 'get') res = { success: true, registration: {} };
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(res) });
  });
  // القراءات العامة للمحتوى
  await page.route(/supabase\.co\/rest\/v1\//, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  return calls;
}

async function register(page) {
  await page.goto(BASE + '/');
  await page.getByRole('button', { name: 'بدء الرحلة' }).first().click();
  await page.locator('#reg-name').fill('مستخدم الاختبار');
  await page.locator('#reg-phone').fill('0500000000');
  await page.locator('#reg-email').fill('user@example.com');
  await page.getByRole('button', { name: /إرسال رمز التحقق/ }).click();
  await page.locator('#reg-otp').fill('123456');
  await page.getByRole('button', { name: /تحقق/ }).click();
}

test('التسجيل يرفض البيانات غير الصحيحة قبل الاتصال بالخادم', async ({ page }) => {
  const calls = await mockUserApi(page);
  await page.goto(BASE + '/');
  await page.getByRole('button', { name: 'بدء الرحلة' }).first().click();
  await page.locator('#reg-phone').fill('123');
  await page.locator('#reg-email').fill('user@example.com');
  await page.getByRole('button', { name: /إرسال رمز التحقق/ }).click();
  await expect(page.getByText('الاسم مطلوب')).toBeVisible();
  await expect(page.getByText(/صيغة غير صحيحة/)).toBeVisible();
  expect(calls).toHaveLength(0);
});

test('التسجيل برمز التحقق يُدخل المستخدم إلى المصفوفة ويحفظ الجلسة', async ({ page }) => {
  const calls = await mockUserApi(page);
  await register(page);
  await expect(page.locator('.tabs')).toBeVisible();
  expect(calls.map((c) => c.action)).toEqual(expect.arrayContaining(['register-send', 'verify']));

  // إعادة التحميل تستعيد الجلسة بدل العودة للصفحة الأولى
  await page.reload();
  await expect(page.locator('.tabs')).toBeVisible();
});

test('رمز تحقق خاطئ يُظهر رسالة واضحة ولا يُدخل المستخدم', async ({ page }) => {
  await mockUserApi(page, { failVerify: true });
  await register(page);
  await expect(page.getByText('رمز التحقق غير صحيح')).toBeVisible();
  await expect(page.locator('.tabs')).toHaveCount(0);
});

test('انقطاع الشبكة أثناء التسجيل يُظهر رسالة بدل التجمد', async ({ page }) => {
  await page.route(FN, (r) => r.abort('internetdisconnected'));
  await page.goto(BASE + '/');
  await page.getByRole('button', { name: 'بدء الرحلة' }).first().click();
  await page.locator('#reg-name').fill('مستخدم');
  await page.locator('#reg-phone').fill('0500000000');
  await page.locator('#reg-email').fill('user@example.com');
  await page.getByRole('button', { name: /إرسال رمز التحقق/ }).click();
  await expect(page.getByText('خطأ في الاتصال بالخادم')).toBeVisible();
  await expect(page.getByRole('button', { name: /إرسال رمز التحقق/ })).toBeEnabled();
});

// جلسة محفوظة محليًا قبل تحميل الصفحة
async function seedSession(page, extra = {}) {
  await page.addInitScript((extra) => {
    localStorage.setItem('mi_local_session', JSON.stringify({
      user: { name: 'مستخدم', phone: '0500000000', email: 'user@example.com' },
      sessionId: 'r1', token: 'test-token', dates: {}, confirmed: {},
      submitted: false, reopenRequested: false, savedAt: Date.now(), ...extra,
    }));
  }, extra);
}

test('استعادة الجلسة تأخذ حالة الخطة من الخادم لا من النسخة المحلية', async ({ page }) => {
  await seedSession(page);
  await page.route(FN, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(
    { success: true, registration: { id: 'r1', name: 'مستخدم', phone: '0500000000', email: 'user@example.com', dates: {}, confirmed: {}, submitted: true } }) }));
  await page.route(/supabase\.co\/rest\/v1\//, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.goto(BASE + '/');
  await expect(page.locator('.tab', { hasText: 'النهائي' })).toBeVisible();
});

// عملية «مؤكَّدة» بلا تاريخ (save يخزن confirmed وحده): كان اسم الخلية لقارئ الشاشة ينسّق تاريخًا غير موجود فيرمي
// fmtGregorian(undefined) ويُفرغ المصفوفة كلها (مراجعة الجولة أ على visitor-2). الآن تُرسم الخلايا الست عشرة واسمها صادق.
test('عملية مؤكَّدة بلا تاريخ لا تُسقط المصفوفة، واسم خليتها «مؤكَّد، بلا موعد»', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await seedSession(page);
  await page.route(FN, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(
    { success: true, registration: { id: 'r1', name: 'مستخدم', phone: '0500000000', email: 'user@example.com', dates: {}, confirmed: { 'creation-1': true } } }) }));
  await page.route(/supabase\.co\/rest\/v1\//, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.goto(BASE + '/');
  // الاسم يتطلب حالة الخادم (confirmed)، فانتظاره يضمن أن العد بعده على الحالة التي كانت تُسقط الشجرة
  await expect(page.locator('.cell[data-proc="creation-1"]')).toHaveAttribute('aria-label', /: مؤكَّد، بلا موعد$/);
  await expect(page.locator('.cell')).toHaveCount(16);
  expect(errors).toEqual([]);
});

test('انتهاء الجلسة على الخادم يُخرج المستخدم برسالة', async ({ page }) => {
  await seedSession(page);
  await page.route(FN, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(
    { success: false, message: 'انتهت الجلسة، يرجى تسجيل الدخول مجددًا' }) }));
  await page.route(/supabase\.co\/rest\/v1\//, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.goto(BASE + '/');
  await expect(page.getByText(/انتهت الجلسة/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'بدء الرحلة' }).first()).toBeVisible();
});

// خلايا المصفوفة وشرائح الاقتراح أزرار بلوحة المفاتيح. كانت div وspan بنقرة فأرة
// وحدها، فمن لا يستعمل الفأرة لا يفتح عملية ولا يحدد موعدًا، وهي مهمة التطبيق
// الوحيدة (WCAG 2.1.1). والنافذة تأخذ التركيز عند فتحها وتعيده إلى الخلية عند إغلاقها.
test('تحديد موعد عملية بلوحة المفاتيح وحدها: من الخلية إلى الحفظ ثم العودة إليها', async ({ page }) => {
  await seedSession(page);
  const calls = await mockUserApi(page);
  await page.goto(BASE + '/');
  await expect(page.locator('.tabs')).toBeVisible();

  const focused = () => page.evaluate(() => {
    const el = document.activeElement;
    return { cls: el.className, role: el.getAttribute('role'), label: el.getAttribute('aria-label'), type: el.type || '', text: el.textContent.trim().slice(0, 40) };
  });
  const tabUntil = async (match, max = 60, key = 'Tab') => {
    for (let i = 0; i < max; i++) {
      await page.keyboard.press(key);
      if (match(await focused())) return focused();
    }
    throw new Error(`لم يصل التركيز بـ ${key}: ${JSON.stringify(await focused())}`);
  };

  // الخلية الأولى: زر اسمه العملية وحال موعدها
  const cell = await tabUntil((f) => /\bcell\b/.test(f.cls));
  expect(cell.role).toBe('button');
  expect(cell.label).toMatch(/^.+: بلا موعد$/);
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect.poll(async () => await page.evaluate(() => document.activeElement.getAttribute('role'))).toBe('dialog');

  await tabUntil((f) => f.type === 'date');
  await page.locator(':focus').fill('2099-03-15');
  await tabUntil((f) => f.text === 'حفظ', 5, 'Shift+Tab');
  await page.keyboard.press('Enter');
  await expect.poll(() => calls.filter((c) => c.action === 'save').length).toBe(1);
  expect(Object.values(calls.find((c) => c.action === 'save').fields.dates)).toEqual(['2099-03-15']);

  // Esc يغلق، والتركيز يعود إلى الخلية نفسها وقد صار اسمها يحمل الموعد
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  const back = await focused();
  expect(back.cls).toMatch(/\bcell\b/);
  expect(back.label).toMatch(/: محدد، /);

  // شرائح الاقتراح والعمليات الباقية تحت المصفوفة: أزرار تُفتح بلوحة المفاتيح أيضًا
  await expect(page.locator('.missing-chip').first()).toBeVisible();
  for (const el of await page.locator('.smart-chip, .missing-chip').all()) {
    await expect(el).toHaveAttribute('role', 'button');
    await expect(el).toHaveAttribute('tabindex', '0');
  }
  await tabUntil((f) => f.cls.includes('missing-chip'));
  await page.keyboard.press('Enter');
  await expect(dialog).toBeVisible();
});

// رابطٌ مشترَك إلى تبويب: يُفتح عليه، ورجوعٌ واحد يغادر التطبيق.
// كان تأثير الكتابة يعمل في تصيير الاعتماد نفسه فيرى التبويب القديم:
// يستبدل المدخل بـ #/matrix ثم يدفع #/schedule — فالرجوع يهبط على
// المصفوفة بدل مغادرة الموقع، وهو فخّ الرجوع الذي وُجد الخطّاف ليرفعه.
test('الرابط المشترَك إلى تبويب يُفتح عليه، والرجوع منه يغادر التطبيق', async ({ page, context }) => {
  await mockUserApi(page);
  await register(page);
  await expect(page.locator('.tabs')).toBeVisible();

  // تبويبٌ جديد يشارك الجلسة ولا يشارك تاريخ التصفّح — كمن يفتح رابطاً أُرسل إليه
  page = await context.newPage();
  await mockUserApi(page);
  await page.goto('about:blank');
  await page.goto(BASE + '/#/schedule');
  await expect(page.locator('.tab.on')).toHaveText('الجدول');
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#/schedule');
  // مدخلان فقط: الصفحة السابقة والرابط — لا مدخل زائد لتبويبٍ لم يُزَر
  await expect.poll(async () => await page.evaluate(() => history.length)).toBe(2);

  await page.goBack();
  await expect(page).toHaveURL('about:blank');
});

// شاشات المصادقة تملأ النافذة. كانت min-height معلنة مرّتين:
// 100vh ثم -webkit-fill-available، والثانية تغلب، وكروم يحسبها stretch
// فتنهار الشاشة إلى ارتفاع محتواها — نحو نصف النافذة — عند كل عرض.
for (const [w, h] of [[1280, 950], [1440, 900], [390, 844]]) {
  test(`شاشة التسجيل تملأ النافذة عند ${w}×${h}`, async ({ page }) => {
    await mockUserApi(page);
    await page.setViewportSize({ width: w, height: h });
    await page.goto(BASE + '/');
    await page.getByRole('button', { name: 'بدء الرحلة' }).first().click();
    const box = await page.locator('.auth-screen').boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(h - 1);
  });
}

// شرائح المسارات على اللوحة الداكنة تُقرأ (WCAG AA: 4.5:1 للنصّ الصغير).
// كانت بلون المسار نفسه — درجات جرافيت على أرضية جرافيت — من 1.01:1 إلى 2.35:1.
test('شرائح المسارات في لوحة الدخول تجتاز التباين', async ({ page }) => {
  await mockUserApi(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(BASE + '/');
  await page.getByRole('button', { name: 'بدء الرحلة' }).first().click();
  const ratios = await page.evaluate(() => {
    const lum = (c) => c.match(/[\d.]+/g).slice(0, 3).map(Number)
      .map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; })
      .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
    const bg = getComputedStyle(document.querySelector('.auth-left')).backgroundColor;
    return [...document.querySelectorAll('.auth-left-track')].map((el) => {
      const [a, b] = [lum(getComputedStyle(el).color), lum(bg)];
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    });
  });
  expect(ratios).toHaveLength(4);
  for (const r of ratios) expect(r).toBeGreaterThanOrEqual(4.5);
});

// «إعادة إرسال» لا تبعث بريداً في كل ضغطة. كان otpLastSent يُكتب في أربعة
// مواضع ولا يُقرأ في أيٍّ منها، فالمهلة المعلنة (60 ثانية) لم توجد:
// إحدى عشرة ضغطة كانت تعني أحد عشر بريداً من حصّة الإرسال.
test('زرّ إعادة الإرسال ينتظر المهلة ولا يبعث بريداً في كل ضغطة', async ({ page }) => {
  await page.clock.install();
  const calls = await mockUserApi(page);
  await page.goto(BASE + '/');
  await page.getByRole('button', { name: 'بدء الرحلة' }).first().click();
  await page.locator('#reg-name').fill('مستخدم الاختبار');
  await page.locator('#reg-phone').fill('0500000000');
  await page.locator('#reg-email').fill('user@example.com');
  await page.getByRole('button', { name: /إرسال رمز التحقق/ }).click();
  await expect(page.locator('#reg-otp')).toBeVisible();

  const resend = page.getByRole('button', { name: /إعادة/ });
  await expect(resend).toBeDisabled();
  await expect(resend).toHaveText(/بعد \d+ ثانية/);
  for (let i = 0; i < 10; i++) await resend.click({ force: true });
  await expect.poll(() => calls.filter((c) => c.action === 'register-send').length).toBe(1);

  // وبعد المهلة يعود الزرّ ويُرسل مرّة واحدة، ثم تبدأ مهلةٌ جديدة
  await page.clock.fastForward(61_000);
  await expect(resend).toBeEnabled();
  await expect(resend).toHaveText('↻ إعادة إرسال');
  await resend.click();
  await expect.poll(() => calls.filter((c) => c.action === 'register-send').length).toBe(2);
  await expect(resend).toBeDisabled();
});

// «دخول الإدارة» يُنقر عند 1280×720 ويقود إلى لوحة الإدارة الموحّدة (#/matrix):
// كان مؤشّر التمرير الزخرفيّ يغطّيه على هذا المقاس، والإدارة الآن هناك لا هنا.
test('زرّ دخول الإدارة يُنقر عند 1280×720 ويقود إلى اللوحة الموحّدة', async ({ page }) => {
  await page.route(/supabase\.co\//, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.route(/admin\.sunkvalue\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<p id="moved">admin</p>' }));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(BASE + '/');
  await page.getByRole('button', { name: /دخول الإدارة/ }).click({ timeout: 5000 });
  await page.waitForURL(/admin\.sunkvalue\.com\/#\/matrix/);
});

test('الشعار في لوحة الدخول موسَّط مع النص تحته', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto(BASE + '/');
  await page.getByText('بدء الرحلة').first().click();
  const d = await page.evaluate(() => {
    const img = document.querySelector('.auth-left-content img').getBoundingClientRect();
    const box = document.querySelector('.auth-left-content').getBoundingClientRect();
    return Math.abs((img.left + img.width / 2) - (box.left + box.width / 2));
  });
  expect(d).toBeLessThan(3);
});

for (const [w, h] of [[360, 640], [390, 844], [1280, 720]]) {
  test(`صفحة الهبوط عند ${w}×${h}: لا شيء تحت الشريط العلوي ولا تراكب أسفلها`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(BASE + '/');
    await page.waitForTimeout(1200);
    const r = await page.evaluate(() => {
      const box = (s) => document.querySelector(s).getBoundingClientRect();
      return { nav: box('.lp-topnav').bottom, eyebrow: box('.lp-hero-logo').top,
        admin: box('.lp-btn-admin').bottom, hint: box('.lp-scroll-hint').top };
    });
    expect(r.eyebrow).toBeGreaterThanOrEqual(r.nav);
    expect(r.admin).toBeLessThanOrEqual(r.hint);
  });

  // العلامة المؤيَّدة: رمز المصفوفة واسمها أولًا، وشعار المنظومة الأم رابطًا في آخر الشريط على الحاسوب وحده، بلا فيض أفقي
  test(`شريط الهبوط عند ${w}: العلامة الفرعية أولًا وشعار المنظومة الأم في آخره`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(BASE + '/');
    const nav = page.locator('.lp-topnav');
    await expect(nav.locator('.lp-topnav-brand')).toHaveText('مصفوفة التأثير');
    await expect(nav.getByRole('link', { name: /للقادة/ })).toBeVisible();
    await expect(nav.getByRole('link', { name: /المنظومة الأم ←/ })).toBeVisible();
    // الشعار المخفي على الهاتف يخرج من شجرة الإتاحة، فيُطلب بصنفه وتُفحص تسميته
    const master = nav.locator('a.topbar-mi');
    await expect(master).toHaveCount(1);
    await expect(master).toHaveAttribute('aria-label', 'Milestone Impact — المنظومة الأم (يفتح في تبويب جديد)');
    await expect(master).toHaveAttribute('href', /^https:\/\//);
    await expect(master).toHaveAttribute('target', '_blank');
    await expect(master).toHaveAttribute('rel', 'noopener');
    if (w >= 1024) await expect(master).toBeVisible(); else await expect(master).toBeHidden();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(w);
  });
}

test('شريط التطبيق بعد الدخول: رمز المصفوفة واسمها يعيدان إلى المصفوفة، وشعار المنظومة الأم آخره على الحاسوب', async ({ page }) => {
  await mockUserApi(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await register(page);
  const nav = page.locator('nav.nav');
  const home = nav.getByRole('button', { name: 'مصفوفة التأثير، الصفحة الرئيسية' });
  await expect(home).toBeVisible();
  const master = nav.getByRole('link', { name: 'Milestone Impact — المنظومة الأم (يفتح في تبويب جديد)' });
  await expect(master).toBeVisible();
  await expect(master).toHaveAttribute('target', '_blank');
  // الشعار بعد «خروج» في ترتيب التركيز، والعلامة الفرعية قبل التبويبات
  const order = await nav.locator('a, button').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') || e.textContent.trim()));
  expect(order[0]).toBe('مصفوفة التأثير، الصفحة الرئيسية');
  expect(order.slice(-2)).toEqual(['خروج', 'Milestone Impact — المنظومة الأم (يفتح في تبويب جديد)']);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(master).toBeHidden();
  await expect(home).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
