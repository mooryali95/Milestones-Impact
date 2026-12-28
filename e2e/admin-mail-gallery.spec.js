// قوالب البريد: البحث والتبويبات والتالية بالفأرة ولوحة المفاتيح، وسطر الاختيار الواحد على الهاتف، ورد بلا قائمة لا يُسقط الصفحة
import { expect, test } from '@playwright/test';

const BASE = 'http://localhost:4303/';
const html = (t, n = 1) => `<!doctype html><html dir="rtl"><body style="margin:0;background:#F1EEE7">${`<p style="font-size:15px;line-height:2;margin:0 0 20px">${t}</p>`.repeat(n)}</body></html>`;
const MAILS = [
  { key: 'signin', family: 'access', label: 'رمز دخول المشارك', subject: 'رمز الدخول إلى رحلتك', html: html('رمزك وهو نص يلتف على العرض الضيق ولا يلتف على العريض في معاينة هذه الرسالة الطويلة', 40) },
  { key: 'register', family: 'access', label: 'إكمال التسجيل', subject: 'أكمل تسجيلك', html: html('سجّل الآن') },
  { key: 'approved', family: 'journey', label: 'اعتماد المستوى', subject: 'اعتُمد مستواك', html: html('مستواك') },
  { key: 'invite', family: 'sessions', label: 'دعوة الجلسة التدريبية', subject: 'دعوتك إلى الجلسة', html: html('الجلسة') },
];
async function open(page, reply, hash = '#/leaders/mail') {
  await page.route(/^https?:\/\/(?!localhost)/, (route) => {
    if (!/functions\/v1\//.test(route.request().url())) return route.abort();
    const { action } = JSON.parse(route.request().postData() || '{}');
    return route.fulfill({ json: action === 'admin.mail-gallery' ? reply() : { success: true } });
  });
  await page.goto(BASE);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'super_admin', is_owner: true }, ts: Date.now() })));
  await page.goto(BASE + hash);
  await page.reload();
}
// ما يتمرر داخل الإطار، وهل الفراغ تحت الرسالة قليل
const slack = (frame) => frame.locator('html').evaluate((e) => ({ scrolls: e.scrollHeight - innerHeight, tight: innerHeight - e.offsetHeight <= 24 }));
const FITS = { scrolls: 0, tight: true };
const letter = (page, name) => page.getByRole('region', { name: `معاينة: ${name}` });

test('الحاسوب: البحث في كل الرسائل يفتح عائلتها، والأسهم بين التبويبات، والتالية من آخر الرسالة إلى أول التي بعدها', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 800 });
  await open(page, () => ({ success: true, mails: MAILS }));
  await expect(page.getByRole('heading', { name: '4 رسائل، كما تصل إلى صاحبها' })).toBeVisible();
  await page.getByRole('searchbox', { name: 'ابحث في كل الرسائل' }).fill('الجلسه');
  await page.getByRole('list', { name: 'نتائج البحث' }).getByRole('button', { name: 'دعوة الجلسة التدريبية' }).click();
  await expect(page.getByRole('tab', { name: 'الجلسات 1' })).toHaveAttribute('aria-selected', 'true');
  await expect(page).toHaveURL(/key=invite/);
  await page.getByRole('tab', { name: 'الجلسات 1' }).focus();
  await page.keyboard.press('Home');
  await expect(page.getByRole('tab', { name: 'الدخول والأمان 2' })).toBeFocused();
  await expect(letter(page, 'رمز دخول المشارك')).toContainText('رمز الدخول إلى رحلتك');
  // الرسالة الطويلة بطولها كله: لا تمرير داخل إطارها
  const frame = page.frameLocator('iframe[title="معاينة: رمز دخول المشارك"]');
  await expect(frame.getByText('رمزك').last()).toBeAttached();
  await expect.poll(() => slack(frame)).toEqual(FITS);
  // ويُقاس من جديد حين يضيق العرض
  await page.setViewportSize({ width: 900, height: 800 });
  await expect.poll(() => slack(frame)).toEqual(FITS);
  // والبحث يبقى مرئيًا تحت الشريط العلوي الثابت بعد النزول في الرسالة
  await page.evaluate(() => window.scrollTo(0, 900));
  await expect.poll(() => page.getByRole('searchbox', { name: 'ابحث في كل الرسائل' }).evaluate((e) => { const r = e.getBoundingClientRect(); return scrollY > 500 && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === e; })).toBe(true);
  await page.setViewportSize({ width: 1440, height: 800 });
  // التمرير أولًا وحده: الضغط في إطار الرسم نفسه يذهب إلى الإطار المعزول الذي كان تحت المؤشر
  const after = page.getByRole('button', { name: 'التالية: إكمال التسجيل' });
  await after.scrollIntoViewIfNeeded();
  await expect(after).toBeInViewport();
  await after.click();
  await expect(page.getByRole('heading', { name: 'أكمل تسجيلك' })).toBeFocused();
  await expect(page.getByRole('heading', { name: 'أكمل تسجيلك' })).toBeInViewport();
});

test('الهاتف: سطر اختيار واحد للعائلة وموضعه فيها، والرابط يفتح رسالته، وبلا تمرير أفقي', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await open(page, () => ({ success: true, mails: MAILS }), '#/leaders/mail?key=register');
  await expect(letter(page, 'إكمال التسجيل')).toBeVisible();
  const pick = page.getByRole('combobox', { name: 'اختر رسالة' });
  await expect(page.getByText('2 من 2')).toBeVisible();
  await expect(page.getByRole('searchbox', { name: 'ابحث في كل الرسائل' })).toBeHidden();
  await pick.selectOption('signin');
  await expect(letter(page, 'رمز دخول المشارك')).toBeVisible();
  await expect.poll(() => slack(page.frameLocator('iframe[title="معاينة: رمز دخول المشارك"]'))).toEqual(FITS);
  await page.getByRole('tab', { name: 'الرحلة 1' }).click();
  await expect(pick).toHaveValue('approved');
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('رد بلا قائمة رسائل: خطأ قراءة يُعاد، والصفحة تعمل بعده', async ({ page }) => {
  let ready = false;
  await open(page, () => (ready ? { success: true, mails: MAILS } : { success: true }));
  await expect(page.getByRole('alert')).toContainText('لم تصل قائمة الرسائل');
  ready = true;
  await page.getByRole('button', { name: 'حاول مرة أخرى' }).click();
  await expect(letter(page, 'رمز دخول المشارك')).toBeVisible();
});
