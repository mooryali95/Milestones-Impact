// طابور الخبير الواحد (X1/X2، 2026-12-21): ترتيب واحد بأنواع مختلطة، وعدد واحد لكل مفهوم، وجملة لا تكذب على محكّم متأخر،
// وأقل طلبات عند الفتح والقرار والسكون، وسقوط قسم لا يأخذ الصفحة. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';

const PORTAL = 'http://localhost:4304/x';
const ago = (d) => new Date(Date.now() - d * 864e5 - 36e5).toISOString();
const inH = (h) => new Date(Date.now() + h * 36e5).toISOString();
const card = (id, name, d) => ({ id, participant_id: `p-${id}`, status: 'submitted', submitted_at: ago(d), participants: { full_name: name }, learning_models: { key: 'initiative-charter', title_ar: 'بطاقة المبادرة', fields: [] } });
const EMPTY_PANEL = { success: true, items: [], page: 1, pages: 1, total: 0, progress: { done: 0, total: 0, open: 0, soon: 0, late: 0, text: '' }, summaries: [] };

function world(o = {}) {
  const s = {
    gates: [card('g1', 'سالم بلا تأخر', 0), card('g2', 'هدى المتأخرة', 5)],
    caps: [{ participant_id: 'd1', submitted_at: ago(12), participants: { full_name: 'ماهر الوثيقة' } }],
    change: [{ type: 'card', key: 'card_reopen', n: 1, participant_id: 'c1', name: 'منى التعديل', since: ago(20), is_test: false, text: 'طلب تعديل بطاقة' }],
    second: [], panel: EMPTY_PANEL, requests: [], hall: undefined, advisor: true, ...o,
  };
  const queue = () => ({ items: s.change, by_key: { card: s.gates.length, ...(s.change.length ? { card_reopen: 1 } : {}) }, by_type: {}, total: s.gates.length + s.change.length, stuck: [], idle: [], per: {}, participants_waiting: 1 });
  const late = (l, sla) => l.filter((x) => Date.now() - Date.parse(x.submitted_at) > (sla + 1) * 864e5).length;
  const h = {
    'xp.reviews': () => ({ success: true, advisor: s.advisor, items: s.gates, capstones: s.caps, gates_counted: s.gates.length, capstones_counted: s.caps.length, read_counted: 0, gates_late_counted: late(s.gates, 2), capstones_late_counted: late(s.caps, 5) }),
    'xp.participants': () => ({ success: true, items: [], cohorts: [], queue: queue() }),
    'xp.queue': () => ({ success: true, queue: queue() }),
    'xp.peer-list': () => ({ success: true, advisor: false, cohorts: [], items: [], pending: 0 }),
    'xp.sus-state': () => ({ success: true, ready: true, due: false }),
    'xp.second-opinions': () => ({ success: true, items: s.second }),
    'xp.panel-calls': () => ({ success: true, calls: [] }),
    'xp.panel-items': () => s.panel,
    'xp.returned-mine': () => ({ success: true, items: [], total: 0 }),
    'xp.workshops': () => ({ success: true, sessions: [] }),
    'xp.hall': () => ({ success: true, session: null, topics: [], workshops: [] }),
    'xp.review-item': (b) => ({ success: true, item: { ...s.gates.find((x) => x.id === b.id), fields: [{ key: 'name', label: 'اسم المبادرة' }], answers: { name: 'رقمنة التصاريح' } } }),
    'xp.review': (b) => { s.gates = s.gates.filter((x) => x.id !== b.id); return { success: true }; },
    'xp.respond': (b) => ({ success: true, accepted: b.accept }),
  };
  h['xp.dashboard'] = (b) => ({
    success: true, expert: { full_name: 'د. سارة الحربي', title: 'مستشارة', roles: ['advisor'], bio: 'خبرة', weekly_hours: 4, dimensions: ['impact'], levels: ['beginner'] },
    stats: { hours: 2, participants: 3, attended: 1, upcoming: 0, no_show: 0 }, rating: { count: 0, min: 5 }, criteria: {}, advisor_cohorts: [{ id: 'k1', name: 'دفعة' }], features: { hall: true },
    requests: s.requests, sessions: [], ...(s.hall === undefined ? {} : { hall_live: s.hall }),
    ...(b.lite ? {} : { queue: queue(), preload: { bookq: { success: true, ready: true, waiting: [], answered: [] }, reviews: h['xp.reviews'](), participants: h['xp.participants'](), peers: h['xp.peer-list'](), sus: h['xp.sus-state'](), second: h['xp.second-opinions'](), panel_calls: h['xp.panel-calls'](), panel_items: h['xp.panel-items'](), returned: h['xp.returned-mine'](), workshops: h['xp.workshops']() , ...(s.preload || {}) } }),
  });
  Object.assign(h, o.handlers || {});
  return h;
}
async function mount(page, o) {
  const calls = [];
  const h = world(o);
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    if (b.action.startsWith('xp.')) calls.push(b.action);
    await route.fulfill({ json: h[b.action]?.(b) ?? { success: true } });
  });
  await page.addInitScript(() => localStorage.setItem('mi_leaders_expert_session', 'x'.repeat(40)));
  await page.goto(PORTAL);
  await expect(page.getByTestId('xp-inbox-total')).not.toHaveText('·');
  return calls;
}
const settle = (page, ms = 1200) => page.waitForTimeout(ms);

