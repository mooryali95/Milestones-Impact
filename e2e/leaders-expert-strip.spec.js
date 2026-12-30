// «صندوقك» على الهاتف: شريط مضغوط ما دام عمل ينتظر فيظهر أول اسم في الشاشة الأولى، والشاشة الكاملة لليوم المكتمل والأول وحدهما،
// والعدد مرة واحدة، وما هو ثانوي سطر مطوي بقيمته، والشرح في مدخل واحد. والحاسوب كما كان. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { guardDesign } from './support/design-guard.js';

guardDesign(test);

const PORTAL = 'http://localhost:4304/x';
const ago = (d) => new Date(Date.now() - d * 864e5).toISOString();
const hrs = (h) => new Date(Date.now() + h * 36e5).toISOString();
const C = [{ org_id: 'o1', org_name: 'هيئة الأفق', cohort_id: 'c1', cohort_name: 'دفعة الرياض' }, { org_id: 'o2', org_name: 'شركة البحر الأحمر', cohort_id: 'c2', cohort_name: 'دفعة جدة' }];
const work = (id, name, d, c, key, title) => ({ id, participant_id: `p${id}`, status: 'submitted', submitted_at: ago(d), ...C[c], participants: { full_name: name }, learning_models: { key, title_ar: title, fields: [] } });
const card = (id, name, d, c) => work(id, name, d, c, 'initiative-charter', 'بطاقة المبادرة');
const read = (id, name, d, c) => work(id, name, d, c, 'reflection', 'تأمل الأسبوع');
const READS = [read('r1', 'نورة السالم', 2, 0), read('r2', 'سعد الغامدي', 1, 1)];
const rev = (items = [], o = {}) => { const cards = items.filter((x) => x.learning_models.key === 'initiative-charter').length;
  return { success: true, advisor: true, items, capstones: [], gates_counted: cards, capstones_counted: 0, read_counted: items.length - cards, gates_late_counted: 0, capstones_late_counted: 0, ...o }; };
const PEERS = { success: true, advisor: true, cohorts: [{ id: 'c1', name: 'دفعة الرياض', supervision_ar: 'بتأكيد المستشار' }], pending: 1, items: [{ id: 'q1', author: 'فهد القحطاني', text: 'كيف أقيس الأثر؟', status: 'open', pending: 1, ...C[0], source_ar: 'من تطبيقه', target_team_ar: 'زملاء الدفعة', at: ago(1), answers: [{ id: 'a1', author: 'ريم الدوسري', text: 'قارن قبل البرنامج وبعده.', status: 'pending', status_ar: 'بانتظار التأكيد' }] }] };
const PROOFS = { success: true, items: [{ participant: { id: 'p9', full_name: 'هند المطيري' }, dims: [{ dimension: 'impact', work: 'read' }], waiting_since: ago(2) }] };
const RETURNED = { success: true, total: 1, items: [{ kind: 'card', id: 'z1', participant_id: 'pz1', name: 'عمر الحازمي', at: ago(3), note: 'وضّح المؤشر', ...C[0] }] };
const BUSY = rev([card('1', 'خالد العتيبي', 9, 0), card('2', 'منى الزهراني', 1, 1), ...READS], { gates_late_counted: 1 });
const COHORTS = [{ id: 'c1', name: 'دفعة الرياض' }, { id: 'c2', name: 'دفعة جدة' }];

