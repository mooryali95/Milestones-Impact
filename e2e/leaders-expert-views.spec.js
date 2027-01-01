// عروض بوابة الخبير (X3 إلى X5): العرض من العنوان (تحديث ورجوع وروابط قديمة وجديدة)، وكل عرض يطلب بياناته وحدها، والترويسة في
// كل عرض، وصفحة المحكّم وحده، ومساحة القرار بثلاث مناطق على الحاسوب وعمود على الهاتف، والتالي بعد القرار. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { openAccountMenu } from './support/phone-menu.js';
import { PANEL_AR, XP_SUP_AR, XP_VIEW_AR as T } from '../supabase/functions/leaders-api/labels.js';
import { guardDesign } from './support/design-guard.js';

guardDesign(test);

const PORTAL = 'http://localhost:4304/x';
const SHOTS = process.env.SHOTS;
if (SHOTS) test.use({ deviceScaleFactor: 2 });
const shot = async (page, name, fullPage = true) => { if (SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: `${SHOTS}/${name}-${page.viewportSize().width}.png`, fullPage }); } };
const ago = (d) => new Date(Date.now() - d * 864e5 - 36e5).toISOString();
const inD = (d) => new Date(Date.now() + d * 864e5).toISOString();
const FIELDS = [{ key: 'title', label: 'اسم المبادرة' }, { key: 'problem', label: 'المشكلة' }, { key: 'impact', label: 'الأثر المتوقع' }];
const card = (id, name, d) => ({ id, participant_id: `p-${id}`, status: 'submitted', submitted_at: ago(d), participants: { full_name: name, organization_name: 'هيئة المثال' }, learning_models: { key: 'initiative-charter', title_ar: 'بطاقة المبادرة', fields: FIELDS } });
const read = (id, name, d) => ({ ...card(id, name, d), learning_models: { key: 'stakeholders', title_ar: 'خريطة أصحاب المصلحة', fields: [] } });
const DOC = JSON.parse(readFileSync('e2e/initiative-doc-fixture.json', 'utf8'));
const FW = [{ dimension: 'impact', criteria: [{ key: 'case', title: 'وضوح المسوّغ والبدائل', anchors: ['1', '2', '3', '4'] }] }];
const FULL = { ...DOC, checks: [], sections: DOC.sections.map((s) => ({ ...s, gap: s.key === 'options-analysis' ? { complete: false, missing: ['معايير المقارنة وأوزانها'] } : { complete: true, missing: [] } })),
  review_levels: { frameworks: FW, chapters: DOC.sections.map((s) => ({ key: s.key, title: s.title, dimension: s.dimension })) } };
const PERSON = (id, name, needs, stuck = 0) => ({ id, name, cohort: 'دفعة الخريف', advisor: true, level_ar: 'متوسط', approved: true, stage: 'التوجيه', progress: 45, late: 0, needs, stuck_days: stuck });
const NO_PANEL = { success: true, items: [], page: 1, pages: 1, total: 0, progress: { done: 0, total: 0, open: 0, soon: 0, late: 0, text: '' }, summaries: [] };
const PANEL = { ...NO_PANEL, total: 2, progress: { done: 1, total: 3, open: 2, soon: 1, late: 0, text: 'سلّمت 1 من 3' },
  items: [{ id: 'pa1', name: 'رقمنة التصاريح البلدية', state: 'open', overdue: false, due_date: '2099-01-10', cohort_id: 'k1' }, { id: 'pa2', name: 'تقليل هدر الأدوية', state: 'open', overdue: false, due_date: '2099-01-12', cohort_id: 'k1' }] };

