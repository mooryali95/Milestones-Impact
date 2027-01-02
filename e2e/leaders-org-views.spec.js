// لوحة الجهة بعروضها (مراحل O1 إلى O4): العنوان والتحديث والرجوع والروابط القديمة، ومبدّل الدفعة الواحد، وعدد الطلبات عند الفتح،
// ومساواة الشاشة والتصدير والتقرير، والمسودة مخفية في كل مسار، والراعي التنفيذي، والجهة الفارغة، والهاتف. الخلفية مُحاكاة
import { test, expect } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { orgMe } from './org-fixture.js';
// صفوف التنزيل بباني الخادم نفسه، فالمساواة مع الشاشة مساواة حقيقية لا نسخة في المحاكاة
import { exportColumns, exportRows } from '../supabase/functions/leaders-api/participants-export.js';
import { guardDesign } from './support/design-guard.js';

guardDesign(test);

const APP = 'http://localhost:4304';
const XCOLS = exportColumns(['identity', 'status']);
async function open(page, url = '/org', o = {}) {
  const calls = [];
  const me = o.me || orgMe(o);
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const ps = me.preload.dashboard.participants;
    const r = {
      'coord.me': me, 'coord.scorecard': me.preload.scorecard,
      'coord.cohort-export': { success: true, counts: { approved: b.cohort_id ? 1 : 2, preview: 1, skipped: 0 }, skipped: [] },
      'coord.participants-export': b.preview ? { success: true, preview: true, count: b.cohort_id === 'c1' ? 8 : ps.length, over: false, limit: 400 } : { success: true, groups: ['identity', 'status'], withheld: [], columns: XCOLS,
        rows: exportRows({ people: ps.filter((p) => !b.cohort_id || p.cohort_id === b.cohort_id), journeys: Object.fromEntries(ps.map((p) => [p.id, { stage: p.stage, progress: p.progress }])) }, XCOLS, {}) },
      'coord.participant': o.person ? { success: true, participant: { id: b.participant_id, ...o.person } } : { success: true, participant: { id: b.participant_id, full_name: ps.find((p) => p.id === b.participant_id)?.full_name, progress: 45, stage: 'التعلم والتطبيق', status: 'enrolled', milestones: { total: 9, done: 4, late: 0 }, stages: [['a', 'القياس المبدئي', 'done', 2], ['b', 'التعلم والتطبيق', 'active', 1], ['c', 'مبادرة التخرج', 'locked', 0]].map(([key, title, status, done]) => ({ key, title, status, total: 2, done, items: [{ title: 'المتطلب الأول', required: true, status: done ? 'done' : 'pending' }, { title: 'المتطلب الثاني', required: true, status: done > 1 ? 'done' : 'pending' }] })) } },
      'coord.mail-prefs': { success: true, prefs: [], muted: [] },
    }[b.action];
    return route.fulfill({ json: r || { success: true } });
  });
  await page.addInitScript(() => localStorage.setItem('mi_leaders_coord_session', 'c'.repeat(40)));
  await page.goto(APP + url);
  return { calls, me };
}
const actions = (calls) => calls.map((c) => c.action).filter((a) => a?.startsWith('coord.'));
const h1 = (page) => page.locator('#op-view-h');
const pickCohort = (page, id) => page.locator(`[data-testid="org-cohort"] [data-cohort="${id}"]`).click();
const tab = (page, v) => page.getByTestId(`org-tab-${v || 'today'}`);

test('الفتح طلب واحد، وكل عرض يطلب بياناته وحدها', async ({ page }) => {
  const { calls } = await open(page);
  await expect(page.getByTestId('org-kpis')).toBeVisible();
  await expect(page.getByTestId('org-kpis').locator('li')).toHaveCount(4);
  await page.waitForTimeout(500);
  expect(actions(calls)).toEqual(['coord.me']);
  await tab(page, 'people').click(); await expect(h1(page)).toHaveText('المشاركون');
  await tab(page, 'impact').click(); await expect(page.getByTestId('coord-cohorts')).toBeVisible();
  expect(actions(calls)).toEqual(['coord.me']);
  // العدّ يُطلب مع فتح لوحة «كل الوثائق» وحدها
  await tab(page, 'initiatives').click();
  await expect(page.locator('.op-inits')).toBeVisible();
  expect(actions(calls)).toEqual(['coord.me']);
  await page.getByTestId('org-docs').click();
  await expect(page.getByTestId('org-export-count')).toBeVisible();
  expect(actions(calls)).toEqual(['coord.me', 'coord.cohort-export']);
  expect(calls.at(-1)).toMatchObject({ count_only: true, scope: 'organization' });
});