test('طابور واحد: المتأخر أولًا أيًا كان نوعه، وطلب التعديل صف فيه، والعدد نفسه في الشريط و«الكل» والقسم', async ({ page }) => {
  await mount(page, { hall: null });
  const rows = page.getByTestId('xp-queue').locator('.xpp-qrow');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toContainText('منى التعديل');
  await expect(rows.nth(0)).toContainText('طلب تعديل');
  await expect(rows.nth(3)).toContainText('سالم بلا تأخر');
  for (const i of [0, 1, 2]) await expect(rows.nth(i)).toContainText('تجاوز المهلة');
  await expect(page.getByTestId('xp-inbox-total')).toHaveText('4');
  await expect(page.getByRole('radiogroup', { name: 'نوع العمل' }).getByRole('radio').first()).toHaveText('الكل 4');
  await expect(page.getByTestId('xp-decisions-sub')).toContainText('4');
  await expect(page.getByTestId('xp-today-line')).toContainText('3 قرارات تجاوزت مهلتها');
  // ترشيح النوع مرة واحدة: في الصندوق لا في القسم
  await expect(page.getByRole('radio', { name: /^بطاقات/ })).toHaveCount(1);
});

test('محكّم بلا مشاركين له بند تحكيم ورأي ثانٍ متأخران: الجملة تقولهما، والشارة على الصفين', async ({ page }) => {
  await mount(page, {
    hall: null, gates: [], caps: [], change: [], advisor: false,
    second: [{ id: 'so1', name: 'هند الشهري', due_date: '2020-01-01' }],
    panel: { ...EMPTY_PANEL, items: [{ id: 'pa1', name: 'مبادرة أولى', state: 'open', overdue: true, due_date: '2020-01-01', cohort_id: 'k1' }], total: 1, progress: { done: 0, total: 1, open: 1, soon: 0, late: 1, text: 'سلّمت 0 من 1' } },
  });
  const line = page.getByTestId('xp-today-line');
  await expect(line).toContainText('تجاوز');
  await expect(line).not.toContainText('لا شيء متأخر');
  await expect(page.getByTestId('xp-inbox-total')).toHaveText('2');
  await expect(page.getByTestId('second-inbox').getByText('متأخر', { exact: true })).toBeVisible();
  await expect(page.locator('[data-inbox-key="panel::pa1"]').getByText('متأخر', { exact: true })).toBeVisible();
});

