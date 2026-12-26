// تبويب «المنظومة» في لوحة الإدارة: آخر تبويب في شريط السياق، يعرض الصورة الشاملة من admin-api (eco-overview):
// العدّ يُشتق من الصفوف، والتصفية بالعرض والبحث، وحال القاعدة غير المحدَّثة، والرفض بلا صلاحية. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { goSection, openLaNav } from './support/la-nav.js';

const BASE = 'http://localhost:4303/';
const PEOPLE = [
  { email: 'sara@x.sa', name: 'سارة أحمد', leaders: 'enrolled', leaders_at: '2026-11-10T08:00:00Z', matrix: true, matrix_at: '2026-10-01T08:00:00Z', planner: null, planner_at: null, sspdf: 0, sspdf_at: null,
    member: { origin_app: 'leaders', origin_via: 'self', joined_at: '2026-12-02T08:00:00Z', left_at: null, links: ['leaders', 'matrix'] } },
  { email: 'omar@x.sa', name: 'عمر خالد', leaders: 'placed', leaders_at: '2026-11-12T08:00:00Z', matrix: false, matrix_at: null, planner: 'approved', planner_at: '2026-11-20T08:00:00Z', sspdf: 2, sspdf_at: '2026-11-25T08:00:00Z', member: null },
  { email: 'lina@x.sa', name: null, leaders: null, leaders_at: null, matrix: true, matrix_at: '2026-10-05T08:00:00Z', planner: null, planner_at: null, sspdf: 0, sspdf_at: null, member: null },
];

async function open(page, reply) {
  const calls = [];
  await page.route(/functions\/v1\/admin-api/, (r) => {
    const b = JSON.parse(r.request().postData() || '{}'); calls.push(b.action);
    if (b.action === 'eco-overview') return r.fulfill({ json: reply });
    return r.fulfill({ json: { success: true, contacts: [] } });
  });
  await page.route(/functions\/v1\/leaders-api/, (r) => r.fulfill({ json: { success: true, total: 0, late: 0, skipped: [], counts: {}, by_tab: {}, items: [] } }));
  await page.goto(BASE);
  await page.evaluate(() => { sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'super_admin' }, ts: Date.now() })); localStorage.clear(); });
  await page.goto(BASE + '#/ecosystem');
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'المنظومة' })).toBeVisible();
  return calls;
}
const fact = (page, label) => page.locator('.eco-facts li', { hasText: label }).locator('b');

test('المنظومة آخر المنصات، وتعرض الأشخاص وأين هم ومن أين أتوا', async ({ page }) => {
  await open(page, { success: true, ready: true, people: PEOPLE, sspdf: { projects: 2, members: 2, linked: 1 }, crossings: { planner: { issued: 4, done: 3 } } });
  // عدادات العبور: ما اكتمل من ما صدر لكل منصة، بلا هوية
  await expect(page.getByRole('region', { name: 'العبور بين المنصات' }).locator('li')).toHaveText(['3 / 4المخطِّط: اكتمل من صدر، ولم يكتمل 1']);
  const platforms = (await openLaNav(page)).getByRole('region', { name: 'المنصات الأخرى' }).getByRole('button');
  await expect(platforms.last()).toHaveText('المنظومة');
  await page.keyboard.press('Escape');
  await expect(page.locator('.ctx-tab[data-ctx="ecosystem"]')).toHaveAttribute('aria-current', 'page');
  await expect(fact(page, 'أشخاص في المنصات')).toHaveText('3');
  await expect(fact(page, 'في أكثر من منصة')).toHaveText('2');
  await expect(fact(page, 'أعضاء المنظومة')).toHaveText('1');
  await expect(fact(page, 'مستحقون للمنصات')).toHaveText('2');
  const sara = page.getByRole('row', { name: /سارة أحمد/ });
  await expect(sara).toContainText('في البرنامج');
  await expect(sara).toContainText('القادة · دخل بنفسه');
  await expect(sara.locator('.la-chip.ok')).toHaveText('عضو');
  await expect(sara).toContainText('مستحق');
  const omar = page.getByRole('row', { name: /عمر خالد/ });
  await expect(omar).toContainText('معتمد المستوى');
  // من اعتُمد مساره مستحق وإن لم تتغير حالته بعد إلى «في البرنامج»
  await expect(omar.locator('.eco-ent')).toHaveText('مستحق');
  await expect(omar).toContainText('مشروعان');
  await expect(omar).toContainText('لم ينضم');
  await expect(omar).toContainText('أول ظهور');
});

