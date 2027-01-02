// صفحة العملية في سجل المدفوعات: التفاصيل والعميل والخط الزمني والملاحظة والتذكير ومفاتيح البريد. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';

const BASE = 'http://localhost:4303/';
const old = new Date(Date.now() - 5 * 36e5).toISOString();
const pays = [
  { id: 'pay1', participant_id: 'p1', email: 's@x.com', item: 'assessment', amount_cents: 199, currency: 'USD', status: 'paid', mode: 'live', order_id: 'ord_1', paid_at: '2026-11-13T19:02:00Z', created_at: '2026-11-13T19:00:00Z', participants: { full_name: 'سارة الأحمد', phone: '0501234567' } },
  { id: 'pay2', participant_id: 'p2', email: 'o@x.com', item: 'program', amount_cents: 500, currency: 'USD', status: 'pending', mode: 'live', created_at: old, participants: { full_name: 'عمر علي' } },
  { id: 'pay3', participant_id: 'p3', email: 'n@x.com', item: 'program', amount_cents: 9900, currency: 'USD', status: 'expired', note: 'held: المبلغ 5000 أقل من 9900', mode: 'live', created_at: old, participants: { full_name: 'نورة سالم', phone: '0501234567' } },
];
const settings = { enabled: true, mode: 'live', assessment_product: 'prod_a', program_product: 'prod_p', assessment_cents: 199, program_cents: 500, currency: 'USD', notify: {} };
const file = (p, extra = {}) => ({
  success: true, payment: { ...p, subtotal_cents: 199, tax_cents: 0, country: 'SA', customer_name: 'Sara A', transaction_id: 'tran_1', admin_note: null, ...(p.paid_at ? {} : { subtotal_cents: null, tax_cents: null, transaction_id: null, country: null, customer_name: null }) },
  item_ar: p.item === 'program' ? 'إكمال البرنامج' : 'القياس', participant: { id: p.participant_id, full_name: p.participants.full_name, email: p.email, phone: p.participants.phone || null, status: 'enrolled', created_at: '2026-10-01' },
  whatsapp: p.participants.phone ? 'https://wa.me/966501234567' : null, creem_url: p.order_id ? 'https://www.creem.io/dashboard/orders/ord_1' : null,
  timeline: [{ at: p.created_at, tone: 'info', text: 'فُتحت صفحة الدفع', detail: '' }, ...(p.paid_at ? [{ at: p.paid_at, tone: 'ok', text: 'تأكد الدفع', detail: '' }] : [])], ...extra,
});

async function setup(page, hash, role = 'admin') {
  const calls = [];
  await page.route(/functions\/v1\/admin-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    const replies = { 'security-status': { success: true, passkeys: [], passkey_only: false, method: 'passkey' }, 'sessions-list': { success: true, sessions: [] } };
    await route.fulfill({ json: replies[b.action] ?? { success: true, contacts: [] } });
  });
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const replies = {
      'admin.payments': { success: true, settings, configured: true, payments: pays, entitlements: [], daily: [], health: { api_key: true, mode: 'live', webhook_secret: true, last_event: null, failed_events: 0, webhook_url: 'https://x/creem-webhook' }, kpis: { revenue_cents: 199, refunds_cents: 0, assessment_paid: 1, program_paid: 0, conversion: 0, pending: 1, grants: 0 } },
      'admin.payment': file(pays.find((p) => p.id === b.id) || pays[0]),
      'admin.payment-note': { success: true }, 'admin.payment-remind': { success: true }, 'admin.payment-held': { success: true }, 'admin.payment-settings': { success: true },
    };
    // الملاحظة المحفوظة تعود مع القراءة التالية كما في الخادم
    const kept = b.action === 'admin.payment' && calls.findLast((c) => (c.action === 'admin.payment-note' || (c.action === 'admin.payment-held' && c.note)) && c.id === b.id);
    const json = replies[b.action] ?? { success: true };
    await route.fulfill({ json: kept ? { ...json, payment: { ...json.payment, admin_note: kept.note } } : json });
  });
  await page.goto(BASE);
  await page.evaluate((r) => {
    sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x.com', role_id: r }, ts: Date.now() }));
    localStorage.clear();
  }, role);
  await page.goto(BASE + hash);
  await page.reload();
  return calls;
}

