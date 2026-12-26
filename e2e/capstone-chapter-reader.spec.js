// قارئ الفصول ومتابعتها في صفحة المبادرة (المرحلتان 4 و5، 2026-12-15): يقرأ الخبير إجابات الفصل بعارض ملف العمل نفسه،
// ويتنقل بالسابق والتالي و«التالي غير المقروء» ولوحة المفاتيح، و«علّمه مقروءًا» منفصل عن الملاحظة فلا يمسحها،
// واستبدال الملاحظة بتأكيد يسمي كاتبها، و«ما تغيّر منذ قراءتك» يُجلب عند فتحه. سطح المكتب والهاتف 390، و«عرض فقط» يقرأ ولا يكتب
import { test, expect } from '@playwright/test';
import { capTab } from './support/cap-tabs.js';

const ADMIN = 'http://localhost:4303/';
const T0 = '2026-12-01T10:00:00Z', T1 = '2026-12-05T10:00:00Z';
const field = (key, label, value) => ({ key, label, type: 'text', value });
const docSections = [
  { key: 'problem', title: 'المشكلة', fields: [field('what', 'ما المشكلة', 'طوابير المراجعين في الفروع طويلة')] },
  { key: 'wbs', title: 'هيكل تجزئة العمل', fields: [field('scope', 'نطاق العمل', 'رقمنة خمس خدمات أساسية'), field('owner', 'مالك العمل', '')] },
  { key: 'benefits-register', title: 'سجل المنافع', fields: [field('main', 'المنفعة الرئيسة', 'خفض زمن الانتظار إلى النصف')] },
];
const NOTE_BY = { kind: 'expert', name: 'د. منى', mine: false, at: T0 };
function world() {
  return [
    { id: 'm-problem', sub_id: 's-problem', key: 'problem', title: 'المشكلة', icon: '◆', dimension: 'milestone', complete: true, missing: 0, status: 'reviewed', updated_at: T1, reviewed_at: T0, note: 'وضّح من يتأثر بالمشكلة', note_by: NOTE_BY },
    { id: 'm-wbs', sub_id: 's-wbs', key: 'wbs', title: 'هيكل تجزئة العمل', icon: '◆', dimension: 'milestone', complete: !wbsGap, missing: wbsGap ? 1 : 0, missing_fields: wbsGap ? ['مالك العمل'] : [], status: 'reviewed', updated_at: T0, reviewed_at: T1 },
    { id: 'm-benefits', sub_id: 's-benefits', key: 'benefits-register', title: 'سجل المنافع', icon: '◆', dimension: 'impact', complete: true, missing: 0, status: 'submitted', updated_at: T1 },
  ];
}
function server() {
  const calls = [];
  const secs = world();
  const doc = { meta: { initiative: 'رقمنة خدمات المستفيدين', participant: { name: 'سارة الأحمد' }, org: { name: 'جهة التجربة' }, scope_title: 'مشروع', track: { title: 'مسار التنفيذ المؤثر' }, status: 'submitted' }, sections: docSections };
  const capstone = () => ({ success: true, doc, capstone: { status: 'draft', revisions: 0 }, readiness: 60, sections: secs, checks: extraChecks, leader: null, max_revisions: 1, rubric: [] });
  const route = async (r) => {
    const b = JSON.parse(r.request().postData() || '{}');
    calls.push(b);
    if (b.action === 'admin.capstone') return r.fulfill({ json: capstone() });
    if (b.action === 'admin.review-submission') {
      const x = secs.find((s) => s.sub_id === b.id);
      x.reviewed_at = '2026-12-10T10:00:00Z';
      if (!b.mark_read) { x.note = b.feedback || null; x.note_by = b.feedback ? { kind: 'admin', mine: true, at: x.reviewed_at } : undefined; }
      return r.fulfill({ json: { success: true } });
    }
    if (b.action === 'admin.capstone-chapter-since') return r.fulfill({ json: { success: true, from: { version: 2, at: T0 }, fields: [{ key: 'what', label: 'ما المشكلة', before: 'الطوابير طويلة', after: 'طوابير المراجعين في الفروع طويلة' }] } });
    return r.fulfill({ json: { success: true, orgs: [], unassigned: {}, capstones: [] } });
  };
  return { calls, route, secs };
}
async function open(page, srv, role = 'admin') {
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, srv.route);
  await page.goto(ADMIN);
  await page.evaluate((rid) => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مستشار', email: 'a@x', role_id: rid }, ts: Date.now() })), role);
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  await page.evaluate(() => { location.hash = '#/leaders/capstones/p1'; });
  await expect(page.getByRole('heading', { name: 'رقمنة خدمات المستفيدين' })).toBeVisible();
  await capTab(page, 'الفصول');
}
let extraChecks = [];
let wbsGap = false;
const row = (page, k) => page.locator(`.cps-secs li[data-chapter="${k}"]`);