test('التصفية بالعرض والبحث والأداة، ومسحها حين لا نتيجة', async ({ page }) => {
  await open(page, { success: true, ready: true, people: PEOPLE, sspdf: null });
  const rows = page.locator('.eco-table tbody tr');
  await expect(rows).toHaveCount(3);
  await page.getByRole('button', { name: 'أعضاء المنظومة' }).click();
  await expect(rows).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'أعضاء المنظومة' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'الكل' }).click();
  await page.getByLabel('المنصة').selectOption('planner');
  await expect(rows).toHaveCount(1);
  await page.getByLabel('المنصة').selectOption('');
  await page.getByLabel('بحث بالاسم أو البريد').fill('lina');
  await expect(rows).toHaveCount(1);
  await page.getByLabel('بحث بالاسم أو البريد').fill('لا أحد بهذا الاسم');
  await expect(rows).toHaveCount(0);
  await expect(page.locator('.la-blank')).toBeVisible();
});

test('قبل ترحيل المنظومة: تنبيه واضح ولا صفوف', async ({ page }) => {
  await open(page, { success: true, ready: false, people: [], sspdf: null });
  await expect(page.getByRole('status').filter({ hasText: 'لم تُحدَّث بعد' })).toBeVisible();
  await expect(fact(page, 'أشخاص في المنصات')).toHaveText('0');
});

test('بلا صلاحية: رسالة الرفض وزر إعادة المحاولة', async ({ page }) => {
  const calls = await open(page, { success: false, message: 'غير مصرح' });
  await expect(page.getByRole('alert')).toContainText('غير مصرح');
  const before = calls.filter((a) => a === 'eco-overview').length;
  await page.getByRole('button', { name: 'حاول مرة أخرى' }).click();
  await expect.poll(() => calls.filter((a) => a === 'eco-overview').length).toBe(before + 1);
});

test('تبويبا المخطِّط وSSPDF: أعداد وحالات من بيانات الأداة، والمنظومة تبقى آخر تبويب', async ({ page }) => {
  const asked = [];
  await page.route(/functions\/v1\/admin-api/, (r) => {
    const b = JSON.parse(r.request().postData() || '{}');
    if (b.action !== 'eco-tool') return r.fulfill({ json: { success: true, contacts: [] } });
    asked.push(b.app);
    if (b.app === 'planner') return r.fulfill({ json: { success: true, ready: true, projects: [], totals: { accounts: 2, approved: 1, pending: 1, projects: 15, shares: 0 },
      people: [{ email: 'sara@x.sa', status: 'approved', role: 'owner', at: '2026-11-20T08:00:00Z', projects: 15, shared: 0, last_at: '2026-11-29T08:00:00Z', member: true },
        { email: 'omar@x.sa', status: 'pending', role: 'member', at: '2026-11-21T08:00:00Z', projects: 0, shared: 0, last_at: null, member: false }] } });
    return r.fulfill({ json: { success: true, ready: true, totals: { accounts: 1, projects: 2, memberships: 2, linked: 1 },
      people: [{ email: 'sara@x.sa', projects: 2, admin_of: 2, at: '2026-11-25T08:00:00Z', linked: true, member: false }],
      projects: [{ status: 'evaluating', at: '2026-11-26T08:00:00Z', updated_at: '2026-11-28T08:00:00Z', members: 1 }, { status: 'draft', at: '2026-11-25T08:00:00Z', updated_at: null, members: 1 }] } });
  });
  await page.route(/functions\/v1\/leaders-api/, (r) => r.fulfill({ json: { success: true, total: 0, late: 0, skipped: [], counts: {}, by_tab: {}, items: [] } }));
  await page.goto(BASE);
  await page.evaluate(() => { sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'super_admin' }, ts: Date.now() })); localStorage.clear(); });
  await page.goto(BASE + '#/planner');
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'المخطِّط' })).toBeVisible();
  const platforms = (await openLaNav(page)).getByRole('region', { name: 'المنصات الأخرى' }).getByRole('button');
  await expect(platforms.last()).toHaveText('المنظومة');
  await page.keyboard.press('Escape');
  await expect(page.locator('.eco-facts li', { hasText: 'مشاريع' }).locator('b')).toHaveText('15');
  const sara = page.getByRole('row', { name: /sara@x\.sa/ });
  await expect(sara).toContainText('معتمد · مالك');
  await expect(sara).toContainText('15 مشروعًا');
  await expect(sara.locator('.la-chip.ok')).toHaveText('عضو');
  await expect(page.getByRole('row', { name: /omar@x\.sa/ })).toContainText('لا مشاريع');
  await goSection(page, 'SSPDF');
  await expect(page.getByRole('heading', { level: 1, name: 'SSPDF' })).toBeVisible();
  await expect(page.getByRole('row', { name: /sara@x\.sa/ })).toContainText('يدير مشروعان');
  const projects = page.getByRole('region', { name: 'المشاريع' });
  await expect(projects.locator('tbody tr')).toHaveCount(2);
  await expect(projects).toContainText('قيد التقييم');
  await expect(projects).toContainText('عضو واحد');
  expect(asked).toEqual(['planner', 'sspdf']);
  await expect.poll(async () => await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
});

