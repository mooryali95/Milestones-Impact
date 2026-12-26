// البرامج والدفعات (المرحلة 11): شارة نسخة واحدة وزر الحفظ، وسطر الملخص، وdl، وقسم المؤرشفة، و«سجل النسخ»، وطي الشرح. الخلفية مُحاكاة.
import { openLaNav } from './support/la-nav.js';
import { test, expect } from '@playwright/test';

const BASE = 'http://localhost:4303/';
const SHOTS = process.env.P11_SHOTS || '';
const v1 = { id: 'v1', number: 1, label: 'الإطلاق', created_at: '2026-09-01' };

function fixture() {
  return [
    { id: 'pa', name: 'برنامج القادة', is_default: true, requirements: 35, versions: [v1], draft_changed: true, unpinned_cohorts: 1 },
    { id: 'pb', name: 'برنامج سفراء', requirements: 30, versions: [] },
    { id: 'pc', name: 'برنامج فارغ', requirements: 0, versions: [] },
    { id: 'pd', name: 'برنامج مستقر', requirements: 12, versions: [{ ...v1, id: 'v9' }] },
    { id: 'pz', name: 'برنامج قديم', requirements: 5, versions: [{ ...v1, id: 'v8' }], archived_at: '2026-01-01' },
  ];
}

async function setup(page, { canWrite = true, programs = fixture() } = {}) {
  const calls = [];
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    if (b.action === 'admin.program-archive') {
      const p = programs.find((x) => x.id === b.id);
      p.archived_at = b.archive ? '2026-11-27' : null;
      return route.fulfill({ json: { success: true } });
    }
    const replies = {
      'admin.orgs': { success: true, orgs: [], unassigned: {} },
      'admin.participants': { success: true, participants: [] },
      'admin.programs': { success: true, programs, cohorts: [], organizations: [] },
      'admin.program-version': { success: true, version: { id: 'v2', number: 2 } },
    };
    await route.fulfill({ json: replies[b.action] ?? { success: false, message: 'غير متوقع' } });
  });
  await page.goto(BASE);
  await page.evaluate((role) => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: role }, ts: Date.now() })), canWrite ? 'admin' : 'viewer');
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  await openLaNav(page); await page.getByRole('button', { name: 'البرامج والدفعات' }).click();
  return calls;
}
const card = (page, name) => page.locator('[data-program]', { hasText: name });

test('شارة نسخة واحدة لكل برنامج، والملخص، وdl، وزر الحفظ حيث يلزم', async ({ page }) => {
  const calls = await setup(page);
  await expect(page.locator('.prog-drafts')).toHaveText('برنامج واحد بمسودة غير محفوظة');
  await expect(card(page, 'برنامج القادة').locator('.ver-chip')).toHaveText('مسودة معدلة');
  await expect(card(page, 'برنامج سفراء').locator('.ver-chip')).toHaveText('بلا نسخة');
  await expect(card(page, 'برنامج فارغ').locator('.ver-chip')).toHaveText('بلا متطلبات');
  // المحفوظ لا يطلب شيئًا، فلا شارة
  await expect(card(page, 'برنامج مستقر').locator('.ver-chip')).toHaveCount(0);
  for (const n of ['برنامج القادة', 'برنامج سفراء', 'برنامج فارغ']) await expect(card(page, n).locator('.la-chip.st-chip')).toHaveCount(1);
  // زر الحفظ للمسودة وما بلا نسخة فقط
  await expect(card(page, 'برنامج مستقر').getByRole('button', { name: 'احفظ نسخة' })).toHaveCount(0);
  await expect(card(page, 'برنامج فارغ').getByRole('button', { name: 'احفظ نسخة' })).toHaveCount(0);
  await card(page, 'برنامج القادة').getByRole('button', { name: 'احفظ نسخة' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /موافق|تأكيد|حفظ/ }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.program-version')?.id).toBe('pa');
  // سجل النسخ بسهم وaria-expanded
  const log = card(page, 'برنامج القادة').getByRole('button', { name: /^سجل النسخ \(1\)/ });
  await expect(log).toHaveAttribute('aria-expanded', 'false');
  await log.click();
  await expect(log).toHaveAttribute('aria-expanded', 'true');
  const meta = card(page, 'برنامج القادة').locator('dl.prog-meta');
  await expect(meta).toContainText('المتطلبات');
  await expect(meta).toContainText('35');
  await expect(meta).toContainText('1، الإطلاق');
  await expect(meta).toContainText('غير مثبتة');
  await expect(card(page, 'برنامج القادة').getByRole('button', { name: 'قارن بالحالي' })).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/p11-programs-1280.png`, fullPage: true });
});

test('المؤرشف خلف «المؤرشفة n» بجوار البرامج، وينتقل بين القسمين بعد الرد', async ({ page }) => {
  await setup(page);
  const link = page.getByRole('button', { name: /^المؤرشفة/ });
  const arch = page.locator('.prog-archived');
  await expect(link).toHaveText('المؤرشفة 1');
  await expect(link).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByText('برنامج قديم')).toHaveCount(0);
  await card(page, 'برنامج مستقر').getByRole('button', { name: /^إجراءات أخرى لبرنامج/ }).click();
  await page.getByRole('menuitem', { name: 'أرشفة' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'أرشفه' }).click();
  await expect(link).toHaveText('المؤرشفة 2');
  await link.click();
  await expect(link).toHaveAttribute('aria-expanded', 'true');
  await expect(arch.locator('[data-program]', { hasText: 'برنامج مستقر' }).locator('.ver-chip')).toHaveText('مؤرشف');
  await arch.locator('[data-program]', { hasText: 'برنامج قديم' }).getByRole('button', { name: /^إجراءات أخرى لبرنامج/ }).click();
  await page.getByRole('menuitem', { name: 'إعادة' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'أعده' }).click();
  await expect(link).toHaveText('المؤرشفة 1');
  await expect(card(page, 'برنامج قديم')).toHaveCount(1);
  await expect(arch.locator('[data-program]', { hasText: 'برنامج قديم' })).toHaveCount(0);
});

test('شرح المنظومة خلف رابطه حين توجد برامج ويُحفظ التفضيل، ومفتوح حين لا برامج', async ({ page }) => {
  await setup(page);
  const how = page.getByRole('region', { name: 'كيف تعمل المنظومة' });
  await expect(how).toHaveCount(0);
  await page.getByRole('button', { name: 'كيف تعمل المنظومة' }).click();
  await expect(how).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('la.programs.how'))).toBe('1');
  await page.setViewportSize({ width: 375, height: 800 });
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/p11-programs-375.png`, fullPage: true });
});

test('بلا برامج: الشرح مفتوح ولو كان التفضيل مطويًا، والفعل إنشاء برنامج', async ({ page }) => {
  await page.addInitScript(() => { try { localStorage.setItem('la.programs.how', '0'); } catch { /* */ } });
  await setup(page, { programs: [] });
  await expect(page.getByRole('region', { name: 'كيف تعمل المنظومة' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'أنشئ برنامجًا' })).toBeVisible();
  await expect(page.locator('.prog-drafts')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^المؤرشفة/ })).toHaveCount(0);
});
