// المرحلة 2 من تقرير خبراء وثيقة المبادرة (2026-12-04): الوضوح والتقدم. الرقم الرئيس الواحد، والقائمة الواحدة، والإجراء اللاصق
// على الهاتف، والفصل للكتابة أولًا، وتوقع القرار. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { openRow } from './doc-rows.js';

const APP = 'http://localhost:4304/';
const RUBRIC = ['الاتساق الاستراتيجي', 'واقعية التخطيط'];
const sections = [
  { id: 'm-charter', key: 'initiative-charter', title: 'بطاقة المبادرة', dimension: 'milestone', complete: true, missing: 0, status: 'reviewed' },
  { id: 'm-wbs', key: 'wbs', title: 'هيكل تجزئة العمل', dimension: 'milestone', complete: true, missing: 0, status: 'draft', updated_at: '2026-12-01T10:00:00Z',
    criteria: [{ key: 'k1', title: 'واقعية التخطيط', anchor: 'خطة بمراحل ومالكين وتواريخ قابلة للتحقق' }] },
];
const me = {
  success: true,
  participant: { id: 'p1', full_name: 'سارة الأحمد', email: 'sara@x.sa', status: 'enrolled' },
  profile: { full_name: 'سارة الأحمد', approved: true, level: 'intermediate', track: { title: 'مسار التنفيذ المؤثر' }, work_scope: 'project' },
  journey: [['profile', 'الملف الشخصي', 'admission', 'done'], ['assessment', 'تحديد المستوى', 'admission', 'done'], ['training', 'التدريب', 'qualification', 'active']]
    .map(([key, title_ar, phase, status]) => ({ key, title_ar, phase, status, items: [], done: 0, total: 0 })), progress: 80, passkeys: 1, prompt_passkey: false,
};
const capstone = (over = {}) => ({
  success: true, initiative: 'رقمنة خدمات المستفيدين', scope: 'project', scope_title: 'مشروع',
  sections, checks: [{ key: 'raci-a', title: 'محاسب واحد لكل بند', ok: false, blocking: false }], readiness: 62, ready_min: 80, card: { state: 'approved', sla: 'يومي عمل' },
  can_submit: false, blocker: 'الجاهزية دون الحد المطلوب', tasks: { required: [{ key: 'ready', title: 'ارفع الجاهزية إلى 80٪' }], improve: [], deferred: [] },
  rubric: RUBRIC.map((title, i) => ({ key: `k${i}`, title, anchors: ['1', '2', '3', '4'] })), rubric_levels: ['دون المطلوب', 'مقبول', 'متقن', 'متميز'],
  ...over,
  capstone: { status: 'draft', status_title: 'قيد البناء', summary: '', ...over.capstone },
});
const MODEL = { success: true, initiative: 'رقمنة خدمات المستفيدين', capstone: { locked: false }, submission: { status: 'draft', answers: { goal: 'هدف' } },
  model: { id: 'm-wbs', key: 'wbs', title_ar: 'هيكل تجزئة العمل', dimension: 'milestone', min_level: 'beginner', points: 10, summary_ar: 'تجزئة العمل إلى حزم',
    fields: [{ key: 'goal', label: 'هدف الهيكل', type: 'textarea' }] } };

async function open(page, cap) {
  await page.route(/functions\/v1\/leaders-api/, async (r) => {
    const b = JSON.parse(r.request().postData() || '{}');
    const json = { me, 'capstone.get': cap, 'models.get': MODEL, certificate: { success: true, certificate: null } }[b.action];
    await r.fulfill({ json: json ?? { success: true } });
  });
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_write_view', 'full'); localStorage.setItem('mi_leaders_session', 'tok-docphase2-00000000000000'); });
  await page.goto(APP);
  await page.getByRole('button', { name: 'مبادرتي' }).first().click();
  await expect(page.getByRole('heading', { name: 'رقمنة خدمات المستفيدين' })).toBeVisible();
}