test('العنوان والتحديث والرجوع: العرض والدفعة والتصفية وموضع التمرير', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('org-kpis')).toBeVisible();
  await pickCohort(page, 'c1');
  await expect(page).toHaveURL(/\/org\?cohort=c1$/);
  await page.evaluate(() => window.scrollTo(0, 300));
  await tab(page, 'people').click();
  await expect(page).toHaveURL(/view=people/);
  await expect(h1(page)).toBeFocused();
  await expect(page.locator('.op-people tbody tr')).toHaveCount(8);
  await page.getByRole('searchbox', { name: 'ابحث' }).fill('خالد');
  await expect(page.locator('.op-people tbody tr')).toHaveCount(1);
  await page.reload();
  await expect(page.locator('.op-people tbody tr')).toHaveCount(1);
  await expect(page.getByTestId('org-cohort')).toHaveAttribute('data-value', 'c1');
  await expect(tab(page, 'people')).toHaveAttribute('aria-current', 'page');
  await tab(page, 'impact').click();
  await expect(page).toHaveURL(`${APP}/org?cohort=c1&view=impact`);
  await page.goBack();
  await expect(page.getByRole('searchbox', { name: 'ابحث' })).toHaveValue('خالد');
  await page.goBack();
  await expect(page.getByTestId('org-kpis')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(200);
  await page.goForward();
  await expect(h1(page)).toHaveText('المشاركون');
});

test('الروابط القديمة وروابط الرسائل تصل إلى مكانها، وعنوان دفعة مجهولة يعود إلى الكل', async ({ page }) => {
  const me = orgMe();
  me.preload.dashboard.raters_pending = [{ id: 'r1', participant_id: 'p1', participant: 'سارة العتيبي', email: 'boss@gmail.com', full_name: 'خالد', relation_ar: 'المدير المباشر', phase: 'pre', flags_ar: ['بريد عام'] }];
  await open(page, '/org#ra-h', { me });
  await expect(page.locator('#ra-h')).toBeFocused();
  for (const [url, name, to] of [['/org#op-people-h', 'المشاركون', '/org?view=people'], ['/org#op-init-h', 'المبادرات', '/org?view=initiatives'], ['/org#op-dl-h', 'الأثر والتقارير', '/org?view=impact'], ['/org?view=impact&cohort=gone', 'الأثر والتقارير', '/org?view=impact']]) {
    await page.goto('about:blank'); await page.goto(APP + url);
    await expect(h1(page), url).toHaveText(name);
    await expect(page).toHaveURL(APP + to);
  }
  // ذيل الملخص الأسبوعي: بريد الجهة، والرجوع منه إلى اللوحة
  await page.goto(`${APP}/org?tab=messages&prefs=coord_digest`);
  await expect(page.getByRole('heading', { name: 'بريد الجهة' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'خروج' })).toBeVisible();
  await page.getByRole('button', { name: 'رجوع إلى لوحة الجهة' }).first().click();
  await expect(page.getByTestId('org-kpis')).toBeVisible();
  await expect(page).toHaveURL(`${APP}/org`);
});

test('أفعال الترويسة في كل عرض، والرجوع من بريد الجهة إلى العرض نفسه', async ({ page }) => {
  await open(page);
  for (const v of ['', 'people', 'initiatives', 'impact']) {
    await tab(page, v).click();
    for (const n of ['بريد الجهة', 'خروج']) await expect(page.locator('.topbar').getByRole('button', { name: n }), `${v} ${n}`).toBeVisible();
  }
  await page.locator('.topbar').getByRole('button', { name: 'بريد الجهة' }).click();
  await expect(page).toHaveURL(/tab=messages/);
  await page.goBack();
  await expect(h1(page)).toHaveText('الأثر والتقارير');
});

test('مبدّل الدفعة واحد ويحكم الصفحة كلها: المؤشرات والقائمة والمبادرات والتنزيل والتصدير', async ({ page }) => {
  const { calls, me } = await open(page, '/org?cohort=c2');
  const g = me.preload.dashboard.by_cohort[1];
  await expect(page.getByTestId('org-kpi-active')).toHaveText(String(g.kpis.active_week));
  await expect(page.getByTestId('org-kpi-stuck')).toHaveText('1');
  await expect(page.getByTestId('org-kpi-approved')).toHaveText('1');
  await expect(page.getByTestId('cc-stuck-row')).toHaveCount(1);
  await tab(page, 'people').click();
  await expect(page.locator('.op-people tbody tr')).toHaveCount(4);
  await page.getByRole('button', { name: 'تنزيل القائمة' }).click();
  await expect(page.getByTestId('pdl-scope')).toHaveText('النطاق: دفعة الشتاء');
  await expect.poll(() => calls.filter((c) => c.action === 'coord.participants-export').at(-1)).toMatchObject({ scope: 'cohort', cohort_id: 'c2', preview: true });
  await tab(page, 'initiatives').click();
  await expect(page.locator('.op-inits tbody tr')).toHaveCount(1);
  await page.getByTestId('org-docs').click();
  await expect.poll(() => calls.filter((c) => c.action === 'coord.cohort-export').at(-1)).toMatchObject({ cohort_id: 'c2', count_only: true });
  for (const v of ['', 'people', 'initiatives', 'impact']) { await tab(page, v).click(); await expect(page.getByTestId('org-cohort'), v).toHaveCount(1); await expect(page.locator('select').filter({ hasText: 'دفعة الخريف' }), v).toHaveCount(0); }
});