for (const vp of [{ name: 'سطح المكتب', size: { width: 1280, height: 900 } }, { name: 'الهاتف 390', size: { width: 390, height: 844 } }]) {
  test(`${vp.name}: القارئ يعرض إجابات الفصل ويتنقل بالترتيب و«التالي غير المقروء» ولوحة المفاتيح`, async ({ page }) => {
    await page.setViewportSize(vp.size);
    const srv = server();
    await open(page, srv);
    await expect(page.getByTestId('chips-legend')).toContainText('لم تقرأه');
    await expect(page.getByTestId('read-counter')).toHaveText('3 من 3 فصول وصلت، قرأت منها واحدًا');
    await expect(page.getByTestId('read-full')).toHaveText('اقرأ الوثيقة كاملة');
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth);
    const before = await wide();
    await row(page, 'problem').getByTestId('chapter-read').click();
    const reader = page.getByTestId('chapter-reader');
    await expect(reader).toHaveAttribute('data-reading', 'problem');
    await expect(reader.getByRole('heading', { name: 'المشكلة' })).toBeFocused();
    await expect(reader.frameLocator('iframe').locator('body')).toContainText('طوابير المراجعين في الفروع طويلة');
    // ما تغيّر منذ قراءتك: الوقت ظاهر، والفرق يُجلب عند فتحه وحده
    await expect(reader.getByTestId('reader-changed')).toContainText('تغيّر بعد قراءتك');
    expect(srv.calls.some((c) => c.action === 'admin.capstone-chapter-since')).toBe(false);
    await reader.getByTestId('chapter-since').locator('summary').click();
    await expect(reader.getByTestId('chapter-since')).toContainText('ما تغيّر منذ آخر نسخة مسلّمة قبل قراءتك');
    await expect(reader.getByTestId('chapter-since').locator('table')).toContainText('ما المشكلة');
    expect(srv.calls.find((c) => c.action === 'admin.capstone-chapter-since')).toMatchObject({ participant_id: 'p1', key: 'problem' });
    // التالي بالترتيب، و«التالي غير المقروء» يقفز فوق المقروء
    await reader.getByTestId('reader-next').click();
    await expect(reader).toHaveAttribute('data-reading', 'wbs');
    await reader.getByTestId('reader-next-unread').click();
    await expect(reader).toHaveAttribute('data-reading', 'benefits-register');
    await expect(reader.getByTestId('reader-next')).toBeDisabled();
    // → السابق ← التالي، ولا تنقل والكتابة في حقل
    await page.keyboard.press('ArrowRight');
    await expect(reader).toHaveAttribute('data-reading', 'wbs');
    await page.keyboard.press('KeyJ');
    await expect(reader).toHaveAttribute('data-reading', 'benefits-register');
    await reader.getByTestId('note-edit').click();
    await reader.locator('textarea').fill('ك');
    await reader.locator('textarea').press('KeyK');
    await expect(reader).toHaveAttribute('data-reading', 'benefits-register');
    // Escape في حقل الملاحظة لا يغلق القارئ
    await reader.locator('textarea').press('Escape');
    await expect(reader).toHaveAttribute('data-reading', 'benefits-register');
    await reader.getByRole('button', { name: 'إلغاء' }).click();
    // القارئ لا يضيف تمريرًا أفقيًا، ويبقى داخل عرض الشاشة
    expect(await wide()).toBeLessThanOrEqual(before);
    const box = await reader.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(-1);
    expect(box.x + box.width).toBeLessThanOrEqual(vp.size.width + 1);
    // Escape خارج الحقول يغلقه ويعيد التركيز إلى «اقرأ» في صف الفصل
    await reader.getByRole('heading').first().focus();
    await page.keyboard.press('Escape');
    await expect(reader).toHaveCount(0);
    await expect(row(page, 'benefits-register').getByTestId('chapter-read')).toBeFocused();
  });
}