async function mount(page, path = '', { judge = false, dark = false, panel = judge ? PANEL : NO_PANEL, over = {} } = {}) {
  const calls = [];
  const s = { gates: judge ? [] : [card('g1', 'سالم الحربي', 1), card('g2', 'هدى الغامدي', 6), card('g3', 'خالد العتيبي', 4)], caps: judge ? [] : [{ participant_id: 'd1', submitted_at: ago(9), participants: { full_name: 'ماهر الدوسري', organization_name: 'هيئة المثال' } }] };
  const people = judge ? [] : [PERSON('p-g1', 'سالم الحربي', 1), PERSON('p-g2', 'هدى الغامدي', 2, 6), PERSON('p-g3', 'خالد العتيبي', 1), PERSON('d1', 'ماهر الدوسري', 1), PERSON('p9', 'ريم الشهري', 0)];
  const changes = judge ? [] : [{ type: 'card', key: 'card_reopen', n: 1, participant_id: 'c1', name: 'منى القحطاني', since: ago(3), is_test: false, text: 'طلب تعديل بطاقة' }];
  const queue = () => ({ items: changes, by_key: { card: s.gates.length, ...(changes.length ? { card_reopen: 1 } : {}) }, by_type: {}, total: s.gates.length + changes.length, idle: judge ? [] : [{ participant_id: 'p9', name: 'ريم الشهري', mentor: true, days: 9 }], stuck: [], per: {}, participants_waiting: people.length });
  const answers = (b) => ({ title: `مبادرة ${b.id}`, problem: 'ينتظر المستفيد أحد عشر يومًا في المتوسط بين تقديم الطلب والرد عليه.', impact: 'خفض المدة إلى ثلاثة أيام خلال ستة أشهر من الإطلاق.' });
  const h = {
    'xp.reviews': () => ({ success: true, advisor: !judge, items: [...s.gates, ...(judge ? [] : [read('m1', 'ريم الشهري', 1)])], capstones: s.caps, gates_counted: s.gates.length, capstones_counted: s.caps.length, read_counted: judge ? 0 : 1, gates_late_counted: s.gates.filter((x) => Date.parse(x.submitted_at) < Date.now() - 3 * 864e5).length, capstones_late_counted: s.caps.length,
      team_items: judge ? [] : [{ participant_id: 't1', can_decide: true, submitted_at: ago(2), participants: { full_name: 'سعد المطيري' } }] }),
    'xp.participants': (b) => (b.part ? { success: true, queue: queue() } : { success: true, items: people, cohorts: [], queue: queue() }),
    'xp.peer-list': () => ({ success: true, advisor: false, cohorts: [], items: [], pending: 0 }),
    'xp.sus-state': () => ({ success: true, ready: true, due: false }),
    'xp.second-opinions': () => ({ success: true, items: [] }),
    'xp.panel-calls': () => ({ success: true, calls: [] }),
    'xp.panel-items': () => panel,
    'xp.returned-mine': () => ({ success: true, items: [], total: 0 }),
    'xp.workshops': () => ({ success: true, sessions: [] }),
    'xp.f360': () => ({ success: true, items: [] }),
    'xp.messages': () => ({ success: true, unread: 0, muted: [], categories: [], items: [] }),
    'xp.review-item': (b) => ({ success: true, item: { ...s.gates.find((x) => x.id === b.id), fields: FIELDS, answers: answers(b) } }),
    'xp.card': (b) => { const it = s.gates.find((x) => x.id === b.id); return it ? { success: true, state: 'open', item: { ...it, fields: FIELDS, answers: answers(b) } } : { success: true, state: 'decided', status: 'reviewed' }; },
    'xp.review': (b) => { s.gates = s.gates.filter((x) => x.id !== b.id); return { success: true }; },
    'xp.capstone-doc': () => ({ success: true, doc: FULL, changes: null, rubric: FW[0].criteria }),
    'xp.capstone-journey': () => ({ success: true, rubric: [], journey: { items: [], baseline: null, options: [] }, compare: null }),
    'xp.participant': () => ({ success: false, message: 'ملف غير متاح في المحاكاة' }),
  };
  // over(الحالة): ما يخص اختبارًا بعينه من ردود الخادم
  Object.assign(h, typeof over === 'function' ? over(s) : over);
  h['xp.dashboard'] = (b) => ({
    success: true, features: {}, expert: { full_name: 'د. سارة الحربي', title: 'مستشارة', roles: [judge ? 'judge' : 'advisor'], bio: 'خبرة', weekly_hours: 4, dimensions: ['impact'], levels: ['beginner'] },
    stats: { hours: judge ? 0 : 12, participants: people.length, attended: judge ? 0 : 6, upcoming: judge ? 0 : 1, no_show: 0 }, rating: { count: 0, min: 5 }, criteria: {}, advisor_cohorts: judge ? [] : [{ id: 'k1', name: 'دفعة الخريف' }], hall_live: null, assignments: h.assignments?.() ?? [], requests: [],
    sessions: judge ? [] : [{ id: 's1', status: 'booked', participant: 'سالم الحربي', starts_at: inD(2), ends_at: inD(2.03), join_url: 'https://meet.example.org/x' }],
    ...(b.lite ? {} : { queue: b.view === 'inbox' ? queue() : null, preload: b.view === 'inbox'
      ? { reviews: h['xp.reviews'](), peers: h['xp.peer-list'](), sus: h['xp.sus-state'](), second: h['xp.second-opinions'](), panel_calls: h['xp.panel-calls'](), panel_items: h['xp.panel-items'](), returned: h['xp.returned-mine'](), workshops: h['xp.workshops'](), deferred: ['participants', 'f360'] }
      : b.view === 'people' ? { participants: h['xp.participants'](b), f360: h['xp.f360'](), deferred: ['reviews', 'peers', 'sus', 'workshops', 'second', 'panel_calls', 'panel_items', 'returned'] }
        : { workshops: h['xp.workshops'](), deferred: ['reviews', 'participants', 'peers', 'sus', 'f360', 'second', 'panel_calls', 'panel_items', 'returned'] } }),
  });
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    if (b.action.startsWith('xp.')) calls.push(b);
    await route.fulfill({ json: (await h[b.action]?.(b)) ?? { success: true } });
  });
  await page.addInitScript(() => localStorage.setItem('mi_leaders_expert_session', 'x'.repeat(40)));
  if (dark) await page.addInitScript(() => localStorage.setItem('mi_leaders_xp_theme', 'dark'));
  await page.goto(PORTAL + path);
  return calls;
}
const TAB = { '': 'xs-tab-mine', people: 'xs-tab-people', sessions: 'xs-tab-sessions' };
const onView = async (page, v) => { await expect(page.getByTestId(TAB[v])).toHaveAttribute('aria-current', 'page'); await expect(page.locator('.xpp')).toHaveAttribute('data-view', v || 'inbox'); };
const noHScroll = (page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
const names = (calls) => [...new Set(calls.map((c) => c.action))];
// تباين النص مع أقرب خلفية معتمة تحته
const contrast = (loc) => loc.evaluate((el) => {
  // اللون كما يُرسم: color-mix يعود oklab فلا تُقرأ أرقامه قنواتٍ
  const cx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgb = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const m = cx.getImageData(0, 0, 1, 1).data; return { v: [...m.slice(0, 3)], a: m[3] / 255 }; };
  const lum = (v) => { const [r, g, b] = v.map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const layers = [];
  for (let n = el; n; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c.a > 0) layers.push(c); if (c.a === 1) break; }
  const bg = layers.reverse().reduce((b, c) => b.map((x, i) => x * (1 - c.a) + c.v[i] * c.a), [255, 255, 255]);
  const [a, b] = [lum(rgb(getComputedStyle(el).color).v), lum(bg)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
});

for (const [w, hgt] of [[1440, 900], [390, 844]]) {
  test(`${w}: كل عرض بعنوانه يبقى بعد التحديث، والرجوع يعود إلى ما قبله، والترويسة حاضرة، ولا تمرير أفقي`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: hgt });
    await mount(page);
    await onView(page, '');
    await expect(page.getByTestId('xp-queue').locator('.xpp-qrow')).toHaveCount(6);
    // مبادرة الفريق صف في الطابور نفسه، لا قائمة ثانية
    await expect(page.getByTestId('xp-queue')).toContainText('سعد المطيري');
    await expect(page.getByTestId('xs-tab-sup')).toHaveCount(0);
    await shot(page, 'inbox');
    for (const v of ['people', 'sessions']) {
      await page.getByTestId(TAB[v]).click();
      await expect(page).toHaveURL(new RegExp(`view=${v}`));
      await onView(page, v);
      await expect(page.getByRole('heading', { level: 1, name: T.tab[v] })).toBeFocused();
      await openAccountMenu(page);
      for (const l of [page.locator('.xp-msgs-btn'), page.getByTestId('xp-account'), page.locator('.xpp-head-btn.logout')]) await expect(l).toBeVisible();
      if (w === 390) { await shot(page, 'account-menu', false); await page.keyboard.press('Escape'); }
      await noHScroll(page);
      await shot(page, v);
    }
    await page.reload();
    await onView(page, 'sessions');
    await expect(page.getByRole('region', { name: w > 620 ? T.upcoming : 'القادمة', exact: true })).toContainText('سالم الحربي');
    await page.goBack();
    await onView(page, 'people');
    await expect(page.getByRole('region', { name: new RegExp(T.roster) })).toContainText('ريم الشهري');
    await page.goBack();
    await onView(page, '');
    await expect(page.getByTestId('xp-inbox-total')).toHaveText('6');
  });
}

