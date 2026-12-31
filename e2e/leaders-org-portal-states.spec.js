// بوابة منسق الجهة: تعطل الخادم عند الفتح (org-3)، ورابط البريد المستعمل مع جلسة نافذة (org-4)، وقرار المقيّم
// دون إعادة اللوحة (org-5)، و«يحتاج تدخلك» بنقرة (org-7)، والمبادرات بطاقات على الجوال (org-8)، وخطوة الرمز (org-10).
// الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { guardDesign } from './support/design-guard.js';

guardDesign(test);

const APP = 'http://localhost:4304/';
const SESSION = 'mi_leaders_coord_session';
const ME = { success: true, consent_needed: false, coordinator: { full_name: 'منسقة' }, org: { name: 'وزارة التجربة' } };
const day = (n) => new Date(Date.now() - n * 864e5).toISOString();
const raters = [
  { id: 'r1', participant_id: 'p1', participant: 'سارة الأحمد', email: 'boss@gmail.com', full_name: 'خالد', relation_ar: 'المدير المباشر', phase: 'pre', flags_ar: ['بريد عام'] },
  { id: 'r2', participant_id: 'p2', participant: 'عمر الزهراني', email: 'peer@gmail.com', full_name: 'منى', relation_ar: 'زميل', phase: 'pre', flags_ar: ['بريد عام'] },
];
const dashboard = (pending = raters) => ({
  success: true, org: { name: 'وزارة التجربة', seats: null }, permissions: { list: true, scores: false, contact: false, export: false, activity: true },
  kpis: { total: 4, joined_week: 0, active_week: 1, approved: 2, completed: 0, avg_progress: 20 }, funnel: { registered: 4, approved: 2 }, by_track: {}, by_via: {},
  participants: [
    { id: 'p1', full_name: 'سارة الأحمد', status: 'enrolled', stage: 'التدريب', progress: 40, last_login_at: day(1) },
    { id: 'p2', full_name: 'عمر الزهراني', status: 'enrolled', stage: 'التأهيل', progress: 30, last_login_at: day(20) },
    { id: 'p3', full_name: 'ليلى القحطاني', status: 'registered', stage: 'التأهيل', progress: 5, last_login_at: day(2) },
    { id: 'p4', full_name: 'فهد العتيبي', status: 'profiled', stage: 'الملف الشخصي', progress: 10, last_login_at: day(3) },
  ],
  impact: null, outcomes: null, raters_pending: pending,
  initiatives: [{ participant_id: 'p1', full_name: 'سارة الأحمد', initiative: 'رقمنة خدمة إصدار التصاريح في الجهة', objective: 'تقليل زمن الإصدار', scope: 'project', status: 'approved', status_title: 'معتمدة', cost: 250000,
    tracking: { health: 'green', health_title: 'في المسار', benefits: { realization: 40 } } }],
});

function mock(page, handlers) {
  const sent = [];
  return page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    sent.push(b);
    const h = handlers[b.action];
    const r = typeof h === 'function' ? h(b, sent) : h;
    if (r?.status) return route.fulfill({ status: r.status, json: r.json });
    return route.fulfill({ json: r ?? { success: true } });
  }).then(() => sent);
}

test('org-3: تعطل الخادم عند الفتح يعرض الخطأ بمرجعه وإعادة المحاولة، لا شاشة الدخول', async ({ page }) => {
  let down = true;
  const sent = await mock(page, {
    'coord.me': () => (down ? { status: 500, json: { success: false, message: 'خطأ داخلي في الخادم (المرجع ab12cd34)', code: 'internal' } } : ME),
    'coord.dashboard': dashboard([]),
  });
  await page.addInitScript(([k, t]) => localStorage.setItem(k, t), [SESSION, 'c'.repeat(40)]);
  await page.goto(APP + 'org');
  await expect(page.getByRole('alert')).toContainText('ab12cd34');
  await expect(page.getByRole('heading', { name: 'دخول مسؤول الجهة' })).toHaveCount(0);
  await expect.poll(async () => await page.evaluate((k) => localStorage.getItem(k), SESSION)).toBeTruthy();
  down = false;
  await page.getByRole('button', { name: 'حاول مرة أخرى' }).click();
  await expect(page.locator('.os-org', { hasText: 'وزارة التجربة' })).toBeVisible();
  await expect.poll(() => sent.filter((x) => x.action === 'coord.me').length).toBeGreaterThanOrEqual(2);
});

