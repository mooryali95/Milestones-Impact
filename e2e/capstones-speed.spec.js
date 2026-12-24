// سرعة صفحة المبادرات (المرحلة أ من تصور صفحة المبادرة): الفلاتر المتتابعة طلب واحد بالأخير، والعودة من المبادرة تحفظ التمرير
// بلا طلب قائمة جديد، والسابق والتالي بلا دوّار صفحة كاملة. الخلفية مُحاكاة، والطلبات تُعد من page.route
import { test, expect } from '@playwright/test';

const ADMIN = 'http://localhost:4303/';
const IDS = Array.from({ length: 50 }, (_, i) => `p${String(i + 1).padStart(2, '0')}`);
const row = (id) => ({ participant_id: id, full_name: `قائد ${id}`, initiative: `مبادرة ${id}`, status: 'submitted', initiative_stage: 'submitted', organization: 'جهة التجربة' });
const doc = (id) => ({ meta: { initiative: `مبادرة ${id}`, participant: { name: `قائد ${id}` }, org: { name: 'جهة التجربة' }, scope_title: 'مشروع', track: { title: 'مسار' } }, sections: [], tracking: null });
const detail = (id) => ({ success: true, doc: doc(id), readiness: 60, checks: [], leader: null, max_revisions: 1, priority: null, qr_state: null, sections: [], return_kind: 'counted', sponsor_email: null, changes: null,
  rubric: [], capstone: { status: 'submitted', revisions: 0, score: null },
  decision_state: { stage: 'submitted', waiting_on: 'reviewer', since: '2026-11-25T08:00:00Z', line: 'بانتظار القرار', final: false, decided_by: null, decided_at: null, card: null } });

async function boot(page, { slow = {} } = {}) {
  const calls = [];
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    let reply = { success: true };
    if (b.action === 'admin.orgs') reply = { success: true, orgs: [], unassigned: {} };
    else if (b.action === 'admin.capstones') {
      const per = b.per || 50, pg = b.page || 1;
      const rows = IDS.slice((pg - 1) * per, pg * per).map(row);
      reply = { success: true, rows, capstones: rows, total: IDS.length, page: pg, per, counts: { stages: { submitted: IDS.length }, flags: {} }, facets: {}, ...(b.ids ? { ids: IDS, ids_truncated: false } : {}) };
    } else if (b.action === 'admin.capstone') {
      if (slow[b.participant_id]) await new Promise((r) => setTimeout(r, slow[b.participant_id]));
      reply = detail(b.participant_id);
    }
    await route.fulfill({ json: reply }).catch(() => null);
  });
  await page.goto(ADMIN);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() })));
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  await page.evaluate(() => { location.hash = '#/leaders/capstones?view=submitted'; });
  await expect(page.locator('tr[data-row="p01"]')).toBeVisible();
  return calls;
}
const lists = (calls) => calls.filter((c) => c.action === 'admin.capstones' && !c.ids);

test('تغيير الفلتر سريعًا عدة مرات: طلب واحد بالأخير', async ({ page }) => {
  const calls = await boot(page);
  const n = lists(calls).length;
  const sel = page.getByTestId('cap-group');
  for (const v of ['org', 'cohort', 'reviewer', 'org']) await sel.selectOption(v);
  await expect.poll(() => lists(calls).length).toBe(n + 1);
  await page.waitForTimeout(400);
  await expect.poll(() => lists(calls).length).toBe(n + 1);
  await expect.poll(() => lists(calls).at(-1)?.group).toBe('org');
});

test('فتح مبادرة والعودة: التمرير والصف محفوظان، ولا طلب قائمة جديد', async ({ page }) => {
  const calls = await boot(page);
  const r = page.locator('tr[data-row="p30"]');
  await r.scrollIntoViewIfNeeded();
  const y = await page.evaluate(() => window.scrollY);
  expect(y).toBeGreaterThan(200);
  const n = lists(calls).length;
  await r.click();
  await expect(page.getByTestId('qnav-at')).toBeVisible();
  await page.locator('.stg-back', { hasText: 'المبادرات' }).click();
  await expect(r).toBeVisible();
  await expect(page.locator('.spinner')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(y);
  await expect(r).toBeFocused();
  await page.waitForTimeout(300);
  await expect.poll(() => lists(calls).length).toBe(n);
});

test('السابق والتالي: المبادرة الحالية تبقى بشريط تقدم لا دوّار حتى تصل التالية', async ({ page }) => {
  const calls = await boot(page, { slow: { p04: 1500 } });
  await page.locator('tr[data-row="p03"]').click();
  await expect(page.getByTestId('qnav-at')).toContainText('3 من 50');
  // المجاورة تُجلب مسبقًا
  await expect.poll(() => calls.filter((c) => c.action === 'admin.capstone' && c.participant_id === 'p02').length).toBe(1);
  await page.keyboard.press('j');
  await expect(page.getByTestId('cap-nav-progress')).toBeVisible();
  await expect(page.locator('.spinner')).toHaveCount(0);
  await expect(page.getByTestId('qnav-at')).toContainText('3 من 50');
  await expect(page.getByTestId('qnav-at')).toContainText('4 من 50');
  await expect(page.getByTestId('cap-nav-progress')).toHaveCount(0);
  await expect.poll(() => calls.filter((c) => c.action === 'admin.capstone' && c.participant_id === 'p04').length).toBe(1);
  // السابقة محفوظة: تظهر فورًا بلا طلب ولا شريط
  const before = calls.filter((c) => c.action === 'admin.capstone' && c.participant_id === 'p03').length;
  await page.keyboard.press('k');
  await expect(page.getByTestId('qnav-at')).toContainText('3 من 50');
  await expect(page.locator('.spinner')).toHaveCount(0);
  await expect.poll(() => calls.filter((c) => c.action === 'admin.capstone' && c.participant_id === 'p03').length).toBe(before);
});