test('الرقم الرئيس «أنجزت n من N فصول أساسية»، والقائمة الواحدة برأسها سبب المنع، وزر الصفحة الواحد على الحاسوب أيضًا', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page, capstone());
  await expect(page.getByTestId('cp-progress')).toHaveText('أنجزت 1 من فصلين أساسيين · فصل مكتمل لم تُنهه');
  await openRow(page, 'tasks');
  const list = page.getByTestId('task-list');
  await expect(list.getByRole('heading', { name: 'ما بقي على وثيقتك' })).toBeVisible();
  await expect(list.getByTestId('submit-blocker')).toHaveText('الجاهزية دون الحد المطلوب');
  await expect(list.locator('[data-group="required"]')).toContainText('ارفع الجاهزية إلى 80٪');
  await expect(list.getByTestId('doc-checks')).toContainText('فحوص الاتساق');
  await expect(page.getByTestId('cp-sticky-act')).toHaveCount(1);
  await expect(page.getByTestId('cp-sticky-act')).toBeInViewport({ ratio: 1 });
  await openRow(page, 'about');
  await expect(page.getByTestId('readiness-note')).toHaveText('لا تقيس جودة المحتوى');
});

test.describe('على iPhone 14', () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  test('«تابع: الفصل التالي» لاصق أسفل الشاشة فوق شريط التبويب، ثم «قدّم الوثيقة» ذهبيًا حين تجهز', async ({ page }) => {
    await open(page, capstone());
    const act = page.getByTestId('cp-sticky-act');
    await expect(act).toBeVisible();
    await expect(act).toHaveText('تابع: هيكل تجزئة العمل');
    await page.mouse.wheel(0, 1500);
    const box = await act.boundingBox();
    const tabs = await page.locator('.tabbar').boundingBox();
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(tabs.y);
    await act.click();
    await expect(page.getByRole('heading', { name: 'هيكل تجزئة العمل' })).toBeVisible();
    // الفصل للكتابة أولًا: وضع التركيز افتراضي، والترويسة للطباعة وحدها، وزر الإكمال الواحد والتخطي ثانوي
    await expect(page.locator('.ch-layout.focus')).toHaveCount(1);
    await expect(page.locator('.ws-head')).toBeHidden();
    await expect(page.locator('.sp-bar')).toContainText('الفصل 2 من 2');
    await expect(page.getByTestId('ch-next-c')).toHaveText('الوثيقة ←');
    await page.locator('summary', { hasText: 'كيف يُقرأ عملك' }).click();
    await expect(page.getByTestId('chapter-criteria')).toContainText('واقعية التخطيط');
    await expect(page.getByTestId('chapter-criteria')).toContainText('متميز: خطة بمراحل ومالكين وتواريخ قابلة للتحقق');
  });
  test('جاهزة: الإجراء اللاصق «قدّم الوثيقة» ذهبي ينقل إلى الإقرار', async ({ page }) => {
    await open(page, capstone({ can_submit: true, blocker: null, readiness: 100, tasks: { required: [], improve: [], deferred: [] } }));
    const act = page.getByTestId('cp-sticky-act');
    await expect(act).toHaveText('قدّم الوثيقة إلى المستشار');
    await expect(act).toHaveClass(/gold/);
    await act.click();
    await expect(page.getByText('أكّد الإقرار أولًا')).toBeVisible();
    await expect(page.locator('#cp-attest')).toBeFocused();
  });
});

test('قيد المراجعة: سطر توقع القرار من إعداد البرنامج، ولا إجراء لاصق', async ({ page }) => {
  await open(page, capstone({ capstone: { status: 'submitted', status_title: 'مقدَّمة', stage: { key: 'submitted', label: 'قيد المراجعة', tone: 'blue', step: 1, steps: [{ key: 'build', title: 'بناء الفصول' }, { key: 'review', title: 'مراجعة المستشار' }, { key: 'approved', title: 'الاعتماد' }], line: 'وثيقتك عند المستشار.', expect: 'يصلك القرار عادةً خلال 7 أيام عمل، وقُدّمت في 3 ديسمبر 2026.' } } }));
  await expect(page.getByTestId('decision-expect')).toHaveText('يصلك القرار عادةً خلال 7 أيام عمل، وقُدّمت في 3 ديسمبر 2026.');
  await expect(page.getByTestId('cp-sticky-act')).toHaveCount(0);
});