async function mount(page, { dash = {}, expert = {}, hold = {}, ...over } = {}) {
  const d = { success: true, expert: { full_name: 'د. سارة الحربي', title: 'مستشارة', roles: ['advisor'], bio: 'خبرة', weekly_hours: 4, dimensions: ['impact'], levels: ['beginner'], ...expert },
    stats: { hours: 2, participants: 3, attended: 1, upcoming: 0, no_show: 0 }, rating: { count: 0, min: 5 }, criteria: {}, advisor_cohorts: [], assignments: [], requests: [], sessions: [],
    queue: { items: [], by_key: {}, by_type: {}, total: 0, stuck: [], idle: [], per: {}, participants_waiting: 0 }, ...dash };
  const pre = { reviews: rev(), participants: { success: true, items: [], cohorts: [] }, peers: { success: true, advisor: false, cohorts: [], items: [], pending: 0 }, bookq: { success: true, ready: true, waiting: [], answered: [] },
    sus: { success: true, ready: true, due: false, answered: false }, second: { success: true, items: [] }, panel_calls: { success: true, calls: [] }, panel_items: { success: true, items: [], page: 1, pages: 1, total: 0, progress: { done: 0, total: 0, open: 0, soon: 0, late: 0, text: '' }, summaries: [] },
    proofs: { success: true, items: [] }, returned: { success: true, items: [], total: 0 }, workshops: { success: true, sessions: [] }, ...over };
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    if (b.action === 'xp.dashboard') return route.fulfill({ json: b.lite ? d : { ...d, preload: pre } });
    if (hold[b.action]) await hold[b.action];
    const alone = { 'xp.reviews': pre.reviews, 'xp.participants': pre.participants, 'xp.peer-list': pre.peers, 'xp.questions': pre.bookq, 'xp.sus-state': pre.sus, 'xp.second-opinions': pre.second, 'xp.panel-calls': pre.panel_calls, 'xp.panel-items': pre.panel_items, 'xp.proofs': pre.proofs, 'xp.returned-mine': pre.returned, 'xp.workshops': pre.workshops }[b.action];
    return route.fulfill({ json: alone || { success: true } });
  });
  await page.addInitScript(() => localStorage.setItem('mi_leaders_expert_session', 'x'.repeat(40)));
}
const phone = (page, width = 390, height = 844) => page.setViewportSize({ width, height });
const stage = (page) => page.locator('section.xg');
const go = (page) => page.getByTestId('xp-open-first');
const row = (page, id) => page.locator(`details[data-row="${id}"]`);
const body = (page, id) => row(page, id).locator('> .stp-body');
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const gemWidth = (page) => page.locator('.xg-gem').evaluate((el) => el.getBoundingClientRect().width);

for (const [w, h] of [[390, 844], [320, 640]]) test(`${w}: عمل ينتظر، شريط بالعدد والمتأخر وزر واحد، وأول اسم في الشاشة الأولى`, async ({ page }) => {
  await phone(page, w, h);
  await mount(page, { reviews: BUSY, dash: { advisor_cohorts: COHORTS } });
  await page.goto(PORTAL);
  await expect(page.getByTestId('xp-stage-title')).toHaveText(/ينتظرانك اليوم$/);
  await expect(stage(page)).toHaveClass(/is-strip/);
  await expect(page.getByTestId('xp-today-line')).toHaveText(/^قرار واحد تجاوز مهلته/);
  await expect(go(page)).toBeInViewport();
  await expect.poll(() => gemWidth(page)).toBeLessThanOrEqual(100);
  await expect(page.locator('.xpp-qname').first()).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.xpp-qname').first()).toHaveText(/خالد العتيبي/);
  // العدد مرة واحدة: لا شارة في الشريط ولا رقم مع «الكل» ولا بجانب عنوان القسم
  await expect(page.getByTestId('xp-inbox-total')).toBeHidden();
  await expect(page.getByRole('radiogroup', { name: 'نوع العمل' }).getByRole('radio').first()).toHaveText('الكل');
  await expect(page.locator('#xp-decisions .xpp-count')).toBeHidden();
  await expect.poll(() => overflow(page)).toBeLessThanOrEqual(0);
});

test('لا متأخر: لا جملة تحت العدد، والعروض الأخرى تقول ما ينتظر في «صندوقك»', async ({ page }) => {
  await phone(page);
  await mount(page, { peers: PEERS, reviews: rev(READS) });
  await page.goto(PORTAL);
  await expect(page.getByTestId('xp-stage-title')).toHaveText(/ينتظرك اليوم$/);
  await expect(page.getByTestId('xp-today-line')).toHaveCount(0);
  await expect(page.getByText('ولا شيء متأخر')).toHaveCount(0);
  // لا قسم قرارات فارغ، والسؤال وإجابته و«أكّد» في صفه بلا طي
  await expect(page.getByTestId('xp-decisions-sub')).toBeHidden();
  await expect(page.getByRole('button', { name: 'أكّد', exact: true })).toBeVisible();
  await expect(page.getByText('ما تؤكّده يُحسب لصاحبه', { exact: false })).toBeHidden();
  await page.getByTestId('xs-tab-people').click();
  await expect(page.getByTestId('xp-inbox-total')).toBeVisible();
  await expect(page.getByTestId('xp-inbox-total')).toHaveText('1');
});

