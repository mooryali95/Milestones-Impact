// الرأي الثاني والتحكيم على الهاتف: صفحة بملء الشاشة، الوثيقة أولًا ثم معيار واحد مفتوح في كل مرة، والرجوع يُبقي ما قُيّم.
// الخلفية مُحاكاة، والوثيقة محجوبة بدالة الخادم نفسها.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { guardDesign } from './support/design-guard.js';
import { blindJudgeDoc } from '../supabase/functions/leaders-api/blind-doc.js';
import { effectiveRubric } from '../supabase/functions/leaders-api/capstone.js';
import { PANEL_AR, RUBRIC_LEVEL_AR } from '../supabase/functions/leaders-api/labels.js';
import { SECOND_AR } from '../supabase/functions/leaders-api/capstone-second.js';

guardDesign(test);
test.use({ serviceWorkers: 'block', timezoneId: 'Asia/Riyadh', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 390, height: 844 }, hasTouch: true });

const AXE = require.resolve('axe-core/axe.min.js');
const RUBRIC = effectiveRubric(null);
const SRC = JSON.parse(readFileSync('e2e/initiative-doc-fixture.json', 'utf8'));
const FULL = { ...SRC, review_levels: { frameworks: [{ dimension: 'impact', criteria: RUBRIC }], chapters: SRC.sections.map((s) => ({ key: s.key, title: s.title, dimension: s.dimension })) } };
const later = (d) => new Date(Date.now() + d * 864e5).toISOString();

