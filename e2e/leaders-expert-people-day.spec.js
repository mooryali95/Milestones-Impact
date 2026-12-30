// «مشاركوك» و«الجلسات والحضور» و«أقران» و«تصفية» على الهاتف: ما ينتظر أولًا، والأفعال ظاهرة بنص، وما يُكتب نادرًا
// (تصحيح إجابة، إجابة الخبير) بعد ضغطة، ولا يضيع ما كُتب بطي ولا بدوران. الخلفية مُحاكاة
import { expect, test } from '@playwright/test';
import { XP_DAY_AR, XP_PEER_AR, XP_PEOPLE_AR } from '../leaders-app/src/xp-people-text.js';
import { guardDesign } from './support/design-guard.js';
import { attendCard, sessionRow } from './support/xp-rows.js';

guardDesign(test);

const PORTAL = 'http://localhost:4304/x';
const NOW = '2026-12-30T07:00:00Z'; // 10 صباحًا في الرياض
const at = (h) => new Date(Date.parse(NOW) + h * 36e5).toISOString();
const HERE = { org_id: 'o1', org_name: 'هيئة الأفق', cohort_id: 'c1', cohort_name: 'دفعة الرياض' };
const person = (id, name, over = {}) => ({ id, name, cohort: 'دفعة الرياض', ...HERE, advisor: true, level_ar: 'متوسط', approved: true, stage: 'التطبيق', progress: 45, late: 0, needs: 0, stuck_days: 0, ...over });
const PEOPLE = [person('p1', 'نورة السالم', { needs: 1 }), person('p2', 'فهد القحطاني'), ...Array.from({ length: 14 }, (_, i) => person(`x${i}`, `مشارك ${i + 1}`))];
const QUEUE = { items: [], by_key: {}, by_type: {}, total: 0, per: {}, participants_waiting: 1,
  idle: [{ participant_id: 'p2', name: 'فهد القحطاني', mentor: true, days: 9, ...HERE }],
  stuck: [{ participant_id: 'p2', name: 'فهد القحطاني', mentor: true, days: 6, title: 'خط الأساس', ...HERE }] };
const RATER = { id: 'ra1', participant: 'نورة السالم', participant_id: 'p1', relation_ar: 'مدير مباشر', phase: 'pre', email: 'manager@example.test', full_name: '', flags_ar: ['بريد عام'], ...HERE };
const PEERS = { success: true, advisor: true, pending: 1, cohorts: [{ id: 'c1', name: 'دفعة الرياض', supervision_ar: 'بتأكيد المستشار' }],
  items: [{ id: 'q1', status: 'open', pending: 1, author: 'نورة السالم', cohort: 'دفعة الرياض', source_ar: 'من تطبيقه', target_team_ar: 'زملاء الدفعة', at: at(-30), text: 'كيف أقيس أثر البرنامج؟', ...HERE,
    answers: [{ id: 'a1', author: 'سعد الغامدي', text: 'قارن مؤشرًا قبله وبعده.', status: 'pending', status_ar: 'بانتظار التأكيد' }] }] };
const workshop = (id, title, h, over = {}) => ({ id, title, location: 'الرياض، قاعة الأثر', starts_at: at(h), ends_at: at(h + 3), cohort: 'دفعة الرياض', open: Math.abs(h) < 3, qr: true, sheet: true, ...over });