test('العملية المدفوعة: تفاصيلها وعميلها وأزرار التواصل والخط الزمني', async ({ page }) => {
  await setup(page, '#/leaders/payments/pay1');
  await expect(page.getByRole('heading', { name: '1.99 دولارًا' })).toBeVisible();
  await expect(page.getByText('tran_1')).toBeVisible();
  await expect(page.getByText('Sara A')).toBeVisible();
  await expect(page.getByRole('link', { name: 'واتساب' })).toHaveAttribute('href', 'https://wa.me/966501234567');
  await expect(page.getByRole('link', { name: 'راسل بالبريد' })).toHaveAttribute('href', 'mailto:s@x.com');
  await expect(page.getByRole('link', { name: /استردّها من Creem/ })).toHaveAttribute('rel', /noopener/);
  await expect(page.locator('.payf-line li')).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'أرسل تذكيرًا بإكمال الدفع' })).toHaveCount(0);
});

test('الملاحظة تُحفظ، والمعلّقة تُذكَّر بعد تأكيد', async ({ page }) => {
  const calls = await setup(page, '#/leaders/payments/pay2');
  await page.getByLabel('ملاحظة الإدارة على العملية').fill('اتصلت به وسيدفع غدًا');
  await page.getByRole('button', { name: 'احفظ الملاحظة' }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.payment-note')).toMatchObject({ id: 'pay2', note: 'اتصلت به وسيدفع غدًا' });
  await page.getByRole('button', { name: 'أرسل تذكيرًا بإكمال الدفع' }).click();
  await expect(page.getByRole('alertdialog')).toHaveAccessibleName(/عمر علي/);
  expect(calls.some((c) => c.action === 'admin.payment-remind')).toBe(false);
  await page.getByRole('alertdialog').getByRole('button', { name: 'أرسل البريد' }).click();
  await expect.poll(() => calls.some((c) => c.action === 'admin.payment-remind')).toBe(true);
});

test('من القائمة: «لم تكتمل» وعلامة «لم يكملوا الدفع»، وفتح العملية والرجوع إلى القائمة نفسها', async ({ page }) => {
  await setup(page, '#/leaders/payments');
  const tabs = page.getByRole('group', { name: 'المدفوعات بحالها' });
  const list = page.getByRole('list', { name: 'العمليات' });
  // المعلّقة ليست مما لم يكتمل: وصل مالها
  await expect(tabs.getByRole('button')).toHaveText(['معلّقة 1', 'مدفوعة 1', 'لم تكتمل 1', 'مستردة 0', 'الحقوق', 'طلبات الرعاية', 'الكل 3']);
  await tabs.getByRole('button', { name: /لم تكتمل/ }).click();
  await expect(page.getByTitle('افتح العملية')).toHaveCount(1);
  await expect(page.getByTitle('افتح العملية')).toHaveText('عمر علي');
  await tabs.getByRole('button', { name: /^الكل/ }).click();
  await expect(list.getByRole('listitem')).toHaveCount(3);
  await expect(list.getByRole('listitem').filter({ hasText: 'نورة سالم' })).toContainText('معلّقة لقرارك');
  await page.getByRole('button', { name: /^تصفية/ }).click();
  await page.getByLabel('علامة').selectOption({ label: 'لم يكملوا الدفع' });
  await expect(page.getByTitle('افتح العملية')).toHaveCount(1);
  await page.getByTitle('افتح العملية').click();
  await expect(page).toHaveURL(/#\/leaders\/payments\/pay2/);
  await page.locator('.payf').getByRole('button', { name: 'المدفوعات' }).click();
  await expect(page).toHaveURL(/#\/leaders\/payments\?view=all$/);   // والتبويب المختار في العنوان
  await expect(page.getByTitle('افتح العملية')).toHaveCount(1);   // الرجوع يبقي التصفية
});

test('مفاتيح بريد الدفع مغلقة أصلًا وتُحفظ مع الإعدادات', async ({ page }) => {
  const calls = await setup(page, '#/leaders/payments');
  await page.getByRole('button', { name: 'الأسعار والإعدادات' }).click();
  const box = page.getByRole('checkbox', { name: /تأكيد الدفع للعميل/ });
  await expect(box).not.toBeChecked();
  // تنبيه الإدارة بكل دفعة انتقل إلى «التوجيه» في مركز البريد (مركز الإشعارات، المرحلة 4)
  await expect(page.getByRole('checkbox', { name: /تنبيه الإدارة/ })).toHaveCount(0);
  await expect(page.getByText(/في «قواعد التنبيهات» بقسم «البريد»/)).toBeVisible();
  await box.check();
  await page.getByRole('button', { name: 'احفظ', exact: true }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.payment-settings')?.notify).toMatchObject({ receipt: true });
});

test('القارئ يرى العملية بلا أفعال', async ({ page }) => {
  await setup(page, '#/leaders/payments/pay2', 'viewer');
  await expect(page.getByLabel('ملاحظة الإدارة على العملية')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'أرسل تذكيرًا بإكمال الدفع' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'احفظ الملاحظة' })).toHaveCount(0);
});

test('المعلّقة: سببها بلغة واضحة وقراراها بتأكيد، ولا تذكير بدفع وصل ماله', async ({ page }) => {
  const calls = await setup(page, '#/leaders/payments/pay3');
  const held = page.getByRole('region', { name: 'المدفوع أقل من سعر إكمال البرنامج' });
  await expect(held).toContainText('50 وصل');
  await expect(held).toContainText('49 ينقص');
  await expect(held).toContainText('السعر 99 دولارًا');
  await expect(page.getByTestId('payment-held')).toContainText('تُسجّل 50 دولارًا إيرادًا');
  await expect(held.getByRole('button', { name: 'أغلقها بلا فتح' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'أرسل تذكيرًا بإكمال الدفع' })).toHaveCount(0);
  if (process.env.SHOTS_DIR) { await page.waitForTimeout(1500); await page.screenshot({ path: `${process.env.SHOTS_DIR}/held.png`, fullPage: true }); }
  await held.getByRole('button', { name: /اقبلها وافتح/ }).click();
  await expect(page.getByRole('alertdialog')).toHaveAccessibleName(/نورة سالم/);
  expect(calls.some((c) => c.action === 'admin.payment-held')).toBe(false);
  await page.getByRole('alertdialog').getByRole('button', { name: 'اقبلها وافتح' }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.payment-held')).toMatchObject({ id: 'pay3', decision: 'accept' });
  expect(calls.some((c) => c.action === 'admin.payment-note')).toBe(false);
});

test('المعلّقة: سبب كُتب ولم يُحفظ يُحفظ مع القرار ولا يضيع', async ({ page }) => {
  const calls = await setup(page, '#/leaders/payments/pay3');
  const note = page.getByLabel('ملاحظة الإدارة على العملية');
  await note.fill('اتفقنا على قبول الناقص');
  await page.getByRole('button', { name: /اقبلها وافتح/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'اقبلها وافتح' }).click();
  await expect.poll(() => calls.filter((c) => /payment-(note|held)/.test(c.action)).map((c) => c.action)).toEqual(['admin.payment-held']);
  expect(calls.find((c) => c.action === 'admin.payment-held')).toMatchObject({ id: 'pay3', decision: 'accept', note: 'اتفقنا على قبول الناقص' });
  // بعد قراءة العملية من جديد، لا قبلها
  await expect.poll(() => calls.slice(calls.findIndex((c) => c.action === 'admin.payment-held')).some((c) => c.action === 'admin.payment')).toBe(true);
  await page.waitForLoadState('networkidle');
  await expect(note).toHaveValue('اتفقنا على قبول الناقص');
});

test('المعلّقة: القارئ يرى السبب بلا قرار، ومن القائمة تُفتح بزرها', async ({ page }) => {
  await setup(page, '#/leaders/payments/pay3', 'viewer');
  await expect(page.getByRole('region', { name: 'المدفوع أقل من سعر إكمال البرنامج' })).toContainText('49 ينقص');
  await expect(page.getByRole('button', { name: /اقبلها وافتح|أغلقها بلا فتح/ })).toHaveCount(0);
  await setup(page, '#/leaders/payments');
  await page.getByRole('button', { name: 'قرّر فيها' }).click();
  await expect(page).toHaveURL(/#\/leaders\/payments\/pay3/);
});
