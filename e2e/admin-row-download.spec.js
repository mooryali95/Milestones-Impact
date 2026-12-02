// «تحميل» في صف «وثائق المبادرات» (قرار المالك 2026-12-02): قائمة خيارات واضحة بدل تنزيل صامت بختم واحد.
// الإدارة ترى الحالة الآن، وتحمّل الوثيقة المؤسسية أو ملف العمل الكامل، بوسم الحالة (للاطلاع) أو نسخة نظيفة بلا وسم.
// كل خيار طلب admin.doc-export نفسه بـ clean صريح (فيسجله الخادم)، والملف يُولَّد عبر خادم PDF مُحاكى يلتقط اسمه ومحتواه.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const ADMIN = 'http://localhost:4303/';
const DOC = JSON.parse(readFileSync('e2e/initiative-doc-fixture.json', 'utf8'));
DOC.meta.status = 'submitted';
const STAGE = { key: 'submitted', stamp: 'مقدَّمة للمراجعة', file: 'مقدمة' };
const capstones = [
  { participant_id: 'p1', full_name: 'سارة الأحمد', organization: 'جمعية سفراء', initiative: 'رقمنة الأرشيف', scope: 'project', status: 'submitted', readiness: 92, submitted_at: '2026-11-28' },
  { participant_id: 'p2', full_name: 'أحمد العلي', organization: 'جمعية سفراء', initiative: 'تسريع الخدمة', scope: 'project', status: 'approved', readiness: 100, submitted_at: '2026-11-20' },
];
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF');

async function setup(page) {
  const calls = [];
  const renders = [];
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route('https://pdf.test/pdf', async (r) => { renders.push(JSON.parse(r.request().postData() || '{}')); await r.fulfill({ body: PDF, contentType: 'application/pdf' }); });
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const replies = {
      'admin.orgs': { success: true, orgs: [], unassigned: {} },
      'admin.capstones': { success: true, capstones },
      'admin.capstone-approve-pending': { success: true, count: 0 },
      'admin.doc-export': { success: true, doc: DOC, stage: STAGE, clean: b.clean === true, pdf: { url: 'https://pdf.test', ticket: 'tk' } },
    };
    await route.fulfill({ json: replies[b.action] ?? { success: true } });
  });
  await page.goto(ADMIN);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() })));
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  await page.evaluate(() => { location.hash = '#/leaders/capstones'; });
  await page.getByRole('button', { name: /^الكل \d/ }).click();
  await expect(page.locator('tr[data-row=p1]')).toBeVisible();
  return { calls, renders };
}
const menuOf = async (page, name = 'رقمنة الأرشيف') => {
  await page.getByRole('button', { name: `تحميل وثيقة ${name}` }).click();
  return page.getByRole('menu', { name: `خيارات تحميل وثيقة ${name}` });
};

test('قائمة التحميل في الصف: الحالة الآن، ونوعا الوثيقة، وبوسم الحالة أو نظيفة', async ({ page }) => {
  await setup(page);
  await expect(page.getByRole('button', { name: 'عرض وثيقة رقمنة الأرشيف' })).toBeVisible();
  const trigger = page.getByRole('button', { name: 'تحميل وثيقة رقمنة الأرشيف' });
  await expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
  const menu = await menuOf(page);
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await expect(menu).toContainText('الحالة الآن');
  await expect(menu.getByRole('group', { name: 'الوثيقة المؤسسية' })).toBeVisible();
  await expect(menu.getByRole('group', { name: 'ملف العمل الكامل' })).toBeVisible();
  const items = menu.getByRole('menuitem');
  await expect(items).toHaveCount(4);
  await expect(items.first()).toBeFocused();
  await expect(items.first()).toContainText('بوسم الحالة (للاطلاع)');
  await expect(items.first()).toContainText('يظهر عليها: ');
  await expect(items.nth(1)).toContainText('نسخة نظيفة بلا وسم');
  // لوحة المفاتيح: الأسهم تدور، وEscape يغلق ويعيد التركيز للزر
  await page.keyboard.press('ArrowUp');
  await expect(items.last()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(trigger).toBeFocused();
  // المعتمدة: «النسخة المعتمدة» بدل وسم الحالة
  const m2 = await menuOf(page, 'تسريع الخدمة');
  await expect(m2.getByRole('menuitem').first()).toContainText('النسخة المعتمدة');
});

test('الخيارات تُطلب بـ clean صريح ونوعها، والنظيفة بلا ختم والموسومة بختم الحالة', async ({ page }) => {
  const { calls, renders } = await setup(page);
  const cases = [
    ['row-dl-institutional-stamped', { clean: false, preset: 'send' }],
    ['row-dl-institutional-clean', { clean: true, preset: 'send' }],
    ['row-dl-working-stamped', { clean: false, preset: 'full' }],
    ['row-dl-working-clean', { clean: true, preset: 'full' }],
  ];
  for (const [id, want] of cases) {
    const menu = await menuOf(page);
    const [d] = await Promise.all([page.waitForEvent('download'), menu.getByTestId(id).click()]);
    const req = calls.filter((c) => c.action === 'admin.doc-export').at(-1);
    expect(req).toMatchObject({ participant_id: 'p1', ...want });
    expect(req.options.qr).toBe(false);
    const r = renders.at(-1);
    if (want.clean) {
      expect(r.name).toMatch(/-نسخة-نظيفة$/);
      expect(r.html).not.toContain(STAGE.stamp);
    } else {
      expect(r.name).toMatch(/-مقدمة$/);
      expect(r.html).toContain(STAGE.stamp);
    }
    await expect(page.getByRole('button', { name: 'تحميل وثيقة رقمنة الأرشيف' })).toBeEnabled();
  }
  expect(renders).toHaveLength(4);
});
