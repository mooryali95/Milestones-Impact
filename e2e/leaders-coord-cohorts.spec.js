// دفعات الجهة في بوابة المنسق (تصور لوحة الإدارة 2026-12-14، المرحلة 5): صف لكل دفعة بأرقام coord.scorecard كما هي، ومن توقف،
// والتذكير الجماعي بالدفعة والسبب بعد تأكيد، وزر مخفي بسطر يشرح حين توقفه الإدارة. على الجوال بلا تمرير أفقي
import { test, expect } from '@playwright/test';

const dashboard = () => ({ success: true, org: { name: 'هيئة التطوير', seats: 50 }, permissions: { list: true, scores: false, activity: true },
  funnel: { registered: 2, approved: 0, completed: 0, withdrawn: 0 }, by_track: {}, track_titles: {}, by_via: {},
  kpis: { total: 2, joined_week: 0, active_week: 0, approved: 0, completed: 0, avg_progress: 5, seats: 50, seats_used: 2, seats_waiting: 0 },
  participants: [], impact: { counts: { paired: 0, baseline: 0, post: 0 }, cohort: null, suppressed: 5, participants: [] }, initiatives: [], outcomes: null, raters_pending: [] });
const row = (id, name, stuck) => ({ cohort_id: id, name, members: 7, stage: 'enrolled', stage_ar: 'في البرنامج', completion: { pct: 71 }, initiatives: { submitted: 3, approved: 1 }, impact: { delta: 4.5, n: 3 }, rater: null, attendance: { pct: 80, held: 2 }, stuck });
const S = (n, cohort, reason, remindable = true) => ({ participant_id: `p${n}`, name: `مشارك ${n}`, cohort_id: cohort, cohort: cohort === 'c1' ? 'الأولى' : 'الثانية', reason, days: n * 3, owner: remindable ? 'participant' : 'admin', remindable });
const board = (remind) => ({ success: true, cohorts: [row('c1', 'الأولى', 2), row('c2', 'الثانية', 1)], stuck: [S(1, 'c1', 'profile'), S(2, 'c1', 'approval', false), S(3, 'c2', 'assessment_todo')], stuck_total: 3, remind });

async function open(page, remind = { enabled: true, left: 60 }) {
  const calls = [];
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const r = {
      'coord.me': { success: true, coordinator: { full_name: 'منسق', email: 'c@x.sa', permissions: dashboard().permissions }, org: { name: 'هيئة التطوير', nudges: remind.enabled }, switch_to: [], consent_needed: false,
        preload: { dashboard: dashboard(), sus: { success: true, due: false } } },
      'coord.scorecard': board(remind),
      'coord.remind-stuck': { success: true, matched: 1, sent: 1, skipped: {}, left: 59 },
    }[b.action];
    return route.fulfill({ json: r || { success: true } });
  });
  await page.addInitScript(() => localStorage.setItem('mi_leaders_coord_session', 'c'.repeat(40)));
  await page.goto('http://localhost:4304/org');
  await page.getByTestId('cc-open').click();
  return calls;
}

test('المنسق: صف لكل دفعة بأرقام الخادم، ثم تذكير من توقف بالدفعة والسبب بعد تأكيد', async ({ page }) => {
  const calls = await open(page);
  const sec = page.getByTestId('coord-cohorts');
  await expect(sec).toBeVisible();
  await expect.poll(() => sec.getByTestId('cc-cohort').count()).toBe(2);
  await expect.poll(() => sec.getByTestId('cc-stuck-n').allTextContents()).toEqual(['2', '1']);
  await expect(sec.getByTestId('cc-stuck-total')).toHaveText('3');
  await expect(sec.locator('[data-cohort="c1"] [data-k="completion"]')).toContainText('71%');
  await sec.locator('[data-cohort="c1"]').getByRole('button', { name: /المتعثرون/ }).click();
  await expect(sec.getByTestId('cc-cohort-pick')).toHaveValue('c1');
  await sec.getByTestId('cc-reason-pick').selectOption('profile');
  await expect.poll(() => sec.getByTestId('cc-stuck-row').count()).toBe(1);
  await sec.getByTestId('cc-remind').click();
  await expect(sec.getByTestId('cc-confirm')).toBeVisible();
  expect(calls.some((c) => c.action === 'coord.remind-stuck')).toBe(false);
  await sec.getByTestId('cc-send').click();
  await expect(sec.getByTestId('cc-remind-done')).toContainText('أُرسل تذكير واحد باسم جهتك');
  expect(calls.find((c) => c.action === 'coord.remind-stuck')).toMatchObject({ cohort_id: 'c1', reason: 'profile' });
});

test('المنسق: أوقفت الإدارة التذكير فلا زر وسطر يشرح، والصفحة بلا تمرير أفقي على الجوال', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await open(page, { enabled: false, left: 0 });
  const sec = page.getByTestId('coord-cohorts');
  await expect(sec.getByTestId('cc-remind-off')).toBeVisible();
  await expect(sec.getByTestId('cc-remind')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});