test('الروابط: القديم يفتح عرضه ويُكتب عنوانه الحالي، والجديد كما هو، و«الإشراف» لغير المشرف يقع على صندوقه', async ({ page }) => {
  await mount(page, '?ref=mine');
  await onView(page, 'people');
  await expect(page).toHaveURL(/view=people/);
  await expect(page).not.toHaveURL(/ref=/);
  for (const [url, v] of [['?ref=hall', 'sessions'], ['?ref=more,sessions', 'sessions'], ['?needs=1', 'people'], ['?view=sessions', 'sessions'], ['?view=people&q=ريم', 'people'], ['?k=card', ''], ['?read=model', ''], ['?view=x', ''], ['?view=supervision', '']]) {
    await page.goto(PORTAL + url);
    await onView(page, v);
  }
});

test('رابط البريد القديم للرسائل يفتحها، والرجوع إلى صندوقك، ومن عرض يعود إلى العرض نفسه', async ({ page }) => {
  await mount(page, '?tab=messages');
  await page.getByRole('button', { name: `→ ${T.tab['']}` }).click();
  await onView(page, '');
  await page.getByTestId(TAB.people).click();
  await page.locator('.xp-msgs-btn').click();
  await expect(page).toHaveURL(/tab=messages/);
  await page.reload();
  await page.getByRole('button', { name: `→ ${T.tab.people}` }).click();
  await onView(page, 'people');
});