test('فتح عنوان عرض آخر مباشرة: لا شارة بعدد لم يره', async ({ page }) => {
  await phone(page);
  await mount(page, { reviews: BUSY });
  await page.goto(`${PORTAL}?view=people`);
  await expect(page.getByTestId('xs-tab-people')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByTestId('xp-inbox-total')).toHaveCount(0);
});

test('لم يبق إلا القراءة: لا قرار ينتظر ولا زر ذهبي، وقسمها مفتوح بأول مجموعة فيه', async ({ page }) => {
  await phone(page);
  await mount(page, { reviews: rev(READS) });
  await page.goto(PORTAL);
  await expect(page.getByTestId('xp-stage-title')).toHaveText('لا قرار ينتظرك');
  await expect(stage(page)).toHaveClass(/is-strip/);
  await expect(go(page)).toHaveCount(0);
  await expect(row(page, 'reading')).toHaveAttribute('open', '');
  await expect(row(page, 'reading').locator('summary').first()).toHaveText(/للقراءة.*2، لا تحبس أحدًا/);
  await expect(page.locator('.xpp-group').first()).toHaveAttribute('open', '');
  await expect(page.locator('.xpp-group').first()).toBeInViewport();
});

test('اليوم المكتمل: الماسة الكبيرة والشاشة الكاملة، وما أُعيد سطر واحد', async ({ page }) => {
  await phone(page);
  await mount(page, { returned: RETURNED });
  await page.goto(PORTAL);
  await expect(page.getByTestId('xp-stage-title')).toHaveText('اكتمل يومك');
  await expect(stage(page)).not.toHaveClass(/is-strip/);
  await expect.poll(() => gemWidth(page)).toBeGreaterThan(150);
  await expect(page.getByTestId('xp-clear')).toHaveCount(0);
  await expect(page.getByText('عمر الحازمي')).toBeHidden();
  await page.getByText('أعدتُها وتنتظر المشارك').click();
  await expect(page.getByText('عمر الحازمي')).toBeVisible();
});

test('اليوم الأول: شاشة كاملة وخطوات البداية أسطر، وما ينقص الملف مفتوح. ولا تظهر وعمل ينتظر', async ({ page }) => {
  await phone(page);
  const fresh = { stats: { hours: 0, participants: 0, attended: 0, upcoming: 0, no_show: 0 } };
  await mount(page, { dash: fresh, expert: { bio: '' } });
  await page.goto(PORTAL);
  await expect(page.getByTestId('xp-stage-title')).toHaveText('مرحبًا بك');
  await expect(stage(page)).not.toHaveClass(/is-strip/);
  await expect(page.getByRole('heading', { name: 'بداية عملك في الشبكة' })).toBeVisible();
  await expect(body(page, 'profile')).toContainText('راسلنا بما ينقصه');
  await expect(body(page, 'profile')).toBeVisible();
  await expect(body(page, 'guide')).toBeHidden();
  await row(page, 'guide').locator('summary').click();
  await expect(page.getByRole('button', { name: 'افتحه في المكتبة' })).toBeVisible();
  const offers = { requests: [{ id: 'r1', status: 'offered', role_ar: 'موجّه', participant: { name: 'بدر الشمري' }, expires_at: hrs(30) }] };
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await mount(page, { dash: { ...fresh, ...offers } });
  await page.reload();
  await expect(page.getByRole('button', { name: 'أقبل' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'بداية عملك في الشبكة' })).toHaveCount(0);
});