/** المفتاح الخاص بالفعل يرد ما نحدده، وكل نداء يُسجَّل */
async function portal(page, { view = '', dash = {}, over = {}, width = 390 } = {}) {
  const calls = [];
  await page.setViewportSize({ width, height: 844 });
  await page.clock.setFixedTime(new Date(NOW));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const d = { success: true, features: {}, expert: { full_name: 'د. سارة الحربي', title: 'مستشارة', roles: ['advisor'], bio: 'خبرة', weekly_hours: 4, dimensions: ['impact'], levels: ['beginner'] },
      stats: { hours: 2, participants: 10, attended: 1, upcoming: 0, no_show: 0 }, rating: { count: 0, min: 5 }, criteria: {}, advisor_cohorts: [], assignments: [], requests: [], sessions: [], queue: QUEUE, hall_live: null, ...dash };
    const own = over[b.action];
    if (own) return typeof own === 'function' ? own(route, b) : route.fulfill({ json: own });
    const r = { 'xp.dashboard': d, 'xp.participants': { success: true, items: PEOPLE, cohorts: [], raters_pending: [RATER] }, 'xp.reviews': { success: true, advisor: true, items: [], capstones: [] },
      'xp.workshops': { success: true, sessions: [] }, 'xp.peer-list': { success: true, advisor: true, cohorts: [], items: [], pending: 0 } }[b.action];
    return route.fulfill({ json: r || { success: true, items: [] } });
  });
  await page.addInitScript(() => localStorage.setItem('mi_leaders_expert_session', 'x'.repeat(40)));
  await page.goto(`${PORTAL}${view}`);
  return calls;
}
const flat = (page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
const sent = (calls, action) => calls.filter((c) => c.action === action);

for (const width of [390, 320]) {
  test(`«مشاركوك» (${width}): ما ينتظر اعتمادك ثم من يحتاج متابعتك ثم القائمة، والجهة والدفعة مرة تحت العنوان`, async ({ page }) => {
    await portal(page, { view: '?view=people', width });
    const wait = page.getByRole('heading', { name: XP_PEOPLE_AR.await });
    const follow = page.getByRole('region', { name: XP_PEOPLE_AR.follow });
    const list = page.getByRole('region', { name: /كل المشاركين/ });
    await expect(wait).toBeVisible();
    const tops = await Promise.all([wait, follow, list].map(async (l) => (await l.boundingBox()).y));
    expect([...tops].sort((a, b) => a - b)).toEqual(tops);
    await expect(page.getByTestId('xp-same')).toContainText('هيئة الأفق، دفعة الرياض');
    await expect(list).not.toContainText('دفعة الرياض');
    // فهد عالق ومتأخر: صف واحد بسببيه
    await expect(follow.locator('.xpp-person')).toHaveCount(1);
    await expect(follow).toContainText('«خط الأساس» متأخر');
    await expect(follow).toContainText('بلا تقدم');
    await flat(page);
  });
}

test('اعتماد المقيّم: السطر باسم المشارك، ويُفتح فيظهر بريده وسبب التنبيه قبل الزر', async ({ page }) => {
  await portal(page, { view: '?view=people' });
  const row = page.locator('details.xi-row', { hasText: 'manager@example.test' });
  await expect(row.locator('> summary')).toContainText('نورة السالم');
  await expect(row.locator('> summary')).toContainText('مدير مباشر');
  await expect(row.getByText('manager@example.test')).toBeHidden();
  await row.locator('> summary').click();
  await expect(row.getByText('manager@example.test')).toBeVisible();
  await expect(row).toContainText('بريد عام');
  await expect(row.getByRole('button', { name: 'أكّد وأرسل الدعوة' })).toBeVisible();
});

test('«ذكّر» من الصف: تأكيد واحد ثم «ذُكّر»، ويبقى ذلك حين يدور الجهاز، ورفض الخادم في صف صاحبه', async ({ page }) => {
  let ok = false;
  const calls = await portal(page, { view: '?view=people', over: { 'xp.nudge': (route) => route.fulfill({ json: ok ? { success: true, sent: 1 } : { success: false, message: 'تعذّر الإرسال الآن' } }) } });
  const follow = page.getByRole('region', { name: XP_PEOPLE_AR.follow });
  const remind = async () => { await follow.getByRole('button', { name: 'ذكّر' }).click(); await page.getByRole('button', { name: 'أرسل التذكير' }).click(); };
  await remind();
  await expect(follow).toContainText('تعذّر الإرسال الآن');
  await expect(follow.getByRole('button', { name: 'ذكّر' })).toBeEnabled();
  ok = true;
  await remind();
  await expect(follow.getByText('ذُكّر', { exact: true })).toBeVisible();
  expect(sent(calls, 'xp.nudge').map((c) => c.participant_ids)).toEqual([['p2'], ['p2']]);
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.getByText('ذُكّر', { exact: true }).first()).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(follow.getByText('ذُكّر', { exact: true })).toBeVisible();
});

