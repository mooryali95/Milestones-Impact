// رئيسية الإدارة (التصميم المعتمد 2026-12-24): مشهد بعدد ما ينتظر وفعل بارز واحد و«القائمة الكاملة» بجواره، ثم سطر لكل نوع يفتح طابوره
// وتقدم الدفعات، وفي العمود الجانبي «اليوم» و«انتبه إلى» جملة وفعل لكل أمر. وما خرج منها إلى بيته: القائمة الكاملة بعروضها، والمتوقفون وتذكيرهم، ونتائج الدفعات في التحليل العام،
// وطابور الخبراء في الخبراء، ودفعة جديدة وإضافة المشاركين في البحث. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { guardDesign } from './support/design-guard.js';

guardDesign(test, { on: /#\/leaders\/(overview|waiting|stuck)/, within: '#screen-dashboard' });

const BASE = 'http://localhost:4303/';
const ago = (m) => new Date(Date.now() - m * 60e3).toISOString();
const opsGreen = () => ({
  success: true, at: ago(0),
  mail: { key: true, cap: 80, sent: 12, codes: { sent: 9, failed: 0, blocked: 0 }, code_streak: { count: 0, since: null, last_at: ago(3), last_ok_at: ago(3), open: false }, failed_24h: 0, blocked_24h: 0, queue: { waiting: 0, oldest_minutes: 0 } },
  slack: { configured: true, missing: [], readable: true, ok_at: ago(4), error_at: null, error: null },
  alerts: { email: true, webhook: true },
});
const healthOk = { success: true, readiness: [{ key: 'baseline', ok: true, where: 'assessment', label: 'القياس القبلي' }], pending_migrations: [], migrations_ledger: true, missing_secrets: [], mail: { today: 3, cap: 80 } };
const item = (id, days, late, kind = 'approval') => ({ kind, kind_ar: kind === 'approval' ? 'اعتماد مسار' : 'طلب رعاية', id, title: `بند ${id}`, sub: '', at: ago(days * 1440), days, late, to: { tab: 'participants', id } });
const inbox = {
  success: true, total: 3, late: 1, skipped: [], counts: { approval: 2, sponsor: 1 },
  items: [item('a', 9, true), item('b', 8, false, 'sponsor'), item('c', 1, false)],
};
const overview = { success: true, total: 10, by_status: { placed: 1, enrolled: 3, pending_approval: 2 }, metrics: { registered: 10, approved: 4, started: 3, in_program: 4, awaiting_approval: 2, awaiting_admin: 3 }, pending_reviews: 0, matrix: {}, overall: { beginner: 2, intermediate: 1, advanced: 0 }, top_tracks: [], tracks_used: 0 };

const sus = { success: true, ready: true, summary: { min_n: 5, target: 68, roles: [{ role: 'participant', role_ar: 'المشارك', n: 2, mean: 71, median: 70, met: false }] }, comments: [] };

async function setup(page, { health = healthOk, role = 'super_admin', replies: over = {}, hold = null, contacts = [] } = {}) {
  const calls = [];
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    // hold: يؤخر رد صحة البريد لاختبار ما قبل وصوله
    if (hold && b.action === 'admin.ops-health') await hold;
    const replies = {
      'admin.ops-health': opsGreen(), 'admin.health': health, 'admin.inbox': inbox, 'admin.overview': overview,
      'admin.reviews': { success: true, pending_approval: [], submitted: [] }, 'admin.orgs': { success: true, orgs: [], unassigned: {} },
      'admin.insight': { success: false, message: 'لا رؤية في هذا الاختبار' },
      'admin.programs': { success: true, programs: [], cohorts: [], organizations: [] }, 'admin.sus': sus,
      // رد ناجح يقول صراحة إن لا متوقف: الرد بلا عدد يُعرض «تعذّرت القراءة»
      'admin.scorecard': { success: true, cohorts: [], stuck: [], stuck_total: 0, listed_total: 0 },
      ...over,
    };
    await route.fulfill({ json: replies[b.action] ?? { success: true } });
  });
  await page.goto(BASE);
  await page.evaluate((r) => {
    sessionStorage.clear();
    sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'هند', email: 'a@x.com', role_id: r }, ts: Date.now() }));
  }, role);
  await page.goto(`${BASE}#/leaders/overview`);
  await page.reload();
  return calls;
}
const strip = (page) => page.getByRole('region', { name: 'انتبه إلى' });
const stage = (page) => page.locator('.home-stage');
const queue = (page) => page.getByRole('region', { name: 'ما ينتظرك', exact: true });
const find = async (page, q) => { await page.getByRole('button', { name: /ابحث أو أضف/ }).click(); await page.getByRole('combobox', { name: 'البحث الشامل' }).fill(q); return page.getByRole('listbox'); };