async function open(page, kind, { dark = false, on = kind, slow = {}, size = null } = {}) {
  const calls = [];
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const json = {
      'xp.dashboard': { success: true, expert: { full_name: 'د. سارة الحربي', roles: ['advisor'], dimensions: [], levels: [] }, stats: {}, rating: { count: 0, min: 5 }, criteria: {}, advisor_cohorts: [], requests: [], sessions: [], groups: [], assignments: [], queue: { items: [], by_key: {}, by_type: {}, total: 0, stuck: [], idle: [], per: {} } },
      'xp.reviews': { success: true, advisor: true, items: [], capstones: [] },
      'xp.second-opinions': { success: true, items: on.includes('second') ? [{ id: 'so1', name: 'مشارك 529', independent: true, due_date: later(4) }] : [] },
      'xp.second-opinion': { success: true, id: 'so1', name: 'مشارك 529', due_date: later(4), doc: blindJudgeDoc(FULL, 'مشارك 529', { cohort: false }), rubric: RUBRIC },
      'xp.panel-items': { success: true, items: on.includes('panel') ? [{ id: 'a1', name: 'مشارك 312', cohort: 'دفعة الرياض', cohort_id: 'c1', state: 'open', due_date: later(6), no_conflict: false }] : [], total: on.includes('panel') ? 1 : 0, page: 1, pages: 1, progress: { total: 1, done: 0, open: 1, late: 0, text: 'سلّمت 0 من 1' }, cohorts: [] },
      'xp.panel-open': { success: true, id: 'a1', name: 'مشارك 312', state: 'open', due_date: later(6), doc: { ...blindJudgeDoc(FULL, 'مشارك 312'), review: { scores: { [RUBRIC[0].key]: 1 }, comment: 'رأي مراجع سابق' } }, ai: { scores: { [RUBRIC[0].key]: 1 }, summary: 'خلاصة آلية' }, rubric: RUBRIC, mine: null },
    }[b.action] || { success: true, items: [], calls: [] };
    return route.fulfill({ json: slow[b.action] ? await slow[b.action]() : json });
  });
  await page.addInitScript((d) => { localStorage.setItem('mi_leaders_expert_session', 'x'.repeat(40)); if (d) localStorage.setItem('mi_leaders_xp_theme', 'dark'); }, dark);
  if (size) await page.setViewportSize(size);
  await page.goto(`http://localhost:4304/x?k=${on === kind ? kind : 'all'}`);
  await opener(page, kind).click();
  await expect(page.getByTestId('blind-sheet')).toBeVisible();
  return calls;
}
const opener = (page, kind) => (kind === 'second' ? page.getByTestId('second-inbox').getByRole('button', { name: SECOND_AR.give }) : page.getByTestId('panel-item').first().getByRole('button', { name: PANEL_AR.open }));
const crit = (page, i) => page.locator('.bl-crit').nth(i);
const levels = (page) => page.locator('.bl-levels:not([hidden]) [role="radio"]');
const checks = async (page) => {
  await page.addScriptTag({ path: AXE });
  // الوثيقة نفسها في إطارها لها فحصها. المقصود هنا ما حولها
  await expect.poll(() => page.evaluate(async () => (await window.axe.run({ include: ['[data-testid="blind-sheet"]'], exclude: ['iframe'] }, { iframes: false, runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] })).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`))).toEqual([]);
  await expect.poll(() => page.getByTestId('blind-sheet').evaluate((el) => [...el.querySelectorAll('button, textarea, summary, label:has(input)')].filter((x) => x.offsetParent && x.getBoundingClientRect().height < 44).map((x) => x.textContent))).toEqual([]);
  await expect.poll(() => page.getByTestId('blind-sheet').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
};

for (const dark of [false, true]) test(`الرأي الثاني على الهاتف: الوثيقة ثم معيار بعد معيار، والإرسال حين تكتمل (${dark ? 'داكن' : 'فاتح'})`, async ({ page }) => {
  const calls = await open(page, 'second', { dark });
  await expect(page.getByTestId('blind-name')).toBeFocused();
  await expect(page.getByRole('tab', { name: 'الوثيقة' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('second-opinion-form')).toBeHidden();
  await checks(page);
  await page.getByTestId('blind-start').click();
  await expect(page.locator('.so-doc')).toBeHidden();
  await expect(crit(page, 0)).toHaveAttribute('aria-expanded', 'true');
  await expect(levels(page)).toHaveCount(4);
  await checks(page);
  // الأسهم تختار ولا تطوي، والضغط يطوي ويفتح التالي ويضع التركيز عليه
  await levels(page).first().focus();
  await page.keyboard.press('ArrowDown');
  await expect(levels(page).nth(1)).toHaveAttribute('aria-checked', 'true');
  await expect(crit(page, 0)).toHaveAttribute('aria-expanded', 'true');
  await levels(page).nth(2).click();
  await expect(crit(page, 0)).toHaveAttribute('aria-expanded', 'false');
  await expect(crit(page, 0)).toContainText(RUBRIC_LEVEL_AR[3]);
  await expect(crit(page, 1)).toHaveAttribute('aria-expanded', 'true');
  await expect(crit(page, 1)).toBeFocused();
  await expect(crit(page, 1)).toBeInViewport();
  await expect(page.getByTestId('second-send')).toHaveCount(0);
  for (let i = 1; i < RUBRIC.length; i++) await levels(page).nth(1).click();
  await expect(page.getByRole('heading', { name: 'هذا تقييمك' })).toBeInViewport();
  await expect(levels(page)).toHaveCount(0);
  await expect(page.getByTestId('second-send')).toBeInViewport();
  await checks(page);
  // تعديل معيار مقيَّم: يُفتح ويُطوى مكانه
  await crit(page, 2).click();
  await levels(page).nth(3).click();
  await expect(crit(page, 2)).toContainText(RUBRIC_LEVEL_AR[4]);
  await page.locator('details[data-row="gaps"] > summary').click();
  await expect(page.locator('details[data-row="gaps"] .gap-panel')).toBeVisible();
  await checks(page);
  await page.getByTestId('second-send').click();
  await expect(page.getByTestId('blind-sheet')).toHaveCount(0);
  await expect(page.locator('#xp-second')).toBeFocused();
  const sent = calls.find((c) => c.scores);
  expect(Object.values(sent.scores)).toEqual(RUBRIC.map((_, i) => (i === 0 ? 3 : i === 2 ? 4 : 2)));
});

test('رجوع الجهاز ورابط «صندوقك» يُبقيان ما قُيّم، والتركيز يعود إلى صفه، وتدوير الجهاز لا يحذفه', async ({ page }) => {
  await open(page, 'second');
  await page.getByTestId('blind-start').click();
  await levels(page).nth(2).click();
  const url = page.url();
  await page.goBack();
  await expect(page.getByTestId('blind-sheet')).toHaveCount(0);
  await expect(page).toHaveURL(url);
  await expect(opener(page, 'second')).toBeFocused();
  await opener(page, 'second').click();
  // من بدأ تقييمه يعود إليه لا إلى الوثيقة
  await expect(crit(page, 0)).toContainText(RUBRIC_LEVEL_AR[3]);
  await expect(crit(page, 1)).toHaveAttribute('aria-expanded', 'true');
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator('.dz-crits [role="radio"][aria-checked="true"]')).toHaveCount(1);
  await expect(page.getByTestId('second-send')).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(crit(page, 0)).toContainText(RUBRIC_LEVEL_AR[3]);
  await page.getByRole('button', { name: /صندوقك/ }).and(page.locator('.bl-back')).click();
  await expect(page.getByTestId('blind-sheet')).toHaveCount(0);
  await expect(page.locator('body')).not.toHaveClass(/xp-sheet-open/);
});

test('التحكيم على الهاتف: الإقرار أولًا بملء الشاشة، ولا اسم ولا درجات غيره وإن حملها الرد', async ({ page }) => {
  await open(page, 'panel');
  await checks(page);
  const start = page.getByTestId('panel-coi').getByRole('button', { name: PANEL_AR.open });
  await expect(start).toBeDisabled();
  await page.getByTestId('panel-coi').getByRole('checkbox').check();
  await start.click();
  await expect(page.getByTestId('blind-start')).toBeVisible({ timeout: 15000 });
  await page.waitForFunction(() => !!document.querySelector('[data-testid="blind-doc-split"] iframe')?.contentDocument?.querySelector('[data-sec]'));
  await page.getByTestId('blind-start').click();
  for (let i = 0; i < RUBRIC.length; i++) await levels(page).nth(2).click();
  await expect(page.getByTestId('panel-send')).toBeInViewport();
  await checks(page);
  const text = await page.getByTestId('blind-sheet').evaluate((el) => [el.textContent, ...[...el.querySelectorAll('iframe')].map((f) => f.contentDocument?.documentElement?.outerHTML || '')].join('\n'));
  for (const v of [FULL.meta.participant.name, FULL.meta.org.name, FULL.meta.host, FULL.meta.sponsor, 'رأي مراجع سابق', 'خلاصة آلية']) expect(text, v).not.toContain(v);
});

test('تعذّر الإرسال يُقال فوق زره، ومن غادر والإرسال جارٍ يقرأ ما تعذّر في صف البند وتقييمه باقٍ', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  let answer; let hold = false;
  const fail = { success: false, message: 'تعذّر الإرسال، أعد المحاولة' };
  await open(page, 'second', { slow: { 'xp.second-opinion-submit': () => (hold ? new Promise((ok) => { answer = () => ok(fail); }) : fail) } });
  await page.getByTestId('blind-start').click();
  for (let i = 0; i < RUBRIC.length; i++) await levels(page).nth(2).click();
  await page.getByTestId('second-send').click();
  await expect(page.getByRole('alert')).toHaveText(fail.message);
  await expect(page.getByRole('alert')).toBeInViewport({ ratio: 1 });
  hold = true;
  await page.getByTestId('second-send').click();
  await expect.poll(() => !!answer).toBe(true);
  await page.goBack();
  await expect(page.getByTestId('blind-sheet')).toHaveCount(0);
  answer();
  await expect(page.getByTestId('second-done')).toHaveText(fail.message);
  await opener(page, 'second').click();
  await expect(page.locator('.dz-crits [role="radio"][aria-checked="true"]')).toHaveCount(RUBRIC.length);
});

test('رجوع الجهاز وسؤال الإلغاء مفتوح: يُغلق السؤال مع الصفحة، ولا يُحذف التقييم', async ({ page }) => {
  await open(page, 'second');
  await page.getByTestId('blind-start').click();
  await levels(page).nth(2).click();
  await page.getByTestId('second-opinion-form').getByRole('button', { name: 'إلغاء' }).click();
  await expect(page.getByTestId('confirm-dialog')).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId('confirm-dialog')).toHaveCount(0);
  await expect(page.getByTestId('blind-sheet')).toHaveCount(0);
  await opener(page, 'second').click();
  await expect(crit(page, 0)).toContainText(RUBRIC_LEVEL_AR[3]);
});

test('بندان مفتوحان بالعرض ثم دُوّر الجهاز: صفحة واحدة، والرجوع منها يعيد الصفحة كما كانت', async ({ page }) => {
  await open(page, 'second', { on: 'second panel', size: { width: 844, height: 390 } });
  await opener(page, 'panel').click();
  await expect(page.getByTestId('blind-sheet')).toHaveCount(2);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.bl-on')).toHaveCount(1);
  await expect(page.getByTestId('blind-sheet')).toHaveCount(1);
  await page.goBack();
  await expect(page.getByTestId('blind-sheet')).toHaveCount(0);
  await expect(page.locator('body')).not.toHaveClass(/xp-sheet-open/);
  await expect(page.getByTestId('second-inbox')).toBeVisible();
});

test('بند مفتوح بالعرض أخفته التصفية ثم دُوّر الجهاز: لا صفحة مخفية تحبس التمرير', async ({ page }) => {
  await open(page, 'second', { on: 'second panel', size: { width: 844, height: 390 } });
  await page.getByTestId('xs-tab-sessions').click();
  await expect(page.getByTestId('second-inbox')).toBeHidden();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByTestId('blind-sheet')).toHaveCount(0);
  await expect(page.locator('body')).not.toHaveClass(/xp-sheet-open/);
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).overflowY)).not.toBe('hidden');
});
