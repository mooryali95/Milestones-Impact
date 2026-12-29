// لوحة الخبير بعد تدقيق الإنتاج (المرحلة أ، 2026-11-10): التحميل في رحلة واحدة بهيكل بدل دائرة، وأسماء الأدوار،
// وشهادة الساعات بعد أول جلسة، و«لم يكتمل» للتقييم الغائب، وخطوات البداية للخبير الجديد، ومنطقة إعلان لقارئ الشاشة.
// الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { openAccountMenu } from './support/phone-menu.js';
import { expertInviteHash } from '../supabase/functions/leaders-api/logic.js';
import { guardDesign } from './support/design-guard.js';

guardDesign(test);

const PORTAL = 'http://localhost:4304/x';
const XP_TOKEN = 'x'.repeat(40);

const base = {
  success: true,
  expert: { full_name: 'د. سارة الحربي', title: 'مستشارة', roles: ['advisor', 'coach'], bio: 'خبرة', weekly_hours: 4, dimensions: ['impact'], levels: ['beginner'] },
  stats: { hours: 0, participants: 0, attended: 0, upcoming: 0, no_show: 0 },
  rating: { count: 0, min: 5 }, requests: [], sessions: [], criteria: {}, advisor_cohorts: [], queue: { total: 0, items: [], idle: [], stuck: [] },
};
const preload = {
  reviews: { success: true, advisor: true, items: [{ id: 's1', status: 'submitted', submitted_at: '2026-11-01T10:00:00Z', participants: { full_name: 'خالد العتيبي' }, learning_models: { title_ar: 'اتفاق التعلم', fields: [] } }] },
  participants: { success: true, items: [{ id: 'p1', name: 'خالد العتيبي', cohort: 'دفعة نوفمبر', advisor: true, level_ar: 'متوسط', approved: true, progress: 40, late: 0, needs: 1 }], cohorts: [] },
  peers: { success: true, advisor: false, cohorts: [], items: [], pending: 0 },
  sus: { success: true, ready: true, due: false, answered: false },
  second: { success: true, items: [] },
  workshops: { success: true, sessions: [] },
  bookq: { success: true, ready: true, waiting: [], answered: [] },
};

async function mount(page, dashboard, { delay = 0, reviews = preload.reviews } = {}) {
  const calls = [];
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    if (b.action === 'xp.dashboard') {
      if (delay) await new Promise((r) => setTimeout(r, delay));
      return route.fulfill({ json: b.lite ? dashboard : { ...dashboard, preload: { ...preload, reviews } } });
    }
    const alone = { 'xp.reviews': reviews, 'xp.participants': preload.participants, 'xp.peer-list': preload.peers, 'xp.sus-state': preload.sus }[b.action];
    if (alone) return route.fulfill({ json: alone });
    if (b.action === 'xp.participant') return route.fulfill({ json: { success: false, message: 'غير متاح في هذا الاختبار' } });
    return route.fulfill({ json: { success: true } });
  });
  await page.addInitScript((t) => localStorage.setItem('mi_leaders_expert_session', t), XP_TOKEN);
  return calls;
}

test('اللوحة في رحلة واحدة: هيكل أثناء التحميل، ثم الأقسام من الطلب المجمّع بلا طلب ثانٍ', async ({ page }) => {
  const calls = await mount(page, base, { delay: 400 });
  await page.goto(PORTAL);
  await expect(page.locator('[aria-busy="true"][aria-label="جارٍ تحميل بوابتك"]')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'أهلًا د. سارة الحربي' })).toBeVisible();
  await expect(page.getByRole('heading', { name: /^قرارات تنتظرك/ })).toBeVisible();
  await expect(page.getByText('خالد العتيبي').first()).toBeVisible();
  expect(calls.map((c) => c.action)).toEqual(['xp.dashboard']);
});