test('org-4: رابط بريد مستعمل وفي المتصفح جلسة نافذة: تُفتح اللوحة', async ({ page }) => {
  await mock(page, {
    'coord.auth-verify': { success: false, message: 'الرابط أو الرمز مستخدم من قبل', code: 'invalid' },
    'coord.me': ME, 'coord.dashboard': dashboard([]),
  });
  await page.addInitScript(([k, t]) => localStorage.setItem(k, t), [SESSION, 'c'.repeat(40)]);
  await page.goto(APP + 'org/verify?e=coord%40org.sa&t=used');
  await expect(page.locator('.os-org', { hasText: 'وزارة التجربة' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'دخول مسؤول الجهة' })).toHaveCount(0);
});

test('org-4: رابط بريد مستعمل بلا جلسة: الخطأ وبريد الرابط معبأ لطلب رمز جديد', async ({ page }) => {
  await mock(page, { 'coord.auth-verify': { success: false, message: 'الرابط أو الرمز مستخدم من قبل', code: 'invalid' } });
  await page.goto(APP + 'org/verify?e=coord%40org.sa&t=used');
  await expect(page.getByRole('heading', { name: 'دخول مسؤول الجهة' })).toBeVisible();
  await expect(page.getByText('الرابط أو الرمز مستخدم من قبل')).toBeVisible();
  await expect(page.getByLabel('البريد الإلكتروني')).toHaveValue('coord@org.sa');
});

test('org-5: قرار المقيّم لا يعيد اللوحة، ورسالة نتيجته تبقى ظاهرة', async ({ page }) => {
  const sent = await mock(page, { 'coord.me': ME, 'coord.dashboard': dashboard(), 'coord.rater-confirm': (b) => ({ success: true, decision: b.decision }) });
  await page.addInitScript(([k, t]) => localStorage.setItem(k, t), [SESSION, 'c'.repeat(40)]);
  await page.goto(APP + 'org');
  const box = page.getByRole('region', { name: /مقيّمون بانتظار تأكيدك/ });
  await expect(box).toContainText('boss@gmail.com');
  await box.getByRole('button', { name: 'أكّد وأرسل الدعوة' }).first().click();
  await expect(page.getByRole('status').filter({ hasText: 'أُرسلت الدعوة إلى خالد.' })).toBeVisible();
  await expect(box).not.toContainText('boss@gmail.com');
  await expect(box).toContainText('peer@gmail.com');
  // المقيّم الأخير: تبقى الرسالة بعد أن تفرغ القائمة
  await box.getByRole('button', { name: 'أكّد وأرسل الدعوة' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'أُرسلت الدعوة إلى منى.' })).toBeVisible();
  await expect(page.locator('.os-org', { hasText: 'وزارة التجربة' })).toBeVisible();
  await expect.poll(() => sent.filter((x) => x.action === 'coord.dashboard').length).toBe(1);
});

test('org-2: مرشّح المرحلة يجمع من لم يكمل القياس ومن توقف عن الدخول، ويطابق عمود المرحلة', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mock(page, { 'coord.me': ME, 'coord.dashboard': dashboard([]) });
  await page.addInitScript(([k, t]) => localStorage.setItem(k, t), [SESSION, 'c'.repeat(40)]);
  await page.goto(APP + 'org?view=people&stage=%40pre');
  // التصفية مطوية على الهاتف، وقيمتها مكتوبة على سطرها
  await expect(page.getByTestId('org-filter').locator('summary')).toContainText('لم يكملوا القياس المبدئي');
  await page.getByTestId('org-filter').locator('summary').click();
  await expect(page.getByLabel('المرحلة')).toHaveValue('@pre');
  const people = page.locator('table.op-people').last();
  await expect(people.locator('tbody tr')).toHaveCount(2);
  await expect(people).toContainText('ليلى القحطاني');
  await expect(people).toContainText('فهد العتيبي');
  await page.getByLabel('المرحلة').selectOption('@stale');
  await expect(people.locator('tbody tr')).toHaveCount(1);
  await expect(people).toContainText('عمر الزهراني');
  // كل خيار مرحلة يعرض صفوفًا بعنوانه وحده
  await page.getByLabel('المرحلة').selectOption('التأهيل');
  await expect(people.locator('tbody tr')).toHaveCount(2);
  await expect(people.getByTestId('org-person-state')).toHaveText(['التأهيل، 30٪', 'التأهيل، 5٪']);
});

