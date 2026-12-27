// تجربة النماذج (formux): الورقة بلا فيض والجداول بطاقات حين تضيق، وتعليمة واحدة لكل سؤال، وعمود المصدر نص،
// وأهداف لمس 44 بأسماء مميزة، والحالات الثلاث، والحفظ الفاشل يُقال، وشارة خط الوثيقة ملاحظة لا خطأ. الخلفية مُحاكاة
import { test, expect } from '@playwright/test';
import { openRow } from './doc-rows.js';

const APP = 'http://localhost:4304/';
const AXE = require.resolve('axe-core/axe.min.js');
const sections = [
  { id: 'm-charter', key: 'initiative-charter', title: 'بطاقة المبادرة', dimension: 'milestone', complete: true, missing: 0, status: 'reviewed' },
  { id: 'm-opt', key: 'options-analysis', title: 'المبرر والبدائل', dimension: 'milestone', complete: false, missing: 3, status: 'draft' },
  { id: 'm-raid', key: 'raid', title: 'المخاطر', dimension: 'milestone', complete: false, missing: 1, status: 'draft' },
];
const capstone = { success: true, initiative: 'رقمنة خدمات المستفيدين', scope: 'project', scope_title: 'مشروع', track: { title: 'مسار التنفيذ المؤثر', priority: 'milestone' },
  capstone: { status: 'draft', status_title: 'قيد البناء', summary: '' }, sections,
  checks: [{ key: 'do-nothing', title: 'بديل «عدم التدخل» ضمن البدائل', ok: false, detail: null }],
  readiness: 40, ready_min: 80, card: { state: 'approved', sla: 'يومي عمل' }, can_submit: false, blocker: 'فصول لم تكتمل',
  tasks: { required: [{ key: 'section:options-analysis', title: 'أكمل فصل «المبرر والبدائل»', detail: '3 حقول', section: 'options-analysis' }, { key: 'section:raid', title: 'أكمل فصل «المخاطر»', detail: '', section: 'raid' }], improve: [], deferred: [] }, project_weight: 30, rubric: [] };
const me = { success: true, participant: { id: 'p1', full_name: 'سارة الأحمد', email: 'sara@x.sa', status: 'enrolled' },
  profile: { full_name: 'سارة الأحمد', approved: true, level: 'intermediate', track: { title: 'مسار التنفيذ المؤثر' }, work_scope: 'project' },
  journey: [['profile', 'الملف الشخصي', 'admission', 'done'], ['assessment', 'تحديد المستوى', 'admission', 'done'], ['training', 'التدريب', 'qualification', 'active']].map(([key, title_ar, phase, status]) => ({ key, title_ar, phase, status, items: [], done: 0, total: 0 })), progress: 80, passkeys: 1, prompt_passkey: false };
const opt = { id: 'm-opt', key: 'options-analysis', title_ar: 'المبرر والبدائل', summary_ar: 'لماذا هذه المبادرة، وما البدائل التي قارنتها.', points: 10, dimension: 'milestone', level: 'beginner', min_level: 'beginner',
  when_ar: 'بعد بطاقة المبادرة، وقبل الالتزام بخطة أو ميزانية.', steps_ar: 'اجمع الدليل\nاكتب البدائل', source_ar: 'HM Treasury Green Book',
  fields: [
    { key: 'evidence', label: 'ما الدليل على أن المشكلة حقيقية؟', hint: 'المؤشر: رقم يدل على المشكلة', type: 'table', columns: ['المؤشر', 'القيمة الحالية', 'المصدر والتاريخ'], cols_view: [0, 1, 2], col_labels: ['المؤشر', 'الرقم اليوم', 'المصدر'], min_rows: 1 },
    { key: 'options', label: 'ما الحلول الممكنة؟', hint: 'ابدأ بـ«عدم التدخل»', type: 'table', columns: ['البديل', 'مزاياه وعيوبه', 'التكلفة', 'الأثر', 'المخاطر'], cols_view: [0, 1], col_labels: ['البديل', 'مزاياه وعيوبه'], cols_req: [0, 1], min_rows: 2 },
    { key: 'recommendation', label: 'أي حل اخترت، ولماذا؟', hint: 'قل لماذا يتفوق على غيره', type: 'textarea' },
  ] };