test('الشاشة والتنزيل والتقرير المطبوع بمرحلة واحدة لكل مشارك', async ({ page }) => {
  await open(page, '/org?view=people&cohort=c1');
  await expect(page.locator('.op-people tbody tr')).toHaveCount(8);
  const screen = await page.locator('.op-people tbody tr').evaluateAll((rs) => Object.fromEntries(rs.map((r) => [r.querySelector('.op-name b').textContent, r.querySelector('td[data-label="المرحلة"] .chip').textContent])));
  expect(Object.keys(screen)).toHaveLength(8);
  await page.getByRole('button', { name: 'تنزيل القائمة' }).click();
  await page.getByRole('radio', { name: 'CSV' }).check();
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'نزّل', exact: true }).click();
  const csv = readFileSync(await (await dl).path(), 'utf8');
  for (const [n, s] of Object.entries(screen)) expect(csv.split(/\r?\n/).find((l) => l.includes(n)), n).toContain(s);
  await tab(page, 'impact').click();
  const [doc] = await Promise.all([page.waitForEvent('popup'), page.getByRole('button', { name: 'تقرير الدفعة' }).click()]);
  for (const [n, s] of Object.entries(screen)) await expect(doc.locator('tr', { hasText: n }), n).toContainText(s);
  await expect(doc.getByText('8 مشاركين، مرتبون كما في اللوحة.')).toBeVisible();
});

test('المسودة: وسمها وحده في كل عرض، ولا أثر لعنوانها', async ({ page }) => {
  // الخادم لا يرسل العنوان أصلًا (org_views_test.ts)؛ هنا طبقة ثانية: ولو وصل بالخطأ مع وسم الإخفاء لا يُعرض في أي عرض
  const me = orgMe();
  const DRAFT = 'عنوان مسودة لا يجوز أن يظهر';
  Object.assign(me.preload.dashboard.initiatives.find((i) => i.draft_hidden), { initiative: DRAFT, objective: DRAFT });
  await open(page, '/org?view=initiatives', { me });
  await expect(page.getByTestId('org-card-draft')).toHaveText('لم يُرسل اسمها بعد');
  const row = page.locator('.op-inits tr', { has: page.getByTestId('org-card-draft') });
  await expect(row).toContainText('فهد الدوسري');
  // وأسماء أزراره باسم صاحبها لا بعنوان المسودة، ووثيقته يحجب الخادم فصولها غير المسلَّمة
  await expect(row.getByRole('button', { name: /فهد الدوسري/ }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: new RegExp(DRAFT) })).toHaveCount(0);
  await expect(page.getByText(DRAFT)).toHaveCount(0);
  for (const v of ['', 'people', 'impact']) { await tab(page, v).click(); await expect(page.getByTestId('org-card-draft')).toHaveCount(0); await expect(page.getByText(DRAFT)).toHaveCount(0); }
});

test('مشارك من قائمة المتوقفين تُفتح رحلته بعنوانها، والرجوع يعيد القائمة', async ({ page }) => {
  await open(page);
  await page.getByTestId('cc-stuck-row').getByRole('button', { name: 'سارة العتيبي', exact: true }).click();
  await expect(page).toHaveURL(/view=people&person=p1|person=p1&view=people/);
  await expect(page.getByTestId('org-person-detail')).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId('org-stuck')).toBeVisible();
  await page.goto(`${APP}/org?view=people`);
  await page.getByRole('button', { name: 'تفاصيل رحلة سارة العتيبي' }).click();
  await page.getByTestId('org-person-detail').getByRole('button', { name: 'إغلاق' }).click();
  await expect(page.getByTestId('org-person-detail')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'تفاصيل رحلة سارة العتيبي' })).toBeFocused();
});