test('org-8: كل مبادرة سطر على الجوال يفتح على وثيقتها وأرقامها، بلا تمرير أفقي', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mock(page, { 'coord.me': ME, 'coord.dashboard': dashboard([]) });
  await page.addInitScript(([k, t]) => localStorage.setItem(k, t), [SESSION, 'c'.repeat(40)]);
  await page.goto(APP + 'org?view=initiatives');
  const sec = page.locator('section', { has: page.getByRole('heading', { name: 'سجل مبادرات الجهة' }) });
  const row = sec.getByTestId('org-initiative');
  await expect(row.locator('summary')).toContainText('سارة الأحمد، معتمدة');
  await expect(sec.getByRole('button', { name: 'الوثيقة' })).toBeHidden();
  await row.locator('summary').click();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  const btn = sec.getByRole('button', { name: 'الوثيقة' });
  const box = await btn.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  await expect(row.getByText('تحقق المنافع')).toBeVisible();
  await expect(row).toContainText('تقليل زمن الإصدار');
});

test('org-6: رابط تسجيل الموظفين من رسالة الدعوة ظاهر في اللوحة، وطلب المقاعد يدل على بريد التواصل', async ({ page }) => {
  const d = dashboard([]);
  d.org.join_url = 'https://leaders.example/j/tajriba';
  d.kpis.seats_waiting = 2;
  d.participants = []; d.kpis.total = 0;
  await mock(page, { 'coord.me': ME, 'coord.dashboard': d });
  await page.addInitScript(([k, t]) => localStorage.setItem(k, t), [SESSION, 'c'.repeat(40)]);
  await page.goto(APP + 'org');
  await expect(page.getByRole('link', { name: 'https://leaders.example/j/tajriba' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'انسخ الرابط' })).toBeVisible();
  await expect(page.getByTestId('org-start')).toContainText('شارك رابط التسجيل مع من رشحتهم');
  const mail = page.getByRole('link', { name: 'راسل إدارة البرنامج' });
  await expect(mail).toHaveAttribute('href', /^mailto:\S+@\S+$/);
});

test('org-10:الرمز بالأرقام العربية يُقبل، والتركيز يعود إلى الحقل بعد رمز خاطئ، وإعادة الإرسال ظاهرة', async ({ page }) => {
  const sent = await mock(page, {
    'coord.auth-start': { success: true },
    'coord.auth-verify': { success: false, message: 'الرمز غير صحيح', code: 'invalid' },
  });
  await page.goto(APP + 'org');
  await page.getByLabel('البريد الإلكتروني').fill('coord@org.sa');
  await page.getByRole('button', { name: 'أرسل الرمز' }).click();
  const code = page.getByLabel('رمز التحقق');
  await code.fill('١٢٣');
  await expect(code).toHaveValue('123');
  await code.fill('١٢٣٤٥٦');
  await expect(page.getByText('الرمز غير صحيح')).toBeVisible();
  expect(sent.find((x) => x.action === 'coord.auth-verify')).toMatchObject({ code: '123456' });
  await expect(code).toBeFocused();
  await expect(page.getByText(/إعادة الإرسال بعد \d+ ثانية/)).toBeVisible();
  await expect(page.getByText('لم يصل؟ تفقّد مجلد الرسائل غير المرغوبة.')).toBeVisible();
});

// ما ينتظر المنسق فوق الطية، وما كان في «المزيد» في قائمة الحساب والتبويبات
test('الجوال: عنوان ما ينتظر فوق الطية وقبل الأرقام، وبريد الجهة في قائمة الحساب', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await mock(page, { 'coord.me': ME, 'coord.dashboard': dashboard() });
  await page.addInitScript(([k, t]) => localStorage.setItem(k, t), [SESSION, 'c'.repeat(40)]);
  await page.goto(APP + 'org');
  // الترتيب المعتمد للهاتف: ما ينتظر المسؤول أولًا، ثم الأرقام
  await expect(page.locator('#ra-h')).toBeInViewport({ ratio: 1 });
  await expect(page.getByTestId('org-kpis')).toBeVisible();
  await expect.poll(() => page.locator('#ra-h').evaluate((e) => e.getBoundingClientRect().bottom <= document.querySelector('[data-testid="org-kpis"]').getBoundingClientRect().top)).toBe(true);
  await expect(page.getByRole('button', { name: 'أكّد وأرسل الدعوة' }).first()).toBeVisible();
  await page.getByRole('button', { name: 'قائمة الحساب' }).click();
  await expect(page.getByRole('button', { name: 'بريد الجهة' })).toBeVisible();
});

