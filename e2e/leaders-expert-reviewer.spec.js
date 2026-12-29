// فصل خدمة الرحلة عن لجان الكتاب (المرحلة 1، اعتمده المالك 2026-11-15): عضو اللجنة بلا دور يدخل /x نفسه، فلا يُطلب منه
// D18 ولا يرى أقسام الرحلة، ويتعهد بالسرية في أول دخول ثم يُفتح له القارئ مباشرة. ومن جمع الخدمتين يرى لوحته، والكتاب في مكتبته وقائمة حسابه.
// الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';

const PORTAL = 'http://localhost:4304/x';
const XP_TOKEN = 'x'.repeat(40);
const SHOTS = process.env.EXPERTS_SHOTS;
const PLEDGE = ['أطّلع على الكتاب الأم بصفتي عضوًا في لجنة مراجعته، وما فيه سري لا أنقله ولا أشاركه خارج اللجنة.', 'أستعمل ما أطّلع عليه للمراجعة والتعليق وحدهما.'];
const reviewer = { full_name: 'د. هند الشمري', title: 'محكّمة مناهج', email: 'h@x.com', roles: [], committees: ['content'], dimensions: ['impact'], status: 'active' };
const BOOK = {
  success: true, version: 'v3.1', generated_at: '2026-11-15T10:00:00Z', share: null, comments_ready: true,
  viewer: { kind: 'expert', name: 'د. هند الشمري', role: 'لجنة المحتوى', write: true, resolve: false, watermark: 'د. هند الشمري · h@x.com' },
  chapters: [{ id: '00000000-0000-4000-8000-000000000001', dimension: 'impact', chapter_key: 'i1', sort: 1, title: 'من المخرج إلى الأثر', min_level: 'beginner', md: '## المدخل\n\nنص الباب.', quiz_md: '', reflection: '', updated_at: '2026-11-10T00:00:00Z' }],
  comments: [], counts: { total: 0, byModule: {}, bySection: {} },
};

async function mount(page, first) {
  const calls = [];
  let state = first;
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b.action);
    if (b.action === 'xp.dashboard') return route.fulfill({ json: state });
    // ردّ xp.pledge هو portalDashboard وحده كما على الخادم: بلا بطاقة الكتاب ولا التكليفات لمن جمع الخدمتين، فالواجهة تعيد التحميل
    if (b.action === 'xp.pledge') { state = { ...state, pledge_needed: false }; const { book_access, assignments, ...plain } = state; return route.fulfill({ json: state.content_only ? state : plain }); }
    if (b.action === 'xp.book') return route.fulfill({ json: state.pledge_needed ? { success: false, code: 'pledge', message: 'أكّد تعهد السرية أولًا ثم افتح الكتاب' } : state.expert?.status === 'paused' ? { ...BOOK, viewer: { ...BOOK.viewer, write: false, paused: true } } : BOOK });
    return route.fulfill({ json: { success: false, message: `غير متوقع: ${b.action}` } });
  });
  await page.addInitScript((t) => localStorage.setItem('mi_leaders_expert_session', t), XP_TOKEN);
  return calls;
}

