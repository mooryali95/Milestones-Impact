// لوحة الإدارة الجديدة: المنهجية والمسارات ونظرة عامة (الخطوة ٤). الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { goSection } from './support/la-nav.js';

const BASE = 'http://localhost:4303/';
const catalog = {
  success: true,
  journey_stages: [
    { key: 's1', title_ar: 'التهيئة', phase: 'admission', sort: 1, duration_label: 'أسبوع', mode: 'online', active: true },
    { key: 's2', title_ar: 'التأهيل', phase: 'qualification', sort: 2, duration_label: 'شهر', active: true },
  ],
  stage_requirements: [
    { id: 'r1', stage_key: 's1', code: 'T-1', title_ar: 'خطة التطوير', kind: 'upload', sort: 1, required: true, needs_review: true, active: true },
    { id: 'r2', stage_key: 's1', code: 'T-2', title_ar: 'حضور اللقاء', kind: 'check', sort: 2, required: false, active: true },
  ],
  instruments: [{ id: 'i1', key: 'base-v1', kind: 'baseline', version: 1, title_ar: 'القياس القبلي', active: true }],
  locked_instruments: [],
  questions: [{ id: 'q1', instrument_id: 'i1', dimension: 'milestone', tier: 'knowledge', code: 'M-K1', text_ar: 'ما المعلم؟', sort: 1, active: true, options: [{ label: 'تاريخ', score: 0 }, { label: 'نقطة قرار', score: 2 }] }],
  grid_cells: [{ dimension: 'milestone', level: 'beginner', path_title_ar: 'أساس المعالم', description_ar: 'بداية' }],
  level_rules: [],
  placement_model: [{ id: 1, w_knowledge: 30, w_skill: 45, w_behavior: 25, min_intermediate: 55, min_advanced: 80, floor_intermediate: 25, floor_advanced: 50, borderline: 5 }],
  tracks: [{ key: 'M1I1L2', title_ar: 'مسار البداية', milestone_level: 'beginner' }],
  track_stats: { M1I1L2: { total: 3, active: 2, pending: 1 } },
};

async function setup(page) {
  const calls = [];
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const replies = {
      'admin.orgs': { success: true, orgs: [], unassigned: {} },
      'admin.participants': { success: true, participants: [] },
      'admin.catalog': catalog,
      'admin.overview': { success: true, total: 5, by_status: { pending_approval: 2, enrolled: 1 }, metrics: { registered: 5, approved: 1, started: 1, in_program: 1, awaiting_approval: 2, awaiting_admin: 2 }, pending_reviews: 1, matrix: { milestone: { beginner: 3, intermediate: 1, advanced: 1 }, impact: { beginner: 5, intermediate: 0, advanced: 0 }, leadership: { beginner: 2, intermediate: 2, advanced: 1 } }, funnel: { registered: 5, profiled: 4, assessed: 3, approved: 1, completed: 0 }, tracks_used: 1, top_tracks: [{ key: 'M1I1L2', title: 'مسار البداية', n: 3 }] },
      'admin.reviews': { success: true, pending_approval: [{ id: 'p1', full_name: 'سارة الأحمد' }], submitted: [] },
      // صندوق «ينتظرني» (admin.inbox): اعتماد ونموذج، بعمرهما ووجهتهما
      'admin.inbox': { success: true, total: 2, late: 1, skipped: [], counts: { approval: 1, model: 1 }, items: [
        { kind: 'approval', kind_ar: 'اعتماد مسار', id: 'p1', title: 'سارة الأحمد', sub: 'وزارة التجربة', at: '2026-11-01', days: 12, late: true, to: { tab: 'participants', id: 'p1' } },
        { kind: 'model', kind_ar: 'نموذج للقراءة', id: 'm1', title: 'خالد العتيبي', sub: 'سجل المخاطر', at: '2026-11-12', days: 1, late: false, to: { tab: 'participants', id: 'p2' } }] },
      'admin.track': { success: true, track: { key: 'M1I1L2', title_ar: 'مسار البداية', summary_ar: 'لمن يبدأ', focus_ar: '1. المعالم\n2. الأثر' }, participants: [{ id: 'p1', full_name: 'سارة الأحمد', email: 's@x.com', status: 'enrolled', approved: true }], handbook: [{ id: 'h1', dimension: 'milestone', title: 'باب', md: '## عنوان\n- بند **مهم**\n@chain سلسلة' }], levels: { milestone: 'beginner', impact: 'beginner', leadership: 'intermediate' } },
      'admin.save': { success: true }, 'admin.reorder': { success: true }, 'admin.delete': { success: true },
      'admin.requirement-move': { success: true, from: 's1', to: 's1', position: 2, stage_title: 'التهيئة', rows: [] },
    };
    await route.fulfill({ json: replies[b.action] ?? { success: false, message: 'غير متوقع' } });
  });
  await page.goto(BASE);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() })));
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  return calls;
}
const tab = async (page, name) => { await goSection(page, name); };