test('الرأس: التحية باسم المدير والتاريخ، وفعل بارز واحد، وحين يسلم كل شيء يُقال ولا بطاقة مجال هنا', async ({ page }) => {
  await setup(page, { replies: { 'admin.platform-health': { success: true, level: 'ok', checks: [{ key: 'cron', label: 'المهمة الساعية', level: 'ok', line: 'تعمل', remedy: '' }] } } });
  await expect(stage(page)).toContainText(/(صباح|مساء) الخير، هند/);
  await expect(stage(page)).toContainText(/\d{4}/);
  await expect(stage(page).getByRole('heading', { name: '3 قرارات تنتظرك' })).toBeVisible();
  await expect(page.locator('.home-gold')).toHaveCount(1);
  await expect(page.getByRole('region', { name: 'تقدم الدفعات' })).toBeVisible();
  await expect(strip(page)).toHaveCount(0);
  // البطاقات في بيوتها: لا صحة بريد ولا جاهزية ولا أدوات تجربة ولا نبض دفعات ولا جداول هنا
  for (const sel of ['#ops-health', '.la-ready', '.ph-card', '#today-tools', '.today-pulse', '.today-health', '.home .la-card', '.home table']) await expect(page.locator(sel), sel).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'افتح الحساب التجريبي' })).toHaveCount(0);
});