const raid = { ...opt, id: 'm-raid', key: 'raid', title_ar: 'سجل المخاطر', summary_ar: 'المخاطر والافتراضات والاعتماديات، ومن يتابع كلًا منها.', when_ar: 'عند التخطيط، ثم في كل مراجعة دورية للمبادرة.', level: 'intermediate', min_level: 'intermediate', fields: [
  { key: 'items', label: 'البنود', hint: 'كل خطر وافتراض واعتمادية', type: 'table', columns: ['الرمز', 'النوع', 'الوصف', 'الاحتمال (1 إلى 5)', 'شدة الأثر (1 إلى 5)', 'المالك', 'الاستجابة', 'تاريخ المراجعة'], min_rows: 3 },
  { key: 'note', label: 'ملاحظة', type: 'textarea' }] };
const filled = { evidence: [['مدة الانتظار', '9 أيام', 'نظام الطلبات 2025']], options: [['عدم التدخل', 'لا كلفة؛ يستمر الانتظار', '', '', ''], ['بوابة حجز', 'asdfghjkl qwerty', '', '', '']] };

async function open(page, model, ans = null, { failSave = false, imports = {} } = {}) {
  await page.route(/functions\/v1\/leaders-api/, (r) => {
    const q = JSON.parse(r.request().postData() || '{}');
    if (q.action === 'models.save' && failSave) return r.fulfill({ status: 500, json: { success: false, message: 'خطأ في الخادم' } });
    const json = q.action === 'me' ? me : q.action === 'capstone.get' ? capstone
      : q.action === 'models.get' ? { success: true, capstone: { status: 'draft', locked: false }, initiative: 'رقمنة خدمات المستفيدين', imports, sector: 'gov', model, submission: ans ? { status: 'draft', answers: ans } : null }
        : q.action === 'certificate' ? { success: true, certificate: null } : { success: true };
    return r.fulfill({ json });
  });
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_write_view', 'full'); localStorage.setItem('mi_leaders_session', 'tok-formux-0000000000000000000'); });
  await page.goto(APP);
  await page.getByRole('button', { name: 'مبادرتي' }).first().click();
  await openRow(page, 'tasks');
  await page.getByTestId('task-list').getByRole('button', { name: new RegExp(model.key === 'raid' ? 'المخاطر' : 'المبرر') }).first().click();
  await page.waitForSelector('.mf');
}