test('الطلبات: واحد عند الفتح، ولا شيء في السكون، واثنان للقرار، والصف يخرج فورًا بنتيجته مكانه', async ({ page }) => {
  const calls = await mount(page, { hall: null });
  await settle(page);
  expect(calls).toEqual(['xp.dashboard']);
  await settle(page, 5000);
  expect(calls, 'السكون').toEqual(['xp.dashboard']);
  const mine = page.locator('.xpp-qrow', { hasText: 'سالم بلا تأخر' });
  await mine.getByTestId('xp-q-review').click();
  const focus = page.locator('.xpp-focus');
  await expect(focus.getByText('رقمنة التصاريح')).toBeVisible();
  await focus.getByRole('radiogroup').getByRole('radio').nth(2).click();
  const at = calls.length;
  await focus.getByTestId('xp-q-approve').click();
  await page.keyboard.press('Escape');
  // الصف خرج قبل أن يصل القرار الخادم (مهلة التراجع)، ونتيجته في مكانه
  await expect(mine).toHaveCount(0);
  expect(calls.slice(at)).not.toContain('xp.review');
  await page.locator('.undo-float button').last().click();
  await expect.poll(() => calls.filter((a) => a === 'xp.review').length, { timeout: 15000 }).toBe(1);
  await expect(page.getByTestId('xp-gone')).toBeVisible();
  await expect(page.getByTestId('xp-inbox-total')).toHaveText('3');
  await settle(page);
  expect(calls.slice(at).filter((a) => a !== 'xp.review-item')).toEqual(['xp.review', 'xp.participants']);
});

test('كتابة فشلت: الخطأ على صفها، والصف باقٍ، ولا تحديث بعدها', async ({ page }) => {
  const calls = await mount(page, { hall: null, requests: [{ id: 'r1', status: 'offered', role_ar: 'موجّه', participant: { name: 'نورة السالم' }, expires_at: inH(30) }], handlers: { 'xp.respond': () => ({ success: false, message: 'انتهى العرض' }) } });
  await settle(page);
  const at = calls.length;
  await page.getByRole('button', { name: 'أقبل' }).click();
  await expect(page.locator('[data-inbox-key="offer::r1"]').getByRole('alert')).toHaveText('انتهى العرض');
  await settle(page);
  expect(calls.slice(at)).toEqual(['xp.respond']);
});

test('العرض الذي ينتهي خلال ست ساعات شريط فوق القرارات، والبقية تحتها', async ({ page }) => {
  await mount(page, { hall: null, requests: [
    { id: 'r1', status: 'offered', role_ar: 'موجّه', participant: { name: 'نورة السالم' }, expires_at: inH(30) },
    { id: 'r2', status: 'offered', role_ar: 'موجّه', participant: { name: 'عبدالله الشمري' }, expires_at: inH(3) }] });
  const y = async (id) => (await page.getByTestId(id).boundingBox()).y;
  await expect(page.getByTestId('xp-offers-urgent')).toContainText('عبدالله الشمري');
  await expect(page.getByTestId('xp-offers-urgent')).not.toContainText('نورة السالم');
  expect(await y('xp-offers-urgent')).toBeLessThan(await y('xp-queue'));
  expect(await y('xp-queue')).toBeLessThan(await y('xp-offers-later'));
});

test('القاعة: لا سؤال ما دام عرضها مغلقًا، وبفتحه سؤال واحد لا سيل', async ({ page }) => {
  const calls = await mount(page, { hall: null });
  await settle(page, 2500);
  expect(calls).not.toContain('xp.hall');
  await page.getByTestId('xs-tab-sessions').click();
  await expect(page.getByRole('heading', { name: 'القاعة الحية' })).toBeVisible();
  await settle(page, 6000);
  await expect.poll(() => calls.filter((a) => a === 'xp.hall').length).toBe(1);
});
test('القاعة: قائمة لدفعته، فسطر في «صندوقك» وشارة على عرضها يوصلان إليها', async ({ page }) => {
  await mount(page, { hall: 'k1' });
  await expect(page.getByTestId('xs-tab-sessions')).toContainText('فيه عمل اليوم');
  await page.getByTestId('xp-point-day').getByRole('button').click();
  await expect(page).toHaveURL(/view=sessions/);
  await expect(page.getByRole('heading', { name: 'القاعة الحية' })).toBeVisible();
});

