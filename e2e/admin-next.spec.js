// لوحة الإدارة (React): الدخول وطلبات التواصل والإعدادات.
// الخلفية مُحاكاة بالكامل؛ كل طلب يُسجَّل للتحقق مما أُرسل.
import { test, expect } from '@playwright/test';

const BASE = 'http://localhost:4303/';
const USER = { name: 'مدير الاختبار', email: 'a@mi.test', role_id: 'super_admin', totp_enabled: false };
const contacts = Array.from({ length: 23 }, (_, i) => ({
  id: `c${i}`, name: i === 0 ? 'سارة الأولى' : `متواصل ${i}`, email: `p${i}@x.com`, phone: '0500000000',
  organization: i % 2 ? 'وزارة' : 'شركة', interest: 'leaders', product: i % 3 ? 'MI-HOME' : 'MI-LEADERS',
  status: i === 0 ? 'new' : 'read', created_at: '2026-10-01T10:00:00Z', context: i === 0 ? 'نص السياق' : null,
}));

async function mock(page, overrides = {}) {
  const calls = [];
  await page.route(/supabase\.co\/functions\/v1\/admin-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const replies = {
      'login-send': { success: true },
      'login-verify': b.code === '123456' ? { success: true, token: 't1', user: USER } : { success: false, message: 'الرمز غير صحيح' },
      'list-contacts': { success: true, contacts },
      'update-contact': { success: true },
      'security-status': { success: true, passkeys: [], passkey_only: false, method: 'email' },
      'sessions-list': { success: true, sessions: [{ current: true, method: 'email', ip: '1.1.1.1', ua: 'test' }] },
      'list-users': { success: true, users: [{ id: 'u1', name: 'المالك', email: 'o@mi.test', role_id: 'super_admin', is_owner: true, is_active: true }] },
      logout: { success: true },
      ...overrides,
    };
    await route.fulfill({ json: replies[b.action] ?? { success: false, message: 'غير متوقع' } });
  });
  return calls;
}

async function signIn(page) {
  await page.goto(BASE);
  await page.getByLabel('البريد الإلكتروني').fill('a@mi.test');
  await page.getByRole('button', { name: 'أرسل رمز الدخول' }).click();
  await page.getByLabel('الرمز المكوّن من 6 أرقام').fill('123456');
  await page.getByRole('button', { name: 'تأكيد الدخول' }).click();
  await expect(page.getByText('مدير الاختبار', { exact: true })).toBeVisible();
}

test('الدخول برمز خاطئ يعرض الخطأ، والصحيح يفتح اللوحة ويحفظ الجلسة', async ({ page }) => {
  await mock(page);
  await page.goto(BASE);
  await page.getByLabel('البريد الإلكتروني').fill('بريد-خطأ');
  await page.getByRole('button', { name: 'أرسل رمز الدخول' }).click();
  await expect(page.getByRole('alert')).toHaveText('يرجى إدخال بريد إلكتروني صحيح');
  await page.getByLabel('البريد الإلكتروني').fill('a@mi.test');
  await page.getByRole('button', { name: 'أرسل رمز الدخول' }).click();
  await page.getByLabel('الرمز المكوّن من 6 أرقام').fill('000000');
  await page.getByRole('button', { name: 'تأكيد الدخول' }).click();
  await expect(page.getByRole('alert')).toHaveText('الرمز غير صحيح');
  await page.getByLabel('الرمز المكوّن من 6 أرقام').fill('123456');
  await page.getByRole('button', { name: 'تأكيد الدخول' }).click();
  await expect(page.getByText('مدير الاختبار', { exact: true })).toBeVisible();
  // الجلسة محفوظة فتبقى بعد التحديث
  const saved = await page.evaluate(() => JSON.parse(sessionStorage.getItem('mi_admin_v3')));
  expect(saved.token).toBe('t1');
  await page.reload();
  await expect(page.getByText('مدير الاختبار', { exact: true })).toBeVisible();
});

const openContacts = (page) => page.getByRole('button', { name: 'طلبات التواصل' }).click();   // الدخول يفتح تطبيق القادة، وهذه الاختبارات لطلبات التواصل
const rows = (page) => page.getByRole('list', { name: 'الطلبات' }).locator('.ct-open');

