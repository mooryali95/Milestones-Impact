// كتابة الفصل والمتابعة والملخص سؤالًا سؤالًا على الهاتف (ChapterWriter.jsx وTrackWriter.jsx وSummaryChapter.jsx)
// التصور: docs/content/2026-12-26-تصور-شكل-يناسب-كل-صفحة-v1.md، المرحلة 3. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { openRow } from './doc-rows.js';

const APP = 'http://localhost:4304/';
const me = {
  success: true,
  participant: { id: 'p1', full_name: 'سارة الأحمد', email: 'sara@x.sa', status: 'enrolled' },
  profile: { full_name: 'سارة الأحمد', approved: true, level: 'intermediate', track: { title: 'مسار' }, work_scope: 'project' },
  journey: [['profile', 'الملف الشخصي', 'admission', 'done'], ['assessment', 'تحديد المستوى', 'admission', 'done'], ['training', 'التدريب', 'qualification', 'active']]
    .map(([key, title_ar, phase, status]) => ({ key, title_ar, phase, status, items: [], done: 0, total: 0 })), progress: 80, passkeys: 1, prompt_passkey: false,
};
const COLS = ['الرمز', 'النوع (خطر، افتراض، اعتمادية، مشكلة)', 'الوصف', 'الاحتمال (1 إلى 5)', 'شدة الأثر (1 إلى 5)', 'المالك', 'الاستجابة'];
const model = {
  id: 'm-r', key: 'raid', dimension: 'milestone', title_ar: 'سجل المخاطر', points: 10, min_level: 'beginner', level: 'intermediate', icon: '◆',
  fields: [{ key: 'why', type: 'textarea', label: 'ما أكثر ما يقلقك؟', required: true }, { key: 'items', type: 'table', label: 'البنود', required: true, min_rows: 2, columns: COLS },
    { key: 'note', type: 'textarea', label: 'هل من ملاحظة؟', required: false }],
};
const R1 = ['R1', 'خطر', 'يتأخر ربط النظام مع الجهة المالكة', '4', '4', 'مدير الأنظمة', 'اتفاق مكتوب بموعد'];
const R2 = ['R2', 'خطر', 'يعود الموظفون إلى التحقق اليدوي', '3', '4', 'مدير الخدمات', 'قياس أسبوعي'];
const WHY = 'أن يتأخر الربط فيتأخر الإطلاق كله عن موعده';
const month = new Date().toISOString().slice(0, 7);
const tracking = {
  summary: { day: 40, active: true, current: month, health: 'green', health_title: 'على المسار', milestones: { total: 3, done: 1, due: 1, late: 1, at_risk: 0, on_time: null }, benefits: { total: 1, measured: 0, realization: null },
    updates: 0, last_at: null, due: { update: true, checkpoint: null, resubmit: false }, can_update: true, checkpoints: [] },
  plan: { start: null, end: null },
  state: { milestones: [{ key: 'm0', title: 'اعتماد التصميم', due: '2026-11-01', status: 'done' }, { key: 'm1', title: 'الإطلاق التجريبي', due: '2027-01-01', status: 'on_track' }, { key: 'm2', title: 'تدريب الفروع', due: '2026-12-01', status: 'late' }],
    benefits: [{ key: 'b0', title: 'رضا المستفيد', indicator: 'نسبة الرضا', baseline: '60', target: '80', numeric: true, value: '', realization: null }] },
  updates: [], statuses: { on_track: 'في موعده', at_risk: 'معرّض للتأخر', late: 'متأخر', done: 'تحقق', dropped: 'أُلغي بقرار' }, health: { green: 'على المسار' }, checkpoints: [],
};

