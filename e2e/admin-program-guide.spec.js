// رحلة الدليل المرجعي كاملة: من «برنامج جديد» إلى نسخة منشورة ودفعة على وشك الإنشاء. ما يقوله الدليل (docs/journey/program-guide)
// من أعداد ونصوص يُتحقق منه هنا، فإن تغيّرت الشاشة سقط الاختبار وأُعيد الدليل. PROGRAM_GUIDE_SHOTS: مجلد لقطاته إن ضُبط
// الخادم المحلي: http://localhost:4303 (منه تُعرف مجموعته في scripts/ops/e2e-groups.mjs)
import { readFileSync, writeFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { boardScene } from './support/board-scene.js';
import { templateAdvice } from '../admin-app/src/journey-advice.js';
import { TRACK_COUNT } from '../supabase/functions/leaders-api/labels.js';

const SHOTS = process.env.PROGRAM_GUIDE_SHOTS || '';
const GUIDE = readFileSync('docs/journey/program-guide/guide.html', 'utf8');
const pick = (box, q, o) => box.getByRole('group', { name: q }).getByRole('radio', { name: o }).check();
test.use({ deviceScaleFactor: 2 });

test('جدول العدد في الدليل هو ما توصي به «ساعدني أختار»', () => {
  for (const who of ['start', 'mixed', 'senior']) for (const weeks of ['6', '10', '12']) {
    const cell = GUIDE.match(new RegExp(`data-advice="${who}-${weeks}">([^<]+)<`))?.[1];
    expect(templateAdvice({ who, weeks }).pick.title, `${who}-${weeks}`).toBe(cell);
  }
});

test('مثال الدليل من الصفر إلى النشر والدفعة', async ({ page }) => {
  test.setTimeout(90_000);
  /** @type {Record<string, any>} */
  const extra = {};
  const boxes = {};
  const says = (text) => expect(GUIDE, `الدليل يقول: ${text}`).toContain(text);
  const st = await boardScene(page, { hash: '#/leaders/programs', width: 1640, extra });
  const shot = async (name, on) => { if (SHOTS) { await page.waitForTimeout(400); await on.screenshot({ path: `${SHOTS}/${name}.png` }); } };

  // 1. أنشئ
  await page.getByRole('button', { name: 'برنامج جديد', exact: true }).click();
  const dlg = page.getByTestId('new-program');
  await dlg.locator('#np-name').fill('قادة المبادرات');
  const help = dlg.getByTestId('help-choose');
  await help.getByRole('button', { name: 'ساعدني أختار' }).click();
  await pick(help, 'من المشاركون؟', 'مستويات متفاوتة، أو لا أعرف بعد');
  await pick(help, 'كم أسبوعًا عندك للتأهيل؟', 'نحو 10 أسابيع');
  await pick(help, 'أي محتوى تريد؟', /المحتوى المعتمد/);
  await expect(help.locator('.hc-pick')).toContainText('«قيادي متكامل»: 5 سبرنتات في 10 أسابيع');
  if (SHOTS) {
    // النافذة كاملة بلا تمرير داخلها، للقطة وحدها
    await page.setViewportSize({ width: 1640, height: 2200 });
    const tall = await page.addStyleTag({ content: '.sb-sheet { max-block-size: none !important; max-height: none !important; }' });
    await shot('help', help);
    await tall.evaluate((x) => x.remove());
    await page.setViewportSize({ width: 1640, height: 900 });
  }
  await help.getByRole('button', { name: 'اختر هذا' }).click();
  await shot('new', dlg);
  await dlg.getByRole('button', { name: 'أنشئ وافتح اللوحة' }).click();

  // 2. اقرأ اللوحة
  const board = page.getByTestId('sprint-board');
  const state = page.getByTestId('sb-state');
  await expect(state).toHaveText('منشور، النسخة 1');
  await expect(page.getByTestId('sb-span')).toContainText('من 6 إلى 10 أسابيع');
  says('من 6 إلى 10 أسابيع');
  if (SHOTS) {
    await expect(page.getByText('أُنشئ البرنامج')).toHaveCount(0, { timeout: 15_000 });
    await shot('board', board);
    const parts = { self: board, set: '.sb-set', view: '.sb-view', iss: '.sb-good', lib: '.sb-lib', col: '.sb-col', top: '.sb-actions', open: '.sg-open' };
    for (const [k, at] of Object.entries(parts)) boxes[k] = await (typeof at === 'string' ? page.locator(at).first() : at).boundingBox();
    writeFileSync(`${SHOTS}/boxes.json`, JSON.stringify(boxes));
  }
  const level = (dim, name) => page.getByRole('group', { name: `مستوى ${dim}` }).getByRole('button', { name }).click();
  const result = page.getByTestId('sb-result');
  await level('المشروعات', 'تأسيسي');
  await expect(result).toHaveText('لهذا المشارك 3 من 5، و3 ساعات');
  says('التأسيسي في الثلاثة يتلقى 3 من 5');
  for (const dim of ['المشروعات', 'الأثر', 'القيادة']) await level(dim, 'احترافي');
  await expect(result).toContainText('لهذا المشارك 5 من 5');
  says('والاحترافي فيها يتلقى 5 من 5');
  says(`والمسارات ${TRACK_COUNT}`);
  await shot('track', page.locator('.sb-view'));
  await page.getByRole('button', { name: 'كل المحتوى' }).click();

  // 3. عدّل واحفظ
  const ask = page.getByLabel('سؤال «الجدوى»');
  await ask.fill('ما المشكلة التي نحلها، ولمن؟');
  await ask.blur();
  const card = page.locator('.sb-col').nth(1).locator('.sb-card', { hasText: 'مصفوفة المسؤوليات' });
  await card.locator('.sb-card-m').click();
  await card.getByRole('button', { name: 'انقل' }).click();
  const move = page.getByTestId('sb-move');
  await shot('move', move);
  await move.getByRole('button', { name: /3\. الضبط/ }).click();
  await expect(page.getByTestId('sb-msg')).toContainText('«مصفوفة المسؤوليات والتفويض» في «الضبط» الآن.');
  await expect(state).toHaveText('تعديلات لم تُحفظ');
  await page.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(state).toHaveText('محفوظ ولم يُنشر');
  for (const s of ['منشور، النسخة 1', 'تعديلات لم تُحفظ', 'محفوظ ولم يُنشر']) says(s);
  await shot('saved', page.locator('.sb-top'));

  // 4. راجع وانشر
  await page.getByRole('button', { name: 'راجع وانشر' }).click();
  const pub = page.getByTestId('sb-publish');
  await expect(pub).toContainText('سبرنتات تغيّرت: الجدوى');
  await expect(pub).toContainText('محتوى انتقل أو تغيّر: مصفوفة المسؤوليات والتفويض');
  await shot('publish', pub);
  await pub.getByRole('button', { name: 'انشر النسخة 2' }).click();
  await expect(pub).toContainText('النسخة 2 جاهزة للدفعات');

  // 5. أنشئ الدفعة
  const id = Object.keys(st.boards).find((k) => !['pa', 'pb'].includes(k));
  extra['admin.programs'] = {
    success: true, team_ready: true, cohorts: [],
    programs: [{ id, name: 'قادة المبادرات', is_default: true, requirements: st.boards[id].requirements.length, sprints: 5, versions: st.versions[id].map(({ data: _d, ...v }) => v) }],
    organizations: [{ id: 'o1', name: 'جهة المثال', status: 'active', seats: null, seats_used: 0, default_advisor: null, auto_cohort: null }],
  };
  await pub.getByRole('button', { name: 'أنشئ دفعة' }).click();
  const wiz = page.getByRole('dialog', { name: 'دفعة جديدة' });
  await wiz.getByRole('combobox', { name: 'الجهة' }).selectOption('o1');
  await wiz.getByRole('button', { name: 'التالي' }).click();
  await wiz.getByRole('button', { name: 'التالي' }).click();
  await wiz.getByLabel('تبدأ').fill('2027-02-07');
  await wiz.getByLabel('تنتهي').fill('2027-06-30');
  await wiz.getByRole('button', { name: 'التالي' }).click();
  await expect(wiz).toContainText('قادة المبادرات · النسخة 2');
  await expect(wiz.getByTestId('wiz-left')).toContainText('المستشار والفريق');
  await page.mouse.move(2, 2);
  await shot('cohort', wiz);
});