test('الرأس: أسماء الأدوار لا عددها، وتسمية عربية، وشهادة الساعات معطلة بلا ساعات، و«لم يكتمل» للتقييم الغائب', async ({ page }) => {
  await mount(page, base);
  await page.goto(PORTAL);
  await expect(page.getByText('مستشارة · مستشار، موجّه')).toBeVisible();
  await expect(page.getByText('EXPERT PORTAL')).toHaveCount(0);
  // المرحلة 2 من تصور لوحة الخبير: الشهادة والأرقام والكتاب في قائمة «حسابي» بالترويسة
  await page.getByTestId('xp-account').locator('summary').click();
  const cert = page.getByRole('button', { name: 'شهادة ساعات الخبرة' });
  await expect(cert).toBeDisabled();
  await expect(cert).toHaveAccessibleDescription('تُتاح بعد أول جلسة منعقدة');
  await expect(page.locator('.xpp-kpis b').nth(3)).toHaveText('لم يكتمل');
  // أهداف اللمس في الرأس 44 على الأقل (البند 6.5)
  for (const name of ['شهادة ساعات الخبرة', 'خروج']) {
    const box = await page.getByRole('button', { name }).boundingBox();
    expect(box.height, name).toBeGreaterThanOrEqual(44);
  }
  expect((await page.getByTestId('xp-account').locator('summary').boundingBox()).height).toBeGreaterThanOrEqual(44);
  // المظهر في القائمة نفسها: ثلاثة خيارات، والفاتح افتراضي بلا تعتيم قسري
  const theme = page.getByRole('radiogroup', { name: 'المظهر' });
  await expect(theme.getByRole('radio')).toHaveText([/فاتح/, /داكن/, /حسب الجهاز/]);
  await expect(theme.getByRole('radio', { name: /فاتح/ })).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('meta[name="color-scheme"]')).toHaveAttribute('content', 'only light');
});

test('شهادة الساعات تُتاح بعد أول جلسة منعقدة', async ({ page }) => {
  await mount(page, { ...base, stats: { ...base.stats, hours: 3, attended: 2 } });
  await page.goto(PORTAL);
  // المرحلة 2 من تصور لوحة الخبير: الشهادة والأرقام والكتاب في قائمة «حسابي» بالترويسة
  await page.getByTestId('xp-account').locator('summary').click();
  await expect(page.getByRole('button', { name: 'شهادة ساعات الخبرة' })).toBeEnabled();
});

test('الخبير الجديد يرى خطوات البداية، ومن له عمل لا يراها', async ({ page }) => {
  await mount(page, { ...base, expert: { ...base.expert, bio: null } }, { reviews: { ...preload.reviews, items: [] } });
  await page.goto(PORTAL);
  await expect(page.getByRole('heading', { name: 'بداية عملك في الشبكة' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'راسلنا بما ينقصه' })).toHaveAttribute('href', /^mailto:/);
  await page.unrouteAll();
  await mount(page, { ...base, stats: { ...base.stats, participants: 1 } });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'أهلًا د. سارة الحربي' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'بداية عملك في الشبكة' })).toHaveCount(0);
  // بلا مشاركين وينتظره تسليم: عمله أولًا لا خطوات البداية
  await page.unrouteAll();
  await mount(page, base);
  await page.reload();
  await expect(page.getByText('خالد العتيبي').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'بداية عملك في الشبكة' })).toHaveCount(0);
});

