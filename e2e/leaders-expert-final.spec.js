// بوابة الخبير، البنود الأخيرة (اعتمدها المالك 2026-12-13): رابط قرار البطاقة /x/g/<التسليم> يفتح لوحة قرارها بعد الدخول وحالاته
// (قُرّرت، ليست لك، الهاتف بورقته)، و«أعدتُها وتنتظر المشارك» في الصندوق خارج أعداده، وملاحظة الإعادة السابقة بجانب البطاقة،
// وتعريف الأرقام بجانبها، وتسمية من تجاوز موعد معلم. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';

const BASE = 'http://localhost:4304';
// لقطات المراجعة بكثافة الشاشة الحادة
test.use({ deviceScaleFactor: 2 });
const SHOTS = process.env.SHOTS;
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${page.viewportSize().width}.png`, fullPage: false }); };
const ago = (d) => new Date(Date.now() - d * 864e5).toISOString();
const FIELDS = [{ key: 'goal', label: 'الهدف' }];
const card = { id: 'g1', participant_id: 'p1', status: 'submitted', submitted_at: ago(2), participants: { full_name: 'خالد العتيبي', organization_name: 'جهة', is_test: false },
  learning_models: { key: 'initiative-charter', title_ar: 'بطاقة المبادرة' }, answers: { goal: 'رفع رضا المستفيدين' }, fields: FIELDS,
  prev: { note: 'وضّح المؤشر وقيمته الحالية', at: ago(5), mine: true } };
const dashboard = {
  success: true,
  expert: { full_name: 'د. سارة الحربي', title: 'مستشارة', roles: ['advisor'], bio: 'خبرة', weekly_hours: 4, dimensions: ['impact'], levels: ['beginner'] },
  stats: { hours: 2, participants: 3, attended: 1, upcoming: 0, no_show: 0 }, rating: { count: 0, min: 5 }, criteria: {}, advisor_cohorts: [], requests: [], sessions: [],
  queue: { items: [], by_key: {}, by_type: {}, total: 0, idle: [], per: {}, participants_waiting: 0,
    stuck: [{ participant_id: 'p7', name: 'منى الزهراني', days: 4, title: 'المعلم الأول' }, { participant_id: 'p8', name: 'فهد الشمري', days: 9, title: 'المعلم الثاني' }] },
};
const listItem = { id: 'g1', participant_id: 'p1', status: 'submitted', submitted_at: ago(2), participants: { full_name: 'خالد العتيبي' }, learning_models: { key: 'initiative-charter', title_ar: 'بطاقة المبادرة' } };
const reviews = { success: true, advisor: true, items: [listItem], capstones: [], gates_counted: 1, capstones_counted: 0, read_counted: 0, gates_late_counted: 0, capstones_late_counted: 0 };
const returned = { success: true, total: 2, items: [
  { kind: 'doc', id: 'p3', participant_id: 'p3', name: 'عبدالرحمن القحطاني', at: ago(6), note: 'الأثر غير مقيس بعد' },
  { kind: 'card', id: 's4', participant_id: 'p4', name: 'نورة السبيعي', at: ago(3), note: 'أعد صياغة الهدف' },
] };

async function mount(page, { cardState = { success: true, state: 'open', item: card }, session = true } = {}) {
  const calls = [];
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const json = {
      'xp.dashboard': dashboard,
      'xp.reviews': reviews,
      'xp.card': cardState,
      'xp.review-item': { success: true, item: { id: 'g1', answers: card.answers, fields: FIELDS, prev: card.prev } },
      'xp.review': { success: true },
      'xp.returned-mine': returned,
      'xp.auth-start': { success: true },
      'xp.auth-verify': { success: true, token: 'x'.repeat(40) },
      'xp.participants': { success: true, items: [], cohorts: [] },
      'xp.peer-list': { success: true, advisor: false, cohorts: [], items: [], pending: 0 },
      'xp.sus-state': { success: true, ready: true, due: false, answered: false },
    }[b.action] || { success: true };
    return route.fulfill({ json });
  });
  if (session) await page.addInitScript(() => localStorage.setItem('mi_leaders_expert_session', 'x'.repeat(40)));
  return calls;
}

test('رابط البطاقة قبل الدخول: يبقى الهدف عبر الدخول، ثم لوحة قرارها بملاحظة الإعادة السابقة، والاعتماد يقول «اعتُمدت»', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const calls = await mount(page, { session: false });
  await page.goto(`${BASE}/x/g/g1`);
  await page.getByLabel('البريد الإلكتروني').fill('sara@example.test');
  await page.getByRole('button', { name: 'أرسل الرمز' }).click();
  await page.getByLabel('رمز التحقق').fill('123456');
  await page.getByRole('button', { name: 'دخول' }).click();
  const panel = page.locator('.xpp-focus');
  await expect(panel.locator('.xpp-focus-head h3')).toContainText('خالد العتيبي');
  await expect(page).toHaveURL(/\/x\/g\/g1$/);
  await expect(panel.getByTestId('xp-prev-note')).toContainText('وضّح المؤشر وقيمته الحالية');
  await expect(panel.getByTestId('xp-prev-note')).toContainText('ملاحظتك عند الإعادة');
  await expect.poll(() => calls.filter((c) => c.action === 'xp.card' && c.id === 'g1').length).toBeGreaterThan(0);
  await shot(page, 'card-link');
  await panel.getByRole('radiogroup').getByRole('radio').nth(2).click();
  await panel.getByTestId('xp-q-approve').click();
  // نافذة التراجع نفسها: التراجع يعيد البطاقة بتقديرها ولا يُرسل شيئًا
  await page.getByTestId('undo-btn').click();
  await expect(panel.getByRole('radio', { checked: true })).toHaveCount(1);
  await expect.poll(() => calls.filter((c) => c.action === 'xp.review').length).toBe(0);
  await panel.getByTestId('xp-q-approve').click();
  await page.getByTestId('undo-now').click();
  await expect(page.getByTestId('xp-card-state')).toHaveAttribute('data-state', 'decided');
  await expect(page.getByTestId('xp-card-state')).toContainText('اعتُمدت البطاقة.');
  await expect.poll(() => calls.filter((c) => c.action === 'xp.review' && c.id === 'g1' && c.status === 'reviewed').length).toBe(1);
  await page.getByRole('button', { name: 'إلى صندوقك' }).click();
  await expect(page).toHaveURL(/\/x$/);
  await expect(page.getByTestId('xp-inbox')).toBeVisible();
});

test('رابط بطاقة قُرّرت أو ليست له: حالة واضحة ومخرج، بلا لوحة قرار', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await mount(page, { cardState: { success: true, state: 'decided', status: 'returned', at: ago(1), participant_id: 'p1' } });
  await page.goto(`${BASE}/x/g/g1`);
  const st = page.getByTestId('xp-card-state');
  await expect(st).toHaveAttribute('data-state', 'decided');
  await expect(st).toContainText('قُرّرت هذه البطاقة');
  await expect(st.getByRole('button', { name: 'افتح ملف المشارك' })).toBeVisible();
  await expect(page.locator('.xpp-focus')).toHaveCount(0);
  await shot(page, 'card-decided');
  await page.unroute(/functions\/v1\/leaders-api/);
  await mount(page, { cardState: { success: true, state: 'forbidden' } });
  await page.goto(`${BASE}/x/g/g2`);
  await expect(page.getByTestId('xp-card-state')).toHaveAttribute('data-state', 'forbidden');
  await expect(page.getByTestId('xp-card-state')).toContainText('هذه البطاقة ليست لك');
});

test('رابط البطاقة على الهاتف: ورقة القرار نافذةً', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mount(page);
  await page.goto(`${BASE}/x/g/g1`);
  const panel = page.locator('.xpp-focus');
  await expect(panel).toHaveAttribute('role', 'dialog');
  await expect(panel.locator('.xpp-focus-head h3')).toContainText('خالد العتيبي');
  await shot(page, 'card-link-phone');
});

test('الصندوق: «أعدتُها وتنتظر المشارك» خارج العدد، وتعريف الأرقام، وملاحظة الإعادة في لوحة البطاقة، وتسمية من تجاوز موعد معلم', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await mount(page);
  await page.goto(`${BASE}/x`);
  await expect(page.getByTestId('xp-inbox-total')).toHaveText('1');
  const ret = page.getByTestId('xp-returned');
  await expect(ret).toContainText('أعدتُها وتنتظر المشارك');
  await ret.locator('summary').click();
  await expect(ret.getByTestId('xp-returned-row')).toHaveCount(2);
  await expect(ret).toContainText('الأثر غير مقيس بعد');
  // العدد لم يتغير بما أُعيد
  await expect(page.getByTestId('xp-inbox-total')).toHaveText('1');
  // التعريف في «ما معنى الأرقام؟» المطوي وحده، لا سطر مكرر تحت «صندوقك» (تقييم التجربة 2026-12-14)
  await expect(page.getByTestId('xp-inbox-def')).toHaveCount(0);
  await expect(page.getByTestId('xp-defs')).toContainText('ما يحبس مشاركًا');
  await page.getByTestId('xp-defs').locator('summary').click();
  await expect(page.getByTestId('xp-defs')).toContainText('احتُسبت لأصحابها');
  await shot(page, 'inbox-defs-returned');
  await page.getByTestId('xp-q-review').first().click();
  await expect(page.locator('.xpp-focus').getByTestId('xp-prev-note')).toContainText('وضّح المؤشر');
  await page.locator('.xpp-focus').getByRole('button', { name: 'أغلق', exact: true }).click();
  await page.getByTestId('xs-tab-people').click();
  await expect(page.getByTestId('triage-late')).toContainText('مشاركان تجاوزا موعد مَعلم في مسارهما');
  await page.getByTestId('triage-late').scrollIntoViewIfNeeded();
  await shot(page, 'late-people');
});