async function open(page, { answers = null, status = 'draft', approved = false, failSave = false, def = model, scope = 'project' } = {}) {
  const calls = [], state = { failSave };
  let saved = answers ? { status, answers, updated_at: '2026-12-01T00:00:00Z' } : null;
  const sec = (id, key, title) => ({ id, key, title, icon: '◆', dimension: 'milestone', complete: false, missing: 2 });
  await page.route(/functions\/v1\/leaders-api/, (r) => {
    const b = JSON.parse(r.request().postData() || '{}');
    calls.push(b);
    if (b.action === 'models.save') {
      if (state.failSave) return r.fulfill({ status: 500, json: { success: false, message: 'تعذّر الحفظ' } });
      saved = { status: b.submit ? 'submitted' : saved?.status || 'draft', answers: b.answers, updated_at: new Date().toISOString() };
      return r.fulfill({ json: { success: true, submission: saved, gained: b.submit ? 10 : 0 } });
    }
    const replies = {
      me, certificate: { success: true, certificate: null },
      'capstone.get': { success: true, initiative: 'موعد أول أقرب', scope: 'project', scope_title: 'مشروع', level: 'intermediate', track: { title: 'مسار' }, capstone: { status: approved ? 'approved' : 'draft', status_title: 'قيد البناء', summary: '' },
        sections: [sec('m-r', 'raid', 'سجل المخاطر'), sec('m-c', 'cost-plan', 'الموارد والتكلفة')], checks: [], readiness: 40, ready_min: 80, card: { state: 'approved' }, can_submit: false, blocker: 'x', rubric: [], examples: { doc: false } },
      'models.get': { success: true, model: def, work_scope: scope, submission: saved, initiative: 'موعد أول أقرب', imports: {}, sector: 'gov', capstone: { status: 'draft', locked: false } },
      'tracking.get': { success: true, tracking, current: null }, 'tracking.save': { success: true, tracking, current: null },
    };
    return r.fulfill({ json: replies[b.action] ?? { success: true } });
  });
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_session', 'tok-steps-0000000000000000000'); });
  await page.goto(APP);
  await page.getByRole('button', { name: 'مبادرتي' }).filter({ visible: true }).first().click();
  return { calls, state };
}
async function chapter(page) {
  await openRow(page, 'chapters');
  await page.locator('.sp-node').filter({ hasText: 'سجل المخاطر' }).filter({ visible: true }).first().click();
}
const go = (page) => page.locator('.calm-go');
const q = (page) => page.locator('.wr h2');
const fits = (page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const touch = (page) => expect.poll(() => page.evaluate(() => [...document.querySelectorAll('.wr button, .wr label:has(input)')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && b.height < 43.5; }).map((e) => e.textContent.slice(0, 30)))).toEqual([]);
const lastSave = (calls) => calls.filter((c) => c.action === 'models.save').at(-1);

