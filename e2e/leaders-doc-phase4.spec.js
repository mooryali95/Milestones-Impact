// المرحلة 4 من تقرير خبراء وثيقة المبادرة (2026-12-05): المفردات والفخامة. اسم الحالة الواحد ومسرد الإجراءات للمشارك،
// ولغة الزوايا الواحدة 2px، ومكوّن المقارنة على مستوى الكلمة عند الإدارة، وشبكة بطاقات الراعي. الخلفية مُحاكاة.
// DOCUX_SHOTS=<مجلد>: يحفظ لقطات المراجعة فيه، وبلاه لا لقطة.
import { test, expect } from '@playwright/test';
import { capTab } from './support/cap-tabs.js';
import { openRow } from './doc-rows.js';

const APP = 'http://localhost:4304/';
const ADMIN = 'http://localhost:4303/';
const SHOTS = process.env.DOCUX_SHOTS || '';
const shot = async (page, name, opts = {}) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, ...opts }); };

const sections = [
  { id: 'm-charter', key: 'initiative-charter', title: 'بطاقة المبادرة', dimension: 'milestone', complete: true, missing: 0, status: 'reviewed' },
  { id: 'm-wbs', key: 'wbs', title: 'هيكل تجزئة العمل', dimension: 'milestone', complete: true, missing: 0, status: 'draft', updated_at: '2026-12-01T10:00:00Z' },
];
const me = {
  success: true,
  participant: { id: 'p1', full_name: 'سارة الأحمد', email: 'sara@x.sa', status: 'enrolled' },
  profile: { full_name: 'سارة الأحمد', approved: true, level: 'intermediate', track: { title: 'مسار التنفيذ المؤثر' }, work_scope: 'project' },
  journey: [['profile', 'الملف الشخصي', 'admission', 'done'], ['assessment', 'تحديد المستوى', 'admission', 'done'], ['training', 'التدريب', 'qualification', 'active']]
    .map(([key, title_ar, phase, status]) => ({ key, title_ar, phase, status, items: [], done: 0, total: 0 })), progress: 80, passkeys: 1, prompt_passkey: false,
};
const capstone = {
  success: true, initiative: 'رقمنة خدمات المستفيدين', scope: 'project', scope_title: 'مشروع', sections, checks: [], readiness: 92, ready_min: 80, card: { state: 'approved' },
  can_submit: true, tasks: { required: [], improve: [], deferred: [] }, rubric: [], rubric_levels: ['دون المطلوب', 'مقبول', 'متقن', 'متميز'],
  capstone: { status: 'draft', status_title: 'مسودة', summary: '', stage: { key: 'draft', label: 'مسودة', tone: '', step: 0, steps: [{ key: 'build', title: 'بناء الفصول' }, { key: 'review', title: 'مراجعة المستشار' }, { key: 'approved', title: 'الاعتماد' }], line: 'تكتب وتحفظ، ولم تُقدَّم بعد.', download: 'تحميل المسودة' } },
};

test('المشارك: اسم الحالة الواحد، و«ماذا تعني هذه الحالات؟» مطوية بسطر لكل إجراء، والزوايا 2px', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.route(/functions\/v1\/leaders-api/, async (r) => {
    const b = JSON.parse(r.request().postData() || '{}');
    await r.fulfill({ json: { me, 'capstone.get': capstone, certificate: { success: true, certificate: null } }[b.action] ?? { success: true } });
  });
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_session', 'tok-docphase4-00000000000000'); });
  await page.goto(APP);
  await page.getByRole('button', { name: 'مبادرتي' }).first().click();
  await expect(page.getByRole('heading', { name: 'رقمنة خدمات المستفيدين' })).toBeVisible();
  await openRow(page, 'about');
  await expect(page.getByTestId('cp-stage')).toHaveText('مسودة');
  const g = page.getByTestId('cp-glossary');
  await expect(g.locator('summary')).toHaveText('ماذا تعني هذه الحالات؟');
  await expect(g.locator('dt').first()).toBeHidden();
  await g.locator('summary').click();
  await expect(g.locator('dt')).toHaveText(['إعادة للتحسين', 'طلب تعديل', 'إعادة التقديم', 'السحب', 'اقتراح تحديث', 'التظلم']);
  await expect(g).not.toContainText(/إرسال|تسليم/);
  // لغة الزوايا الواحدة (قرار المالك 2026-12-05): الزر والواجهة 2px كالهوية وملف PDF
  const radius = await page.getByTestId('cp-sticky-act').evaluate((el) => getComputedStyle(el).borderTopLeftRadius);
  expect(radius).toBe('2px');
  await shot(page, 'after-p4-desktop-participant', { fullPage: false });
});