test('صف بطاقة المبادرة: لا «علّمه مقروءًا» ولا «ملاحظة» يرفضهما الخادم', async ({ page }) => {
  const srv = server();
  srv.secs.unshift({ id: 'm-charter', sub_id: 's-charter', key: 'initiative-charter', title: 'بطاقة المبادرة', icon: '◆', dimension: 'milestone', complete: true, missing: 0, status: 'submitted', updated_at: T1, chapter_note: false });
  await open(page, srv);
  const c = row(page, 'initiative-charter');
  await c.getByTestId('chapter-read').click();
  const reader = page.getByTestId('chapter-reader');
  await expect(reader).toHaveAttribute('data-reading', 'initiative-charter');
  await expect(reader.getByTestId('mark-read')).toHaveCount(0);
  await expect(reader.getByTestId('note-edit')).toHaveCount(0);
  await expect(c.getByTestId('note-edit')).toHaveCount(0);
  await expect(row(page, 'problem').getByTestId('note-edit')).toHaveCount(1);
});

test('علّمه مقروءًا لا يمسح الملاحظة ويحدّث العدّاد، واستبدال الملاحظة بتأكيد يسمي كاتبها', async ({ page }) => {
  const srv = server();
  await open(page, srv);
  const p = row(page, 'problem');
  // تغيّر الفصل بعد الملاحظة: السطر يقول ذلك، والقراءة من القارئ والملاحظة فيه بنصها
  await expect(p.getByTestId('chapter-state')).toHaveText('تغيّر بعد ملاحظة الخبير د. منى');
  await p.getByTestId('chapter-read').click();
  const reader = page.getByTestId('chapter-reader');
  await expect(reader.getByTestId('chapter-note')).toContainText('وضّح من يتأثر بالمشكلة');
  await reader.getByTestId('mark-read').click();
  await expect.poll(() => srv.calls.find((c) => c.action === 'admin.review-submission')).toMatchObject({ id: 's-problem', status: 'reviewed', mark_read: true });
  expect(srv.calls.find((c) => c.action === 'admin.review-submission').feedback).toBeUndefined();
  await expect(page.getByTestId('read-counter')).toHaveText('3 من 3 فصول وصلت، قرأت منها اثنين');
  await expect(p.getByTestId('chapter-note')).toContainText('وضّح من يتأثر بالمشكلة');
  await expect(reader.getByTestId('mark-read')).toHaveCount(0);
  await reader.getByTestId('reader-close').click();
  // تعديل الملاحظة القائمة: كاتبها فوق النص، والحفظ فوقها بتأكيد
  await p.getByTestId('note-edit').click();
  await expect(p.getByTestId('note-meta')).toContainText('ملاحظة الخبير د. منى');
  await expect(p.locator('textarea')).toHaveValue('وضّح من يتأثر بالمشكلة');
  await p.locator('textarea').fill('وضّح الفئات المتأثرة بالأرقام');
  await p.getByTestId('note-save').click();
  const dlg = page.getByRole('alertdialog');
  await expect(dlg).toContainText('تحل الملاحظة الجديدة محل «ملاحظة الخبير د. منى»');
  await dlg.getByRole('button', { name: 'إلغاء' }).click();
  await expect.poll(() => srv.calls.filter((c) => c.action === 'admin.review-submission').length).toBe(1);
  await p.getByTestId('note-save').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'احفظ الملاحظة' }).click();
  await expect.poll(() => srv.calls.filter((c) => c.action === 'admin.review-submission').at(-1)).toMatchObject({ feedback: 'وضّح الفئات المتأثرة بالأرقام', note_only: true });
  await expect(p.getByTestId('chapter-note')).toContainText('ملاحظتك');
  // النص الفارغ لا يحفظ «قرأته»: الحذف زر صريح بتأكيد
  await p.getByTestId('note-edit').click();
  await p.locator('textarea').fill('');
  await expect(p.getByTestId('note-save')).toBeDisabled();
  await p.getByTestId('note-delete').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'احذف الملاحظة' }).click();
  await expect.poll(() => srv.calls.filter((c) => c.action === 'admin.review-submission').at(-1)).toMatchObject({ feedback: '', note_only: true });
  await expect(p.getByTestId('chapter-note')).toHaveCount(0);
});

