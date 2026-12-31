// «الإشراف» في بوابة الخبير (S1 إلى S3): البند يُفتح بمحتواه قبل قراره، والتراجع على الصف، و«ذكّره» بنتيجته، والعنوان يحفظ العرض
// والبند بعد التحديث وزر الرجوع، والخبير العادي لا يرى منه شيئًا. الأعداد من منطق الخادم نفسه (overviewOf)، والخلفية مُحاكاة
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { openRow } from './support/xp-rows.js';
import { OVERVIEW_KINDS, overviewOf, slimPeople } from '../supabase/functions/leaders-api/supervisor-view.js';
import { XP_COUNTS_AR, XP_SUP_AR as T, XP_VIEW_AR } from '../supabase/functions/leaders-api/labels.js';

const PORTAL = 'http://localhost:4304/x';
const SUP = `${PORTAL}?view=supervision`;
const DARK = 'mi_leaders_xp_theme';
const SHOTS = process.env.SHOTS;
if (SHOTS) test.use({ deviceScaleFactor: 2 });
const shot = async (page, name, fullPage = false) => { if (SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: `${SHOTS}/${name}-${page.viewportSize().width}.png`, fullPage }); } };
const ago = (d) => new Date(Date.now() - d * 864e5 - 6e4).toISOString();
const FULL = JSON.parse(readFileSync('e2e/initiative-doc-fixture.json', 'utf8'));
const FW = [{ dimension: 'impact', criteria: [{ key: 'case', title: 'وضوح المسوّغ والبدائل', anchors: ['1', '2', '3', '4'] }] }];
const DOC = { ...FULL, checks: [], sections: FULL.sections.map((s) => (s.key === 'options-analysis' ? { ...s, gap: { complete: false, missing: ['معايير المقارنة وأوزانها'] } } : { ...s, gap: { complete: true, missing: [] } })),
  review_levels: { frameworks: FW, chapters: FULL.sections.map((s) => ({ key: s.key, title: s.title, dimension: s.dimension })) } };

const J = [['fb', 'المشرف العام'], ['j1', 'د. منى السالم'], ['j2', 'م. راكان الفهد']];
const person = (id, name, j, org) => ({ id, name, cohort_id: 'c1', cohort_name: 'دفعة الخريف', org_id: org ? 'o1' : null, org_name: org ? 'جهة أ' : null, org: org ? 'جهة أ' : '', judge_id: J[j][0], judge: J[j][1], ...(j === 0 ? { judge_fallback: true } : {}) });
const PEOPLE = [person('p1', 'سالم الحربي', 0), person('p2', 'نورة القحطاني', 1, true), person('p3', 'خالد العتيبي', 1), person('p4', 'هند الشمري', 2, true)];
const ITEMS = [
  { kind: 'model_gate', id: 'g1', participant_id: 'p1', at: ago(2) }, { kind: 'model_gate', id: 'g2', participant_id: 'p2', at: ago(9) },
  { kind: 'capstone', id: 'p3', participant_id: 'p3', at: ago(4) }, { kind: 'model', id: 'm1', participant_id: 'p2', at: ago(3), sub: 'خريطة أصحاب المصلحة' },
  { kind: 'model', id: 'm2', participant_id: 'p4', at: ago(1), sub: 'سجل المخاطر' }, { kind: 'guidance', id: 'q1', participant_id: 'p4', at: ago(1) },
];
const FIELDS = [{ key: 'title', label: 'اسم المبادرة', type: 'text' }, { key: 'problem', label: 'المشكلة', type: 'textarea' }, { key: 'impact', label: 'الأثر المتوقع', type: 'textarea' }];
const ANSWERS = { title: 'تقليص زمن خدمة المستفيد', problem: 'ينتظر المستفيد أحد عشر يومًا في المتوسط بين تقديم الطلب والرد عليه.', impact: 'خفض المدة إلى أربعة أيام خلال ستة أشهر.' };
const contentOf = (kind, id) => (kind === 'capstone' ? { type: 'document', doc: DOC, changes: null, rubric: FW[0].criteria, card_note: null, card_approval: { at: '2026-11-20', by_role: 'مستشار الدفعة' } }
  : kind === 'guidance' ? { type: 'guidance', text: 'كيف أبدأ مع الراعي؟', answers: [] }
  : { type: 'submission', submission: { id, answers: ANSWERS, fields: FIELDS } });

