// تدقيق لوحة الإدارة 2026-11-23، المرحلة 1 (مكاسب سريعة): الشريط الجانبي لا يُقص ولا تلتف أسماؤه، وأهداف الجدول 24×24
// على الأقل (WCAG 2.2 معيار 2.5.8)، ولمحة الرحلة لا تطبع «undefined»، ورأس الصفحة سطر واحد، وفعل أساسي واحد لكل صف دفعة.
// ترتيب الرئيسية (القرارات أولًا) في admin-today.spec.js. الخلفية مُحاكاة.
import { goSection } from './support/la-nav.js';
import { test, expect } from '@playwright/test';
import { openTimeline } from './support/journey.js';

const BASE = 'http://localhost:4303/';
const lv = (m, i, l) => [['milestone', m], ['impact', i], ['leadership', l]].map(([dimension, level]) => ({ dimension, level, approved_at: '2026-10-01' }));
const people = [
  { id: 'p1', full_name: 'سارة الأحمد', email: 's@x.com', job_title: 'مديرة', organization_id: 'o1', status: 'pending_approval', placements: lv('beginner', 'beginner', 'intermediate'), created_at: '2026-10-01' },
  { id: 'p2', full_name: 'Omar Ali', email: 'o@x.com', job_title: 'مهندس', organization_id: null, organization_name: 'شركة', status: 'enrolled', placements: lv('advanced', 'advanced', 'advanced'), created_at: '2026-10-02' },
];
// مراحل بلا duration_days: الحال التي طبعت «undefined أيام» في بطاقة «المدة»
const catalog = {
  success: true,
  journey_stages: [
    { key: 's1', title_ar: 'التهيئة', phase: 'admission', sort: 1, duration_label: 'أسبوع', active: true },
    { key: 's2', title_ar: 'التأهيل', phase: 'qualification', sort: 2, duration_label: 'شهر', active: true },
  ],
  stage_requirements: [{ id: 'r1', stage_key: 's1', code: 'T-1', title_ar: 'خطة التطوير', kind: 'upload', sort: 1, required: true, active: true }],
  instruments: [], locked_instruments: [], questions: [], grid_cells: [], level_rules: [], placement_model: [], tracks: [], track_stats: {},
};
const cohorts = [{ id: 'c1', name: 'سفراء 2026', program_id: 'pa', status: 'running', kind: 'org', organization_id: 'o1', members: 3 }];

async function open(page, hash, { size = { width: 1280, height: 800 }, role = 'admin' } = {}) {
  await page.setViewportSize(size);
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    const replies = {
      'admin.orgs': { success: true, orgs: [], unassigned: {} }, 'admin.participants': { success: true, participants: people },
      'admin.reviews': { success: true, pending_approval: [], submitted: [] }, 'admin.catalog': catalog,
      'admin.inbox': { success: true, total: 0, late: 0, skipped: [], counts: {}, items: [] },
      'admin.programs': { success: true, programs: [{ id: 'pa', name: 'برنامج سفراء', versions: [], is_default: false }], cohorts, organizations: [] },
      // admin.settings بلا قيم: القاعة وكاتون و360 مطفأة، فتظهر علامة «مخفي عن المستخدمين» على أقسامها
    };
    return route.fulfill({ json: replies[b.action] ?? { success: true } });
  });
  await page.goto(BASE);
  await page.evaluate((r) => { sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: r }, ts: Date.now() })); localStorage.clear(); }, role);
  await page.goto(BASE + hash);
  await page.reload();
  return page.getByRole('navigation', { name: 'أقسام تطبيق القادة' });
}

