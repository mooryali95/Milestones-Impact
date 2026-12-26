// تنقل لوحة الإدارة: «كل الأقسام» تُطوى ويبقى عدد ما ينتظر فيها على عنوانها، ولا تُطوى والقسم المفتوح فيها.
// والقاعة الحية بلا دفعة مختارة تعرض الدفعات أزرارًا بدل قائمة منسدلة في صفحة فارغة.
import { openLaNav } from './support/la-nav.js';
import { test, expect } from '@playwright/test';

const BASE = 'http://localhost:4303/';
async function open(page, hash, cohorts) {
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    const replies = {
      'admin.orgs': { success: true, orgs: [], unassigned: {} }, 'admin.participants': { success: true, participants: [] },
      'admin.reviews': { success: true, pending_approval: [], submitted: [] }, 'admin.submissions': { success: true, submissions: [] },
      'admin.inbox': { success: true, total: 2, late: 0, skipped: [], counts: { model: 2 }, by_tab: { handbook: { n: 2, late: 0 } }, items: [] },
      'admin.programs': { success: true, programs: [], cohorts },
    };
    return route.fulfill({ json: replies[b.action] ?? { success: false, message: 'غير متوقع' } });
  });
  await page.goto(BASE);
  await page.evaluate(() => { sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() })); localStorage.clear(); });
  await page.goto(BASE + hash);
  await page.reload();
  return page.getByRole('navigation', { name: 'أقسام تطبيق القادة' });
}

test('«كل الأقسام» تُطوى ويبقى عددها، وتُحفظ بعد إعادة التحميل، ولا تُطوى والقسم المفتوح فيها', async ({ page }) => {
  const nav = await open(page, '#/leaders/participants', []);
  // كتاب القائد تحت «كل الأقسام»، وهي مطوية حتى يفتحها المدير، وعدّاده على عنوانها
  const more = nav.getByRole('button', { name: /^كل الأقسام/ });
  const handbook = nav.getByRole('button', { name: /كتاب القائد/ });
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await expect(more.locator('.la-badge')).toHaveText('2');
  await more.click();
  await page.reload();
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  await expect(handbook).toBeVisible();
  await more.click();
  await expect(handbook).toBeHidden();
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await expect(more.locator('.la-badge')).toHaveText('2');
  await page.reload();
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await expect(handbook).toBeHidden();
  // القسم المفتوح تحتها: الضغط على عنوانها لا يخفي القسم الذي أنت فيه
  await page.goto(BASE + '#/leaders/handbook');
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  await more.click();
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  await expect(handbook).toBeVisible();
});

test('القاعة الحية بلا دفعة مختارة: شرح وأزرار الدفعات، والاختيار يفتح اللوحة', async ({ page }) => {
  await open(page, '#/leaders/hall', [{ id: 'c1', name: 'دفعة نوفمبر', status: 'running' }, { id: 'c2', name: 'دفعة العرض', status: 'open' }]);
  const pick = page.getByRole('region', { name: 'القاعة الحية' });
  await expect(pick).toContainText('اختر الدفعة التي تدير قاعتها');
  await pick.getByRole('button', { name: 'دفعة نوفمبر' }).click();
  await expect(page.getByLabel('الدفعة')).toHaveValue('c1');
});

test('القاعة الحية بدفعة واحدة مفتوحة تختارها وحدها', async ({ page }) => {
  await open(page, '#/leaders/hall', [{ id: 'c9', name: 'الدفعة الوحيدة', status: 'running' }]);
  await expect(page.getByLabel('الدفعة')).toHaveValue('c9');
});

test('قائمة مشاركين فارغة تقول ما يظهر فيها وتعرض الإضافة والاستيراد', async ({ page }) => {
  await open(page, '#/leaders/participants', []);
  const blank = page.locator('.la-blank');
  await expect(blank).toContainText('لا مشاركين بعد');
  await blank.getByRole('button', { name: 'أضف مشاركين من قائمة' }).click();
  await expect(page.getByRole('dialog', { name: 'استيراد مشاركين' })).toBeVisible();
});

test('الجهات والدفعات فارغتين: شرح وزر الإضافة بدل مساحة بيضاء أو جدول برؤوسه', async ({ page }) => {
  await open(page, '#/leaders/orgs', []);
  const orgs = page.locator('.la-blank');
  await expect(orgs).toContainText('لا جهات بعد');
  // الفعل واحد في رأس الصفحة
  await expect(page.getByRole('button', { name: '+ جهة جديدة' })).toHaveCount(1);
  await openLaNav(page); await page.getByRole('navigation', { name: 'أقسام تطبيق القادة' }).getByRole('button', { name: 'البرامج والدفعات' }).click();
  // البرامج والدفعات فارغتان معًا: لكل قسم جملته، والفعل واحد في الرأس لأن الدفعة لا تقوم بلا برنامج
  await expect(page.locator('.la-blank').filter({ hasText: 'لا برامج فعالة' })).toBeVisible();
  await expect(page.locator('.la-blank').filter({ hasText: 'لا دفعات بعد' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'أنشئ برنامجًا' })).toBeVisible();
});

// تباين نسبي (WCAG): من لوني CSS المحسوبين
const contrastOf = (el) => el.evaluate((n) => {
  const rgb = (c) => (c.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
  const lum = ([r, g, b]) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const cs = getComputedStyle(n);
  const [a, b] = [lum(rgb(cs.color)), lum(rgb(cs.backgroundColor))];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
});

test('القسم المفتوح في الشريط يبقى مقروءًا تحت المؤشر (تباين 4.5 على الأقل)، وغيره يتلون رمليًا', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const nav = await open(page, '#/leaders/participants', []);
  const on = nav.getByRole('button', { name: /^المشاركون/ });
  await expect(on).toHaveClass(/\bon\b/);
  await on.hover();
  // انتقال اللون إن وُجد يكتمل قبل القياس
  await expect.poll(() => contrastOf(on)).toBeGreaterThanOrEqual(4.5);
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/sidebar-hover.png`, clip: { x: 0, y: 0, width: 1280, height: 600 } });
  const other = nav.getByRole('button', { name: /^الجهات/ });
  await other.hover();
  expect(await contrastOf(other)).toBeGreaterThanOrEqual(4.5);
});