/** خلفية بحالتها: ما قُرّر يخرج، والتذكير يُحفظ وقته */
async function open(page, { url = SUP, supervisor = true, act, remind, item, dark = false } = {}) {
  const calls = [], gone = new Set(), reminded = {};
  const view = () => { const items = ITEMS.filter((x) => !gone.has(`${x.kind}:${x.id}`)); const o = overviewOf({ items, people: PEOPLE, cohorts: [{ id: 'c1', name: 'دفعة الخريف' }] }); return { success: true, supervisor: true, me: 'fb', ...o, judges: o.judges.map((j) => ({ ...j, reminded_at: reminded[j.id] || null })), people: slimPeople(PEOPLE) }; };
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const h = {
      'xp.dashboard': () => ({ success: true, supervisor, expert: { full_name: 'د. سارة الحربي', roles: ['advisor'], dimensions: ['impact'], levels: ['beginner'] }, stats: {}, rating: { count: 0, min: 5 }, criteria: {}, advisor_cohorts: [], requests: [], sessions: [], queue: { items: [], by_key: {}, by_type: {}, total: 0, stuck: [], idle: [], per: {}, participants_waiting: 0 } }),
      'xp.reviews': () => ({ success: true, advisor: true, supervisor, items: [], capstones: [], gates_counted: 0, capstones_counted: 0, read_counted: 0 }),
      'xp.participants': () => ({ success: true, items: [], cohorts: [] }), 'xp.peer-list': () => ({ success: true, advisor: false, cohorts: [], items: [], pending: 0 }), 'xp.sus-state': () => ({ success: true, ready: true, due: false }),
      'xp.overview': view,
      'xp.overview-item': () => item?.(b) || { success: true, mine: false, item: view().items.find((x) => x.kind === b.kind && x.id === b.id), content: contentOf(b.kind, b.id), history: [{ at: ago(12), what: 'submission.returned' }] },
      'xp.overview-act': () => { const r = act?.(b) || { success: true }; if (r.success) gone.add(`${b.kind}:${b.id}`); return r; },
      'xp.overview-remind': () => { const r = remind?.(b) || { success: true, reminded_at: new Date().toISOString() }; if (r.success) reminded[b.expert_id] = r.reminded_at; return r; },
    }[b.action];
    return route.fulfill({ json: h ? h() : { success: true } });
  });
  await page.addInitScript(() => localStorage.setItem('mi_leaders_expert_session', 'x'.repeat(40)));
  if (dark) await page.addInitScript((k) => localStorage.setItem(k, 'dark'), DARK);
  await page.goto(url);
  return calls;
}
const row = (page, key) => page.locator(`[data-xs-row="${key}"]`);
const n = (calls, action) => calls.filter((c) => c.action === action).length;
const noHScroll = (page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);

