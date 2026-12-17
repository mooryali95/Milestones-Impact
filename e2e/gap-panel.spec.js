// لوحة الفجوات (تصور لوحة الفجوات م4-م6): للخبير بجوار الوثيقة شارة كل معيار بأيقونة ونص والخلاصة و«الفجوات فقط»، والدليل يقفز
// إلى موضعه في الوثيقة (وفي الجوال ينتقل إلى تبويبها). المستقل لا يرى تقديرًا آليًا. وللإدارة «الوثيقة» و«فحص» ملء الشاشة بلا نافذة
// منبثقة، وتقرير الفجوات PDF من قائمة التنزيل. الخلفية مُحاكاة
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { GAP_PANEL_AR } from '../supabase/functions/leaders-api/labels.js';

const PORTAL = 'http://localhost:4304/x';
const ADMIN = 'http://localhost:4303/';
const SHOTS = process.env.GAP_SHOTS;
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/gap2-${name}-${page.viewportSize().width}.png` }); };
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

async function expert(page, extra = {}) {
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    const json = {
      'xp.dashboard': { success: true, expert: { full_name: 'د. سارة', roles: ['advisor'], dimensions: [], levels: [] }, stats: {}, rating: { count: 0, min: 5 }, criteria: {}, advisor_cohorts: [], requests: [], sessions: [], queue: { items: [], by_key: {}, by_type: {}, total: 0, stuck: [], idle: [], per: {}, participants_waiting: 0 } },
      'xp.reviews': { success: true, advisor: true, items: [], capstones: [] },
      'xp.capstone-doc': { success: true, doc: DOC, changes: null, rubric: FW.flatMap((f) => f.criteria), ai: AI, ...extra },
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
  await expect(panel.locator('[data-testid="criterion-status"][data-status="draft_hidden"]')).toContainText('مسودة – غير معروضة');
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

test('الخبير على الجوال: اللوحة تحت تبويب القرار، والدليل ينقل إلى تبويب الوثيقة ويقفز', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await expert(page);
  await page.getByRole('tab', { name: 'القرار' }).click();
  const panel = page.getByTestId('gap-panel');
  await expect(panel).toBeVisible();
  await page.waitForFunction(() => !!document.querySelector('iframe[data-testid="doc-frame"]')?.contentDocument?.querySelector('[data-sec]'));
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await panel.scrollIntoViewIfNeeded();
  await shot(page, 'expert');
  await panel.getByTestId('gap-jump').click();
  await expect(page.getByRole('tab', { name: 'الوثيقة' })).toHaveAttribute('aria-selected', 'true');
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

async function admin(page) {
  const detail = { success: true, doc: DOC, readiness: 80, ready_min: 85, checks: DOC.checks, max_revisions: 2, returns_left: null, priority: null, qr_state: null, sections: [],
    return_kind: null, sponsor_email: null, changes: null, rubric: [], capstone: { status: 'submitted', revisions: 0 }, path: [], leader: null, decision_state: null, pdf: null, ai: AI };
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    const out = {
      'admin.orgs': { success: true, orgs: [], unassigned: {} },
      'admin.capstones': { success: true, rows: [], capstones: [], total: 0, page: 1, per: 50, pages: 1, counts: { stages: {}, flags: {} }, facets: {}, ids: [] },
      'admin.capstone': detail,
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