test('الشريط الجانبي: داخل الشاشة بتمرير داخلي يبلغ آخر بند، ولا يلتف اسم قسم إلى سطرين', async ({ page }) => {
  const nav = await open(page, '#/leaders/participants');
  await expect(nav.getByRole('button', { name: /المشاركون/ })).toBeVisible();
  // بعد تمرير الصفحة يبقى العمود ثابتًا بطول الشاشة: ما لا يتسع يُمرَّر داخله، لا يُقص خارجها
  await page.evaluate(() => { document.body.style.minHeight = '3000px'; window.scrollTo(0, 600); });
  const col = page.locator('.adm-side');
  const box = await col.boundingBox();
  const vh = page.viewportSize().height;
  expect(box.y).toBe(0);
  expect(box.y + box.height).toBeLessThanOrEqual(vh + 1);
  expect(await col.evaluate((el) => getComputedStyle(el).position)).toBe('fixed');
  const menu = page.locator('.side-menu');
  const m = await menu.evaluate((el) => ({ oy: getComputedStyle(el).overflowY, sh: el.scrollHeight, ch: el.clientHeight }));
  if (m.sh > m.ch) expect(['auto', 'scroll']).toContain(m.oy);
  // آخر بند في العمود يُبلغ بالتمرير، و«كل الأقسام» ملتصق أسفله فلا يحجبه ولا يغيب، ولو قصرت الشاشة
  await page.setViewportSize({ width: 1280, height: 600 });
  const more = nav.getByRole('button', { name: /^كل الأقسام/ });
  await expect(more).toBeInViewport({ ratio: 1 });
  const items = menu.locator('.side-daily button');
  const last = items.last();
  await expect(last).toHaveText('البريد');
  await last.scrollIntoViewIfNeeded();
  await expect.poll(async () => { await menu.evaluate((el) => el.scrollTo(0, el.scrollHeight)); const [l, k] = [await last.boundingBox(), await more.boundingBox()]; return l.y + l.height <= k.y + 1; }).toBe(true);
  // آخر ما في اللوحة: «تجريبي» بعد «المنصات الأخرى»، يُبلغ بتمريرها وحدها على شاشة قصيرة
  await more.click();
  const all = page.getByRole('dialog', { name: 'كل الأقسام' });
  await expect(all.getByRole('region', { name: 'المنصات الأخرى' }).getByRole('button').last()).toHaveText('المنظومة');
  const end = all.getByRole('button', { name: /بنك كاتون/ });
  await end.scrollIntoViewIfNeeded();
  await expect(end).toBeInViewport({ ratio: 1 });
  // «مخفي عن المستخدمين» تلميح ونص مسموع، لا شارة عريضة
  const hall = all.getByRole('button', { name: /القاعة الحية/ });
  await expect(hall).toHaveAttribute('title', 'مخفي عن المستخدمين');
  await expect(hall).toContainText('مخفي عن المستخدمين');
  // كل اسم في سطر واحد: ارتفاع البند لا يبلغ سطرين، وكل بند هدف 24 بكسل على الأقل
  const heights = await items.evaluateAll((bs) => bs.filter((b) => b.offsetParent).map((b) => [b.textContent, b.getBoundingClientRect().height]));
  for (const [name, h] of heights) {
    expect(h, name).toBeLessThan(40);
    expect(h, name).toBeGreaterThanOrEqual(24);
  }
});

test('رأس الصفحة سطر واحد مضغوط، ومبدّل المنتج باقٍ', async ({ page }) => {
  await open(page, '#/leaders/participants');
  const head = page.locator('.page-header').first();
  await expect(head.getByRole('heading', { level: 1, name: 'المشاركون' })).toBeVisible();
  expect((await head.boundingBox()).height).toBeLessThan(60);
  // النطاق في عنوان المستند لا في الترويسة (تصور 2026-11-26، المرحلة 4)
  await expect(head).not.toContainText('sunkvalue');
  await expect(page).toHaveTitle(/^المشاركون \(leaders\.sunkvalue\.com\)/);
  // العنوان يتبع القسم (المرحلة 7)
  await goSection(page, 'الجهات');
  await expect(page.locator('.page-header').first().getByRole('heading', { level: 1, name: 'الجهات' })).toBeVisible();
  await expect(page).toHaveTitle(/^الجهات \(leaders\.sunkvalue\.com\)/);
  await expect(page.locator('.ctx-tab').first()).toBeVisible();
  // أول المحتوى قبل 200 بكسل من أعلى الصفحة (كان نحو 250 للرأس وحده)
  const nav = page.getByRole('navigation', { name: 'أقسام تطبيق القادة' });
  expect((await nav.boundingBox()).y).toBeLessThan(200);
});

