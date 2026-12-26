// لوحة السبرنتات (#/leaders/programs/board/<البرنامج>): الإنشاء والبناء والحفظ والنشر كما يفعلها المدير، على خادم مُحاكى يبني
// رده بمحرك الخادم نفسه من البرنامج الافتراضي (e2e/support/board-scene.js). BOARD_SHOTS: مجلد اللقطات إن ضُبط
// الخادم المحلي: http://localhost:4303 (منه تُعرف مجموعته في scripts/ops/e2e-groups.mjs)
import { test, expect } from '@playwright/test';
import { BASE, boardScene } from './support/board-scene.js';

const SHOTS = process.env.BOARD_SHOTS || '';
const shot = async (page, name, o = {}) => { if (SHOTS) { await page.waitForTimeout(300); await page.screenshot({ path: `${SHOTS}/${name}.png`, ...o }); } };
const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const col = (page, i) => page.locator('.sb-col').nth(i);
const card = (where, text) => where.locator('.sb-card-m', { hasText: text }).first();
const titles = (page) => page.locator('.sb-title textarea').evaluateAll((l) => l.map((x) => x.value));
const last = (st, action) => st.calls.filter((c) => c.action === action).at(-1);
const msg = (page) => page.getByTestId('sb-msg');
const save = (page) => page.getByRole('button', { name: 'حفظ', exact: true });
// سحب بالفأرة على مراحل كما تتحرك اليد
async function dragTo(page, from, to, { x = 0.5, y = 60 } = {}) {
  await from.scrollIntoViewIfNeeded();
  const a = await from.boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 - 12, a.y + a.height / 2 + 4, { steps: 3 });
  const b = await to.boundingBox();
  await page.mouse.move(b.x + b.width * x, Math.max(b.y, 140) + y, { steps: 10 });
}

