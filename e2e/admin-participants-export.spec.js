// تنزيل بيانات المشاركين بالمجموعات (تصور 2026-12-01، المرحلة 2): زر «تنزيل البيانات» في قائمة المشاركين يسأل من وأي مجموعات وأي
// صيغة، ويطلب admin.participants-export بها. الإدارة للقراءة فقط لا ترى مجموعة التواصل. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';

const BASE = 'http://localhost:4303/';
const P1 = '11111111-2222-3333-4444-555555555555';
const P2 = '11111111-2222-3333-4444-666666666666';
const participants = [
  { id: P1, full_name: 'سارة الأحمد', email: 's@x.com', status: 'enrolled', placements: [], created_at: '2026-10-01' },
  { id: P2, full_name: 'عمر الزهراني', email: 'o@x.com', status: 'enrolled', placements: [], created_at: '2026-10-02' },
];
const reply = { success: true, groups: ['identity', 'final'], withheld: [], columns: [{ key: 'name', label: 'الاسم', group: 'identity' }, { key: 'final_score', label: 'الدرجة النهائية', group: 'final' }], rows: [['سارة الأحمد', 88], ['عمر الزهراني', null]] };

async function open(page, role = 'admin') {
  const calls = [];
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const replies = {
      'admin.orgs': { success: true, orgs: [], unassigned: { total: 0, typed: [] } },
      'admin.participants': { success: true, participants, cohorts: [] },
      'admin.participants-export': b.preview ? { success: true, preview: true, count: 2, over: false, limit: 400 } : reply,
    };
    await route.fulfill({ json: replies[b.action] ?? { success: true } });
  });
  await page.goto(BASE);
  await page.evaluate((r) => {
    sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: r }, ts: Date.now() }));
    window.location.hash = '#/leaders/participants';
  }, role);
  await page.reload();
  await expect(page.getByText('سارة الأحمد').first()).toBeVisible();
  return calls;
}

// في الهاتف الإجراءات خلف زر واحد، ثم «تنزيل القائمة» وفيها النوعان
async function menu(page, name) {
  const more = page.locator('.stg-more');
  await expect(page.locator('.stg-links')).toBeAttached();
  if (page.viewportSize().width <= 820) await more.click();
  await page.getByRole('button', { name: 'تنزيل المشاركين' }).click();
  await page.getByRole('menuitem', { name }).click();
}

test('المدير: يختار المجموعات والصيغة، والتواصل مطفأ افتراضيًا بتنبيه عند اختياره، والطلب يحمل المختار', async ({ page }) => {
  const calls = await open(page);
  await menu(page, 'تنزيل البيانات');
  const dlg = page.getByRole('dialog', { name: 'تنزيل بيانات المشاركين' });
  const contact = dlg.getByRole('checkbox', { name: /^التواصل/ });
  await expect(contact).not.toBeChecked();
  await expect(dlg.getByRole('checkbox', { name: /^النتيجة النهائية/ })).toBeChecked();
  await contact.check();
  await expect(dlg.getByRole('status')).toContainText('بيانات شخصية');
  await contact.uncheck();
  await expect(dlg.getByTestId('pexp-preview')).toHaveText('سيُنزَّل 2 مشارك');
  await expect(dlg.getByText('CSV بلا تنسيق ولا اتجاه، Excel أنسب للقراءة')).toBeVisible();
  await dlg.getByRole('checkbox', { name: /^النتائج الكاملة/ }).uncheck();
  await dlg.getByRole('radio', { name: 'CSV' }).check();
  const dl = page.waitForEvent('download');
  await dlg.getByRole('button', { name: 'نزّل' }).click();
  expect((await dl).suggestedFilename()).toMatch(/^ParticipantsData_\d{4}-\d{2}-\d{2}\.csv$/);
  const sent = calls.find((c) => c.action === 'admin.participants-export' && !c.preview);
  expect(sent.groups).toEqual(['identity', 'levels', 'final', 'status']);
  expect(sent.format).toBe('csv');
  expect(sent.with_test).toBe(false);
});

test('الإدارة للقراءة فقط: لا مجموعة تواصل في التنزيل ولا عمودا البريد والجوال في التصدير', async ({ page }) => {
  await open(page, 'viewer');
  await menu(page, 'تنزيل البيانات');
  const dlg = page.getByRole('dialog', { name: 'تنزيل بيانات المشاركين' });
  await expect(dlg.getByRole('checkbox', { name: /^الهوية/ })).toBeVisible();
  await expect(dlg.getByRole('checkbox', { name: /^التواصل/ })).toHaveCount(0);
  await expect(dlg.getByText('لا يشملها دورك: التواصل لمن له صلاحية التعديل')).toBeVisible();
  await dlg.getByRole('button', { name: 'إلغاء' }).click();
  await menu(page, /^تصدير القائمة المعروضة/);
  const xls = page.getByRole('dialog', { name: 'تصدير Excel' });
  await expect(xls.getByRole('checkbox', { name: 'الاسم' })).toBeVisible();
  await expect(xls.getByRole('checkbox', { name: 'البريد' })).toHaveCount(0);
  await expect(xls.getByRole('checkbox', { name: 'الجوال' })).toHaveCount(0);
});

test('شاشة 390: النافذة داخل العرض بلا تمرير أفقي، وأزرارها ظاهرة', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await open(page);
  await menu(page, 'تنزيل البيانات');
  const dlg = page.getByRole('dialog', { name: 'تنزيل بيانات المشاركين' });
  const box = await dlg.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  await expect(dlg.getByRole('button', { name: 'نزّل' })).toBeInViewport();
  await page.screenshot({ path: 'test-results/admin-participants-export-390.png' });
});
