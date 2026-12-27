// مرافق بناء المبادرة (4أ): دليل الحقل يتلاشى بمستوى المشارك في إطار الفصل
// التصور: docs/content/2026-11-14-تصور-مرافق-بناء-المبادرة-v1.md
import { test, expect } from '@playwright/test';
import { createMockServer } from '../shared/video/mock-server.js';

const APP = 'http://localhost:4304/';
const model = (level) => ({ id: 'm1', key: 'cost-plan', dimension: 'milestone', title_ar: 'الموارد والتكلفة', points: 40, min_level: 'beginner', capstone_sort: 100, level,
  fields: [
    { key: 'items', type: 'table', label: 'بنود التكلفة', columns: ['رمز الحزمة', 'البند', 'الكمية', 'سعر الوحدة', 'الإجمالي'], min_rows: 3, required: true, hint: 'المبالغ بالريال' },
    { key: 'envelope', type: 'text', label: 'الميزانية المتاحة أو المعتمدة (ريال)', required: true },
    { key: 'funding', type: 'textarea', label: 'مصدر التمويل ومن يعتمده', required: true },
  ] });

async function open(page, level, viewport = { width: 1280, height: 900 }, examples = undefined) {
  await page.setViewportSize(viewport);
  const srv = createMockServer();
  Object.assign(srv.s, { named: true, profileDone: true, assessed: true, approved: true });
  const m = model(level);
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    if (b.action === 'models.list') return route.fulfill({ json: { success: true, points: { total: 0, rank: null }, models: [{ ...m, capstone: true, fields_n: 3, progress: { filled: 0, total: 3 }, submission: null }] } });
    if (b.action === 'models.get') return route.fulfill({ json: { success: true, model: m, submission: null, initiative: 'رقمنة خدمات المستفيدين', sector: 'القطاع الصحي', examples, imports: {}, capstone: { status: 'draft', locked: false } } });
    await route.fulfill({ json: srv.reply(b) });
  });
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_write_view', 'full'); localStorage.setItem('mi_leaders_session', 'tok-demo-recording-000000000000'); localStorage.setItem('mi_leaders_welcome_seen', 'true'); });
  await page.goto(APP);
  await page.locator('[data-tour="nav-handbook"]').filter({ visible: true }).first().click();
  await page.getByRole('tab', { name: /النماذج التعليمية/ }).click();
  await page.getByText('الموارد والتكلفة').first().click();
  await expect(page.getByRole('heading', { name: 'الموارد والتكلفة' })).toBeVisible();
}

test('التأسيسي: المعنى سطر الإرشاد الوحيد تحت السؤال، والمثال ثم «تجنّب» في طيّة واحدة «مثال وأخطاء شائعة»', async ({ page }) => {
  await open(page, 'beginner');
  await expect(page.getByText('المطلوب:')).toHaveCount(0);
  const guides = page.locator('details.mf-guide').filter({ hasText: 'مثال وأخطاء شائعة' });
  await expect(guides).toHaveCount(3);
  // المعنى للتأسيسي بأعمدته وحدها (meaning_beginner) سطرًا ظاهرًا مربوطًا بالحقل
  await expect(page.locator('.mf-line').first()).toContainText('ما تحتاجه للمبادرة وكلفته التقديرية');
  await expect(page.getByText('سؤال الخبير')).toHaveCount(0);
  const g = guides.first();
  const avoid = g.getByText('تجنّب:');
  await expect(avoid).toBeHidden();
  await g.locator('summary').click();
  await expect(avoid).toBeVisible();
  await expect(g).toContainText('مثال من العمل التطوعي');
  await expect(g).toContainText('مثال من الصحة:');
  await expect(g.locator('table').last()).toContainText('تحليل بيانات المواعيد');
});

test('النقل من المثال يُنبَّه عليه عند الكتابة ولا يمنع، والمكتوب من الواقع لا يُنبَّه', async ({ page }) => {
  await open(page, 'beginner');
  const funding = page.getByLabel('مصدر التمويل ومن يعتمده');
  // بلا دور حي منذ المرحلة 1 من تقرير خبراء الوثيقة (تهدئة الإعلانات أثناء الكتابة): تنبيه ظاهر لا يُعلن مع كل حرف
  const warn = page.locator('.mf .alert.warn').filter({ hasText: 'قريب جدًا من المثال' });
  await funding.fill('ميزانية التشغيل للتجمع الصحي (بند تحسين الوصول)، ويعتمدها المدير التنفيذي للتجمع بتوصية من المدير الطبي.');
  await expect(warn).toBeVisible();
  await funding.fill('من بند المبادرات النوعية في ميزانية إدارة الجودة، ويعتمده مدير الشؤون المالية بعد موافقة اللجنة التنفيذية.');
  await expect(warn).toHaveCount(0);
  await expect(funding).toBeEditable();
});

