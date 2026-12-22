// سرعة القرار في بوابة الخبير (قرار المالك 2026-12-13): اختصارات الحاسوب في لوحة البطاقة وصفحة الوثيقة، وقوالب ملاحظة الإعادة،
// والقرار المؤجَّل عشر ثوانٍ بشريط «تراجع»: التراجع يلغيه قبل أي طلب، وانتهاء العدّ يرسله مرة. الساعة مُحاكاة، والخلفية مُحاكاة.
import { test, expect } from '@playwright/test';

const PORTAL = 'http://localhost:4304/x';
const SHOTS = process.env.SHOTS;
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${page.viewportSize().width}.png` }); };
const ago = (d) => new Date(Date.now() - d * 864e5).toISOString();
const names = ['خالد العتيبي', 'منى الزهراني', 'عبدالرحمن القحطاني'];
const items = names.map((n, i) => ({ id: `g${i}`, participant_id: `p${i}`, status: 'submitted', submitted_at: ago(i + 1), participants: { full_name: n }, learning_models: { key: 'initiative-charter', title_ar: 'بطاقة المبادرة', fields: [] } }));
const dashboard = {
  success: true,
  expert: { full_name: 'د. سارة الحربي', title: 'مستشارة', roles: ['advisor'], bio: 'خبرة', weekly_hours: 4, dimensions: ['impact'], levels: ['beginner'] },
  stats: { hours: 2, participants: 3, attended: 1, upcoming: 0, no_show: 0 }, rating: { count: 0, min: 5 }, criteria: {}, advisor_cohorts: [], requests: [], sessions: [],
  queue: { items: [], by_key: {}, by_type: {}, total: 0, stuck: [], idle: [], per: {}, participants_waiting: 0 },
};
const reviews = { success: true, advisor: true, items, capstones: [], gates_counted: items.length, capstones_counted: 0, read_counted: 0, gates_late_counted: 0, capstones_late_counted: 0 };
const RUBRIC = [{ key: 'c1', title: 'وضوح المشكلة', anchors: ['1', '2', '3', '4'] }];

async function mount(page) {
  const calls = [];
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const json = {
      'xp.dashboard': dashboard,
      'xp.reviews': reviews,
      'xp.participants': { success: true, items: [], cohorts: [] },
      'xp.peer-list': { success: true, advisor: false, cohorts: [], items: [], pending: 0 },
      'xp.sus-state': { success: true, ready: true, due: false, answered: false },
      'xp.capstone-doc': { success: true, doc: { meta: { status: 'submitted', participant: { name: 'سارة الأحمد' }, submitted_at: ago(1) } }, changes: null, rubric: RUBRIC },
      'xp.capstone-review': { success: true, status: 'returned' },
    }[b.action] || { success: true };
    return route.fulfill({ json });
  });
  await page.addInitScript(() => localStorage.setItem('mi_leaders_expert_session', 'x'.repeat(40)));
  return calls;
}
// الطابور بالأقدم أولًا
const order = [...names].reverse();
const sent = (calls, action) => calls.filter((c) => c.action === action).length;

test('لوحة البطاقة في الحاسوب: ? وEsc وJ وK وR، والكتابة لا تُقرأ اختصارًا، وA يعتمد بشريط تراجع يلغيه قبل أي طلب', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.clock.install();
  const calls = await mount(page);
  await page.goto(PORTAL);
  await page.getByTestId('xp-q-review').first().click();
  const panel = page.locator('.xpp-focus');
  await expect(panel.locator('.xpp-focus-head h3')).toContainText(order[0]);
  await expect(panel.getByTestId('xp-q-approve')).toHaveAttribute('aria-keyshortcuts', 'A');
  // ? يفتح قائمة الاختصارات وEsc يغلقها دون أن يغلق اللوحة
  await page.keyboard.press('Shift+Slash');
  await expect(page.getByTestId('xp-keys-dialog')).toBeVisible();
  await shot(page, 'card-keys');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('xp-keys-dialog')).toHaveCount(0);
  await expect(panel).toBeVisible();
  // J التالية وK السابقة
  await page.keyboard.press('j');
  await expect(panel.locator('.xpp-focus-head h3')).toContainText(order[1]);
  await page.keyboard.press('k');
  await expect(panel.locator('.xpp-focus-head h3')).toContainText(order[0]);
  // R إلى الملاحظة، والكتابة فيها لا تعتمد
  await page.keyboard.press('r');
  await expect(panel.getByTestId('xp-q-note')).toBeFocused();
  await page.keyboard.type('a');
  await expect(panel.getByTestId('xp-q-note')).toHaveValue('a');
  await expect(page.getByTestId('undo-toast')).toHaveCount(0);
  // قالب يُدرج في الملاحظة ولا يُرسل
  await panel.getByTestId('xp-q-note').fill('');
  await panel.getByTestId('note-templates').locator('summary').click();
  await panel.getByTestId('note-tpl').first().click();
  await expect(panel.getByTestId('xp-q-note')).toHaveValue(/معايير القبول/);
  await shot(page, 'card-templates');
  await panel.getByRole('radiogroup').getByRole('radio').nth(2).click();
  await page.keyboard.press('a');
  const toast = page.getByTestId('undo-toast');
  await expect(toast).toContainText('تم الاعتماد');
  await expect(toast).toContainText('تراجع (10)');
  // البطاقة التالية مفتوحة فورًا
  await expect(panel.locator('.xpp-focus-head h3')).toContainText(order[1]);
  await shot(page, 'card-undo');
  await page.getByTestId('undo-btn').click();
  await expect(toast).toHaveCount(0);
  await expect(panel.locator('.xpp-focus-head h3')).toContainText(order[0]);
  await expect(panel.getByTestId('xp-q-note')).toHaveValue(/معايير القبول/);
  await page.clock.runFor(12_000);
  await expect.poll(() => sent(calls, 'xp.review')).toBe(0);
  // الاعتماد ثانية ثم انتهاء العدّ: طلب واحد
  await panel.getByTestId('xp-q-approve').click();
  await expect(toast).toBeVisible();
  await page.clock.runFor(10_500);
  await expect.poll(() => sent(calls, 'xp.review')).toBe(1);
  await expect(page.getByText('اعتُمدت البطاقة.')).toBeVisible();
  await page.clock.runFor(12_000);
  await expect.poll(() => sent(calls, 'xp.review')).toBe(1);
  expect(calls.find((c) => c.action === 'xp.review')).toMatchObject({ id: 'g2', status: 'reviewed' });
});

test('الهاتف: لا اختصارات في ورقة البطاقة ولا زرها', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mount(page);
  await page.goto(PORTAL);
  await page.getByTestId('xp-q-review').first().click();
  const sheet = page.locator('.xpp-focus');
  await expect(sheet).toBeVisible();
  await expect(sheet.getByTestId('xp-keys-btn')).toHaveCount(0);
  await expect(sheet.getByTestId('xp-q-approve')).not.toHaveAttribute('aria-keyshortcuts', /.+/);
});

test('صفحة الوثيقة: R يختار الإعادة وينقل إلى ملاحظتها، والقالب يُدرج، والتراجع يلغي القرار قبل إرساله', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.clock.install();
  const calls = await mount(page);
  await page.goto(`${PORTAL}/c/p1`);
  await expect(page.getByTestId('expert-decision')).toBeVisible();
  await page.locator('.xd-title h1').click();
  await page.keyboard.press('r');
  await expect(page.getByTestId('review-note')).toBeFocused();
  await page.getByTestId('note-templates').locator('summary').click();
  await page.getByTestId('note-tpl').nth(1).click();
  await expect(page.getByTestId('review-note')).toHaveValue(/تاريخ البداية بعد تاريخ النهاية/);
  await page.getByRole('button', { name: 'أعدها بملاحظتك' }).click();
  await page.getByTestId('confirm-dialog').getByRole('button', { name: 'أعدها بملاحظتك' }).click();
  const toast = page.getByTestId('undo-toast');
  await expect(toast).toContainText('تمت الإعادة');
  await shot(page, 'doc-undo');
  await page.getByTestId('undo-btn').click();
  await expect(toast).toHaveCount(0);
  await expect(page.getByTestId('review-note')).toBeEnabled();
  await page.clock.runFor(12_000);
  await expect.poll(() => sent(calls, 'xp.capstone-review')).toBe(0);
  await page.getByRole('button', { name: 'أعدها بملاحظتك' }).click();
  await page.getByTestId('confirm-dialog').getByRole('button', { name: 'أعدها بملاحظتك' }).click();
  await expect(toast).toBeVisible();
  await page.clock.runFor(10_500);
  await expect.poll(() => sent(calls, 'xp.capstone-review')).toBe(1);
  await page.clock.runFor(12_000);
  await expect.poll(() => sent(calls, 'xp.capstone-review')).toBe(1);
});
