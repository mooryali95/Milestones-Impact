// القرارات الكبيرة في الطابور نفسه: الوثيقة بجوار القرار، والتظلّم، والتقييم الختامي، والدفعة المعلّقة بلا تراجع، وعدّاد واحد، و«لاحقًا».
// ولا يضيع ما كُتب، ولا يُعتمد ما تغيّر بعد قراءته. الخلفية مُحاكاة
import { test, expect } from '@playwright/test';
import { appeal, BASE, capstone, decisionScene, item, ITEMS, payment } from './support/decision-scene.js';
import { guardDesign } from './support/design-guard.js';

guardDesign(test);
const ALL = Object.values(ITEMS);
const who = (page) => page.locator('.rvw-who');
const bar = (page) => page.locator('.rvw-foot');
const left = (page) => page.getByTestId('review-left').locator('b');
const score = async (page, n = 2) => { for (const g of await page.getByRole('radiogroup').all()) await g.getByRole('radio').nth(n).click(); };
const yes = (page, name) => page.getByRole('alertdialog').getByRole('button', { name }).click();
const scrolls = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('الوثيقة بجوار القرار، وسبب الإعادة السابقة ظاهر ولا يُرسل مرة أخرى، والحسم ينقل إلى التظلّم والعدّاد ينقص', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { sent } = await decisionScene(page, ALL);
  await expect(left(page)).toHaveText('6');
  await expect(page.getByTestId('past-returns')).toContainText('المؤشرات بلا خط أساس');
  await expect(page.frameLocator('.rvw-doc iframe').getByText('ينتظر المستفيد أربعة أيام').first()).toBeAttached();
  await expect(bar(page)).toBeInViewport({ ratio: 1 });
  await score(page);
  await bar(page).getByRole('button', { name: /قيّم واعتمد/ }).click();
  if (await page.getByRole('alertdialog').count()) await page.getByRole('alertdialog').getByRole('button').first().click();
  const now = page.getByTestId('decision-send-now').or(page.getByRole('button', { name: /أرسل(ه|ها)? الآن/ }));
  if (await now.count()) await now.first().click();
  await expect.poll(() => sent.length, { timeout: 15_000 }).toBe(1);
  expect(sent[0]).toMatchObject({ action: 'admin.capstone-review', participant_id: 'p1', decision: 'accept', seen: '2026-12-10T08:00:00Z' });
  expect(JSON.stringify(sent[0])).not.toContain('المؤشرات بلا خط أساس');
  await expect(who(page)).toContainText('عمر علي');
  await expect(left(page)).toHaveText('5');
});

test('التظلّم: المكتوب يبقى بعد إعادة التحميل، ونسخة تغيّرت لا تُعتمد ولا تمحو ما كُتب', async ({ page }) => {
  const s = await decisionScene(page, [ITEMS.appeal, ITEMS.payment], { hash: '#/leaders/review?kind=capstone_appeal', reply: { 'admin.capstone-appeal': { success: false, code: 'stale_seen', message: 'وصلت نسخة أحدث بعد قراءتك، فلم يُحفظ قرارك. اقرأ النسخة الجديدة ثم قرّر' } } });
  const note = page.getByTestId('appeal-note'), send = bar(page).getByTestId('appeal-decide-go');
  await note.fill('راجعنا الأدلة والدرجة تعكسها');
  await page.reload();
  await expect(note).toHaveValue('راجعنا الأدلة والدرجة تعكسها');
  s.reply['admin.capstone'] = () => appeal({ grade_seen: 'g2' });
  await send.click();
  await expect(page.getByText('وصلت نسخة أحدث بعد قراءتك').first()).toBeVisible();
  await expect(page.getByText('ما كتبته كان لنسخة سابقة').first()).toBeVisible();
  await expect(note).toHaveValue('راجعنا الأدلة والدرجة تعكسها');
  s.reply['admin.capstone-appeal'] = { success: true, capstone: { status: 'accepted' } };
  await note.fill('راجعنا الأدلة والدرجة تعكسها تمامًا');
  await send.click();
  await expect.poll(() => s.sent.map((x) => x.seen)).toEqual(['g1', 'g2']);
  await expect(who(page)).toContainText('نورة سالم');
});