for (const [w, h] of [[1440, 900], [390, 844]]) {
  test(`${w}: ترتيب الصفحة، والتصفية بلا طلب، وفتح البند بمحتواه ثم اعتماده والتراجع عنه`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    const calls = await open(page);
    await expect(page.getByTestId('xs-none').getByTestId('xs-row')).toHaveCount(1);
    await expect(page.getByTestId('xs-g-blocking').getByTestId('xs-row')).toHaveCount(2);
    await expect(page.getByTestId('xs-g-reading').getByTestId('xs-row')).toHaveCount(2);
    const tops = await page.evaluate(() => ['xs-none', 'xs-judges', 'xs-g-blocking', 'xs-g-reading', 'xs-g-fyi'].map((t) => document.querySelector(`[data-testid="${t}"]`).getBoundingClientRect().top));
    expect([...tops].sort((a, b) => a - b)).toEqual(tops);
    // من عنده البند من سلّم الملكية: داخل مهلته عند المراجع، وبعد ضعفها عند الإدارة، وبلا محكّم عند المشرف
    await expect(row(page, 'model_gate:g1')).toContainText(T.holder.supervisor);
    await expect(row(page, 'model_gate:g2')).toContainText(T.holder.admin);
    // عدد «للعلم» في الرأس عدد بنوده في القائمة
    await expect(page.getByTestId('xs-total')).toContainText(XP_COUNTS_AR.fyi(1));
    await expect(page.getByTestId('xs-g-fyi').getByTestId('xs-row')).toHaveCount(1);
    await noHScroll(page);
    await shot(page, 'view', true);
    // هدف اللمس 44
    const small = await page.evaluate(() => [...document.querySelectorAll('[data-testid="xp-supervision"] button, [data-testid="xp-supervision"] summary, [data-testid="xp-supervision"] select')].filter((el) => el.getClientRects().length && el.getBoundingClientRect().height < 43.5).map((el) => el.textContent));
    expect(small).toEqual([]);
    const before = n(calls, 'xp.overview');
    await page.getByTestId('xs-judge').filter({ hasText: 'راكان' }).getByRole('button', { name: /اعرض بنود/ }).click();
    await expect(page.getByTestId('xs-row')).toHaveCount(2);
    await page.getByTestId('xs-clear').click();
    await expect(page.getByTestId('xs-row')).toHaveCount(6);
    expect(n(calls, 'xp.overview')).toBe(before);

    // الجهة والدفعة في الصف وفي رأس البند، بالسطر نفسه في صندوق الخبير
    await expect(row(page, 'model_gate:g2').getByTestId('xp-scope')).toHaveText('جهة أ · دفعة الخريف');
    await expect(row(page, 'model_gate:g1').getByTestId('xp-scope')).toHaveText('أفراد · دفعة الخريف');
    await row(page, 'model_gate:g2').getByTestId('xs-open').click();
    const panel = page.getByTestId('xs-panel');
    await expect(panel.locator('.xs-head').getByTestId('xp-scope')).toHaveText('جهة أ · دفعة الخريف');
    await expect(panel).toContainText(ANSWERS.problem);
    await expect(panel.getByTestId('xs-facts')).toContainText('د. منى السالم');
    await expect(panel.getByTestId('xs-facts')).toContainText(/تنتهي \d+ [^\d]+ 20\d\d/);
    await expect(panel.getByTestId('xs-history')).toContainText(T.events['submission.returned']);
    expect(calls.find((c) => c.action === 'xp.overview-item')).toMatchObject({ kind: 'model_gate', id: 'g2' });
    await expect(page).toHaveURL(/item=model_gate(:|%3A)g2/);
    await expect(panel.getByTestId('xs-bar')).toHaveCount(1);
    await expect(panel.getByTestId('xs-approve')).toBeInViewport();
    await shot(page, 'panel');
    await panel.getByTestId('xs-approve').click();
    await expect(panel.getByTestId('xs-confirm')).toBeDisabled();
    await panel.getByRole('radio').nth(2).click();
    await shot(page, 'panel-approve');
    await panel.getByTestId('xs-confirm').click();
    await expect(panel).toHaveCount(0);
    const g2 = row(page, 'model_gate:g2');
    await expect(g2.getByTestId('undo-toast')).toBeVisible();
    await shot(page, 'undo');
    await g2.getByTestId('undo-btn').click();
    await expect(g2.getByTestId('xs-open')).toBeVisible();
    expect(n(calls, 'xp.overview-act')).toBe(0);
    // الإعادة بملاحظة: نتيجتها على الصف نفسه، بلا إعادة تحميل
    await g2.getByTestId('xs-open').click();
    await panel.getByTestId('xs-return').click();
    await panel.getByTestId('xs-note').fill('حدّد المؤشر ومصدر قياسه.');
    await panel.getByTestId('xs-confirm').click();
    await g2.getByTestId('undo-now').click();
    await expect(g2.getByTestId('xs-result')).toContainText(T.done.return);
    expect(calls.find((c) => c.action === 'xp.overview-act')).toMatchObject({ kind: 'model_gate', id: 'g2', decision: 'return', note: 'حدّد المؤشر ومصدر قياسه.' });
    expect(n(calls, 'xp.overview')).toBe(before);
  });

  test(`${w}: نموذج القراءة «علّمه مقروءًا» بلا اعتماد ولا إعادة`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    const calls = await open(page);
    await openRow(page, 'reading');
    await row(page, 'model:m1').getByTestId('xs-open').click();
    const panel = page.getByTestId('xs-panel');
    await expect(panel.getByTestId('xs-read')).toHaveText(T.read);
    await expect(panel.getByTestId('xs-approve')).toHaveCount(0);
    await expect(panel.getByTestId('xs-return')).toHaveCount(0);
    await expect(panel.getByTestId('xs-read')).toBeEnabled();
    await shot(page, 'panel-reading');
    await panel.getByTestId('xs-read').click();
    await row(page, 'model:m1').getByTestId('undo-now').click();
    await expect(row(page, 'model:m1').getByTestId('xs-result')).toContainText(T.done.read);
    expect(calls.find((c) => c.action === 'xp.overview-act')).toMatchObject({ kind: 'model', id: 'm1', decision: 'read' });
  });

  test(`${w}: الوثيقة في لوحة القرار بمعيارها وفجواتها وإعادتها بملاحظة`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await open(page);
    await row(page, 'capstone:p3').getByTestId('xs-open').click();
    const panel = page.getByTestId('xs-panel');
    await expect(panel.locator('iframe[data-testid="doc-frame"]')).toBeVisible();
    await page.waitForFunction(() => !!document.querySelector('iframe[data-testid="doc-frame"]')?.contentDocument?.querySelector('[data-sec]'));
    await expect(panel.getByTestId('xs-return')).toBeInViewport();
    await expect(panel.getByTestId('xs-approve')).toHaveCount(0);
    await shot(page, 'panel-document');
    if (w < 900) await panel.getByTestId('xs-doc-tabs').getByRole('radio').nth(1).click();
    await expect(panel.getByTestId('gap-panel')).toBeVisible();
    await shot(page, 'panel-gaps');
    // ملء اللوحة بلا تمرير أفقي
    expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  });

  test(`${w}: «ذكّره» لمن تجاوز المهلة، ونتيجته ووقته في صفه، والحد برسالته`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    const calls = await open(page);
    const late = page.getByTestId('xs-judge').filter({ hasText: 'منى' });
    await expect(page.getByTestId('xs-remind')).toHaveCount(1);
    await late.getByTestId('xs-remind').click();
    await expect(late.getByTestId('xs-reminded')).toContainText(T.reminded);
    await expect(late.getByTestId('xs-remind')).toHaveCount(0);
    expect(calls.find((c) => c.action === 'xp.overview-remind')).toMatchObject({ expert_id: 'j1' });
    await shot(page, 'reminded', true);
    await page.reload();
    await expect(late.getByTestId('xs-reminded')).toContainText('ذُكّر');
    await expect(late.getByTestId('xs-remind')).toHaveCount(0);
  });
}