test('كل عرض يطلب بياناته وحدها عند فتحه بعنوانه', async ({ page }) => {
  const people = await mount(page, '?view=people');
  await expect(page.getByRole('region', { name: new RegExp(T.roster) })).toContainText('ريم الشهري');
  await page.waitForTimeout(800);
  expect(names(people)).toEqual(['xp.dashboard']);
  expect(people[0].view).toBe('people');
  const at = people.length;
  await page.goto(`${PORTAL}?view=sessions`);
  await expect(page.getByRole('region', { name: T.upcoming })).toContainText('سالم الحربي');
  await page.waitForTimeout(800);
  expect(names(people.slice(at)).filter((a) => ['xp.reviews', 'xp.participants', 'xp.peer-list', 'xp.panel-items', 'xp.second-opinions'].includes(a))).toEqual([]);
});

for (const [w, hgt] of [[1440, 900], [390, 844]]) {
  test(`${w}: محكّم وحده: ما عليه وموعده وتقديره، بلا عروض ولا أقسام فارغة`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: hgt });
    await mount(page, '', { judge: true });
    await expect(page.getByTestId('panel-work')).toContainText('رقمنة التصاريح البلدية');
    await expect(page.getByTestId('xp-today-line')).toContainText(PANEL_AR.left(2, '').slice(0, 6));
    for (const id of ['xs-tabs', 'xp-inbox-kinds', 'xp-queue', 'xp-reading-sub', 'xp-role-line']) await expect(page.getByTestId(id), id).toHaveCount(0);
    await expect(page.getByText('بداية عملك في الشبكة')).toHaveCount(0);
    await noHScroll(page);
    await shot(page, 'judge-only');
  });
}
test('محكّم وحده أنهى ما عليه: تُقال له بلا صفحة فارغة', async ({ page }) => {
  await mount(page, '', { judge: true, panel: { ...NO_PANEL, progress: { done: 3, total: 3, open: 0, soon: 0, late: 0, text: 'سلّمت 3 من 3' } } });
  await expect(page.getByTestId('xp-today-line')).toHaveText(PANEL_AR.allDone);
  await expect(page.getByTestId('xs-tabs')).toHaveCount(0);
});