for (const width of [390, 1280]) {
  test.describe(`العرض ${width}`, () => {
    test.use({ viewport: { width, height: width === 390 ? 844 : 900 } });
    for (const [name, model] of [['options-analysis', opt], ['raid', raid]]) {
      test(`${name}: لا فيض، وترويسات خام كاملة، وتعليمة واحدة، وأهداف لمس 44`, async ({ page }) => {
        await open(page, model, model === opt ? filled : null);
        const m = await page.evaluate(() => ({
          doc: document.documentElement.scrollWidth - innerWidth,
          wraps: [...document.querySelectorAll('.mtable-wrap')].map((x) => x.scrollWidth - x.clientWidth),
          form: document.querySelector('.model-form').getBoundingClientRect().width,
          cut: [...document.querySelectorAll('.mtable th')].filter((t) => t.getBoundingClientRect().width && t.scrollWidth > t.clientWidth + 1).length,
          guides: [...document.querySelectorAll('.mf')].map((f) => f.querySelectorAll(':scope > label .mf-line').length),
          details: [...document.querySelectorAll('.mf')].map((f) => f.querySelectorAll(':scope > details.mf-guide').length),
        }));
        expect(m.doc).toBeLessThanOrEqual(0);
        for (const w of m.wraps) expect(w).toBeLessThanOrEqual(1);
        expect(m.cut).toBe(0);
        if (width === 1280) expect(m.form).toBeGreaterThanOrEqual(600);
        for (const n of m.guides) expect(n).toBeLessThanOrEqual(1);
        for (const n of m.details) expect(n).toBeLessThanOrEqual(1);
        await expect(page.getByText('المطلوب:')).toHaveCount(0);
        // «متى تستخدمه» وعنوان البطاقة من النموذج نفسه لا من غيره
        await expect(page.locator('.ws-when')).toContainText(model.when_ar);
        await expect(page.locator('.model-hero p')).toHaveText(model.summary_ar);
        // المعيار 7: بعد التمرير إلى رأس الورقة يظهر أول حقل ضمن الشاشة الأولى
        await page.locator('.ws-head').evaluate((h) => h.scrollIntoView({ block: 'start' }));
        await expect.poll(async () => await page.evaluate(() => { const r = document.querySelector('.mf').getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight; })).toBe(true);
        // الترويسة نص العنوان المعرَّف حرفيًا، بلا نص مسرد
        const f0 = model.fields[0];
        const heads = (f0.cols_view || f0.columns.map((_, i) => i)).map((ci) => f0.col_labels?.[ci] || f0.columns[ci]);
        const ths = await page.locator('.mtable').first().locator('thead th').allTextContents();
        expect(ths.slice(1, 1 + heads.length)).toEqual(heads);
        const labels = await page.locator('.mtable').first().locator('tbody tr').first().locator('td[data-label]').evaluateAll((ts) => ts.map((t) => t.dataset.label));
        expect(labels).toEqual(heads);
        // الطيّة مسماة بعنوان الحقل، ومحتواها مخفي حتى يُطلب
        const g = page.locator('.mf details.mf-guide').first();
        await expect(g).toBeAttached();
        await expect.poll(async () => await g.locator('summary').textContent()).toContain(f0.label);
        await expect(g.getByText('تجنّب:')).toBeHidden();
        // أهداف اللمس وأسماؤها
        const add = page.getByRole('button', { name: `أضف صفًا إلى: ${f0.label}` });
        const del = page.getByRole('button', { name: 'احذف الصف 2' }).first();
        for (const b of [add, del]) {
          const r = await b.boundingBox();
          expect(r.width).toBeGreaterThanOrEqual(44); expect(r.height).toBeGreaterThanOrEqual(44);
        }
        if (model === raid) {
          const st = await page.getByRole('button', { name: 'ابدأ من هيكل' }).boundingBox();
          if (st) expect(st.height).toBeGreaterThanOrEqual(44);
        }
        // بعد الإضافة التركيز في الصف الجديد
        const before = await page.locator('.mtable').first().locator('tbody tr').count();
        await add.click();
        await expect.poll(() => page.evaluate((n) => !!document.activeElement?.closest(`.mtable tbody tr:nth-child(${n})`), before + 1)).toBe(true);
        // الورقة قبل الجانب في DOM
        await expect.poll(async () => await page.evaluate(() => { const a = document.querySelector('.model-guide'); return !a || !!(document.querySelector('.mf').compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING); })).toBe(true);
        await page.screenshot({ path: test.info().outputPath(`after-${name}-${width}.png`), fullPage: true });
        // axe على الصفحة كاملة (الشارة وغلاف الجدول معها): لا مخالفة serious أو critical
        await page.addScriptTag({ path: AXE });
        const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } }))
          .violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => x.id));
        expect(v).toEqual([]);
      });
    }
  });
}

test('عمود المصدر نص لا تاريخ، والحقل الذي فيه تنبيه جودة لا يُعلَّم ✓، والقائمة روابط تنقل التركيز', async ({ page }) => {
  await open(page, opt, filled);
  const ev = page.locator('.mf').filter({ hasText: 'ما الدليل' });
  await expect(ev.locator('input[type=date], .mf-date')).toHaveCount(0);
  await expect(page.getByText('تاريخ لا يُقرأ')).toHaveCount(0);
  await expect(ev.locator('.mf-n')).toHaveText('✓');
  const op = page.locator('.mf').filter({ hasText: 'ما الحلول' });
  await expect(op.locator('.mf-quality')).toBeVisible();
  await expect(op.locator('.mf-n')).not.toHaveText('✓');
  // التنبيه وصف للحقل (aria-describedby) لا منطقة حية تُقرأ مع كل حرف
  await expect(op.locator('.mf-quality')).not.toHaveAttribute('role', /.*/);
  await page.getByTestId('finish-blocker').getByRole('link', { name: 'أي حل اخترت، ولماذا؟' }).click();
  await expect(page.locator('textarea[aria-required="true"]').last()).toBeFocused();
});