test('إغلاق رحلة المشارك يغلقها ويُبقي التصفية: بعد مشارك ثانٍ، وبعد بحث كُتب وهي مفتوحة', async ({ page }) => {
  await open(page, '/org?view=people');
  const row = (n) => page.getByRole('button', { name: `تفاصيل رحلة ${n}` });
  const panel = page.getByTestId('org-person-detail');
  const shut = () => panel.getByRole('button', { name: 'إغلاق' }).click();
  await row('سارة العتيبي').click(); await expect(panel).toContainText('رحلة سارة العتيبي');
  await row('خالد المطيري').click(); await expect(panel).toContainText('رحلة خالد المطيري');
  await expect(page).toHaveURL(/person=p2/);
  await shut();
  await expect(panel).toHaveCount(0);
  await expect(page).toHaveURL(`${APP}/org?view=people`);
  await expect(row('خالد المطيري')).toBeFocused();
  // بحث وترتيب أثناء الفتح يبقيان بعد الإغلاق
  await row('سارة العتيبي').click();
  await page.getByRole('searchbox', { name: 'ابحث' }).fill('خالد');
  await page.getByLabel('الترتيب').selectOption('progress');
  await shut();
  await expect(panel).toHaveCount(0);
  await expect(page.getByRole('searchbox', { name: 'ابحث' })).toHaveValue('خالد');
  await expect(page.getByLabel('الترتيب')).toHaveValue('progress');
  await expect(page.locator('.op-people tbody tr')).toHaveCount(1);
  await expect(page).not.toHaveURL(/person=/);
  // من أخرجه البحث من القائمة: التركيز إلى عنوان العرض لا إلى الصفحة
  await expect(h1(page)).toBeFocused();
  // ومن «اليوم»: الإغلاق يبقى في «المشاركون»، والرجوع إلى «اليوم»
  await page.goto(`${APP}/org`);
  await page.getByTestId('cc-stuck-row').getByRole('button', { name: 'سارة العتيبي', exact: true }).click();
  await shut();
  await expect(panel).toHaveCount(0);
  await expect(h1(page)).toHaveText('المشاركون');
  await page.goBack();
  await expect(page.getByTestId('org-kpis')).toBeVisible();
});

test('راعٍ تنفيذي: أرقام مجمّعة وأثر، بلا أسماء ولا تبويب «المشاركون» ولا أزرار ميتة', async ({ page }) => {
  const { calls } = await open(page, '/org', { perms: { list: false, activity: false, initiatives: false } });
  await expect(page.getByTestId('org-kpis').locator('li')).toHaveCount(4);
  await expect(page.getByTestId('org-sponsor')).toBeVisible();
  await expect(tab(page, 'people')).toHaveCount(0);
  await expect(page.getByText('سارة العتيبي')).toHaveCount(0);
  await page.getByRole('button', { name: 'افتح الأثر والتقارير' }).click();
  await expect(page.getByRole('heading', { name: 'تحسّن المشاركين في المحاور الثلاثة' })).toBeVisible();
  expect(actions(calls)).toEqual(['coord.me']);
});

for (const width of [1440, 390]) {
  test(`جهة بلا مشاركين (${width}): بطاقة بداية واحدة برابط يُنسخ`, async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.setViewportSize({ width, height: 844 });
    const { calls } = await open(page, '/org', { empty: true });
    await expect(page.getByTestId('org-start')).toBeVisible();
    for (const id of ['org-tabs', 'org-kpis', 'org-downloads']) await expect(page.getByTestId(id)).toHaveCount(0);
    await page.getByTestId('org-start').getByRole('button', { name: 'انسخ الرابط' }).click();
    await expect(page.getByTestId('org-start').getByRole('button', { name: 'نُسخ الرابط' })).toBeVisible();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('https://leaders.example.org/?org=tw01');
    expect(actions(calls)).toEqual(['coord.me']);
  });
}

test('الهاتف 390: الترويسة أعلى والعروض أسفل، وأهداف 44، وجداول بطاقات، بلا تمرير أفقي في أي عرض', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  for (const v of ['', 'people', 'initiatives', 'impact']) {
    await tab(page, v).click();
    await expect(tab(page, v)).toHaveAttribute('aria-current', 'page');
    const m = await page.evaluate(() => {
      const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      const pinned = [...document.querySelectorAll('body *')].filter((e) => ['sticky', 'fixed'].includes(getComputedStyle(e).position) && vis(e) && e.getBoundingClientRect().width > 300 && e.getBoundingClientRect().height < 200).map((e) => e.className || e.tagName);
      const small = [...document.querySelectorAll('.op :is(button, select, summary, input:not([type="checkbox"]):not([type="radio"])), .op .op-check')].filter(vis).filter((e) => e.getBoundingClientRect().height < 43.5).map((e) => `${e.tagName}.${e.className}:${e.textContent.slice(0, 20)}`);
      const tables = [...document.querySelectorAll('.op table.op-people tbody tr')].map((t) => getComputedStyle(t).display).filter((x) => x !== 'grid');
      return { over: document.documentElement.scrollWidth - document.documentElement.clientWidth, pinned, small, tables };
    });
    expect(m, v || 'اليوم').toEqual({ over: 0, pinned: ['topbar', 'xs-tabs'], small: [], tables: [] });
    await page.evaluate(() => window.scrollTo(0, 600));
    // شريط العروض ثابت أسفل الشاشة، والترويسة أعلاها
    await expect.poll(() => page.getByTestId('org-tabs').evaluate((e) => Math.round(window.innerHeight - e.getBoundingClientRect().bottom))).toBe(0);
    await expect.poll(() => page.locator('.topbar').evaluate((e) => Math.round(e.getBoundingClientRect().top))).toBe(0);
  }
});

