// شاشة دخول الإدارة: مشهد العلامة ثم ورقة النموذج على 1280 و390، ولا تمرير أفقي على 320 والهاتف العرضي والتكبير 200%،
// وفحص axe للتباين والتسميات في الفاتح والداكن، وحالات الإرسال والخطأ والرمز وانتهاء الجلسة. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';

const AXE = require.resolve('axe-core/axe.min.js');
const BASE = 'http://localhost:4303/';
const SENT = 'إن كان البريد مسجّلًا فسيصله رمز الدخول خلال دقيقة';
const LONG = 'first.second.department.projects@very-long-organization-name.example.com';

async function axe(page) {
  await page.addScriptTag({ path: AXE });
  return page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
    return r.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join(' | ')}`);
  });
}
const hScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const noHScroll = (page) => expect.poll(() => hScroll(page)).toBeLessThanOrEqual(0);
const cleanAxe = (page) => expect.poll(() => axe(page)).toEqual([]);
const answer = (page, json = { success: true, message: SENT }) => page.route(/supabase\.co\/functions\/v1\//, (route) => route.fulfill({ json }));
const toCode = async (page, email = 'admin@example.com') => {
  await page.getByLabel('البريد الإلكتروني').fill(email);
  await page.getByRole('button', { name: 'أرسل رمز الدخول' }).click();
  await expect(page.getByRole('heading', { name: 'أدخل الرمز' })).toBeVisible();
};

for (const [width, height] of [[1280, 800], [390, 844]]) {
  test(`دخول الإدارة على ${width}: العناصر ظاهرة، ولا تمرير أفقي، وaxe نظيف`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await answer(page);
    await page.goto(BASE);
    const phone = width < 641;
    await expect(page.getByRole('heading', { name: /لوحة الإدارة/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'تسجيل الدخول' })).toBeVisible();
    await expect(page.getByText(phone ? 'بمفتاح المرور، أو برمز يصل بريدك' : 'رمز يصل بريدك، بلا كلمة مرور')).toBeVisible();
    await expect(page.getByLabel('البريد الإلكتروني')).toBeVisible();
    await expect(page.getByRole('button', { name: 'أرسل رمز الدخول' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'ادخل بمفتاح المرور' })).toBeVisible();
    // فعل ذهبي واحد في الشاشة: مفتاح المرور على الهاتف، ورمز البريد على الحاسوب
    await expect(page.locator('.lgn-go')).toHaveCount(1);
    await expect(page.locator('.lgn-go')).toHaveText(phone ? 'ادخل بمفتاح المرور' : 'أرسل رمز الدخول');
    // المساعدة مطوية ثم تُفتح بنصها
    await expect(page.getByText(/ابحث عن رسالة الرمز/)).toBeHidden();
    await page.getByText('تعذّر الدخول؟').click();
    const help = page.locator('.lgn-help p');
    await expect(help).toBeVisible();
    // كل حالة إلى ما ينفعها: المفتاح والتطبيق إلى الاستعادة في شاشة الرمز، ومن فقد بريده إلى المالك لأن الاستعادة لا تعمل له
    await expect(help).toContainText('ومن فعّل تطبيق المصادقة يُدخل رمزه بعد رمز البريد، ومن جعل دخوله بمفتاح المرور وحده لا يصله رمز.');
    await expect(help).toContainText('وإن فقدت مفتاح المرور أو تطبيق المصادقة فاطلب الاستعادة من شاشة الرمز بعد إدخال بريدك.');
    await expect(help).toContainText('وإن فقدت بريدك نفسه فتواصل مع مالك اللوحة.');
    await noHScroll(page);
    await page.getByText('تعذّر الدخول؟').click();
    // النموذج في المنتصف عموديًا بجانب المشهد على الحاسوب، وعلى الهاتف بعرض الشاشة تحته
    const form = await page.locator('.lgn-form').boundingBox();
    const scene = await page.locator('.lgn-scene').boundingBox();
    expect(scene.y).toBe(0);
    if (phone) {
      expect(form.width).toBeGreaterThan(width - 60);
      expect(scene.width).toBe(width);
      expect(scene.height).toBeLessThan(260);
      expect(form.y).toBeGreaterThanOrEqual(scene.y + scene.height);
    } else {
      expect(form.width).toBeLessThanOrEqual(400);
      expect(Math.abs(form.y + form.height / 2 - height / 2)).toBeLessThan(40);
      expect(scene.height).toBe(height);
      expect(form.x + form.width).toBeLessThan(scene.x);
    }
    // الشريك في لوحة الإدارة القيمة الغارقة وحدها، برابطها في نافذة جديدة وشعارها
    await expect(page.getByRole('link')).toHaveCount(1);
    const a = page.getByRole('link', { name: /القيمة الغارقة/ });
    await expect(a).toBeVisible();
    await expect(a).toHaveAttribute('href', 'https://sunkvalue.com');
    await expect(a).toHaveAttribute('target', '_blank');
    await expect(a).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(page.getByText(/منظومة|Manzoma/)).toHaveCount(0);
    await expect.poll(() => a.locator('.lgn-sv').evaluate(async (el) => {
      const s = getComputedStyle(el);
      const url = /url\("?([^")]+)"?\)/.exec(s.maskImage || s.webkitMaskImage)?.[1];
      const img = new Image(); img.src = url; await img.decode();
      return new URL(url).pathname.endsWith('sunkvalue-white.svg') && img.naturalWidth > 0;
    })).toBe(true);
    await expect.poll(() => page.locator('.lgn-logo').evaluate((i) => i.complete && i.naturalWidth > 0)).toBe(true);
    await cleanAxe(page);

    // خطوة الرمز: فعل ذهبي واحد، ورد الخادم المحايد كما هو، والعودة إلى البريد
    await toCode(page);
    await expect(page.locator('.lgn-go')).toHaveCount(1);
    await expect(page.locator('.lgn-go')).toHaveText('ادخل');
    await expect(page.getByRole('status').filter({ hasText: SENT })).toBeVisible();
    await expect(page.getByText(/أرسلناه|تم إرسال/)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'فقدت مفتاح المرور أو تطبيق المصادقة؟' })).toBeVisible();
    await expect(page.getByLabel('الرمز من 6 أرقام')).toBeFocused();
    // المساعدة نفسها هنا، بلا إعادة ما يقوله زر الاستعادة الظاهر تحتها
    await page.getByText('لم يصلك الرمز؟').click();
    await expect(page.locator('.lgn-help p')).toContainText('الرسائل غير المرغوبة');
    await expect(page.locator('.lgn-help p')).toContainText('ومن جعل دخوله بمفتاح المرور وحده لا يصله رمز.');
    await expect(page.locator('.lgn-help p')).not.toContainText('شاشة الرمز');
    await page.getByText('لم يصلك الرمز؟').click();
    // ستة أرقام بستة أسطر: لا ينزلق النص داخل الحقل عند السادس
    await page.getByLabel('الرمز من 6 أرقام').pressSequentially('482731');
    await expect(page.getByLabel('الرمز من 6 أرقام')).toHaveValue('482731');
    await expect.poll(() => page.locator('#loginCode').evaluate((i) => i.scrollLeft)).toBe(0);
    await noHScroll(page);
    await cleanAxe(page);
    await page.getByRole('button', { name: 'غيّر البريد' }).click();
    await expect(page.getByLabel('البريد الإلكتروني')).toHaveValue('admin@example.com');
  });
}

test('حالات الإرسال: الزر معطل بنص الإرسال ثم شاشة الرمز، والخطأ يظهر تنبيهًا', async ({ page }) => {
  let fail = true;
  await page.route(/supabase\.co\/functions\/v1\//, async (route) => {
    await new Promise((r) => setTimeout(r, 300));
    await route.fulfill({ json: fail ? { success: false, message: 'البريد غير مسجّل' } : { success: true } });
  });
  await page.goto(BASE);
  await page.getByLabel('البريد الإلكتروني').fill('admin@example.com');
  await page.getByRole('button', { name: 'أرسل رمز الدخول' }).click();
  await expect(page.getByRole('button', { name: 'نرسل الرمز…' })).toBeDisabled();
  await expect(page.getByRole('alert')).toHaveText('البريد غير مسجّل');
  fail = false;
  await page.getByRole('button', { name: 'أرسل رمز الدخول' }).click();
  await expect(page.getByLabel('الرمز من 6 أرقام')).toBeVisible();
  await expect(page.getByText('admin@example.com')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('خطوة الرمز: خطأ الرمز على خانته، ثم رمز التطبيق، ورد طلب الاستعادة في سطر الحالة', async ({ page }) => {
  await page.route(/supabase\.co\/functions\/v1\//, (route) => {
    const b = route.request().postDataJSON();
    const json = b.action === 'login-verify'
      ? (b.code === '111111' ? { success: false, code: 'need_totp', message: 'أدخل الرمز من تطبيق المصادقة لإكمال الدخول' } : { success: false, message: 'الرمز غير صحيح' })
      : { success: true, message: b.action === 'recovery-request' ? 'أُبلغ المالك ليعيد وصولك' : SENT };
    return route.fulfill({ json });
  });
  await page.goto(BASE);
  await toCode(page);
  const code = page.getByLabel('الرمز من 6 أرقام');
  await code.fill('000000');
  await page.getByRole('button', { name: 'ادخل', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('الرمز غير صحيح');
  await expect(code).toHaveAttribute('aria-invalid', 'true');
  await expect(code).toBeFocused();
  await code.fill('111111');
  await page.getByRole('button', { name: 'ادخل', exact: true }).click();
  await expect(page.getByLabel('رمز تطبيق المصادقة')).toBeFocused();
  await expect(page.locator('.lgn-note[role="status"]')).toHaveText('أدخل الرمز من تطبيق المصادقة لإكمال الدخول');
  await page.getByRole('button', { name: 'فقدت مفتاح المرور أو تطبيق المصادقة؟' }).click();
  await expect(page.locator('.lgn-note[role="status"]')).toHaveText('أُبلغ المالك ليعيد وصولك');
  await cleanAxe(page);
});

test('انتهاء الجلسة: العنوان والسبب تنبيه واحد فوق اللوحة، والبريد مكتوب', async ({ page }) => {
  await answer(page, { success: false, code: 'session', message: 'انتهت الجلسة' });
  await page.addInitScript(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'م', email: 'you@example.com', role_id: 'admin' }, ts: Date.now() })));
  await page.goto(BASE);
  const re = page.getByRole('dialog', { name: 'انتهت الجلسة' });
  await expect(re.getByRole('alert')).toHaveCount(1);
  await expect(re.getByRole('alert').getByRole('heading')).toHaveText('انتهت جلستك');
  await expect(re.getByRole('alert')).toContainText('ادخل من جديد لتكمل. ما كتبته باقٍ كما هو، فأعد حفظه بعد الدخول.');
  await expect(re.getByText('تسجيل الدخول')).toHaveCount(0);
  await expect(re.getByLabel('البريد الإلكتروني')).toHaveValue('you@example.com');
  await expect(re.locator('.lgn-go')).toHaveCount(1);
  await cleanAxe(page);
});

// 640×400 هي 1280×800 بتكبير 200%
for (const [name, width, height] of [['320', 320, 568], ['الهاتف العرضي 844×390', 844, 390], ['التكبير 200%', 640, 400]]) {
  test(`${name}: لا تمرير أفقي، والبريد الطويل ينكسر، والفعل يُرى`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await answer(page);
    await page.goto(BASE);
    await expect(page.locator('.lgn-go')).toBeInViewport({ ratio: 1 });
    await noHScroll(page);
    if (width > height) {
      // المشهد بجانب النموذج لا فوقه، والشريك ظاهر معه
      const scene = await page.locator('.lgn-scene').boundingBox();
      expect((await page.locator('.lgn-form').boundingBox()).y).toBeLessThan(60);
      expect(scene.height).toBe(height);
      await expect(page.getByRole('link', { name: /القيمة الغارقة/ })).toBeInViewport({ ratio: 1 });
    }
    await toCode(page, LONG);
    await expect(page.locator('.lgn-sub bdi')).toHaveText(LONG);
    await noHScroll(page);
    const form = await page.locator('.lgn-form').boundingBox();
    const mail = await page.locator('.lgn-sub bdi').boundingBox();
    expect(mail.x).toBeGreaterThanOrEqual(form.x - 1);
    expect(mail.x + mail.width).toBeLessThanOrEqual(form.x + form.width + 1);
  });
}

test.describe('الداكن على الهاتف وتقليل الحركة', () => {
  test.use({ viewport: { width: 390, height: 844 }, colorScheme: 'dark', reducedMotion: 'reduce' });
  test('الورقة داكنة بتباين سليم في الخطوتين، ولا حركة', async ({ page }) => {
    await answer(page);
    await page.goto(BASE);
    await expect(page.getByRole('heading', { name: 'تسجيل الدخول' })).toBeVisible();
    await expect.poll(() => page.locator('.lgn').evaluate((el) => { const n = getComputedStyle(el).backgroundColor.match(/[\d.]+/g).slice(0, 3).map(Number); return Math.max(...n) <= 1 ? Math.max(...n) * 255 : Math.max(...n); })).toBeLessThan(90);
    await expect.poll(() => page.locator('.lgn-dot').evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
    await cleanAxe(page);
    await toCode(page);
    await cleanAxe(page);
  });
});

test('التركيز ظاهر: سطر الخانة يثخن ويتغير لونه، والأزرار بإطار', async ({ page }) => {
  await answer(page);
  await page.goto(BASE);
  const mail = page.getByLabel('البريد الإلكتروني');
  const line = () => mail.evaluate((el) => { const s = getComputedStyle(el); return `${s.borderBottomColor} ${s.borderBottomWidth} ${s.boxShadow}`; });
  await expect(mail).toBeFocused();
  await expect.poll(line).toBe('rgb(169, 122, 46) 2px none');
  // بين البريد والزر خانة «ابقني داخلًا للاطلاع»
  await page.keyboard.press('Tab');
  await expect(page.getByRole('checkbox', { name: /ابقني داخلًا/ })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'أرسل رمز الدخول' })).toBeFocused();
  await expect.poll(line).toMatch(/ 1px none$/);
  await expect.poll(() => page.locator('.lgn-go').evaluate((el) => { const s = getComputedStyle(el); return `${s.outlineStyle} ${s.outlineWidth}`; })).toBe('solid 2px');
  // الخانة الخاطئة: لون الخطأ في الحالين، ويثخن سطرها عند التركيز
  await mail.fill('bad');
  await mail.press('Enter');
  await expect(mail).toHaveAttribute('aria-invalid', 'true');
  await expect.poll(line).toBe('rgb(168, 50, 45) 3px none');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'أرسل رمز الدخول' })).toBeFocused();
  await expect.poll(line).toBe('rgb(168, 50, 45) 1px none');
  // وخانات الرمز كذلك
  await toCode(page);
  const code = page.getByLabel('الرمز من 6 أرقام');
  const dash = () => code.evaluate((el) => { const s = getComputedStyle(el); return `${/rgb\([^)]+\)/.exec(s.backgroundImage)?.[0]} ${s.backgroundSize.split(' ').pop()}`; });
  await expect.poll(dash).toBe('rgb(169, 122, 46) 2px');
  await code.press('Enter');
  await expect.poll(dash).toBe('rgb(168, 50, 45) 3px');
  await page.keyboard.press('Tab');
  await expect.poll(dash).toBe('rgb(168, 50, 45) 1px');
});

// نصف شاشة 1920 (960) وما حولها: كانت «لوحة الإدارة» تنكسر سطرين فيلاصق المعيّن سطرها الثاني
for (const [width, height] of [[861, 700], [900, 700], [960, 1000], [1000, 800]]) {
  test(`عرض ${width}: العنوان والشراكة في سطر واحد داخل المشهد، والمعيّن تحت العنوان`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(BASE);
    await expect(page.getByLabel('البريد الإلكتروني')).toBeVisible();
    const rows = (sel) => page.locator(sel).evaluate((el) => { const x = document.createRange(); x.selectNodeContents(el.firstChild); return x.getClientRects().length; });
    await expect.poll(() => rows('.lgn-line')).toBe(1);
    await expect.poll(() => rows('.lgn-partner span')).toBe(1);
    await expect.poll(() => rows('.lgn-partner b')).toBe(1);
    const scene = await page.locator('.lgn-scene').boundingBox();
    expect((await page.locator('.lgn-partner b').boundingBox()).x).toBeGreaterThan(scene.x + 24);
    const small = await page.locator('.lgn-line small').boundingBox();
    await expect.poll(async () => (await page.locator('.lgn-dot').boundingBox()).y - small.y - small.height).toBeGreaterThan(24);
    await noHScroll(page);
  });
}

for (const [width, height] of [[568, 320], [560, 500], [620, 400], [621, 400]]) {
  test(`الهاتف العرضي ${width}×${height}: اسم الشريك كامل داخل المشهد`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(BASE);
    const b = page.locator('.lgn-partner b');
    await expect(b).toBeInViewport({ ratio: 1 });
    const scene = await page.locator('.lgn-scene').boundingBox();
    expect((await b.boundingBox()).x).toBeGreaterThanOrEqual(scene.x + 12);
    await noHScroll(page);
  });
}

test('هاتف عرضي 667×375: رد طلب الاستعادة يُرى بعد الضغط، ولا يقفز النموذج في انتظاره', async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 375 });
  let release;
  const held = new Promise((r) => { release = r; });
  await page.route(/supabase\.co\/functions\/v1\//, async (route) => {
    const { action } = route.request().postDataJSON();
    if (action === 'recovery-request') await held;
    await route.fulfill({ json: action === 'login-verify' ? { success: false, code: 'need_totp', message: 'أدخل الرمز من تطبيق المصادقة لإكمال الدخول' }
      : { success: true, message: action === 'recovery-request' ? 'أُبلغ المالك ليعيد وصولك' : SENT } });
  });
  await page.goto(BASE);
  await toCode(page);
  await page.getByLabel('الرمز من 6 أرقام').fill('111111');
  await page.getByRole('button', { name: 'ادخل', exact: true }).click();
  await expect(page.getByLabel('رمز تطبيق المصادقة')).toBeFocused();
  const note = page.locator('.lgn-note[role="status"]');
  const gap = () => page.evaluate(() => document.getElementById('loginCode').getBoundingClientRect().top - document.querySelector('.lgn-form').getBoundingClientRect().top);
  const before = await gap();
  await page.getByRole('button', { name: 'فقدت مفتاح المرور أو تطبيق المصادقة؟' }).click();
  await expect(note).toHaveText('');
  await expect.poll(async () => Math.abs(await gap() - before)).toBeLessThan(1);
  await expect(note).not.toBeInViewport();
  release();
  await expect(note).toHaveText('أُبلغ المالك ليعيد وصولك');
  await expect(note).toBeInViewport({ ratio: 1 });
});

test('البريد القصير على 320 يبقى كلمة واحدة، وسطور الرمز الفارغة بتباين 3 إلى 1 في الفاتح والداكن', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await answer(page);
  await page.goto(BASE);
  await toCode(page, 'you@example.com');
  await expect.poll(async () => (await page.locator('.lgn-sub bdi').boundingBox()).height).toBeLessThan(40);
  await page.getByRole('heading', { name: 'أدخل الرمز' }).click();
  await expect(page.getByLabel('الرمز من 6 أرقام')).not.toBeFocused();
  // اللون كما يرسمه المتصفح: يُدهن على لوحة فوق لون الورقة ثم يُقرأ
  const ratio = () => page.evaluate(() => {
    const paint = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const lum = (...layers) => {
      layers.forEach((c) => { paint.fillStyle = c; paint.fillRect(0, 0, 1, 1); });
      const [r, g, b] = [...paint.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const paper = getComputedStyle(document.querySelector('.lgn')).backgroundColor;
    const dash = /gradient\(90deg, ((?:color|rgba?)\([^)]+\))/.exec(getComputedStyle(document.getElementById('loginCode')).backgroundImage)[1];
    const [a, b] = [lum(paper), lum(paper, dash)].sort((x, y) => y - x);
    return (a + 0.05) / (b + 0.05);
  });
  await expect.poll(ratio).toBeGreaterThanOrEqual(3);
  const light = await page.locator('.lgn').evaluate((el) => getComputedStyle(el).backgroundColor);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => page.locator('.lgn').evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe(light);
  await expect.poll(ratio).toBeGreaterThanOrEqual(3);
});

for (const width of [390, 1280]) {
  test(`خطأ مفتاح المرور على ${width}: تحت زره لا تحت خانة البريد`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await answer(page, { success: false, message: 'تعذّر بدء مفتاح المرور' });
    await page.goto(BASE);
    const key = page.getByRole('button', { name: 'ادخل بمفتاح المرور' });
    await key.click();
    await expect(page.getByRole('alert')).toHaveText('تعذّر بدء مفتاح المرور');
    await expect(page.getByRole('alert')).toHaveCount(1);
    const [k, a] = [await key.boundingBox(), await page.getByRole('alert').boundingBox()];
    expect(a.y - k.y - k.height).toBeGreaterThanOrEqual(0);
    expect(a.y - k.y - k.height).toBeLessThan(20);
    await expect(page.getByLabel('البريد الإلكتروني')).not.toHaveAttribute('aria-invalid', 'true');
  });
}

test('مهلة الإعادة بمعدود صحيح، وانتظار رد الإعادة لا يحرّك النموذج', async ({ page }) => {
  await page.clock.install();
  let hold = Promise.resolve();
  await page.route(/supabase\.co\/functions\/v1\//, async (route) => { await hold; await route.fulfill({ json: { success: true, message: SENT } }); });
  await page.goto(BASE);
  await toCode(page);
  const down = async (n) => { for (let i = 0; i < n; i += 1) await page.clock.runFor(1000); };
  const btn = page.locator('.lgn-alt');
  await expect(btn).toHaveText('أعد الإرسال بعد 60 ثانية');
  await down(49); await expect(btn).toHaveText('أعد الإرسال بعد 11 ثانية');
  await down(1); await expect(btn).toHaveText('أعد الإرسال بعد 10 ثوانٍ');
  await down(7); await expect(btn).toHaveText('أعد الإرسال بعد 3 ثوانٍ');
  await down(1); await expect(btn).toHaveText('أعد الإرسال بعد ثانيتين');
  await down(1); await expect(btn).toHaveText('أعد الإرسال بعد ثانية');
  await down(1); await expect(btn).toHaveText('أعد إرسال الرمز');
  await expect(btn).toBeEnabled();
  const top = async () => (await page.locator('.lgn-go').boundingBox()).y;
  const before = await top();
  let release;
  hold = new Promise((r) => { release = r; });
  await btn.click();
  await expect(btn).toHaveText('نرسل الرمز…');
  await expect(page.locator('.lgn-note')).toHaveText('');
  await expect.poll(async () => Math.abs(await top() - before)).toBeLessThan(1);
  release();
  await expect(page.locator('.lgn-note')).toHaveText(SENT);
  await expect.poll(async () => Math.abs(await top() - before)).toBeLessThan(1);
});