test('الاسم في القائمة يفتح الملف، و«بانتظارك» والبحث يقصرانها', async ({ page }) => {
  await portal(page, { view: '?view=people' });
  const list = page.getByRole('region', { name: /كل المشاركين/ });
  await list.getByRole('button', { name: XP_PEOPLE_AR.waiting(1) }).click();
  await expect(list.getByRole('button', { name: 'نورة السالم', exact: true })).toBeVisible();
  await expect(list.getByRole('button', { name: 'فهد القحطاني', exact: true })).toHaveCount(0);
  await list.getByRole('button', { name: XP_PEOPLE_AR.waiting(1) }).click();
  await list.getByRole('searchbox').fill('فهد');
  await expect(list.getByRole('button', { name: 'نورة السالم', exact: true })).toHaveCount(0);
  await list.getByRole('button', { name: 'فهد القحطاني', exact: true }).click();
  await expect(page).toHaveURL(/\/x\/p\/p2/);
});

test('طلب زميل: «أكّد» و«أخفِ» ظاهران، وحقل التصحيح بعد «صحّح»، وما طُوي لا يُرسل ولا يضيع', async ({ page }) => {
  const calls = await portal(page, { over: { 'xp.peer-list': PEERS, 'xp.peer-review': (route) => route.fulfill({ json: { success: false, message: 'تعذّر الحفظ' } }) } });
  const peer = page.locator('section[aria-labelledby="xp-peer"]');
  await expect(peer.getByRole('button', { name: 'أكّد' })).toBeVisible();
  await expect(peer.getByRole('button', { name: 'أخفِ' })).toBeVisible();
  await expect(peer.getByRole('textbox')).toHaveCount(0);
  await peer.getByRole('button', { name: 'صحّح' }).click();
  const note = peer.getByRole('textbox', { name: 'ملاحظة التصحيح' });
  await expect(note).toBeFocused();
  await expect(peer.getByRole('button', { name: XP_PEER_AR.sendFix })).toBeDisabled();
  await note.fill('اسأل المدير عن موقف محدد');
  await peer.getByRole('button', { name: 'إلغاء' }).click();
  await expect(note).toHaveCount(0);
  await peer.getByRole('button', { name: 'أكّد' }).click();
  await expect(peer).toContainText('تعذّر الحفظ');
  expect(sent(calls, 'xp.peer-review').at(-1)).toMatchObject({ answer_id: 'a1', status: 'confirmed', note: '' });
  await peer.getByRole('button', { name: 'صحّح' }).click();
  await expect(note).toHaveValue('اسأل المدير عن موقف محدد');
  await peer.getByRole('button', { name: XP_PEER_AR.sendFix }).click();
  await expect.poll(() => sent(calls, 'xp.peer-review').at(-1)).toMatchObject({ status: 'corrected', note: 'اسأل المدير عن موقف محدد' });
  await expect(note).toHaveValue('اسأل المدير عن موقف محدد');
  await peer.getByRole('button', { name: XP_PEER_AR.own }).click();
  await expect(peer.getByRole('textbox', { name: 'إجابتك' })).toBeVisible();
  await flat(page);
});

test('يوم فيه ورشة: «اليوم» وزر ذهبي واحد لرمزها، وورشة الغد سطر بتاريخها', async ({ page }) => {
  await portal(page, { view: '?view=sessions', over: { 'xp.workshops': { success: true, sessions: [workshop('w1', 'ورشة بناء الفرق', 1), workshop('w2', 'ورشة القرار', 22)] } } });
  const card = attendCard(page);
  await expect(card.getByRole('heading', { name: XP_DAY_AR.today, exact: true })).toBeVisible();
  await expect(card.locator('.btn.gold:visible')).toHaveCount(1);
  await expect(card.getByRole('button', { name: 'اعرض رمز الحضور' }).filter({ visible: true })).toHaveCount(1);
  const next = await sessionRow(page, 'ورشة القرار');
  await expect(next.getByRole('button', { name: 'اعرض رمز الحضور' })).toBeVisible();
  await expect(card.locator('.btn.gold:visible')).toHaveCount(1);
  await flat(page);
});