for (const width of [320, 390]) {
  test.describe(`${width}`, () => {
    test.use({ viewport: { width, height: 720 } });

    test('السؤال الأول وحده بلا شريط تنقل، ثم الصف بأجزائه، ثم المعاينة فالإنهاء، والحفظ تلقائي', async ({ page }) => {
      const { calls } = await open(page);
      await chapter(page);
      await expect(q(page)).toHaveText('ما أكثر ما يقلقك؟');
      await expect(page.getByTestId('step-at')).toContainText('السؤال 1 من 3');
      await expect(page.locator('.tabbar')).toBeHidden();
      await expect(go(page)).toHaveText('تخطَّ الآن');
      await page.getByRole('textbox', { name: 'ما أكثر ما يقلقك؟' }).fill(WHY);
      await go(page).click();
      // الصف: موضوعه وحده، ثم بقية أجزائه حين يُكتب
      await expect(q(page)).toHaveText('ما البند الأول؟');
      await expect(page.getByRole('radiogroup', { name: /الاحتمال/ })).toHaveCount(0);
      await expect.poll(() => lastSave(calls)?.answers.why).toBe(WHY);
      await page.locator('.wr-main textarea').fill(R1[2]);
      await page.getByRole('radio', { name: 'مرجح' }).check();
      // ما بقي يُسمّى مرة واحدة ولا يمنع
      await go(page).click();
      await expect(page.locator('.calm-foot')).toContainText('بقي: النوع، شدة الأثر، المالك، الاستجابة');
      await touch(page); await fits(page);
      await go(page).click();
      await expect(q(page)).toHaveText('ما البند الثاني؟');
      await expect(page.locator('.wr-said')).toContainText(`1. ${R1[2]}`);
      await expect.poll(() => lastSave(calls)?.answers.items?.[0]?.slice(0, 4)).toEqual(['R1', '', R1[2], '4']);
      await go(page).click();
      for (let k = 0; k < 3 && !(await page.getByTestId('chapter-preview').isVisible()); k += 1) await go(page).click();
      // المعاينة: كما يقرؤه المستشار، وما بقي في مكانه بلا منع
      await expect(page.getByTestId('chapter-preview')).toContainText('كتبت 1 من 2');
      await expect(page.locator('.tabbar')).toBeHidden();
      await touch(page); await fits(page);
      await expect(go(page)).toHaveText('اكتب ما بقي');
      expect(calls.some((c) => c.action === 'models.save' && c.submit)).toBe(false);
    });

    test('المكتمل يُفتح على المعاينة، والإنهاء بزر واحد، والاختياري لا يمنع', async ({ page }) => {
      const { calls } = await open(page, { answers: { why: WHY, items: [R1, R2] } });
      await chapter(page);
      await expect(page.getByTestId('chapter-preview')).toContainText('الاحتمال: 4 (مرجح)');
      await fits(page);
      await page.locator('[data-finish]').click();
      // تذكير ما قبل الإنهاء كما في الفصل كاملًا: يُقرأ، ولا يمنع
      await page.getByRole('button', { name: 'أنهيته على أي حال' }).click();
      await expect.poll(() => calls.some((c) => c.action === 'models.save' && c.submit)).toBe(true);
    });
  });
}

