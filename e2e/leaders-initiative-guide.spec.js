// رابط «دليل بناء الوثيقة خطوة بخطوة» (PDF) في صفحة «مبادرتي»: يظهر للتأسيسي في الأطر الثلاثة بجوار بطاقة البداية وسطر طيها،
// بنسخة الحاسوب على الشاشة العريضة ونسخة الهاتف على الضيقة، ولا يظهر لمستوى آخر. الخلفية مُحاكاة
import { test, expect } from '@playwright/test';
import { openRow } from './doc-rows.js';

const APP = 'http://localhost:4304/';
const LABEL = /دليل بناء الوثيقة خطوة بخطوة/;

const capstoneFor = (track_key, extra = {}) => ({
  success: true, initiative: 'رقمنة خدمات المستفيدين', scope: 'project', scope_title: 'مشروع',
  track_key, track: { title: 'مسار التنفيذ المؤثر', priority: 'milestone' },
  capstone: { status: 'draft', status_title: 'قيد البناء', summary: '' },
  sections: [{ id: 'm-charter', key: 'initiative-charter', title: 'بطاقة المبادرة', icon: '◆', dimension: 'milestone', complete: false, missing: 3, status: null }],
  checks: [], readiness: 0, ready_min: 80, card: { state: 'approved', sla: 'يومي عمل' },
  can_submit: false, blocker: 'فصول لم تكتمل: بطاقة المبادرة', tasks: { required: [], improve: [], deferred: [] }, rubric: [],
  ...extra,
});
const me = {
  success: true,
  participant: { id: 'p1', full_name: 'سارة الأحمد', email: 'sara@x.sa', status: 'enrolled' },
  profile: { full_name: 'سارة الأحمد', approved: true, level: 'beginner', track: { title: 'مسار التنفيذ المؤثر' }, work_scope: 'project' },
  journey: [['profile', 'الملف الشخصي', 'admission', 'done'], ['assessment', 'تحديد المستوى', 'admission', 'done'], ['training', 'التدريب', 'qualification', 'active']]
    .map(([key, title_ar, phase, status]) => ({ key, title_ar, phase, status, items: [], done: 0, total: 0 })), progress: 80, passkeys: 1, prompt_passkey: false,
};

async function openInitiative(page, capstone) {
  const calls = [];
  await page.route(/functions\/v1\/leaders-api/, (r) => {
    const b = JSON.parse(r.request().postData() || '{}');
    calls.push(b.action);
    const json = b.action === 'me' ? me : b.action === 'capstone.get' ? capstone : b.action === 'certificate' ? { success: true, certificate: null } : { success: true };
    return r.fulfill({ json });
  });
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_session', 'tok-guide-000000000000000000'); });
  await page.goto(APP);
  await page.getByRole('button', { name: 'مبادرتي' }).first().click();
  await expect(page.getByRole('heading', { name: 'رقمنة خدمات المستفيدين' })).toBeVisible();
  await openRow(page, 'more');
  return calls;
}

test('التأسيسي في الأطر الثلاثة يرى رابط الدليل في البطاقة ثم بجوار سطر الطي', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const calls = await openInitiative(page, capstoneFor('M1I1L1'));
  // أول فتح: الرابط داخل بطاقة البداية، بنسخة الحاسوب، ويفتح في تبويب جديد
  const link = page.getByRole('link', { name: LABEL });
  await expect(page.locator('.first-open').getByRole('link', { name: LABEL })).toBeVisible();
  await expect(link).toHaveCount(1);
  await expect(link).toHaveAttribute('href', '/media/initiative-guide-desktop-v1.pdf');
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', 'noopener');
  await expect(link).toContainText('PDF');
  // قارئ الشاشة يُخبَر بالتبويب الجديد في اسم الرابط نفسه
  await expect(link).toHaveAccessibleName(/يفتح في تبويب جديد/);
  // بعد «فهمت»: يبقى ظاهرًا بجوار «كيف تعمل هذه الصفحة؟» والطي مغلق
  await page.getByRole('button', { name: 'فهمت' }).click();
  const fold = page.locator('[data-first-open-fold="capstone"]');
  await expect(fold).not.toHaveAttribute('open', /.*/);
  await expect(page.locator('.first-open-row').getByRole('link', { name: LABEL })).toBeVisible();
  await expect(link).toHaveCount(1);
  // الملف نفسه يُخدم PDF من /media لا صفحة التطبيق
  const res = await page.request.get(`${APP}media/initiative-guide-desktop-v1.pdf`);
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toContain('application/pdf');
  // لا طلب إلى الخادم عند النقر: رابط عادي بلا تتبع
  const before = calls.length;
  const [tab] = await Promise.all([page.context().waitForEvent('page'), link.click()]);
  await tab.close();
  expect(calls.length).toBe(before);
});

test('على الجوال نسخة الهاتف، وبعد تقاعد البطاقة يبقى الرابط بجوار الطي', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openInitiative(page, capstoneFor('M1I1L1', { readiness: 40 }));
  const link = page.locator('.first-open-row').getByRole('link', { name: LABEL });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('href', '/media/initiative-guide-mobile-v1.pdf');
  // هدف لمس كامل، ولا تمرير أفقي
  expect(Math.round((await link.boundingBox()).height)).toBeGreaterThanOrEqual(44);   // التقريب: دخول الصفحة المتحرك يعطي كسرًا مثل 43.99999
  await expect.poll(async () => await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('مستوى غير التأسيسي في أي إطار لا يرى الرابط', async ({ page }) => {
  await openInitiative(page, capstoneFor('M1I2L1'));
  await expect(page.locator('.first-open')).toBeVisible();
  await expect(page.getByRole('link', { name: LABEL })).toHaveCount(0);
  await page.getByRole('button', { name: 'فهمت' }).click();
  await expect(page.locator('[data-first-open-fold="capstone"]')).toBeVisible();
  await expect(page.locator('.first-open-row')).toHaveCount(0);
  await expect(page.getByRole('link', { name: LABEL })).toHaveCount(0);
});
