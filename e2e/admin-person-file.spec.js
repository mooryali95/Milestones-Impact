// ملف المشارك بهيكله الجديد (P2، اعتمده المالك 2026-11-16): رأس بالهوية والإجراء الأهم و«⋯»، وست تبويبات بنمط ARIA،
// وعمود «لمحة». الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';

const BASE = 'http://localhost:4303/';
const ev = { level: 'intermediate', composite: 60, borderline: false, flags: [], reason: '', items_to_flip: 2 };
const base = {
  id: 'p1', full_name: 'سارة الأحمد', email: 's@x.com', phone: '0500000000', job_title: 'مديرة مشاريع', organization_id: 'o1', organization_name: 'وزارة التجربة',
  linkedin_url: 'https://linkedin.com/in/x', placements: [{ dimension: 'milestone', level: 'intermediate', approved_at: '2026-11-01' }], created_at: '2026-10-01', last_login_at: '2026-11-14',
};
const file = (status, extra = {}) => ({
  success: true, participant: { ...base, status }, progress: 40, history: [], points: { total: 120, rank: { title: 'مستكشف' } }, book: [{}, {}], models: [],
  placement_model: { min_intermediate: 55, min_advanced: 80, borderline: 8, floor_intermediate: 50 },
  profile: { approved: status !== 'pending_approval', track: { key: 'M2I2L2', title: 'مسار' }, dimensions: [] },
  assessments: [{ id: 'a', status: 'submitted', submitted_at: '2026-11-02T10:00:00Z', assessment_results: ['milestone', 'impact', 'leadership'].map((d) => (
    { dimension: d, knowledge_pct: 60, skill_pct: 60, behavior_pct: 60, evaluation: ev })) }],
  journey: [
    { key: 's1', title_ar: 'التهيئة', status: 'done', items: [] },
    { key: 's2', title_ar: 'التدريب', status: 'active', items: [{ id: 'r1', title_ar: 'خطة المبادرة', status: 'submitted' }] },
  ],
  flags: [{ key: 'effort', tone: 'bad', label: 'أجاب باستعجال' }],
  observations: [{ id: 'o1', kind: 'note', source: 'admin', body: 'ملاحظة', created_at: '2026-11-10T10:00:00Z' }],
  sessions: [{ id: 'x', status: 'attended', starts_at: '2026-11-10T09:00:00Z' }], timeline: [], feedback360: [], attendance: [],
  ...extra,
});

async function setup(page, status = 'enrolled', vp = { width: 1280, height: 900 }, more = {}) {
  await page.setViewportSize(vp);
  const calls = [];
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const replies = {
      'admin.orgs': { success: true, orgs: [{ id: 'o1', name: 'وزارة التجربة', short_name: 'التجربة' }], unassigned: { total: 0, typed: [] } },
      'admin.participant': file(status),
      ...more,
    };
    await route.fulfill({ json: replies[b.action] ?? { success: false, message: 'غير متوقع' } });
  });
  await page.goto(BASE);
  await page.evaluate(() => {
    sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() }));
    window.location.hash = '#/leaders/participants/p1';
  });
  await page.reload();
  await expect(page.locator('#pf-name')).toHaveText('سارة الأحمد');
  return calls;
}
const tab = (page, name) => page.getByRole('tab', { name: new RegExp(`^${name}`) });

