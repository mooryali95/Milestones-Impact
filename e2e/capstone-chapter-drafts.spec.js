// مسودات المشارك في قارئ الإدارة (تصور صفحة المبادرة، المرحلة ب، قرار المالك 2026-12-16): الإدارة ترى ما كتبه المشارك ولو لم
// يُرسله، بشريط «مسودة لم تُرسل · آخر تعديل …» وإطار مميز، للقراءة وحدها بلا ملاحظة ولا «قرأت». والعداد المقسوم «مُرسلة · مسودة».
// سطح المكتب والهاتف 390
import { test, expect } from '@playwright/test';
import { capTab } from './support/cap-tabs.js';

const ADMIN = 'http://localhost:4303/';
const T0 = '2026-12-01T10:00:00Z';
const field = (key, label, value) => ({ key, label, type: 'text', value });
const docSections = [
  { key: 'problem', title: 'المشكلة', fields: [field('what', 'ما المشكلة', 'طوابير المراجعين في الفروع طويلة')] },
  { key: 'wbs', title: 'هيكل تجزئة العمل', fields: [field('scope', 'نطاق العمل', 'مسودة نطاق لم تُرسل بعد')] },
];
function server() {
  const recent = new Date(Date.now() - 20 * 60e3).toISOString();
  const secs = [
    { id: 'm-problem', sub_id: 's-problem', key: 'problem', title: 'المشكلة', icon: '◆', dimension: 'milestone', complete: true, missing: 0, status: 'submitted', updated_at: T0, submitted_at: T0 },
    { id: 'm-wbs', sub_id: 's-wbs', key: 'wbs', title: 'هيكل تجزئة العمل', icon: '◆', dimension: 'milestone', complete: true, missing: 0, status: 'draft', updated_at: recent, submitted_at: null },
  ];
  const doc = { meta: { initiative: 'رقمنة خدمات المستفيدين', participant: { name: 'سارة الأحمد' }, org: { name: 'جهة التجربة' }, scope_title: 'مشروع', track: { title: 'مسار التنفيذ المؤثر' }, status: 'draft' }, sections: docSections };
  const capstone = () => ({ success: true, doc, capstone: { status: 'draft', revisions: 0 }, readiness: 60, sections: secs, checks: [], leader: null, max_revisions: 1, rubric: [] });
  return async (r) => {
    const b = JSON.parse(r.request().postData() || '{}');
    if (b.action === 'admin.capstone') return r.fulfill({ json: capstone() });
    return r.fulfill({ json: { success: true, orgs: [], unassigned: {}, capstones: [] } });
  };
}
async function open(page) {
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, server());
  await page.goto(ADMIN);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() })));
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  await page.evaluate(() => { location.hash = '#/leaders/capstones/p1'; });
  await expect(page.getByRole('heading', { name: 'رقمنة خدمات المستفيدين' })).toBeVisible();
  await capTab(page, 'الفصول');
}
const row = (page, k) => page.locator(`.cps-secs li[data-chapter="${k}"]`);

for (const vp of [{ name: 'سطح المكتب', size: { width: 1280, height: 900 } }, { name: 'الهاتف 390', size: { width: 390, height: 844 } }]) {
  test(`${vp.name}: الإدارة تقرأ المسودة بشريطها، للقراءة وحدها، والعنوان يعدّ ما وصل`, async ({ page }) => {
    await page.setViewportSize(vp.size);
    await open(page);
    await expect(page.getByTestId('read-counter')).toHaveText('وصل فصل واحد من فصلين، ولم تقرأه بعد');
    await expect(row(page, 'wbs').getByTestId('chapter-draft')).toHaveText('مسودة لم تُرسل');
    await expect(row(page, 'problem').getByTestId('chapter-draft')).toHaveCount(0);
    await row(page, 'wbs').getByTestId('chapter-read').click();
    const reader = page.getByTestId('chapter-reader');
    await expect(reader).toHaveAttribute('data-reading', 'wbs');
    await expect(reader.getByTestId('reader-draft')).toContainText('مسودة لم تُرسل');
    await expect(reader.getByTestId('reader-draft')).toContainText('آخر تعديل منذ');
    await expect(reader.getByTestId('reader-empty')).toHaveCount(0);
    await expect(reader.getByTestId('reader-frame')).toHaveAttribute('data-draft', 'true');
    await expect(reader.frameLocator('iframe').locator('body')).toContainText('مسودة نطاق لم تُرسل بعد');
    // للقراءة وحدها: لا ملاحظة ولا «علّمه مقروءًا» على المسودة
    await expect(reader.getByTestId('note-edit')).toHaveCount(0);
    await expect(reader.getByTestId('mark-read')).toHaveCount(0);
    // المُرسل بلا شريط المسودة
    await reader.getByTestId('reader-prev').click();
    await expect(reader).toHaveAttribute('data-reading', 'problem');
    await expect(reader.getByTestId('reader-draft')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  });
}