test('1440: مساحة وثيقة المبادرة ثلاث مناطق جنبًا إلى جنب، والتنقل في الطابور يفتح التالي ولا يراكم الرجوع', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mount(page);
  await page.locator('.xpp-qrow', { hasText: 'ماهر الدوسري' }).getByTestId('xp-q-review').or(page.locator('.xpp-qrow', { hasText: 'ماهر الدوسري' }).getByTestId('xp-open-decide')).click();
  await expect(page).toHaveURL(/\/x\/c\/d1/);
  const [list, doc, side] = [page.getByTestId('xw-list'), page.locator('iframe[data-testid="doc-frame"]'), page.getByTestId('gap-panel')];
  for (const l of [list, doc, side]) await expect(l).toBeVisible();
  await expect.poll(async () => { const [a, b, c] = await Promise.all([list, doc, side].map((l) => l.boundingBox())); return a.x >= b.x + b.width - 1 && b.x >= c.x + c.width - 1; }).toBe(true);
  await noHScroll(page);
  await shot(page, 'workspace-doc', false);
  await list.getByRole('link').or(list.getByRole('button')).filter({ hasText: 'هدى الغامدي' }).click();
  await expect(page).toHaveURL(/\/x\/g\/g2/);
  await expect(page.locator('.xpp-focus-head h3')).toContainText('هدى الغامدي');
  await shot(page, 'workspace-card', false);
  await page.goBack();
  await onView(page, '');
});

test('1440: التالي بعد قرار البطاقة، والقرار يُرسل مرة', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const calls = await mount(page);
  await page.locator('.xpp-qrow', { hasText: 'هدى الغامدي' }).getByTestId('xp-q-review').click();
  const panel = page.locator('.xpp-focus');
  await expect(panel).toHaveClass(/is-wide/);
  await expect(panel.locator('.xpp-focus-head h3')).toContainText('هدى الغامدي');
  await shot(page, 'inbox-focus', false);
  await panel.getByRole('radiogroup').getByRole('radio').nth(2).click();
  await panel.getByTestId('xp-q-approve').click();
  await expect(panel.locator('.xpp-focus-head h3')).not.toContainText('هدى الغامدي');
  await expect(panel).toBeVisible();
  await page.getByTestId('undo-now').first().click();
  await expect.poll(() => calls.filter((c) => c.action === 'xp.review').length).toBe(1);
});

test('390: مساحة القرار عمود واحد، وشريط القرار في متناول اليد، ورابط البطاقة يقول التالي بعد القرار', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mount(page, '/c/d1');
  await expect(page.getByTestId('expert-decision')).toBeVisible();
  await expect(page.getByTestId('xw-list')).toBeHidden();
  await shot(page, 'workspace-doc', false);
  await expect(page.getByTestId('xd-go')).toBeInViewport();
  // رُسمت الوثيقة وأخذت طولها قبل الضغط: المتصفح الآلي يمرر صفحة ما زالت تطول
  await page.waitForFunction(() => !!document.querySelector('iframe[data-testid="doc-frame"]')?.contentDocument?.querySelector('[data-sec]'));
  await expect.poll(() => page.evaluate(() => document.querySelector('iframe[data-testid="doc-frame"]').getBoundingClientRect().height)).toBeGreaterThan(844);
  await page.getByTestId('xd-go').click();
  await expect(page.getByTestId('decision-step')).toBeVisible();
  await noHScroll(page);
  await shot(page, 'workspace-decide', false);
  await page.goto(`${PORTAL}/g/g2`);
  const sheet = page.locator('.xpp-focus');
  await expect(sheet.getByTestId('xp-q-approve')).toBeInViewport();
  await noHScroll(page);
  await shot(page, 'workspace-card', false);
  await sheet.getByRole('radiogroup').getByRole('radio').nth(2).click();
  await sheet.getByTestId('xp-q-approve').click();
  await page.getByTestId('undo-now').first().click();
  await expect(page.getByTestId('xp-card-next')).toBeVisible();
  await shot(page, 'card-next', false);
  await page.getByTestId('xp-card-next').click();
  await expect(page).toHaveURL(/\/x\/(g|c)\/(?!g2)/);
});