// ترتيب «نظرة عامة» على الهاتف: المطلوب، فمن توقف وتذكيره، فالأرقام، فموقع كل دفعة، فأسطر تفتح عروضها
test('الهاتف: ترتيب «نظرة عامة»، وتذكير سبب واحد من سطره، والأسطر تفتح عروضها', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const me = orgMe();
  me.preload.dashboard.asks = [{ cohort_id: 'c1', cohort: 'دفعة الخريف', state: 'now', title: 'البناء', ask: '', from: '2026-12-20', to: '2027-01-02', day: null, need: 'أتح لهم وقتًا في أسبوع العمل لإنهاء ما عليهم.' }];
  const { calls } = await open(page, '/org', { me });
  const box = page.getByTestId('org-stuck');
  await expect(box.getByTestId('cc-remind')).toHaveText('ذكّر 3 مشاركين');
  await expect.poll(() => page.evaluate(() => { const y = ['org-ask', 'org-stuck', 'org-kpis', 'org-board', 'org-lines'].map((id) => document.querySelector(`[data-testid="${id}"]`).getBoundingClientRect().top); return y.every((v, i) => !i || v > y[i - 1]); })).toBe(true);
  await expect(page.getByTestId('org-kpi-stuck')).toBeHidden();
  // السبب مطوي، ومنه يُحصر التذكير في سبب واحد
  await expect(box.getByTestId('cc-reason-pick')).toBeHidden();
  await box.getByTestId('cc-reason').locator('summary').click();
  await box.getByTestId('cc-reason-pick').selectOption('profile');
  await expect(box.getByTestId('cc-remind')).toHaveText('ذكّر مشاركًا واحدًا');
  await box.getByTestId('cc-remind').click();
  await box.getByTestId('cc-send').click();
  await expect.poll(() => calls.find((c) => c.action === 'coord.remind-stuck')).toMatchObject({ reason: 'profile' });
  await box.getByTestId('cc-reason-pick').selectOption('');
  await expect(box.getByText('ريم الشهري')).toBeHidden();
  await box.getByTestId('cc-others').locator('summary').click();
  await expect(box.getByText('ريم الشهري')).toBeVisible();
  await page.getByTestId('org-line-impact').click();
  await expect(h1(page)).toHaveText('الأثر والتقارير');
  await page.goBack();
  const [doc] = await Promise.all([page.waitForEvent('popup'), page.getByTestId('org-line-report').click()]);
  await expect(doc.getByText('سارة العتيبي').first()).toBeVisible();
});

// بقية العروض على الهاتف: اسم وسطر، وما عداهما سطور تُفتح، ولا يضيع شيء مما على الحاسوب
test('الهاتف: المشاركون بسطر واحد لكل اسم، وبقية بياناتهم في صفحاتهم بصلاحياتها', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const me = orgMe({ perms: { contact: true, scores: true } });
  const sara = me.preload.dashboard.participants.find((x) => x.full_name === 'سارة العتيبي');
  Object.assign(sara, { email: 'sara@example.test', phone: '0500000000', track_title: 'مسار المشروع', track: 'project', approved: false, level_provisional: true, levels: { milestone: 'L2' } });
  await open(page, '/org?view=people', { me });
  const rows = page.locator('.op-people tbody tr');
  await expect(rows.filter({ hasText: 'تركي الزهراني' })).toHaveText(/تركي الزهراني\s*مبادرة التخرج، 55٪$/);
  await expect(rows.filter({ hasText: 'سارة العتيبي' }).getByTestId('org-person-state')).toHaveText('لم يكمل ملفه منذ 14 يومًا');
  await expect(rows.filter({ hasText: 'سارة العتيبي' }).getByRole('button', { name: /ذكّر/ })).toBeVisible();
  await expect(page.locator('.op-people')).not.toContainText('sara@example.test');
  // والهاتف المائل كذلك: الحال تحت الاسم، والتذكير بجانبهما
  await page.setViewportSize({ width: 700, height: 390 });
  const at = (l) => l.evaluate((el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; });
  const one = rows.filter({ hasText: 'سارة العتيبي' });
  await expect.poll(async () => { const n = await at(one.locator('td.op-name')), l = await at(one.getByTestId('org-person-state')), b = await at(one.locator('td.op-one')); return l.top >= n.bottom - 1 && b.right <= l.left; }).toBe(true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByTestId('org-filter').locator('summary').click();
  await page.getByLabel('الترتيب').selectOption('progress');
  await expect(page.getByTestId('org-filter').locator('summary')).toContainText('بالإنجاز');
  await expect(rows.first()).toContainText('يوسف الشمري');
  await rows.filter({ hasText: 'سارة العتيبي' }).getByTestId('org-person').click();
  const facts = page.getByTestId('org-person-facts');
  await facts.locator('summary').click();
  for (const t of ['مسار المشروع', 'sara@example.test', '0500000000', 'آخر دخول']) await expect(facts).toContainText(t);
});

