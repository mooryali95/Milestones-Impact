// لوحة الإدارة: البرامج ونسخها والدفعات. الخلفية مُحاكاة.
import { goSection } from './support/la-nav.js';
import { test, expect } from '@playwright/test';

const BASE = 'http://localhost:4303/';
const versions = [
  { id: 'v2', program_id: 'pa', number: 2, label: 'بعد مراجعة أكتوبر', created_at: '2026-10-20', created_by: 'a@x' },
  { id: 'v1', program_id: 'pa', number: 1, label: 'الإطلاق', created_at: '2026-09-01' },
];
const programs = [
  { id: 'pa', name: 'برنامج القادة', is_default: true, requirements: 35, versions, unpinned_cohorts: 1 },
  { id: 'pb', name: 'برنامج سفراء', is_default: false, requirements: 30, versions: [] },
];
const cohorts = [
  { id: 'c0', name: 'الدفعة المفتوحة', is_default: true, program_id: 'pa', program_version_id: null, status: 'running', delivery: {}, enrolled: 0 },
  { id: 'c1', name: 'سفراء 2026', organization_id: 'o1', program_id: 'pa', program_version_id: 'v1', status: 'running', starts_on: '2026-11-01', ends_on: '2027-02-01', delivery: { 'T-ATTEND': { verify: 'join' } }, enrolled: 12 },
];
const reqs = [
  { id: 'r1', code: 'T-ATTEND', title_ar: 'حضور الأيام التدريبية', kind: 'workshop', active: true, config: { sessions_required: 4, verify: 'qr' } },
  { id: 'r2', code: 'O-SESS', title_ar: 'جلسات التوجيه', kind: 'coaching', active: true, config: { sessions_required: 2, mode: 'online' } },
  { id: 'r3', code: 'T-HB', title_ar: 'قراءة الكتاب', kind: 'reading', active: true, config: {} },
];

const cohortMap = {
  program: { name: 'برنامج القادة' },
  cohort: { name: 'سفراء 2026', starts_on: '2026-11-01', today_stage: 'training' },
  totals: { total: 3, finished: 0, late: 1, not_started: 0 },
  bottleneck: { stage: 'training' },
  stages: [
    { key: 'approval', title: 'اعتماد المستوى', phase: 'admission', duration_days: 2, here: 0, done: 3, late: 0, window: { from: '2026-11-01', to: '2026-11-03' }, people: [] },
    { key: 'training', title: 'التدريب', phase: 'qualification', duration_days: 14, here: 2, done: 1, late: 1, window: { from: '2026-11-03', to: '2026-11-17' },
      people: [{ id: 'p1', name: 'سارة', days: 12, late: true, needs: 'حضور الأيام التدريبية' }, { id: 'p2', name: 'خالد', days: 3, late: false, needs: null }] },
    { key: 'support', title: 'الدعم', phase: 'impact', duration_days: 30, here: 1, done: 0, late: 0, window: { from: '2026-11-17', to: '2026-12-17' }, people: [{ id: 'p3', name: 'نورة', days: 1, late: false, needs: null }] },
  ],
  milestones: [{ id: 'm1', title: 'نهاية التدريب', due: '2026-11-17', done: 1, late: 0 }],
};