test('الخلل سطر لكل مشكلة برابط إلى مكان إصلاحها، الأشد أولًا', async ({ page }) => {
  await setup(page, { health: { ...healthOk, missing_secrets: ['LEADERS_CERT_SIGNING_KEY'], readiness: [{ key: 'baseline', ok: true, label: 'أ' }, { key: 'certificate', ok: false, where: 'certs', label: 'الشهادة بلا موقّع' }] },
    replies: { 'admin.platform-health': { success: true, level: 'bad', checks: [{ key: 'migrations', label: 'ترحيلات القاعدة', level: 'bad', line: '1 لم يُطبَّق', remedy: 'x' }, { key: 'cron', label: 'المهمة الساعية', level: 'ok', line: 'تعمل' }] } } });
  const rows = strip(page).locator('li');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText('ترحيلات القاعدة: 1 لم يُطبَّق');
  await expect(rows.nth(0)).toHaveClass(/bad/);
  await expect(strip(page)).toContainText('جاهزية الإطلاق 1 من 2');
  await expect(strip(page)).toContainText('حالة النظام تحتاج انتباهًا');
  // روابط تنقُّل لا أفعال: لا زر في الشريط
  await expect(strip(page).getByRole('button')).toHaveCount(0);
  // المرحلة 8: الرابط يسمّي المكان ويقود إلى مرساته في صحة المنصة، فيُركَّز البند نفسه
  await rows.filter({ hasText: 'جاهزية الإطلاق' }).getByRole('link', { name: /افتح جاهزية الإطلاق/ }).click();
  await expect(page).toHaveURL(/#\/leaders\/health#ph-launch$/);
  await expect(page.getByRole('region', { name: 'جاهزية الإطلاق', exact: true })).toContainText('1 من 2');
  await expect(page.locator('#ph-launch')).toBeFocused();
  await page.goto(`${BASE}#/leaders/overview`);
  await expect(strip(page).locator('li[data-key="ph-migrations"] a')).toHaveAttribute('href', '#/leaders/health#ph-check-migrations');
});

test('خمسة أسطر ثم «وأمر آخر» إلى صحة المنصة، وعطل البريد يقود إلى قسم «البريد»', async ({ page }) => {
  const checks = ['a', 'b', 'c', 'd', 'e'].map((k) => ({ key: k, label: `فحص ${k}`, level: 'warn', line: 'يحتاج انتباهًا' }));
  const amber = opsGreen();
  amber.mail.sent = 78;
  await setup(page, { replies: { 'admin.platform-health': { success: true, level: 'warn', checks }, 'admin.ops-health': amber } });
  await expect(strip(page).locator('li')).toHaveCount(5);
  await expect(strip(page).getByRole('link', { name: /وأمر آخر/ })).toHaveAttribute('href', '#/leaders/health');
  await expect(strip(page).locator('li[data-key^="ops-"] a')).toHaveAttribute('href', '#/leaders/mailcenter');
});

test('لا «سليم» عما لم يُقرأ: الصندوق المتعذر يُقال في المشهد ويُعاد، وحالة النظام المتعذرة سطر باسمه', async ({ page }) => {
  const calls = await setup(page, { health: { success: false, message: 'x' }, replies: { 'admin.inbox': { success: false, message: 'تعذّر الصندوق' } } });
  await expect(strip(page)).toContainText('تعذّرت قراءة حالة النظام');
  await expect(stage(page).getByRole('heading', { name: 'تعذّرت قراءة ما ينتظرك' })).toBeVisible();
  await expect(stage(page)).toContainText('تعذّر الصندوق');
  await expect(stage(page)).not.toContainText('لا شيء ينتظر');
  await expect(queue(page)).toHaveCount(0);
  const n = calls.filter((c) => c.action === 'admin.inbox').length;
  await stage(page).getByRole('button', { name: 'حاول مرة أخرى' }).click();
  await expect.poll(() => calls.filter((c) => c.action === 'admin.inbox').length).toBeGreaterThan(n);
});

test('النوع المتعذر يعلّم العدد «على الأقل» ويُسمّى، والنوع الذي بلغ حده بعلامته', async ({ page }) => {
  await setup(page, { replies: { 'admin.inbox': { ...inbox, skipped: ['sponsor'], capped: ['approval'] } } });
  await expect(stage(page).getByRole('heading')).toHaveText('3+ قرارات تنتظرك');
  await expect(queue(page)).toContainText('تعذّرت قراءة: طلبات الرعاية');
  const v = queue(page).locator('li[data-kind="approval"] bdi');
  await expect(v).toHaveText('2+');
  await expect(v).toHaveAttribute('dir', 'ltr');
});

test('المراقب: «عرض فقط»، بلا اعتماد ولا «دفعة جديدة» في البحث، ويرى حالة النظام وحدها بلا أزرار', async ({ page }) => {
  const calls = await setup(page, { role: 'viewer', health: { ...healthOk, missing_secrets: ['X'], readiness: [{ key: 'c', ok: false, label: 'ناقص' }] } });
  await expect(stage(page)).toContainText('عرض فقط');
  await expect(stage(page).getByRole('link', { name: 'اعرض الأقدم' })).toBeVisible();
  await expect(strip(page).locator('li')).toHaveCount(1);
  await expect(strip(page)).toContainText('حالة النظام');
  await expect(strip(page).getByRole('button')).toHaveCount(0);
  await expect(queue(page).getByRole('button')).toHaveCount(0);
  expect(calls.some((c) => c.action === 'admin.approve-bulk')).toBe(false);
  const list = await find(page, 'دفع');
  await expect(list.getByRole('option', { name: /البرامج والدفعات/ })).toBeVisible();
  await expect(list.getByRole('option', { name: /دفعة جديدة/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
});

test('سطر لكل نوع بعدده وعمر أقدمه، و«ابدأ بالأقدم» يفتح المتأخر نفسه، والرجوع إلى الرئيسية ظاهر', async ({ page }) => {
  const calls = await setup(page);
  const rows = queue(page).locator('li');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('اعتماد المسارات');
  await expect(rows.nth(0)).toContainText('أقدمها منذ 9 أيام');
  await expect(rows.nth(0)).toContainText('واحدة متأخرة');
  await expect(rows.nth(1)).toContainText('بند b، منذ 8 أيام');
  await expect(rows.nth(1)).not.toContainText('متأخر');
  // admin.today يُطلب مرة واحدة مع الصفحة ولا يتبعه طلب ثانٍ
  await expect.poll(() => calls.filter((c) => c.action === 'admin.today').length).toBe(1);
  await page.waitForTimeout(800);
  await expect.poll(() => calls.filter((c) => c.action === 'admin.today').length).toBe(1);
  await stage(page).getByRole('link', { name: 'ابدأ بالأقدم' }).click();
  await expect(page).toHaveURL(/#\/leaders\/review\?kind=approval&item=a$/);
  await page.locator('.rvw').getByRole('button', { name: 'الرئيسية', exact: true }).click();
  await expect(page).toHaveURL(/#\/leaders\/overview$/);
  await queue(page).getByRole('link', { name: 'طلبات الرعاية' }).click();
  await expect(page).toHaveURL(/#\/leaders\/review\?kind=sponsor/);
});

test('القائمة الكاملة: كل بند باسمه، وعرضا المتأخر وما جاوز 7 أيام في الرابط، والعودة منها وإليها', async ({ page }) => {
  await setup(page);
  await stage(page).getByRole('link', { name: 'القائمة الكاملة' }).click();
  await expect(page).toHaveURL(/#\/leaders\/waiting$/);
  const list = page.locator('.wt-list li');
  const at = page.getByRole('group', { name: 'منذ متى' });
  await expect(list).toHaveCount(3);
  await expect(page.getByRole('heading', { name: '3 قرارات تنتظرك' })).toBeVisible();
  await at.getByRole('button', { name: 'المتأخر 1' }).click();
  await expect(list).toHaveCount(1);
  await expect(list).toContainText('بند a');
  await expect(page).toHaveURL(/view=late$/);
  await expect(page.getByRole('status').filter({ hasText: 'يُعرض المتجاوز للمهلة وحده' })).toBeVisible();
  await at.getByRole('button', { name: 'أكثر من 7 أيام 2' }).click();
  await expect(list).toHaveCount(2);
  await expect(at.getByRole('button', { name: /المتأخر/ })).toHaveAttribute('aria-pressed', 'false');
  await at.getByRole('button', { name: /كلها/ }).click();
  await expect(list).toHaveCount(3);
  // ما يُفتح منها يعود إليها، ومنها إلى الرئيسية برابط ظاهر، وعدد المتأخر في المشهد يفتحها على عرضه
  await list.first().getByRole('button').first().click();
  await expect(page).toHaveURL(/#\/leaders\/review\?/);
  await page.getByRole('button', { name: 'القائمة الكاملة', exact: true }).click();
  await expect(page).toHaveURL(/#\/leaders\/waiting$/);
  await page.locator('.stg-back').click();
  await stage(page).getByRole('link', { name: 'واحد منها تأخر' }).click();
  await expect(page).toHaveURL(/#\/leaders\/waiting\?view=late$/);
  await expect(list).toHaveCount(1);
});

test('التحليل الكامل: بطاقاته في «الأثر والتحليل» لا هنا، و«في البرنامج» يفتح قائمتهم', async ({ page }) => {
  const calls = await setup(page, { replies: { 'admin.scorecard': { success: true, cohorts: [{ cohort_id: 'c1', name: 'الدفعة الأولى', org: 'جهة أ', members: 11, stage: 'enrolled', stage_ar: 'بدأت دفعته', completion: null, initiatives: { submitted: 0, approved: 0 }, impact: null, rater: null, attendance: null, stuck: 0, stages: { registered: 1, placed: 2, enrolled: 5, out: 3 } }], stuck: [], stuck_total: 0 } } });
  await expect(page.getByRole('heading', { name: 'المستوى العام' })).toHaveCount(0);
  const coh = page.getByRole('region', { name: 'تقدم الدفعات' });
  const c1 = coh.locator('li[data-cohort="c1"]');
  await expect(c1).toContainText('الدفعة الأولى، جهة أ');
  await expect(c1).toContainText('7 من 8 اعتُمد مسارهم');
  await coh.getByRole('link', { name: 'التحليل الكامل' }).click();
  await expect(page).toHaveURL(/#\/leaders\/analytics$/);
  const an = page.getByRole('region', { name: 'مسار المشاركين' });
  await expect(an.getByRole('heading', { name: 'الحالات' })).toBeVisible();
  await expect(page.locator('summary', { hasText: 'تعريفات الأرقام' })).toBeVisible();
  // المستويات وسهولة الاستخدام في تبويبيهما من الصفحة نفسها، والرجوع يعيد المسار
  await page.getByRole('group', { name: 'أقسام الأثر والتحليل' }).getByRole('button', { name: 'المستويات' }).click();
  await expect(page).toHaveURL(/#\/leaders\/analytics\?tab=levels$/);
  await expect(page.getByRole('heading', { name: 'المستوى العام' })).toBeVisible();
  await page.getByRole('group', { name: 'أقسام الأثر والتحليل' }).getByRole('button', { name: 'آراء المشاركين' }).click();
  await expect(page.getByRole('region', { name: 'سهولة الاستخدام (SUS)' })).toContainText('المشارك');
  await page.goBack();
  await page.goBack();
  await expect(an.getByRole('heading', { name: 'الحالات' })).toBeVisible();
  // محدد الجهة يسري على طلب النظرة العامة نفسه
  await page.getByLabel('الجهة', { exact: true }).selectOption('none');
  await expect.poll(() => calls.some((c) => c.action === 'admin.overview' && c.org === 'none')).toBe(true);
  await an.locator('[data-metric="in_program"]').getByRole('link', { name: 'اعرضهم' }).click();
  // الجهة المختارة تنتقل مع القائمة، فالعدد الظاهر هو عدد من تعرضهم
  await expect(page).toHaveURL(/#\/leaders\/participants\?view=inprogram&org=none$/);
});

test('«ابحث أو أضف»: أضف مشاركين ودفعة جديدة يفتحان مكانيهما من أي صفحة', async ({ page }) => {
  await setup(page);
  // القائمة الفارغة تعرض الإضافتين أولًا
  await page.getByRole('button', { name: /ابحث أو أضف/ }).click();
  await expect(page.getByRole('option').nth(0)).toContainText('دفعة جديدة');
  await page.getByRole('option').nth(1).click();
  await expect(page).toHaveURL(/#\/leaders\/participants$/);
  await (await find(page, 'دفعة جديدة')).getByRole('option').first().click();
  await expect(page).toHaveURL(/#\/leaders\/programs/);
  // يفتح معالج الدفعة نفسه، لا قائمة البرامج وحدها
  await expect(page.getByRole('dialog', { name: 'دفعة جديدة' })).toBeVisible();
});

// ── المرحلة 3ب: التنبيهات ونبض الدفعات ──
const desk = {
  success: true, skipped: [], unchecked: [], pulse_known: true, waiting_partial: false,
  alerts: [
    { kind: 'seats_full', severity: 'bad', id: 'seats:o1', target: { tab: 'orgs', id: 'o1' }, text: 'مقاعد «جهة الشمال» ممتلئة (10 من 10): التسجيلات التالية تنتظر قرار الرعاية' },
    { kind: 'cohort_no_session', severity: 'warn', id: 'cohort:c2', target: { tab: 'programs', id: 'c2' }, text: 'دفعة «دفعة الربيع» جارية ولا جلسة لها في الأيام الـ14 القادمة' },
    { kind: 'expert_over', severity: 'warn', id: 'expert:e1', target: { tab: 'experts', id: 'e1' }, text: '«سارة» فوق طاقته: 5 إسنادات و3 ساعات أسبوعيًا' },
  ],
  pulse: [
    { id: 'c1', name: 'دفعة الخريف', org: 'جهة الشمال', readiness: { missing: 2, total: 8, summary: 'بقي بندان' }, next_at: ago(-3 * 1440), handbook: false, waiting: 4 },
    { id: 'c2', name: 'دفعة الربيع', org: null, readiness: { missing: 0, total: 8, summary: 'مكتملة الإعداد' }, next_at: null, handbook: false, waiting: 0 },
  ],
};


test('3ب: كل تنبيه جملة وفعل إلى ملفه، في العمود بجوار ما ينتظر القرار وعلى الهاتف بعده', async ({ page }) => {
  await setup(page, { replies: { 'admin.today': desk } });
  const alerts = strip(page);
  await expect(alerts.locator('li')).toHaveCount(3);
  await expect(alerts.locator('li').first()).toHaveClass(/bad/);
  // ما ينتظر القرار أولًا في القراءة، والتنبيهات بجواره في العمود الجانبي لا فوقه
  const order = await page.evaluate(() => ['.home-stage', '.home-queue', '.home-att'].map((q) => [...document.querySelectorAll('.home *')].indexOf(document.querySelector(q))));
  expect(order.every((y, i) => y >= 0 && (i === 0 || y > order[i - 1]))).toBe(true);
  await expect(page.getByRole('complementary', { name: 'اليوم وما يحتاج الانتباه' }).getByRole('region', { name: 'انتبه إلى' })).toBeVisible();
  const box = (q) => page.locator(q).boundingBox();
  const [q1, a1] = [await box('.home-queue'), await box('.home-att')];
  expect(a1.x + a1.width).toBeLessThanOrEqual(q1.x);
  // الهاتف عمود واحد: المشهد، فما ينتظر، فالتنبيهات، فالدفعات
  const size = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(async () => {
    const tops = [];
    for (const q of ['.home-stage', '.home-queue', '.home-att', '.home-coh']) tops.push((await box(q)).y);
    return tops.every((y, i) => i === 0 || y > tops[i - 1]);
  }).toBe(true);
  await page.setViewportSize(size);
  await alerts.locator('li', { hasText: 'مقاعد «جهة الشمال» ممتلئة' }).getByRole('link', { name: /افتح ملف الجهة/ }).click();
  await expect(page).toHaveURL(/#\/leaders\/orgs\/o1$/);
  await page.goto(`${BASE}#/leaders/overview`);
  await strip(page).locator('li', { hasText: 'سارة' }).getByRole('link').click();
  await expect(page).toHaveURL(/#\/leaders\/experts\/e1$/);
});

test('3ب: بلا تنبيه لا سطر ولا تعذّر، ونبض الدفعات في ملف كل دفعة لا هنا', async ({ page }) => {
  await setup(page, { replies: { 'admin.today': { ...desk, alerts: [] } } });
  // لا أمر يحتاج الانتباه: لا قسم فارغ
  await expect(page.getByRole('region', { name: 'تقدم الدفعات' })).toBeVisible();
  await expect(strip(page)).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'نبض الدفعات' })).toHaveCount(0);
});

test('المتوقفون وطلبات التواصل ومتوقفو المصفوفة أسطر هنا بوجهاتها', async ({ page }) => {
  await setup(page, { replies: { 'admin.today': desk, 'admin.scorecard': { success: true, cohorts: [], stuck: [], stuck_total: 9 } } });
  await expect(strip(page).locator('li[data-key="stuck"]')).toContainText('9 مشاركين توقفوا');
  await expect(strip(page).getByRole('link', { name: 'اعرض الأسماء وأرسل التذكير' })).toHaveAttribute('href', '#/leaders/stuck');
  await expect(strip(page).locator('li').first()).toHaveClass(/bad/);
  // عدد متوقفي المصفوفة لا يُعرف قبل فتحها: لا سطر بلا عدد، وقائمتهم في صفحتها
  await expect(strip(page)).not.toContainText('مصفوفة التأثير');
});

test('3ب: المصدر المتعذر سطر خافت بأسمائه وما لم يُفحص، وحدث القرار يعيد الطلب مرة', async ({ page }) => {
  const calls = await setup(page, { replies: { 'admin.today': { ...desk, alerts: [desk.alerts[0]], skipped: ['experts', 'inbox'], unchecked: ['expert_over'] } } });
  const note = strip(page).getByRole('status');
  await expect(note).toContainText('تعذّرت قراءة: حِمل الخبراء، صندوق القرارات');
  await expect(note).toContainText('لم يُفحص: خبير فوق طاقته');
  await expect.poll(() => calls.filter((c) => c.action === 'admin.today').length).toBe(1);
  await page.evaluate(() => window.dispatchEvent(new Event('mi:pending')));
  await expect.poll(() => calls.filter((c) => c.action === 'admin.today').length).toBe(2);
  await page.waitForTimeout(800);
  await expect.poll(() => calls.filter((c) => c.action === 'admin.today').length).toBe(2);
});

test('3ب: admin.today متعذر كله: سطر خافت يقول إنه لم يُقرأ، والمكتب قائم', async ({ page }) => {
  await setup(page, { replies: { 'admin.today': { success: false, message: 'x' } } });
  // المرحلة 8: خطأ القسم بـrole=alert وزر إعادة، لا سطر خافت ولا Spinner عام
  const err = strip(page).getByRole('alert');
  await expect(err).toContainText('تعذّرت قراءة التنبيهات الآن');
  await expect(strip(page).getByRole('status')).toHaveCount(0);
  await expect(err.getByRole('button', { name: 'حاول مرة أخرى' })).toBeVisible();
  await expect(queue(page).locator('li')).toHaveCount(2);
});

test('3ب: العاجل يُقرأ «عاجل»، والقائمة بدورها الصريح', async ({ page }) => {
  await setup(page, { replies: { 'admin.today': desk } });
  const alerts = strip(page);
  await expect(alerts.getByRole('list')).toHaveAttribute('role', 'list');
  await expect(alerts.locator('li').first()).toContainText(/^عاجل: مقاعد «جهة الشمال»/);
  await expect(alerts.locator('li', { hasText: 'سارة' })).not.toContainText('عاجل');
});

// نبض الدفعات انتقل من المكتب إلى «البرامج والدفعات» (تصور تبويبات الإدارة 2026-11-24) برد admin.today نفسه
test('نبض الدفعات في عمود كل دفعة: أقرب جلسة وما ينتظر قرارًا، ورابط إلى التنبيهات', async ({ page }) => {
  const cohort = (id, name, organization_id) => ({ id, name, organization_id, status: 'running', starts_on: ago(20 * 1440).slice(0, 10), members: 4 });
  await setup(page, { replies: { 'admin.today': desk, 'admin.programs': { success: true, programs: [], organizations: [{ id: 'o1', name: 'جهة الشمال', status: 'active' }], cohorts: [cohort('c1', 'دفعة الخريف', 'o1'), cohort('c2', 'دفعة الربيع', null)] } } });
  await expect(page.locator('[data-cohort]')).toHaveCount(0);
  await page.goto(`${BASE}#/leaders/programs`);
  const autumn = page.locator('[data-cohort="c1"]'), spring = page.locator('[data-cohort="c2"]');
  await expect(autumn).toContainText('جهة الشمال');
  await expect(autumn).toContainText('أقرب جلسة');
  await expect(autumn).toContainText('4 أعمال تنتظر قرارًا');
  await expect(autumn).toContainText(/بقي .* للجاهزية/);
  await expect(spring).toContainText('لا جلسة مؤرخة');
  await expect(spring).not.toContainText('قرارًا');
  await expect(page.getByRole('link', { name: 'دفعات تحتاج انتباهك في الرئيسية' })).toHaveAttribute('href', '#/leaders/overview');
  await autumn.getByRole('button', { name: 'دفعة الخريف', exact: true }).click();
  await expect(page).toHaveURL(/#\/leaders\/programs\/c1$/);
});

// صف نتائج الدفعة وقائمة التعثر وطابور الخبراء (تصور لوحة الإدارة 2026-12-14، المراحل 2 و3 و4): العرض من الخادم، و«لم يُقس بعد»
// بدل الصفر، وعدد المتعثرين يصفّي القائمة على دفعته، والتذكير بمعاينة الخادم نفسها (admin.nudge-preview ثم admin.nudge)
test('نتائج الدفعات في «الأثر والتحليل» بروابط مصادرها، و«المتوقفون» تذكّر ما على المشارك وحده، وما ينتظر قرار كل خبير في سطره', async ({ page }) => {
  const cohorts = [
    { cohort_id: 'c1', name: 'الدفعة الأولى', org: 'جهة أ', members: 6, stage: 'enrolled', stage_ar: 'بدأت دفعته', completion: { pct: 83, late: 1, members: 6 }, initiatives: { submitted: 4, approved: 2 }, impact: null, rater: null, attendance: { pct: 75, held: 2 }, stuck: 2 },
    { cohort_id: 'c2', name: 'الدفعة الثانية', org: null, members: 3, stage: 'profile', stage_ar: 'يكمل الملف', completion: null, initiatives: { submitted: 0, approved: 0 }, impact: { delta: 5.2, n: 3 }, rater: null, attendance: null, stuck: 1 },
  ];
  const stuck = [
    { participant_id: 'p1', name: 'سارة', cohort_id: 'c1', cohort: 'الدفعة الأولى', reason: 'approval', days: 9, owner: 'admin', remindable: false, stopped: false },
    { participant_id: 'p2', name: 'خالد', cohort_id: 'c1', cohort: 'الدفعة الأولى', reason: 'profile', days: 15, owner: 'participant', remindable: true, stopped: true, quiet_days: 15 },
    { participant_id: 'p3', name: 'منى', cohort_id: 'c2', cohort: 'الدفعة الثانية', reason: 'assessment_todo', days: 12, owner: 'participant', remindable: true, stopped: true, quiet_days: 12 },
  ];
  const calls = await setup(page, { replies: {
    'admin.scorecard': { success: true, cohorts, stuck, stuck_total: 2, listed_total: 3 },
    'admin.expert-backlog': { success: true, experts: [{ id: 'e1', name: 'د. ليلى', open: 4, oldest_days: 11, overdue: 2 }] },
    'admin.experts': { success: true, committees: [], experts: [{ id: 'e1', full_name: 'د. ليلى', email: 'l@x.com', roles: ['coach'], dimensions: [], levels: [], sectors: [], committees: [], status: 'active', created_at: '2026-10-01' }] },
    'admin.expert-requests': { success: true, requests: [] },
    'admin.nudge-preview': { success: true, count: 1, skipped: [], groups: [{ key: 'profile', stage: 'الملف', step: '', sample: 'نص', people: [{ id: 'p2', name: 'خالد', step: '', days: 15, last: null }] }] },
    'admin.nudge': { success: true, sent: 1, skipped: {} },
  } });
  await page.goto(`${BASE}#/leaders/analytics`);
  const board = page.getByRole('table', { name: /نتائج الدفعات/ });
  await expect.poll(() => board.locator('tbody tr').count()).toBe(2);
  const c1 = board.locator('tr[data-cohort="c1"]');
  await expect(c1.locator('[data-k="impact"]')).toHaveText('لم يُقس بعد');
  await expect(board.locator('tr[data-cohort="c2"] [data-k="impact"]')).toContainText('+5.2 نقطة');
  await expect(c1.locator('[data-k="completion"] a')).toHaveAttribute('href', '#/leaders/progress?cohort=c1');
  await expect(c1.locator('[data-k="stage"] a')).toHaveAttribute('href', '#/leaders/insight?cohort=c1');
  const list = page.locator('#stuck-list');
  await c1.locator('[data-k="stuck"] a').click();
  await expect(page).toHaveURL(/#\/leaders\/stuck\?cohort=c1$/);
  // المتوقف من خطوته عليه ومضت المهلة؛ ومن ينتظر الإدارة في تبويبه بلا تحديد
  await expect.poll(() => list.locator('.dy-list > li').count()).toBe(1);
  await page.getByRole('button', { name: /^عند الإدارة/ }).click();
  await expect(list.locator('li[data-reason="approval"]')).toHaveCount(1);
  await expect(list.locator('li[data-reason="approval"] input')).toHaveCount(0);
  await page.getByRole('button', { name: /^المتوقفون/ }).click();
  await list.getByRole('checkbox', { name: 'اختر خالد' }).check();
  await page.getByRole('region', { name: 'أفعال المحددين' }).getByRole('button', { name: /^ذكّر/ }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('button', { name: 'أرسل تذكيرًا واحدًا' }).click();
  await expect.poll(() => calls.filter((c) => c.action === 'admin.nudge').length).toBe(1);
  expect(calls.find((c) => c.action === 'admin.nudge').participant_ids).toEqual(['p2']);
  await expect(dlg.getByRole('status')).toContainText('أُرسل 1');
  await dlg.getByRole('button', { name: 'إغلاق' }).click();
  await list.getByRole('combobox', { name: 'الدفعة' }).selectOption('');
  await expect.poll(() => list.locator('.dy-list > li').count()).toBe(2);
  await page.locator('.stg-back').click();
  await expect(page).toHaveURL(/#\/leaders\/overview$/);
  await page.goto(`${BASE}#/leaders/experts`);
  // ما ينتظر قرار الخبير في سطره من القائمة، وجملته في رأس الصفحة
  await expect(page.locator('.xn-rows [data-expert="e1"]')).toContainText('4 أعمال تنتظر قراره، أقدمها منذ 11 يومًا');
  await expect(page.getByRole('button', { name: 'عملان متأخران عند الخبراء' })).toBeVisible();
});

// سلّم الملكية (inbox-ladder.js): ما عند المراجع أو المشرف في «عند غيرك» تحت الصندوق، خارج كل عدد، ويُفتح إلى وجهته
test('«عند غيرك»: ظاهر بصاحبه وموعد وصوله، خارج الأعداد والعدّادات، ويُفتح كبنود الصندوق', async ({ page }) => {
  const away = (id, days, owner, holder_ar, left, kind = 'model_gate', tab = 'participants') => ({ kind, kind_ar: 'x', id, title: `قائد ${id}`, sub: '', at: ago(days * 1440), days, owner, holder_ar, overdue: owner === 'supervisor', reaches_at: left == null ? null : ago(-left * 1440 + 60), to: { tab, id } });
  const items = [away('s1', 5, 'supervisor', 'عند المشرف العام', 2), away('r1', 1, 'reviewer', 'عند خالد العتيبي', 6), ...['r2', 'r3', 'r4', 'r5'].map((k) => away(k, 12, 'reviewer', 'عند خالد العتيبي', null, 'model'))];
  await setup(page, { replies: { 'admin.inbox': { ...inbox, by_tab: { participants: { n: 2, late: 1 }, orgs: { n: 1, late: 0 } }, elsewhere: { items, total: 6, counts: { model_gate: 2, model: 4 }, by_owner: { reviewer: 5, supervisor: 1 } } } } });
  await expect(stage(page).getByRole('heading')).toHaveText('3 قرارات تنتظرك');
  await expect(page.locator('.side-menu').getByRole('button', { name: /^الرئيسية/ })).toContainText('3 بانتظارك');
  await queue(page).getByRole('link', { name: /عند المراجعين 5/ }).click();
  await expect(page).toHaveURL(/#\/leaders\/waiting\?view=away$/);
  await expect(page.locator('#inbox-h')).toHaveText('3 قرارات تنتظرك');
  const g = page.getByRole('region', { name: /^عند غيرك/ });
  await expect(g).toBeFocused();
  await expect(g.getByRole('listitem')).toHaveCount(5);
  await expect(g.getByRole('listitem').first()).toContainText('عند المشرف العام، تجاوز مهلته، يصل الإدارة بعد يومين');
  await g.getByRole('button', { name: 'اعرض الكل (6)' }).click();
  await expect(g.getByRole('listitem')).toHaveCount(6);
  await g.getByRole('button', { name: 'قائد r1' }).click();
  await expect(page).toHaveURL(/#\/leaders\/participants\/r1$/);
});

test('طلبات التواصل سطر واحد في «انتبه إلى» يقول كم تأخر ويفتح كل ما عدّه، والدفعة المعلّقة سطر في الطابور يفتح صفحتها', async ({ page }) => {
  const contacts = [
    { id: 'c1', name: 'أ', status: 'read', created_at: ago(9 * 1440), product: 'MI-LEADERS' },
    { id: 'c2', name: 'ب', status: 'new', created_at: ago(0), product: 'MI-LEADERS' },
  ];
  const held = { kind: 'payment_held', kind_ar: 'عملية دفع وصل مالها ولم يُفتح بها شيء', id: 'pay3', title: 'نورة سالم', sub: 'المدفوع 50.00 USD والمطلوب 99.00 USD', at: ago(3 * 1440), days: 3, late: true, to: { tab: 'payments', page: true, id: 'pay3' } };
  await setup(page, { contacts, replies: { 'admin.inbox': { success: true, total: 4, late: 2, skipped: [], counts: { approval: 2, sponsor: 1, payment_held: 1 }, items: [held, ...inbox.items] } } });
  // ما في وقته لا يخفيه المتأخر: العدد كله والمتأخر منه في السطر نفسه
  await expect(strip(page).locator('li[data-key^="contacts"]')).toHaveCount(1);
  await expect(strip(page).locator('li[data-key="contacts"]')).toContainText('طلبا تواصل، واحد تأخر');
  await expect(queue(page)).toContainText('عمليات دفع معلّقة');
  if (process.env.SHOTS_DIR) { await page.setViewportSize({ width: 1440, height: 900 }); await page.waitForTimeout(1500); await page.screenshot({ path: `${process.env.SHOTS_DIR}/home.png` }); }
  await strip(page).getByRole('link', { name: 'رد الآن' }).click();
  await expect(page).toHaveURL(/#\/contacts\?status=open$/);
  // الوجهة تعرض ما عدّه السطر كله، لا المتأخر وحده
  const list = page.getByRole('list', { name: 'الطلبات' }).getByRole('button');
  await expect(list).toHaveCount(2);
});