test('الهاتف: من لا يرى النشاط لا صفحة يفتحها، فتبقى بيانات كل مشارك في سطوره', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const me = orgMe({ perms: { activity: false, contact: true } });
  me.preload.dashboard.participants[0].email = 'one@example.test';
  await open(page, '/org?view=people', { me });
  await expect(page.locator('.op-people')).toContainText('one@example.test');
  await expect(page.getByTestId('org-person')).toHaveCount(0);
});

test('الهاتف: المبادرات أسطر والمتأخرة أولها، والأثر يبدأ بالتحسّن وأقسامه أسطر بقيمها', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, '/org?view=initiatives');
  const inis = page.getByTestId('org-initiative');
  await expect(inis).toHaveCount(4);
  await expect(inis.first()).toContainText('تجاوزت المهلة');
  await page.getByTestId('org-late-only').click();
  await expect(inis).toHaveCount(1);
  await page.getByTestId('org-late').getByRole('button').first().click();
  const more = page.getByTestId('org-initiatives-more');
  await more.locator('summary', { hasText: 'بعد الاعتماد' }).click();
  await expect(more).toContainText('معالم في موعدها');
  await expect(more).toContainText('كلفة المبادرات المعتمدة 165,000 ريال.');
  await more.locator('summary', { hasText: 'أرقام المبادرات' }).click();
  await expect(page.getByTestId('org-stats-complete')).toBeVisible();
  await page.getByTestId('org-docs').click();
  await expect(page.getByTestId('org-export-count')).toBeVisible();
  await page.getByRole('button', { name: 'إغلاق' }).click();
  await expect(page.getByTestId('org-docs')).toBeFocused();
  await tab(page, 'impact').click();
  const lines = page.getByTestId('org-impact-lines');
  await expect(lines.locator('summary h2')).toHaveText(['المؤشرات', 'نتائج دفعات جهتك', 'طريقة الانضمام', 'فريق البرنامج']);
  await expect(page.getByTestId('coord-cohorts')).toBeHidden();
  await lines.locator('summary', { hasText: 'نتائج دفعات جهتك' }).click();
  await expect(page.getByTestId('coord-cohorts')).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  // وتدوير الجهاز إلى عرض الحاسوب يعيد الأقسام كلها ظاهرة
  await page.setViewportSize({ width: 1200, height: 800 });
  await expect(page.getByTestId('org-downloads')).toBeVisible();
  await expect(page.getByTestId('coord-cohorts')).toBeVisible();
});

test('الراعي التنفيذي على الهاتف: الأثر أولًا، ثم الأرقام الأربعة، وجملة صلاحيته آخرًا', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, '/org', { perms: { list: false, activity: false, initiatives: false } });
  await expect(page.getByTestId('org-kpi-stuck')).toBeVisible();
  await expect.poll(() => page.evaluate(() => { const y = ['org-sponsor', 'org-brief-impact', 'org-kpis', 'org-brief-initiatives', 'org-aggregate'].map((id) => document.querySelector(`[data-testid="${id}"]`).getBoundingClientRect().top); return y.every((v, i) => !i || v > y[i - 1]); })).toBe(true);
});

// لقطات المراجعة: O1_SHOTS=<مجلد>
if (process.env.O1_SHOTS) {
  test.describe('لقطات', () => {
    test.use({ deviceScaleFactor: 2 });
    for (const [width, height] of [[1440, 900], [390, 844]]) {
      for (const [name, url, o] of [['today', '/org'], ['today-cohort', '/org?cohort=c1'], ['people', '/org?view=people'], ['initiatives', '/org?view=initiatives'], ['impact', '/org?view=impact'], ['impact-cohort', '/org?view=impact&cohort=c1'],
        ['executive', '/org', { perms: { list: false, activity: false, initiatives: false } }], ['no-cohort', '/org', { cohorts: false }], ['empty', '/org', { empty: true }], ['messages', '/org?tab=messages'], ['person', '/org?view=people&person=p6'], ['docs', '/org?view=initiatives#op-xp-h']]) {
        test(`${name} ${width}`, async ({ page }) => {
          mkdirSync(process.env.O1_SHOTS, { recursive: true });
          // الشريط الجانبي ثابت بارتفاع النافذة، فاللقطة بارتفاع المحتوى نفسه لا بتمديدها
          // الشريط الجانبي ثابت بارتفاع النافذة، فاللقطة بارتفاع المحتوى نفسه لا بتمديدها
          await page.setViewportSize({ width, height });
          await open(page, url, o || {});
          await page.waitForTimeout(500);
          if (width > 1023) await page.setViewportSize({ width, height: Math.max(height, await page.evaluate(() => document.documentElement.scrollHeight)) });
          await page.waitForTimeout(500);
          if (width > 1023) await page.setViewportSize({ width, height: Math.max(height, await page.evaluate(() => document.documentElement.scrollHeight)) });
          await page.waitForTimeout(900);
          await page.screenshot({ path: `${process.env.O1_SHOTS}/${name}-${width}.png`, fullPage: width < 1024 && name !== 'person' && name !== 'docs' });
        });
      }
    }
  });
}