// قرار المالك 2026-12-02: بإذن «المبادرات» يرى المسؤول كل حالات وثائق جهته بوسمها، ويحمّل بصلاحية التصدير،
// و«تحميل بلا وسم» بإذنه وحده. بعرض الهاتف 390px بلا تمرير أفقي
test('المبادرات بكل حالاتها بوسمها، والتحميل بحسب الأذونات', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const d = dashboard([]);
  const base = d.initiatives[0];
  d.permissions = { ...d.permissions, export: true, initiatives: true, clean_download: false };
  d.initiatives = [
    { ...base, stage: { key: 'approved', label: 'معتمدة', tone: 'ok', appeal_label: null } },
    { ...base, participant_id: 'p2', full_name: 'عمر الزهراني', initiative: 'منصة الحجز الموحد', status: 'submitted', status_title: 'x', cost: null, tracking: null, readiness: 85,
      stage: { key: 'submitted', label: 'قيد المراجعة', tone: 'blue', appeal_label: null } },
  ];
  const sent = await mock(page, { 'coord.me': ME, 'coord.dashboard': d, 'coord.doc-export': { success: false, message: 'تعذّر الآن' } });
  await page.addInitScript(([k, t]) => localStorage.setItem(k, t), [SESSION, 'c'.repeat(40)]);
  await page.goto(APP + 'org?view=initiatives');
  const stages = page.getByTestId('org-stage');
  await expect(stages).toHaveText(['معتمدة', 'قيد المراجعة']);
  for (const s of await page.getByTestId('org-initiative').locator('summary').all()) await s.click();
  await expect(page.getByRole('button', { name: 'الوثيقة' })).toHaveCount(2);
  await expect(page.getByTestId('org-clean')).toHaveCount(0);
  await page.getByTestId('org-pdf').nth(1).click();
  await expect.poll(() => sent.find((x) => x.action === 'coord.doc-export')).toMatchObject({ participant_id: 'p2', clean: false });
  await expect(page.getByText('تعذّر الآن')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.screenshot({ path: test.info().outputPath('org-initiatives-390.png'), fullPage: true });
});

test('بلا إذن المبادرات: لا زر وثيقة لغير المعتمدة، ولا تحميل بلا صلاحية التصدير', async ({ page }) => {
  const d = dashboard([]);
  d.permissions = { ...d.permissions, export: false };
  d.initiatives = [{ ...d.initiatives[0], stage: { key: 'approved', label: 'معتمدة', tone: 'ok', appeal_label: null } }];
  await mock(page, { 'coord.me': ME, 'coord.dashboard': d });
  await page.addInitScript(([k, t]) => localStorage.setItem(k, t), [SESSION, 'c'.repeat(40)]);
  await page.goto(APP + 'org?view=initiatives');
  await expect(page.getByRole('button', { name: 'الوثيقة' })).toHaveCount(1);
  await expect(page.getByTestId('org-pdf')).toHaveCount(0);
});

// التنزيل حيث بياناته: التقارير في «الأثر والتقارير»، وبيانات المشاركين في عرضهم، ووثيقة كل مبادرة في صفها
test('التنزيل والتقارير: كل زر في عرضه بحسب الصلاحية', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const d = dashboard([]);
  d.permissions = { ...d.permissions, export: true, initiatives: true };
  d.initiatives = [{ ...d.initiatives[0], stage: { key: 'approved', label: 'معتمدة', tone: 'ok', download: 'تحميل PDF' } }];
  await mock(page, { 'coord.me': ME, 'coord.dashboard': d });
  await page.addInitScript(([k, t]) => localStorage.setItem(k, t), [SESSION, 'c'.repeat(40)]);
  await page.goto(APP + 'org?view=impact');
  await expect(page.getByTestId('org-impact-lines').getByRole('button', { name: 'تقرير الجهة' })).toBeVisible();
  await page.getByTestId('org-tab-people').click();
  await expect(page.getByRole('button', { name: 'تنزيل القائمة' })).toBeVisible();
  await page.getByTestId('org-tab-initiatives').click();
  await page.getByTestId('org-initiative').locator('summary').click();
  const pdf = page.getByTestId('org-pdf');
  await expect(pdf).toHaveText('تحميل');
  await expect(pdf).toHaveAccessibleName(/^تحميل PDF: /);
  const box = await pdf.boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(44);
});

test('بلا صلاحية التصدير: سطر هادئ أن فريق البرنامج يتيحه، ولا أزرار تنزيل', async ({ page }) => {
  await mock(page, { 'coord.me': ME, 'coord.dashboard': dashboard([]) });
  await page.addInitScript(([k, t]) => localStorage.setItem(k, t), [SESSION, 'c'.repeat(40)]);
  await page.goto(APP + 'org?view=impact');
  const dl = page.getByTestId('org-downloads');
  await expect(dl.getByTestId('org-dl-grant')).toContainText('فريق البرنامج');
  await expect(dl.getByRole('button')).toHaveCount(0);
  await page.getByTestId('org-tab-initiatives').click();
  await expect(page.getByText('تحميل وثائق المبادرات يتيحه فريق البرنامج عند الحاجة.')).toBeVisible();
});