test('المتوسط: الطيّة مطوية، وتفتح «تجنّب» وسؤالًا يرفع الجودة', async ({ page }) => {
  await open(page, 'intermediate');
  await expect(page.getByText('المطلوب:')).toHaveCount(0);
  const how = page.locator('details.mf-guide summary').first();
  await expect(page.getByText('ارفع جودته:').first()).toBeHidden();
  await how.click();
  await expect(page.getByText('ارفع جودته:').first()).toBeVisible();
});

test('المتقدم: تحدٍّ لا شرح، والمثال مطوي يُطلب (قرار المالك 2026-11-29)', async ({ page }) => {
  await open(page, 'advanced', { width: 390, height: 844 });
  await expect(page.getByText('مثال من الصحة:').first()).toBeHidden();
  await page.locator('details.mf-guide summary', { hasText: 'أخطاء شائعة' }).first().click();
  await expect(page.getByText('اختبر جوابك:').first()).toBeVisible();
  await expect(page.getByText('المطلوب:')).toHaveCount(0);
  await expect(page.getByText('مثال من الصحة:').first()).toBeVisible();
  await expect.poll(async () => await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
});

test('المالك حجب مثال الصحة: يرى المشارك أقرب مثال مفتوح، وحجب العرض بجانب الحقل يخفي المثال ويبقي الدليل', async ({ page }) => {
  await open(page, 'beginner', undefined, { field: true, doc: true, sectors: ['gov'] });
  await page.locator('details.mf-guide').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await expect(page.locator('details.mf-guide').first()).toContainText('مثال من الخدمات الحكومية:');
  await expect(page.getByText('مثال من الصحة:')).toHaveCount(0);
});

test('المالك حجب الأمثلة بجانب الحقل: الدليل باقٍ بلا مثال', async ({ page }) => {
  await open(page, 'beginner', undefined, { field: false, doc: true, sectors: ['gov', 'health'] });
  await expect(page.locator('.mf-line')).toHaveCount(3);
  await page.locator('details.mf-guide').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await expect(page.locator('details.mf-guide').first()).toContainText('تجنّب:');
  await expect(page.getByText(/مثال من /)).toHaveCount(0);
});

test('هيكل البداية: يُدرج في الجدول الفارغ وحده، وما بقي كما أُدرج يُنبَّه عليه', async ({ page }) => {
  await open(page, 'beginner');
  const start = page.getByRole('button', { name: 'ابدأ من هيكل' });
  await start.click();
  await expect(page.getByLabel('البند 1')).toHaveValue('الكوادر والاستشارات');
  await expect(page.getByRole('status').filter({ hasText: 'صفوف من الهيكل كما أُدرج' })).toBeVisible();
  await expect(start).toHaveCount(0);
  await page.getByLabel('الكمية 1').fill('2');
  await expect(page.getByRole('status').filter({ hasText: '4 صفوف من الهيكل' })).toBeVisible();
});

// م2 «توحيد المداخل»: «اسأل عن هذا» يفتح المدخل الواحد «استشارة» بسياق الفصل، ونوع الحاجة في طريق الخبير
test('«اسأل عن هذا» في الفصل يفتح المدخل الواحد عن الفصل نفسه', async ({ page }) => {
  await open(page, 'beginner');
  await expect(page.getByRole('button', { name: 'لديّ سؤال عن هذا الفصل' })).toHaveCount(0);
  const btn = page.locator('[data-consult-entry="model"]');
  await expect(btn).toHaveText('اسأل عن هذا');
  await btn.click();
  const drawer = page.getByRole('dialog', { name: 'استشارة', exact: true });
  await expect(drawer).toHaveAttribute('data-consult-from', 'model');
  await expect(drawer.locator('.cs-chip')).toContainText('عن: الفصل · الموارد والتكلفة');
  await drawer.locator('[data-path="expert"]').click();
  // بلا مرشحين «غيّر الخبير أو الموعد» مفتوح وحده
  await expect(drawer.getByRole('radiogroup', { name: 'نوع حاجتك' }).getByRole('radio')).toHaveCount(3);
  await expect(drawer.getByRole('textbox')).toHaveValue('فصل «الموارد والتكلفة» في وثيقة مبادرتي. سؤالي: ');
});