test('الثانوي أسطر مطوية بقيمتها ومحتواها باقٍ، والعاجل والجلسة ظاهران، والشرح مدخل واحد', async ({ page }) => {
  await phone(page);
  await mount(page, { reviews: { ...BUSY, team: { decide: 1, view: 1 }, bulk: true }, peers: PEERS, proofs: PROOFS, returned: RETURNED, sus: { success: true, ready: true, due: true, answered: false },
    dash: { requests: [{ id: 'r1', status: 'offered', role_ar: 'موجّه', participant: { name: 'بدر الشمري' }, expires_at: hrs(3) }], sessions: [{ id: 's1', status: 'booked', mark: 'confirm', participant: 'ماجد', starts_at: ago(3), ends_at: ago(3) }] } });
  await page.goto(PORTAL);
  await expect(page.getByTestId('xp-point-confirm')).toBeVisible();
  await expect(page.getByRole('button', { name: 'أقبل' })).toBeVisible();
  await expect(row(page, 'reading')).toBeVisible();
  await expect(body(page, 'reading')).toBeHidden();
  // المحتوى مركّب وهو مطوي
  await expect(page.locator('.xpp-group')).toHaveCount(2);
  await expect(page.getByTestId('xp-proofs-row').locator('summary').first()).toContainText('مشارك واحد');
  await expect(page.getByTestId('xp-proofs')).toBeHidden();
  await page.getByTestId('xp-proofs-row').locator('summary').first().click();
  await expect(page.getByTestId('xp-proofs')).toContainText('هند المطيري');
  await expect(page.getByText('دقيقتان لرأيك في المنصة')).toBeVisible();
  // ما طُبع تحت العناوين في «ما معنى الأرقام؟» وحده
  const help = page.getByTestId('xp-defs');
  await expect(help).toHaveCount(1);
  await expect(help.locator('dl')).toBeHidden();
  await help.locator('summary').click();
  await expect(help).toContainText('ما تؤكّده يُحسب لصاحبه');
  await expect(help).toContainText('احتُسبت لأصحابها');
  await expect.poll(() => overflow(page)).toBeLessThanOrEqual(0);
});

test('ما كُتب في طلب الزميل والسطر المفتوح يبقيان حين يدور الجهاز إلى عرض الحاسوب ويعود', async ({ page }) => {
  await phone(page);
  await mount(page, { reviews: BUSY, peers: PEERS });
  await page.goto(PORTAL);
  await row(page, 'reading').locator('summary').first().click();
  await expect(body(page, 'reading')).toBeVisible();
  const peer = page.locator('[aria-labelledby="xp-peer"]');
  await peer.getByRole('button', { name: /^أجب/ }).first().click();
  const note = peer.locator('textarea').first();
  await note.fill('إجابة لم تُرسل بعد');
  await phone(page, 1280, 900);
  await expect(row(page, 'reading').locator('> summary')).toBeHidden();
  await expect(page.getByRole('heading', { name: /^للقراءة/ })).toBeVisible();
  await phone(page);
  await expect(note).toHaveValue('إجابة لم تُرسل بعد');
  await expect(body(page, 'reading')).toBeVisible();
});

test('الحاسوب 1280: الشاشة الكاملة وشارة الشريط والعدد مع «الكل»، ولا سطر مطوي', async ({ page }) => {
  await phone(page, 1280, 900);
  await mount(page, { reviews: BUSY, proofs: PROOFS });
  await page.goto(PORTAL);
  await expect(page.getByTestId('xp-inbox-total')).toHaveText('2');
  await expect(page.getByRole('radiogroup', { name: 'نوع العمل' }).getByRole('radio').first()).toHaveText('الكل 2');
  await expect.poll(() => gemWidth(page)).toBeGreaterThan(300);
  await expect(row(page, 'reading').locator('> summary')).toBeHidden();
  await expect(page.locator('.xpp-group').first()).toBeVisible();
  await expect(page.getByTestId('xp-proofs')).toBeVisible();
});