test('من الاسم إلى برنامج منشور بخمسة سبرنتات في 6 نقرات فأقل', async ({ page }) => {
  const st = await boardScene(page, { hash: '#/leaders/programs' });
  let clicks = 0;
  const click = async (l) => { clicks += 1; await l.click(); };
  await click(page.getByRole('button', { name: 'برنامج جديد', exact: true }));
  const dlg = page.getByTestId('new-program');
  await expect(dlg.getByRole('radio')).toHaveCount(4);
  await expect(dlg.locator('#np-name')).toBeFocused();
  await dlg.locator('#np-name').fill('قادة الأثر');
  await shot(page, 'create-1440');
  await click(dlg.getByRole('button', { name: 'أنشئ وافتح اللوحة' }));
  await expect(page.getByTestId('sprint-board')).toBeVisible();
  await expect(page).toHaveURL(/#\/leaders\/programs\/board%2F|#\/leaders\/programs\/board\//);
  await expect(page.locator('.sb-col')).toHaveCount(5);
  expect(last(st, 'admin.sprint-create')).toMatchObject({ name: 'قادة الأثر', template: 'leader', count: 5 });
  await click(page.getByRole('button', { name: 'راجع وانشر' }));
  await expect(page.getByTestId('sb-publish')).toContainText('البرنامج منشور كما هو (النسخة 1)');
  expect(clicks).toBeLessThanOrEqual(6);
  test.info().annotations.push({ type: 'clicks', description: `الإنشاء حتى النشر: ${clicks}` });
});

test('القوالب بعددها، والفارغ يُملأ من المكتبة، ونسخة برنامج بلا سبرنتات تفتح محرره', async ({ page }) => {
  const st = await boardScene(page, { hash: '#/leaders/programs' });
  await page.getByRole('button', { name: 'برنامج جديد', exact: true }).click();
  const dlg = page.getByTestId('new-program');
  await dlg.getByRole('button', { name: 'أنشئ وافتح اللوحة' }).click();
  await expect(dlg.getByRole('alert')).toHaveText('اكتب اسم البرنامج');
  await dlg.locator('#np-name').fill('تجربة');
  await dlg.locator('[data-tpl="intensive"]').click();
  await expect(dlg.locator('.sb-step-c b')).toHaveText('3');
  await dlg.locator('[data-tpl="blank"]').click();
  await dlg.getByRole('button', { name: 'أكثر' }).click();
  await dlg.getByRole('button', { name: 'أنشئ وافتح اللوحة' }).click();
  await expect(page.locator('.sb-col')).toHaveCount(2);
  expect(last(st, 'admin.sprint-create')).toMatchObject({ template: 'blank', count: 2 });
  // الأبواب كلها بنقرة إلى أماكنها، ثم الفصول
  const put = page.getByTestId('sb-issues').getByRole('button', { name: 'ضعها في أماكنها' });
  await expect(put).toHaveCount(2);
  await put.first().click();
  await expect(put).toHaveCount(1);
  await put.first().click();
  await expect(page.locator('.sb-lib .sb-group h4')).toHaveText(['مكوّن جديد', 'فصول ونماذج', 'أدوات']);
  await page.getByRole('button', { name: '→ البرامج' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'اخرج بلا حفظ' }).click();
  await page.getByRole('button', { name: 'برنامج جديد', exact: true }).click();
  await dlg.locator('#np-name').fill('نسخة');
  await dlg.locator('[data-tpl="copy"]').click();
  await dlg.getByRole('button', { name: 'أنشئ النسخة' }).click();
  await expect(page).toHaveURL(/#\/leaders\/journey\//);
  expect(last(st, 'admin.program-save')).toMatchObject({ name: 'نسخة', from: 'pb' });
});

test('البرامج والرحلة: برنامج السبرنتات يفتح لوحته، وغيره يبقى على محرره', async ({ page }) => {
  await boardScene(page, { hash: '#/leaders/programs' });
  await page.locator('[data-program="pa"]').getByRole('button', { name: /حرّر الرحلة|لوحة السبرنتات/ }).click();
  await expect(page.getByTestId('sprint-board')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'أقسام تطبيق القادة' })).toHaveCount(0);
  await page.getByRole('button', { name: '→ البرامج' }).click();
  await page.locator('[data-program="pb"]').getByRole('button', { name: 'حرّر الرحلة' }).click();
  await expect(page).toHaveURL(/#\/leaders\/journey\/pb/);
  await expect(page.getByRole('link', { name: 'لوحة السبرنتات' })).toHaveCount(0);
  await page.goto(`${BASE}#/leaders/journey/pa`);
  await page.getByRole('link', { name: 'لوحة السبرنتات' }).click();
  await expect(page.getByTestId('sprint-board')).toBeVisible();
});

test('السحب: النقل بين السبرنتات وإلى المكتبة ومنها، والرفض بسببه وحله، والتراجع', async ({ page }) => {
  await boardScene(page, { height: 1500 });
  const doc = card(col(page, 0), 'المبرر والبدائل');
  await dragTo(page, doc, col(page, 1));
  await expect(col(page, 1)).toHaveClass(/hot/);
  await expect(page.locator('.sb-ghost')).toBeVisible();
  await shot(page, 'drag-1440');
  await page.mouse.up();
  await expect(card(col(page, 1), 'المبرر والبدائل')).toBeVisible();
  await expect(msg(page)).toContainText('«المبرر والبدائل» في «البناء» الآن');
  await msg(page).getByRole('button', { name: 'تراجع' }).click();
  await expect(card(col(page, 0), 'المبرر والبدائل')).toBeVisible();
  await expect(page.getByTestId('sb-state')).toHaveText('منشور، النسخة 1');
  // إلى المكتبة ثم منها إلى سبرنت آخر
  await dragTo(page, card(col(page, 1), 'سجل المنافع'), page.locator('.sb-lib'));
  await page.mouse.up();
  await expect(page.locator('.sb-lib')).toContainText('سجل المنافع');
  await expect(page.getByTestId('sb-issues')).toContainText('فصل واحد من وثيقة المبادرة خارج البرنامج');
  await dragTo(page, page.locator('.sb-lib-i', { hasText: 'سجل المنافع' }), col(page, 2));
  await page.mouse.up();
  await expect(card(col(page, 2), 'سجل المنافع')).toBeVisible();
  // اليوم الحي في سبرنت لا يصل الجميع
  await dragTo(page, card(col(page, 0), 'اليوم الحي'), col(page, 4));
  await expect(col(page, 4)).toHaveClass(/bad/);
  await page.mouse.up();
  await expect(msg(page)).toContainText(/لا يصل \d+ مسارًا من 27/);
  await shot(page, 'refuse-1440');
  await msg(page).getByRole('button', { name: 'ضعه في «الضبط»' }).click();
  await expect(col(page, 2).locator('.sb-card-m', { hasText: 'اليوم الحي' })).toHaveCount(2);
  // القبول ثابت، ويعرض الحل
  await dragTo(page, card(col(page, 0), 'بطاقة المبادرة'), page.locator('[data-zone="admission"]'));
  await page.mouse.up();
  await expect(msg(page).getByRole('button', { name: 'ضعه في «الجدوى»' })).toBeVisible();
  // مكوّن جديد من المكتبة بالسحب
  await dragTo(page, page.locator('.sb-lib-i', { hasText: 'رفع ملف' }), col(page, 1));
  await page.mouse.up();
  await expect(card(col(page, 1), 'رفع ملف')).toBeVisible();
});

test('سحب السبرنت نفسه يرتبه، والعنصر داخل قسمه يترتب قبل غيره', async ({ page }) => {
  await boardScene(page, { height: 1500 });
  await dragTo(page, col(page, 0).locator('.sb-move-h'), col(page, 1), { y: 200 });
  await page.mouse.up();
  await expect.poll(() => titles(page)).toEqual(['البناء', 'الجدوى', 'الضبط', 'الصمود', 'الدفاع']);
  const docs = () => col(page, 1).locator('.sb-group', { hasText: 'طبّق' }).locator('.sb-card-t').allInnerTexts();
  const before = await docs();
  const target = card(col(page, 1), before[0]);
  const from = card(col(page, 1), before[2]);
  const a = await from.boundingBox();
  await page.mouse.move(a.x + 40, a.y + 12); await page.mouse.down(); await page.mouse.move(a.x + 40, a.y - 4, { steps: 3 });
  const b = await target.boundingBox();
  await page.mouse.move(b.x + 40, b.y + 10, { steps: 6 }); await page.mouse.up();
  await expect.poll(async () => (await docs())[0]).toBe(before[2]);
});

test('لوحة المفاتيح وحدها: نقل وترتيب وإخراج وتراجع وإعادة، والتركيز يتبع البطاقة', async ({ page }) => {
  await boardScene(page);
  const doc = card(col(page, 0), 'المبرر والبدائل');
  await doc.focus();
  await page.keyboard.press('Alt+ArrowLeft');
  await expect(card(col(page, 1), 'المبرر والبدائل')).toBeFocused();
  await page.keyboard.press('Alt+ArrowRight');
  await expect(card(col(page, 0), 'المبرر والبدائل')).toBeFocused();
  const docs = () => col(page, 0).locator('.sb-group', { hasText: 'طبّق' }).locator('.sb-card-t').allInnerTexts();
  const at = (await docs()).indexOf('المبرر والبدائل');
  await page.keyboard.press('Alt+ArrowUp');
  await expect.poll(async () => (await docs()).indexOf('المبرر والبدائل')).toBe(at - 1);
  await page.keyboard.press('Delete');
  await expect(page.locator('.sb-lib')).toContainText('المبرر والبدائل');
  await page.keyboard.press('Control+z');
  await expect(card(col(page, 0), 'المبرر والبدائل')).toBeVisible();
  await page.keyboard.press('Control+Shift+z');
  await expect(card(col(page, 0), 'المبرر والبدائل')).toHaveCount(0);
  await col(page, 0).locator('.sb-move-h').focus();
  await page.keyboard.press('Alt+ArrowLeft');
  await expect.poll(async () => (await titles(page))[1]).toBe('الجدوى');
  await expect(col(page, 1).locator('.sb-move-h')).toBeFocused();
});

test('العدد 5 ثم 3 ثم 7 ثم 5: لا صف محفوظ يضيع، والوحدة باسم المدير، والحفظ واحد', async ({ page }) => {
  const st = await boardScene(page);
  const ids = (list) => list.flatMap((s) => s.items.map((x) => x.id)).filter(Boolean).sort();
  const before = st.boards.pa.requirements.filter((r) => r.active !== false && r.kind !== 'reading' && st.boards.pa.stages.some((s) => s.key === r.stage_key && s.rules?.sprint)).map((r) => r.id).sort();
  const count = page.getByTestId('sb-count');
  const less = count.getByRole('button', { name: /^أنقص/ }), more = count.getByRole('button', { name: /^زد/ });
  const shown = () => page.locator('.sb-col').evaluateAll((l) => l.map((c) => [c.querySelector('.sb-title textarea').value, ...[...c.querySelectorAll('.sb-card-t')].map((t) => t.textContent)]));
  await expect(page.locator('.sb-col')).toHaveCount(5);
  const at5 = await shown();
  await less.click(); await less.click();
  await expect(page.locator('.sb-col')).toHaveCount(3);
  for (let i = 0; i < 4; i++) await more.click();
  await expect(page.locator('.sb-col')).toHaveCount(7);
  await less.click(); await less.click();
  await expect(page.locator('.sb-col')).toHaveCount(5);
  expect(await shown()).toEqual(at5);   // عاد كل شيء إلى مكانه
  await more.click();
  await page.getByLabel('اسم الوحدة').selectOption('دورة');
  await expect(count).toContainText('عدد الدورات');
  await page.getByLabel('اسم الوحدة').selectOption('…');
  await page.getByRole('dialog').getByRole('textbox').fill('جولة');
  await page.getByRole('button', { name: 'تأكيد', exact: true }).click();
  await expect(count).toContainText('عدد الجولات');
  await save(page).click();
  await expect(page.getByTestId('sb-state')).toHaveText('محفوظ ولم يُنشر');
  const body = last(st, 'admin.sprint-save');
  await expect.poll(() => st.calls.filter((c) => c.action === 'admin.sprint-save').length).toBe(1);
  expect(body.settings).toEqual({ unit: 'جولة', cap: 4.5, min: 3, auto: true });
  expect(body.sprints).toHaveLength(6);
  for (const id of before) expect(ids(body.sprints)).toContain(id);
});

test('الاسم والسؤال والمدة والمتلقون والسقف، وإضافة وتكرار وحذف من القائمة', async ({ page }) => {
  const st = await boardScene(page);
  await page.locator('.sb-title textarea').first().fill('الانطلاق');
  await page.keyboard.press('Enter');
  await page.getByLabel('سؤال «الانطلاق»').fill('من أين نبدأ؟');
  await page.getByLabel('مدة «الانطلاق»').selectOption('21');
  await expect(page.getByLabel('سؤال «الانطلاق»')).toHaveValue('من أين نبدأ؟');
  // المتلقون: القيادة الاحترافية وحدها
  await page.getByRole('button', { name: /^من يتلقى «الدفاع»/ }).click();
  const who = page.getByTestId('sb-who');
  await who.getByRole('radio', { name: /مسارات بعينها/ }).check();
  await who.getByRole('group', { name: 'القيادة', exact: true }).getByRole('button', { name: 'تأسيسي' }).click();
  await shot(page, 'who-1440');
  await who.getByRole('button', { name: 'اعتمد' }).click();
  await expect(page.getByRole('button', { name: 'أعد التوزيع التلقائي على المسارات' })).toBeVisible();
  await page.getByTestId('sb-cap').getByRole('button', { name: /^زد/ }).click();
  const menu = async (name, item) => { await page.getByRole('button', { name: `إجراءات «${name}»` }).click(); await page.getByRole('menuitem', { name: item }).first().click(); };
  await menu('البناء', 'أضف بعده');
  await expect(page.locator('.sb-title textarea').nth(2)).toBeFocused();
  await page.keyboard.insertText('إضافي');
  await page.keyboard.press('Enter');
  await menu('الضبط', /كرّر بنيته/);
  await expect(page.locator('.sb-col')).toHaveCount(7);
  await menu('الصمود', /^احذفه وأفرغه/);
  await expect(page.locator('.sb-col')).toHaveCount(6);
  await expect(page.locator('.sb-lib')).toContainText('سجل المخاطر');
  await msg(page).getByRole('button', { name: 'تراجع' }).click();
  await menu('الصمود', /^احذفه ومحتواه/);
  await expect(card(page.locator('.sb-board'), 'سجل المخاطر')).toBeVisible();
  // الفارغ يمنع الحفظ بسببه، ويُصلح بنقرة
  await save(page).click();
  await expect(msg(page)).toContainText('لا يُحفظ قبل إصلاح');
  expect(last(st, 'admin.sprint-save')).toBeUndefined();
  while (await page.getByTestId('sb-issues').getByRole('button', { name: 'احذفه' }).count()) await page.getByTestId('sb-issues').getByRole('button', { name: 'احذفه' }).first().click();
  await save(page).click();
  await expect(page.getByTestId('sb-state')).toHaveText('محفوظ ولم يُنشر');
  const s = last(st, 'admin.sprint-save');
  expect(s.sprints[0]).toMatchObject({ title_ar: 'الانطلاق', ask: 'من أين نبدأ؟', duration_days: 21 });
  expect(s.settings).toMatchObject({ auto: false, cap: 5 });
});

test('تعديل عنصر بنموذج المتطلبات، وعدد الجلسات من البطاقة، وفيديو يلزمه رابط صحيح', async ({ page }) => {
  const st = await boardScene(page);
  await card(col(page, 0), 'جلسات التوجيه').click();
  await col(page, 0).getByRole('button', { name: 'جلسة أكثر' }).click();
  await expect(card(col(page, 0), 'جلسات التوجيه')).toContainText('3 جلسات');
  await col(page, 0).getByRole('button', { name: 'عدّل' }).click();
  const form = page.getByRole('dialog');
  await expect(form.locator('#f-code, #f-stage_key, #f-kind')).toHaveCount(0);
  await form.locator('#f-title_ar').fill('مرافقة');
  await form.locator('#f-required').uncheck();
  await form.getByRole('button', { name: 'اعتمد' }).click();
  await expect(card(col(page, 0), 'مرافقة')).toContainText('اختياري');
  await page.getByRole('button', { name: 'أضف إلى «البناء»' }).click();
  await page.getByTestId('sb-add').getByRole('button', { name: 'فيديو' }).click();
  await form.locator('#f-cfg_url').fill('abc');
  await form.getByRole('button', { name: 'اعتمد' }).click();
  await expect(form.getByRole('alert')).toContainText('رابط الفيديو');
  await form.locator('#f-cfg_url').fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  await form.getByRole('button', { name: 'اعتمد' }).click();
  await expect(card(col(page, 1), 'فيديو')).toBeVisible();
  await save(page).click();
  await expect(page.getByTestId('sb-state')).toHaveText('محفوظ ولم يُنشر');
  const s = last(st, 'admin.sprint-save');
  expect(s.sprints[0].items.find((x) => x.title_ar === 'مرافقة')).toMatchObject({ kind: 'coaching', required: false, config: { sessions_required: 3 } });
  expect(s.sprints[1].items.find((x) => x.kind === 'video').id).toBe(null);
});

test('مسار بعينه: عدده وساعاته وما ينضم إليه، والبحث يصل إلى الموضوع في اللوحة', async ({ page }) => {
  await boardScene(page);
  await page.getByRole('group', { name: 'مستوى المشروعات' }).getByRole('button', { name: 'تأسيسي' }).click();
  await expect(page.getByTestId('sb-result')).toContainText(/لهذا المشارك\s*3\s*من 5/);
  await expect(page.locator('.sb-col.off')).toHaveCount(2);
  await expect(col(page, 4)).toContainText('خارج رحلة هذا المسار');
  await shot(page, 'track-1440');
  await page.getByRole('group', { name: 'مستوى القيادة' }).getByRole('button', { name: 'احترافي' }).click();
  await page.getByRole('button', { name: 'كل المحتوى' }).click();
  await page.getByLabel('ابحث في المحتوى كله').fill('الشراء');
  await page.locator('.sb-lib-i', { hasText: 'الشراء والتعاقد' }).click();
  await expect(card(page.locator('.sb-cols'), 'الشراء والتعاقد')).toBeFocused();
});

test('الحفظ ثم راجع وانشر: الفرق عن آخر نسخة، ثم نسخة جديدة ودفعة', async ({ page }) => {
  const st = await boardScene(page);
  await card(col(page, 0), 'المبرر والبدائل').click();
  await col(page, 0).getByRole('button', { name: 'انقل', exact: true }).click();
  await page.getByTestId('sb-move').getByRole('button', { name: /البناء/ }).click();
  await page.locator('.sb-title textarea').first().fill('الانطلاق');
  await page.getByRole('button', { name: 'راجع وانشر' }).click();
  const dlg = page.getByTestId('sb-publish');
  await expect(dlg).toContainText('ما تغيّر منذ النسخة 1');
  await expect(dlg.locator('.la-diff').first().locator('li')).toHaveText([/^سبرنتات تغيّرت: الانطلاق/, 'محتوى انتقل أو تغيّر: المبرر والبدائل']);
  await shot(page, 'publish-1440');
  await dlg.getByRole('button', { name: 'انشر النسخة 2' }).click();
  await expect(dlg).toContainText('النسخة 2 جاهزة للدفعات');
  expect(st.versions.pa).toHaveLength(2);
  await dlg.getByRole('button', { name: 'أنشئ دفعة' }).click();
  await expect(page).toHaveURL(/#\/leaders\/programs$/);
});

test('أثر النشر على كل دفعة ظاهر قبل الضغط: من تنتقل ومن تبقى ولماذا، والمغلقة لا تُذكر', async ({ page }) => {
  const st = await boardScene(page, { extra: { 'admin.program-effect': { success: true, number: 2, cohorts: [
    { id: 'c1', name: 'دفعة يناير', starts_on: '2027-01-01', upgrades: true, reason: null }, { id: 'c2', name: 'دفعة أكتوبر', starts_on: '2026-10-01', upgrades: false, reason: 'فيها تقييم ختامي بمعيار النسخة الحالية' }] } } });
  st.boards.pa.cohorts = [{ id: 'c1', name: 'دفعة يناير', status: 'open' }, { id: 'c2', name: 'دفعة أكتوبر', status: 'running' }];
  await page.reload();
  await page.locator('.sb-title textarea').first().fill('الانطلاق');
  await page.getByRole('button', { name: 'راجع وانشر' }).click();
  const fx = page.getByTestId('sb-publish').getByTestId('sb-effect');
  await expect(fx.locator('li')).toHaveText(['دفعة أكتوبرتبقى على نسختهافيها تقييم ختامي بمعيار النسخة الحالية', 'دفعة ينايرتنتقل إلى النسخة الجديدة']);
  await expect.poll(() => st.calls.filter((c) => c.action === 'admin.program-effect').length).toBeGreaterThan(0);
  expect(st.calls.some((c) => c.action === 'admin.program-version')).toBe(false);
  await shot(page, 'publish-effect-1440');
});

test('التعارض يبقي المسودة ويعرض الأحدث، والخروج بلا حفظ يُسأل عنه', async ({ page }) => {
  const st = await boardScene(page, { conflict: true });
  await page.locator('.sb-title textarea').first().fill('الانطلاق');
  await save(page).click();
  await expect(page.getByTestId('sb-conflict')).toContainText('تعديلاتك باقية هنا');
  await expect.poll(async () => (await titles(page))[0]).toBe('الانطلاق');
  // رابط من خارج اللوحة: يُسأل، و«إلغاء» يبقى في مكانه بعنوانه
  await page.evaluate(() => { window.location.hash = '#/leaders/orgs'; });
  await page.getByRole('alertdialog').getByRole('button', { name: 'إلغاء' }).click();
  await expect(page).toHaveURL(/board/);
  await expect.poll(async () => (await titles(page))[0]).toBe('الانطلاق');
  // «اعتمد نسختي فوقها» يسأل أولًا، والإلغاء يبقي المسودة
  await page.getByTestId('sb-conflict').getByRole('button', { name: 'اعتمد نسختي فوقها' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('تُعتمد نسختك مكانها');
  await page.getByRole('alertdialog').getByRole('button', { name: 'إلغاء' }).click();
  st.conflict = false;
  await page.getByTestId('sb-conflict').getByRole('button', { name: 'حمّل الأحدث' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'حمّل الأحدث' }).click();
  await expect.poll(async () => (await titles(page))[0]).toBe('الجدوى');
});

test('قبل ترحيل القاعدة تُفتح للعرض وحده', async ({ page }) => {
  await boardScene(page, { ready: false });
  await expect(page.getByRole('note')).toContainText('الحفظ يعمل بعد تطبيق ترحيل القاعدة');
  await expect(page.locator('.sb-title textarea')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'راجع وانشر' })).toHaveCount(0);
});

for (const dark of [false, true]) {
  test(`الهاتف 390 ${dark ? 'داكن' : 'فاتح'}: نقل من نافذة، بلا سحب ولا تجاوز، والأهداف 44`, async ({ page }) => {
    await boardScene(page, { width: 390, dark });
    await expect(page.getByTestId('sprint-board')).toBeVisible();
    expect(await noOverflow(page)).toBe(true);
    await shot(page, `board-390-${dark ? 'dark' : 'light'}`, { fullPage: true });
    const small = () => page.evaluate(() => [...document.querySelectorAll('.sb button, .sb select, .sb input, .sb textarea, .sb summary, .sb-sheet button, .sb-sheet input')]
      .filter((e) => e.offsetParent && !e.closest('.sb-cols')?.matches(':not(*)')).map((e) => [e.getAttribute('aria-label') || e.textContent.slice(0, 30), e.getBoundingClientRect()])
      .filter(([, r]) => r.width > 0 && (r.height < 43.5 || r.width < 43.5)).map(([t, r]) => `${t} ${Math.round(r.width)}x${Math.round(r.height)}`));
    expect(await small()).toEqual([]);
    await page.locator('.sb-view summary').click();
    expect(await small()).toEqual([]);
    expect(await noOverflow(page)).toBe(true);
    await card(col(page, 0), 'المبرر والبدائل').click();
    await col(page, 0).getByRole('button', { name: 'انقل', exact: true }).click();
    const sheet = page.getByTestId('sb-move');
    await expect(sheet).toContainText('هنا الآن');
    expect(await small()).toEqual([]);
    await shot(page, `move-390-${dark ? 'dark' : 'light'}`);
    await sheet.getByRole('button', { name: /البناء/ }).click();
    await expect(card(col(page, 1), 'المبرر والبدائل')).toHaveCount(1);
    await shot(page, `moved-390-${dark ? 'dark' : 'light'}`);
    await page.getByRole('button', { name: 'أضف إلى «البناء»' }).click();
    expect(await small()).toEqual([]);
    await shot(page, `add-390-${dark ? 'dark' : 'light'}`);
    await page.getByTestId('sb-add').getByRole('button', { name: 'رفع ملف' }).click();
    await page.getByRole('button', { name: 'تم', exact: true }).click();
    await expect(card(col(page, 1), 'رفع ملف')).toHaveCount(1);
    expect(await noOverflow(page)).toBe(true);
  });
}

// مشارك واحد: «أضف» و«أنقص» في «التحكم في رحلته» (ملفه، تبويب الرحلة)
for (const width of [1440, 390]) {
  test(`سبرنتات مشارك واحد من ملفه (${width})`, async ({ page }) => {
    const st = (n, t) => ({ key: `sp-t-${n}`, title_ar: t, phase: 'qualification', status: n === 1 ? 'active' : 'locked', done: 0, total: 1, items: [], sprint: { n, of: 3, unit: 'سبرنت' } });
    const extra = {
      'admin.participant': { success: true, participant: { id: 'p1', full_name: 'سارة الأحمد', email: 's@x.com', status: 'enrolled', placements: [], created_at: '2026-10-01' }, program: { id: 'pa', name: 'برنامج القادة' },
        progress: 10, history: [], points: { total: 0, rank: { title: 'مستكشف' } }, book: [], models: [], profile: null, assessments: [], journey: [st(1, 'الجدوى'), st(2, 'البناء'), st(3, 'الضبط')],
        milestones: [], milestone_summary: { total: 0, done: 0, late: 0, max_late: 0 }, flags: [], observations: [], sessions: [], timeline: [], feedback360: [], attendance: [] },
      'admin.journey-controls': { success: true, advisors: [], card: null, judges: [], dues: [], sprints: ['الجدوى', 'البناء', 'الضبط', 'الصمود', 'الدفاع'].map((t, i) => ({ key: `sp-t-${i + 1}`, title_ar: t })) },
      'admin.final-eval': { success: false, message: 'لا تقييم' }, 'admin.stage-override': { success: true },
    };
    await page.addInitScript(() => sessionStorage.setItem('mi_admin_pf_tab', 'journey'));
    const s = await boardScene(page, { width, hash: '#/leaders/participants/p1', extra });
    const box = page.getByTestId('jc-sprints');
    await expect(box).toContainText('السبرنتات في رحلته: 3 من 5');
    await expect(box.getByTestId('jc-sprint-out')).toHaveCount(2);
    await box.getByRole('button', { name: 'أضف «الصمود» إلى رحلته' }).click();
    const f = box.getByTestId('jc-sprint-on-form');
    await expect(f.getByRole('button').first()).toBeDisabled();
    await f.locator('textarea').fill('مبادرته تحتاج خطة موارد');
    expect(await noOverflow(page)).toBe(true);
    if (SHOTS) await page.getByTestId('journey-controls').screenshot({ path: `${SHOTS}/person-${width}.png` });
    await f.getByRole('button').first().click();
    await expect.poll(() => last(s, 'admin.stage-override')).toMatchObject({ participant_id: 'p1', stage_key: 'sp-t-4', stage_action: 'include', note: 'مبادرته تحتاج خطة موارد' });
  });
}

test('ما كشفته التجربة على خادم حقيقي: الوحدة بعد الحفظ، والرجوع عن العدد، وتسمية الجديد، والإضافة تُرى', async ({ page }) => {
  const st = await boardScene(page);
  const count = page.getByTestId('sb-count'), state = page.getByTestId('sb-state'), msg = page.getByTestId('sb-msg');
  // العدد ثم الرجوع إليه: لا شيء يُحفظ
  await count.getByRole('button', { name: /^أنقص/ }).click();
  await expect(state).toHaveText('تعديلات لم تُحفظ');
  await count.getByRole('button', { name: /^زد/ }).click();
  await expect(state).toHaveText('منشور، النسخة 1');
  // السبرنت الجديد بلا اسم: زر في الرسالة يضع المؤشر في اسمه
  await count.getByRole('button', { name: /^زد/ }).click();
  await msg.getByRole('button', { name: /^سمِّ/ }).click();
  await expect(page.locator('.sb-title textarea:focus')).toHaveValue(/^سبرنت \d$/);
  await page.keyboard.type('التصميم');
  await page.keyboard.press('Enter');
  await expect(page.locator('.sb-title textarea').nth(1)).toHaveValue('التصميم');
  // الوحدة تبقى في اللوحة بعد الحفظ وفي الحفظ الذي يليه
  await page.getByLabel('اسم الوحدة').selectOption('محطة');
  await save(page).click();
  await expect(state).toHaveText('محفوظ ولم يُنشر');
  await expect(page.getByLabel('اسم الوحدة')).toHaveValue('محطة');
  await page.getByRole('button', { name: 'أضف إلى «الجدوى»' }).click();
  await page.getByTestId('sb-add').getByRole('button', { name: 'تأكيد إنجاز' }).click();
  await expect(page.getByTestId('sb-add').getByRole('status')).toHaveText('أُضيف: تأكيد إنجاز');
  await page.getByTestId('sb-add').getByRole('button', { name: 'تم', exact: true }).click();
  await save(page).click();
  await expect.poll(() => st.calls.filter((c) => c.action === 'admin.sprint-save').length).toBe(2);
  expect(last(st, 'admin.sprint-save').settings.unit).toBe('محطة');
});

test('ثلاث حالات للوحة، والمدة كلها بجوار العدد، والمعلم تحت عنوانه، والترتيب اليدوي لا يضيع بلا سؤال', async ({ page }) => {
  const st = await boardScene(page, { height: 1100, board: { milestones: [{ id: 'm1', stage_key: 'sp-t-1', title_ar: 'قرار الجدوى' }], pulse: { 'sp-t-1': { useful: { n: 10, share: 'most' }, hours: { n: 10, mid: 2 } } } } });
  const state = page.getByTestId('sb-state');
  await expect(state).toHaveText('منشور، النسخة 1');
  await expect(page.getByTestId('sb-span')).toHaveText(/المدة كلهامن \d+ إلى \d+ أسابيع/);
  await expect(col(page, 0)).toContainText('مَعلمه: قرار الجدوى');
  // رأي من أتموه مجمَّعًا بجوار التقدير، ولا شيء لسبرنت لم يبلغ خمسة
  await expect(page.getByTestId('sb-pulse')).toHaveText(['أغلبهم سيستعملون ما عملوه أو بعضه، والوقت الفعلي غالبًا من 2 إلى 4 ساعات (10 مشاركين فأكثر)']);
  await shot(page, 'states-1440');
  await dragTo(page, card(col(page, 0), 'المبرر والبدائل'), col(page, 1));
  await page.mouse.up();
  await expect(state).toHaveText('تعديلات لم تُحفظ');
  // ورأي السابقين لا يبقى على محتوى تبدّل
  await expect(page.getByTestId('sb-pulse')).toHaveCount(0);
  // الترتيب اليدوي: سؤال واحد، والرفض لا يغير شيئًا
  const less = page.getByTestId('sb-count').getByRole('button', { name: /^أنقص/ });
  await less.click();
  await expect(page.getByRole('alertdialog')).toContainText('رتّبت محتوى السبرنتات بيدك');
  await page.getByRole('alertdialog').getByRole('button', { name: 'إلغاء' }).click();
  await expect(page.locator('.sb-col')).toHaveCount(5);
  await expect(card(col(page, 1), 'المبرر والبدائل')).toBeVisible();
  await save(page).click();
  await expect(state).toHaveText('محفوظ ولم يُنشر');
  await page.getByRole('button', { name: 'راجع وانشر' }).click();
  await page.getByTestId('sb-publish').getByRole('button', { name: /^انشر النسخة/ }).click();
  await page.getByTestId('sb-publish').getByRole('button', { name: 'تم', exact: true }).click();
  await expect(state).toHaveText(/^منشور، النسخة \d+$/);
  await less.click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'وزّع من جديد' }).click();
  await expect(page.locator('.sb-col')).toHaveCount(4);
  await less.click();
  await expect(page.locator('.sb-col')).toHaveCount(3);
  await expect.poll(() => st.calls.filter((c) => c.action === 'admin.sprint-save').length).toBe(1);
});
