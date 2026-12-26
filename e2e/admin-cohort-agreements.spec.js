// اتفاق التعلم، المرحلة 3: عدّاد الدفعة في ملفها (نظرة عامة): من سلّم اتفاقه ومن أكّده مديره، أعداد بلا نص.
// تعذّر العد في الخادم (agreements: null) يخفي السطر فلا يظهر رقم خاطئ. الخلفية مُحاكاة.
import { openLaNav } from './support/la-nav.js';
import { test, expect } from '@playwright/test';

// E2E_ADMIN_URL: خادم محلي آخر للوحة حين يشغل المنفذ 4303 خادم جلسة أخرى (التطوير وحده؛ CI لا يضبطه)
const BASE = process.env.E2E_ADMIN_URL || 'http://localhost:4303/';
const programs = [{ id: 'pa', name: 'برنامج القادة', is_default: true, requirements: 4, versions: [{ id: 'v1', number: 1, label: 'الإطلاق', created_at: '2026-11-01' }] }];
const cohort = (agreements) => ({ id: 'c1', name: 'دفعة نوفمبر', program_id: 'pa', program_version_id: 'v1', status: 'running', starts_on: '2026-11-02', ends_on: '2027-02-28',
  delivery: {}, members: 21, schedule: {}, agreements });

async function openCohort(page, agreements) {
  await page.clock.setFixedTime(new Date('2026-12-04T09:00:00Z'));
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    const replies = {
      'admin.orgs': { success: true, orgs: [], unassigned: {} },
      'admin.participants': { success: true, participants: [] },
      'admin.programs': { success: true, programs, cohorts: [cohort(agreements)], organizations: [] },
    };
    await route.fulfill({ json: replies[b.action] ?? { success: true } });
  });
  await page.goto(BASE);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() })));
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  await openLaNav(page); await page.getByRole('navigation', { name: 'أقسام تطبيق القادة' }).getByRole('button', { name: 'البرامج والدفعات' }).click();
  await page.locator('[data-cohort]', { hasText: 'دفعة نوفمبر' }).getByRole('button', { name: 'دفعة نوفمبر', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'دفعة نوفمبر' })).toBeVisible();
  await page.getByRole('tab', { name: 'الإعداد' }).click();
}

// members يعدّ حساب الاختبار (21) والمقام agreements.of بدونه (20): السطر يقرأ المقام وحده
test('ملف الدفعة: سلّمه 12 من 20 وأكّده المدير لـ5', async ({ page }) => {
  await openCohort(page, { submitted: 12, confirmed: 5, of: 20 });
  const line = page.getByTestId('cohort-agreements');
  await expect(line).toContainText('اتفاق التعلم مع المدير');
  await expect(line).toContainText('سلّمه 12 من 20');
  await expect(line).toContainText('وأكّده المدير لـ5');
});

test('ملف الدفعة: تعذّر العد يخفي السطر', async ({ page }) => {
  await openCohort(page, null);
  await expect(page.getByRole('tabpanel', { name: 'الإعداد' })).toBeVisible();
  await expect(page.getByTestId('cohort-agreements')).toHaveCount(0);
});