async function setup(page) {
  const calls = [];
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const replies = {
      'admin.orgs': { success: true, orgs: [{ id: 'o1', name: 'جمعية سفراء', stats: {} }], unassigned: {} },
      'admin.participants': { success: true, participants: [] },
      'admin.programs': { success: true, programs, cohorts, organizations: [{ id: 'o1', name: 'جمعية سفراء', status: 'active', invite_code: 'sufara' }, { id: 'o2', name: 'منظومة', status: 'active' }] },
      'admin.program': { success: true, program: programs[0], stages: [], requirements: reqs },
      'admin.cohort-definition': { success: true, program_id: 'pa', version: null, stages: [], requirements: reqs, hidden: [] },
      'admin.program-version': { success: true, version: { id: 'v3', number: 3 } },
      'admin.program-compare': { success: true, version: { number: 1, label: 'الإطلاق' }, diff: { added: [{ code: 'T-VID', title: 'فيديو التمهيد' }], removed: [], changed: [{ code: 'T-ATTEND', title: 'حضور الأيام التدريبية' }] } },
      'admin.program-restore': { success: true, restored: 1, backup: { number: 3 }, restored_as: { id: 'v4', number: 4 } },
      'admin.program-save': { success: true, program: { id: 'pc' } },
      'admin.cohort-save': { success: true, cohort: { id: 'c2' } },
      'admin.cohort-team': { success: true, cohort: { id: 'c1', name: 'سفراء 2026' }, rows: [], groups: [], experts: [], load: {} },
      'admin.cohort-visibility': { success: true, ready: true, cohort: { id: 'c1', name: 'سفراء 2026' }, keys: [
        { key: 'adv_contact', audience: 'advisor', audience_ar: 'مستشار الدفعة وخبير المجموعة', label: 'وسائل التواصل', hint: 'بريد المشارك وجواله.', general: true, override: null, effective: true },
        { key: 'adv_answers', audience: 'advisor', audience_ar: 'مستشار الدفعة وخبير المجموعة', label: 'إجابات القياس', hint: 'ورقة الإجابات.', general: false, override: true, effective: true },
        { key: 'adv_initiatives', audience: 'advisor', audience_ar: 'مستشار الدفعة وخبير المجموعة', label: 'المبادرات', hint: 'يرى اسم المبادرة وحالتها ونسبة إكمالها في تصدير دفعته', general: false, override: null, effective: false },
        { key: 'asg_levels', audience: 'assigned', audience_ar: 'الخبير المسند بطلب خدمة', label: 'المستويات ونتيجة القياس', hint: 'مستوى المشارك.', general: true, override: null, effective: true },
      ] },
      'admin.cohort-visibility-save': { success: true, widened: [] },
      // خريطة رحلة الدفعة في ملفها (R0): شكل journeyMap نفسه، والنهايات من نافذة الدفعة
      // والخادم لا يرجع null: برنامج بلا مراحل يرجع stages فارغة
      'admin.cohort-journey': b.cohort_id === 'c1' ? { success: true, journey_map: cohortMap } : { success: true, journey_map: { ...cohortMap, cohort: { name: 'الدفعة المفتوحة', starts_on: null, is_default: true, today_stage: null }, totals: { total: 0, finished: 0, late: 0, not_started: 0 }, bottleneck: null, stages: [], milestones: [] } },
      'admin.cohort-upgrade': b.confirm ? { success: true, to: { id: 'v2', number: 2 }, diff: { added: [], removed: [], changed: [] } }
        : { success: true, preview: true, to: { id: 'v2', number: 2, label: 'بعد مراجعة أكتوبر' },
          diff: { added: [{ code: 'T-VID', title: 'فيديو التمهيد' }], removed: [{ code: 'R-OLD', title: 'تأمل قديم' }], changed: [], stages: { added: [{ key: 's9', title: 'الختام' }], removed: [], changed: [{ key: 's1', title: 'التمهيد' }] } },
          affected: b.id === 'c0' ? 3 : 0, dropped: { delivery: [], schedule: b.id === 'c0' ? ['التطبيق'] : [], stage_modes: [] }, blocked: null },
    };
    await route.fulfill({ json: replies[b.action] ?? { success: false, message: 'غير متوقع' } });
  });
  await page.goto(BASE);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() })));
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  await goSection(page, 'البرامج والدفعات');
  // الوصول قبل أي عنوان آخر: القسم يكتب عنوانه بعد النقرة، فمن سبقه بعنوان دفعة كُتب فوقه
  await expect(page).toHaveURL(/#\/leaders\/programs/);
  await expect(page.locator('.stg')).toContainText('تسير الآن');
  return calls;
}