test('قسم لم يصل رده: لا «اكتمل يومك» ولا شاشة كاملة، بل عدّ جارٍ ثم ما ينتظر فعلًا', async ({ page }) => {
  await phone(page);
  let answer;
  const late = new Promise((ok) => { answer = ok; });
  await mount(page, { peers: undefined, deferred: ['peers'], hold: { 'xp.peer-list': late } });
  await page.goto(PORTAL);
  await expect(page.getByTestId('xp-stage-title')).toHaveText('صندوقك');
  await expect(stage(page)).toHaveClass(/is-strip/);
  await expect(page.getByTestId('xp-today-line')).toContainText('جارٍ العدّ');
  await page.getByTestId('xs-tab-people').click();
  await expect(page.getByTestId('xs-tab-people')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByTestId('xp-inbox-total')).toHaveCount(0);
  await page.getByTestId('xs-tab-mine').click();
  await expect(page.getByTestId('xp-stage-title')).toHaveText('صندوقك');
  answer();
  await expect(page.getByTestId('xp-stage-title')).toHaveText('اكتمل يومك');
  await expect(stage(page)).not.toHaveClass(/is-strip/);
});

test('قرار أُرسل بعد مغادرة «صندوقك»: لا شارة بالعدد القديم في العرض الآخر', async ({ page }) => {
  await phone(page);
  await mount(page, { reviews: BUSY });
  await page.goto(PORTAL);
  await go(page).click();
  const focus = page.locator('.xpp-focus');
  await focus.getByRole('radiogroup').getByRole('radio').nth(2).click();
  await focus.getByTestId('xp-q-approve').click();
  await expect(page.locator('.undo-float')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByTestId('xs-tab-people').click();
  await expect(page.getByTestId('xs-tab-people')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByTestId('xp-inbox-total')).toHaveCount(0);
});

test('700: جملة اليوم المكتمل مرة واحدة', async ({ page }) => {
  await phone(page, 700, 900);
  await mount(page);
  await page.goto(PORTAL);
  await expect(page.getByTestId('xp-stage-title')).toHaveText('اكتمل يومك');
  await expect(page.getByTestId('xp-clear')).toHaveCount(0);
});

test('320 وفيه جلسة تنتظر وعرض عاجل ودفعتان: أول اسم في الشاشة الأولى', async ({ page }) => {
  await phone(page, 320, 640);
  await mount(page, { reviews: BUSY, peers: PEERS, dash: { advisor_cohorts: COHORTS, requests: [{ id: 'r1', status: 'offered', role_ar: 'موجّه', participant: { name: 'بدر الشمري' }, expires_at: hrs(3) }], sessions: [{ id: 's1', status: 'booked', mark: 'confirm', participant: 'ماجد', starts_at: ago(3), ends_at: ago(3) }] } });
  await page.goto(PORTAL);
  await expect(page.getByTestId('xp-point-confirm')).toBeVisible();
  await expect(page.locator('[data-testid="xp-offers-urgent"] .xpp-offer b').first()).toBeInViewport({ ratio: 1 });
});

test('دفعة مختارة فرغت: الشارة في العروض الأخرى تقول ما بقي في الصندوق كله', async ({ page }) => {
  await phone(page);
  await mount(page, { reviews: rev([card('1', 'خالد العتيبي', 9, 0)], { gates_late_counted: 1 }), dash: { advisor_cohorts: COHORTS } });
  await page.goto(`${PORTAL}?cohort=c2`);
  await expect(page.getByTestId('xp-today-line')).not.toContainText('جارٍ العدّ');
  await page.getByTestId('xs-tab-people').click();
  await expect(page.getByTestId('xp-inbox-total')).toHaveText('1');
});

test('الرأي الثاني وصل متعذّرًا في الطلب المجمّع: يُطلب وحده، فلا يبقى العدّ جاريًا', async ({ page }) => {
  await phone(page);
  let asked = 0;
  await mount(page, { second: { success: false, code: 'internal' } });
  await page.route(/functions\/v1\/leaders-api/, (route) => {
    if (JSON.parse(route.request().postData() || '{}').action !== 'xp.second-opinions') return route.fallback();
    asked += 1;
    return route.fulfill({ json: { success: true, items: [] } });
  });
  await page.goto(PORTAL);
  await expect(page.getByTestId('xp-stage-title')).toHaveText('اكتمل يومك');
  expect(asked).toBe(1);
});
