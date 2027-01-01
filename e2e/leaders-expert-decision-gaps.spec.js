// صفحة قرار الخبير على الجوال (390): رابط الفجوة في سطر «المعايير والفجوات» من القرار يعود إلى الوثيقة ويقفز إلى الحقل نفسه داخل الإطار
// ويُبرزه، والحقل المطلوب الفارغ مرسوم سطرًا «لم يُكتب بعد» بمرساته (empties). بلا تمرير أفقي، وفصل المسودة المخفي بلا رابط،
// والرأي الثاني المستقل بلا «تقدير آلي». الخلفية مُحاكاة
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const PORTAL = 'http://localhost:4304/x';
const SHOTS = process.env.EA_SHOTS;
if (SHOTS) test.use({ deviceScaleFactor: 2 });
const FULL = JSON.parse(readFileSync('e2e/initiative-doc-fixture.json', 'utf8'));
const FW = [
  { dimension: 'impact', criteria: [{ key: 'case', title: 'وضوح المسوّغ والبدائل', anchors: ['1', '2', '3', '4'] }] },
  { dimension: 'milestone', criteria: [{ key: 'plan', title: 'واقعية الخطة', anchors: ['1', '2', '3', '4'] }] },
  { dimension: 'leadership', criteria: [{ key: 'lead', title: 'قيادة أصحاب المصلحة', anchors: ['1', '2', '3', '4'] }] },
];
// «معايير المقارنة» مطلوب وفارغ حقًا، والقيادة (الحوكمة) فصل مسودة مخفي بلا قيم كما يرسله الخادم
const DOC = {
  ...FULL,
  checks: [],
  sections: FULL.sections.map((s) => (s.key === 'options-analysis' ? { ...s, gap: { complete: false, missing: ['معايير المقارنة وأوزانها'] }, fields: s.fields.map((f) => (f.key === 'criteria' ? { ...f, value: '' } : f)) }
    : s.dimension === 'leadership' && s.key === 'governance' ? { ...s, draft_hidden: true, gap: { complete: null, missing: [] }, fields: s.fields.map((f) => ({ ...f, value: null })) }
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
      'xp.capstone-journey': { success: true, rubric: [], journey: { items: [], baseline: null, options: [] }, compare: null },
    }[b.action] || { success: true };
    return route.fulfill({ json });
  });
  await page.addInitScript(() => localStorage.setItem('mi_leaders_expert_session', 'x'.repeat(40)));
  await page.goto(`${PORTAL}/c/p1`);
  await expect(page.getByTestId('expert-decision')).toBeVisible();
}
// رُسمت الوثيقة وأخذت طولها قبل الضغط: المتصفح الآلي يمرر صفحة ما زالت تطول
const drawn = (page) => page.waitForFunction(() => !!document.querySelector('iframe[data-testid="doc-frame"]')?.contentDocument?.querySelector('[data-sec]') && document.documentElement.scrollHeight > 6000);
const noHScroll = (page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);

test('الجوال 390: رابط الفجوة يعود إلى الوثيقة ويقفز إلى الحقل الفارغ نفسه داخل الإطار ويُبرزه', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await expert(page);
  await drawn(page);
  await page.getByTestId('xd-go').click();
  await page.locator('[data-row="gaps"] > summary').click();
  const panel = page.getByTestId('gap-panel');
  await expect(panel).toBeVisible();
  await page.waitForFunction(() => !!document.querySelector('iframe[data-testid="doc-frame"]')?.contentDocument?.querySelector('[data-sec]'));
  await noHScroll(page);
  // المقرِّر يرى التقدير الآلي، وفصل المسودة المخفي بلا رابط
  await expect(panel.locator('li[data-key="plan"]')).toContainText('تقدير آلي');
  await expect(panel.locator('[data-testid="criterion-status"][data-status="draft_hidden"]')).toHaveCount(1);
  await expect(panel.locator('li[data-key="lead"] [data-testid="gap-jump"]')).toHaveCount(0);
  const link = panel.locator('li[data-key="case"] [data-testid="gap-jump"]').first();
  await link.scrollIntoViewIfNeeded();
  await link.click();
  await expect(panel).toBeHidden();
  await page.waitForFunction(() => {
    const f = document.querySelector('iframe[data-testid="doc-frame"]');
    const el = f?.contentDocument?.querySelector('[data-gap-last]');
    if (!el || el.id !== 'sec-options-analysis-criteria') return false;
    const fr = f.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const top = fr.top + r.top;
    const bar = document.querySelector('.page.xd > .stp-act').getBoundingClientRect().top;
    return top >= 0 && fr.top + r.bottom <= bar + 1 && fr.width > 0 && fr.left >= -1 && fr.right <= window.innerWidth + 1;
  }, null, { timeout: 15000 });
  const hit = page.frameLocator('iframe[data-testid="doc-frame"]').locator('#sec-options-analysis-criteria');
  await expect(hit).toHaveAttribute('data-gap-last', '');
  await expect(hit).toHaveClass(/cp-f-empty/);
  await expect(hit).toContainText('لم يُكتب بعد');
  // فصل المسودة المخفي لا فراغات مرسومة له في الوثيقة
  await expect(page.frameLocator('iframe[data-testid="doc-frame"]').locator('.cp-f-empty[data-sec="governance"]')).toHaveCount(0);
  await noHScroll(page);
  await page.waitForTimeout(400);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/ea-expert-decision-390.png` });
});

test('الجوال 390: الرأي الثاني المستقل بلا «تقدير آلي»', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await expert(page, { my_role: 'second', can_decide: false });
  await drawn(page);
  await page.getByTestId('xd-go').click();
  const panel = page.getByTestId('gap-panel');
  await expect(panel).toBeVisible();
  await expect(panel).toHaveAttribute('data-role', 'second');
  await expect(panel).not.toContainText('تقدير آلي');
  await noHScroll(page);
});
