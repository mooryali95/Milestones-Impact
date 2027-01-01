// لوحة الفجوات (تصور لوحة الفجوات م4-م6): للخبير بجوار الوثيقة شارة كل معيار بأيقونة ونص والخلاصة و«الفجوات فقط»، والدليل يقفز
// إلى موضعه في الوثيقة (وفي الجوال ينتقل إلى تبويبها). المستقل لا يرى تقديرًا آليًا. وللإدارة «الوثيقة» و«فحص» ملء الشاشة بلا نافذة
// منبثقة، وتقرير الفجوات PDF من قائمة التنزيل. الخلفية مُحاكاة
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { GAP_PANEL_AR } from '../supabase/functions/leaders-api/labels.js';
import { SECOND_AR } from '../supabase/functions/leaders-api/capstone-second.js';
import { capTab } from './support/cap-tabs.js';

const PORTAL = 'http://localhost:4304/x';
const ADMIN = 'http://localhost:4303/';
const SHOTS = process.env.GAP_SHOTS;
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/gap2-${name}-${page.viewportSize().width}.png` }); };
const GL = process.env.GL_SHOTS;
const glShot = async (page, name, full = false) => { if (GL) await page.screenshot({ path: `${GL}/gl2-${name}-${page.viewportSize().width}.png`, fullPage: full }); };
if (process.env.EA_SHOTS) test.use({ deviceScaleFactor: 2 });
const FULL = JSON.parse(readFileSync('e2e/initiative-doc-fixture.json', 'utf8'));
const FW = [
  { dimension: 'impact', criteria: [{ key: 'case', title: 'وضوح المسوّغ والبدائل', anchors: ['1', '2', '3', '4'] }] },
  { dimension: 'milestone', criteria: [{ key: 'plan', title: 'واقعية الخطة', anchors: ['1', '2', '3', '4'] }] },
  { dimension: 'leadership', criteria: [{ key: 'lead', title: 'قيادة أصحاب المصلحة', anchors: ['1', '2', '3', '4'] }] },
];
// فجوة في حقل مرسوم (معايير المقارنة) فتقفز إليه، والخطة مكتملة بنيةً، والقيادة فصل مسودة غير معروض
const DOC = {
  ...FULL,
  checks: [{ key: 'raci-a', ok: true, title: 'محاسب واحد' }],
  sections: FULL.sections.map((s) => (s.key === 'options-analysis' ? { ...s, gap: { complete: false, missing: ['معايير المقارنة وأوزانها'] } }
    : s.dimension === 'leadership' && s.key === 'governance' ? { ...s, draft_hidden: true, gap: { complete: null, missing: [] } }
    : { ...s, gap: { complete: true, missing: [] } })),
  review_levels: { frameworks: FW, chapters: FULL.sections.map((s) => ({ key: s.key, title: s.title, dimension: s.dimension })) },
};
const AI = { status: 'ready', criteria: { plan: { level: 4, confidence: 'high' } } };
// مقارنة نسختين: فصل ظاهر في الوثيقة الحية بحقل عُدّل، وفصل مسودة مخفية فيها (لا موضع له فلا رابط)
const JOURNEY = { success: true, rubric: [],
  journey: { items: [], baseline: null, options: [{ id: 'v1', label: 'النسخة الأولى' }, { id: 'live', label: 'الحية' }] },
  compare: { from: { id: 'v1', label: 'النسخة الأولى', at: '2026-11-01T00:00:00Z' }, to: { id: 'live', label: 'الحية', at: null }, chapters: [
    { key: 'options-analysis', title: 'المبرر والبدائل', state: 'changed', fields: [{ key: 'criteria', label: 'معايير المقارنة وأوزانها', before: 'قديم', after: 'جديد' }] },
    { key: 'governance', title: 'الحوكمة', state: 'changed', fields: [{ key: 'roles', label: 'المسؤوليات', before: 'أ', after: 'ب' }] },
  ] } };
// الوثيقة نفسها وحقل «معايير المقارنة» فارغ حقًا: «الوثيقة» على الشاشة ترسمه سطرًا «لم يُكتب بعد» بمرساته (empties)
const EMPTY_DOC = { ...DOC, sections: DOC.sections.map((s) => (s.key === 'options-analysis' ? { ...s, fields: s.fields.map((f) => (f.key === 'criteria' ? { ...f, value: '' } : f)) } : s)) };

async function expert(page, extra = {}) {
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    const json = {
      'xp.dashboard': { success: true, expert: { full_name: 'د. سارة', roles: ['advisor'], dimensions: [], levels: [] }, stats: {}, rating: { count: 0, min: 5 }, criteria: {}, advisor_cohorts: [], requests: [], sessions: [], queue: { items: [], by_key: {}, by_type: {}, total: 0, stuck: [], idle: [], per: {}, participants_waiting: 0 } },
      'xp.reviews': { success: true, advisor: true, items: [], capstones: [] },
      'xp.capstone-doc': { success: true, doc: DOC, changes: null, rubric: FW.flatMap((f) => f.criteria), ai: AI, ...extra },
      'xp.capstone-journey': JOURNEY,
    }[b.action] || { success: true };
    return route.fulfill({ json });
  });
  await page.addInitScript(() => localStorage.setItem('mi_leaders_expert_session', 'x'.repeat(40)));
  await page.goto(`${PORTAL}/c/p1`);
  await expect(page.getByTestId('expert-decision')).toBeVisible();
}
// الحقل المقفوز إليه مُبرز وظاهر في الشاشة (الإطار بارتفاع محتواه، فالصفحة هي التي تمر)
const hitInView = (page) => page.waitForFunction(() => {
  const f = document.querySelector('iframe[data-testid="doc-frame"]');
  const el = f?.contentDocument?.querySelector('[data-gap-last]');
  if (!el) return false;
  const top = f.getBoundingClientRect().top + el.getBoundingClientRect().top;
  return top > -40 && top < window.innerHeight;
}, null, { timeout: 15000 });

test('الخبير على الحاسوب: الشارات والخلاصة و«الفجوات فقط»، والدليل يقفز إلى حقله في الوثيقة، والمقرِّر يرى التقدير الآلي', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await expert(page);
  const panel = page.getByTestId('gap-panel');
  await expect(panel).toBeVisible();
  await expect(panel.getByTestId('gap-tally')).toHaveText(GAP_PANEL_AR.tally({ complete: 1, gap: 1, draft_hidden: 1 }));
  await expect(panel.locator('[data-testid="criterion-status"][data-status="gap"]')).toContainText(`${GAP_PANEL_AR.icon.gap} فجوة`);
  await expect(panel.locator('[data-testid="criterion-status"][data-status="draft_hidden"]')).toContainText('مسودة غير معروضة');
  await expect(panel.locator('li[data-key="plan"]')).toContainText('تقدير آلي');
  await expect(page.locator('iframe[data-testid="doc-frame"]')).toBeVisible();
  await page.waitForFunction(() => !!document.querySelector('iframe[data-testid="doc-frame"]')?.contentDocument?.querySelector('[data-sec="options-analysis"][data-field]'));
  await shot(page, 'expert');
  await panel.getByTestId('gap-only').click();
  await expect(panel.getByTestId('gap-only')).toHaveAttribute('aria-pressed', 'true');
  await expect(panel.getByTestId('criterion-status')).toHaveCount(1);
  await panel.getByTestId('gap-jump').click();
  await hitInView(page);
  await expect.poll(() => page.evaluate(() => document.querySelector('iframe[data-testid="doc-frame"]').contentDocument.querySelector('[data-gap-last]')?.id)).toBe('sec-options-analysis-criteria');
});

test('الخبير على الجوال: اللوحة في سطرها من صفحة القرار، والدليل يعود إلى الوثيقة ويقفز', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await expert(page);
  // رُسمت الوثيقة وأخذت طولها قبل الضغط: المتصفح الآلي يمرر صفحة ما زالت تطول
  await page.waitForFunction(() => !!document.querySelector('iframe[data-testid="doc-frame"]')?.contentDocument?.querySelector('[data-sec]') && document.documentElement.scrollHeight > 6000);
  await page.getByTestId('xd-go').click();
  await page.locator('[data-row="gaps"] > summary').click();
  const panel = page.getByTestId('gap-panel');
  await expect(panel).toBeVisible();
  await page.waitForFunction(() => !!document.querySelector('iframe[data-testid="doc-frame"]')?.contentDocument?.querySelector('[data-sec]'));
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await panel.scrollIntoViewIfNeeded();
  await shot(page, 'expert');
  await panel.getByTestId('gap-jump').click();
  await expect(panel).toBeHidden();
  await hitInView(page);
});

test('الرأي الثاني مستقل: البنية وحدها، بلا تقدير آلي', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await expert(page, { my_role: 'second', can_decide: false });
  const panel = page.getByTestId('gap-panel');
  await expect(panel).toBeVisible();
  await expect(panel).toHaveAttribute('data-role', 'second');
  await expect(panel).not.toContainText('تقدير آلي');
  await expect(panel.locator('li[data-key="plan"] [data-testid="criterion-status"]')).toHaveAttribute('data-status', 'formal');
});

// صفوف لوحة الفصول: «المبرر والبدائل» ينقصه حقل مسمّى، والحوكمة مسودة مخفية (بلا روابط)
const SECS = [
  { id: 'm-opt', sub_id: 's-opt', key: 'options-analysis', title: 'المبرر والبدائل', dimension: 'impact', complete: false, missing: 1, missing_fields: ['معايير المقارنة وأوزانها'], status: 'submitted', updated_at: '2026-12-05T10:00:00Z' },
  { id: 'm-gov', sub_id: 's-gov', key: 'governance', title: 'الحوكمة', dimension: 'leadership', complete: false, missing: 1, missing_fields: ['المسؤوليات'], status: 'draft', draft_hidden: true, updated_at: '2026-12-05T10:00:00Z' },
];
async function admin(page, sections = [], doc = DOC) {
  const detail = { success: true, doc, readiness: 80, ready_min: 85, checks: DOC.checks, max_revisions: 2, returns_left: null, priority: null, qr_state: null, sections,
    return_kind: null, sponsor_email: null, changes: null, rubric: [], capstone: { status: 'submitted', revisions: 0 }, path: [], leader: null, decision_state: null, pdf: null, ai: AI };
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    const out = {
      'admin.orgs': { success: true, orgs: [], unassigned: {} },
      'admin.capstones': { success: true, rows: [], capstones: [], total: 0, page: 1, per: 50, pages: 1, counts: { stages: {}, flags: {} }, facets: {}, ids: [] },
      'admin.capstone': detail,
      'admin.capstone-journey': JOURNEY,
    }[b.action] ?? { success: true };
    await route.fulfill({ json: out });
  });
  await page.goto(ADMIN);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() })));
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  await page.evaluate(() => { location.hash = '#/leaders/capstones/p01'; });
  await expect(page.getByTestId('gap-inspect-btn')).toBeVisible();
}

test('الإدارة: «الوثيقة» داخل الصفحة بلوحة الفجوات، و«فحص» ملء الشاشة يقفز إلى الفجوة ويُغلق بـEsc', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  let popups = 0;
  page.on('popup', () => { popups += 1; });
  await admin(page);
  await capTab(page, 'الفصول');
  await page.getByTestId('gap-doc-btn').click();
  const view = page.getByTestId('gap-doc-view');
  await expect(view.getByTestId('gap-panel')).toHaveAttribute('data-role', 'admin');
  await expect(view.locator('iframe[data-testid="doc-frame"]')).toBeVisible();
  await page.getByTestId('gap-doc-btn').click();
  await page.getByTestId('gap-inspect-btn').click();
  const ins = page.getByTestId('gap-inspect');
  await expect(ins).toBeVisible();
  // الإدارة: «الفجوات فقط» مفعّلة ابتداءً
  await expect(ins.getByTestId('gap-only')).toHaveAttribute('aria-pressed', 'true');
  await page.waitForFunction(() => !!document.querySelector('.gap-inspect iframe')?.contentDocument?.querySelector('[data-sec="options-analysis"][data-field]'));
  await ins.getByTestId('gap-jump').click();
  await page.waitForFunction(() => {
    const f = document.querySelector('.gap-inspect iframe');
    const el = f?.contentDocument?.querySelector('[data-gap-last]');
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return f.contentWindow.scrollY > 0 && r.top > -40 && r.top < f.clientHeight;
  }, null, { timeout: 15000 });
  await page.waitForTimeout(400);
  await shot(page, 'admin-inspect');
  expect(popups).toBe(0);
  await page.keyboard.press('Escape');
  await expect(ins).toHaveCount(0);
  await expect(page.getByTestId('gap-inspect-btn')).toBeFocused();
});

test.describe(() => {
  test.describe.configure({ timeout: 240000 });
  test('الإدارة: تقرير الفجوات PDF من قائمة التنزيل', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await admin(page);
    await page.getByTestId('cps-download-btn').click();
    const dl = page.waitForEvent('download', { timeout: 200000 });
    await page.getByTestId('gap-report').click();
    const f = await dl;
    expect(readFileSync(await f.path()).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    await expect(page.getByTestId('export-progress')).toHaveAttribute('data-phase', 'done');
  });
});

// الإطار مرئي والحقل المقفوز إليه داخل الشاشة ومُبرز
const adminHit = (page, id) => page.waitForFunction((want) => {
  const f = document.querySelector('[data-testid="gap-doc-view"] iframe[data-testid="doc-frame"]');
  const el = f?.contentDocument?.querySelector('[data-gap-last]');
  if (!el || el.id !== want || !el.hasAttribute('data-gap-hit')) return false;
  const top = f.getBoundingClientRect().top + el.getBoundingClientRect().top;
  return top > -40 && top < window.innerHeight;
}, id, { timeout: 15000 });

test('لوحة الفصول: العنوان ورابط الحقل الناقص الفارغ تفتح «الوثيقة» على موضعها، والمسودة المخفية بلا روابط', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await admin(page, SECS, EMPTY_DOC);
  await capTab(page, 'الفصول');
  const row = page.locator('.cps-secs li[data-chapter="options-analysis"]');
  await expect(row.getByTestId('chapter-title-jump')).toBeVisible();
  // لا عنصر تفاعلي داخل summary (قرار المالك 2026-12-18)
  await expect(page.locator('.cps-secs summary').locator('button, a, input, select, textarea, [tabindex]')).toHaveCount(0);
  await expect(row.getByTestId('chapter-state')).toHaveText('لم تقرأه بعد، ينقصه معايير المقارنة وأوزانها');
  await expect(page.locator('.cps-secs li[data-chapter="governance"] .gap-jump')).toHaveCount(0);
  await glShot(page, 'admin-board', true);
  // الحقل المطلوب الفارغ مرسوم في «الوثيقة» على الشاشة سطرًا باسمه «لم يُكتب بعد» بمرساته (empties)، فيقع الرابط عليه لا على بداية الفصل
  await row.getByTestId('chapter-gap-jump').click();
  const view = page.getByTestId('gap-doc-view');
  await expect(view).toBeVisible();
  await expect(view.frameLocator('iframe').locator('#sec-options-analysis-criteria')).toContainText('لم يُكتب بعد');
  await expect(view.frameLocator('iframe').locator('#sec-options-analysis-criteria')).toHaveClass(/cp-f-empty/);
  await adminHit(page, 'sec-options-analysis-criteria');
  // فصل المسودة المخفي بلا فراغات مرسومة
  await expect(view.frameLocator('iframe').locator('.cp-f-empty[data-sec="governance"]')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await page.waitForTimeout(400);
  await glShot(page, 'admin-inspect');
  if (process.env.EA_SHOTS) await page.screenshot({ path: `${process.env.EA_SHOTS}/ea-admin-doc-empty-1440.png` });
  // العنوان يقفز إلى بداية الفصل
  await row.getByTestId('chapter-title-jump').click();
  await page.waitForFunction(() => { const d = document.querySelector('[data-testid="gap-doc-view"] iframe')?.contentDocument; const a = d?.getElementById('ch-options-analysis'); return !!a && (a.nextElementSibling || a).hasAttribute('data-gap-last'); }, null, { timeout: 15000 });
  // «اقرأ» باقٍ يفتح القارئ
  await row.getByTestId('chapter-read').click();
  await expect(page.getByTestId('chapter-reader')).toBeVisible();
});

test('الرأي الثاني: الوثيقة بجوار النموذج بلا رأي آلي، ودليل الفجوة يقفز داخلها؛ وفي الجوال ينقل إلى تبويب الوثيقة', async ({ page }) => {
  for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(vp);
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.route(/functions\/v1\/leaders-api/, async (route) => {
      const b = JSON.parse(route.request().postData() || '{}');
      const json = {
        'xp.dashboard': { success: true, expert: { full_name: 'د. سارة', roles: ['advisor'], dimensions: [], levels: [] }, stats: {}, rating: { count: 0, min: 5 }, criteria: {}, advisor_cohorts: [], requests: [], sessions: [], queue: { items: [], by_key: {}, by_type: {}, total: 0, stuck: [], idle: [], per: {}, participants_waiting: 0 } },
        'xp.reviews': { success: true, advisor: true, items: [], capstones: [] },
        'xp.second-opinions': { success: true, items: [{ id: 'so1', participant_id: 'p1', initiative: 'رقمنة', name: 'سارة', due_date: '2026-12-30', state: 'open' }] },
        'xp.second-opinion': { success: true, doc: { ...DOC, review: { scores: { plan: 4 } } }, ai: AI, rubric: FW.flatMap((f) => f.criteria), due_date: '2026-12-30' },
      }[b.action] || { success: true };
      return route.fulfill({ json });
    });
    await page.addInitScript(() => localStorage.setItem('mi_leaders_expert_session', 'x'.repeat(40)));
    await page.goto(`${PORTAL}/`);
    await page.getByTestId('second-inbox').getByRole('button', { name: SECOND_AR.give }).click();
    const form = page.getByTestId('second-opinion-form');
    // الهاتف: الوثيقة أولًا ثم التقييم، ولوحة الفجوات سطر يُفتح
    if (vp.width <= 620) { await page.getByTestId('blind-start').click(); await form.locator('details[data-row="gaps"] > summary').click(); }
    await expect(form).toBeVisible({ timeout: 15000 });
    const split = page.getByTestId('blind-doc-split');
    await expect(split).not.toContainText('تقدير آلي');
    if (vp.width > 900) {
      await page.waitForFunction(() => !!document.querySelector('[data-testid="blind-doc-split"] iframe')?.contentDocument?.querySelector('[data-sec="options-analysis"][data-field]'));
      await expect(page.frameLocator('[data-testid="blind-doc-split"] iframe').locator('body')).not.toContainText('تقدير آلي');
    }
    await form.getByTestId('gap-jump').first().click();
    if (vp.width <= 900) await expect(split.getByRole('tab', { name: 'الوثيقة' })).toHaveAttribute('aria-selected', 'true');
    await hitInView(page);
    await page.waitForTimeout(300);
    await glShot(page, 'second-opinion');
  }
});

// روابط مقارنة النسخ: الحقل يقفز إلى موضعه في الوثيقة الحية، والفصل المخفي فيها بلا رابط
test('مسيرة الوثيقة (الإدارة): رابط الحقل في المقارنة يقفز إلى sec-<فصل>-<حقل> في «الوثيقة»، والفصل المخفي بلا روابط', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await admin(page);
  await capTab(page, 'النسخ والسجل');
  const jr = page.getByTestId('doc-journey-admin');
  const diff = jr.getByTestId('journey-diff');
  await expect(diff).toBeVisible();
  for (const d of await diff.locator('details').all()) await d.evaluate((e) => { e.open = true; });
  await expect(diff.locator('[data-testid="journey-field-jump"][data-section="governance"]')).toHaveCount(0);
  await expect(diff.locator('[data-testid="journey-chapter-jump"][data-section="governance"]')).toHaveCount(0);
  await diff.locator('[data-testid="journey-field-jump"][data-section="options-analysis"]').click();
  await expect(page.getByTestId('gap-doc-view')).toBeVisible();
  await adminHit(page, 'sec-options-analysis-criteria');
  await capTab(page, 'النسخ والسجل');
  await diff.locator('[data-testid="journey-chapter-jump"][data-section="options-analysis"]').click();
  await page.waitForFunction(() => { const d = document.querySelector('[data-testid="gap-doc-view"] iframe')?.contentDocument; const a = d?.getElementById('ch-options-analysis'); return !!a && (a.nextElementSibling || a).hasAttribute('data-gap-last'); }, null, { timeout: 15000 });
  await glShot(page, 'admin-journey-jump');
});

test('مسيرة الوثيقة (الخبير في صفحة القرار): رابط الحقل يقفز إلى موضعه في الوثيقة بجواره، والفصل المخفي بلا رابط', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await expert(page);
  await expect(page.locator('iframe[data-testid="doc-frame"]')).toBeVisible();
  await page.waitForFunction(() => !!document.querySelector('iframe[data-testid="doc-frame"]')?.contentDocument?.querySelector('[data-sec="options-analysis"][data-field]'), null, { timeout: 15000 });
  const jr = page.getByTestId('doc-journey');
  await jr.locator('summary').click();
  const diff = jr.getByTestId('journey-diff');
  await expect(diff).toBeVisible();
  for (const d of await diff.locator('details').all()) await d.evaluate((e) => { e.open = true; });
  await expect(diff.getByTestId('journey-field-jump')).toHaveCount(1);
  await diff.getByTestId('journey-field-jump').click();
  await page.waitForFunction(() => document.querySelector('iframe[data-testid="doc-frame"]')?.contentDocument?.querySelector('[data-gap-last]')?.id === 'sec-options-analysis-criteria', null, { timeout: 15000 });
  await glShot(page, 'expert-journey-jump');
});