test.describe('هاتف 390', () => {
  test.use({ viewport: { width: 390, height: 780 } });

  test('فشل الحفظ يبقي المشارك في سؤاله ويقول له ذلك، وما كتبه باقٍ', async ({ page }) => {
    await open(page, { failSave: true });
    await chapter(page);
    await page.getByRole('textbox', { name: 'ما أكثر ما يقلقك؟' }).fill(WHY);
    await go(page).click();
    await expect(page.getByTestId('save-state')).toHaveAttribute('data-state', 'error', { timeout: 15000 });
    await page.getByRole('button', { name: 'السابق' }).click();
    await expect(page.getByRole('textbox', { name: 'ما أكثر ما يقلقك؟' })).toHaveValue(WHY);
  });

  test('حذف بند يُتراجع عنه، وتعديل بند من المعاينة يعود إليه بعينه', async ({ page }) => {
    await open(page, { answers: { why: WHY, items: [R1, R2] } });
    await chapter(page);
    await page.getByRole('button', { name: 'عدّل البند 2' }).click();
    await expect(page.locator('.wr-main textarea')).toHaveValue(R2[2]);
    await page.getByRole('button', { name: 'احذف البند 2' }).click();
    // سطر التراجع يُقرأ على خلفية الشاشة، ويعيد البند ويفتحه بعينه
    const color = (l) => l.evaluate((e) => getComputedStyle(e).color);
    const ink = await color(q(page));
    await expect.poll(() => color(page.getByTestId('undo-toast'))).toBe(ink);
    await page.getByTestId('undo-toast').getByRole('button', { name: 'تراجع' }).click();
    await expect(page.locator('.wr-main textarea')).toHaveValue(R2[2]);
    await page.locator('[data-write-full]').click();
    await expect(page.locator('.mf').filter({ hasText: 'البنود' }).locator('textarea').filter({ hasText: R2[2] })).toHaveCount(1);
  });

  test('«الفصل كاملًا» بلمسة، والاختيار يبقى على الجهاز، والعودة منه بلمسة', async ({ page }) => {
    await open(page);
    await chapter(page);
    await page.locator('[data-write-full]').click();
    await expect(page.getByTestId('save-bar')).toBeVisible();
    await page.reload();
    await page.getByRole('button', { name: 'مبادرتي' }).filter({ visible: true }).first().click();
    await chapter(page);
    await expect(page.getByTestId('save-bar')).toBeVisible();
    await page.locator('[data-write-step]').click();
    await expect(q(page)).toHaveText('ما أكثر ما يقلقك؟');
  });

  test('المتابعة: لا يُسأل عما تحقق، والخلاصة قبل الحفظ، والمحفوظ ما اختاره', async ({ page }) => {
    const { calls } = await open(page, { approved: true });
    await openRow(page, 'tracking');
    await expect(page.getByTestId('tracking-say')).toHaveText('وصل 1 من 3 معالم، وتأخر واحد.');
    await page.getByRole('button', { name: /حدّث متابعة/ }).click();
    await expect(q(page)).toHaveText('الإطلاق التجريبي: كيف حاله؟');
    await expect(page.locator('.tabbar')).toBeHidden();
    await page.getByRole('radio', { name: 'معرّض للتأخر' }).check();
    await page.getByRole('textbox', { name: 'السبب وما ستفعله' }).fill('تأخر المورد');
    await touch(page); await fits(page);
    await go(page).click();
    await expect(q(page)).toContainText('تدريب الفروع');
    await go(page).click();
    await page.getByRole('textbox', { name: /كم بلغت المنفعة/ }).fill('71');
    await go(page).click();
    await page.getByRole('textbox', { name: 'ما الذي جرى هذا الشهر؟' }).fill('أطلقنا النسخة التجريبية في فرعين');
    await go(page).click(); await go(page).click(); await go(page).click();
    await expect(q(page)).toHaveText('هذا ما سيُسجَّل');
    await expect(page.locator('.wr-read')).toContainText('معرّض للتأخر');
    await expect(page.locator('.wr-read')).toContainText('71');
    expect(calls.some((c) => c.action === 'tracking.save')).toBe(false);
    await go(page).click();
    await expect.poll(() => calls.find((c) => c.action === 'tracking.save')?.benefits?.b0?.value).toBe('71');
    expect(calls.find((c) => c.action === 'tracking.save').milestones.m1).toMatchObject({ status: 'at_risk', note: 'تأخر المورد' });
  });

  test('المتابعة: الرجوع بما لم يُحفظ يسأل قبل أن يتركه', async ({ page }) => {
    await open(page, { approved: true });
    await openRow(page, 'tracking');
    await page.getByRole('button', { name: /حدّث متابعة/ }).click();
    await page.getByRole('radio', { name: 'متأخر', exact: true }).check();
    await page.locator('.wr-back').click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'اتركه' }).click();
    await expect(page.getByRole('button', { name: /حدّث متابعة/ })).toBeVisible();
  });
});