test('طلبات التواصل: تبويبات بأعدادها وتصفية وبحث وصفحات، والطلب المفتوح يغيّر الحالة', async ({ page }) => {
  const calls = await mock(page);
  await signIn(page);
  await openContacts(page);
  // التبويبات أزرار تكتب في مرشح الحالة نفسه، وأعدادها من كل الطلبات
  const tabs = page.getByRole('group', { name: 'الطلبات بحالتها' });
  await expect(tabs.getByRole('button', { name: /بلا رد/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(tabs.getByRole('button', { name: /بلا رد/ })).toContainText('23');
  await expect(rows(page)).toHaveCount(20);
  // الجديد وحده والمقروء وحده من «تصفية»، ويبقى تبويبهما مضاءً
  await page.getByRole('button', { name: /^تصفية/ }).click();
  await page.getByLabel('الحالة', { exact: true }).selectOption('new');
  await expect(page).toHaveURL(/status=new/);
  await expect(tabs.getByRole('button', { name: /بلا رد/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(rows(page)).toHaveCount(1);
  await page.getByLabel('الحالة', { exact: true }).selectOption('read');
  await expect(page.locator('.flt-status')).toContainText('22 طلب');
  await tabs.getByRole('button', { name: /^الكل/ }).click();
  await expect(tabs.getByRole('button', { name: /^الكل/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(rows(page)).toHaveCount(20);
  await page.getByRole('button', { name: '2', exact: true }).click();
  await expect(rows(page)).toHaveCount(3);

  await page.getByLabel('بحث').fill('سارة');
  await expect(rows(page)).toHaveCount(1);
  await page.getByRole('button', { name: /سارة الأولى/ }).click();
  // الشاشة العريضة: الطلب بجوار القائمة، والدرج للهاتف (admin-audit-p3.spec.js)
  const letter = page.getByRole('article', { name: /سارة الأولى/ });
  await expect(letter.getByText('نص السياق')).toBeVisible();
  // فتح طلب جديد يجعله مقروءًا بعد بقائه مفتوحًا قليلًا، لا فورًا
  expect(calls.find((c) => c.action === 'update-contact')).toBeUndefined();
  await expect.poll(() => calls.find((c) => c.action === 'update-contact')?.fields.status).toBe('read');
  await letter.getByText('غيّر الحالة').click();
  await letter.getByRole('button', { name: 'مؤرشف' }).click();
  await expect(page.getByRole('status')).toContainText('مؤرشف');
  await expect(letter.getByRole('button', { name: 'مؤرشف' })).toBeFocused();   // التركيز يبقى حيث ضُغط
  await expect(tabs.getByRole('button', { name: /المؤرشفة/ })).toContainText('1');
  await tabs.getByRole('button', { name: /المؤرشفة/ }).click();
  await expect(page.getByRole('list', { name: 'الطلبات' }).getByRole('listitem')).toHaveCount(1);
  await expect(page.getByRole('list', { name: 'الطلبات' }).getByRole('listitem')).toContainText('مؤرشف');
});

test('طلبات التواصل: الأسهم تنقل بين الطلبات دون تعليمها مقروءة', async ({ page }) => {
  const calls = await mock(page);
  await signIn(page);
  await openContacts(page);
  await page.getByRole('button', { name: /سارة الأولى/ }).focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('article', { name: /متواصل 1،/ })).toBeVisible();
  await page.keyboard.press('j');
  await expect(page.getByRole('article', { name: /متواصل 2،/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'متواصل 2', exact: true })).toBeFocused();
  await page.keyboard.press('k');
  await expect(page.getByRole('article', { name: /متواصل 1،/ })).toBeVisible();
  await page.waitForTimeout(300);
  await expect.poll(() => calls.filter((c) => c.action === 'update-contact').length).toBe(0);
});

test('فشل تغيير الحالة يعيدها كما كانت', async ({ page }) => {
  await mock(page, { 'update-contact': { success: false, message: 'رفض الخادم' } });
  await signIn(page);
  await openContacts(page);
  await page.getByRole('button', { name: 'متواصل 1', exact: true }).click();
  const letter = page.getByRole('article', { name: /متواصل 1،/ });
  await letter.getByText('غيّر الحالة').click();
  await letter.getByRole('button', { name: 'تم الرد', exact: true }).click();
  await expect(page.getByTestId('toast-error')).toContainText('رفض الخادم');
  await expect(letter.getByRole('button', { name: 'مقروء', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('group', { name: 'الطلبات بحالتها' }).getByRole('button', { name: /بلا رد/ })).toContainText('23');
});

test('خطأ التحميل يعرض زر إعادة المحاولة', async ({ page }) => {
  await mock(page, { 'list-contacts': { success: false, message: 'تعذّر الاتصال' } });
  await signIn(page);
  await openContacts(page);
  await expect(page.getByRole('alert')).toContainText('تعذّر تحميل البيانات: تعذّر الاتصال');
  await expect(page.getByRole('button', { name: 'حاول مرة أخرى' })).toBeVisible();
});

test('الإعدادات: الملف والجلسات والمستخدمون، وتأكيد بنافذة الهوية', async ({ page }) => {
  const calls = await mock(page, { 'sessions-revoke-others': { success: true, message: 'أُنهيت الجلسات' } });
  await signIn(page);
  await page.getByRole('button', { name: 'الإعدادات', exact: true }).click();
  const dlg = page.getByRole('dialog', { name: 'الإعدادات' });
  await expect(dlg.getByText('a@mi.test')).toBeVisible();
  await expect(dlg.getByText('● هذه الجلسة')).toBeVisible();
  await expect(dlg.getByText('o@mi.test')).toBeVisible();
  await dlg.getByRole('button', { name: 'إنهاء الجلسات الأخرى' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'إلغاء' }).click();
  expect(calls.some((c) => c.action === 'sessions-revoke-others')).toBe(false);
  await dlg.getByRole('button', { name: 'إنهاء الجلسات الأخرى' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'أنهِ الجلسات' }).click();
  await expect(page.locator('.toast[role=status]')).toContainText('أُنهيت الجلسات');   // رسالة الإشعار نفسها: مكتب اليوم خلف النافذة فيه سطور حال أخرى
  await page.keyboard.press('Escape');
  await expect(dlg).toBeHidden();
});

test('الخروج يمسح الجلسة', async ({ page }) => {
  await mock(page);
  await signIn(page);
  await page.getByRole('button', { name: 'خروج' }).click();
  await expect(page.getByLabel('البريد الإلكتروني')).toBeVisible();
  await expect.poll(async () => await page.evaluate(() => sessionStorage.getItem('mi_admin_v3'))).toBeNull();
});