test('فشل الحفظ يُقال في سطر الحالة مع «أعد المحاولة»', async ({ page }) => {
  await open(page, opt, null, { failSave: true });
  // السطر الظاهر ليس منطقة حية؛ الإعلان في منطقة واحدة تقول الخطأ والاستعادة وحدهما
  await expect(page.getByTestId('save-state')).not.toHaveAttribute('role', /.*/);
  await page.getByRole('button', { name: 'احفظ الآن' }).click();
  await expect(page.getByTestId('save-state')).toContainText('لم يُحفظ');
  await expect(page.getByTestId('save-announce')).toContainText('لم يُحفظ');
  await expect(page.getByTestId('save-state').getByRole('button', { name: 'أعد المحاولة' })).toBeVisible();
});

test('شارة خط الوثيقة ملاحظة للتحسين بلون التنبيه، وعنوانها في اسم زر الفصل', async ({ page }) => {
  await open(page, opt);
  const chip = page.locator('[data-chapter="options-analysis"] .sp-check').filter({ visible: true }).first();
  await expect(chip).toContainText('ملاحظة للتحسين');
  await expect(chip).not.toHaveClass(/\bbad\b/);
  await expect(page.getByRole('button', { name: /بديل «عدم التدخل» ضمن البدائل/ }).first()).toBeAttached();
});

// سهولة النماذج 2: ملخص الأخطاء، والتراجع عن الحذف، وشريط الحفظ الثابت (WCAG 2.2 وGOV.UK)
test('ملخص الأخطاء: الإنهاء بنقص يُظهر الملخص ويأخذ التركيز، وكل بند ينقل إلى حقله، ورسالة بجانب الحقل', async ({ page }) => {
  const saves = [];
  page.on('request', (r) => { if (/leaders-api/.test(r.url()) && JSON.parse(r.postData() || '{}').action === 'models.save') saves.push(JSON.parse(r.postData()).submit); });
  await open(page, opt, filled);
  await expect(page.getByTestId('error-summary')).toHaveCount(0);
  await page.locator('.ws-bar .btn.gold').click();
  const sum = page.getByTestId('error-summary');
  await expect(sum).toBeVisible();
  await expect(sum).toHaveAttribute('role', 'alert');
  await expect(sum).toBeFocused();
  await expect(sum.getByRole('heading', { name: 'يوجد ما يحتاج إكمالًا' })).toBeVisible();
  await expect(sum.getByRole('link')).toHaveText(['أي حل اخترت، ولماذا؟']);
  // لا تكرار: سطر «للإنهاء أكمل…» يغيب ما دام الملخص ظاهرًا
  await expect(page.getByTestId('finish-blocker')).toHaveCount(0);
  const box = page.locator('.mf').filter({ hasText: 'أي حل اخترت' });
  await expect(box.getByTestId('field-error')).toBeVisible();
  const ta = box.locator('textarea');
  await expect(ta).toHaveAttribute('aria-invalid', 'true');
  await expect.poll(async () => await ta.getAttribute('aria-describedby')).toContain(await box.getByTestId('field-error').getAttribute('id'));
  await sum.getByRole('link', { name: 'أي حل اخترت، ولماذا؟' }).click();
  await expect(ta).toBeFocused();
  expect(saves.filter((x) => x === true)).toEqual([]);
  await ta.fill('بوابة الحجز لأنها تخفض الانتظار بأقل كلفة');
  await expect(page.getByTestId('error-summary')).toHaveCount(0);
  await expect(page.getByTestId('field-error')).toHaveCount(0);
});