// ما كشفته المراجعة قبل الدمج (2026-12-27)
test.describe('هاتف 360: حالات الفصول القائمة', () => {
  test.use({ viewport: { width: 360, height: 640 } });
  const PLAN = { ...model, key: 'schedule', fields: [{ key: 'items', type: 'table', label: 'الأنشطة', required: true, min_rows: 2, columns: ['الرمز', 'النشاط أو الحزمة', 'البداية', 'النهاية', 'يعتمد على'] }] };
  const A1 = ['A1', 'تحليل البيانات القائمة', 'الأسبوع 1', 'الأسبوع 2', ''], A2 = ['A2', 'تصميم الحل', 'الأسبوع 30', 'الأسبوع 40', 'بعد اعتماد اللجنة'];

  test('حذف الصف الأول يعرض مواعيد الصف الباقي نفسها، ولا يُكتب فوقها', async ({ page }) => {
    const { calls } = await open(page, { def: PLAN, answers: { items: [A1, A2] } });
    await chapter(page);
    await page.getByRole('button', { name: /عدّل .* 1$/ }).click();
    await page.getByRole('button', { name: /احذف .* 1$/ }).click();
    await expect(page.getByRole('textbox', { name: 'البداية: الأسبوع' })).toHaveValue('30');
    await page.getByRole('textbox', { name: 'النهاية: الأسبوع' }).fill('41');
    await expect.poll(() => lastSave(calls)?.answers.items?.[0]).toEqual(['A2', A2[1], 'الأسبوع 30', 'الأسبوع 41', A2[4]]);
    // ما كُتب نصًا في «يعتمد على» يُقرأ ويُصحَّح في خانته
    await expect(page.getByRole('textbox', { name: 'يعتمد على' })).toHaveValue(A2[4]);
  });

  test('نطاق المبادرة أول سؤال، وبعده أول أسئلة البطاقة لا المعاينة', async ({ page }) => {
    await open(page, { def: { ...model, key: 'initiative-charter' }, scope: null });
    await chapter(page);
    await expect(q(page)).toHaveText('ما نطاق مبادرتك؟');
    await page.getByRole('radio', { name: 'مشروع' }).click();
    await expect(q(page)).toContainText('ما أكثر ما يقلقك؟');
  });

  test('فصل كل أسئلته اختيارية يبدأ بأول سؤال لا بمعاينة فارغة', async ({ page }) => {
    await open(page, { def: { ...model, fields: model.fields.map((f) => ({ ...f, required: false })) } });
    await chapter(page);
    await expect(q(page)).toContainText('ما أكثر ما يقلقك؟');
  });

  test('ما بقي من الصف يزول ذكره حين يُكتب، والخانة المركَّزة فوق الشريط الثابت', async ({ page }) => {
    await open(page, { answers: { why: WHY } });
    await chapter(page);
    await page.locator('.wr-main textarea').fill(R1[2]);
    await go(page).click();
    const foot = page.locator('.calm-foot');
    await expect(foot).toContainText('بقي: النوع');
    await page.getByRole('radio', { name: 'خطر' }).check();
    await expect(foot).toContainText('بقي: الاحتمال');
    await page.getByRole('textbox', { name: 'الاستجابة' }).focus();
    await expect.poll(async () => { const a = await page.getByRole('textbox', { name: 'الاستجابة' }).boundingBox(), b = await foot.boundingBox(); return a.y + a.height <= b.y + 1; }).toBe(true);
  });

  test('فصل سبق تقديمه: تعديله يُحفظ عند إخفاء الصفحة، ولا يتغير حال تقديمه', async ({ page }) => {
    const { calls } = await open(page, { status: 'submitted', answers: { why: WHY, items: [R1, R2] } });
    await chapter(page);
    await page.getByRole('button', { name: 'عدّل: ما أكثر ما يقلقك؟' }).click();
    await page.getByRole('textbox', { name: 'ما أكثر ما يقلقك؟' }).fill(`${WHY} بشهر`);
    await expect(page.getByTestId('save-state')).toHaveAttribute('data-state', 'dirty');
    await page.evaluate(() => { window.dispatchEvent(new Event('pagehide')); });
    await expect.poll(() => lastSave(calls)).toMatchObject({ submit: false, answers: { why: `${WHY} بشهر` } });
  });

  test('حرف كُتب في بند جديد ثم مُحي لا يُحسب بندًا', async ({ page }) => {
    const { calls } = await open(page, { answers: { why: WHY, items: [R1] } });
    await chapter(page);
    const box = page.locator('.wr-main textarea');
    await box.pressSequentially('ي');
    await expect.poll(() => lastSave(calls)?.answers.items?.[1]?.[0]).toBe('R2');
    await box.press('Backspace');
    await expect.poll(() => String(lastSave(calls)?.answers.items?.[1] || '').replace(/,/g, '')).toBe('');
    await expect(page.getByTestId('undo-toast')).toHaveCount(0);
    await go(page).click();
    if (await q(page).innerText() !== 'سجل المخاطر') await go(page).click();
    await expect(page.getByTestId('chapter-preview')).toContainText('كتبت 1 من 2');
    await expect(page.locator('[data-finish]')).toHaveCount(0);
  });

  test('فصل سبق تقديمه: «الفصل كاملًا» يحفظ التعديل، وما تعذّر حفظه عند المغادرة يعود', async ({ page }) => {
    const { calls, state } = await open(page, { status: 'submitted', answers: { why: WHY, items: [R1, R2] } });
    await chapter(page);
    const edit = async (t) => { await page.getByRole('button', { name: 'عدّل: ما أكثر ما يقلقك؟' }).click(); await page.getByRole('textbox', { name: 'ما أكثر ما يقلقك؟' }).fill(t); };
    await edit(`${WHY} بشهر`);
    await page.locator('[data-write-full]').click();
    await expect.poll(() => lastSave(calls)?.answers.why).toBe(`${WHY} بشهر`);
    await page.locator('[data-write-step]').click();
    await edit(`${WHY} بشهرين`);
    state.failSave = true;
    const before = calls.filter((c) => c.action === 'models.save').length;
    await page.goBack();
    await expect.poll(() => calls.filter((c) => c.action === 'models.save').length).toBeGreaterThan(before);
    state.failSave = false;
    await expect(page.locator('.wr')).toHaveCount(0);
    if (!await page.locator('.sp-node').filter({ visible: true }).count()) await openRow(page, 'chapters');
    await page.locator('.sp-node').filter({ hasText: 'سجل المخاطر' }).filter({ visible: true }).first().click();
    await expect(page.getByTestId('chapter-preview')).toContainText('بشهرين');
    await expect.poll(() => lastSave(calls)).toMatchObject({ submit: false, answers: { why: `${WHY} بشهرين` } });
    await expect(page.getByTestId('save-state')).toHaveAttribute('data-state', 'saved');
  });

  test('الهدف من البطاقة لا يُسأل عنه هنا، وما ينقصه يُقال بمكانه، والعودة إلى الوثيقة بزر', async ({ page }) => {
    const goal = { key: 'goal', type: 'text', label: 'ما هدف المبادرة؟', required: true, bind: 'objective' };
    await open(page, { def: { ...model, fields: [goal, model.fields[0]] }, answers: { why: WHY } });
    await chapter(page);
    await expect(page.locator('[data-read="goal"]')).toContainText('اكتب «الهدف الأكبر» في «بطاقة المبادرة»');
    await expect(go(page)).toHaveText('العودة إلى وثيقة مبادرتك');
  });

  test('الجدول الزمني: السابق يُختار باسمه، والأسبوع يُمحى حين يُمحى، والخانات كلها داخل الشاشة في الفصل كاملًا', async ({ page }) => {
    const { calls } = await open(page, { def: PLAN, answers: { items: [A1, [...A2.slice(0, 4), 'A1']] } });
    await chapter(page);
    await expect(page.getByTestId('chapter-preview')).toContainText('A1 · تحليل البيانات القائمة');
    await page.getByRole('button', { name: /عدّل .* 2$/ }).click();
    await page.getByRole('button', { name: '+ علاقة' }).click();
    await expect(page.getByRole('combobox', { name: 'النشاط السابق' })).toContainText('A1: تحليل البيانات القائمة');
    await page.getByRole('textbox', { name: 'البداية: الأسبوع' }).fill('');
    await expect.poll(() => lastSave(calls)?.answers.items?.[1]?.[2]).toBe('');
    await page.locator('[data-write-full]').click();
    await expect(page.locator('.mtable .mf-date-cell').first()).toBeVisible();
    await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('.mtable .mf-date-cell input')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.left < 0 || b.right > innerWidth); }).length)).toBe(0);
  });

  test('المتابعة: مَعلم فيه حال سابقة يُفتح على سؤاله لا على سببه', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await open(page, { approved: true });
    await openRow(page, 'tracking');
    await page.getByRole('button', { name: /حدّث متابعة/ }).click();
    await go(page).click();
    await expect(q(page)).toContainText('تدريب الفروع');
    await expect(page.getByRole('radio', { name: 'متأخر', exact: true })).toBeChecked();
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  });
});

test('الحاسوب: الأصل الفصل كاملًا، وسؤالًا سؤالًا بضغطة', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  await chapter(page);
  await expect(page.getByTestId('save-bar')).toBeVisible();
  await page.locator('[data-write-step]').click();
  await expect(q(page)).toHaveText('ما أكثر ما يقلقك؟');
  await fits(page);
});