test('«عرض فقط»: يقرأ ويتنقل بلا زر كتابة', async ({ page }) => {
  const srv = server();
  await open(page, srv, 'viewer');
  await row(page, 'problem').getByTestId('chapter-read').click();
  const reader = page.getByTestId('chapter-reader');
  await expect(reader.frameLocator('iframe').locator('body')).toContainText('طوابير المراجعين');
  await reader.getByTestId('reader-next').click();
  await expect(reader).toHaveAttribute('data-reading', 'wbs');
  await expect(page.getByTestId('mark-read')).toHaveCount(0);
  await expect(page.getByTestId('note-edit')).toHaveCount(0);
  await reader.getByTestId('reader-prev').click();
  await expect(reader.getByTestId('chapter-note')).toContainText('وضّح من يتأثر بالمشكلة');
});

test('الفحص المخفق رابط يفتح «الوثيقة» عند فصله، ودليل الشارات مطوي ابتداءً', async ({ page }) => {
  extraChecks = [{ key: 'wbs-owner', ok: false, title: 'مالك لكل مهمة', detail: 'مهمة بلا مالك' }, { key: 'sponsor', ok: true, title: 'راعٍ مسمّى' }];
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, server());
    await expect(page.getByTestId('how-to-read')).not.toHaveAttribute('open', '');
    await expect(page.getByTestId('chips-legend')).toBeHidden();
    await page.getByTestId('how-to-read').locator('summary').click();
    await expect(page.getByTestId('chips-legend')).toBeVisible();
    await capTab(page, 'الفحوص');
    await expect(page.getByTestId('check-jump')).toHaveCount(1);
    if (process.env.GAP_SHOTS) await page.screenshot({ path: `${process.env.GAP_SHOTS}/gl-admin-board-1440.png`, fullPage: true });
    await page.getByTestId('check-jump').click();
    await expect(page.getByTestId('gap-doc-view')).toBeVisible();
    await page.waitForFunction(() => !!document.querySelector('[data-testid="gap-doc-view"] iframe')?.contentDocument?.querySelector('[data-gap-last]'), null, { timeout: 15000 });
  } finally { extraChecks = []; }
});

test('القارئ: الحقل الناقص رابط يقفز إلى سطره «لم يُكتب بعد» داخل الفصل', async ({ page }) => {
  wbsGap = true;
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, server());
    await row(page, 'wbs').getByTestId('chapter-read').click();
    const reader = page.getByTestId('chapter-reader');
    await expect(reader.frameLocator('iframe').locator('#sec-wbs-owner')).toContainText('لم يُكتب بعد');
    await reader.getByTestId('reader-field-jump').click();
    await page.waitForFunction(() => document.querySelector('[data-testid="reader-frame"]')?.contentDocument?.querySelector('[data-gap-last]')?.id === 'sec-wbs-owner');
  } finally { wbsGap = false; }
});