test('الرئيسية: عدد ما ينتظر القرار وأسطره، والانتقال إلى المسار من التحليل', async ({ page }) => {
  await setup(page);
  await tab(page, 'الرئيسية');
  await expect(page.locator('.home-stage h2')).toHaveText('قراران ينتظرانك');
  await expect(page.locator('.home-queue li[data-kind="approval"]')).toContainText('سارة الأحمد');
  // أكثر المسارات مشاركين في تبويب «مسار المشاركين» من «الأثر والتحليل»
  await tab(page, 'الأثر والتحليل');
  await page.getByRole('group', { name: 'أقسام الأثر والتحليل' }).getByRole('button', { name: 'مسار المشاركين' }).click();
  await expect(page.locator('.im-steps li').first()).toContainText('5');
  // عدد من في البرنامج مع أرقامه هنا
  await expect(page.locator('[data-metric="in_program"] .im-say')).toContainText('مشارك واحد في البرنامج الآن');
  await page.getByRole('group', { name: 'أقسام الأثر والتحليل' }).getByRole('button', { name: 'المستويات' }).click();
  await page.getByRole('button', { name: /M1I1L2/ }).click();
  await expect(page.getByRole('heading', { name: 'البداية', exact: true })).toBeVisible();
  // متن الباب بتنسيقه في تبويب «الكتاب»
  await page.getByRole('tab', { name: /^الكتاب/ }).click();
  await expect(page.locator('.trk-md b')).toHaveText('مهم');
});

test('التحليل في «الأثر والتحليل»: المستوى العام والجهات والقياس والكتاب وقياس الأثر، والصندوق في القائمة الكاملة', async ({ page }) => {
  await setup(page);
  const base = { success: true, total: 5, by_status: { pending_approval: 2 }, pending_reviews: 1, matrix: { milestone: { beginner: 3, intermediate: 1, advanced: 1 }, impact: { beginner: 5, intermediate: 0, advanced: 0 }, leadership: { beginner: 2, intermediate: 2, advanced: 1 } }, funnel: { registered: 5 }, tracks_used: 0, top_tracks: [] };
  const more = {
    new_week: 2, active_week: 3, overall: { beginner: 2, intermediate: 1, advanced: 0 },
    top_orgs: [{ id: 'o1', name: 'سفراء', n: 4 }], orgs_count: 1, via: { link: 3, domain: 1, unassigned: 1 },
    instruments: [{ key: 'baseline-v2', kind: 'baseline', active: true, n: 3, avg: { milestone: 62, impact: 48, leadership: 71 } }],
    book: { readers: 3, chapters: 7, accuracy: 81, submitted: 2, to_review: 1, drafts: 1, rating: 4.5, points_avg: 120, ranks: { مستكشف: 1, ممارس: 2 } },
  };
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    if (b.action === 'admin.impact') return route.fulfill({ json: { success: true, counts: { participants: 5, baseline: 3, post: 2, paired: 2 }, cohort: { milestone: { n: 2, pre: 55, post: 70, diff: 15, reliable_up: 1 } } } });
    if (b.action !== 'admin.overview') return route.fallback();
    return route.fulfill({ json: { ...base, ...more } });
  });
  await page.reload();   // الدخول يفتح الرئيسية أصلًا، فيُعاد تحميلها بالرد الجديد
  await tab(page, 'الأثر والتحليل');
  await page.getByRole('group', { name: 'أقسام الأثر والتحليل' }).getByRole('button', { name: 'مسار المشاركين' }).click();
  const an = page.getByRole('region', { name: 'مسار المشاركين' });
  // البطاقة تعدّ من قائمة «ينتظر قرارك» نفسها (لا متطلبات مرسلة في البيانات) مع النماذج المنتظرة: 0 + 1
  await expect(an.locator('[data-metric="to_review"]')).toContainText('عمل واحد ينتظر المراجعة');
  await expect(an.getByRole('button', { name: /سفراء/ })).toBeVisible();
  // قياس الأثر في رأس الصفحة، والمستويات والقياس القبلي في تبويبها
  await expect(page.locator('.im')).toContainText('55');
  await expect(page.locator('.im')).toContainText('70');
  await page.getByRole('group', { name: 'أقسام الأثر والتحليل' }).getByRole('button', { name: 'المستويات' }).click();
  const lv = page.getByRole('region', { name: 'المستويات' });
  await expect(lv.getByRole('heading', { name: 'المستوى العام' })).toBeVisible();
  await expect(lv.getByText('baseline-v2')).toBeVisible();
  await tab(page, 'الرئيسية');
  await expect(page.getByRole('heading', { name: 'المستوى العام' })).toHaveCount(0);
  await page.getByRole('link', { name: 'القائمة الكاملة' }).click();
  // الصندوق الواحد: النموذج المنتظر بنوعه وعمره، والمتأخر عن مهلته معلَّم، وقائمة الأنواع تصفّي
  const rows = page.locator('.wt-list li');
  await expect(page.locator('#inbox-h')).toHaveText('قراران ينتظرانك');
  await expect(page.getByRole('group', { name: 'منذ متى' }).getByRole('button', { name: 'المتأخر 1' })).toBeVisible();
  await expect(page.locator('.wt-list li.is-late')).toContainText('سارة الأحمد');
  await page.getByRole('combobox', { name: 'نوع البند' }).selectOption('model');
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('سجل المخاطر');
  // لا بطاقة تحليل في المكتب
  await expect(page.getByRole('heading', { name: 'المستوى العام' })).toHaveCount(0);
});