test('ملف الموظف في برنامج السبرنتات: حالة واحدة وموعد لكل محطة، بلا بنود ولا أعداد ولا عدّ معالم', async ({ page }) => {
  const step = (key, title, state, from, to) => ({ key, title, state, status: state === 'done' ? 'done' : state === 'next' ? 'locked' : 'active', lane: null, done: 0, total: 0, window: { from, to }, items: [] });
  await open(page, '/org?view=people', { person: { progress: 60, stage: 'العمل على المبادرات', status: 'enrolled', milestones: null, stages: [
    { key: 'a', title: 'اعتماد المستوى', status: 'done', done: 1, total: 1, window: null, items: [{ title: 'اعتماد مستواك', status: 'done', required: true }] },
    step('s1', 'الجدوى', 'done', '2027-01-05', '2027-01-18'), step('s2', 'البناء', 'done', '2027-01-19', '2027-02-01'), step('s3', 'الضبط', 'late', '2027-02-02', '2027-02-15'),
    step('org-work', 'العمل على المبادرات', 'current', '2027-02-16', '2027-03-15'), step('end', 'يوم الختام', 'next', '2027-03-16', '2027-03-16')] } });
  await page.locator('.op-people tbody tr').first().getByRole('button').first().click();
  const box = page.getByTestId('org-person-detail');
  await expect(box.locator('li[data-state]')).toHaveCount(5);
  await expect(box.locator('li[data-state="current"]')).toContainText('يعمل عليه الآن');
  await expect(box.locator('li[data-state] details')).toHaveCount(0);
  await expect(box).not.toContainText('المعالم');
  await expect(box).not.toContainText(/0 من 0/);
  await expect(box).toContainText('بلا تفاصيل عمله');
  if (process.env.SHOT) await box.screenshot({ path: process.env.SHOT });
});

test('المطلوب من جهتك: ما تفعله الجهة هذا الأسبوع، ويتبع الدفعة المختارة، ولا مكان له بلا طلب', async ({ page }) => {
  const ask = (cohort_id, need, o = {}) => ({ cohort_id, cohort: `دفعة ${cohort_id}`, state: 'now', title: 'البناء', ask: 'ماذا نبني، وما قيمته؟', from: '2026-12-20', to: '2027-01-02', day: '2026-12-29', need, ...o });
  const me = orgMe({});
  const ids = [...new Set(me.preload.dashboard.participants.map((p) => p.cohort_id).filter(Boolean))];
  me.preload.dashboard.asks = [ask(ids[0], 'فرّغ مشاركيك يوم الثلاثاء 29 ديسمبر لليوم الحي.'), ask(ids[1], 'اسأل كل مشارك عن جوابه، وافتح له من يحتاج إليه في جهتك.', { day: null })];
  await open(page, '/org', { me });
  const card = page.getByTestId('org-ask');
  await expect(card.getByRole('heading', { name: 'المطلوب من جهتك' })).toBeVisible();
  await expect(card).toContainText('فرّغ مشاركيك يوم الثلاثاء 29 ديسمبر لليوم الحي.');
  await expect(card).toContainText(/«البناء» حتى السبت،? 2 يناير/);
  if (process.env.SHOTS_DIR) await card.screenshot({ path: `${process.env.SHOTS_DIR}/org-ask.png` });
  await pickCohort(page, ids[1]);
  await expect(card).toContainText('اسأل كل مشارك عن جوابه');
  await expect(card).not.toContainText('فرّغ مشاركيك');
});

