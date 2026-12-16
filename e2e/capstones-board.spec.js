// تصور صفحة المبادرات، المرحلة 4: «مراحل المبادرات» تضع المرحلة في الرابط، والتجميع يصل الخادم ويرسم رؤوس المجموعات،
// و«ينتظر» بطرفه ومهلته (أحمر حين يتجاوزها)، و«قرره» باسم المستشار. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';

const ADMIN = 'http://localhost:4303/';
const STAGES = { not_started: 1, card: 0, chapters: 0, submitted: 2, returned: 1, accepted: 0, sponsor: 0, approved: 0 };
const rows = [
  { participant_id: 'p1', full_name: 'سارة', organization: 'جهة أ', org_id: 'o1', status: 'submitted', initiative_stage: 'submitted', initiative: 'مبادرة سارة', submitted_at: '2026-11-20', waited_days: 9, waiting: { party: 'reviewer', days: 9, limit: 7, over: true }, group_key: 'o1' },
  { participant_id: 'p2', full_name: 'خالد', organization: 'جهة أ', org_id: 'o1', status: 'submitted', initiative_stage: 'submitted', initiative: 'مبادرة خالد', submitted_at: '2026-11-27', waited_days: 3, waiting: { party: 'reviewer', days: 3, limit: 7, over: false }, group_key: 'o1' },
  { participant_id: 'p3', full_name: 'منى', organization: 'جهة ب', org_id: 'o2', status: 'returned', initiative_stage: 'returned', initiative: 'مبادرة منى', submitted_at: '2026-11-10', reviewed_at: '2026-11-25', waited_days: 5, waiting: { party: 'participant', days: 5, limit: 14, over: false }, decided: true, decided_by: 'advisor', decider_name: 'منى القحطاني', group_key: 'o2' },
];
const reply = (b) => ({
  success: true, total: 3, page: 1, per: 50, pages: 1, counts: { stages: STAGES, flags: { no_reviewer: 0, sponsor_expired: 0, over_sla: 1 } },
  facets: { orgs: [], cohorts: [], reviewers: [] }, rows: b.group ? rows : rows.map(({ group_key, ...x }) => x), // eslint-disable-line no-unused-vars
  ...(b.group ? { group: b.group, groups: [{ key: 'o1', label: 'جهة أ', count: 2 }, { key: 'o2', label: 'جهة ب', count: 1 }] } : {}),
});

async function setup(page, hash) {
  const calls = [];
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    await route.fulfill({ json: b.action === 'admin.capstones' ? reply(b) : { success: true } });
  });
  await page.goto(ADMIN);
  await page.evaluate((h) => {
    sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() }));
    window.location.hash = h;
  }, hash);
  await page.reload();
  return calls;
}
const lists = (calls) => calls.filter((c) => c.action === 'admin.capstones');

test('«مراحل المبادرات»: عدّ كل مرحلة، والنقر يضع المرحلة في الرابط ويصل الخادم', async ({ page }) => {
  const calls = await setup(page, '#/leaders/capstones?view=all');
  const board = page.getByTestId('stage-board');
  await expect(board.getByRole('heading', { name: 'مراحل المبادرات' })).toBeVisible();
  await expect(board.locator('[data-stage="submitted"]')).toContainText('2');
  await board.locator('[data-stage="returned"]').click();
  await expect.poll(() => page.evaluate(() => window.location.hash)).toContain('view=returned');
  await expect.poll(() => lists(calls).at(-1)?.stage).toBe('returned');
  await expect(board.locator('[data-stage="returned"]')).toHaveAttribute('aria-pressed', 'true');
});