test('المنصات: سجل المنتجات، وفصل منصة بتأكيد ثم وصلها، ومصدر الهوية بلا زر فصل', async ({ page }) => {
  let apps = [
    { key: 'leaders', name: 'القادة', gate: 'home', sso: false, latin: false, connected: true, links: 3 },
    { key: 'planner', name: 'المخطِّط', gate: 'program', sso: true, latin: false, connected: true, links: 1 },
    { key: 'matrix', name: 'مصفوفة التأثير', gate: 'subscription', sso: false, latin: false, connected: true, links: 0 },
  ];
  const sets = [];
  await page.route(/functions\/v1\/admin-api/, (r) => {
    const b = JSON.parse(r.request().postData() || '{}');
    if (b.action === 'eco-overview') return r.fulfill({ json: { success: true, ready: true, people: PEOPLE, sspdf: null } });
    if (b.action === 'eco-apps') return r.fulfill({ json: { success: true, ready: true, apps, can_manage: true } });
    if (b.action === 'eco-app-set') { sets.push([b.app, b.connected]); apps = apps.map((a) => (a.key === b.app ? { ...a, connected: b.connected } : a)); return r.fulfill({ json: { success: true, ready: true, apps, can_manage: true } }); }
    return r.fulfill({ json: { success: true, contacts: [] } });
  });
  await page.route(/functions\/v1\/leaders-api/, (r) => r.fulfill({ json: { success: true, total: 0, late: 0, skipped: [], counts: {}, by_tab: {}, items: [] } }));
  await page.goto(BASE);
  await page.evaluate(() => { sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'super_admin' }, ts: Date.now() })); localStorage.clear(); });
  await page.goto(BASE + '#/ecosystem');
  await page.reload();
  const box = page.getByRole('region', { name: 'المنصات' });
  await expect(box.locator('li')).toHaveCount(3);
  await expect(box.locator('li').nth(0)).toContainText('مصدر الهوية');
  await expect(box.locator('li').nth(0).getByRole('button')).toHaveCount(0);
  const planner = box.locator('li').nth(1);
  await expect(planner).toContainText('مجاني مع البرنامج · عضو واحد مربوط · عبور بلا دخول ثانٍ');
  await planner.getByRole('button', { name: 'افصلها' }).click();
  await expect(planner.getByRole('group', { name: 'تأكيد فصل المخطِّط' })).toContainText('تبقى كما هي');
  expect(sets).toEqual([]);
  await planner.getByRole('button', { name: 'افصل', exact: true }).click();
  await expect(planner.locator('.la-chip')).toHaveText('مفصولة');
  await planner.getByRole('button', { name: 'صِلها' }).click();
  await planner.getByRole('button', { name: 'صِل', exact: true }).click();
  await expect(planner.locator('.la-chip')).toHaveText('موصولة');
  expect(sets).toEqual([['planner', false], ['planner', true]]);
});

test('طلبات الترقية: المعلّق بحده المقترح، والمنح يرسل الحد، والمحسوم يبقى للاطلاع', async ({ page }) => {
  let requests = [
    { id: '11111111-1111-4111-8111-111111111111', email: 'sara@x.sa', app: 'planner', status: 'pending', requested_at: '2026-12-01T08:00:00Z', used: 5, limit: 5 },
    { id: '22222222-2222-4222-8222-222222222222', email: 'omar@x.sa', app: 'sspdf', status: 'declined', requested_at: '2026-11-30T08:00:00Z', used: 2, limit: 5 },
  ];
  const sent = [];
  await page.route(/functions\/v1\/admin-api/, (r) => {
    const b = JSON.parse(r.request().postData() || '{}');
    if (b.action === 'eco-overview') return r.fulfill({ json: { success: true, ready: true, people: PEOPLE, sspdf: null } });
    if (b.action === 'eco-upgrades') return r.fulfill({ json: { success: true, ready: true, requests } });
    if (b.action === 'eco-upgrade-decide') { sent.push([b.id, b.limit]); requests = requests.map((x) => (x.id === b.id ? { ...x, status: 'granted', limit: b.limit } : x)); return r.fulfill({ json: { success: true, ready: true, requests } }); }
    return r.fulfill({ json: { success: true, contacts: [] } });
  });
  await page.route(/functions\/v1\/leaders-api/, (r) => r.fulfill({ json: { success: true, total: 0, late: 0, skipped: [], counts: {}, by_tab: {}, items: [] } }));
  await page.goto(BASE);
  await page.evaluate(() => { sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'super_admin' }, ts: Date.now() })); localStorage.clear(); });
  await page.goto(BASE + '#/ecosystem');
  await page.reload();
  const box = page.getByRole('region', { name: 'طلبات الترقية' });
  await expect(box.locator('li')).toHaveCount(2);
  const sara = box.locator('li').nth(0);
  await expect(sara).toContainText('المخطِّط · يستعمل 5 من 5');
  await expect(sara.getByLabel('الحد الجديد')).toHaveValue('10');
  await expect(box.locator('li').nth(1).locator('.la-chip')).toHaveText('رُفض');
  await sara.getByLabel('الحد الجديد').fill('12');
  await sara.getByRole('button', { name: 'امنح' }).click();
  await expect(sara.locator('.la-chip')).toHaveText('مُنح');
  expect(sent).toEqual([['11111111-1111-4111-8111-111111111111', 12]]);
  await expect.poll(async () => await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
});

