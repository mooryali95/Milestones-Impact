// «ساعدني أختار» في «برنامج جديد» وفي معالج الدفعة: أسئلة، ثم توصية بسببها تملأ النموذج، ولا يُحفظ شيء قبل زر الإنشاء
// والخطوة الأخيرة من المعالج تعرض ما يبقى من قائمة الجاهزية نفسها. HELP_SHOTS: مجلد اللقطات إن ضُبط
// الخادم المحلي: http://localhost:4303 (منه تُعرف مجموعته في scripts/ops/e2e-groups.mjs)
import { test, expect } from '@playwright/test';
import { boardScene } from './support/board-scene.js';

const SHOTS = process.env.HELP_SHOTS || '';
const shot = async (page, name) => { if (SHOTS) { await page.waitForTimeout(300); await page.screenshot({ path: `${SHOTS}/${name}-${page.viewportSize().width}.png` }); } };
const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const pick = (box, q, o) => box.getByRole('group', { name: q }).getByRole('radio', { name: o }).check();
test.use({ deviceScaleFactor: 2 });

const v = (id) => [{ id: `v-${id}`, number: 2, label: 'الثانية', created_at: '2026-12-01' }];
const LIST = {
  success: true, team_ready: true, cohorts: [],
  programs: [
    { id: 'pa', name: 'قادة الأثر', is_default: true, requirements: 40, sprints: 5, versions: v('pa') },
    { id: 'pb', name: 'المسار المكثف', requirements: 40, sprints: 3, versions: v('pb') },
  ],
  organizations: [{ id: 'o1', name: 'منظومة', status: 'active', seats: null, seats_used: 0, default_advisor: null, auto_cohort: null }],
};

for (const width of [1440, 390]) {
  test(`برنامج جديد: التوصية بسببها تملأ القالب والعدد ولا تُنشئ شيئًا (${width})`, async ({ page }) => {
    const st = await boardScene(page, { hash: '#/leaders/programs', width });
    if (width < 820) await page.getByRole('button', { name: 'المزيد' }).click();
    await page.getByRole('button', { name: 'برنامج جديد', exact: true }).click();
    const dlg = page.getByTestId('new-program');
    await dlg.locator('#np-name').fill('قادة الأثر');
    const help = dlg.getByTestId('help-choose');
    await help.getByRole('button', { name: 'ساعدني أختار' }).click();
    await pick(help, 'من المشاركون؟', 'مستويات متفاوتة، أو لا أعرف بعد');
    await pick(help, 'كم أسبوعًا عندك للتأهيل؟', 'نحو 6 أسابيع');
    await expect(help.getByRole('button', { name: 'اختر هذا' })).toHaveCount(0);
    await pick(help, 'أي محتوى تريد؟', /المحتوى المعتمد/);
    await expect(help.locator('.hc-pick')).toContainText('«مكثف»: 3 سبرنتات في 6 أسابيع');
    await expect(help.locator('.hc-pick')).toContainText('السقف المعتاد');
    await help.getByRole('button', { name: 'اختر هذا' }).scrollIntoViewIfNeeded();
    await shot(page, 'help-program');
    expect(await noOverflow(page)).toBe(true);
    await expect(help.getByRole('status')).toHaveText('التوصية «مكثف»: 3 سبرنتات في 6 أسابيع');
    // Escape يطوي الأسئلة وحدها ويبقي النافذة وأجوبتها
    await page.keyboard.press('Escape');
    await expect(dlg).toBeVisible();
    await expect(help.getByRole('button', { name: 'ساعدني أختار' })).toHaveAttribute('aria-expanded', 'false');
    await help.getByRole('button', { name: 'ساعدني أختار' }).click();
    // Enter في سؤال لا يرسل النموذج
    await help.getByRole('radio', { name: /المحتوى المعتمد/ }).press('Enter');
    expect(st.calls.some((c) => c.action === 'admin.sprint-create')).toBe(false);
    await help.getByRole('button', { name: 'اختر هذا' }).click();
    await expect(help.getByRole('button', { name: 'ساعدني أختار' })).toBeFocused();
    await expect(help).toContainText('اخترت «مكثف»');
    await expect(dlg.locator('[data-tpl="intensive"]')).toHaveAttribute('aria-checked', 'true');
    await expect(dlg.locator('.sb-step-c b')).toHaveText('3');
    await shot(page, 'help-program-used');
    // من غيّر بيده بعدها لا يُقال له إنه اختار الموصى به
    await dlg.locator('[data-tpl="leader"]').click();
    await expect(help).not.toContainText('اخترت');
    await dlg.locator('[data-tpl="intensive"]').click();
    expect(st.calls.some((c) => c.action === 'admin.sprint-create')).toBe(false);
    await dlg.getByRole('button', { name: 'أنشئ وافتح اللوحة' }).click();
    await expect.poll(() => st.calls.find((c) => c.action === 'admin.sprint-create')).toMatchObject({ name: 'قادة الأثر', template: 'intensive', count: 3 });
  });

  test(`معالج الدفعة: يوصي ببرنامج قائم، ويقول ما يبقى بعد الإنشاء (${width})`, async ({ page }) => {
    const st = await boardScene(page, { hash: '#/leaders/programs', width, extra: { 'admin.programs': LIST } });
    await page.getByRole('button', { name: 'أنشئ دفعة', exact: true }).click();
    const wiz = page.getByRole('dialog', { name: 'دفعة جديدة' });
    // زر الاختيار بجانب نصه في سطره الأول، لا في وسط السطر فوقه
    const org = wiz.locator('.wiz-choice').first();
    const [dot, name] = [await org.getByRole('radio').boundingBox(), await org.locator('b').boundingBox()];
    expect(dot.x).toBeGreaterThanOrEqual(name.x + name.width);
    expect(Math.abs(dot.y + dot.height / 2 - (name.y + name.height / 2))).toBeLessThan(8);
    await wiz.getByRole('combobox', { name: 'الجهة' }).selectOption('o1');
    await wiz.getByRole('button', { name: 'التالي' }).click();
    await expect(wiz.getByRole('combobox', { name: 'البرنامج' })).toHaveValue('pa');
    const help = wiz.getByTestId('help-choose');
    await help.getByRole('button', { name: 'ساعدني أختار' }).click();
    await pick(help, 'من المشاركون؟', /تأسيسي/);
    await pick(help, 'كم أسبوعًا عندك للتأهيل؟', 'نحو 10 أسابيع');
    await expect(help.locator('.hc-pick')).toContainText('«المسار المكثف»: 3 سبرنتات');
    await expect(help.locator('.hc-alt')).toContainText('«قادة الأثر»: 5 سبرنتات');
    await help.getByRole('button', { name: 'اختر هذا' }).scrollIntoViewIfNeeded();
    await shot(page, 'help-cohort');
    expect(await noOverflow(page)).toBe(true);
    await help.getByRole('button', { name: 'اختر هذا' }).click();
    await expect(wiz.getByRole('combobox', { name: 'البرنامج' })).toHaveValue('pb');
    await wiz.getByRole('button', { name: 'التالي' }).click();
    await wiz.getByRole('button', { name: 'التالي' }).click();
    const left = wiz.getByTestId('wiz-left');
    await expect(left.locator('li')).toHaveCount(4);
    await expect(left).toContainText('المستشار والفريق');
    await expect(left).toContainText('شارك رابط تسجيل الجهة');
    await shot(page, 'help-cohort-left');
    expect(st.calls.some((c) => c.action === 'admin.cohort-save')).toBe(false);
  });
}
