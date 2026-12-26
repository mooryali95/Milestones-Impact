// التسليم من شاشة دخول المشارك (2026-12-12، بلاغ المالك): بريد خبير أو منسق جهة أثبت ملكيته بالرمز فاختار لوحته،
// فكان يُطلب منه الدخول مرة ثانية في صفحة اللوحة. الآن يُرسل الإثبات نفسه مع الوجهة (auth.role-handoff) فيصل إلى اللوحة داخلًا.
// الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';

const APP = 'http://localhost:4304/';
const TOKEN = 'h'.repeat(40);
const xpPreload = { reviews: { success: true, advisor: false, items: [] }, participants: { success: true, items: [], cohorts: [] },
  peers: { success: true, advisor: false, cohorts: [], items: [], pending: 0 }, sus: { success: true, ready: true, due: false, answered: false } };
const xp = { success: true, expert: { full_name: 'م يحيى بن حسن الحميري', title: 'مستشار', roles: ['advisor'], bio: 'خبرة', weekly_hours: 4, dimensions: ['impact'], levels: ['beginner'] },
  stats: { hours: 0, participants: 0, attended: 0, upcoming: 0, no_show: 0 }, rating: { count: 0, min: 5 }, requests: [], sessions: [], criteria: {}, advisor_cohorts: [],
  switch_to: [], preload: xpPreload };
const dashboard = { success: true, org: { name: 'سفراء', seats: 50 }, permissions: { list: true, scores: false, activity: false },
  funnel: { registered: 0, approved: 0, completed: 0, withdrawn: 0 }, by_track: {}, track_titles: {}, by_via: {},
  kpis: { total: 0, joined_week: 0, active_week: 0, approved: 0, completed: 0, avg_progress: 0, seats: 50, seats_used: 0, seats_waiting: 0 },
  participants: [], impact: { counts: { paired: 0, baseline: 0, post: 0 }, cohort: null, suppressed: 5, participants: [] }, initiatives: [], outcomes: null, raters_pending: [] };

async function mount(page, { handoff }) {
  const calls = [];
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push({ ...b, token: b.token });
    if (b.action === 'auth.start') return route.fulfill({ json: { success: true, sent: true } });
    if (b.action === 'auth.verify') return route.fulfill({ json: { success: true, choose_role: true, roles: ['expert', 'org'] } });
    if (b.action === 'auth.role-handoff') return route.fulfill({ json: handoff(b) });
    if (b.action === 'xp.dashboard') return route.fulfill({ json: xp });
    const alone = { 'xp.reviews': xpPreload.reviews, 'xp.participants': xpPreload.participants, 'xp.peer-list': xpPreload.peers, 'xp.sus-state': xpPreload.sus }[b.action];
    if (alone) return route.fulfill({ json: alone });
    if (b.action === 'coord.me') return route.fulfill({ json: { success: true, coordinator: { full_name: 'م. يحيى الحميري', email: 'c@x.sa' }, org: { name: 'سفراء' },
      switch_to: [], consent_needed: false, preload: { dashboard, sus: { success: true, due: false } } } });
    if (b.action === 'me') return route.fulfill({ json: { success: false, code: 'session', message: 'الجلسة منتهية' } });
    return route.fulfill({ json: { success: true } });
  });
  await page.addInitScript(() => localStorage.setItem('mi_leaders_welcome_seen', 'true'));
  await page.goto(APP);
  await page.getByLabel('البريد الإلكتروني').fill('yahya@x.sa');
  await page.getByRole('button', { name: 'إرسال رمز الدخول' }).click();
  await page.getByLabel('رمز التحقق').fill('123456');
  await expect(page.getByRole('heading', { name: 'بريدك مسجل في دور آخر' })).toBeVisible();
  return calls;
}

for (const [door, title, path, key, seen] of [
  ['expert', 'لوحة الخبير', '/x', 'mi_leaders_expert_session', 'xp.dashboard'],
  ['org', 'لوحة الجهة', '/org', 'mi_leaders_coord_session', 'coord.me'],
]) {
  test(`دخول المشارك ثم «${title}»: يصل إلى اللوحة داخلًا دون دخول ثانٍ`, async ({ page }) => {
    const calls = await mount(page, { handoff: (b) => ({ success: true, role: b.role, token: TOKEN }) });
    await page.getByRole('link', { name: new RegExp(title) }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect.poll(() => calls.filter((c) => c.action === 'auth.role-handoff').map((c) => [c.email, c.code, c.role])).toEqual([['yahya@x.sa', '123456', door]]);
    // اللوحة تقرأ جلستها من مفتاحها وتطلب بياناتها بها، ولا شاشة دخول
    await expect.poll(() => calls.filter((c) => c.action === seen).map((c) => c.token)).toContain(TOKEN);
    await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), key)).toBe(TOKEN);
    await expect(page.getByLabel('البريد الإلكتروني')).toHaveCount(0);
  });
}

test('تعذّر التسليم: رسالة قصيرة، والضغطة التالية تفتح صفحة دخول اللوحة', async ({ page }) => {
  await mount(page, { handoff: () => ({ success: false, code: 'no_role', message: 'لا حساب' }) });
  await page.getByRole('link', { name: /لوحة الخبير/ }).click();
  await expect(page.getByRole('alert')).toContainText('تعذّر فتح اللوحة مباشرة');
  await expect(page).toHaveURL(APP);
  await page.getByRole('link', { name: /لوحة الخبير/ }).click();
  await expect(page).toHaveURL(/\/x$/);
  await expect(page.getByLabel('البريد الإلكتروني')).toBeVisible();
});
