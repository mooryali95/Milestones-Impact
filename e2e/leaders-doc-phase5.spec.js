// المرحلة 5 من تقرير خبراء وثيقة المبادرة (2026-12-05): الحلقة المنهجية. التقييم الذاتي الاختياري قبل التقديم ويُرسل معه،
// و«تطور وثيقتك» من أول تقديم ونمو القائد بجواره للقراءة، والفارق بين تقديره وتقدير مستشاره بعد الاعتماد. الخلفية مُحاكاة.
// DOCUX_SHOTS=<مجلد>: يحفظ لقطات المراجعة فيه، وبلاه لا لقطة.
import { test, expect } from '@playwright/test';

const APP = 'http://localhost:4304/';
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
const rubric = [
  { key: 'strategy', title: 'الاتساق الاستراتيجي', dimension: 'impact', anchors: ['المشكلة عامة', 'مشكلة محددة', 'مشكلة بالأرقام وربط صريح', 'مسوغ مقنع لصاحب القرار'] },
  { key: 'value', title: 'القيمة والدليل', dimension: 'impact', anchors: ['منافع وصفية', 'مؤشرات بلا خط أساس', 'مؤشرات بخط أساس ومستهدف', 'سلسلة نتائج متماسكة'] },
];
const steps = [{ key: 'build', title: 'بناء الفصول' }, { key: 'review', title: 'مراجعة المستشار' }, { key: 'approved', title: 'الاعتماد' }];
const draft = {
  success: true, initiative: 'رقمنة خدمات المستفيدين', scope: 'project', scope_title: 'مشروع', sections, checks: [], readiness: 92, ready_min: 80, card: { state: 'approved' },
  can_submit: true, tasks: { required: [], improve: [], deferred: [] }, rubric, rubric_levels: ['دون المطلوب', 'مقبول', 'متقن', 'متميز'], self_assessment: true, self: null,
  capstone: { status: 'draft', status_title: 'مسودة', summary: '', stage: { key: 'draft', label: 'مسودة', tone: '', step: 0, steps, line: 'تكتب وتحفظ، ولم تُقدَّم بعد.', download: 'تحميل المسودة' } },
};
const journey = {
  items: [{ at: '2026-11-01T00:00:00Z', key: 'submit', label: 'التقديم' }, { at: '2026-11-15T00:00:00Z', key: 'return', label: 'أُعيدت للتحسين' }, { at: '2026-11-20T00:00:00Z', key: 'resubmit', label: 'إعادة التقديم' }, { at: '2026-11-25T00:00:00Z', key: 'approve', label: 'الاعتماد' }],
  growth: { line_ar: 'قدّمتها أول مرة في 1 نوفمبر 2026، ثم حسّنتها مرة واحدة، وتغيّر فيها 3 فصول، واعتُمدت في 25 نوفمبر 2026.', rounds: 1, changed: 3, levels: null },
  growth_later: false,
  leader: { line: 'مؤشرك العام في الأطر الثلاثة: 52 في البداية، و68 في القياس البعدي.', verdict: 'تقدّم أكبر من تذبذب القياس الطبيعي.', trend: 'up' },
};
const approved = {
  ...draft, can_submit: false, self: { scores: { strategy: 4, value: 2 }, at: '2026-11-20T00:00:00Z' },
  self_gap: { rows: [{ key: 'strategy', title: 'الاتساق الاستراتيجي', self: 'متميز', advisor: 'متقن', gap: 'above' }, { key: 'value', title: 'القيمة والدليل', self: 'مقبول', advisor: 'مقبول', gap: 'same' }],
    line_ar: 'طابق تقديرك تقدير مستشارك في بُعد واحد، وقدّرت نفسك أعلى في بُعد واحد.' },
  capstone: { status: 'approved', status_title: 'معتمدة', summary: '', approved_at: '2026-11-25T00:00:00Z', review: { score: 72, scores: { strategy: 3, value: 2 } },
    stage: { key: 'approved', label: 'معتمدة', tone: 'ok', step: 2, steps, line: 'اعتُمدت وثيقة مبادرتك.', reviewDone: true, done: true } },
};