test('الإدارة: «ما تغيّر» سطر واحد بالكلمة المحذوفة مشطوبة والمضافة مسطّرة، والنصان كاملان بزر', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const doc = { meta: { initiative: 'رقمنة خدمات المستفيدين', participant: { name: 'سارة الأحمد' }, org: { name: 'جهة التجربة' }, scope_title: 'مشروع' }, sections: [], tracking: null };
  const changes = { from: { at: '2026-11-20T08:00:00Z' }, to: { at: '2026-11-25T08:00:00Z' }, chapters: [{ key: 'wbs', title: 'هيكل تجزئة العمل', state: 'changed',
    fields: [{ key: 'goal', label: 'هدف الهيكل', before: 'نبدأ بالتجربة في فرعين خلال الربع الأول', after: 'نبدأ بالتجربة في ثلاثة فروع خلال الربع الأول' }] }] };
  const cap = { success: true, doc, readiness: 90, checks: [], leader: null, max_revisions: 1, priority: null, qr_state: null, sections: [],
    capstone: { status: 'submitted', revisions: 1, submitted_at: '2026-11-25T08:00:00Z' }, return_kind: 'counted', sponsor_email: null, changes,
    rubric: [{ key: 'r1', title: 'وضوح المشكلة', anchors: ['ضعيف', 'مقبول', 'جيد', 'ممتاز'] }],
    decision_state: { stage: 'submitted', waiting_on: 'reviewer', since: '2026-11-25T08:00:00Z', line: 'قدّم المشارك الوثيقة، وهي بانتظار القرار: تقييم بالمعيار أو إعادة للتحسين.', final: false, decided_by: null, decided_at: null, card: null } };
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    const replies = { 'admin.orgs': { success: true, orgs: [], unassigned: {} }, 'admin.capstones': { success: true, capstones: [] }, 'admin.capstone': cap };
    await route.fulfill({ json: replies[b.action] ?? { success: true } });
  });
  await page.goto(ADMIN);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() })));
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  await page.evaluate(() => { location.hash = '#/leaders/capstones/p1'; });
  await capTab(page, 'النسخ والسجل');
  const box = page.getByRole('region', { name: 'ما تغيّر منذ النسخة السابقة' });
  await box.locator('summary').first().click();
  const diff = box.getByTestId('field-diff');
  await expect(diff.locator('del')).toContainText('فرعين');
  await expect(diff.locator('ins')).toContainText('ثلاثة فروع');
  await expect(diff).toContainText('المحذوف: كلمة واحدة · المضاف: كلمتان');
  await expect(box.locator('thead th')).toHaveText(['الحقل', 'التغيير']);
  await box.scrollIntoViewIfNeeded();
  await shot(page, 'after-p4-desktop-admin-diff');
  await diff.getByRole('button', { name: 'اعرض النصين كاملين' }).click();
  await expect(diff.locator('del')).toHaveCount(0);
  await expect(diff).toContainText('نبدأ بالتجربة في فرعين خلال الربع الأول');
});

const sponsorRoute = async (page) => {
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    const doc = { meta: { initiative: 'رقمنة خدمات المستفيدين', participant: { name: 'سارة الأحمد' }, org: { name: 'جهة التجربة' }, scope_title: 'مشروع', start: '2026-01-01', end: '2026-06-30' }, cost: { withContingency: 440000 }, sections: [{}, {}, {}] };
    await route.fulfill({ json: { 'sponsor.get': { success: true, sponsor: 'د. خالد', doc } }[b.action] ?? { success: false, message: 'غير متوقع' } });
  });
  await page.goto(`${APP}sponsor?t=tok-sponsor-00000000000000000000`);
  await expect(page.getByText('440,000 ريال')).toBeVisible();
};
const rows = (page) => page.locator('.sp-meta > div').evaluateAll((els) => new Set(els.map((e) => Math.round(e.getBoundingClientRect().top))).size);

test('الراعي: أربع بطاقات في صف واحد على الحاسوب، والقيمة أكبر من عنوانها', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await sponsorRoute(page);
  expect(await rows(page)).toBe(1);
  const [dt, dd] = await Promise.all(['dt', 'dd'].map((t) => page.locator(`.sp-meta ${t}`).first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize))));
  expect(dd).toBeGreaterThan(dt);
  await expect(page.getByText('وقيّمها المستشار')).toBeVisible();
});

test.describe('على iPhone 14', () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  // بلا بطاقات على الهاتف (تصور شاشات الخبير والجهة، 2026-12-29): كل حقيقة سطر بعرض الصفحة
  test('الراعي: كل حقيقة سطر كامل، فلا تبقى واحدة بجانب فراغ', async ({ page }) => {
    await sponsorRoute(page);
    expect(await rows(page)).toBe(4);
    const [list, line] = await Promise.all([page.locator('.sp-meta').boundingBox(), page.locator('.sp-meta > div').first().boundingBox()]);
    expect(Math.abs(list.width - line.width)).toBeLessThan(2);
    await shot(page, 'after-p4-phone-sponsor');
  });
});
