// تصور صفحة المبادرات، المرحلة 5 (قرار المالك 4): التحديد و«{n} محددة»، و«اعتمد المحددة» بمعاينة ثم تأكيد يسمّي من سيُعتمد ومن يُستثنى،
// ثم تنفيذ بدفعات حتى تنتهي، وقائمة ما تعذّر و«أعد المحاولة للفاشلة»، و«تحديد كل نتائج الفلتر» يرسل الفلاتر. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';

const ADMIN = 'http://localhost:4303/';
const STAGES = { not_started: 0, card: 0, chapters: 0, submitted: 0, returned: 0, accepted: 80, sponsor: 0, approved: 0 };
const rows = ['p1', 'p2', 'p3'].map((id, i) => ({ participant_id: id, full_name: ['سارة', 'خالد', 'منى'][i], organization: 'جهة أ', status: 'accepted', initiative_stage: 'accepted', initiative: `مبادرة ${i + 1}`, score: 80 }));
const list = () => ({ success: true, total: 80, page: 1, per: 50, pages: 2, counts: { stages: STAGES, flags: {} }, facets: { orgs: [], cohorts: [], reviewers: [] }, rows });

async function setup(page) {
  const calls = [];
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    if (b.action === 'admin.capstones') return route.fulfill({ json: list() });
    if (b.action === 'admin.capstone-reviewer-options') return route.fulfill({ json: { success: true, experts: [{ id: 'e1', name: 'د. ريم المراجعة' }] } });
    if (b.action === 'admin.capstones-bulk' && b.op === 'assign_reviewer') {
      const ids = b.ids || [];
      return route.fulfill({ json: b.dry
        ? { success: true, count: ids.length, eligible: ids.filter((x) => x !== 'p3').length, names: [], skipped: ids.includes('p3') ? [{ id: 'p3', name: 'منى', reason: 'not_started' }] : [], expert: b.expert_id ? { id: b.expert_id, name: 'د. ريم المراجعة' } : null }
        : { success: true, done: ids.filter((x) => x !== 'p3').length, failed: [], batch_id: 'R1', next_offset: null } });
    }
    if (b.action === 'admin.capstones-bulk') {
      if (b.dry) {
        const ids = b.ids || ['p1', 'p2', 'p3'];
        return route.fulfill({ json: { success: true, count: ids.length, eligible: ids.filter((x) => x !== 'p3').length, names: ids.filter((x) => x !== 'p3').map((x) => rows.find((r) => r.participant_id === x).full_name), skipped: ids.includes('p3') ? [{ id: 'p3', name: 'منى', reason: 'held' }] : [] } });
      }
      // دفعتان: الأولى تعتمد سارة ويتعذر خالد، والثانية تنهي
      if (b.ids?.length === 1) return route.fulfill({ json: { success: true, done: 1, failed: [], batch_id: 'B2', next_offset: null, total: 1 } });
      return route.fulfill({ json: b.offset ? { success: true, done: 0, failed: [], batch_id: 'B1', next_offset: null }
        : { success: true, done: 1, failed: [{ id: 'p2', name: 'خالد', error: 'تعذّر الآن' }], batch_id: 'B1', next_offset: 1, total: 2 } });
    }
    return route.fulfill({ json: { success: true } });
  });
  await page.goto(ADMIN);
  await page.evaluate(() => {
    sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() }));
    window.location.hash = '#/leaders/capstones?view=accepted';
  });
  await page.reload();
  return calls;
}
const bulks = (calls) => calls.filter((c) => c.action === 'admin.capstones-bulk');

test('«اعتمد المحددة»: معاينة ثم تأكيد بالأسماء والمستثنى، ودفعات حتى تنتهي، ثم إعادة المحاولة للفاشلة وحدها', async ({ page }) => {
  const calls = await setup(page);
  await expect(page.locator('tr[data-row="p1"]')).toBeVisible();
  for (const id of ['p1', 'p2', 'p3']) await page.locator(`tr[data-row="${id}"] [data-testid="bulk-pick"]`).check();
  await expect(page.getByTestId('bulk-count')).toHaveText('3 مبادرات محددة');
  await page.getByTestId('bulk-approve').click();
  const dialog = page.locator('.mid-btn.ok');
  await expect(page.getByText('سيُعتمد 2، ويُستثنى 1. متابعة؟')).toBeVisible();
  await expect(page.getByTestId('confirm-lines')).toContainText('سارة، خالد');
  await expect(page.getByTestId('confirm-lines')).toContainText('يُستثنى منى');
  await dialog.click();
  await expect(page.getByTestId('bulk-failed')).toContainText('خالد');
  const runs = bulks(calls).filter((c) => c.dry === false);
  expect(runs.map((c) => [c.offset, c.batch_id ?? null])).toEqual([[0, null], [1, 'B1']]);
  await page.getByTestId('bulk-retry').click();
  await page.locator('.mid-btn.ok').click();
  await expect.poll(() => bulks(calls).filter((c) => c.dry === false).at(-1)?.ids).toEqual(['p2']);
});