const serve = async (page, cap, calls = []) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await page.route(/functions\/v1\/leaders-api/, async (r) => {
    const b = JSON.parse(r.request().postData() || '{}');
    calls.push(b);
    const reply = { me, 'capstone.get': cap, 'capstone.submit': { ...cap, capstone: { ...cap.capstone, status: 'submitted' } }, 'capstone.journey': { success: true, journey }, certificate: { success: true, certificate: null }, 'tracking.get': { success: false, message: 'لا متابعة بعد' } }[b.action];
    await r.fulfill({ json: reply ?? { success: true } });
  });
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_session', 'tok-docphase5-00000000000000'); });
  await page.goto(APP);
  await page.getByRole('button', { name: 'مبادرتي' }).first().click();
  await expect(page.getByRole('heading', { name: 'رقمنة خدمات المستفيدين' })).toBeVisible();
};

test('المشارك: يقدّر وثيقته بالمعيار اختياريًا قبل التقديم، ويُرسل تقديره مع التقديم وحده', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const calls = [];
  await serve(page, draft, calls);
  const box = page.getByTestId('self-assess');
  await expect(box.locator('summary')).toHaveText('قدّر وثيقتك بالمعيار (اختياري)');
  await box.locator('summary').click();
  const groups = box.getByTestId('rubric-levels');
  await expect(groups).toHaveCount(2);
  await groups.nth(0).getByRole('radio').nth(3).click();
  await groups.nth(1).getByRole('radio').nth(1).click();
  await expect(box.locator('summary')).toContainText('(2 من 2)');
  await box.scrollIntoViewIfNeeded();
  await shot(page, 'after-p5-desktop-self-assess');
  await page.getByTestId('attest').locator('input').check();
  await page.getByRole('button', { name: 'قدّم الوثيقة إلى المستشار' }).click();
  await page.getByTestId('submit-ask').getByRole('button', { name: 'قدّم الوثيقة' }).click();
  await expect.poll(() => calls.find((c) => c.action === 'capstone.submit')).toBeTruthy();
  expect(calls.find((c) => c.action === 'capstone.submit').self_scores).toEqual({ strategy: 4, value: 2 });
});

test('المشارك بلا الإعداد: لا تقييم ذاتي، ولا يُرسل شيء منه', async ({ page }) => {
  const calls = [];
  await serve(page, { ...draft, self_assessment: false }, calls);
  await expect(page.getByTestId('attest')).toBeVisible();
  await expect(page.getByTestId('self-assess')).toHaveCount(0);
});

test.describe('الجوال', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test('المشارك بعد الاعتماد: الفارق بين تقديره وتقدير مستشاره، و«تطور وثيقتك» من أول تقديم ونمو القائد للقراءة', async ({ page }) => {
    await serve(page, approved);
    const gap = page.getByTestId('self-gap');
    await expect(gap.locator('summary')).toHaveText('تقديرك وتقدير مستشارك');
    await gap.locator('summary').click();
    await expect(gap.locator('tbody tr').first().locator('td')).toHaveText(['متميز', 'متقن']);
    await expect(gap).not.toContainText(/[0-9]/);
    // على الهاتف «مسيرة وثيقتك» داخل الطي الواحد «كيف تعمل هذه الصفحة؟» (تدقيق الهاتف 2026-12-18)
    await page.locator('[data-first-open-fold="capstone"] > summary').click();
    const card = page.getByTestId('doc-journey');
    await card.locator('summary').click();
    await expect(card.getByTestId('journey-growth')).toContainText('تطور وثيقتك');
    await expect(card.getByTestId('journey-evolution')).toContainText('ثم حسّنتها مرة واحدة');
    await expect(card.getByTestId('journey-leader')).toContainText('نموك قائدًا');
    // التاريخ بالعربية من وقت المحطة الكامل، لا الطابع الزمني الخام
    await expect(card.getByTestId('journey-items').locator('li').first()).toContainText('1 نوفمبر 2026');
    await expect(card.getByTestId('journey-items')).not.toContainText('T00');
    await expect(card).not.toContainText('نموك منذ خط الأساس');
    await card.getByTestId('journey-leader').scrollIntoViewIfNeeded();
    await shot(page, 'after-p5-phone-journey');
  });
});