test('التراجع: حذف صف يُظهر «تم الحذف» و«تراجع» يعيده كما كان ويمر بالحفظ نفسه', async ({ page }) => {
  const saved = [];
  page.on('request', (r) => { const q = JSON.parse(r.postData() || '{}'); if (/leaders-api/.test(r.url()) && q.action === 'models.save') saved.push(q.answers); });
  await open(page, opt, filled);
  const rows = page.locator('[data-field=options] .mtable tbody tr');
  await expect(rows).toHaveCount(2);
  await page.getByRole('button', { name: 'احذف الصف 2' }).first().click();
  // الحد الأدنى صفان (T4): الصف المحذوف يُستبدل بصف فارغ للعرض، ومحتواه ذهب
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(1)).not.toContainText('بوابة حجز');
  await expect(rows.nth(1).locator('textarea, input').first()).toHaveValue('');
  // التركيز لا يضيع بعد الحذف
  await expect(page.getByRole('button', { name: 'أضف صفًا إلى: ما الحلول الممكنة؟' })).toBeFocused();
  const toast = page.getByTestId('undo-toast');
  await expect(toast).toContainText('تم الحذف');
  await expect.poll(async () => await toast.evaluate((t) => t.parentElement.getAttribute('aria-live'))).toBe('polite');
  // في متناول لوحة المفاتيح
  const undo = toast.getByRole('button', { name: 'تراجع' });
  await undo.focus();
  await page.keyboard.press('Enter');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(1).locator('textarea').first()).toHaveValue('بوابة حجز');
  await expect(toast).toHaveCount(0);
  await expect.poll(() => saved.length, { timeout: 8000 }).toBeGreaterThan(0);
  expect(saved.at(-1).options).toEqual(filled.options);
});

test('التراجع يختفي بعد نحو ثماني ثوان، وإفراغ الحقل حذف يُتراجع عنه', async ({ page }) => {
  await page.clock.install();
  await open(page, opt, { ...filled, recommendation: 'بوابة الحجز' });
  const ta = page.locator('.mf').filter({ hasText: 'أي حل اخترت' }).locator('textarea');
  await ta.fill('');
  const toast = page.getByTestId('undo-toast');
  await expect(toast).toBeVisible();
  await page.getByTestId('undo-toast').getByRole('button', { name: 'تراجع' }).click();
  await expect(ta).toHaveValue('بوابة الحجز');
  await ta.fill('');
  await expect(toast).toBeVisible();
  // المؤشر فوقه يوقف العدّ (WCAG 2.2.1)، فإذا ابتعد اختفى بعد نحو ثماني ثوان
  await toast.hover();
  await page.clock.runFor(9000);
  await expect(toast).toBeVisible();
  await page.mouse.move(1, 1);
  await page.clock.runFor(8500);
  await expect(toast).toHaveCount(0);
  await expect(ta).toHaveValue('');
});

for (const width of [390, 1280]) {
  test(`شريط الحفظ ثابت ظاهر بعرض ${width} بلا فيض، ولا يغطي الحقل المركَّز، وحالته من الحفظ القائم`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await open(page, opt, filled);
    // يُسجَّل بعد open فيسبق محاكاتها: الحفظ معلّق حتى يُطلق، لرؤية «جارٍ الحفظ»
    let hold;
    await page.route(/functions\/v1\/leaders-api/, async (r) => {
      const q = JSON.parse(r.request().postData() || '{}');
      if (q.action === 'models.save' && hold) { await hold; return r.fulfill({ json: { success: true, submission: { status: 'draft', answers: q.answers } } }); }
      return r.fallback();
    });
    const bar = page.getByTestId('save-bar');
    const inView = () => bar.evaluate((b) => { const r = b.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.bottom - 4); return r.bottom <= innerHeight + 1 && r.top >= 0 && (!top || b.contains(top)); });
    await page.locator('.ws-head').evaluate((h) => h.scrollIntoView({ block: 'start' }));
    expect(await inView()).toBe(true);
    await expect(bar.locator('.btn.gold')).toBeVisible();
    await expect.poll(async () => await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    // التركيز على حقل في أسفل الشاشة لا يقع تحت الشريط
    const ta = page.locator('.mf').filter({ hasText: 'أي حل اخترت' }).locator('textarea');
    await page.locator('.ws-head').evaluate((h) => h.scrollIntoView({ block: 'start' }));
    await ta.focus();
    const [f, b] = await Promise.all([ta.boundingBox(), bar.boundingBox()]);
    expect(f.y + Math.min(f.height, 40)).toBeLessThanOrEqual(b.y + 1);
    // جارٍ الحفظ ثم محفوظ
    let release; hold = new Promise((res) => { release = res; });
    await page.getByRole('button', { name: 'احفظ الآن' }).click();
    await expect(page.getByTestId('save-state')).toHaveText('جارٍ الحفظ…');
    release();
    await expect(page.getByTestId('save-state')).toContainText('محفوظ');
  });
}