test('عضو اللجنة بلا دور: بلا D18 ولا أقسام الرحلة، تعهد السرية ثم القارئ مباشرة، والرجوع إلى مكتبته', async ({ browser }) => {
  const ctx = await browser.newContext({ deviceScaleFactor: 2, viewport: { width: 1100, height: 900 }, locale: 'ar-SA' });
  const page = await ctx.newPage();
  const calls = await mount(page, { success: true, content_only: true, consent_needed: false, book_access: true, pledge_needed: true, pledge: PLEDGE, switch_to: [], expert: reviewer });
  await page.goto(PORTAL);
  await expect(page.getByRole('heading', { name: 'تعهد السرية' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'بيانات المشاركين أمانة' })).toHaveCount(0);
  for (const l of PLEDGE) await expect(page.getByText(l)).toBeVisible();
  // لا «ليس الآن» لعضو اللجنة: لوحته الكتاب وحده
  await expect(page.getByRole('button', { name: 'ليس الآن' })).toHaveCount(0);
  const go = page.getByRole('button', { name: 'أتعهد وأفتح الكتاب' });
  await expect(go).toBeDisabled();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/portal-reviewer-pledge.png`, fullPage: true });
  await page.getByLabel('قرأت التعهد وألتزم به').check();
  await go.click();
  await expect(page.getByText('تقرأ بصفتك:')).toBeVisible();
  expect(calls).toEqual(['xp.dashboard', 'xp.pledge', 'xp.dashboard', 'xp.book']);
  // الرجوع من القارئ: مكتبته، الكتاب أولها ومعه المبادرات المحلولة، بلا دليل الخدمة ومهام التحكيم، بلا مؤشرات ولا طلبات ولا جلسات ولا مشاركين ولا شهادة ساعات
  await page.getByRole('button', { name: 'المكتبة' }).click();
  await expect(page.getByRole('heading', { name: 'أهلًا د. هند الشمري' })).toBeVisible();
  await expect(page.locator('.br-hd')).toContainText('لجنة المحتوى');
  await expect(page.locator('.toc-ch')).toHaveCount(4);
  await expect(page.locator('.toc-ch').first()).toContainText('الكتاب الأم');
  for (const t of ['شهادة ساعات الخبرة', 'جلساتك القادمة', 'طلبات بانتظار ردك', 'مشاركوك', 'ساعة قدّمتها', 'بداية عملك في الشبكة']) await expect(page.getByText(t), t).toHaveCount(0);
  await expect(page.locator('.xpp-kpis')).toHaveCount(0);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/portal-reviewer-entry.png`, fullPage: true });
  expect(calls.filter((a) => !['xp.dashboard', 'xp.pledge', 'xp.book'].includes(a))).toEqual([]);
  await ctx.close();
});

test('عضو لجنة تعهد من قبل: يدخل القارئ مباشرة بلا شاشة وسيطة', async ({ page }) => {
  const calls = await mount(page, { success: true, content_only: true, consent_needed: false, book_access: true, pledge_needed: false, pledge: PLEDGE, switch_to: [], expert: reviewer });
  await page.goto(PORTAL);
  await expect(page.getByText('تقرأ بصفتك:')).toBeVisible();
  expect(calls).toEqual(['xp.dashboard', 'xp.book']);
});

test('عضو اللجنة المدعو يستكمل الاسم والنبذة والإطار، بلا أدوار ولا ساعات ولا قطاع', async ({ page }) => {
  await mount(page, { success: true, onboarding: true, content_only: true, consent_needed: false, switch_to: [], expert: { ...reviewer, status: 'invited' } });
  await page.goto(PORTAL);
  await expect(page.getByRole('heading', { name: 'أكّد بياناتك لمراجعة الكتاب الأم' })).toBeVisible();
  await expect(page.getByText('كيف تحب أن تخدم؟')).toHaveCount(0);
  await expect(page.getByText('مستويات القادة التي تناسبك')).toHaveCount(0);
  await expect(page.getByLabel('الساعات المتاحة أسبوعيًا')).toHaveCount(0);
  await expect(page.getByLabel('القطاعات التي عملت فيها')).toHaveCount(0);
  await expect(page.getByText('الإطار الذي تراجعه *')).toBeVisible();
});

test('من جمع الخدمتين: لوحة الرحلة كما هي، والكتاب من قائمة الحساب بعد تعهد يمكن تأجيله', async ({ page }) => {
  const both = { success: true, consent_needed: false, switch_to: [], book_access: true, pledge_needed: true, pledge: PLEDGE,
    expert: { ...reviewer, roles: ['coach'] }, stats: { hours: 0, participants: 0, attended: 0, upcoming: 0, no_show: 0 }, rating: { count: 0, min: 5 }, requests: [], sessions: [], criteria: {}, advisor_cohorts: [] };
  await mount(page, both);
  await page.goto(PORTAL);
  // الجلسات عرض في الشريط، والكتاب في قائمة «حسابي»
  await page.getByTestId('xs-tab-sessions').click();
  await expect(page.getByText('جلساتك القادمة')).toBeVisible();
  await page.getByTestId('xp-account').locator('summary').click();
  await page.getByRole('button', { name: 'الكتاب الأم' }).click();
  await expect(page.getByRole('heading', { name: 'تعهد السرية' })).toBeVisible();
  await page.getByRole('button', { name: 'ليس الآن' }).click();
  await expect(page.getByText('جلساتك القادمة')).toBeVisible();
});