test('يوم بلا ورشة: لا يُقال «اليوم»، والورش القادمة أسطر', async ({ page }) => {
  await portal(page, { view: '?view=sessions', over: { 'xp.workshops': { success: true, sessions: [workshop('w2', 'ورشة القرار', 30)] } } });
  const card = attendCard(page);
  await expect(card.getByRole('heading', { name: XP_DAY_AR.next })).toBeVisible();
  await expect(page.getByRole('heading', { name: XP_DAY_AR.today, exact: true })).toHaveCount(0);
  await expect(card.locator('details.xi-row > summary')).toContainText('ورشة القرار');
});

test('لا جلسة لك: جملة واحدة، ولا تُقال قبل أن تُقرأ الورش', async ({ page }) => {
  let release; const gate = new Promise((r) => { release = r; });
  await portal(page, { view: '?view=sessions', over: { 'xp.workshops': async (route) => { await gate; return route.fulfill({ json: { success: true, sessions: [] } }); } } });
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText(XP_DAY_AR.none)).toHaveCount(0);
  release();
  await expect(page.getByText(XP_DAY_AR.none)).toBeVisible();
});

test('ما كُتب والهاتف بالعرض يبقى حقله ظاهرًا حين يعود قائمًا: ملاحظة التصحيح، وسبب عدم اعتماد مقيّم', async ({ page }) => {
  await portal(page, { width: 844, over: { 'xp.peer-list': PEERS } });
  const peer = page.locator('section[aria-labelledby="xp-peer"]');
  await peer.getByRole('textbox', { name: 'ملاحظة التصحيح' }).fill('اسأل المدير عن موقف محدد');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(peer.getByRole('textbox', { name: 'ملاحظة التصحيح' })).toBeVisible();
  await expect(peer.getByRole('textbox', { name: 'ملاحظة التصحيح' })).toHaveValue('اسأل المدير عن موقف محدد');
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto(`${PORTAL}?view=people`);
  const box = page.locator('.raters-awaiting');
  await box.getByRole('button', { name: 'لا أعتمده' }).click();
  await box.getByRole('textbox').fill('لا يعمل معه مباشرة');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(box.getByRole('textbox')).toBeVisible();
  await expect(box.getByRole('textbox')).toHaveValue('لا يعمل معه مباشرة');
});

test('إجابة الخبير: الحقل يأخذ التركيز حين يُفتح، و«إلغاء» يعيده إلى زره', async ({ page }) => {
  await portal(page, { over: { 'xp.peer-list': PEERS } });
  const peer = page.locator('section[aria-labelledby="xp-peer"]');
  const open = peer.getByRole('button', { name: XP_PEER_AR.own });
  await expect(open).not.toBeFocused();
  await open.click();
  await expect(peer.getByRole('textbox', { name: 'إجابتك' })).toBeFocused();
  await peer.getByRole('button', { name: 'إلغاء' }).click();
  await expect(open).toBeFocused();
});

test('قائمة قُطعت عند حدها: لا يُقال إن الجميع من جهة واحدة، وتبقى الجهة مع كل اسم', async ({ page }) => {
  const other = { org_id: 'o2', org_name: 'شركة البحر الأحمر', cohort_id: 'c2', cohort_name: 'دفعة جدة' };
  await portal(page, { view: '?view=people', over: { 'xp.participants': { success: true, items: PEOPLE, cohorts: [], truncated: true, total: 75 } },
    dash: { queue: { ...QUEUE, stuck: [], idle: [{ participant_id: 'z9', name: 'هدى العمري', mentor: true, days: 9, ...other }] } } });
  await expect(page.getByRole('region', { name: XP_PEOPLE_AR.follow })).toContainText('شركة البحر الأحمر');
  await expect(page.getByTestId('xp-same')).toHaveCount(0);
  await expect(page.getByRole('region', { name: /كل المشاركين/ })).toContainText('هيئة الأفق');
});

test('المتابعة تظهر قبل أن تصل القائمة', async ({ page }) => {
  let release; const gate = new Promise((r) => { release = r; });
  await portal(page, { view: '?view=people', over: { 'xp.participants': async (route) => { await gate; return route.fulfill({ json: { success: true, items: PEOPLE, cohorts: [], raters_pending: [RATER] } }); } } });
  await expect(page.getByRole('region', { name: XP_PEOPLE_AR.follow })).toContainText('فهد القحطاني');
  release();
  await expect(page.getByRole('region', { name: /كل المشاركين/ })).toBeVisible();
});
