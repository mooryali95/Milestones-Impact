// الإعدادات العامة وتقييم 360 في اللوحة: القيم التي يضبطها المالك تُحرَّر بالتحقق نفسه وتُحفظ، وحالة الدورات بلا
// نتيجة فرد، وتقرير فرد يُفتح عند الطلب (ويُسجَّل على الخادم) في نافذة تُغلق بـEsc. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { DEFAULTS, SETTINGS } from '../supabase/functions/leaders-api/settings.js';

const BASE = 'http://localhost:4303/';
async function open(page, hash, extra = {}) {
  const calls = [];
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const replies = {
      'admin.orgs': { success: true, orgs: [], unassigned: { total: 0, typed: [] } },
      'admin.settings': { success: true, schema: SETTINGS, defaults: DEFAULTS, values: DEFAULTS, ready: true, updated: {} },
      'admin.settings-save': { success: true, schema: SETTINGS, defaults: DEFAULTS, values: { ...DEFAULTS, feedback360: { ...DEFAULTS.feedback360, ...b.values } }, ready: true, updated: { [b.group]: { by: 'a@x', at: '2026-11-12T10:00:00Z' } } },
      ...extra,
    };
    const r = replies[b.action];
    await route.fulfill({ json: typeof r === 'function' ? r(b) : r ?? { success: false, message: 'غير متوقع' } });
  });
  await page.goto(BASE);
  await page.evaluate((h) => {
    sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() }));
    window.location.hash = h;
  }, hash);
  await page.reload();
  return calls;
}

test('الإعدادات العامة: التحقق نفسه قبل الإرسال، ثم يُحفظ ما تغيّر وحده، ويُتراجع عنه من سطره', async ({ page }) => {
  let stored = DEFAULTS.feedback360;
  const reply = () => ({ success: true, schema: SETTINGS, defaults: DEFAULTS, values: { ...DEFAULTS, feedback360: stored }, ready: true, updated: {} });
  const calls = await open(page, '#/leaders/settings/feedback360', { 'admin.settings-save': (b) => { stored = { ...stored, ...b.values }; return reply(); } });
  const saves = () => calls.filter((c) => c.action === 'admin.settings-save').map((c) => c.values);
  const form = page.getByRole('form', { name: 'تقييم 360 للتطوير' });
  await expect(form).toBeVisible();
  const days = form.getByLabel('أيام التذكير');
  await days.fill('5، 20');
  await days.press('Enter');
  await expect(form.getByRole('alert')).toContainText('داخل نافذة التقدير');
  // المرفوض لا يُرسل، ولا يضيع ما كُتب، ويعود المحفوظ بنقرة
  await expect(days).toHaveValue('5، 20');
  await form.getByRole('button', { name: 'أعد القيمة المحفوظة' }).click();
  await expect(days).toHaveValue(DEFAULTS.feedback360.remind_days.join('، '));
  await expect(form.getByRole('alert')).toHaveCount(0);
  await days.fill('4، 9');
  await days.press('Enter');
  await expect(form.getByRole('status').filter({ hasText: 'حُفظ' })).toBeVisible();
  await expect.poll(saves).toEqual([{ remind_days: [4, 9] }]);
  await form.getByRole('button', { name: 'تراجع عن تعديل أيام التذكير' }).click();
  await expect.poll(saves).toEqual([{ remind_days: [4, 9] }, { remind_days: DEFAULTS.feedback360.remind_days }]);
  await expect(days).toHaveValue(DEFAULTS.feedback360.remind_days.join('، '));
  // مفتاح 360 في «الميزات قيد البناء» لا في هذه المجموعة (مفاتيح الميزات P2)
  await expect(form.getByRole('switch')).toHaveCount(0);
});