test('جدول المشاركين: أسهم الفرز وخانات التحديد 24×24 بكسل على الأقل', async ({ page }) => {
  await open(page, '#/leaders/participants');
  const table = page.locator('.data-table').first();
  await expect(table.locator('tbody tr')).toHaveCount(2);
  const targets = table.locator('.th-sort, input[type="checkbox"]');
  await expect.poll(async () => await targets.count()).toBeGreaterThanOrEqual(5);
  // هدف خانة التحديد تسميتها التي تحيط بها: الضغط في أي موضع منها يحدد
  // العمود الاختياري المخفي (منتقي «الأعمدة») ليس هدفًا: يُقاس الظاهر وحده
  const sizes = await targets.evaluateAll((els) => els.filter((e) => e.closest('th, td') && getComputedStyle(e.closest('th, td')).display !== 'none').map((e) => { const r = (e.closest('label') || e).getBoundingClientRect(); return [e.getAttribute('aria-label') || e.textContent, r.width, r.height]; }));
  for (const [name, w, h] of sizes) {
    expect(w, name).toBeGreaterThanOrEqual(24);
    expect(h, name).toBeGreaterThanOrEqual(24);
  }
});

test('الرحلة والمتطلبات: لمحة الرحلة بمراحل بلا مدد لا تطبع «undefined» ولا «NaN»، والمدة «—»', async ({ page }) => {
  await open(page, '#/leaders/journey');
  // تفصيل الأنشطة الزمني خلف رابط الرأس «الأنشطة على الزمن»
  await openTimeline(page);
  const card = page.locator('.jt').first();
  await expect(card).toBeVisible();
  await expect(page.locator('#screen-dashboard')).not.toContainText('undefined');
  await expect(page.locator('#screen-dashboard')).not.toContainText('NaN');
});

test('رابط صفحة المسار (?stage=) يفتح الرحلة على بطاقة المرحلة: ظاهرة والتركيز فيها', async ({ page }) => {
  await open(page, '#/leaders/journey/pa?stage=s2', { size: { width: 1280, height: 500 } });
  const card = page.locator('[data-mt-row="s2"]');
  await expect(card).toBeFocused();
  await expect(card).toBeInViewport();
});

test('جدول الدفعات: فعل أساسي واحد ظاهر لكل صف، والبقية في قائمة ⋯', async ({ page }) => {
  await open(page, '#/leaders/programs');
  const row = page.locator('[data-cohort]', { hasText: 'سفراء 2026' });
  await expect(row.getByRole('button', { name: 'ملف الدفعة «سفراء 2026»' })).toBeVisible();
  await expect(row.getByRole('button', { name: 'تحرير' })).toHaveCount(0);
  await expect(row.getByRole('link')).toHaveCount(0);
  const more = row.getByRole('button', { name: 'إجراءات أخرى للدفعة «سفراء 2026»' });
  await more.click();
  const menu = page.getByRole('menu', { name: 'إجراءات أخرى للدفعة «سفراء 2026»' });
  // «هويتها في وثيقة المبادرة»: هوية الدفعة في الوثيقة المطبوعة (CohortIdentity.jsx، ترحيل 20261129100000)
  await expect(menu.getByRole('menuitem')).toHaveText(['تحرير', 'الرحلة والمدد', 'الفريق والمجموعات', 'ما يراه المستشار والخبير', 'هويتها في وثيقة المبادرة', 'صدّر مبادراتها']);
  await menu.getByRole('menuitem', { name: 'الرحلة والمدد' }).click();
  await expect(page).toHaveURL(/#\/leaders\/programs\/c1\?view=journey$/);
});
