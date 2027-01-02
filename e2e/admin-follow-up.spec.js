// «موعد متابعة» (اعتماد المالك 2026-12-31): من ملف المشارك إلى رئيسية كاتبه، على الهاتف والحاسوب. الخلفية مُحاكاة بحالة تتغير
import { test, expect } from '@playwright/test';

const BASE = 'http://localhost:4303/';
const day = (n) => new Date(Date.now() + 3 * 36e5 + n * 864e5).toISOString().slice(0, 10);
const file = { success: true, participant: { id: 'p1', full_name: 'سارة الأحمد', email: 's@x.com', phone: '+966500000000', status: 'enrolled', placements: [], created_at: '2026-10-01' }, progress: 40, history: [], points: { total: 0, rank: {} }, book: [], models: [], capstone: null,
  profile: { approved: true, track: { key: 'M2I2L2' }, dimensions: [] }, assessments: [], journey: [], flags: [], observations: [], sessions: [], timeline: [], feedback360: [], attendance: [], now: null };

async function setup(page, { rows = [], vp, hash, more = {} }) {
  await page.setViewportSize(vp);
  const calls = [];
  const db = { rows, n: 0 };
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    let json = { success: true };
    if (b.action === 'admin.participant') json = file;
    if (b.action === 'admin.inbox') json = { success: true, total: 1, late: 0, skipped: [], counts: { approval: 1 }, items: [{ kind: 'approval', id: 'a', title: 'بند', days: 1, late: false, to: { tab: 'participants', id: 'a' } }] };
    if (b.action === 'admin.followups') json = { success: true, ready: true, can_act: true, items: b.participant_id ? db.rows.filter((x) => x.participant_id === b.participant_id).map((x) => ({ ...x, mine: true })) : db.rows };
    if (b.action === 'admin.followup-done') db.rows = db.rows.filter((x) => x.id !== b.id);
    if (b.action === 'admin.followup-save') {
      if (b.id) db.rows = db.rows.map((x) => (x.id === b.id ? { ...x, due_on: b.due_on } : x));
      else db.rows = [...db.rows, { id: `n${db.n += 1}`, participant_id: b.participant_id, name: 'سارة الأحمد', body: b.body, due_on: b.due_on }];
    }
    if (b.marks) json = more.marks;
    await route.fulfill({ json: (!b.marks && more[b.action]) || json });
  });
  await page.goto(BASE);
  await page.evaluate((h) => { sessionStorage.clear(); sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'هند', email: 'a@x.com', role_id: 'super_admin' }, ts: Date.now() })); window.location.hash = h; }, hash);
  await page.reload();
  return calls;
}
const over = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const [name, vp] of [['الهاتف', { width: 390, height: 844 }], ['الحاسوب', { width: 1440, height: 900 }]]) {
  test(`${name}: يُكتب من رأس الملف، ويظهر فيه مع رقم الاتصال`, async ({ page }) => {
    const calls = await setup(page, { vp, hash: '#/leaders/participants/p1' });
    await expect(page.getByRole('heading', { name: 'سارة الأحمد' })).toBeVisible();
    if (vp.width < 800) await page.locator('.psn .stg-more').click();
    await page.getByRole('button', { name: 'موعد متابعة' }).click();
    const what = page.getByLabel('ما الذي ستفعله؟');
    await expect(what).toBeFocused();
    await what.fill('أتصل لأسأل عن البطاقة');
    await page.getByRole('button', { name: 'يوم آخر' }).click();
    await page.getByLabel('اليوم', { exact: true }).fill(day(9));
    expect(await over(page)).toBeLessThanOrEqual(0);
    await page.getByRole('button', { name: 'احفظ الموعد' }).click();
    const now = page.getByRole('region', { name: 'موعد متابعة' });
    await expect(now).toContainText('أتصل لأسأل عن البطاقة');
    await expect(now.getByRole('link', { name: /اتصل/ })).toHaveAttribute('href', 'tel:+966500000000');
    expect(calls.find((c) => c.action === 'admin.followup-save')).toMatchObject({ participant_id: 'p1', due_on: day(9) });
  });

  test(`${name}: متابعاتك قبل الطابور على الهاتف وفي العمود على الحاسوب، وتم ثم تراجع`, async ({ page }) => {
    await setup(page, { vp, hash: '#/leaders/overview', rows: [{ id: 'f1', participant_id: 'p1', name: 'سارة الأحمد', body: 'أسأل عن البطاقة', due_on: day(-2) }, { id: 'f2', participant_id: 'p2', name: 'خالد', body: 'أراجع الخطة', due_on: day(5) }] });
    const home = page.getByRole('region', { name: 'متابعاتك' });
    await expect(home).toContainText('منذ يومين');
    const [a, b] = [await home.boundingBox(), await page.getByRole('region', { name: 'ما ينتظرك', exact: true }).boundingBox()];
    if (vp.width < 800) expect(a.y).toBeLessThan(b.y); else expect(a.x).toBeLessThan(b.x);
    await home.getByRole('button', { name: 'تم', exact: true }).click();
    await expect(home.getByRole('link', { name: 'أضف ملاحظة في ملفه' })).toBeVisible();
    await home.getByRole('button', { name: 'تراجع' }).click();
    await expect(home).toContainText('أسأل عن البطاقة');
    for (const el of await home.getByRole('button').all()) expect((await el.boundingBox()).height).toBeGreaterThanOrEqual(44);
    expect(await over(page)).toBeLessThanOrEqual(0);
  });
}

const stuckReply = { success: true, stuck_total: 2, cohorts: [{ cohort_id: 'c1', name: 'دفعة سفراء الأولى', stuck: 2, initiatives: {} }], stuck: ['p1', 'p2'].map((id, i) => ({ participant_id: id, name: ['سارة الأحمد', 'خالد الشهري'][i], cohort_id: 'c1', cohort: 'دفعة سفراء الأولى', reason: 'assessment_todo', days: 9 - i, stopped: true, quiet_days: 12, owner: 'participant', remindable: true })) };
for (const width of [390, 1440]) {
  test(`«المتوقفون» بعرض ${width}: من يتابعه تحت سبب توقفه، ولا شيء لمن لا يتابعه أحد`, async ({ page }) => {
    const calls = await setup(page, { vp: { width, height: 844 }, hash: '#/leaders/stuck', more: { 'admin.scorecard': stuckReply, marks: { success: true, ready: true, people: { p1: [{ mine: false, by: 'هند السالم', due_on: day(-2) }] } } } });
    const list = page.locator('#stuck-list li');
    await expect(list).toHaveCount(2);
    await expect(list.nth(0)).toContainText('بمتابعة هند السالم، فات الموعد منذ يومين');
    await expect(list.nth(1).locator('.fu-mark')).toHaveCount(0);
    expect(await over(page)).toBeLessThanOrEqual(0);
    await expect.poll(() => calls.filter((c) => c.action === 'admin.followups').length).toBe(1);
  });
}

test('«أضف ملاحظة في ملفه» تفتح سجل الملف', async ({ page }) => {
  await setup(page, { vp: { width: 1440, height: 900 }, hash: '#/leaders/overview', rows: [{ id: 'f1', participant_id: 'p1', name: 'سارة الأحمد', body: 'أسأل', due_on: day(0) }] });
  const home = page.getByRole('region', { name: 'متابعاتك' });
  await home.getByRole('button', { name: 'تم', exact: true }).click();
  await home.getByRole('link', { name: 'أضف ملاحظة في ملفه' }).click();
  await expect(page.getByRole('heading', { name: /الملاحظات والتنبيهات/ })).toBeVisible();
});