test('جلسة انتهت وتنتظر تأكيد حضورها: لا «اكتمل يومك»', async ({ page }) => {
  const at = (h) => new Date(Date.now() + h * 36e5).toISOString();
  const quiet = { ...preload, reviews: { success: true, advisor: true, items: [], capstones: [], gates_counted: 0, capstones_counted: 0, read_counted: 0, gates_late_counted: 0, capstones_late_counted: 0 } };
  const d = { ...base, preload: quiet, stats: { ...base.stats, participants: 1 }, sessions: [{ id: 's1', status: 'booked', mark: 'confirm', participant: 'خالد العتيبي', participant_id: 'p1', starts_at: at(-3), ends_at: at(-2) }] };
  await page.route(/functions\/v1\/leaders-api/, (route) => {
    const { action } = JSON.parse(route.request().postData() || '{}');
    return route.fulfill({ json: action === 'xp.dashboard' ? d : { 'xp.reviews': quiet.reviews, 'xp.participants': quiet.participants, 'xp.peer-list': quiet.peers, 'xp.sus-state': quiet.sus }[action] || { success: true, items: [] } });
  });
  await page.addInitScript((t) => localStorage.setItem('mi_leaders_expert_session', t), XP_TOKEN);
  await page.goto(PORTAL);
  await expect(page.getByTestId('xp-point-confirm')).toBeVisible();
  await expect(page.getByTestId('xp-today-line')).toHaveText('بقي عمل ينتظرك أدناه.');
  await expect(page.getByText('اكتمل يومك')).toHaveCount(0);
  // ومع مرشح دفعة، ومع نوع مختار أُنجز آخره: لا «أنجزت ما عليك»
  for (const q of ['?cohort=c9', '?k=rate']) {
    await page.goto(PORTAL + q);
    await expect(page.getByTestId('xp-point-confirm')).toBeVisible();
    await expect(page.getByTestId('xp-today-line')).not.toHaveText(/جارٍ|أنجزت/);
  }
});

test('تعذّر قراءة إثباتات المستوى: لا «اكتمل يومك» فوق رسالة التعذّر', async ({ page }) => {
  await page.route(/functions\/v1\/leaders-api/, (route) => {
    const { action } = JSON.parse(route.request().postData() || '{}');
    if (action === 'xp.proofs') return route.fulfill({ json: { success: false, code: 'busy', message: 'مشغول' } });
    const reviews = { success: true, advisor: true, items: [], capstones: [], gates_counted: 0, capstones_counted: 0, read_counted: 0, gates_late_counted: 0, capstones_late_counted: 0 };
    return route.fulfill({ json: action === 'xp.dashboard' ? { ...base, stats: { ...base.stats, participants: 1 }, preload: { ...preload, reviews, deferred: ['proofs'] } } : { 'xp.reviews': reviews, 'xp.participants': preload.participants, 'xp.peer-list': preload.peers }[action] || { success: true, items: [] } });
  });
  await page.addInitScript((t) => localStorage.setItem('mi_leaders_expert_session', t), XP_TOKEN);
  await page.goto(PORTAL);
  await expect(page.getByTestId('xp-proofs')).toBeVisible();
  await expect(page.getByText('اكتمل يومك')).toHaveCount(0);
});

test('الرد على طلب يُعلَن لقارئ الشاشة، وإعادة التحميل بعده خفيفة', async ({ page }) => {
  const offered = { id: 'r1', status: 'offered', role_ar: 'موجّه', participant: { name: 'نورة السالم' }, expires_at: new Date(Date.now() + 5 * 36e5).toISOString() };
  const calls = await mount(page, { ...base, requests: [offered] });
  await page.goto(PORTAL);
  await page.getByRole('button', { name: 'أقبل' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'قبلت طلب نورة السالم' })).toBeVisible();
  // القبول يضيف مشاركًا: يُحدَّث «مشاركوك» وحده، ولا تُعاد اللوحة
  await expect.poll(() => calls.filter((c) => c.action === 'xp.participants').length).toBe(1);
  expect(calls.filter((c) => c.action === 'xp.dashboard').map((c) => !!c.lite)).toEqual([false]);
});

test('فتح ملف مشارك ثم الرجوع: الأقسام تطلب حالها الحالية لا نسخة التحميل الأول', async ({ page }) => {
  const calls = await mount(page, { ...base, stats: { ...base.stats, participants: 1 } });
  await page.goto(PORTAL);
  await page.getByTestId('xs-tab-people').click();
  await page.getByRole('button', { name: 'افتح الملف' }).click();
  await page.getByRole('button', { name: '→ مشاركوك' }).click();
  await expect(page).toHaveURL(/view=people/);
  await expect(page.getByRole('region', { name: /كل المشاركين/ })).toBeVisible();
  await expect.poll(() => calls.filter((c) => c.action === 'xp.participants').length).toBeGreaterThan(0);
  await page.getByTestId('xs-tab-mine').click();
  await expect.poll(() => calls.filter((c) => c.action === 'xp.reviews').length).toBe(1);
});