for (const [w, hgt] of [[1440, 900], [390, 844]]) {
  test(`${w}: الداكن مقروء في كل عرض وفي مساحة القرار، وشريط لاصق واحد على الهاتف`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: hgt });
    await mount(page, '', { dark: true });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    const row = page.locator('.xpp-qrow').first();
    for (const l of [page.getByTestId('xs-tab-mine'), page.getByTestId('xs-tab-people'), page.getByTestId('xp-today-line'), row.locator('.xpp-qsub'), page.getByTestId('xp-open-first')]) expect(await contrast(l)).toBeGreaterThan(4.5);
    for (const l of await page.locator('.xpp-qrow .chip:visible').all()) expect(await contrast(l), await l.textContent()).toBeGreaterThan(4.5);
    await shot(page, 'dark-inbox');
    await page.getByTestId(TAB.people).click();
    expect(await contrast(page.locator('.xpp-person small').first())).toBeGreaterThan(4.5);
    if (w === 390) {
      const stuck = await page.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => ['sticky', 'fixed'].includes(getComputedStyle(e).position) && e.offsetParent).map((e) => e.className));
      expect(stuck.filter((c) => /xs-tabs|topbar|xpp/.test(String(c)))).toEqual(['xs-tabs']);
    }
    await page.goto(`${PORTAL}/g/g2`);
    const focus = page.locator('.xpp-focus');
    await expect(focus).toBeVisible();
    for (const l of [focus.locator('.xpp-focus-head h3'), focus.getByTestId('xp-q-approve'), focus.getByRole('radio').first(), focus.getByRole('radio').first().locator('small'), ...(w === 1440 ? [focus.locator('.xw-list .bad').first()] : [])]) expect(await contrast(l)).toBeGreaterThan(4.5);
    expect(await contrast(focus.locator('.xpp-age'))).toBeGreaterThan(4.5);
    // المعطّل خافت في الداكن أيضًا فلا يُظن فعلًا متاحًا
    const off = focus.getByTestId('xp-q-approve');
    await expect(off).toBeDisabled();
    expect(await off.evaluate((b) => { const p = document.createElement('i'); p.style.background = 'var(--brand-copper)'; document.body.append(p); const c = getComputedStyle(p).backgroundColor; p.remove(); return getComputedStyle(b).backgroundColor !== c; })).toBe(true);
    await shot(page, 'dark-card', false);
  });
}

test('لوحة المفاتيح: الشريط روابط تُفتح بـEnter، والقسم المفتوح مُعلن لقارئ الشاشة', async ({ page }) => {
  await mount(page);
  const nav = page.getByRole('navigation', { name: T.nav });
  await nav.getByRole('link', { name: T.tab.people }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: T.tab.people })).toBeFocused();
  await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
});

const FAIL = { success: false, message: 'تعذّر الحفظ الآن' };
const approve = async (page) => { const p = page.locator('.xpp-focus'); await p.getByRole('radiogroup').getByRole('radio').nth(2).click(); await p.getByTestId('xp-q-approve').click(); };
const openCard = (page, name) => page.locator('.xpp-qrow', { hasText: name }).getByTestId('xp-q-review').click();

test('قرار بطاقة لم يُحفظ بعد الانتقال إلى عرض آخر: يُقال باسم صاحبه، والبطاقة تعود بما كُتب فيها', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const calls = await mount(page, '', { over: { 'xp.review': () => FAIL } });
  await openCard(page, 'هدى الغامدي');
  await page.getByTestId('xp-q-note').fill('ملاحظة لهدى');
  await approve(page);
  await page.getByTestId(TAB.people).click();
  await expect(page.getByRole('alert').filter({ hasText: XP_SUP_AR.lost('هدى الغامدي', FAIL.message) })).toBeVisible();
  await expect.poll(() => calls.filter((c) => c.action === 'xp.review').length).toBe(1);
  await page.getByTestId(TAB['']).click();
  await openCard(page, 'هدى الغامدي');
  await expect(page.getByTestId('xp-q-note')).toHaveValue('ملاحظة لهدى');
  await expect(page.locator('.xpp-focus').getByRole('radio', { checked: true })).toHaveCount(1);
});

test('قرار بطاقة حُفظ بعد الانتقال: «صندوقك» يعود بلا البطاقة ولو سبقت قراءتُه الحفظ', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mount(page, '', { over: (s) => ({ 'xp.review': async (b) => { await new Promise((r) => setTimeout(r, 900)); s.gates = s.gates.filter((x) => x.id !== b.id); return { success: true }; } }) });
  await openCard(page, 'هدى الغامدي');
  await approve(page);
  await page.getByTestId(TAB.people).click();
  await page.getByTestId(TAB['']).click();
  await expect(page.getByTestId('xp-queue')).toContainText('سالم الحربي');
  await expect(page.locator('.xpp-qrow', { hasText: 'هدى الغامدي' })).toHaveCount(0);
});