// ملاحظة المالك 2026-11-30: «أنهيت ← التالي» بدا بلا أثر لأن تنبيه ما قبل الإنهاء ظهر بعيدًا فوق شريط الحفظ الثابت
test('الإنهاء بنص مقتضب: التنبيه يظهر أمام العين ويأخذ التركيز، و«أنهيته على أي حال» يُنهي', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 700 });
  const saves = [];
  page.on('request', (r) => { if (/leaders-api/.test(r.url()) && JSON.parse(r.postData() || '{}').action === 'models.save') saves.push(JSON.parse(r.postData()).submit); });
  await open(page, opt, { ...filled, recommendation: 'بوابة الحجز أوفر' });
  await page.locator('.ws-bar .btn.gold').click();
  const reply = page.locator('.ws-reply');
  await expect(reply).toContainText('قبل أن تنهي الفصل:');
  await expect(reply).toBeInViewport();
  await expect(reply).toBeFocused();
  expect(saves.filter((x) => x === true)).toEqual([]);
  await reply.getByRole('button', { name: 'أنهيته على أي حال' }).click();
  await expect.poll(() => saves.filter((x) => x === true).length).toBe(1);
});

// تقييم سفراء T4: جدول يطلب 3 صفوف وفيه صف محفوظ واحد يعرض 3 من البداية، والفارغ لا يُكتب في الإجابة
test('الجدول يعرض حده الأدنى من الصفوف ولو حُفظ أقل منه', async ({ page }) => {
  await open(page, raid, { items: [['R1', 'خطر', 'تأخر المورد', '3', '4', 'مدير المشروع', 'خطة بديلة', '2026-12-15']] });
  const trs = page.locator('[data-field=items] .mtable tbody tr');
  await expect(trs).toHaveCount(3);
  await expect(trs.first().locator('textarea, input').first()).toHaveValue('R1');
  await expect(trs.nth(2).locator('textarea, input').first()).toHaveValue('');
});

test('استيراد صفوف فوق صفوف مكتوبة: لوح تأكيد «استبدل الصفوف»، و«تراجع» يبقيها كما هي', async ({ page }) => {
  const imports = { evidence: { title: 'بطاقة المبادرة', rows: [['نسبة الرضا', '61٪', 'استبيان 2025'], ['الشكاوى', '40 شهريًا', 'مركز الاتصال']] } };
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page, opt, filled, { imports });
  const field = page.locator('.mf').filter({ hasText: 'ما الدليل على أن المشكلة حقيقية؟' });
  const cells = () => field.locator('input, textarea').evaluateAll((xs) => xs.map((x) => x.value).filter(Boolean));
  await expect.poll(cells).toContain('مدة الانتظار');
  const go = field.getByRole('button', { name: /استورد 2 صفًا من «بطاقة المبادرة»/ });
  await go.click();
  const ask = page.getByRole('alertdialog');
  await expect(ask).toContainText('يستبدل الاستيراد الصفوف الحالية بـ 2 صفًا');
  await ask.getByRole('button', { name: 'تراجع' }).click();
  await expect(ask).toHaveCount(0);
  expect(await cells()).toContain('مدة الانتظار');
  await go.click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'استبدل الصفوف' }).click();
  await expect.poll(cells).toContain('نسبة الرضا');
  expect(await cells()).not.toContain('مدة الانتظار');
});

test('الحقل الاختياري الفارغ بلا علامة ✓، ويأخذها حين يُملأ', async ({ page }) => {
  const model = { ...opt, fields: [...opt.fields, { key: 'extra', label: 'هل من ملاحظة تضيفها؟', type: 'text', required: false }] };
  await open(page, model, filled);
  const box = page.locator('.mf').filter({ hasText: 'هل من ملاحظة تضيفها' });
  await expect(box.locator('.mf-n')).toHaveText('4');
  await expect(box).not.toHaveClass(/\bok\b/);
  await box.screenshot({ path: test.info().outputPath('optional-empty.png') });
  await box.locator('input').fill('تُراجع بعد شهر');
  await expect(box.locator('.mf-n')).toHaveText('✓');
});