test('منح الأدوات: يُمنح حساب أداةً موصولة يُعبر إليها، ويُسحب بتأكيد، وقبل الترحيل لا يظهر القسم', async ({ page }) => {
  const APPS = [
    { key: 'leaders', name: 'القادة', gate: 'home', sso: false, connected: true, links: 0 },
    { key: 'planner', name: 'المخطِّط', gate: 'program', sso: true, connected: true, links: 0 },
    { key: 'matrix', name: 'مصفوفة التأثير', gate: 'subscription', sso: false, connected: true, links: 0 },
  ];
  let grants = [{ email: 'omar@x.sa', app: 'planner', source: 'grant', granted_by: 'a@x', granted_at: '2026-12-02T08:00:00Z', expires_at: null, active: true }];
  let ready = true;
  const sent = [];
  await page.route(/supabase\.co/, (r) => r.fulfill({ json: {} }));
  await page.route(/functions\/v1\/admin-api/, (r) => {
    const b = JSON.parse(r.request().postData() || '{}');
    const ok = () => r.fulfill({ json: { success: true, ready: true, grants, can_manage: true } });
    if (b.action === 'eco-overview') return r.fulfill({ json: { success: true, ready: true, people: PEOPLE, sspdf: null } });
    if (b.action === 'eco-apps') return r.fulfill({ json: { success: true, ready: true, apps: APPS, can_manage: true } });
    if (b.action === 'eco-grants') return ready ? ok() : r.fulfill({ json: { success: true, ready: false, grants: [] } });
    if (b.action === 'eco-grant-set') { sent.push(['set', b.email, b.app]); grants = [{ email: b.email, app: b.app, source: 'grant', granted_at: '2026-12-03T08:00:00Z', expires_at: null, active: true }, ...grants]; return ok(); }
    if (b.action === 'eco-grant-revoke') { sent.push(['revoke', b.email, b.app]); grants = grants.filter((g) => !(g.email === b.email && g.app === b.app)); return ok(); }
    return r.fulfill({ json: { success: true, contacts: [] } });
  });
  await page.route(/functions\/v1\/leaders-api/, (r) => r.fulfill({ json: { success: true, total: 0, late: 0, skipped: [], counts: {}, by_tab: {}, items: [] } }));
  await page.goto(BASE);
  await page.evaluate(() => { sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'super_admin' }, ts: Date.now() })); });
  await page.goto(BASE + '#/ecosystem');
  await page.reload();
  const box = page.getByRole('region', { name: 'منح المنصات' });
  await expect(box.locator('li')).toHaveCount(1);
  // الأدوات التي تُمنح: الموصولة التي يُعبر إليها بتذكرة وحدها
  await expect(box.getByLabel('المنصة').locator('option')).toHaveText(['المخطِّط']);
  const grant = box.getByRole('button', { name: 'امنح' });
  await expect(grant).toBeDisabled();
  await box.getByLabel('بريد الحساب').fill(' Sara@X.sa ');
  await grant.click();
  await expect(box.locator('li')).toHaveCount(2);
  await expect(box.locator('li').nth(0)).toContainText('sara@x.sa');
  await expect(box.getByLabel('بريد الحساب')).toHaveValue('');
  const omar = box.locator('li').filter({ hasText: 'omar@x.sa' });
  await omar.getByRole('button', { name: 'اسحبها' }).click();
  await expect(omar).toContainText('حسابه ومشاريعه فيها تبقى كما هي');
  await omar.getByRole('button', { name: 'اسحب', exact: true }).click();
  await expect(box.locator('li')).toHaveCount(1);
  expect(sent).toEqual([['set', 'sara@x.sa', 'planner'], ['revoke', 'omar@x.sa', 'planner']]);
  await expect.poll(async () => await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  ready = false;
  await page.reload();
  await expect(page.getByRole('region', { name: 'المنصات' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'منح المنصات' })).toHaveCount(0);
});