test('المسارات: اللوحة وتحرير هوية المسار', async ({ page }) => {
  const calls = await setup(page);
  await tab(page, 'المسارات الـ27');
  // الفهرس يصل بالأسماء كلها، والرمز في التلميح وحده
  const index = page.getByRole('tabpanel', { name: 'الأسماء' }).getByRole('listitem');
  await expect(index).toHaveCount(27);
  await index.locator('button[title*="(M1I1L2)"]').click();
  await page.getByRole('button', { name: 'حرّر هوية المسار' }).click();
  await page.getByLabel('اسم المسار').fill('مسار البداية الجديد');
  await page.getByRole('button', { name: 'حفظ' }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.save')).toMatchObject({ entity: 'tracks', row: { key: 'M1I1L2', title_ar: 'مسار البداية الجديد' } });
});

// المرحلة 22: الإضافة والترتيب بعد «حرّر الرحلة»: «أضف نشاطًا» يختار النوع أولًا ثم اللوحة الجانبية، والترتيب بقائمة «⋯» عبر النقل الذري
test('الرحلة: نشاط جديد باختيار النوع ثم لوحته، وترتيب داخل المرحلة من «⋯»', async ({ page }) => {
  const calls = await setup(page);
  await tab(page, 'الرحلة والمتطلبات');
  await page.getByRole('button', { name: 'حرّر الرحلة' }).click();
  await page.getByRole('button', { name: /^أضف نشاطًا إلى/ }).first().click();
  await page.getByRole('radio', { name: 'رفع ملف' }).check();
  await page.getByRole('button', { name: 'التالي' }).click();
  const panel = page.getByRole('dialog', { name: 'نشاط جديد' });
  await panel.getByText('متقدم', { exact: true }).click();
  await panel.getByLabel('الرمز (فريد، مثل T-ATTEND)').fill('T-9');
  await panel.getByLabel('نص النشاط').fill('رفع التقرير');
  await panel.getByLabel('يعتمده المستشار بعد الإنجاز').check();
  await panel.getByRole('button', { name: 'حفظ' }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.save')?.row).toMatchObject({ stage_key: 's1', code: 'T-9', kind: 'upload', needs_review: true, required: true, dimension: null, sort: 3 });
  await page.getByRole('button', { name: 'إجراءات نشاط «خطة التطوير»' }).click();
  await page.getByRole('menuitem', { name: 'أسفل' }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.requirement-move')).toMatchObject({ id: 'r1', stage_key: 's1', position: 2, target_ids: ['r2'] });
});

test('المرحلة 18 و22: Alt مع السهم على صف النشاط في التحرير ينقله وحده دون مرحلته', async ({ page }) => {
  const calls = await setup(page);
  await tab(page, 'الرحلة والمتطلبات');
  await page.getByRole('button', { name: 'حرّر الرحلة' }).click();
  await page.getByRole('button', { name: 'إجراءات نشاط «خطة التطوير»' }).focus();
  await page.keyboard.press('Alt+ArrowDown');
  await expect.poll(() => calls.filter((c) => c.action === 'admin.requirement-move')).toHaveLength(1);
  await expect.poll(() => calls.filter((c) => c.action === 'admin.reorder').length).toBe(0);
  expect(calls.find((c) => c.action === 'admin.requirement-move')).toMatchObject({ id: 'r1', stage_key: 's1', position: 2 });
});

test('القياس: الفقرة وخياراتها ودرجاتها من المستودع، واللوحة تحرر التلميح وحده (D01)', async ({ page }) => {
  const calls = await setup(page);
  await tab(page, 'أسئلة القياس');
  await expect(page.getByRole('button', { name: 'ما المعلم؟' })).toBeVisible();
  await expect(page.getByRole('note').filter({ hasText: 'نص الأسئلة ودرجاتها عند لجنة القياس' })).toBeVisible();
  for (const name of ['إصدار جديد', 'تفعيل هذا الإصدار', /^\+ سؤال في/]) await expect(page.getByRole('button', { name })).toHaveCount(0);
  await page.getByRole('button', { name: 'اكتب تلميحًا', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'تلميح السؤال' });
  await expect(form.getByLabel('الخيار 1', { exact: true })).toHaveCount(0);
  await expect(form.getByLabel('نص السؤال')).toHaveCount(0);
  await expect(form.getByRole('button', { name: 'حذف' })).toHaveCount(0);
  await form.getByLabel('تلميح يظهر تحته').fill('فكّر في آخر مشروع');
  await form.getByRole('button', { name: 'حفظ' }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.save')?.row.help_ar).toBe('فكّر في آخر مشروع');
  expect(Object.keys(calls.find((c) => c.action === 'admin.save').row).sort()).toEqual(['help_ar', 'id']);
});

test('المستويات: حاسبة التسكين وحفظ المعيار', async ({ page }) => {
  const calls = await setup(page);
  await tab(page, 'المستويات والتسكين');
  await page.getByRole('button', { name: 'احسب' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'المؤشر المركّب' })).toContainText('51');
  await expect(page.getByText('لا تعديل بعد')).toBeVisible();
  await expect(page.getByRole('button', { name: 'احفظ المعيار' })).toHaveCount(0);
  await page.getByLabel('المؤشر للمتوسط من 100').fill('60');
  await page.getByRole('button', { name: 'احفظ المعيار' }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.save')).toMatchObject({ entity: 'placement_model', row: { id: 1, min_intermediate: 60, min_advanced: 80 } });
});

test('المستويات: مؤشر بلغ الحد ومنعه الحد الأدنى يُقال سببه، ولوحة المفاتيح تحسب وتفتح المعنى', async ({ page }) => {
  const calls = await setup(page);
  await tab(page, 'المستويات والتسكين');
  await page.getByLabel('المعرفة بالمئة').fill('100');
  await page.getByLabel('الممارسة بالمئة').fill('100');
  await page.getByLabel('المواقف بالمئة').fill('20');
  await expect(page.getByText('تغيّرت الأرقام، فاحسب من جديد')).toBeVisible();
  await page.keyboard.press('Enter');
  const out = page.getByRole('status').filter({ hasText: 'المؤشر المركّب' });
  await expect(out).toContainText('تأسيسي');
  await expect(out).toContainText('يكفي لمستوى متوسط، لكن المواقف 20% دون الحد الأدنى 25%');
  const title = page.getByRole('button', { name: 'أساس المعالم، إدارة المشروعات، تأسيسي' });
  await title.focus();
  await page.keyboard.press('Enter');
  const form = page.getByRole('dialog', { name: 'إدارة المشروعات، تأسيسي' });
  await form.getByLabel('عنوان المسار').fill('أساس الإدارة');
  await form.getByRole('button', { name: 'حفظ' }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.save')).toMatchObject({ entity: 'grid_cells', row: { dimension: 'milestone', level: 'beginner', path_title_ar: 'أساس الإدارة' } });
  // الوصف جزء من الخانة: نقرته تفتح النموذج كذلك
  await expect(form).toBeHidden();
  await page.locator('.lv-cell').first().locator('p').click({ force: true });
  await expect(form).toBeVisible();
});

for (const width of [360, 390, 1440]) {
  test(`المستويات بعرض ${width}: بلا تمرير أفقي ولا تراكب في أسماء المقياس، ولمس 44 على الهاتف`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await setup(page);
    await page.evaluate(() => { location.hash = '#/leaders/levels'; });
    await expect(page.getByRole('heading', { name: 'المتوسط من 55، والاحترافي من 80' })).toBeVisible();
    // حدان متقاربان عند الطرف: أصعب حال لأسماء النطاقات
    await page.getByLabel('المؤشر للاحترافي من 100').fill('97');
    await page.getByLabel('المؤشر للمتوسط من 100').fill('94');
    const m = await page.evaluate(() => {
      const xs = [...document.querySelectorAll('.lv-ax span')].map((e) => e.getBoundingClientRect()), bar = document.querySelector('.lv-bar').getBoundingClientRect();
      return { ox: document.documentElement.scrollWidth - innerWidth, apart: xs.every((r, i) => !i || r.right <= xs[i - 1].left + 1), inside: xs.every((r) => r.left >= bar.left - 1 && r.right <= bar.right + 1),
        low: innerWidth > 800 ? [] : [...document.querySelectorAll('.lv :is(input, button), .lv-pg :is(input, button)')].map((e) => e.getBoundingClientRect().height).filter((h) => h < 44) };
    });
    expect(m).toEqual({ ox: 0, apart: true, inside: true, low: [] });
  });
}

// جلسة رمز البريد: شريط «للقراءة فقط» بزر «فعّل الكتابة» في إطار اللوحة، وحالتاه في admin-write-access.spec.js

