// تدقيق لوحة الإدارة 2026-11-23، المرحلة 2: معمارية الشريط بخمس مجموعات، صارت في المرحلة 6 من تصور لوحة الإدارة (2026-12-14) مجموعات بأسئلة
// (الآن، الدفعات، الأثر، الخبراء، الإعداد)،
// الإعداد مطوي افتراضيًا ويُفتح حين يكون قسمه هو المفتوح، والروابط القديمة تفتح شاشتها، وحال المجموعات محفوظة، والبحث يسمي المجموعة،
// وقوائم ⋯ للأفعال الثانوية في المشاركين والجهات. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';

const BASE = 'http://localhost:4303/';
const people = [{ id: 'p1', full_name: 'سارة الأحمد', email: 's@x.com', job_title: 'مديرة', organization_id: 'o1', status: 'enrolled', placements: [], created_at: '2026-10-01' }];
const orgs = [{ id: 'o1', name: 'جهة النور', short_name: 'نور', sector: 'حكومي', status: 'active', invite_code: 'n1', stats: { total: 1, pending_approval: 0, active_week: 0 } }];

async function open(page, hash, { size = { width: 1280, height: 800 }, keep = false } = {}) {
  await page.setViewportSize(size);
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    const replies = {
      'admin.orgs': { success: true, orgs, unassigned: {} }, 'admin.participants': { success: true, participants: people },
      'admin.inbox': { success: true, total: 0, late: 0, skipped: [], counts: {}, items: [] },
      'admin.catalog': { success: false, message: 'لا كتالوج في هذا الاختبار' },
    };
    return route.fulfill({ json: replies[b.action] ?? { success: true } });
  });
  await page.goto(BASE);
  await page.evaluate((k) => { sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'super_admin' }, ts: Date.now() })); if (!k) localStorage.clear(); }, keep);
  await page.goto(BASE + hash);
  await page.reload();
  return page.getByRole('navigation', { name: 'أقسام تطبيق القادة' });
}
const GROUPS = ['اليوم', 'الدفعات', 'الأثر', 'المحتوى', 'التشغيل'];
const groupBtn = (nav, g) => nav.getByRole('button', { name: new RegExp(`^مجموعة ${g}`) });

test('خمس مجموعات بترتيبها وبنودها: «اليوم» و«الدفعات» مفتوحتان والبقية مطوية، ثم «تجريبي» و«المنصات الأخرى»', async ({ page }) => {
  const nav = await open(page, '#/leaders/overview');
  // الميزات مطفأة في هذه الخلفية: مجموعة «تجريبي» سادسة أخيرة (المرحلة 7)
  await expect(nav.getByRole('group')).toHaveCount(6);
  for (const [i, g] of GROUPS.entries()) await expect(nav.getByRole('group').nth(i)).toHaveAttribute('aria-label', g);
  await expect(nav.getByRole('group').nth(5)).toHaveAttribute('aria-label', 'تجريبي');
  for (const g of ['اليوم', 'الدفعات']) await expect(groupBtn(nav, g)).toHaveAttribute('aria-expanded', 'true');
  for (const g of ['الأثر', 'المحتوى', 'التشغيل', 'تجريبي']) await expect(groupBtn(nav, g)).toHaveAttribute('aria-expanded', 'false');
  const items = (g) => nav.getByRole('group', { name: g }).locator('button:not(.la-tab-group-label)');
  await expect(items('اليوم')).toHaveText([/الرئيسية/, /الرؤية الشاملة/, /طلبات التواصل/]);
  await expect(items('الدفعات')).toHaveText([/البرامج والدفعات/, /المشاركون/, /الجهات/, /المبادرات/, /جدول التقدم/, /الحضور والجلسات/, /الخبراء/]);
  await expect(nav.getByRole('button', { name: 'الخبراء' })).toHaveCount(1);
  await groupBtn(nav, 'الأثر').click();
  await expect(items('الأثر')).toHaveText([/قياس الأثر/, /التحليل العام/, /الشهادات/]);
  // الأقسام المخفية عن المستخدمين في مجموعة «تجريبي» أخيرة مطوية، بشارة باهتة ونقطة كل قسم
  await expect(groupBtn(nav, 'تجريبي').locator('.la-trial-chip')).toHaveText('تجريبي');
  await groupBtn(nav, 'تجريبي').click();
  await expect(items('تجريبي')).toHaveText([/القاعة الحية/, /تقييم 360/, /بنك كاتون/]);
  await expect(items('تجريبي').locator('.ft-hidden-dot')).toHaveCount(3);
  await groupBtn(nav, 'تجريبي').click();
  // بلوحة المفاتيح: الزر يفتح المجموعة ثم يطويها
  await expect(items('المحتوى').first()).toBeHidden();
  await groupBtn(nav, 'المحتوى').focus();
  await page.keyboard.press('Enter');
  await expect(groupBtn(nav, 'المحتوى')).toHaveAttribute('aria-expanded', 'true');
  await expect(items('المحتوى')).toHaveText([/الرحلة والمتطلبات/, /كتاب القائد/, /الكتاب الأم/, /بنك المحتوى/, /مختبر القائد/, /أسئلة القياس/, /المستويات والتسكين/, /المسارات الـ27/]);
  await page.keyboard.press('Enter');
  await expect(groupBtn(nav, 'المحتوى')).toHaveAttribute('aria-expanded', 'false');
  await groupBtn(nav, 'التشغيل').click();
  await expect(items('التشغيل')).toHaveText([/المدفوعات/, /مركز البريد/, /قوالب البريد/, /صحة المنصة/, /المساعد الذكي/, /الإعدادات العامة/]);
  // ترتيبها على الشاشة ترتيبها في القائمة
  const boxes = await Promise.all(GROUPS.map((g) => nav.getByRole('group', { name: g }).boundingBox()));
  for (let i = 1; i < boxes.length; i++) expect(boxes[i].y).toBeGreaterThan(boxes[i - 1].y);
  // السياقات خارج تطبيق القادة في مجموعة أخيرة مطوية
  const other = page.getByRole('group', { name: 'المنصات الأخرى' });
  await expect(other.getByRole('button', { name: 'المخطِّط' })).toBeHidden();
  await other.getByRole('button', { name: 'مجموعة المنصات الأخرى' }).click();
  await expect(other.locator('button:not(.la-tab-group-label)')).toHaveText([/مصفوفة التأثير/, /المخطِّط/, /SSPDF/, /زيارات الموقع/, /المنظومة/]);
});