for (const vp of [{ name: 'الحاسوب', size: { width: 1280, height: 900 } }, { name: 'الجوال 390', size: { width: 390, height: 844 } }]) {
  test(`الرأس والتبويبات والحقائق (${vp.name})`, async ({ page }) => {
    await setup(page, 'enrolled', vp.size);
    const head = page.locator('.psn');
    await expect(head).toContainText('في البرنامج');
    // المسار باسمه، ورمزه تلميح وحده
    await expect(head.getByTitle('M2I2L2')).toHaveText('المسار: مسار');
    await expect(head).not.toContainText('M2I2L2');
    await expect(head).toContainText('التجربة');
    // على الهاتف تنطوي روابط الرأس خلف زره «المزيد»
    if (vp.size.width < 820) await page.locator('.stg-more').click();
    await expect(head.getByRole('link', { name: /أرسل رسالة/ })).toHaveAttribute('href', 'mailto:s@x.com');
    await expect(head.locator('a[href^="tel:"]')).toHaveCount(0);
    await expect(head.getByRole('list', { name: 'ملخص الأعلام' })).toContainText('أجاب باستعجال');
    // المعتمد يفتح على الملخص، وعلى الرحلة عدد ما سلّمه
    await expect(tab(page, 'الملخص')).toHaveAttribute('aria-selected', 'true');
    await expect(tab(page, 'الرحلة').locator('b')).toHaveText('1');
    // تبويب واحد ظاهر في كل مرة
    await expect(page.getByRole('tabpanel')).toHaveCount(1);
    const glance = page.getByRole('complementary', { name: 'حقائقه وآخر ما جرى' });
    await expect(glance).toContainText('جلسة واحدة');
    await expect(page.getByTestId('journey-path').locator('li[aria-current="step"]')).toContainText('التدريب');
    for (const t of ['الرحلة', 'التعلم', 'المبادرة', 'القياس والأثر', 'الجلسات', 'الرسائل', 'السجل', 'البيانات']) {
      await tab(page, t).click();
      await expect(page.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', /pf-tab-/);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(over, t).toBeLessThanOrEqual(0);
    }
  });
}

test('المنتظر اعتماده يفتح على القياس، والإجراء الأهم «اعتمد مستواه»', async ({ page }) => {
  await setup(page, 'pending_approval');
  await expect(tab(page, 'القياس والأثر')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel').getByRole('button', { name: 'اعتمد المسار وافتح البرنامج' })).toBeVisible();
  await tab(page, 'السجل').click();
  await page.locator('.stg-acts').getByRole('button', { name: 'اعتمد مستواه' }).click();
  await expect(tab(page, 'القياس والأثر')).toHaveAttribute('aria-selected', 'true');
});

test('التبويبات بلوحة المفاتيح بنمط ARIA، والتبويب المختار يبقى عند فتح ملف آخر', async ({ page }) => {
  await setup(page, 'enrolled');
  await tab(page, 'الرحلة').click();
  await page.keyboard.press('ArrowLeft');
  await expect(tab(page, 'التعلم')).toBeFocused();
  await expect(tab(page, 'التعلم')).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('End');
  await expect(tab(page, 'البيانات')).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Home');
  await expect(tab(page, 'الملخص')).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowRight');
  await expect(tab(page, 'البيانات')).toHaveAttribute('aria-selected', 'true');
  await page.reload();
  await expect(tab(page, 'البيانات')).toHaveAttribute('aria-selected', 'true');
});

test('قائمة «⋯»: تُفتح على أول بند، وتتنقل بالأسهم، وEscape يغلقها ويعيد التركيز', async ({ page }) => {
  await setup(page, 'enrolled');
  const btn = page.getByRole('button', { name: 'إجراءات أخرى' });
  await btn.click();
  const menu = page.getByRole('menu', { name: 'إجراءات أخرى' });
  await expect(menu.getByRole('menuitem')).toHaveText(['تعديل البيانات', 'إعادة القياس', /^جهّز حسابًا مطابقًا/, 'اجعله حساب اختبار']);
  // تلميح الخصوصية ظاهر نصًا لا تلميحًا عند التحويم، فيُرى على اللمس (390)
  await expect(menu.getByRole('menuitem', { name: /جهّز حسابًا مطابقًا/ }).locator('.pf-menu-sub')).toHaveText('يُنسخ المستوى والمرحلة فقط، لا بيانات المشارك');
  await expect(menu.getByRole('menuitem').first()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menu.getByRole('menuitem').nth(1)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(menu.getByRole('menuitem').last()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(btn).toBeFocused();
  await btn.click();
  await menu.getByRole('menuitem', { name: 'تعديل البيانات' }).click();
  await expect(page.getByRole('dialog', { name: /تعديل بيانات/ })).toBeVisible();
});

// التذكير الموحد (P3): في تبويب «الرسائل» ما سيصله الآن، ومن ذكّره ومتى، وأثر كل تذكير
const ledger = (allowed) => ({
  success: true, ledger: true, total: 2, progressed: 1, gap_days: 3,
  now: { ok: true, allowed, allowed_at: allowed ? null : '2026-12-23T06:00:00Z', stage: 'التدريب', days: 9, text: 'أنت في مرحلة «التدريب»، وقطعت 40% من رحلتك. خطوتك التالية: خطة المبادرة.' },
  last: { by: 'المرشد', days: allowed ? 5 : 1 },
  rows: [
    { id: 'n2', by: 'المرشد', stage_title: 'التدريب', step: 'خطة المبادرة', created_at: '2026-11-11T10:00:00Z', outcome: 'waiting' },
    { id: 'n1', by: 'الإدارة (omar)', stage_title: 'التهيئة', step: 'الملف', created_at: '2026-11-01T10:00:00Z', outcome: 'progressed', seen_at: '2026-11-02T10:00:00Z' },
  ],
});

test('سجل التذكير في الملف: ما سيصله، ومن ذكّره، والأثر، والإرسال بتأكيد يذكر آخر تذكير', async ({ page }) => {
  const calls = await setup(page, 'enrolled', undefined, { 'admin.nudge-ledger': ledger(true), 'admin.nudge': { success: true, sent: 1, skipped: {}, gap_days: 3 } });
  await tab(page, 'الرسائل').click();
  const card = page.getByRole('region', { name: /التذكيرات/ });
  await expect(card).toContainText('· 2 · تقدّم بعد 1');
  await expect(card.locator('.nd-sample')).toContainText('خطوتك التالية: خطة المبادرة');
  await expect(card).toContainText('ذكّره المرشد منذ 5 أيام');
  await expect(card.locator('.nd-list li')).toHaveCount(2);
  await expect(card.locator('.nd-list li').first()).toContainText('لم يتقدم بعد');
  await expect(card.locator('.nd-list li').nth(1)).toContainText('تقدّم بعده');
  await expect(card.locator('.nd-list li').nth(1)).toContainText('رآه في الموقع');
  await card.getByRole('button', { name: 'أرسل التذكير الآن' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('ذكّره المرشد منذ 5 أيام');
  await expect(page.getByRole('alertdialog')).toContainText('يصله بريد بخطوته التالية');
  await page.getByRole('alertdialog').getByRole('button', { name: 'أرسل التذكير' }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.nudge')?.participant_ids).toEqual(['p1']);
});

test('حد الإدارة: ذكّرته أمس فالزر معطل، ويقول السبب وموعد الإتاحة ظاهرين بلا تمرير', async ({ page }) => {
  await setup(page, 'enrolled', undefined, { 'admin.nudge-ledger': ledger(false) });
  await tab(page, 'الرسائل').click();
  const card = page.getByRole('region', { name: /التذكيرات/ });
  await expect(card.getByRole('button', { name: 'أرسل التذكير الآن' })).toBeDisabled();
  await expect(card).toContainText('ذكّره المرشد أمس');
  await expect(card.getByTestId('nd-why')).toContainText('الزر متوقف: بين كل تذكيرين من الإدارة 3 أيام، ويُتاح');
  await expect(card.getByTestId('nd-why')).toContainText('23');
});

test('قائمة «⋯» على الهاتف (390): كاملة داخل الشاشة، لا تخرج عن حافتها', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page, 'enrolled');
  await page.getByRole('button', { name: 'إجراءات أخرى' }).click();
  const r = await page.getByRole('menu', { name: 'إجراءات أخرى' }).evaluate((el) => { const b = el.getBoundingClientRect(); return { l: b.left, r: b.right, w: innerWidth }; });
  expect(r.l).toBeGreaterThanOrEqual(0);
  expect(r.r).toBeLessThanOrEqual(r.w);
});

test('«أرسل تنبيهًا» من الملف يفتح النموذج وصاحب الملف مختار فيه', async ({ page }) => {
  await setup(page, 'enrolled', undefined, {
    'admin.broadcast-options': { success: true, cohorts: [], groups: [], orgs: [], people: [{ id: 'p1', name: 'سارة الأحمد' }, { id: 'p2', name: 'هند السالم' }] },
    'admin.broadcast-log': { success: true, ready: true, items: [] },
  });
  await tab(page, 'الرسائل').click();
  await page.getByRole('tabpanel').getByRole('link', { name: 'أرسل تنبيهًا' }).click();
  await expect(page).toHaveURL(/#\/leaders\/mailcenter\/send$/);
  const picked = page.locator('.bc-form').getByRole('list', { name: 'المختارون' });
  await expect(picked).toContainText('سارة الأحمد');
  await expect(picked).not.toContainText('هند السالم');
});