test('البرامج: حفظ نسخة، المقارنة، الاسترجاع، والتكرار', async ({ page }) => {
  const calls = await setup(page);
  await expect(page.getByText('برنامج سفراء')).toBeVisible();

  await page.getByRole('button', { name: /^إجراءات أخرى لبرنامج/ }).first().click();
  await page.getByRole('menuitem', { name: 'احفظ نسخة' }).click();
  await page.getByRole('dialog').getByRole('textbox').fill('قبل دفعة سفراء');
  await page.getByRole('dialog').getByRole('button', { name: /موافق|تأكيد|حفظ/ }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.program-version')).toMatchObject({ id: 'pa', label: 'قبل دفعة سفراء' });

  await page.getByRole('button', { name: /^سجل النسخ \(2\)/ }).click();
  await expect(page.locator('[data-program="pa"] .prog-meta')).toContainText('2، بعد مراجعة أكتوبر');
  await page.getByRole('button', { name: 'قارن بالحالي' }).last().click();
  await expect(page.getByText(/أُضيف: فيديو التمهيد/)).toBeVisible();
  // الرمز الداخلي لا يظهر للمدير في الفروق
  await expect(page.locator('.la-diff')).not.toContainText('T-VID');
  await page.getByRole('button', { name: 'إغلاق' }).click();

  await page.getByRole('button', { name: 'استرجع' }).last().click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'استرجعها' }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.program-restore')?.version_id).toBe('v1');
  // المسترجع نسخة أحدث من الاحتياطية، فالدفعات الجديدة تُثبَّت عليه لا على ما تُرجع عنه
  await expect(page.getByText(/استُرجعت النسخة 1 وحُفظت باسم النسخة 4، وحُفظ ما قبلها باسم النسخة 3. الدفعات الجديدة تُثبَّت على 4/)).toBeVisible();
});

test('الدفعات: طريقة التنفيذ لكل نشاط، والترقية بعد عرض الفرق', async ({ page }) => {
  const calls = await setup(page);
  const row = page.locator('[data-cohort]', { hasText: 'سفراء 2026' });
  await expect(row).toContainText('جمعية سفراء');
  await expect(row).toContainText('النسخة 1');

  await row.getByRole('button', { name: /^إجراءات أخرى للدفعة/ }).click();
  await page.getByRole('menuitem', { name: 'تحرير' }).click();
  const form = page.getByRole('dialog', { name: 'دفعة: سفراء 2026' });
  await form.getByRole('button', { name: 'التنفيذ' }).click();
  await expect(form.getByLabel('حضور الأيام التدريبية: توثيق الحضور')).toHaveValue('join');
  await form.getByLabel('جلسات التوجيه: طريقة الجلسة').selectOption('in_person');
  await form.getByLabel('جلسات التوجيه: المكان').fill('مقر الجمعية');
  await form.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.cohort-save')).toMatchObject({
    id: 'c1', organization_id: 'o1', program_version_id: 'v1',
    delivery: { 'T-ATTEND': { verify: 'join' }, 'O-SESS': { mode: 'in_person', location_ar: 'مقر الجمعية' } },
  });

  await row.getByRole('button', { name: 'رقِّ إلى 2' }).click();
  await expect(page.getByText('ترقية «سفراء 2026» إلى النسخة 2')).toBeVisible();
  await expect(page.getByText(/أُضيف: فيديو التمهيد/)).toBeVisible();
  await page.getByRole('button', { name: 'رقِّ الدفعة' }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.cohort-upgrade' && c.confirm)?.id).toBe('c1');
});