// رابط الدعوة كما يبنيه الخادم نفسه (expertInviteHash): البريد مرمّز (%40) وقبل «@» نقطة. كانت البوابة لا تقرؤه فتعرض دخولًا عاديًا
const INVITE_CODE = 'Zq3_x-9KpL0aB7cD2eF4gH6iJ8kM1nO5pQ_rS-tUvWx';
async function invited(page, verify) {
  const calls = [];
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    if (b.action === 'xp.auth-verify') return route.fulfill({ json: verify });
    if (b.action === 'xp.dashboard') return route.fulfill({ json: { ...base, preload } });
    return route.fulfill({ json: { success: true } });
  });
  await page.goto(PORTAL + expertInviteHash('sara.harbi@example.org', INVITE_CODE));
  return calls;
}

test('رابط الدعوة ببريد مرمّز فيه نقطة يُدخل الخبير بلوحته، ويُمسح الرمز من الشريط', async ({ page }) => {
  const calls = await invited(page, { success: true, token: XP_TOKEN, expert: { full_name: 'د. سارة الحربي' } });
  await expect(page.getByRole('heading', { name: 'أهلًا د. سارة الحربي' })).toBeVisible();
  expect(calls.find((c) => c.action === 'xp.auth-verify')).toMatchObject({ email: 'sara.harbi@example.org', code: INVITE_CODE });
  await expect.poll(() => page.url()).toBe(PORTAL);
  await expect.poll(async () => await page.evaluate(() => localStorage.getItem('mi_leaders_expert_session'))).toBe(XP_TOKEN);
});

test('رابط دعوة مستعمل أو حلّ محله أحدث: رسالة الرابط لا «رمز غير صحيح»، والبريد معبّأ لطلب رمز', async ({ page }) => {
  await invited(page, { success: false, code: 'code', message: 'الرمز غير صحيح' });
  await expect(page.getByRole('alert')).toHaveText('رابط الدعوة استُخدم أو انتهى. ادخل ببريدك، ونرسل لك رمزًا.');
  await expect(page.getByLabel('البريد الإلكتروني')).toHaveValue('sara.harbi@example.org');
  await expect.poll(() => page.url()).toBe(PORTAL);
});

test('رابط دعوة تالف لا يُرسل للتحقق: رسالة واضحة ويُمسح من الشريط', async ({ page }) => {
  const calls = [];
  await page.route(/functions\/v1\/leaders-api/, async (route) => { calls.push(JSON.parse(route.request().postData() || '{}')); await route.fulfill({ json: { success: true } }); });
  await page.goto(`${PORTAL}#invite=sara.harbi%40example.org.short`);
  await expect(page.getByRole('alert')).toHaveText('رابط الدعوة غير مكتمل. ادخل ببريدك، ونرسل لك رمزًا.');
  await expect.poll(() => calls.filter((c) => c.action === 'xp.auth-verify').length).toBe(0);
  await expect.poll(() => page.url()).toBe(PORTAL);
});