test('التجميع يصل الخادم ويرسم رأس كل مجموعة بعدّها', async ({ page }) => {
  const calls = await setup(page, '#/leaders/capstones?view=all');
  await expect(page.locator('tr[data-row="p1"]')).toBeVisible();
  await page.getByTestId('cap-group').selectOption('org');
  await expect.poll(() => lists(calls).at(-1)?.group).toBe('org');
  await expect(page.locator('tr.cps-group-row')).toHaveCount(2);
  await expect(page.locator('tr.cps-group-row[data-group="o1"]')).toContainText('جهة أ (مبادرتان)');
  await expect.poll(() => page.evaluate(() => window.location.hash)).toContain('group=org');
});

test('«الخطوة التالية» بطرفه وأحمر حين يتجاوز المهلة، و«آخر قرار» باسم المستشار، وعلم «تجاوز المهلة»', async ({ page }) => {
  await setup(page, '#/leaders/capstones?view=all');
  const over = page.locator('tr[data-row="p1"] [data-testid="cap-waiting"]');
  await expect(over).toHaveText('عند المراجع منذ 9 أيام (تجاوز المهلة)');
  await expect(over).toHaveAttribute('data-over', '1');
  await expect(over).toHaveClass(/cps-over/);
  await expect(page.locator('tr[data-row="p2"] [data-testid="cap-waiting"]')).not.toHaveAttribute('data-over', '1');
  await expect(page.locator('tr[data-row="p3"] [data-testid="cap-waiting"]')).toHaveText('عند المشارك منذ 5 أيام');
  await expect(page.locator('th', { hasText: 'آخر قرار' })).toBeVisible();
  await expect(page.locator('tr[data-row="p3"] td[data-col="decided"]')).toHaveText(/^المستشار: منى القحطاني · /);
  // التنبيهات صف منفصل عن المراحل (توحيد الفلاتر)
  await expect(page.getByTestId('cap-flags').locator('.cps-flag', { hasText: 'تجاوز المهلة' })).toBeVisible();
});

// تصور البطاقة والوثيقة، المرحلة 3: تفصيل «البطاقة» أزرار تصفّي بالمرحلة وحالة البطاقة، والعرض الجاهز في الشريط
test('تفصيل «البطاقة» قابل للنقر: الحالة في الرابط وتصل الخادم، و«بطاقة معتمدة ولم تُقدَّم الوثيقة» في الشريط', async ({ page }) => {
  const calls = [];
  const counts = { stages: { ...STAGES, card: 3 }, flags: { no_reviewer: 0, sponsor_expired: 0, over_sla: 1, card_ready: 2 }, cards: { draft: 1, waiting: 0, returned: 0, approved: 2 } };
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    await route.fulfill({ json: b.action === 'admin.capstones' ? { ...reply(b), counts } : { success: true } });
  });
  await page.goto(ADMIN);
  await page.evaluate(() => {
    sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() }));
    window.location.hash = '#/leaders/capstones?view=all';
  });
  await page.reload();
  const group = page.getByTestId('stage-board').getByRole('group');
  await expect(group.locator('button')).toHaveCount(2);
  await group.locator('[data-card="approved"]').click();
  await expect.poll(() => page.evaluate(() => window.location.hash)).toContain('card=approved');
  await expect.poll(() => lists(calls).at(-1)).toMatchObject({ stage: 'card', card: 'approved' });
  await expect(group.locator('[data-card="approved"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('cap-flags').locator('.cps-flag', { hasText: 'بطاقة معتمدة ولم تُقدَّم الوثيقة' })).toBeVisible();
  // حالة البطاقة باسم مجالها، ورقاقة مفعّلة تلخصها مع زر إزالة
  await expect(group.locator('[data-card="approved"]')).toContainText('البطاقة: معتمدة');
  await expect(page.locator('.flt-chip', { hasText: 'البطاقة: معتمدة' })).toBeVisible();
  // تغيير المرحلة يرفع حالة البطاقة
  await page.getByTestId('stage-board').locator('[data-stage="chapters"]').click();
  await expect.poll(() => lists(calls).at(-1)?.stage).toBe('chapters');
  expect(lists(calls).at(-1).card).toBeUndefined();
});