test('الإعدادات: قاعدة بين حقلين تُحل بتعديلهما معًا، وفشل الخادم يُبقي ما كُتب', async ({ page }) => {
  let fail = true;
  const f = DEFAULTS.feedback360;
  const calls = await open(page, '#/leaders/settings/feedback360', {
    'admin.settings-save': (b) => (fail ? { success: false, message: 'تعذّر الحفظ الآن' } : { success: true, schema: SETTINGS, defaults: DEFAULTS, values: { ...DEFAULTS, feedback360: { ...f, ...b.values } }, ready: true, updated: {} }),
  });
  const saves = () => calls.filter((c) => c.action === 'admin.settings-save').map((c) => c.values);
  const form = page.getByRole('form', { name: 'تقييم 360 للتطوير' });
  const late = f.window_days + 3;
  await form.getByLabel('أيام التذكير').fill(`5، ${late}`);
  await form.getByLabel('أيام التذكير').press('Enter');
  await expect(form.getByRole('alert')).toContainText('داخل نافذة التقدير');
  await form.getByLabel('نافذة التقدير بالأيام').fill(String(late + 2));
  await form.getByLabel('نافذة التقدير بالأيام').press('Enter');
  await expect.poll(saves).toEqual([{ window_days: late + 2, remind_days: [5, late] }]);
  await expect(form.getByRole('alert').last()).toContainText('تعذّر الحفظ الآن');
  await expect(form.getByLabel('نافذة التقدير بالأيام')).toHaveValue(String(late + 2));
  fail = false;
  await form.getByLabel('نافذة التقدير بالأيام').press('Enter');
  await expect.poll(saves).toEqual(Array(2).fill({ window_days: late + 2, remind_days: [5, late] }));   // Enter تعيد المحاولة
  await expect(form.getByRole('alert')).toHaveCount(0);
});

test('تقييم 360: الدورات بالأعداد، وتقرير فرد عند الطلب في نافذة تُغلق بـEsc', async ({ page }) => {
  const report = { releasable: false, need: 1, counts: {}, response: { invited: 3, submitted: 2 }, scale: DEFAULTS.feedback360.scale_labels, gap_points: 0.5 };
  const calls = await open(page, '#/leaders/f360', {
    'admin.f360': { success: true, ready: true, totals: { cycles: 1, open: 0, invited: 3, submitted: 2, response_pct: 67 }, cycles: [
      { id: 'c1', participant_id: 'p1', participant: 'سارة الأحمد', wave: 't1', status: 'closed', status_ar: 'أُغلق، بانتظار جلسة الاستلام', closes_at: '2026-11-20T00:00:00Z', counts: { manager: { invited: 1, submitted: 1 }, peer: { invited: 2, submitted: 1 }, report: { invited: 0, submitted: 0 }, stakeholder: { invited: 0, submitted: 0 } }, invited: 3, submitted: 2 },
    ] },
    'admin.f360-report': { success: true, cycle: { id: 'c1', wave: 't1', status: 'closed' }, participant: 'سارة الأحمد', report, notes: [] },
  });
  const response = page.getByRole('region', { name: 'استجابة المقيّمين' });
  await expect(response).toContainText('67٪');
  await expect(response).toContainText('أرسل 2 من 3');
  const row = page.getByRole('listitem').filter({ hasText: 'سارة الأحمد' });
  await expect(row).toContainText('المدير المباشر 1 من 1، الزملاء 1 من 2');
  expect(calls.some((c) => c.action === 'admin.f360-report')).toBe(false);
  // الفعل الظاهر لدورة أُغلقت هو التسليم، والتقرير في بقية أفعال الصف
  await expect(row.getByRole('button', { name: 'سلّم التقرير: سارة الأحمد' })).toBeVisible();
  await row.getByRole('button', { name: 'إجراءات أخرى: سارة الأحمد' }).click();
  await page.getByRole('menuitem', { name: 'التقرير' }).click();
  const d = page.getByRole('dialog', { name: 'تقرير 360: سارة الأحمد' });
  await expect(d).toContainText('لا تقرير لهذه الموجة');
  await page.keyboard.press('Escape');
  await expect(d).toHaveCount(0);
  await expect.poll(() => calls.filter((c) => c.action === 'admin.f360-report').length).toBe(1);
});