test('الهاتف: بند فُتح من رابطه وقسمه مطوي، صفه بعد القرار ظاهر بعدّاد التراجع، ونطاق بلا بنود سطر واحد', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, { url: `${SUP}&item=model:m1` });
  const panel = page.getByTestId('xs-panel');
  await expect(page.locator('details.xi-row[data-row="reading"]')).not.toHaveAttribute('open', '');
  await panel.getByTestId('xs-read').click();
  await expect(row(page, 'model:m1').getByTestId('undo-toast')).toBeVisible();
  // من لا بند عنده مطوي بعدده، ومن تأخر عنده بند «ذكّره» في سطره
  await expect(page.getByTestId('xs-judge').filter({ hasText: 'منى' }).getByRole('button', { name: T.remind })).toBeVisible();
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    if (JSON.parse(route.request().postData() || '{}').action !== 'xp.overview') return route.fallback();
    const o = overviewOf({ items: [], people: PEOPLE.slice(1), cohorts: [{ id: 'c1', name: 'دفعة الخريف' }] });
    return route.fulfill({ json: { success: true, supervisor: true, me: 'fb', ...o, people: slimPeople(PEOPLE.slice(1)) } });
  });
  await page.goto(SUP);
  await expect(page.getByTestId('xs-empty')).toHaveText(T.empty);
  await expect(page.getByTestId('xs-filter-row')).toHaveCount(0);
  await expect(page.getByTestId('xs-total')).toHaveCount(0);
  await noHScroll(page);
});

