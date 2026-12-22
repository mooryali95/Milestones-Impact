// تكبير 200% على الجوال (عرض 195 بكسل CSS): لا تمرير أفقي في الرحلة ولوحة الخبير، و«خروج» داخل الشاشة. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { openAccountMenu } from './support/phone-menu.js';

const APP = 'http://localhost:4304/';
test.use({ viewport: { width: 195, height: 422 } });

const stage = (key, title_ar, status, phase = 'admission') => ({ key, title_ar, phase, status, items: [], done: 0, total: 0 });
const ME = { success: true, participant: { id: 'p1', full_name: 'سارة عبدالله الأحمد', email: 'sara@x.sa', status: 'enrolled', name_confirmed: true },
  profile: { full_name: 'سارة الأحمد', approved: true, level: 'beginner', track: { title: 'مسار التنفيذ المؤثر' }, work_scope: 'project' },
  journey: [stage('profile', 'الملف الشخصي', 'done'), stage('assessment', 'تحديد المستوى', 'done'), stage('training', 'التدريب', 'active', 'qualification')], progress: 80, passkeys: 1, prompt_passkey: false };
const XP = { success: true, expert: { full_name: 'د. سارة الحربي', title: 'مستشارة', roles: ['advisor', 'coach'], bio: 'خبرة', weekly_hours: 4, dimensions: ['impact'], levels: ['beginner'] },
  stats: { hours: 0, participants: 0, attended: 0, upcoming: 0, no_show: 0 }, rating: { count: 0, min: 5 }, requests: [], sessions: [], criteria: {}, advisor_cohorts: [],
  preload: { reviews: { success: true, advisor: true, items: [] }, participants: { success: true, items: [{ id: 'p1', name: 'خالد العتيبي', cohort: 'دفعة نوفمبر', advisor: true, level_ar: 'متوسط', approved: true, progress: 40, late: 0, needs: 1 }], cohorts: [] },
    peers: { success: true, advisor: false, cohorts: [], items: [], pending: 0 }, sus: { success: true, ready: true, due: false, answered: false } } };

async function open(page, path, json) {
  await page.route(/functions\/v1\/leaders-api/, (r) => { const a = JSON.parse(r.request().postData() || '{}').action; return r.fulfill({ json: json[a] || { success: true } }); });
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_session', 'tok-reflow-00000000000000000000'); localStorage.setItem('mi_leaders_expert_session', 'x'.repeat(40)); });
  await page.goto(APP + path);
}
const noHScroll = (page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

test('رحلة المشارك: لا تمرير أفقي، و«خروج» ظاهر داخل الشاشة', async ({ page }) => {
  await open(page, '', { me: ME });
  await openAccountMenu(page);
  const out = page.getByRole('button', { name: 'خروج' });
  await expect(out).toBeVisible();
  await noHScroll(page);
  const box = await out.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(195);
});

test('لوحة الخبير: لا تمرير أفقي', async ({ page }) => {
  await open(page, 'x', { 'xp.dashboard': XP });
  await expect(page.getByRole('heading', { name: /أهلًا د. سارة الحربي/ })).toBeVisible();
  await noHScroll(page);
  // وكل عرض، وتبويباته كلها داخل الشاشة
  for (const view of ['people', 'sessions']) {
    const tab = page.getByTestId(`xs-tab-${view}`);
    await tab.click();
    await expect(tab).toHaveAttribute('aria-current', 'page');
    const box = await tab.boundingBox();
    expect(box.x, view).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, view).toBeLessThanOrEqual(195);
    await noHScroll(page);
  }
});

test('شريط التبويب السفلي: كل عناصره قابلة للوصول داخل الشاشة', async ({ page }) => {
  await open(page, '', { me: ME });
  const bar = page.locator('nav.tabbar, .tabbar').first();
  await expect(bar).toBeVisible();
  const mine = bar.getByRole('button', { name: /ملفي/ }).or(bar.getByRole('link', { name: /ملفي/ })).first();
  await mine.scrollIntoViewIfNeeded();
  const box = await mine.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(195);
});

test('بداية القياس: خطوات التعريف لا تسبب تمريرًا أفقيًا', async ({ page }) => {
  const meA = { ...ME, participant: { ...ME.participant, status: 'profiled' }, profile: { full_name: 'سارة', approved: false, level: null, track: null, phone: '+966500000000', job_title: 'مديرة', organization_name: 'جهة', years_experience: 8 },
    journey: [stage('profile', 'الملف الشخصي', 'done'), stage('assessment', 'تحديد المستوى', 'active')], progress: 10 };
  await open(page, '', { me: meA, 'assessment.get': { success: true, assessment: { id: 'a1', kind: 'baseline', status: 'in_progress', est_minutes: 12 }, questions: [], answers: {}, before: {} } });
  await expect(page.locator('.onb')).toBeVisible();
  await noHScroll(page);
});