test('قرار وثيقة لم يُحفظ بعد فتح غيرها: يُقال باسم صاحبها', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const calls = await mount(page, '/c/d1', { over: { 'xp.capstone-review': () => FAIL } });
  await page.getByTestId('decision-return').click();
  await page.getByTestId('review-note').fill('أعد صياغة الأثر بقيمة حالية ومستهدفة');
  await page.getByTestId('decision-send').click();
  await page.getByTestId('confirm-dialog').getByRole('button').filter({ hasText: 'أعدها' }).click();
  await expect(page.getByTestId('undo-toast')).toBeVisible();
  await page.getByTestId('xw-list').getByRole('button').filter({ hasText: 'هدى الغامدي' }).click();
  await expect(page.locator('.xpp-focus-head h3')).toContainText('هدى الغامدي');
  await expect(page.getByRole('alert').filter({ hasText: FAIL.message })).toContainText('قرارك على بند');
  await expect.poll(() => calls.filter((c) => c.action === 'xp.capstone-review').map((c) => c.participant_id)).toEqual(['d1']);
});

test('محكّم له غير التحكيم أو لم تُقرأ أعماله: العروض باقية وورقة الحضور لها طريق', async ({ page }) => {
  await mount(page, '', { judge: true, over: { assignments: () => ({ success: false, message: 'تعذّرت القراءة' }) } });
  await expect(page.getByTestId('panel-work')).toContainText('رقمنة التصاريح البلدية');
  await expect(page.getByTestId('xs-tabs')).toBeVisible();
  // دفعة أُغلقت وورقة جلستها مفتوحة أسبوعًا
  await page.unrouteAll();
  await mount(page, '', { judge: true, over: { assignments: () => [{ cohort_id: 'k1', status: 'closed', groups: [] }], 'xp.workshops': () => ({ success: true, sessions: [{ id: 'w1', title: 'لقاء الختام', cohort: 'دفعة الربيع', starts_at: inD(-3), ends_at: inD(-2.9), qr: false, sheet: true, open: false }] }) } });
  await expect(page.getByTestId('panel-work')).toContainText('رقمنة التصاريح البلدية');
  await page.getByTestId(TAB.sessions).click();
  await expect(page.getByRole('button', { name: 'ورقة الحضور' })).toBeVisible();
});

test('يوم جلسة: من رابط مباشر أو من عرض آخر، «صندوقك» يدل على رمزها بسؤال واحد', async ({ page }) => {
  const over = { 'xp.workshops': () => ({ success: true, sessions: [{ id: 'w1', title: 'لقاء اليوم', cohort: 'دفعة الخريف', starts_at: inD(0.1), ends_at: inD(0.2), qr: true, open: false }] }) };
  for (const [url, leave] of [['/c/d1', () => page.getByRole('button', { name: T.back }).click()], ['?view=people', () => page.getByTestId(TAB['']).click()]]) {
    await page.unrouteAll();
    const calls = await mount(page, url, { over });
    await page.waitForTimeout(500);
    expect(names(calls)).not.toContain('xp.workshops');
    await leave();
    await expect(page.getByTestId('xp-point-day')).toBeVisible();
    await expect(page.getByTestId(TAB.sessions)).toContainText(T.live);
    await expect.poll(() => calls.filter((c) => c.action === 'xp.workshops').length).toBe(1);
  }
});

test('ما كُتب على بطاقة ولم يُرسل يبقى لها: بين البطاقات والعروض، وبين «صندوقك» وصفحتها', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mount(page);
  await openCard(page, 'هدى الغامدي');
  const note = page.getByTestId('xp-q-note');
  const list = page.getByTestId('xw-list').getByRole('button');
  await note.fill('مسودة هدى');
  await list.filter({ hasText: 'سالم الحربي' }).click();
  await expect(note).toHaveValue('');
  await note.fill('مسودة سالم');
  await list.filter({ hasText: 'هدى الغامدي' }).click();
  await expect(note).toHaveValue('مسودة هدى');
  await page.getByTestId(TAB.people).click();
  await page.getByTestId(TAB['']).click();
  await page.locator('.xpp-qrow', { hasText: 'ماهر الدوسري' }).getByTestId('xp-open-decide').click();
  await list.filter({ hasText: 'سالم الحربي' }).click();
  await expect(page).toHaveURL(/\/x\/g\/g1/);
  await expect(note).toHaveValue('مسودة سالم');
});