for (const [name, width, height] of [['phone', 390, 844], ['desktop', 1440, 900]]) {
  test(`المطلوب من جهتك تعذّرت قراءته (${name}): يُقال في مكانه، و«أعد المحاولة» تأتي به وحده`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const me = orgMe({});
    const c1 = me.preload.dashboard.participants.map((p) => p.cohort_id).find(Boolean);
    const need = 'أتح لهم وقتًا في أسبوع العمل لإنهاء ما عليهم.';
    Object.assign(me.preload.dashboard, { asks: null, asks_failed: [c1] });
    await open(page, '/org', { me });
    await page.route(/functions\/v1\/leaders-api/, (route) => (route.request().postData()?.includes('coord.dashboard')
      ? route.fulfill({ json: { ...me.preload.dashboard, asks: [{ cohort_id: c1, cohort: 'دفعة', state: 'now', title: 'البناء', ask: '', from: '2026-12-20', to: '2027-01-02', day: null, need }], asks_failed: [] } }) : route.fallback()));
    const card = page.getByTestId('org-ask');
    await expect(card.getByRole('alert')).toHaveText('تعذّرت قراءة المطلوب من جهتك الآن.');
    await expect(page.getByTestId('org-calm')).toHaveCount(0);
    const again = card.getByRole('button', { name: 'أعد المحاولة' });
    expect((await again.boundingBox()).height).toBeGreaterThanOrEqual(name === 'phone' ? 44 : 32);
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/ask-failed-${name}.png` });
    await again.click();
    await expect(card).toContainText(need);
    await expect(page.getByTestId('org-ask-failed')).toHaveCount(0);
    await expect(page.getByTestId('org-kpis')).toBeVisible();
  });
}

test('دليل مسؤول الجهة: يفتح من الترويسة، والتحديث يبقيه، والرجوع إلى العرض نفسه، ولا طلب للخادم', async ({ page }) => {
  const { calls } = await open(page, '/org?view=people');
  await expect(h1(page)).toHaveText('المشاركون');
  const n = actions(calls).length;
  await page.locator('.topbar').getByRole('button', { name: 'الدليل', exact: true }).click();
  await expect(page).toHaveURL(/tab=guide/);
  const book = page.locator('[data-lib-text="oguide"]');
  await expect(book).toContainText('دليل مسؤول الجهة');
  await expect(book.getByRole('heading', { name: 'ادعُ من ترشحهم جهتك' })).toHaveCount(1);
  expect(actions(calls)).toHaveLength(n);
  // بريد الجهة يحل مكان الدليل، والرجوع يعيده
  await page.locator('.topbar').getByRole('button', { name: 'بريد الجهة' }).click();
  await expect(page.getByRole('heading', { name: 'بريد الجهة' })).toBeVisible();
  await page.goBack();
  await expect(book).toBeVisible();
  await page.getByRole('button', { name: '→ لوحة الجهة' }).first().click();
  await expect(h1(page)).toHaveText('المشاركون');
  await expect(page).toHaveURL(`${APP}/org?view=people`);
  // رابط مباشر، وتحديث
  await page.goto(`${APP}/org?tab=guide`);
  await expect(book).toBeVisible();
  await page.reload();
  await expect(book).toBeVisible();
  await expect(page).toHaveURL(/tab=guide/);
});

test('دليل مسؤول الجهة: قلب الجهاز اللوحي يبقي القارئ على القسم الذي يقرؤه', async ({ page }) => {
  await open(page, '/org?tab=guide');
  const now = page.locator('.br-now span').first();
  const go = page.getByRole('dialog').getByRole('button', { name: 'اقرأ الأثر وأخرج التقارير' });
  await page.locator('.br-now').click();
  await go.click();
  await expect(now).toHaveText('اقرأ الأثر وأخرج التقارير');
  for (const [width, height] of [[768, 1024], [1024, 768], [390, 844], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await expect(now).toHaveText('اقرأ الأثر وأخرج التقارير');
    await expect(page.locator('.bt-x').getByRole('heading', { name: 'اقرأ الأثر وأخرج التقارير' })).toBeInViewport();
  }
});

// المرحلة 1 من «الرحلة وما بعدها» (2027-01-02): مبادرة بدأت في جهة سابقة يعرف مسؤول الجهة أنها أُنجزت، بلا اسمها ولا كلفتها ولا وثيقتها
for (const [name, size] of [['الحاسوب', { width: 1280, height: 900 }], ['الهاتف', { width: 390, height: 844 }]]) {
  test(`مبادرة الجهة السابقة (${name}): «أُنجز سابقًا» باسم صاحبها وحده، ولا وثيقة تُفتح`, async ({ page }) => {
    await page.setViewportSize(size);
    const me = orgMe();
    const prior = { participant_id: 'p5', full_name: me.preload.dashboard.participants[4].full_name, cohort_id: 'c1', scope: 'project', initiative: null, objective: null, prior_org: true, status: 'prior', status_title: 'أُنجز سابقًا',
      stage: { key: 'prior', label: 'أُنجز سابقًا', tone: '' }, readiness: null, tracking: null, cost: null, waiting: null };
    me.preload.dashboard.initiatives.push(prior);
    const { calls } = await open(page, '/org?view=initiatives', { me });
    const phone = size.width < 620;
    const row = (phone ? page.locator('details', { hasText: 'مبادرة بدأت في جهة سابقة' }) : page.getByRole('row').filter({ hasText: 'مبادرة بدأت في جهة سابقة' })).last();
    await expect(row).toContainText(prior.full_name);
    await expect(row.getByTestId('org-stage')).toHaveText('أُنجز سابقًا');
    if (phone) { await row.locator('> summary').click(); await expect(row).toContainText('تفاصيلها عند جهتها السابقة، ولا تُعرض هنا.'); }
    await expect(row.getByRole('button')).toHaveCount(0);
    await expect(row).not.toContainText('وثيقتها تتاح بعد الاعتماد');
    // ولا «لم تُدخل بعد» ولا نطاقها: لها كلفة ونطاق عند جهتها، ولا يُقالان هنا
    for (const t of ['لم تُدخل بعد', 'لم يُقَس بعد', 'مشروع']) await expect(row).not.toContainText(t);
    expect(calls.some((c) => c.participant_id === 'p5')).toBe(false);
  });
}