test('الدفعة المعلّقة: يُسأل قبلها ولا تراجع بعدها، والمتعذر يبقى في مكانه', async ({ page }) => {
  const s = await decisionScene(page, [ITEMS.payment, ITEMS.final], { hash: '#/leaders/review?kind=payment_held', reply: { 'admin.payment-held': { success: false, message: 'تعذّر الحفظ' } } });
  await expect(page.locator('.rvw-facts')).toContainText('49 دولارًا');
  await bar(page).getByRole('button', { name: 'اقبلها وافتح' }).click();
  await yes(page, 'اقبلها وافتح');
  await expect(bar(page).getByRole('alert')).toContainText('تعذّر الحفظ');
  await expect(who(page)).toContainText('نورة سالم');
  s.reply['admin.payment-held'] = { success: true };
  await bar(page).getByRole('button', { name: 'أغلقها بلا فتح' }).click();
  await page.getByLabel(/سبب القرار/).fill('أُعيد المبلغ من Creem');
  await bar(page).getByRole('button', { name: 'أغلقها', exact: true }).click();
  await yes(page, 'أغلقها');
  await expect(who(page)).toContainText('خالد المطيري');
  await expect(page.getByTestId('undo-btn')).toHaveCount(0);
  await expect(page.getByTestId('review-done')).toContainText('أُغلقت العملية بلا فتح: نورة سالم');
  expect(s.sent.at(-1)).toMatchObject({ action: 'admin.payment-held', id: 'pay3', decision: 'close', note: 'أُعيد المبلغ من Creem', seen: 'h1' });
});

test('التقييم الختامي من الشريط، ومن وقّع قبلك ينتظر غيرك: التالي بلا توقف', async ({ page }) => {
  const s = await decisionScene(page, [ITEMS.final, ITEMS.f360], { hash: '#/leaders/review?kind=final' });
  await expect(page.locator('.fe-score')).toContainText('84');
  await bar(page).getByRole('button', { name: 'اعتمد', exact: true }).click();
  const ok = page.getByRole('alertdialog');
  if (await ok.count()) await ok.getByRole('button').first().click();
  await expect.poll(() => s.sent[0]).toMatchObject({ action: 'admin.final-eval-vote', participant_id: 'p4', vote: 'approve', seen: '2026-12-10T08:00:00Z' });
  await expect(who(page)).toContainText('ريم خالد');
  await expect(left(page)).toHaveText('1');
});

test('«لاحقًا» يؤجل ولا ينقص العدّاد، والنهاية تعيدك إلى ما أجّلته', async ({ page }) => {
  await decisionScene(page, [ITEMS.payment, ITEMS.f360], { hash: '#/leaders/review?kind=payment_held' });
  const skip = bar(page).getByRole('button', { name: 'لاحقًا' });
  await skip.click();
  await expect(who(page)).toContainText('ريم خالد');
  await skip.click();
  await expect(page.getByRole('heading', { name: 'انتهى المرور، وبقي قراران أجّلتهما' })).toBeVisible();
  await expect(left(page)).toHaveText('2');
  await page.getByRole('button', { name: 'ارجع إلى ما أجّلته' }).click();
  await expect(who(page)).toContainText('نورة سالم');
});

test('أعاد صاحبها إرسالها والشاشة مفتوحة: لا قرار حتى تُقرأ النسخة الجديدة', async ({ page }) => {
  const s = await decisionScene(page, [ITEMS.capstone]);
  await expect(bar(page).getByRole('button', { name: /قيّم واعتمد/ })).toBeVisible();
  s.state.items = [{ ...ITEMS.capstone, at: '2026-12-31T08:00:00Z' }];
  s.reply['admin.capstone'] = () => capstone({ past_returns: [] });
  await page.evaluate(() => window.dispatchEvent(new Event('mi:pending')));
  await expect(page.getByText('وصلت نسخة أحدث من هذا البند')).toBeVisible();
  await expect(bar(page).getByRole('button', { name: /قيّم واعتمد/ })).toHaveCount(0);
  await bar(page).getByRole('button', { name: 'اقرأ النسخة الجديدة' }).click();
  await expect(bar(page).getByRole('button', { name: /قيّم واعتمد/ })).toBeVisible();
});

test('حُسم من مكان آخر: يُقال، و«التالي» ذهبي', async ({ page }) => {
  await decisionScene(page, [ITEMS.payment, ITEMS.f360], { hash: '#/leaders/review?kind=payment_held', reply: { 'admin.payment': payment({ status: 'paid' }) } });
  await expect(page.getByText('لم يعد هذا البند ينتظر قرارك')).toBeVisible();
  await bar(page).getByRole('button', { name: 'التالي' }).click();
  await expect(who(page)).toContainText('ريم خالد');
});

