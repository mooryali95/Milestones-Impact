// تحكم الإدارة من تبويب «الرحلة» (ملف الرحلة الموحد، المرحلة 6): تمديد موعد وتغيير خبير ومحكّم، كل منها بسبب مكتوب،
// على الحاسوب و390 بلا تمرير أفقي. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';

const BASE = 'http://localhost:4303/';
const day = (n) => new Date(Date.now() + 3 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
const journey = [{ key: 'training', title_ar: 'التدريب', phase: 'qualification', status: 'active', done: 0, total: 1, items: [{ id: 'r2', kind: 'upload', title_ar: 'خطة التطوير', status: 'pending', required: true }] }];
const file = {
  success: true, participant: { id: 'p1', full_name: 'سارة الأحمد', email: 's@x.com', status: 'enrolled', placements: [], created_at: '2026-10-01' },
  progress: 10, history: [], points: { total: 0, rank: { title: 'مستكشف' } }, book: [], models: [], profile: null, assessments: [], journey,
  milestones: [], milestone_summary: { total: 0, done: 0, late: 0, max_late: 0 }, flags: [], observations: [], sessions: [], timeline: [], feedback360: [], attendance: [],
};
const controls = {
  success: true,
  advisors: [{ id: 'q1', role: 'specialist', status: 'offered', expert: 'خبير أ', changeable: true }],
  card: null,
  judges: [{ id: 'a1', cohort_id: 'c1', expert: 'محكّم أ', due_date: `${day(2)}T20:59:59Z` }],
  dues: [{ kind: 'second', id: 'cr1', due_date: day(3) }, { kind: 'panel', id: 'a1', due_date: `${day(2)}T20:59:59Z`, expert: 'محكّم أ' },
    { kind: 'change', id: 'ch1', due_date: day(4), expert: null }, { kind: 'stage', id: 'training', title: 'التدريب', due_date: day(5), extended: false, expert: null }],
};

async function setup(page, vp) {
  await page.setViewportSize(vp);
  const calls = [];
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const replies = {
      'admin.orgs': { success: true, orgs: [], unassigned: { total: 0, typed: [] } },
      'admin.participant': file, 'admin.final-eval': { success: false, message: 'لا تقييم' },
      'admin.journey-controls': controls,
      'admin.expert-reassign-options': { success: true, options: [{ id: 'e2', full_name: 'خبير ب', match: 80, outside: false }] },
      'admin.panel-item': { success: true, panel: null },
      'admin.due-extend': { success: true }, 'admin.expert-reassign': { success: true, status: 'offered' }, 'admin.journey-judge': { success: true },
    };
    await route.fulfill({ json: replies[b.action] ?? { success: false, message: 'غير متوقع' } });
  });
  await page.goto(BASE);
  await page.evaluate(() => {
    sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() }));
    sessionStorage.setItem('mi_admin_pf_tab', 'journey');
    window.location.hash = '#/leaders/participants/p1';
  });
  await page.reload();
  await expect(page.locator('.pf-head h3')).toHaveText('سارة الأحمد');
  return calls;
}

for (const vp of [{ name: 'الحاسوب', size: { width: 1280, height: 900 } }, { name: 'الجوال 390', size: { width: 390, height: 844 } }]) {
  test(`التحكم في رحلته: تمديد الموعد وتغيير الخبير وإعادة المحكّم بسبب، بلا تمرير أفقي (${vp.name})`, async ({ page }) => {
    const calls = await setup(page, vp.size);
    const box = page.getByTestId('journey-controls');
    await expect(box).toContainText('التحكم في رحلته');
    await expect(box.getByTestId('jc-due')).toHaveCount(4);

    // تمديد الموعد: الزر معطّل حتى يكون الموعد بعد الحالي والسبب عشرة أحرف
    const due = box.locator('[data-testid="jc-due"][data-kind="second"]');
    await due.getByTestId('jc-extend').click();
    const f = due.getByTestId('jc-extend-form');
    await f.locator('input[type="date"]').fill(day(1));
    await f.locator('textarea').fill('مهلة لظرف صحي طارئ');
    await expect(f.getByRole('button', { name: 'مدّد الموعد' })).toBeDisabled();
    await expect(f).toContainText('لا يُرجع');
    await f.locator('input[type="date"]').fill(day(10));
    await expect(f.getByRole('button', { name: 'مدّد الموعد' })).toBeEnabled();
    let over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over).toBeLessThanOrEqual(0);
    await f.getByRole('button', { name: 'مدّد الموعد' }).click();
    await expect.poll(() => calls.find((c) => c.action === 'admin.due-extend')).toMatchObject({ participant_id: 'p1', kind: 'second', id: 'cr1', due_date: day(10), reason: 'مهلة لظرف صحي طارئ' });
    // يُعاد تحميل الملف فورًا فيظهر الأثر في الرحلة والسجل
    await expect.poll(() => calls.filter((c) => c.action === 'admin.participant').length).toBeGreaterThan(1);

    // تمديد موعد المرحلة لهذا المشارك وحده، وطلب التعديل باسمه
    await expect(box.locator('[data-testid="jc-due"][data-kind="change"]')).toContainText('طلب تعديل الوثيقة');
    const st = box.locator('[data-testid="jc-due"][data-kind="stage"]');
    await expect(st).toContainText('المرحلة: التدريب');
    await st.getByRole('button', { name: 'مدّد موعد المرحلة' }).click();
    const sf = st.getByTestId('jc-extend-form');
    await sf.locator('input[type="date"]').fill(day(12));
    await sf.locator('textarea').fill('تأخر بدء مرحلته لسفر عمل');
    over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over).toBeLessThanOrEqual(0);
    await sf.getByRole('button', { name: 'مدّد موعد المرحلة' }).click();
    await expect.poll(() => calls.find((c) => c.action === 'admin.due-extend' && c.kind === 'stage')).toMatchObject({ participant_id: 'p1', id: 'training', due_date: day(12), reason: 'تأخر بدء مرحلته لسفر عمل' });

    // تغيير الخبير بالفعل القائم
    await box.getByTestId('jc-advisor').click();
    const g = box.getByTestId('jc-advisor-form');
    await g.locator('select').selectOption('e2');
    await g.locator('textarea').fill('خبرته أقرب لمبادرته');
    await g.getByRole('button', { name: 'غيّر الخبير' }).click();
    await expect.poll(() => calls.find((c) => c.action === 'admin.expert-reassign')).toMatchObject({ id: 'q1', expert_id: 'e2', reason: 'خبرته أقرب لمبادرته' });

    // إعادة المحكّم إلى المجمع بسبب
    await box.getByTestId('jc-judge-release').click();
    const h = box.getByTestId('jc-judge-release-form');
    await h.locator('textarea').fill('تضارب مصالح ظهر لاحقًا');
    await h.getByRole('button', { name: 'أعده إلى المجمع' }).click();
    await expect.poll(() => calls.find((c) => c.action === 'admin.journey-judge')).toMatchObject({ op: 'release', id: 'a1', reason: 'تضارب مصالح ظهر لاحقًا' });
    over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over).toBeLessThanOrEqual(0);
  });
}
