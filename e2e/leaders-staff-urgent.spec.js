// بوابات الخبير والمشرف والجهة، المرحلة العاجلة (2026-12-21): تصرف المشرف يصل فعله بحقل decision، وصفته تبقى بعد تحميل خفيف،
// والقرار المعلّق يُرسل مرة قبل الخروج، وسجل مبادرات الجهة يسع بطاقته في الحاسوب والهاتف. الخلفية مُحاكاة
import { test, expect } from '@playwright/test';

const APP = 'http://localhost:4304/';
const SHOTS = process.env.SHOTS;
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${page.viewportSize().width}.png`, fullPage: true }); };
const ago = (d) => new Date(Date.now() - d * 864e5).toISOString();
async function mock(page, handlers, key) {
  const calls = [];
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const h = handlers[b.action];
    return route.fulfill({ json: (typeof h === 'function' ? h(b, calls) : h) ?? { success: true } });
  });
  await page.addInitScript((k) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem(k, 'x'.repeat(40)); sessionStorage.setItem('seeded', '1'); } }, key);
  return calls;
}

// ── الخبير والمشرف ──
const card = { id: 'g1', participant_id: 'p1', status: 'submitted', submitted_at: ago(1), participants: { full_name: 'خالد العتيبي' }, learning_models: { key: 'initiative-charter', title_ar: 'بطاقة المبادرة', fields: [] } };
const dash = (o = {}) => ({
  success: true, expert: { full_name: 'د. سارة الحربي', title: 'مستشارة', roles: ['advisor'], bio: 'خبرة', weekly_hours: 4, dimensions: ['impact'], levels: ['beginner'] },
  stats: { hours: 2, participants: 3, attended: 1, upcoming: 0, no_show: 0 }, rating: { count: 0, min: 5 }, criteria: {}, advisor_cohorts: [], requests: [], sessions: [],
  queue: { items: [], by_key: {}, by_type: {}, total: 0, stuck: [], idle: [], per: {}, participants_waiting: 0 }, ...o,
});
const reviews = { success: true, advisor: true, supervisor: true, items: [card], capstones: [], gates_counted: 1, capstones_counted: 0, read_counted: 0, gates_late_counted: 0, capstones_late_counted: 0 };
const overview = { success: true, supervisor: true, total: 1, blocking: 1, blocking_late: 0, reading: 0, fyi: 0, judges: [{ id: 'j1', name: 'محكّم أول', participants: 1, pending: 1, late: 0, reading: 0 }],
  options: { cohorts: [], orgs: [], judges: [{ id: 'j1', name: 'محكّم أول' }], kinds: [] }, me: 'fb', people: [{ id: 'p1', judge_id: 'j1' }],
  items: [{ kind: 'model_gate', kind_ar: 'بطاقة المبادرة', id: 's1', participant_id: 'p1', participant: 'خالد العتيبي', sub: '', judge_id: 'j1', judge: 'محكّم أول', bucket: 'blocking', owner: 'reviewer', at: ago(1), sla: 3, days: 1, late: 0, actions: ['approve', 'return', 'reassign'] }] };
const EXPERT = {
  'xp.reviews': reviews, 'xp.overview': overview, 'xp.participants': { success: true, items: [], cohorts: [] },
  'xp.peer-list': { success: true, advisor: false, cohorts: [], items: [], pending: 0 }, 'xp.sus-state': { success: true, ready: true, due: false, answered: false },
};
const XP = 'mi_leaders_expert_session';

test('المشرف: التصرف يصل xp.overview-act بحقل decision، وصفته و«الإشراف» يبقيان بعد العودة من الرسائل', async ({ page }) => {
  const calls = await mock(page, { ...EXPERT, 'xp.dashboard': (b) => dash({ supervisor: true, ...(b.lite ? {} : { preload: { reviews } }) }), 'xp.messages': { success: true, items: [], unread: 0 },
    'xp.overview-item': { success: true, item: overview.items[0], mine: false, history: [], content: { type: 'submission', submission: { id: 's1', answers: {}, fields: [] } } } }, XP);
  await page.goto(APP + 'x');
  await expect(page.getByTestId('xp-role-line')).toContainText('المشرف العام');
  await page.getByTestId('xs-tab-sup').click();
  await page.getByTestId('xs-open').click();
  await page.getByTestId('xs-approve').click();
  await page.getByTestId('xs-panel').getByRole('radio').nth(2).click();
  await page.getByTestId('xs-confirm').click();
  await page.getByTestId('undo-now').click();
  await expect.poll(() => calls.filter((c) => c.action === 'xp.overview-act').length).toBe(1);
  expect(calls.find((c) => c.action === 'xp.overview-act')).toMatchObject({ decision: 'approve', kind: 'model_gate', id: 's1', rating: 3, token: 'x'.repeat(40) });
  expect(calls.some((c) => c.action === 'approve')).toBe(false);
  // القراءة بلا مفتاح منع التكرار: تُعاد تلقائيًا عند عطل عابر
  expect('idem' in calls.find((c) => c.action === 'xp.overview')).toBe(false);
  await page.getByTestId('xs-tab-mine').click();
  await page.locator('.xp-msgs-btn').click();
  await page.getByRole('button', { name: '→ صندوقك' }).click();
  await expect.poll(() => calls.filter((c) => c.action === 'xp.dashboard' && c.lite).length).toBeGreaterThan(0);
  await expect(page.getByTestId('xp-role-line')).toContainText('المشرف العام');
  await page.getByTestId('xs-tab-sup').click();
  await expect(page.getByTestId('xs-judges')).toBeVisible();
});

test('الاعتماد ثم الخروج في نافذة التراجع: القرار يُرسل مرة بالجلسة النافذة قبل إنهائها', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.clock.install();
  const calls = await mock(page, { ...EXPERT, 'xp.dashboard': dash() }, XP);
  await page.goto(APP + 'x');
  await page.getByTestId('xp-q-review').first().click();
  await page.locator('.xpp-focus').getByRole('radiogroup').getByRole('radio').nth(2).click();
  await page.locator('.xpp-focus').getByTestId('xp-q-approve').click();
  await expect(page.getByTestId('undo-toast')).toBeVisible();
  expect(calls.some((c) => c.action === 'xp.review')).toBe(false);
  await page.getByRole('button', { name: 'خروج', exact: true }).click();
  await expect.poll(() => calls.some((c) => c.action === 'xp.logout')).toBe(true);
  await page.clock.runFor(12_000);
  const order = calls.filter((c) => ['xp.review', 'xp.logout'].includes(c.action));
  expect(order.map((c) => c.action)).toEqual(['xp.review', 'xp.logout']);
  expect(order[0]).toMatchObject({ id: 'g1', status: 'reviewed', token: 'x'.repeat(40) });
});

test('إغلاق الصفحة في نافذة التراجع يرسل القرار مرة واحدة', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const calls = await mock(page, { ...EXPERT, 'xp.dashboard': dash() }, XP);
  await page.goto(APP + 'x');
  await page.getByTestId('xp-q-review').first().click();
  await page.locator('.xpp-focus').getByRole('radiogroup').getByRole('radio').nth(2).click();
  await page.locator('.xpp-focus').getByTestId('xp-q-approve').click();
  await page.evaluate(() => { window.dispatchEvent(new Event('pagehide')); window.dispatchEvent(new Event('pagehide')); });
  await expect.poll(() => calls.filter((c) => c.action === 'xp.review').length).toBe(1);
  await page.waitForTimeout(300);
  await expect.poll(() => calls.filter((c) => c.action === 'xp.review').length).toBe(1);
});

test('عرض طلب: الزران معطلان أثناء الرد، والخطأ في بطاقته ظاهر، والقبول نتيجته في القسم', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let fail = true, taken = false;
  const offer = { id: 'o1', status: 'offered', role: 'coach', role_ar: 'مدرب', expires_at: new Date(Date.now() + 36e5).toISOString(), participant: { name: 'فهد' } };
  const calls = await mock(page, { ...EXPERT, 'xp.dashboard': () => dash({ requests: taken ? [] : [offer] }),
    'xp.respond': () => { if (fail) return { success: false, message: 'انتهت مهلة هذا العرض.' }; taken = true; return { success: true, accepted: true }; } }, XP);
  let hold = null;
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    if (JSON.parse(route.request().postData() || '{}').action === 'xp.respond') await new Promise((r) => { hold = r; });
    return route.fallback();
  });
  await page.goto(APP + 'x');
  const box = page.locator('.xpp-offer');
  const accept = box.getByRole('button').first();
  await accept.click();
  await expect(accept).toBeDisabled();
  await expect(box.getByRole('button', { name: 'أعتذر' })).toBeDisabled();
  await expect.poll(() => !!hold).toBe(true);
  hold(); hold = null;
  await expect(box.getByTestId('xp-offer-error')).toHaveText('انتهت مهلة هذا العرض.');
  await expect(box.getByTestId('xp-offer-error')).toBeInViewport();
  await expect.poll(() => calls.filter((c) => c.action === 'xp.respond').length).toBe(1);
  fail = false;
  await box.getByRole('button', { name: 'أقبل' }).click();
  await expect.poll(() => !!hold).toBe(true);
  hold();
  await expect(page.getByTestId('xp-offer-done')).toContainText('قبلت طلب فهد');
  await expect(page.getByTestId('xp-offer-error')).toHaveCount(0);
});

test('تعذّر اللوحة: إعادة المحاولة والمراسلة والخروج متاحة ولو كان الحساب موقوفًا', async ({ page }) => {
  await mock(page, { 'xp.dashboard': { success: false, message: 'حسابك موقوف. راسل إدارة البرنامج.', code: 'forbidden' } }, XP);
  await page.goto(APP + 'x');
  const box = page.getByTestId('xp-dash-failed');
  await expect(box.getByRole('alert')).toContainText('حسابك موقوف');
  await expect(box.getByRole('button', { name: 'أعد المحاولة' })).toBeVisible();
  await expect(box.getByRole('link', { name: 'راسل إدارة البرنامج' })).toHaveAttribute('href', /^mailto:\S+@\S+$/);
  await box.getByRole('button', { name: 'خروج' }).click();
  await expect(box).toHaveCount(0);
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), XP)).toBeNull();
});

// ── الجهة ──
const COORD = 'mi_leaders_coord_session';
const wait = (n) => ({ party: 'reviewer', days: n, limit: 3, over: n > 3 });
const row = (i, o) => ({ participant_id: `p${i}`, full_name: `قائد المبادرة رقم ${i}`, initiative: `رقمنة خدمة إصدار التصاريح في الجهة رقم ${i}`, objective: 'تقليل زمن الإصدار من عشرة أيام إلى يومين', scope: 'project', status: 'submitted',
  status_title: 'قُدّمت', stage: { key: 'submitted', label: 'بانتظار المراجع', tone: 'warn', download: 'تحميل للاطلاع' }, readiness: 88, waiting: wait(10), ...o });
const inits = [row(1), row(2, { waiting: wait(1) }), row(3, { status: 'approved', status_title: 'معتمدة', waiting: null, cost: 250000, fully_complete: true, stage: { key: 'approved', label: 'معتمدة', tone: 'ok', download: 'تحميل' }, tracking: { health: 'amber', health_title: 'يحتاج انتباهًا', benefits: { realization: 40 } } }),
  row(4, { initiative: null, objective: null, draft_hidden: true, status: 'draft', stage: { key: 'card', label: 'البطاقة: مسودة', tone: '' }, waiting: null, readiness: 5 })];
const org = (perms = {}) => ({
  success: true, org: { name: 'وزارة التجربة', seats: 20 }, permissions: { list: true, scores: true, contact: true, export: true, activity: true, initiatives: true, clean_download: true, ...perms },
  kpis: { total: 12, joined_week: 0, active_week: 1, approved: 2, completed: 0, avg_progress: 20 }, funnel: { registered: 4, approved: 2 }, by_track: {}, by_via: {}, impact: null, feedback360: { reports: 0, submitted: 0, invited: 0, response_pct: null, min: 5, dims: null }, outcomes: null, raters_pending: [], export_cohorts: [],
  participants: Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, full_name: `سارة عبدالرحمن الأحمد ${i}`, status: 'enrolled', stage: 'التوجيه على رأس العمل والتدريب', progress: 40, last_login_at: ago(1), email: `person${i}@example.test`, phone: '0500000000' })),
  initiatives: inits,
});
const openOrg = async (page, url = 'org?view=initiatives', perms = {}) => {
  const calls = await mock(page, { 'coord.me': { success: true, consent_needed: false, coordinator: { full_name: 'منسقة' }, org: { name: 'وزارة التجربة' } }, 'coord.dashboard': org(perms), 'coord.scorecard': { success: true, cohorts: [], stuck: [], stuck_total: 0 } }, COORD);
  await page.goto('about:blank'); await page.goto(APP + url);
  await expect(page.getByTestId('org-tabs')).toBeVisible();
  return calls;
};
const register = (page) => page.locator('table.op-inits');

test('سجل المبادرات عند 1440: لا تمرير أفقيًا مخفيًا، وكل زر داخل البطاقة، والعنوان مقروء، والبطاقة غير المُرسلة بلا اسم', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openOrg(page);
  const m = await register(page).evaluate((t) => {
    const box = t.closest('.op-scroll'); const b = box.getBoundingClientRect();
    return { sw: box.scrollWidth, cw: box.clientWidth, n: t.querySelectorAll('.op-acts button').length,
      cut: [...t.querySelectorAll('button')].filter((x) => { const r = x.getBoundingClientRect(); return r.left < b.left - 0.5 || r.right > b.right + 0.5; }).length,
      name: t.querySelector('td.op-name').getBoundingClientRect().width };
  });
  expect(m.sw).toBeLessThanOrEqual(m.cw);
  expect([m.n, m.cut]).toEqual([12, 0]);
  expect(m.name).toBeGreaterThanOrEqual(200);
  await expect(register(page).getByTestId('org-card-draft')).toHaveText('لم يُرسل اسمها بعد');
  await expect(page.getByTestId('org-late').getByRole('button', { name: 'تجاوزت المهلة 1' })).toBeVisible();
  await shot(page, 'org-register');
});

test('الهاتف: المبادرات بلا تمرير أفقي، والشارات داخل خلاياها في بطاقات من لا يفتح صفحة المشارك', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const wide = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  await openOrg(page);
  await expect(page.getByTestId('org-initiative').first()).toBeVisible();
  await expect.poll(wide).toBe(0);
  await page.getByTestId('org-tab-people').click();
  await expect(page.locator('.op-people.is-lean tbody tr').first()).toBeVisible();
  await expect.poll(wide).toBe(0);
  await shot(page, 'org-phone');
  // بلا إذن «النشاط» لا صفحة تُفتح، فبيانات المشارك كاملة في بطاقته وعليها شارة مرحلته
  await openOrg(page, 'org?view=people', { activity: false });
  const cards = page.locator('.op-people:not(.is-lean) tbody tr');
  await expect(cards.first().locator('td .chip')).toBeVisible();
  const look = await page.evaluate(() => { const t = document.querySelector('.op-people'); const box = t.closest('.op-scroll'); const chips = [...t.querySelectorAll('td .chip')];
    return { chips: chips.length, over: box.scrollWidth - box.clientWidth,
      out: chips.filter((c) => { const r = c.getBoundingClientRect(), d = c.closest('td').getBoundingClientRect(); return r.left < d.left - 0.5 || r.right > d.right + 0.5; }).map((c) => c.textContent) }; });
  expect(look).toEqual({ chips: 12, over: 0, out: [] });
});

test('الهاتف: مرساتا المؤشرات والتقارير تقفان على ما يقابلهما', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openOrg(page, 'org?view=impact#op-ind-h');
  const row = page.locator('details', { has: page.locator('#op-ind-h') });
  await expect(row).toHaveAttribute('open', '');
  await expect(row.locator('summary')).toBeFocused();
  await openOrg(page, 'org?view=impact#op-dl-h');
  await expect(page.locator('#op-dl-h')).toBeFocused();
  await expect(page.locator('#op-dl-h')).toBeInViewport();
  await openOrg(page, 'org?view=impact#op-dl-h', { export: false });
  await expect(page.getByTestId('org-dl-grant')).toBeFocused();
});

for (const [width, height] of [[1440, 900], [390, 844]]) {
  test(`مرساة قسم في الرابط تقف بين الترويسة وشريط العروض والتركيز على عنوانها (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const [url, id] of [['org?view=impact#op-f360', 'op-f360'], ['org?view=initiatives#op-init-h', 'op-init-h']]) {
      await openOrg(page, url);
      // على الهاتف قسم 360 سطر مطوي: الرابط يفتحه ويقف على عنوان السطر
      const row = page.locator('details', { has: page.locator(`#${id}`) });
      const at = width < 500 && id === 'op-f360' ? row.locator('summary') : page.locator(`#${id}`);
      await expect(at).toBeFocused();
      if (width < 500 && id === 'op-f360') await expect(row).toHaveAttribute('open', '');
      await expect.poll(() => at.evaluate((h) => { const top = h.getBoundingClientRect().top; const bar = document.querySelector('.topbar').getBoundingClientRect(), nav = document.querySelector('.xs-tabs').getBoundingClientRect(); const phone = window.innerWidth < 1024; return top >= (phone ? bar.bottom : 0) && top < (phone ? nav.top : window.innerHeight); })).toBe(true);
    }
  });
}

test('دفعات الجهة بلا دفعات: البطاقة تبقى وتقول ذلك', async ({ page }) => {
  await openOrg(page, 'org?view=impact');
  await expect(page.getByTestId('cc-empty')).toHaveText('لا دفعات جارية بعد.');
});

test('شاشة الموافقة: تاريخ النسخة في سطر واحد على الهاتف', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await mock(page, { 'coord.me': { success: true, consent_needed: true, coordinator: { full_name: 'منسقة' }, org: { name: 'وزارة التجربة' } } }, COORD);
  await page.goto(APP + 'org');
  const d = page.locator('bdi', { hasText: /^\d{4}-\d{2}-\d{2}$/ });
  await expect(d).toBeVisible();
  await expect.poll(() => d.evaluate((el) => el.getClientRects().length)).toBe(1);
});