test('قسم من مجموعة مطوية مفتوح: مجموعته مفتوحة ولا تُطوى، وحال المجموعات تُحفظ بعد التحديث', async ({ page }) => {
  let nav = await open(page, '#/leaders/mail');
  await expect(groupBtn(nav, 'التشغيل')).toHaveAttribute('aria-expanded', 'true');
  await expect(nav.getByRole('button', { name: 'قوالب البريد' })).toHaveAttribute('aria-current', 'page');
  await groupBtn(nav, 'التشغيل').click();
  await expect(groupBtn(nav, 'التشغيل')).toHaveAttribute('aria-expanded', 'true');
  // فتح «الأثر» وطي «الدفعات» يُحفظان بعد التحديث
  await groupBtn(nav, 'الأثر').click();
  await expect(groupBtn(nav, 'الأثر')).toHaveAttribute('aria-expanded', 'true');
  await groupBtn(nav, 'الدفعات').click();
  await expect(groupBtn(nav, 'الدفعات')).toHaveAttribute('aria-expanded', 'false');
  await page.goto(BASE + '#/leaders/overview');
  await page.reload();
  nav = page.getByRole('navigation', { name: 'أقسام تطبيق القادة' });
  await expect(groupBtn(nav, 'الأثر')).toHaveAttribute('aria-expanded', 'true');
  await expect(groupBtn(nav, 'الدفعات')).toHaveAttribute('aria-expanded', 'false');
  await expect(groupBtn(nav, 'اليوم')).toHaveAttribute('aria-expanded', 'true');
});

// كل رابط قديم يفتح شاشته نفسها: الأقسام بمفاتيحها، والأسماء البديلة القديمة للمساعد
const OLD = [['overview', 'الرئيسية'], ['insight', 'الرؤية الشاملة'], ['participants', 'المشاركون'], ['orgs', 'الجهات'], ['tracks', 'المسارات الـ27'], ['programs', 'البرامج والدفعات'],
  ['hall', 'القاعة الحية'], ['journey', 'الرحلة والمتطلبات'], ['content', 'بنك المحتوى'], ['activities', 'الحضور والجلسات'], ['assessment', 'أسئلة القياس'], ['levels', 'المستويات والتسكين'],
  ['book', 'الكتاب الأم'], ['handbook', 'كتاب القائد'], ['katon', 'بنك كاتون'], ['capstones', 'المبادرات'], ['lab', 'مختبر القائد'], ['experts', 'الخبراء'], ['mailcenter', 'مركز البريد'],
  ['mail', 'قوالب البريد'], ['impact', 'قياس الأثر'], ['f360', 'تقييم 360'], ['certs', 'الشهادات'], ['payments', 'المدفوعات'], ['settings', 'الإعدادات العامة'], ['ai', 'المساعد الذكي'],
  ['agent', 'المساعد الذكي'], ['guidance', 'المساعد الذكي'], ['guidance-access', 'المساعد الذكي'], ['analytics', 'التحليل العام']];