test('الدفعة غير المثبتة: شارتها وزر «اربط بالنسخة»، والمعاينة بفرق المراحل ومن له تقدم وما يُسقط، ثم التثبيت بنسخة مسماة', async ({ page }) => {
  const calls = await setup(page);
  const row = page.locator('[data-cohort]', { hasText: 'الدفعة المفتوحة' });
  await expect(row.locator('.pg-warn', { hasText: 'غير مثبتة' })).toBeVisible();
  const log = page.getByRole('button', { name: /^سجل النسخ .*«برنامج القادة»$/ });
  await log.click();
  await expect(page.locator('[data-program="pa"] .prog-meta')).toContainText('دفعة غير مثبتة');
  await row.getByRole('button', { name: 'اربط بالنسخة 2' }).click();
  const dlg = page.getByRole('dialog', { name: 'الفرق' });
  await expect(dlg).toContainText('ربط «الدفعة المفتوحة» بالنسخة 2');
  await expect(dlg).toContainText('مراحل أُضيفت: الختام');
  await expect(dlg).toContainText('مراحل تغيّرت: التمهيد');
  await expect(dlg).toContainText('حُذف: تأمل قديم');
  await expect(dlg).toContainText('3 أعضاء لهم تقدم في متطلبات تختفي من الرحلة');
  await expect(dlg).toContainText('تُسقط من خطة الدفعة مراحل ليست في النسخة: التطبيق.');
  await dlg.getByRole('button', { name: /اربط الدفعة بالنسخة/ }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.cohort-upgrade' && c.confirm)).toMatchObject({ id: 'c0', version_id: 'v2' });
});

test('الدفعة المفتوحة لا ترتبط بجهة ولا تُغلق', async ({ page }) => {
  await setup(page);
  await page.locator('[data-cohort]', { hasText: 'الدفعة المفتوحة' }).getByRole('button', { name: /^إجراءات أخرى للدفعة/ }).click();
  await page.getByRole('menuitem', { name: 'تحرير' }).click();
  const form = page.getByRole('dialog', { name: 'دفعة: الدفعة المفتوحة' });
  await expect(form.getByLabel('الجهة')).toHaveCount(0);
  await expect(form.getByLabel('الحالة').locator('option')).toHaveCount(2);
});

test('رؤية الدفعة: لكل مفتاح الإعداد العام واستثناء الدفعة، والحفظ يرسل الاستثناءات وحدها', async ({ page }) => {
  const calls = await setup(page);
  await page.locator('[data-cohort]', { hasText: 'سفراء 2026' }).getByRole('button', { name: /^إجراءات أخرى للدفعة/ }).click();
  await page.getByRole('menuitem', { name: 'ما يراه المستشار والخبير' }).click();
  const dlg = page.getByRole('dialog', { name: 'ما يراه المستشار والخبير: سفراء 2026' });
  await expect(dlg.getByRole('group', { name: 'مستشار الدفعة وخبير المجموعة' })).toBeVisible();
  // لكل مفتاح ثلاثة اختيارات متجاورة، و«كالإعداد العام» حالة موروثة تسمّي الإعداد العام
  const contact = dlg.getByRole('radiogroup', { name: 'مستشار الدفعة وخبير المجموعة: وسائل التواصل' });
  await expect(contact.getByRole('radio', { name: 'كالإعداد العام (مرئي)' })).toBeChecked();
  await expect(contact.getByRole('radio')).toHaveCount(3);
  await expect(dlg.getByRole('button', { name: 'إعادة للإعداد العام: مستشار الدفعة وخبير المجموعة: وسائل التواصل' })).toHaveCount(0);
  // استثناء قائم يظهر باختياره، والإعداد العام محجوب بجانبه، وله «إعادة للإعداد العام» وشارة في الملخص
  const answers = dlg.getByRole('radiogroup', { name: 'مستشار الدفعة وخبير المجموعة: إجابات القياس' });
  await expect(answers.getByRole('radio', { name: 'مرئي لهذه الدفعة' })).toBeChecked();
  await expect(answers.getByRole('radio', { name: 'كالإعداد العام (محجوب)' })).not.toBeChecked();
  await expect(dlg.getByRole('group', { name: 'استثناءات هذه الدفعة' })).toContainText('إجابات القياس: مرئي');
  await contact.getByRole('radio', { name: 'محجوب عن هذه الدفعة' }).check();
  // إذن «المبادرات» مغلق افتراضيًا، وتمنحه الإدارة للدفعة (قرار المالك 2026-12-02)
  const ini = dlg.getByRole('radiogroup', { name: 'مستشار الدفعة وخبير المجموعة: المبادرات' });
  await expect(ini.getByRole('radio', { name: 'كالإعداد العام (محجوب)' })).toBeChecked();
  await expect(dlg.getByText('يرى اسم المبادرة وحالتها ونسبة إكمالها في تصدير دفعته')).toBeVisible();
  await ini.getByRole('radio', { name: 'مرئي لهذه الدفعة' }).check();
  await dlg.getByRole('button', { name: 'إعادة للإعداد العام: مستشار الدفعة وخبير المجموعة: إجابات القياس' }).click();
  await expect(answers.getByRole('radio', { name: 'كالإعداد العام (محجوب)' })).toBeChecked();
  await expect(dlg.getByRole('status')).toHaveText('تعديلات غير محفوظة');
  await dlg.getByRole('button', { name: 'احفظ الاستثناءات' }).click();
  await expect(page.getByText('حُفظ ما يراه المستشار والخبير')).toBeVisible();
  expect(calls.find((c) => c.action === 'admin.cohort-visibility-save')).toMatchObject({ cohort_id: 'c1', visibility: { adv_contact: false, adv_initiatives: true } });
  expect(calls.find((c) => c.action === 'admin.cohort-visibility-save').visibility).not.toHaveProperty('adv_answers');
});

test('صفحة الدفعة برابطها: جاهزيتها بندًا بندًا، والناقص يفتح نافذة ضبطه، والتحديث يبقيك فيها', async ({ page }) => {
  await setup(page);
  await page.getByRole('button', { name: 'سفراء 2026', exact: true }).click();
  await expect(page).toHaveURL(/#\/leaders\/programs\/c1$/);
  const card = page.locator('.cohort-page');
  await card.getByRole('tab', { name: 'الإعداد' }).click();
  await expect(page).toHaveURL(/#\/leaders\/programs\/c1\?view=setup$/);
  await page.reload();
  // اسم الدفعة عنوان واحد في ملفها: الخريطة داخله لا تكرره (embedded)
  await expect(card.getByRole('heading', { name: 'سفراء 2026' })).toBeVisible();
  // المدة مضبوطة، والمستشار ناقص وله زر يفتح نافذته. وخطة المراحل ناجحة بتاريخ البداية (R2a): تُحسب من المدد بلا جدول مكتوب
  const done = card.getByTestId('setup-done');
  await expect(done.locator('[data-item="period"]')).toContainText(' إلى ');
  // «أين توقفوا» يحمل الدفعة نفسها، والناقص يُعد بالعربية في أول الصفحة، والذهبي واحد
  await expect(card.getByRole('link', { name: /أين توقفوا/ })).toHaveAttribute('href', '#/leaders/insight?cohort=c1');
  await expect(card.getByRole('heading', { name: /^(بقي أمر واحد|بقي أمران|بقيت .+ أمور) لتكتمل الدفعة$/ })).toBeVisible();
  await expect(card.locator('.stg-go')).toHaveCount(1);
  // الالتحاق تلقائي برابط الجهة، والإعدادات كلها في الصفحة نفسها
  await expect(done.locator('[data-item="intake"]')).toContainText('من يسجّل به يدخلها تلقائيًا');
  const all = card.getByRole('region', { name: 'إعداداتها' });
  for (const t of ['الأساسيات', 'ما يراه المستشار والخبير', 'هويتها في وثيقة المبادرة', 'رحلة البرنامج', 'الشهادة', 'التقييم الختامي', 'وثيقة المبادرة', 'الجهة']) await expect(all.getByRole('button', { name: t, exact: true })).toBeVisible();
  // لا مدخل «الجدول» ولا نافذته (القرار 23): المواعيد والمدد في تبويب «الرحلة»، وخطة المراحل المكتملة تفتحه
  await expect(all.getByRole('button', { name: /^الجدول/ })).toHaveCount(0);
  await done.locator('[data-item="schedule"]').getByRole('button').click();
  await expect(page).toHaveURL(/\?view=journey$/);
  await card.getByRole('tab', { name: 'الإعداد' }).click();
  // الفريق تبويب في الصفحة نفسها لا نافذة فوقها
  const advisor = card.locator('[data-item="advisor"]');
  await advisor.getByRole('button', { name: 'عيّن مستشارًا' }).click();
  await expect(page).toHaveURL(/\?view=team$/);
  await expect(card.getByRole('tab', { name: 'الفريق', exact: true }).first()).toHaveAttribute('aria-selected', 'true');
  await expect(card.locator('#cohort-panel-team')).toBeVisible();
  // وفوقه نافذة الإضافة وحدها، على دور المستشار (قرار المالك 2026-12-27). تُغلق فيبقى التبويب بلا نافذة
  const add = page.getByRole('dialog');
  await expect(add).toHaveCount(1);
  await expect(add).toContainText('مستشار');
  await add.getByRole('button', { name: 'إلغاء' }).click();
  await expect(add).toHaveCount(0);
  await expect(page).toHaveURL(/\?view=team$/);
  // و«المشاركون» يصل إلى قائمتهم الكاملة بهذه الدفعة
  await card.getByRole('tab', { name: /^المشاركون/ }).click();
  await expect(card.getByRole('link', { name: /قائمة المشاركين/ })).toHaveAttribute('href', '#/leaders/participants?cohort=c1');
  await card.locator('.stg-back').click();
  await expect(page).toHaveURL(/#\/leaders\/programs$/);
  await expect(page.getByRole('heading', { name: 'البرامج', exact: true })).toBeVisible();
});

test('ملف الدفعة: خريطة الرحلة نفسها التي في صفحة الجهة، بنوافذ الدفعة ومن تجاوز موعده (R0، وفي تبويب «الرحلة» منذ R1)', async ({ page }) => {
  const calls = await setup(page);
  await page.getByRole('button', { name: 'سفراء 2026', exact: true }).click();
  // قراءة واحدة للرأس و«المتابعة» والخريطة: فتح «الرحلة» لا يطلبها ثانية
  await expect.poll(() => calls.filter((c) => c.action === 'admin.cohort-journey').length).toBe(1);
  await page.getByRole('tab', { name: 'الرحلة' }).click();
  const card = page.locator('.cohort-page');
  const map = card.getByRole('region', { name: 'خريطة الرحلة', exact: true });
  await expect(map).toBeVisible();
  await expect.poll(() => calls.filter((c) => c.action === 'admin.cohort-journey').length).toBe(1);
  expect(calls.find((c) => c.action === 'admin.cohort-journey')).toMatchObject({ cohort_id: 'c1' });
  // مطوية حتى تُطلب، وفتحها من القراءة نفسها بلا طلب ثانٍ
  await map.getByRole('button', { name: 'اعرض خريطة الرحلة' }).click();
  await expect(map.locator('.jm')).toBeVisible();
  await expect.poll(() => calls.filter((c) => c.action === 'admin.cohort-journey').length).toBe(1);
  const jm = map.locator('.jm');
  // عنوان القسم وحده «خريطة الرحلة»، والخريطة داخله بلا عنوان ثانٍ ولا اسم الدفعة مكررًا
  await expect(map.getByRole('heading', { name: 'خريطة الرحلة' })).toHaveCount(1);
  await expect(map.getByRole('heading', { name: 'سفراء 2026' })).toHaveCount(0);
  await expect(jm.locator('.jm-totals div', { hasText: 'في الرحلة' }).locator('dd')).toHaveText('3');
  // «متأخر» في دفعة مؤرخة: تجاوز موعد المرحلة على جدول الدفعة، لا مدة المكوث فيها
  await expect(jm.locator('.jm-totals div.is-late dt')).toHaveText('تجاوزوا موعد مرحلتهم');
  await expect(map).toContainText('أيًا كان يوم دخوله إليها');
  await expect(jm.locator('.jm-stage.today')).toContainText('التدريب');
  await expect(jm.locator('.jm-late')).toHaveText('1 متأخر');
  // تفاصيل المرحلة: نافذتها في الدفعة والأسماء ومن تجاوز موعده
  await jm.getByRole('button', { name: /^التدريب/ }).click();
  const panel = jm.getByRole('region', { name: 'تفاصيل مرحلة التدريب' });
  await expect(panel).toContainText('من 3 نوفمبر إلى 17 نوفمبر');
  await expect(panel.locator('tr.is-late')).toContainText('سارة');
  // الدفعة المفتوحة تضم كل من ليس في دفعة: لا تُحسب خريطتها عند فتح الملف بل بطلب صريح، وبرنامج بلا مراحل سطر واضح لا عنوان فارغ
  await card.locator('.stg-back').click();
  const before = calls.filter((c) => c.action === 'admin.cohort-journey').length;
  await page.getByRole('button', { name: 'الدفعة المفتوحة' }).first().click();
  await page.getByRole('tab', { name: 'الرحلة' }).click();
  const open = page.locator('.cohort-page').getByRole('region', { name: 'خريطة الرحلة', exact: true });
  await expect(open).toContainText('الدفعة المفتوحة تضم كل من ليس في دفعة');
  await expect.poll(() => calls.filter((c) => c.action === 'admin.cohort-journey').length).toBe(before);
  await open.getByRole('button', { name: 'اعرض خريطة الرحلة' }).click();
  await expect(open).toContainText('لا مراحل معرّفة لبرنامج هذه الدفعة بعد');
  expect(calls.filter((c) => c.action === 'admin.cohort-journey').at(-1)).toMatchObject({ cohort_id: 'c0' });
});

test('ملف الدفعة: رابط التسجيل ظاهر، والدفعة «مخطط لها» تُنبَّه بأنها لا تستقبل منضمي الجهة', async ({ page }) => {
  await setup(page);
  await page.getByRole('button', { name: 'سفراء 2026', exact: true }).click();
  const card = page.locator('.cohort-page');
  await expect(card.getByRole('button', { name: 'انسخ رابط التسجيل' })).toBeVisible();
  await card.getByRole('tab', { name: 'الإعداد' }).click();
  await expect(card.locator('.su-url')).toHaveText('leaders.sunkvalue.com/j/sufara');
  await expect(page.locator('[data-cohort]')).toHaveCount(0);
  // من القائمة: الجاهزية في عمود كل دفعة
  await card.locator('.stg-back').click();
  await expect(page.locator('[data-cohort]', { hasText: 'سفراء 2026' }).locator('.pg-st', { hasText: /بقي|مكتملة/ })).toBeVisible();
});

test('برنامج بلا دفعة: الرسالة تخص البرنامج بوضوح، وزرها يفتح «دفعة جديدة» عليه', async ({ page }) => {
  await setup(page);
  const card = page.locator('[data-program]', { hasText: 'برنامج سفراء' });
  await card.getByRole('button', { name: /^سجل النسخ/ }).click();
  await expect(card.locator('.la-reach.none')).toContainText('لا توجد دفعة على هذا البرنامج بعد');
  await card.getByRole('button', { name: /^إجراءات أخرى لبرنامج/ }).click();
  await page.getByRole('menuitem', { name: 'أنشئ له دفعة' }).click();
  const wiz = page.getByRole('dialog', { name: 'دفعة جديدة' });
  await wiz.getByRole('combobox', { name: 'الجهة' }).selectOption('o2');
  await expect(wiz.getByRole('combobox', { name: 'البرنامج' })).toHaveValue('pb');
});

test('«دفعة جديدة» نافذة واحدة: الناقص تحت حقله، وما سيحدث قبل الإنشاء، ثم ملف الدفعة', async ({ page }) => {
  const calls = await setup(page);
  await page.getByRole('button', { name: 'أنشئ دفعة' }).click();
  const wiz = page.getByRole('dialog', { name: 'دفعة جديدة' });
  // لا إنشاء بلا جهة: السبب تحت حقلها وعليها التركيز، ولا يُقال «ما سيحدث» قبل أن يكتمل
  await wiz.getByRole('button', { name: 'أنشئ الدفعة' }).click();
  await expect(wiz.getByRole('alert').first()).toHaveText('اختر الجهة');
  await expect(wiz.getByRole('combobox', { name: 'الجهة' })).toBeFocused();
  await expect(wiz.getByTestId('wiz-effect')).toHaveCount(0);
  expect(calls.some((c) => c.action === 'admin.cohort-save')).toBe(false);
  await wiz.getByRole('combobox', { name: 'الجهة' }).selectOption('o1');
  // دفعة الجهة القائمة يُنبَّه إليها
  await expect(wiz.locator('.wiz-notes')).toContainText('سفراء 2026');
  await wiz.getByRole('combobox', { name: 'البرنامج' }).selectOption('pa');
  await expect(wiz.getByLabel('اسم الدفعة')).toHaveValue('دفعة جمعية سفراء');
  await wiz.getByLabel('تبدأ').fill('2027-03-01');
  await wiz.getByLabel('تنتهي').fill('2027-06-01');
  // التاريخ يُقرأ بيومه
  await expect(wiz.locator('.dy-date').first()).toHaveText('الاثنين، 1 مارس 2027');
  const effect = wiz.getByTestId('wiz-effect');
  await expect(effect).toContainText('يدخلها تلقائيًا من يسجّل برابط «جمعية سفراء»');
  await expect(effect).toContainText('من الاثنين، 1 مارس 2027 إلى الثلاثاء، 1 يونيو 2027');
  await wiz.getByRole('button', { name: 'أنشئ الدفعة' }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.cohort-save')).toMatchObject({
    name: 'دفعة جمعية سفراء', organization_id: 'o1', program_id: 'pa', program_version_id: 'latest', status: 'open', starts_on: '2027-03-01', ends_on: '2027-06-01',
  });
  await expect(page).toHaveURL(/#\/leaders\/programs\/c2$/);
});

test('من صفحة الجهة: «دفعة جديدة لهذه الجهة» يفتح النافذة على الجهة', async ({ page }) => {
  await setup(page);
  await page.evaluate(() => { window.location.hash = '#/leaders/programs?new=o1'; });
  const wiz = page.getByRole('dialog', { name: 'دفعة جديدة' });
  await expect(wiz.getByRole('combobox', { name: 'الجهة' })).toHaveValue('o1');
});

// حماية الدفعة (2026-12-23): «ثبّت هذه الدفعة» من ملفها بتأكيد يقول أثره، وقواعد التقييم على دفعة بدأت لا تمر بلا سبب مكتوب
test('ملف الدفعة: التثبيت على النسخة، والترقية التي تغيّر قواعد التقييم تسأل عن السبب', async ({ page }) => {
  const calls = await setup(page);
  let locked = false;
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    const json = (x) => { calls.push(b); return route.fulfill({ json: x }); };
    if (b.action === 'admin.programs') return json({ success: true, programs, cohorts: cohorts.map((c) => ({ ...c, version_locked: c.id === 'c1' && locked })), organizations: [{ id: 'o1', name: 'جمعية سفراء', status: 'active' }] });
    if (b.action === 'admin.cohort-save') { locked = b.version_locked; return json({ success: true, cohort: { id: 'c1' } }); }
    if (b.action !== 'admin.cohort-upgrade') return route.fallback();
    if (b.confirm) return json((b.rules_reason || '').length >= 10 ? { success: true, to: { id: 'v2', number: 2 } } : { success: false, code: 'rules_locked', message: 'اكتب سبب تغيير قواعد التقييم' });
    return json({ success: true, preview: true, to: { id: 'v2', number: 2, label: 'ب' }, affected: 0, dropped: { delivery: [], schedule: [], stage_modes: [] }, blocked: null, rules_locked: true,
      diff: { added: [], removed: [], changed: [], stages: { added: [], removed: [], changed: [] }, milestones: { added: [], removed: [], changed: [{ code: 'm1', title: 'خطة الأثر' }] }, rules: ['وزن «القياس النهائي» من 20 إلى 5'] } });
  });
  await page.goto(`${BASE}#/leaders/programs/c1?view=setup`);
  await page.reload();
  const row = page.getByRole('region', { name: 'إعداداتها' }).getByRole('button', { name: 'ثبّتها على نسختها' });
  await expect(row).toHaveAccessibleDescription(/تتلقى التحديث الآمن تلقائيًا/);
  await expect(page.getByTestId('version-locked')).toHaveCount(0);
  await row.click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'ثبّتها على نسختها' }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.cohort-save')).toEqual(expect.objectContaining({ id: 'c1', version_locked: true }));
  await expect(page.getByTestId('version-locked')).toContainText('مثبّتة');
  await expect(page.getByText('الدفعة مثبّتة على النسخة 1')).toBeVisible();
  // الترقية من ملفها باقية، والفرق يسمّي المعلم والوزن
  await page.getByRole('button', { name: 'رقِّ الدفعة' }).first().click();
  const dlg = page.getByRole('dialog').last();
  await expect(dlg).toContainText('خطة الأثر');
  await expect(dlg).toContainText('وزن «القياس النهائي» من 20 إلى 5');
  await expect(dlg.getByTestId('upgrade-rules-locked')).toBeVisible();
  await dlg.getByRole('button', { name: 'رقِّ الدفعة' }).click();
  const why = page.getByRole('dialog').last();
  await expect(why).toContainText('يغيّر قواعد التقييم على دفعة بدأت');
  await why.getByRole('textbox').fill('تصحيح وزن قبل المبدئي');
  await why.getByRole('button', { name: 'تابع بالسبب' }).click();
  await expect.poll(() => calls.filter((c) => c.action === 'admin.cohort-upgrade' && c.confirm).at(-1)).toMatchObject({ id: 'c1', rules_reason: 'تصحيح وزن قبل المبدئي' });
});