test('تعذّر العدّ يُقال بزر يعيده، ولا يبقى «نعدّ»', async ({ page }) => {
  let down = true;
  const calls = [];
  const h = world({ hall: null, preload: { reviews: undefined, deferred: ['reviews'] } });
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b.action);
    if (b.action === 'xp.reviews' && down) return route.fulfill({ status: 503, json: { success: false, message: 'تعذّر', code: 'internal' } });
    return route.fulfill({ json: h[b.action]?.(b) ?? { success: true } });
  });
  await page.addInitScript(() => localStorage.setItem('mi_leaders_expert_session', 'x'.repeat(40)));
  await page.goto(PORTAL);
  const line = page.getByTestId('xp-today-line');
  await expect(line).toHaveText('تعذّر العدّ · أعد المحاولة', { timeout: 15000 });
  await expect(page.getByTestId('xp-inbox-total')).toHaveText('·');
  down = false;
  await page.getByTestId('xp-count-retry').click();
  await expect(page.getByTestId('xp-inbox-total')).toHaveText('4');
  await expect(line).toContainText('تجاوز');
});

test('سقوط قسم لا يأخذ الصفحة: البقية تعمل، والرأس يقول تعذّر العدّ', async ({ page }) => {
  // حمولة بشكل غير متوقع تُسقط رسم الرأي الثاني وحده
  await mount(page, { hall: null, preload: { second: { success: true, items: [{ id: 'so1', name: { bad: 1 }, due_date: '2099-01-01' }] } } }).catch(() => {});
  await expect(page.getByTestId('section-crash')).toHaveCount(1);
  await expect(page.getByTestId('xp-queue').locator('.xpp-qrow')).toHaveCount(4);
  await expect(page.getByTestId('xp-today-line')).toContainText('تعذّر العدّ');
  // الإعادة تطلب القسم من الخادم لا من الحمولة التي أسقطته
  await page.getByTestId('xp-count-retry').click();
  await expect(page.getByTestId('section-crash')).toHaveCount(0);
  await expect(page.getByTestId('xp-inbox-total')).toHaveText('4');
});