test('بطاقة قُرّرت للتو لا تعود منتظرة في صفحة الوثيقة ولو سبقت القراءة الحفظ', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  let commit = null;
  await mount(page, '/g/g2', { over: (s) => ({ 'xp.review': (b) => new Promise((res) => { commit = () => { s.gates = s.gates.filter((x) => x.id !== b.id); res({ success: true }); }; }) }) });
  await expect(page.getByTestId('xw-list')).toContainText('ماهر الدوسري');
  await approve(page);
  await page.getByTestId('xp-card-next').click();
  await expect(page).not.toHaveURL(/g2$/);
  await page.getByTestId('xw-list').getByRole('button').filter({ hasText: 'ماهر الدوسري' }).click();
  await expect(page.getByTestId('expert-decision')).toBeVisible();
  const list = page.getByTestId('xw-list');
  await expect(list).toContainText('سالم الحربي');
  await expect(list).not.toContainText('هدى الغامدي');
  await expect(page.getByTestId('qnav-at')).toContainText('من 3');
  commit();
  await page.waitForTimeout(300);
  await expect(list).not.toContainText('هدى الغامدي');
});

test('390: تعذّر حفظ البطاقة من رابطها يُقال داخل الورقة، لا تحتها', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mount(page, '/g/g2', { over: { 'xp.review': () => FAIL } });
  await approve(page);
  await page.getByTestId('undo-now').first().click();
  const err = page.getByRole('dialog').getByRole('alert').filter({ hasText: FAIL.message });
  await expect(err).toBeVisible();
  await expect(err).toBeInViewport();
  await expect(page.getByText(FAIL.message)).toHaveCount(1);
  // مرئية فعلًا: لا يغطيها شريط الأفعال اللاصق في أسفل الورقة
  await expect.poll(() => err.evaluate((el) => { const b = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)); })).toBe(true);
  await shot(page, 'card-failed', false);
});

test('1440: فتح وثيقة من القائمة يُبقي القائمة وينقل التركيز إلى عنوانها', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mount(page, '/c/d1', { over: (s) => { s.caps.push({ participant_id: 'd2', submitted_at: ago(8), participants: { full_name: 'نوف السبيعي' } }); return { 'xp.capstone-doc': async (b) => { await new Promise((r) => setTimeout(r, b.participant_id === 'd2' ? 600 : 0)); return { success: true, doc: FULL, changes: null, rubric: FW[0].criteria }; } }; } });
  const list = page.getByTestId('xw-list');
  await list.getByRole('button').filter({ hasText: 'نوف السبيعي' }).click();
  await expect(page).toHaveURL(/d2$/);
  await expect(page.locator('.xd-wait')).toBeVisible();
  await expect(list).toBeVisible();
  await expect(page.locator('.xd-title h1')).toBeFocused();
  await expect(page.getByTestId('decision-accept')).toBeVisible();
  await expect(page.locator('.xd-title h1')).toBeFocused();
});

test('الرجوع يسمي حيث يعود فعلًا: العرض الذي فُتحت منه الصفحة، أو «رجوع» حين فُتحت من صفحة أخرى', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mount(page, '/c/d1');
  await expect(page.getByRole('button', { name: T.back })).toBeVisible();
  await page.locator('.xd-links').getByRole('button', { name: 'ملف المشارك' }).click();
  await expect(page).toHaveURL(/\/x\/p\/d1/);
  await page.getByRole('button', { name: T.backTo(null) }).click();
  await expect(page).toHaveURL(/\/x\/c\/d1/);
  await page.locator('.xp-msgs-btn').click();
  await page.getByRole('button', { name: T.backTo(null) }).click();
  await expect(page.getByTestId('expert-decision')).toBeVisible();
  await page.goto(`${PORTAL}?view=people`);
  await page.getByRole('region', { name: new RegExp(T.roster) }).getByRole('button', { name: /ملف/ }).first().click();
  await page.getByRole('button', { name: T.backTo('people') }).click();
  await onView(page, 'people');
});