test('الهاتف: القرار والوثيقة بمفتاح واحد، والشريط ظاهر، ولا تمرير أفقي', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await decisionScene(page, ALL);
  await expect(bar(page)).toBeInViewport({ ratio: 1 });
  await page.getByRole('radiogroup').first().getByRole('radio').nth(1).click();
  await page.getByRole('button', { name: 'الوثيقة', exact: true }).click();
  await expect(page.locator('.rvw-doc iframe')).toBeVisible();
  await expect(page.locator('.rvw-body')).toBeHidden();
  await expect(bar(page)).toBeInViewport({ ratio: 1 });
  expect(await scrolls(page)).toBe(0);
  await page.getByRole('button', { name: 'القرار', exact: true }).click();
  await expect(page.getByRole('radiogroup').first().getByRole('radio').nth(1)).toBeChecked();
});

test('البحث: من ينتظر قرارنا يُفتح قراره، ومن عنده الخطوة يُرسل له تذكير بعد المعاينة', async ({ page }) => {
  const s = await decisionScene(page, [ITEMS.capstone], { hash: '#/leaders/overview', reply: {
    'admin.participants': { success: true, participants: [{ id: 'p1', full_name: 'سارة الأحمد' }, { id: 'p8', full_name: 'سارة العلي' }] },
    'admin.nudge-preview': { success: true, count: 1, groups: [{ key: 'k', stage: 'التدريب', step: '', sample: 'نص التذكير', people: [{ id: 'p8', name: 'سارة العلي', step: 'ارفع الواجب', days: 12, last: null }] }], skipped: [], platform_only: { muted: [], bounced: [] } } } });
  await expect(page.locator('.home-gold')).toBeVisible();
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox').fill('سارة');
  const list = page.getByRole('listbox');
  await expect(list.getByRole('option', { name: /أرسل تذكيرًا.*ارفع الواجب/ })).toHaveCount(1);
  expect(s.calls.filter((c) => c.action === 'admin.nudge-preview').map((c) => c.participant_ids)).toEqual([['p8']]);
  await list.getByRole('option', { name: /أرسل تذكيرًا/ }).click();
  await expect(page.getByRole('dialog', { name: /تذكير/ })).toContainText('نص التذكير');
  expect(s.calls.some((c) => c.action === 'admin.nudge')).toBe(false);
  await page.getByRole('button', { name: 'إلغاء' }).click();
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox').fill('سارة');
  await list.getByRole('option', { name: /راجع: وثيقة مبادرة/ }).click();
  await expect(page).toHaveURL(new RegExp(`${BASE}#/leaders/review\\?kind=capstone&item=p1`));
});

test('لجنة التحكيم: إغلاقها بسبب من الشريط، ويبقى البند إن بقي ينتظر', async ({ page }) => {
  const j = (id, name, x) => ({ id, name, status: 'assigned', assigned_at: '2026-12-10T08:00:00Z', due_date: '2026-12-20', ...x });
  const s = await decisionScene(page, [item('panel_overdue', 'تحكيم متأخر', 'p9', 'ريم سالم', 'محكّم متأخر', 'capstones', 4), ITEMS.payment], { hash: '#/leaders/review?kind=panel_overdue', reply: {
    'admin.panel-item': { success: true, panel: { enabled: true, state: 'late', cohort_id: 'c1', unassigned: false, pool: [{ id: 'e9', full_name: 'هدى سالم' }], preview: { n: 1, score: 72 }, judges: [j('j1', 'منى فهد', { status: 'submitted', submitted_at: '2026-12-15T08:00:00Z', score: 72 }), j('j2', 'ليلى حسن', { late: true })] } },
    'admin.panel-close': { success: true } } });
  const close = bar(page).getByRole('button', { name: 'أغلق اللجنة' });
  await expect(close).toBeDisabled();
  await page.getByLabel(/سبب الإغلاق أو الدرجة/).fill('انقضت المهلة ووصل تقييم يكفي');
  await close.click();
  s.state.items = [ITEMS.payment];
  await yes(page, 'أغلق اللجنة');
  await expect(who(page)).toContainText('نورة سالم');
  expect(s.calls.find((c) => c.action === 'admin.panel-close')).toMatchObject({ participant_id: 'p9', reason: 'انقضت المهلة ووصل تقييم يكفي' });
});

test('من يقرأ فقط: البند ووثيقته بلا أزرار قرار', async ({ page }) => {
  const s = await decisionScene(page, ALL, { role: 'viewer' });
  await expect(page.locator('.rvw-doc iframe')).toBeVisible();
  await expect(bar(page)).toContainText('عرض فقط');
  await expect(bar(page).getByRole('button')).toHaveText(['لاحقًا']);
  expect(s.sent).toEqual([]);
});
