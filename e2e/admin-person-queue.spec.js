// الطابور الموحد لملف المشارك (المرحلة 4 من ملف الرحلة الموحد): كل قائمة تفتح ملفًا تحفظ ترتيبها الظاهر ورابطها
// (openFromList)، فيتنقل المدير بالسابق والتالي ويبقى على التبويب نفسه، ويرجع إلى القائمة التي فتح منها. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';

const BASE = process.env.E2E_ADMIN_URL || 'http://localhost:4303/';
const ROWS = [1, 2, 3].map((i) => ({ participant_id: `p${i}`, name: `قائد ${i}`, organization: 'هيئة', track: null, state: 'ontime', progress: 20, late: false, days: 1,
  card_state: 'approved', doc_status: 'draft', doc_state: 'draft', doc_label: 'مسودة', derived: true, readiness: 50, readiness_shown: true, ready: false,
  completeness: { done: 1, total: 10, pct: 10 }, fully_complete: false, last_active_at: '2026-12-10T08:00:00Z' }));
const P = ROWS.map((r) => ({ id: r.participant_id, full_name: r.name, email: `${r.participant_id}@x.sa`, status: 'placed', placements: [], created_at: '2026-10-01' }));
const person = (p) => ({ success: true, participant: p, progress: 0, history: [], journey: [], points: { total: 0, rank: { title: 'مستكشف' } }, book: [], models: [],
  placement_model: { min_intermediate: 55, min_advanced: 80, borderline: 8, floor_intermediate: 50 }, profile: { approved: true, track: { key: 'M2I2L2', title: 'مسار' }, dimensions: [] }, assessments: [], flags: [], observations: [], sessions: [], timeline: [], feedback360: [], attendance: [] });

async function setup(page, width) {
  await page.setViewportSize({ width, height: 844 });
  await page.route(/^https?:\/\/(?!localhost)(?!.*functions\/v1\/)/, (r) => r.abort());
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    const replies = {
      'admin.orgs': { success: true, orgs: [], unassigned: { total: 0, typed: [] } },
      'admin.programs': { success: true, programs: [], cohorts: [{ id: 'c1', name: 'دفعة نوفمبر', is_default: false, status: 'running' }] },
      'admin.settings': { success: true, values: {} },
      'admin.participants': { success: true, participants: P },
      'admin.participant': person(P.find((x) => x.id === b.id) || P[0]),
      'admin.progress-table': { success: true, cohort: { id: 'c1', name: 'دفعة نوفمبر' }, rows: ROWS, total: 3, members: 3, per: 50, next_cursor: null, derived: false, counts: {} },
    };
    await route.fulfill({ json: replies[b.action] ?? { success: false, message: 'غير متوقع' } });
  });
  await page.goto(BASE);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't'.repeat(40), user: { name: 'مدير', email: 'a@x.sa', role_id: 'admin', totp_enabled: true }, ts: Date.now() })));
}
const nav = (page) => page.getByRole('navigation', { name: 'التنقل بين ملفات القائمة' });
const heading = (page, name) => expect(page.locator('.pf-head h3').first()).toHaveText(name);
const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

for (const width of [1280, 390]) {
  test(`من جدول التقدم (${width}): الموضع، والتالي والسابق على التبويب نفسه، والعودة إلى الجدول`, async ({ page }) => {
    await setup(page, width);
    await page.evaluate(() => { window.location.hash = '#/leaders/progress?cohort=c1'; });
    await page.reload();
    const box = page.getByTestId('progress-table');
    await box.getByRole('button', { name: 'قائد 2' }).first().click();
    await heading(page, 'قائد 2');
    await expect(nav(page)).toContainText('2 من 3 · جدول التقدم');
    await page.getByRole('tab', { name: /^الملف/ }).click();
    await nav(page).getByRole('button', { name: /التالي/ }).click();
    await heading(page, 'قائد 3');
    await expect(page.getByRole('tab', { name: /^الملف/ })).toHaveAttribute('aria-selected', 'true');
    await nav(page).getByRole('button', { name: /السابق/ }).click();
    await heading(page, 'قائد 2');
    expect(await noOverflow(page)).toBe(true);
    await nav(page).getByRole('button', { name: /القائمة/ }).click();
    await expect(page).toHaveURL(/#\/leaders\/progress\?cohort=c1/);
    await expect(page.getByTestId('progress-table')).toBeVisible();
  });
}

test('من قائمة المشاركين ثم من الجدول: كل فتح يأخذ طابور قائمته، والفتح من خارج قائمة بلا تنقل', async ({ page }) => {
  await setup(page, 1280);
  await page.evaluate(() => { window.location.hash = '#/leaders/participants'; });
  await page.reload();
  await page.getByText('قائد 1').first().click();
  await heading(page, 'قائد 1');
  await expect(nav(page)).toContainText('1 من 3');
  await expect(nav(page)).not.toContainText('جدول التقدم');
  await nav(page).getByRole('button', { name: /القائمة/ }).click();
  await expect(page).toHaveURL(/#\/leaders\/participants(\?|$)/);
  // ثم من الجدول: يحل طابوره محل طابور المشاركين
  await page.evaluate(() => { window.location.hash = '#/leaders/progress'; });
  await page.getByTestId('pt-cohort').selectOption('c1');
  await page.getByTestId('progress-table').getByRole('button', { name: 'قائد 3' }).first().click();
  await expect(nav(page)).toContainText('3 من 3 · جدول التقدم');
  // ملف في الطابور نفسه يُفتح من خارجه (بحث أو رابط مباشر: تغيير الرابط وحده بلا openPerson): لا تنقل ولا رجوع إلى الجدول
  await page.evaluate(() => { window.location.hash = '#/leaders/participants/p2'; });
  await heading(page, 'قائد 2');
  await expect(nav(page)).toHaveCount(0);
  await expect(page.getByTestId('qnav-outside')).toBeVisible();
  await page.getByRole('button', { name: '→ كل المشاركين' }).click();
  await expect(page).toHaveURL(/#\/leaders\/participants(\?|$)/);
});