test('الروابط القديمة: كل #/leaders/<قسم> يفتح القسم نفسه ومجموعته مفتوحة', async ({ page }) => {
  const nav = await open(page, '#/leaders/overview');
  for (const [k, label] of OLD) {
    await page.evaluate((h) => { location.hash = h; }, `#/leaders/${k}`);
    const cur = nav.locator('[aria-current="page"]');
    await expect(cur, k).toHaveCount(1);
    await expect(cur, k).toContainText(label);
    await expect(cur, k).toBeVisible();
  }
});

// المرحلة 6: الاسم البديل القديم يُستبدل بعنوانه الجديد ويحمل فلاتر الرابط العميق، والرؤية الشاملة برابطها وسؤالها تبقى حيث هي
test('الروابط القديمة تُعاد إلى بيتها الجديد مع سؤالها (?…)', async ({ page }) => {
  await open(page, '#/leaders/guidance-access?q=abc');
  await expect(page).toHaveURL(/#\/leaders\/ai\/access\?q=abc$/);
  await page.evaluate(() => { location.hash = '#/leaders/agent'; });
  await expect(page).toHaveURL(/#\/leaders\/ai\/site$/);
  await page.evaluate(() => { location.hash = '#/leaders/insight?cohort=c1'; });
  await expect(page).toHaveURL(/#\/leaders\/insight\?cohort=c1$/);
  await expect(page.getByRole('navigation', { name: 'أقسام تطبيق القادة' }).locator('[aria-current="page"]')).toContainText('الرؤية الشاملة');
});

test('البحث (Ctrl K) يسمي مجموعة كل قسم، ويجد القسم باسم مجموعته', async ({ page }) => {
  await open(page, '#/leaders/overview');
  const pal = page.getByRole('dialog');
  // المفتاح قد يسبق تركيب مستمعه أثناء تحميل الشاشة: يُعاد حتى تظهر اللوحة (لا يُعاد بعد ظهورها فلا تُغلق)
  await expect(async () => { await page.keyboard.press('Control+k'); await expect(pal).toBeVisible({ timeout: 1000 }); }).toPass();
  await pal.getByRole('combobox').or(pal.getByRole('textbox')).first().fill('قوالب البريد');
  await expect(pal.getByRole('option').filter({ hasText: 'قوالب البريد' }).first()).toContainText('التشغيل');
  await pal.getByRole('combobox').or(pal.getByRole('textbox')).first().fill('الأثر');
  await expect(pal.getByRole('option').filter({ hasText: 'قياس الأثر' })).toHaveCount(1);
});

test('المشاركون: «+ مشارك» ظاهر والاستيراد وفاعلية التذكير في «المزيد»؛ والجهة فعل أساسي واحد والبقية في ⋯', async ({ page }) => {
  await open(page, '#/leaders/participants');
  await expect(page.getByRole('button', { name: '+ مشارك' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'استيراد', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'فاعلية التذكير', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'المزيد من إجراءات المشاركين' }).click();
  await expect(page.getByRole('menu').getByRole('menuitem')).toHaveText(['استيراد', 'فاعلية التذكير', 'بيانات الجهة الناقصة']);
  await page.getByRole('menuitem', { name: 'استيراد' }).click();
  await expect(page.getByRole('dialog', { name: 'استيراد مشاركين' })).toBeVisible();

  await page.goto(BASE + '#/leaders/orgs');
  const card = page.locator('.la-org', { hasText: 'جهة النور' });
  await expect(card.locator('.la-org-acts').getByRole('button', { name: 'لوحة الجهة' })).toBeVisible();
  await expect(card.getByRole('button', { name: 'نسخ رابط الدعوة' })).toHaveCount(0);
  await card.getByRole('button', { name: 'إجراءات: جهة «جهة النور»' }).click();
  await expect(page.getByRole('menu').getByRole('menuitem')).toHaveText(['نسخ رابط الدعوة', 'تحرير']);
});

test('الهاتف 390: لا تمرير أفقي للصفحة، والقسم المفتوح ظاهر في صف الأقسام', async ({ page }) => {
  const nav = await open(page, '#/leaders/participants', { size: { width: 390, height: 844 } });
  // بلا طبقة الهاتف: صف واحد يُسحب، والقسم المفتوح ظاهر فيه
  await expect(nav.getByRole('button', { name: 'المشاركون' })).toBeInViewport();
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(1);
  await expect(page.getByRole('button', { name: 'المزيد من إجراءات المشاركين' })).toBeVisible();
});