test('الهاتف: شريط لاصق واحد في طبقة العمل، ولا تمرير أفقي', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await mount(page, { hall: null });
  const stuck = await page.evaluate(() => [...document.querySelectorAll('.xpp *')].filter((e) => getComputedStyle(e).position === 'sticky' && e.offsetParent).map((e) => e.className));
  expect(stuck).toHaveLength(1);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

// ── الرجوع إلى اللوحة: ما يُحمل وما يُطلب ──
const NO_FILE = { 'xp.participant': () => ({ success: false, message: 'ملف غير متاح في المحاكاة' }) };
const toFile = async (page) => { await page.locator('.xpp-qrow', { hasText: 'منى التعديل' }).getByTestId('xp-q-review').click(); await expect(page.getByText('ملف غير متاح في المحاكاة')).toBeVisible(); };
const SECOND = [{ id: 'so1', name: 'هند الشهري', due_date: '2099-01-01' }];

test('الحمل بعد الرجوع بعمر القراءة لا بمدة الغياب، والورش تُطلب بفتح عرضها وحده', async ({ page }) => {
  await page.clock.install();
  const calls = await mount(page, { hall: null, second: SECOND, handlers: NO_FILE });
  const trip = async () => { const at = calls.length; await toFile(page); await page.goBack(); await expect(page.getByTestId('second-inbox')).toBeVisible(); await settle(page); return calls.slice(at); };
  await page.clock.fastForward(3 * 60e3);
  const first = await trip();
  expect(first, 'القراءة عمرها ثلاث دقائق').not.toContain('xp.second-opinions');
  expect(first).not.toContain('xp.panel-items');
  expect(first).not.toContain('xp.workshops');
  expect(first).toContain('xp.peer-list');
  await page.clock.fastForward(3 * 60e3);
  const next = await trip();
  for (const a of ['xp.second-opinions', 'xp.panel-calls', 'xp.panel-items']) expect(next.filter((x) => x === a), a).toHaveLength(1);
  const at = calls.length;
  await page.getByTestId('xs-tab-sessions').click();
  await expect.poll(() => calls.slice(at).filter((x) => x === 'xp.workshops').length).toBe(1);
});

for (const [name, leave] of [['بزر العنصر', (page) => page.getByTestId('notify-item').locator('a.btn').click()], ['بزر الرجوع', (page) => page.getByRole('button', { name: '→ صندوقك' }).click()]]) {
  test(`الرسائل ثم اللوحة ${name}: البند الذي وصل بعد فتحها ظاهر ومعدود`, async ({ page }) => {
    let panel = EMPTY_PANEL, second = [];
    await mount(page, { hall: null, handlers: {
      'xp.panel-items': () => panel, 'xp.second-opinions': () => ({ success: true, items: second }),
      'xp.messages': () => ({ success: true, unread: 1, muted: [], categories: [], items: [{ id: 'n1', category: 'panel', title: 'أُسند إليك تحكيم', excerpt: '', ref: 'panel:a:pa1', action_until: inH(48), resolved_at: null, read_at: null, emailed: false, created_at: ago(0) }] }),
    } });
    await expect(page.getByTestId('panel-work')).toHaveCount(0);
    await expect(page.getByTestId('xp-inbox-total')).toHaveText('4');
    panel = { ...EMPTY_PANEL, items: [{ id: 'pa1', name: 'مبادرة جديدة', state: 'open', overdue: false, due_date: '2099-01-01', cohort_id: 'k1' }], total: 1, progress: { done: 0, total: 1, open: 1, soon: 0, late: 0, text: 'سلّمت 0 من 1' } };
    second = SECOND;
    await page.locator('.xp-msgs-btn').click();
    await leave(page);
    await expect(page.locator('[data-inbox-key="panel::pa1"]')).toBeVisible();
    await expect(page.getByTestId('second-inbox')).toContainText('هند الشهري');
    await expect(page.getByTestId('xp-inbox-total')).toHaveText('6');
  });
}

test('قسم محمول سقط رسمه: الإعادة تطلبه من الخادم ولا تعيده فارغًا', async ({ page }) => {
  // حمولة الدعوات بشكل غير متوقع تُسقط قسمها
  const good = { cohort_id: 'k1', cohort: 'دفعة الربيع', state: 'open', line: 'التحكيم مفتوح', can: {} };
  const calls = [];
  const h = world({ hall: null, preload: { panel_calls: { success: true, calls: [{ ...good, line: { bad: 1 } }] } }, handlers: { ...NO_FILE, 'xp.panel-calls': () => ({ success: true, calls: [good] }) } });
  await page.route(/functions\/v1\/leaders-api/, async (route) => { const b = JSON.parse(route.request().postData() || '{}'); calls.push(b.action); await route.fulfill({ json: h[b.action]?.(b) ?? { success: true } }); });
  await page.addInitScript(() => localStorage.setItem('mi_leaders_expert_session', 'x'.repeat(40)));
  await page.goto(PORTAL);
  await expect(page.getByTestId('section-crash')).toHaveCount(1);
  expect(calls).not.toContain('xp.panel-calls');
  await page.getByTestId('xp-count-retry').click();
  await expect(page.getByTestId('panel-call')).toContainText('التحكيم مفتوح');
  for (const a of ['xp.panel-calls', 'xp.panel-items']) expect(calls, a).toContain(a);
});

test('«افتح أول بند» يفتح الصف الأول ولو كان وثيقة، لا أول بطاقة بعده', async ({ page }) => {
  await mount(page, { hall: null, change: [] });
  await expect(page.getByTestId('xp-queue').locator('.xpp-qrow').first()).toContainText('ماهر الوثيقة');
  await page.getByTestId('xp-open-first').click();
  await expect(page).toHaveURL(/d1/);
  await expect(page.locator('.xpp-focus')).toHaveCount(0);
});