test('من جمع الخدمتين: بعد التعهد يقرأ الكتاب، ويرجع إلى لوحته ومدخل الكتاب في قائمة الحساب', async ({ page }) => {
  const both = { success: true, consent_needed: false, switch_to: [], book_access: true, pledge_needed: true, pledge: PLEDGE, assignments: [],
    expert: { ...reviewer, roles: ['coach'] }, stats: { hours: 0, participants: 0, attended: 0, upcoming: 0, no_show: 0 }, rating: { count: 0, min: 5 }, requests: [], sessions: [], criteria: {}, advisor_cohorts: [] };
  const calls = await mount(page, both);
  await page.goto(PORTAL);
  // الجلسات عرض في الشريط، والكتاب في قائمة «حسابي»
  await page.getByTestId('xs-tab-sessions').click();
  await page.getByTestId('xp-account').locator('summary').click();
  await page.getByRole('button', { name: 'الكتاب الأم' }).click();
  await page.getByLabel('قرأت التعهد وألتزم به').check();
  await page.getByRole('button', { name: 'أتعهد وأفتح الكتاب' }).click();
  await expect(page.getByText('تقرأ بصفتك:')).toBeVisible();
  await page.getByRole('button', { name: 'صفحتي' }).click();
  await expect(page.getByText('جلساتك القادمة')).toBeVisible();
  await expect(page.locator('.xpp-book-link')).toHaveCount(1);
  await expect.poll(() => calls.filter((a) => a === 'xp.dashboard').length).toBeGreaterThanOrEqual(2);
});

test('معتمد بلا خدمة: سطر يدله على الإدارة، بلا كتاب ولا أقسام الرحلة', async ({ page }) => {
  await mount(page, { success: true, no_service: true, consent_needed: false, book_access: false, switch_to: [], expert: { ...reviewer, committees: [] } });
  await page.goto(PORTAL);
  await expect(page.getByText('لم تُحدَّد خدمتك في البرنامج بعد')).toBeVisible();
  await expect(page.locator('.toc-ch')).toHaveCount(0);
  for (const t of ['جلساتك القادمة', 'طلبات بانتظار ردك', 'مشاركوك']) await expect(page.getByText(t), t).toHaveCount(0);
});

test('القارئ: علامة مائية باسم العضو وبريده، والعضو الموقوف مؤقتًا يقرأ ولا يعلّق', async ({ page }) => {
  await mount(page, { success: true, content_only: true, consent_needed: false, book_access: true, pledge_needed: false, pledge: PLEDGE, switch_to: [], expert: { ...reviewer, status: 'paused' } });
  await page.goto(PORTAL);
  await expect(page.getByText('تقرأ بصفتك:')).toBeVisible();
  const wm = page.locator('.mb-wm');
  await expect(wm).toHaveCount(1);
  const bg = decodeURIComponent(await wm.evaluate((el) => el.style.backgroundImage));
  expect(bg).toContain('د. هند الشمري · h@x.com · ');
  await expect(wm).toHaveCSS('pointer-events', 'none');
  await page.getByRole('button', { name: 'افتح الكتاب' }).click();
  await page.getByRole('button', { name: 'أدوات القسم: المدخل' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'علّق على القسم' }).click();
  await expect(page.getByText('عضويتك في اللجنة موقوفة مؤقتًا: تقرأ الكتاب ولا تعلّق حتى تُفعَّل.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'أضف التعليق' })).toHaveCount(0);
  // العلامة فوق نافذة السلسلة، فلا تخلو لقطتها منها
  const above = await page.evaluate(() => Number(getComputedStyle(document.querySelector('.mb-wm')).zIndex) > Number(getComputedStyle(document.querySelector('.mb-sheet-wrap')).zIndex));
  expect(above).toBe(true);
});