// المرحلة 2 من تصور سهولة الاستخدام: «مطلوب منك الآن» ثم «راجع» قبل الأرقام، ولا طلب تعديل بملاحظة فارغة
test('«قرارات تنتظرك»: لا يُرسل طلب تعديل بملاحظة فارغة أو مسافات', async ({ page }) => {
  const calls = await mount(page, base);
  await page.goto(PORTAL);
  const review = page.getByRole('region', { name: /^قرارات تنتظرك/ });
  await expect(review).toBeVisible();
  await review.getByRole('button', { name: 'اقرأ' }).click();
  const ret = review.getByRole('button', { name: 'يحتاج تعديلًا' });
  await expect(ret).toBeDisabled();
  await expect(ret).toHaveAccessibleDescription(/اكتب ملاحظة/);
  await ret.click({ force: true });
  await review.getByRole('textbox').fill('   ');
  await expect(ret).toBeDisabled();
  await ret.click({ force: true });
  await expect.poll(() => calls.filter((c) => c.action === 'xp.review').length).toBe(0);
  await review.getByRole('textbox').fill('أضف مؤشرًا قابلًا للقياس');
  await expect(ret).toBeEnabled();
  await ret.click();
  await expect.poll(() => calls.find((c) => c.action === 'xp.review')).toMatchObject({ status: 'returned', feedback: 'أضف مؤشرًا قابلًا للقياس' });
  await expect.poll(() => calls.filter((c) => c.action === 'xp.review' && !String(c.feedback || '').trim()).length).toBe(0);
});

// رأس «صندوقك» جملة واحدة، والمرجع عروض في الشريط لكل عرض عنوانه
test('الرأس جملة واحدة، والعروض في العنوان وتعود بعد التحديث والرجوع', async ({ page }) => {
  await mount(page, base);
  await page.goto(PORTAL);
  await expect(page.getByTestId('xp-today-line')).toHaveText('لا قرار يحبس أحدًا الآن. ما بقي للقراءة والرد لا يستعجلك.');
  await expect(page.getByText('لا جلسات قادمة.')).toHaveCount(0);
  await page.getByTestId('xs-tab-sessions').click();
  await expect(page.getByText('لا جلسات قادمة.')).toBeVisible();
  await expect(page).toHaveURL(/[?&]view=sessions/);
  await page.reload();
  await expect(page.getByText('لا جلسات قادمة.')).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId('xp-today-line')).toBeVisible();
});

// المظهر على الحاسوب في قائمة «حسابي»، وعلى الهاتف في قائمة الترويسة نفسها بلا طيّ ثانٍ
async function openTheme(page) {
  await openAccountMenu(page);
  if (page.viewportSize().width > 1023) await page.getByTestId('xp-account').locator('summary').click();
  await expect(page.getByRole('radiogroup', { name: 'المظهر' })).toBeVisible();
}

for (const width of [320, 1280]) {
  test(`المظهر الداكن بما يختاره المستخدم (${width}px): يُحفظ، ويُطبَّق قبل أول رسم بعد التحديث، ولا تمرير أفقي`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await mount(page, base);
    await page.goto(PORTAL);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await openTheme(page);
    const theme = page.getByRole('radiogroup', { name: 'المظهر' });
    // مفاتيح الأسهم: محطة Tab واحدة، والسهم ينقل الاختيار (RTL: الأيسر هو التالي)
    await theme.getByRole('radio', { name: /فاتح/ }).focus();
    await page.keyboard.press('ArrowLeft');
    await expect(theme.getByRole('radio', { name: /داكن/ })).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('meta[name="color-scheme"]')).toHaveAttribute('content', 'dark');
    await expect.poll(() => page.evaluate(() => localStorage.getItem('mi_leaders_xp_theme'))).toBe('dark');
    // بعد التحديث: سكربت الإقلاع يضع الداكن قبل تحميل التطبيق، فلا وميض فاتح
    await page.reload({ waitUntil: 'commit' });
    await page.waitForSelector('html[data-theme="dark"]', { state: 'attached', timeout: 5000 });
    await expect(page.getByRole('heading', { name: 'أهلًا د. سارة الحربي' })).toBeVisible();
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(7, 19, 26)');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    // «حسب الجهاز» يتبع إعداد الجهاز
    await page.emulateMedia({ colorScheme: 'light' });
    await openTheme(page);
    await page.getByRole('radio', { name: /حسب الجهاز/ }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    // Escape يغلق القائمة
    await page.keyboard.press('Escape');
    await expect(page.getByRole('radiogroup', { name: 'المظهر' })).toBeHidden();
  });
}