test('«تحديد كل نتائج الفلتر (80)» يرسل الفلاتر لا المعرّفات', async ({ page }) => {
  const calls = await setup(page);
  await page.getByTestId('bulk-select-all').click();
  await expect(page.getByTestId('bulk-count')).toHaveText('80 مبادرة محددة');
  await page.getByTestId('bulk-approve').click();
  await expect.poll(() => bulks(calls)[0]?.filters?.stage).toBe('accepted');
  expect(bulks(calls)[0].ids).toBeUndefined();
});

test('«أسند مراجعًا» (الإدارة): المنتقي من المعتمدين، معاينة باسم المراجع والمستثنى «لم تبدأ»، ثم «أعد إلى المراجع الافتراضي» يرسل null', async ({ page }) => {
  const calls = await setup(page);
  for (const id of ['p1', 'p3']) await page.locator(`tr[data-row="${id}"] [data-testid="bulk-pick"]`).check();
  const pick = page.getByTestId('bulk-bar').getByLabel('المراجع');
  await pick.selectOption('e1');
  await page.getByTestId('bulk-bar').getByRole('button', { name: 'أسند مراجعًا' }).click();
  await expect(page.getByText('سيُسند د. ريم المراجعة مراجعًا لـ 1، ويُستثنى 1. متابعة؟')).toBeVisible();
  await expect(page.getByTestId('confirm-lines')).toContainText('يُستثنى منى: لم تبدأ');
  await page.locator('.mid-btn.ok').click();
  await expect.poll(() => bulks(calls).filter((c) => c.dry === false).at(-1)).toMatchObject({ op: 'assign_reviewer', expert_id: 'e1', ids: ['p1', 'p3'] });
  await page.locator('tr[data-row="p2"] [data-testid="bulk-pick"]').check();
  await page.getByTestId('bulk-bar').getByLabel('المراجع').selectOption({ label: 'أعد إلى المراجع الافتراضي' });
  await page.getByTestId('bulk-bar').getByRole('button', { name: 'أسند مراجعًا' }).click();
  await expect(page.getByText(/ستُعاد إلى المراجع الافتراضي 1/)).toBeVisible();
  expect(bulks(calls).at(-1)).toMatchObject({ op: 'assign_reviewer', expert_id: null, ids: ['p2'], dry: true });
});

// بوابة الخبير: المستشار يفتح الإجراءات الجماعية بطلبه (فاللوحة تبقى في رحلة واحدة)، ويعتمد مقبولات مشاركيه بالمسار نفسه
const PORTAL = 'http://localhost:4304/x';
test('المستشار: «إجراءات جماعية» تُقرأ بطلبه، ثم «اعتمد المحددة» بمعاينة وتأكيد وتنفيذ عبر xp.capstones-bulk', async ({ page }) => {
  const calls = [];
  const dashboard = {
    success: true, expert: { full_name: 'د. سارة الحربي', title: 'مستشارة', roles: ['advisor'], bio: '', weekly_hours: 4, dimensions: [], levels: [] },
    stats: { hours: 0, participants: 0, attended: 0, upcoming: 0, no_show: 0 }, rating: { count: 0, min: 5 }, requests: [], sessions: [], criteria: {}, advisor_cohorts: [],
    preload: { reviews: { success: true, advisor: true, items: [], capstones: [] }, participants: { success: true, items: [], cohorts: [] }, peers: { success: true, advisor: false, cohorts: [], items: [], pending: 0 }, sus: { success: true, ready: true, due: false, answered: false } },
  };
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    if (b.action === 'xp.dashboard') return route.fulfill({ json: b.lite ? { ...dashboard, preload: undefined } : dashboard });
    if (b.action === 'xp.reviews') return route.fulfill({ json: dashboard.preload.reviews });
    if (b.action === 'xp.capstones') return route.fulfill({ json: { success: true, total: 2, rows: rows.slice(0, 2), counts: { stages: { accepted: 2, chapters: 0 } } } });
    if (b.action === 'xp.capstones-bulk') {
      return route.fulfill({ json: b.dry ? { success: true, count: 2, eligible: 2, names: ['سارة', 'خالد'], skipped: [] } : { success: true, done: 2, failed: [], batch_id: 'X1', next_offset: null, total: 2 } });
    }
    return route.fulfill({ json: { success: true } });
  });
  await page.addInitScript(() => localStorage.setItem('mi_leaders_expert_session', 'x'.repeat(40)));
  await page.goto(PORTAL);
  await expect(page.getByTestId('xp-bulk-open')).toBeVisible();
  expect(calls.some((c) => c.action === 'xp.capstones')).toBe(false);
  await page.getByTestId('xp-bulk-open').click();
  await expect(page.getByTestId('xp-bulk-pick')).toHaveCount(2);
  await page.getByText('تحديد الكل (2)').click();
  await expect(page.getByTestId('xp-bulk-bar')).toContainText('2 محددة');
  await page.getByTestId('xp-bulk-bar').getByRole('button', { name: 'اعتمد المحددة' }).click();
  await expect(page.getByText('سيُعتمد 2. متابعة؟')).toBeVisible();
  await page.getByRole('button', { name: 'اعتمد المحددة' }).last().click();
  await expect(page.getByTestId('xp-bulk-result')).toContainText('اعتُمد 2');
  const run = calls.filter((c) => c.action === 'xp.capstones-bulk' && c.dry === false);
  expect(run.map((c) => [c.op, c.ids])).toEqual([['approve', ['p1', 'p2']]]);
});