// تباين نص عنصر مع أقرب خلفية معتمة تحته، من الألوان المحسوبة
const contrast = (loc) => loc.evaluate((el) => {
  // اللون كما يُرسم: color-mix يعود oklab فلا تُقرأ أرقامه قنواتٍ
  const cx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgb = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const m = cx.getImageData(0, 0, 1, 1).data; return { v: [...m.slice(0, 3)], a: m[3] / 255 }; };
  const lum = (v) => { const [r, g, b] = v.map((x) => { const y = x / 255; return y <= 0.03928 ? y / 12.92 : ((y + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  let bg = el;
  while (bg && rgb(getComputedStyle(bg).backgroundColor).a < 1) bg = bg.parentElement;
  const [a, b] = [lum(rgb(getComputedStyle(el).color).v), lum(rgb(getComputedStyle(bg || document.documentElement).backgroundColor).v)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
});
for (const [w, h] of [[1440, 900], [390, 844]]) {
  test(`${w}: اللوحة مقروءة بالمظهر الداكن`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await open(page, { dark: true });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await contrast(page.locator(w > 620 ? '.xs-table td.bad' : '.xs-row b.bad').first())).toBeGreaterThan(4.5);
    expect(await contrast(page.getByTestId('xs-late').first())).toBeGreaterThan(4.5);
    await shot(page, 'dark-view', true);
    await row(page, 'model_gate:g2').getByTestId('xs-open').click();
    const panel = page.getByTestId('xs-panel');
    await expect(panel).toContainText(ANSWERS.problem);
    await page.waitForTimeout(400);
    for (const l of [panel.locator('#xs-title'), panel.getByText(ANSWERS.problem), panel.getByTestId('xs-approve'), panel.getByTestId('xs-return'), panel.getByTestId('xs-close')]) expect(await contrast(l)).toBeGreaterThan(4.5);
    await shot(page, 'dark-panel');
    await panel.getByTestId('xs-approve').click();
    await panel.getByRole('radio').nth(2).click();
    await page.waitForTimeout(300);
    for (const l of [panel.getByRole('radio').first().locator('small'), panel.getByTestId('xs-confirm'), panel.getByTestId('xs-note')]) expect(await contrast(l)).toBeGreaterThan(4.5);
    await shot(page, 'dark-panel-approve');
  });
}

test('مغادرة «الإشراف» في نافذة التراجع: القرار يُرسل، وما لم يُحفظ يُقال في صندوقك باسم المشارك', async ({ page }) => {
  const calls = await open(page, { act: () => ({ success: false, message: T.decided, code: 'decided' }) });
  await row(page, 'model:m2').getByTestId('xs-open').click();
  await page.getByTestId('xs-read').click();
  await expect(row(page, 'model:m2').getByTestId('undo-toast')).toBeVisible();
  await page.getByTestId('xs-tab-mine').click();
  await expect(page.locator('.banner.warn')).toContainText(T.lost('هند الشمري', T.decided));
  expect(n(calls, 'xp.overview-act')).toBe(1);
});

test('وثيقة فُتحت من «الإشراف»: زر الرجوع يسمي «الإشراف» ويعود إليه', async ({ page }) => {
  await open(page, { url: `${SUP}&item=capstone:p3`, item: (b) => ({ success: true, mine: true, item: { kind: b.kind, id: b.id, participant_id: 'p3', participant: 'خالد العتيبي', kind_ar: 'وثيقة المبادرة', bucket: 'blocking', actions: [] }, content: contentOf(b.kind, b.id), history: [] }) });
  await page.getByTestId('xs-open-decision').click();
  await expect(page).toHaveURL(/\/x\/c\/p3/);
  await page.getByRole('button', { name: XP_VIEW_AR.backTo('supervision') }).click();
  await expect(page).toHaveURL(/view=supervision/);
  await expect(page.getByTestId('xs-tab-sup')).toHaveAttribute('aria-current', 'page');
});

test('محكّم مستقل على مبادرة المشارك: يقرأ بلا قرار ولا تاريخ، والسبب في الشريط', async ({ page }) => {
  await open(page, { item: (b) => (b.kind === 'capstone' ? { success: true, mine: false, blind: true, history: [], item: { ...overviewOf({ items: ITEMS, people: PEOPLE }).items.find((x) => x.kind === 'capstone'), actions: [] }, content: { type: 'document', blind: true, doc: DOC } } : null) });
  await row(page, 'capstone:p3').getByTestId('xs-open').click();
  const panel = page.getByTestId('xs-panel');
  await expect(panel.locator('iframe[data-testid="doc-frame"]')).toBeVisible();
  await expect(panel.getByTestId('xs-bar')).toHaveText(T.independent);
  await expect(panel.getByTestId('xs-bar').getByRole('button')).toHaveCount(0);
  await expect(panel.getByTestId('xs-history')).toHaveCount(0);
  await shot(page, 'panel-independent');
});

test('العنوان: التحديث يبقي «الإشراف» والبند، والرجوع يغلق البند ثم يعود إلى صندوقك، وEsc يعيد التركيز إلى الصف', async ({ page }) => {
  await open(page, { url: PORTAL });
  await page.getByTestId('xs-tab-sup').click();
  await expect(page).toHaveURL(/view=supervision/);
  await row(page, 'model_gate:g1').getByTestId('xs-open').click();
  await expect(page.getByTestId('xs-panel')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('xs-panel')).toContainText('سالم الحربي');
  await page.goBack();
  await expect(page.getByTestId('xs-panel')).toHaveCount(0);
  await expect(page.getByTestId('xp-supervision')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('xp-supervision')).toBeVisible();
  await row(page, 'model_gate:g1').getByTestId('xs-open').click();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('xs-panel')).toHaveCount(0);
  await expect(row(page, 'model_gate:g1').getByTestId('xs-open')).toBeFocused();
  await page.goBack();
  await expect(page.getByTestId('xp-supervision')).toHaveCount(0);
  await expect(page.getByTestId('xs-tab-mine')).toHaveAttribute('aria-current', 'page');
  await expect(page).not.toHaveURL(/view=/);
});

test('ما يرفضه الخادم: رسالته على الصف والبند باقٍ، وبند قُرّر قبلك بسطر ومخرج', async ({ page }) => {
  await open(page, { act: () => ({ success: false, message: T.decided, code: 'decided' }), item: (b) => (b.kind === 'capstone' ? { success: false, code: 'decided', message: T.decided } : null) });
  await row(page, 'model:m2').getByTestId('xs-open').click();
  await page.getByTestId('xs-read').click();
  await row(page, 'model:m2').getByTestId('undo-now').click();
  await expect(row(page, 'model:m2').getByTestId('xs-row-msg')).toContainText(T.decided);
  await expect(row(page, 'model:m2').getByTestId('xs-open')).toBeVisible();
  await row(page, 'capstone:p3').getByTestId('xs-open').click();
  await expect(page.getByTestId('xs-error')).toContainText(T.gone);
  await expect(page.getByTestId('xs-bar')).toHaveCount(0);
});

test('الخبير العادي لا يرى شيئًا من «الإشراف»، ولو كتب عنوانه', async ({ page }) => {
  const calls = await open(page, { supervisor: false });
  await expect(page.getByTestId('xs-tabs').getByRole('link')).toHaveText([/^صندوقك/, 'مشاركوك', 'الجلسات والحضور']);
  await expect(page.getByTestId('xp-supervision')).toHaveCount(0);
  await expect(page.getByText(T.title, { exact: true })).toHaveCount(0);
  await expect(page.getByText('نظرة المشرف')).toHaveCount(0);
  expect(n(calls, 'xp.overview') + n(calls, 'xp.overview-item')).toBe(0);
});

test('ترويسة «الإشراف»: الرسائل والحساب والخروج حاضرة كما في صندوقك، والرجوع من الرسائل يعيد العرض', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const calls = await open(page);
  await expect(row(page, 'capstone:p3')).toBeVisible();
  await expect(page.locator('.xp-msgs-btn')).toBeVisible();
  await expect(page.locator('.xpp-acct-btn')).toBeVisible();
  await expect(page.locator('.xpp-head-btn.logout')).toBeVisible();
  await shot(page, 'view', true);
  await page.locator('.xp-msgs-btn').click();
  await page.getByRole('button', { name: '→ الإشراف' }).click();
  await expect(row(page, 'capstone:p3')).toBeVisible();
  await page.locator('.xpp-head-btn.logout').click();
  await expect.poll(() => n(calls, 'xp.logout')).toBe(1);
});
