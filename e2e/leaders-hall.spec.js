// القاعة بخمسين مشاركًا: المشارك يرى طاولته وزملاءها، والخبير يدير الجلسة من بوابته:
// شاشة العرض لا تكشف الأحكام قبل الكشف، وإعادة التقسيم والرجوع مرحلة يُؤكَّدان، وقائمة المشاركين تُبحث وتُصفّى. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { createMockServer } from '../shared/video/mock-server.js';
import { guardDesign } from './support/design-guard.js';
import { openRow } from './doc-rows.js';

guardDesign(test);

const APP = 'http://localhost:4304/';
const NAMES = ['سارة', 'خالد', 'نورة', 'فهد', 'ريم', 'عبدالله', 'هند', 'ماجد', 'لمى', 'سلطان'];
const TEAMS = ['support', 'guide', 'eval'];
const BASE_TABLE = { support: 2, guide: 5, eval: 8 };

function hall({ stage = 'round', admin = false } = {}) {
  const split = ['split', 'round', 'reveal'].includes(stage);
  const people = Array.from({ length: 50 }, (_, i) => {
    const team = !split ? null : i < 6 ? 'lead' : TEAMS[i % 3];
    const table = !team ? null : team === 'lead' ? 1 : BASE_TABLE[team] + (Math.floor(i / 3) % (team === 'eval' ? 2 : 3));
    const answered = i % 3 !== 0;
    return { id: `p${i}`, name: `${NAMES[i % NAMES.length]}${admin ? ` ${i}` : ''}`, team, table, persona: false, leader: i === 0, joined: true, present: i % 9 !== 0, hand: i % 11 === 0,
      answered, choice: admin && answered ? (i % 2 ? 'true' : 'false') : null, confidence: admin && answered ? 2 : null, stances: [], points: null };
  });
  const nos = [...new Set(people.map((p) => p.table).filter(Boolean))].sort((a, b) => a - b);
  return {
    success: true, cohort: { id: 'c1', name: 'دفعة نوفمبر 2026' }, topic: { id: 't1', title_ar: 'الأثر قبل المخرجات' }, revealed: false, answered: people.filter((p) => p.answered).length, total: 50,
    session: { id: 's1', mode: 'live', stage, round: 2, version: 3, split_method: 'mixed', ...(admin ? { code: '4821' } : {}) },
    sentence: stage === 'round' ? { id: 'k1', sort: 1, question: 'why', text_ar: 'المشروع الذي سلّم مخرجاته في موعدها مشروع ناجح بالضرورة.', tasks: {} } : null,
    sentences: [{ id: 'k1', sort: 1, question: 'why' }], topics: [{ id: 't1', title_ar: 'الأثر قبل المخرجات', status: 'published' }],
    people, tables: nos.map((no) => ({ no, team: people.find((p) => p.table === no).team, count: people.filter((p) => p.table === no).length })),
    teams: Object.fromEntries(['support', 'lead', 'guide', 'eval'].map((t) => [t, { count: people.filter((p) => p.team === t).length, present: people.filter((p) => p.team === t && p.present).length, score: null }])),
    distribution: admin ? { true1: 0, true2: 17, true3: 0, false1: 0, false2: 16, false3: 0, none: 0 } : null,
    ...(admin ? { attendance: { rounds: 3, need: 2, eligible: 31, total: 50, workshop: { id: 'w1', title: 'اليوم التدريبي الأول' } } } : {}),
  };
}

test('المشارك: يرى رقم طاولته وفريقه وزملاء طاولته، وخمسون مشاركًا في قائمة الفرق بطاولاتهم', async ({ page }) => {
  // مشارك معتمد المسار من خادم المحاكاة المشترك مع تسجيل الفيديو، والقاعة وحدها من هنا
  const srv = createMockServer();
  Object.assign(srv.s, { named: true, profileDone: true, assessed: true, approved: true });
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    await route.fulfill({ json: b.action === 'hall.state' ? { ...hall(), me: 'p7', inside: true } : srv.reply(b) });
  });
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_session', 't'.repeat(40)); localStorage.setItem('mi_leaders_welcome_seen', 'true'); });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(APP);
  await page.locator('[data-tour="nav-hall"]').locator('visible=true').first().click();
  const mine = page.locator('.hall-me');
  await expect(mine).toContainText('فريق التوجيه');
  await expect(mine).toContainText('طاولة 7');
  await expect(mine).toContainText('معك:');
  // على الجوال: الفرق قائمةً مقروءة بأسمائها وطاولاتها (HallTeams)
  await page.locator('details.hall-mini summary').click();
  await expect(page.locator('.ht-p')).toHaveCount(50);
  await expect(page.locator('.ht')).toContainText('طاولة 9');
});

test('الخبير: شاشة العرض آمنة قبل الكشف، وإعادة التقسيم والرجوع مرحلة بتأكيد، والمشاركون بالبحث والتصفية', async ({ page }) => {
  const calls = [];
  let isClosed = false;
  await page.context().route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b.action);
    const replies = {
      'xp.dashboard': { success: true, features: { hall: true, katon: false, f360: true }, expert: { full_name: 'د. سارة الحربي', title: 'مستشارة', roles: ['advisor'] }, stats: { hours: 1, participants: 50, attended: 0, upcoming: 0, no_show: 0 }, rating: { count: 0, min: 5 }, requests: [], sessions: [], criteria: {}, advisor_cohorts: [{ id: 'c1', name: 'دفعة نوفمبر 2026' }] },
      'xp.participants': { success: true, items: [], cohorts: [] }, 'xp.reviews': { success: true, advisor: true, items: [] }, 'xp.peer-list': { success: true, advisor: true, cohorts: [], items: [], pending: 0 },
    };
    const closed = { success: true, session: null, topics: [], workshops: [], attendance: { written: 31, eligible: 31, rounds: 3, workshop: 'اليوم التدريبي الأول', reason: null } };
    // بعد الإغلاق يرد السؤال الدوري بقاعة مغلقة كما يفعل الخادم، لا بالقاعة المفتوحة
    if (b.action === 'xp.hall-close') isClosed = true;
    const state = isClosed ? { success: true, session: null, topics: [], workshops: [] } : hall({ admin: true });
    await route.fulfill({ json: replies[b.action] || (b.action === 'xp.hall-close' ? closed : b.action.startsWith('xp.hall') ? state : { success: true, items: [] }) });
  });
  await page.context().addInitScript(() => localStorage.setItem('mi_leaders_expert_session', 'x'.repeat(40)));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${APP}x?view=sessions`);
  // «الجلسات والحضور»: القاعة القائمة أولًا بحالها وبابها، ولا لوحة تحكم فيه
  const line = page.getByRole('region', { name: 'القاعة الحية' });
  await expect(line).toContainText('القاعة قائمة الآن: الجولة');
  await expect.poll(async () => await page.evaluate(() => document.querySelector('#xp-hall').getBoundingClientRect().top < document.querySelector('#xp-sessions').getBoundingClientRect().top)).toBe(true);
  await expect(page.locator('#xp-mine')).toHaveCount(0);

  // شاشة العرض نافذة مستقلة: خمسون مرسومون بلا حكم لأحد ولا توزيع ولا رمز ولا رأس البوابة، ولا تحمّل لوحة الخبير
  const before = calls.filter((a) => a === 'xp.dashboard').length;
  const [screen] = await Promise.all([page.waitForEvent('popup'), line.getByRole('link', { name: 'افتح شاشة العرض' }).click()]);
  await expect(screen).toHaveURL(/\/x\/s\/c1$/);
  await expect(screen.locator('svg.hv g[role="img"]')).toHaveCount(50);
  await expect(screen.locator('[aria-label*="حكمه"]')).toHaveCount(0);
  await expect(screen.locator('.hd')).not.toContainText(/لك وحدك|4821|اكشف/);
  await expect(screen.locator('.hd')).toContainText('أجاب 33 من 50');
  await expect.poll(() => calls.filter((a) => a === 'xp.dashboard').length).toBe(before);
  await expect.poll(() => screen.evaluate(() => { const b = document.querySelector('.hd').getBoundingClientRect(); return [b.x, b.y, b.width - innerWidth, b.height - innerHeight]; })).toEqual([0, 0, 0, 0]);
  await screen.close();

  await line.getByRole('button', { name: 'ادخل القاعة' }).click();
  await expect(page).toHaveURL(/\/x\/h\/c1/);
  const region = page.getByRole('region', { name: 'القاعة الحية' });
  await expect(region.getByRole('button', { name: 'لك وحدك' }).or(region.locator('[data-row="own"] > summary'))).toContainText('صحيحة 17، خاطئة 16');

  // إعادة التقسيم: رفض التأكيد لا يرسل شيئًا، وقبوله يرسل. والسؤال في مكانه، وزره يحمل الفعل
  const ask = page.getByRole('alertdialog');
  await openRow(page, 'more');
  await region.getByRole('button', { name: 'غيّر التقسيم' }).click();
  await expect(region.getByRole('radio', { name: /التقسيم الحالي كما هو/ })).toBeChecked();
  await region.getByRole('radio', { name: /آلي متنوع المستويات/ }).check();
  await region.getByRole('button', { name: 'وزّع الفرق' }).click();
  await expect(ask).toContainText('يعيد توزيعهم');
  await ask.getByRole('button', { name: 'تراجع' }).click();
  await expect(ask).toHaveCount(0);
  expect(calls).not.toContain('xp.hall-split');
  await region.getByRole('button', { name: 'وزّع الفرق' }).click();
  await ask.getByRole('button', { name: 'أعد التوزيع' }).click();
  await expect.poll(() => calls.includes('xp.hall-split')).toBe(true);
  await expect(region.getByRole('radio')).toHaveCount(0);
  // الرجوع من الجولة إلى الدخول بتأكيد
  await openRow(page, 'more'); await openRow(page, 'stages');
  await region.getByRole('button', { name: 'الدخول', exact: true }).click();
  await expect(ask).toContainText('ترجع القاعة');
  await expect(ask.getByRole('button', { name: 'ارجع إلى «الدخول»' })).toBeVisible();
  await ask.getByRole('button', { name: 'تراجع' }).click();
  await expect(ask).toHaveCount(0);
  expect(calls).not.toContain('xp.hall-step');

  // قائمة المشاركين: تصفية من رفعوا أيديهم، وبحث بالاسم، وفتح مشارك في مكانه، وزر الرجوع يعود إلى الغرفة
  await region.getByRole('button', { name: /^رفعوا أيديهم/ }).click();
  const rows = region.locator('.hr-who');
  await expect(rows).toHaveCount(5);
  await region.getByRole('button', { name: /^الكل/ }).click();
  await expect(rows).toHaveCount(50);
  await region.getByLabel('ابحث باسم المشارك').fill('هند');
  await expect(rows).toHaveCount(5);
  await rows.first().click();
  await expect(region.locator('.hr-person').getByRole('group', { name: 'الفريق' }).getByRole('button')).toHaveCount(4);
  await page.goBack();
  await expect(page).toHaveURL(/\/x\/h\/c1/);
  await expect(region.getByRole('button', { name: 'اكشف الجواب' })).toBeVisible();

  // الحضور: معاينة قبل الإغلاق، ثم نتيجة الكتابة تُقال للخبير عند الإغلاق
  await openRow(page, 'more'); await openRow(page, 'attend');
  await expect(region).toContainText('لو أُغلقت الآن: حضور 31 من 50 في «اليوم التدريبي الأول»');
  await region.getByRole('button', { name: 'أغلق القاعة' }).click();
  await expect(ask).toContainText('ويُكتب حضور 31 من 50 في «اليوم التدريبي الأول»');
  await ask.getByRole('button', { name: 'أغلق القاعة' }).click();
  await expect(region.getByRole('heading', { name: 'أُغلقت القاعة' })).toBeFocused();
  await expect(region).toContainText('حضور 31 مشاركًا مكتوب في «اليوم التدريبي الأول»');
  await region.locator('.hr-bar').getByRole('button').click();
  await expect(line).toContainText('لا قاعة مفتوحة لهذه الدفعة');
});

test('المشارك: مؤقت الجولة يعدّ من وقت الخادم، والإجابة تُؤكَّد، وما لم يصل يُعاد إرساله وحده', async ({ page }) => {
  const srv = createMockServer();
  Object.assign(srv.s, { named: true, profileDone: true, assessed: true, approved: true });
  const sent = [];
  let fail = true, answered = false;
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    if (b.action === 'katon.answer') {
      sent.push(b);
      if (fail) return route.fulfill({ status: 503, body: '' });
      answered = true;
      return route.fulfill({ json: { success: true } });
    }
    if (b.action !== 'hall.state') return route.fulfill({ json: srv.reply(b) });
    const h = hall();
    // ساعة الخادم متأخرة ساعة عن ساعة الجهاز: العدّ يتبع الخادم لا الجهاز
    const now = Date.now() - 3600_000;
    h.now = new Date(now).toISOString();
    h.session.ends_at = new Date(now + 75_000).toISOString();
    h.session.version = answered ? 4 : 3;
    h.people.find((p) => p.id === 'p7').answered = answered;
    if (answered) Object.assign(h.people.find((p) => p.id === 'p7'), { choice: 'false', confidence: 2 });
    return route.fulfill({ json: { ...h, me: 'p7', inside: true } });
  });
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_session', 't'.repeat(40)); localStorage.setItem('mi_leaders_welcome_seen', 'true'); });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(APP);
  await page.locator('[data-tour="nav-hall"]').locator('visible=true').first().click();
  const timer = page.getByRole('timer');
  await expect(timer).toHaveText(/^1:1\d$/);
  // الخادم مشغول: الإجابة تُحفظ ويُقال ذلك، ولا رسالة خطأ
  await page.getByRole('radio', { name: 'خاطئة' }).click();
  await page.getByRole('radio', { name: /واثق/ }).click();
  const receipt = page.locator('.hall-receipt');
  await expect(receipt).toContainText('محفوظة على جهازك');
  // المعلقة تحت مفتاح صاحبها وحده (hall-pending.js)، لا المفتاح القديم المشترك
  await expect.poll(async () => await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('mi_leaders_hall_pending')))).toEqual([expect.stringMatching(/^mi_leaders_hall_pending:.+/)]);
  // يعود الخادم: التحديث التالي يعيد الإرسال بلا ضغطة من المشارك
  fail = false;
  await expect(receipt).toContainText('استُلمت إجابتك', { timeout: 15_000 });
  expect(sent.at(-1)).toMatchObject({ sentence_id: 'k1', verdict: 'false', confidence: 2 });
  await expect.poll(async () => await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('mi_leaders_hall_pending')))).toEqual([]);
});

test('المشارك: بطاقة «جلستك» في رحلته بموعدها ومكانها، وفي نافذتها تفتح القاعة، وملف التقويم يُنزَّل', async ({ page }) => {
  const srv = createMockServer();
  Object.assign(srv.s, { named: true, profileDone: true, assessed: true, approved: true });
  let open = false;
  const start = () => new Date(Date.now() + (open ? -10 : 26 * 60) * 60_000).toISOString();
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    const r = srv.reply(b);
    if (b.action === 'me') {
      r.journey.find((st) => st.key === 'training').items.push({ id: 'w1', code: 'T-DAYS', kind: 'workshop', title_ar: 'الأيام التدريبية', required: true, status: 'pending',
        activity: { type: 'workshop', done: false, count: 0, total: 1, verify: 'qr', sessions: [{ id: 's1', title: 'اليوم التدريبي الأول', mode: 'in_person', location: 'قاعة التدريب', starts_at: start(), ends_at: new Date(Date.parse(start()) + 4 * 3600_000).toISOString(), attended: false, open, can_join: false }] } });
    }
    await route.fulfill({ json: r });
  });
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_session', 't'.repeat(40)); localStorage.setItem('mi_leaders_welcome_seen', 'true'); });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(APP);
  const card = await openRow(page, 'meet');
  await expect(card).toContainText('جلستك القادمة');
  await expect(card).toContainText('اليوم التدريبي الأول');
  await expect(card).toContainText('قاعة التدريب');
  await expect(card.getByRole('button', { name: 'ادخل القاعة' })).toHaveCount(0);
  const dl = page.waitForEvent('download');
  await card.getByRole('button', { name: 'أضف إلى تقويمي' }).click();
  expect((await dl).suggestedFilename()).toMatch(/^milestone-impact-session_\d{4}-\d{2}-\d{2}\.ics$/);
  // في نافذة الجلسة: البطاقة أول ما يُرى، وزرها يفتح القاعة
  open = true;
  await page.reload();
  await expect(card).toContainText('جلستك الآن');
  await card.getByRole('button', { name: 'ادخل القاعة' }).click();
  await expect(page.getByRole('heading', { name: 'القاعة', exact: true })).toBeVisible();
});

test('الخبير: خمسون مشاركًا في قائمته بمن ينتظره أولًا، وبحث وتصفية وعرض مختصر، ونص الجملة في قائمة الاختيار', async ({ page }) => {
  const items = Array.from({ length: 50 }, (_, i) => ({ id: `p${i}`, name: `${NAMES[i % NAMES.length]} ${i}`, first: NAMES[i % NAMES.length], title: 'مدير مشروع', org: i % 2 ? 'وزارة التجربة' : 'هيئة المثال', status: 'enrolled', cohort: 'نوفمبر', advisor: true, role_ar: null, level: 'intermediate', level_ar: 'متوسط', approved: true, stage: 'التدريب', progress: 20, late: 0, continuous: 60, needs: i === 37 ? 5 : i === 41 ? 2 : 0 }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    const h = hall({ admin: true });
    h.sentences = [{ id: 'k1', sort: 1, question: 'why', text_ar: 'المشروع الذي سلّم مخرجاته في موعدها مشروع ناجح بالضرورة.' }];
    const replies = {
      'xp.dashboard': { success: true, features: { hall: true, katon: false, f360: true }, expert: { full_name: 'د. سارة الحربي', title: 'مستشارة', roles: ['advisor'] }, stats: { hours: 1, participants: 50, attended: 0, upcoming: 0, no_show: 0 }, rating: { count: 0, min: 5 }, requests: [], sessions: [], criteria: {}, advisor_cohorts: [{ id: 'c1', name: 'دفعة نوفمبر 2026' }] },
      'xp.participants': { success: true, items, cohorts: [] }, 'xp.reviews': { success: true, advisor: true, items: [] }, 'xp.peer-list': { success: true, advisor: true, cohorts: [], items: [], pending: 0 },
    };
    await route.fulfill({ json: replies[b.action] || (b.action.startsWith('xp.hall') ? h : { success: true, items: [] }) });
  });
  await page.addInitScript(() => localStorage.setItem('mi_leaders_expert_session', 'x'.repeat(40)));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${APP}x?view=people`);
  const mine = page.getByRole('region', { name: /كل المشاركين/ });
  const people = mine.locator('.xpp-person');
  // عرض مختصر، ومن ينتظر الخبير في أوله بالأكثر انتظارًا
  await expect(people).toHaveCount(12);
  await expect(people.nth(0)).toContainText('5 إجراءات بانتظارك');
  await expect(people.nth(1)).toContainText('إجراءان بانتظارك');
  await mine.getByRole('button', { name: /^بانتظارك/ }).click();
  await expect(people).toHaveCount(2);
  await mine.getByRole('button', { name: /^بانتظارك/ }).click();
  await mine.getByLabel('ابحث في مشاركيك').fill('هند');
  await expect(people).toHaveCount(5);
  await mine.getByLabel('ابحث في مشاركيك').fill('');
  await mine.getByRole('button', { name: 'اعرض الكل (50)' }).click();
  await expect(people).toHaveCount(50);
  // قائمة الجملة تحمل نصها، والقاعة في عرضها
  await page.getByTestId('xs-tab-sessions').click();
  await page.getByRole('button', { name: 'ادخل القاعة' }).click();
  await openRow(page, 'more'); await openRow(page, 'sentences');
  await expect(page.getByLabel('الجملة المعروضة').locator('option').first()).toContainText('المشروع الذي سلّم مخرجاته');
});

test('المشارك: دخول القاعة يُعاد وحده عند خطأ عابر من البوابة، ولا تظهر رسالة البوابة الإنجليزية', async ({ page }) => {
  const srv = createMockServer();
  Object.assign(srv.s, { named: true, profileDone: true, assessed: true, approved: true });
  let joins = 0, inside = false;
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    if (b.action === 'hall.join') {
      joins += 1;
      if (joins === 1) return route.fulfill({ status: 500, json: { message: 'Request failed due to an internal server error' } });
      inside = true;
    }
    if (b.action === 'hall.join' || b.action === 'hall.state') return route.fulfill({ json: { ...hall({ stage: 'enter' }), me: 'p7', inside } });
    return route.fulfill({ json: srv.reply(b) });
  });
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_session', 't'.repeat(40)); localStorage.setItem('mi_leaders_welcome_seen', 'true'); });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(APP);
  await page.locator('[data-tour="nav-hall"]').locator('visible=true').first().click();
  await page.getByRole('button', { name: 'ادخل القاعة' }).click();
  await expect(page.locator('.hall-me')).toContainText('أنت في القاعة');
  expect(joins).toBe(2);
  await expect(page.getByText('internal server error')).toHaveCount(0);
});

// سؤال دوري أُرسل قبل اكتمال الإغلاق ويرد بعده يحمل القاعة مفتوحة: يُهمل ولا يعيدها مفتوحة (التُقط في CI، 2026-11-11)
test('الخبير: سؤال دوري متزامن مع الإغلاق لا يعيد القاعة مفتوحة', async ({ page }) => {
  let closed = false;
  let inflight = 0;
  let staleServed = 0;
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    const replies = {
      'xp.dashboard': { success: true, features: { hall: true, katon: false, f360: true }, expert: { full_name: 'د. سارة الحربي', title: 'مستشارة', roles: ['advisor'] }, stats: { hours: 1, participants: 50, attended: 0, upcoming: 0, no_show: 0 }, rating: { count: 0, min: 5 }, requests: [], sessions: [], criteria: {}, advisor_cohorts: [{ id: 'c1', name: 'دفعة نوفمبر 2026' }] },
      'xp.participants': { success: true, items: [], cohorts: [] }, 'xp.reviews': { success: true, advisor: true, items: [] }, 'xp.peer-list': { success: true, advisor: true, cohorts: [], items: [], pending: 0 },
    };
    if (b.action === 'xp.hall-close') {
      closed = true;
      return route.fulfill({ json: { success: true, session: null, topics: [], workshops: [], attendance: { written: 31, eligible: 31, rounds: 3, workshop: 'اليوم التدريبي الأول', reason: null } } });
    }
    if (b.action === 'xp.hall') {
      // ما سُئل قبل الإغلاق يُجاب متأخرًا بحالته القديمة (مفتوحة)، وما بعده مغلقًا
      if (closed) return route.fulfill({ json: { success: true, session: null, topics: [], workshops: [] } });
      inflight += 1;
      await new Promise((r) => setTimeout(r, 1500));
      await route.fulfill({ json: hall({ admin: true }) });
      inflight -= 1;
      if (closed) staleServed += 1;
      return undefined;
    }
    return route.fulfill({ json: replies[b.action] || { success: true, items: [] } });
  });
  await page.addInitScript(() => localStorage.setItem('mi_leaders_expert_session', 'x'.repeat(40)));
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${APP}x/h/c1`);
  const region = page.getByRole('region', { name: 'القاعة الحية' });
  await expect(region).toContainText('اكشف الجواب', { timeout: 10_000 });
  // أغلق والسؤال الدوري التالي في الطريق
  await expect.poll(() => inflight, { timeout: 5000 }).toBeGreaterThan(0);
  await openRow(page, 'more');
  await region.getByRole('button', { name: 'أغلق القاعة' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'أغلق القاعة' }).click();
  await expect(region).toContainText('حضور 31 مشاركًا مكتوب');
  // من لحظة الإغلاق: هل عادت القاعة مفتوحة ولو لحظة؟ (السؤال التالي يصلحها بعد ثانيتين، فالفحص بالمراقبة لا بالانتظار)
  await page.evaluate(() => {
    window.__reopened = false;
    const el = document.querySelector('.hr');
    new MutationObserver(() => { if (el.textContent.includes('اكشف الجواب')) window.__reopened = true; }).observe(el, { childList: true, subtree: true, characterData: true });
  });
  // الرد القديم وصل بعد الإغلاق
  await expect.poll(() => staleServed, { timeout: 5000 }).toBeGreaterThan(0);
  await page.waitForTimeout(500);
  await expect.poll(async () => await page.evaluate(() => window.__reopened)).toBe(false);
  await expect(region).toContainText('حضور 31 مشاركًا مكتوب');
});

// أمان القاعة: خطوة تُعرض على خمسين لا تقع سهوًا، وشاشة العرض تملأ الشاشة ولا تحمل ما للخبير
test('الخبير: الكشف وتبديل الجملة والتقسيم أثناء الجولة بسؤال، والجملة تُعرض بزر، ولا نقرتين بخطوتين', async ({ page }) => {
  const sent = [];
  const h = hall({ admin: true });
  h.sentences = [1, 2, 3].map((n) => ({ id: `k${n}`, sort: n, question: 'why', text_ar: `الجملة رقم ${n}` }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    if (b.action === 'xp.hall-step') {
      sent.push(b);
      const s = h.session; s.version += 1;
      if (b.next || b.sentence_id) { const n = b.sentence_id ? h.sentences.findIndex((x) => x.id === b.sentence_id) : h.sentences.findIndex((x) => x.id === h.sentence.id) + 1; h.sentence = { ...h.sentences[n], tasks: {} }; h.revealed = false; s.stage = 'round'; }
      if (b.stage === 'reveal') { s.stage = 'reveal'; h.revealed = true; h.sentence.key = 'false'; }
    }
    const replies = {
      'xp.dashboard': { success: true, features: { hall: true, katon: false, f360: true }, expert: { full_name: 'د. سارة الحربي', title: 'مستشارة', roles: ['advisor'] }, stats: { hours: 1, participants: 50, attended: 0, upcoming: 0, no_show: 0 }, rating: { count: 0, min: 5 }, requests: [], sessions: [], criteria: {}, advisor_cohorts: [{ id: 'c1', name: 'دفعة نوفمبر 2026' }] },
      'xp.participants': { success: true, items: [], cohorts: [] }, 'xp.reviews': { success: true, advisor: true, items: [] }, 'xp.peer-list': { success: true, advisor: true, cohorts: [], items: [], pending: 0 },
    };
    await route.fulfill({ json: replies[b.action] || (b.action.startsWith('xp.hall') ? h : { success: true, items: [] }) });
  });
  await page.addInitScript(() => localStorage.setItem('mi_leaders_expert_session', 'x'.repeat(40)));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(`${APP}x/h/c1`);
  const region = page.getByRole('region', { name: 'القاعة الحية' });
  const ask = page.getByRole('alertdialog');
  const yes = (name) => ask.getByRole('button', { name }).click();
  // ما يراه المشاركون بجانب اللوحة على الحاسوب، بلا ما للخبير وحده
  const seen = region.getByRole('complementary', { name: 'ما يراه المشاركون' });
  await expect(seen.locator('[aria-label*="حكمه"]')).toHaveCount(0);

  // «يدوي» و«يختار» ينقلان القاعة كلها، فيُسأل عنهما أثناء الجولة
  await openRow(page, 'more');
  await region.getByRole('button', { name: 'غيّر التقسيم' }).click();
  await region.getByRole('radio', { name: /يدوي من الخبير/ }).check();
  await region.getByRole('button', { name: 'أوزّعهم بنفسي' }).click();
  await expect(ask).toContainText('الجولة جارية');
  await yes('تراجع');
  await region.getByRole('button', { name: 'تراجع' }).click();
  // لا «التالية» قبل الكشف، والكشف بسؤال ما دامت الإجابة مفتوحة، من الزر ومن المرحلة
  await expect(region.getByRole('button', { name: /الجملة التالية/ })).toHaveCount(0);
  await openRow(page, 'more'); await openRow(page, 'stages');
  await region.getByRole('button', { name: 'الكشف', exact: true }).click();
  await expect(ask).toContainText('أجاب 33 من 50');
  await yes('تراجع');
  // الأسهم في القائمة تختار ولا تعرض
  await openRow(page, 'more'); await openRow(page, 'sentences');
  await region.getByLabel('الجملة المعروضة').selectOption('k2');
  expect(sent).toHaveLength(0);
  await region.getByRole('button', { name: 'اعرض الجملة المختارة' }).click();
  await expect(ask).toContainText('لم يُكشف مفتاح الجملة المعروضة');
  await yes('اعرض الجملة المختارة');
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({ sentence_id: 'k2', stage: 'round' });
  const go = region.locator('.hr-go');
  await expect(go).not.toHaveAttribute('aria-disabled', 'true');
  await region.getByRole('button', { name: 'اكشف الجواب' }).click();
  await yes('اكشف الآن');
  await expect(seen).toContainText('الجواب: الجملة خاطئة');
  await expect(region.locator('.hr-big')).toContainText('الجملة خاطئة');
  // نقرتان متتابعتان: خطوة واحدة، والتركيز على الخطوة التالية
  const next = region.getByRole('button', { name: /الجملة التالية/ });
  await expect(next).toBeFocused();
  await expect(go).not.toHaveAttribute('aria-disabled', 'true');
  await next.click();
  await page.keyboard.press('Enter');
  await expect(region.getByRole('button', { name: 'اكشف الجواب' })).toBeVisible();
  await expect(ask).toHaveCount(0);
  await expect.poll(() => sent.filter((b) => b.next).length).toBe(1);
  // آخر جملة: لا زر يفشل، بل ختام القاعة بسؤاله
  await expect(go).not.toHaveAttribute('aria-disabled', 'true');
  await region.getByRole('button', { name: 'اكشف الجواب' }).click();
  await yes('اكشف الآن');
  await expect(region).toContainText('هذه آخر جملة في الموضوع');
  await expect(next).toHaveCount(0);
  await expect(go).not.toHaveAttribute('aria-disabled', 'true');
  await region.getByRole('button', { name: 'اختم القاعة' }).click();
  await expect(ask).toContainText('تُغلق القاعة عند كل المشاركين');
  await yes('تراجع');
});

test('شاشة العرض: تملأ الشاشة، وزرها يختفي بعد سكون، والاسم الأول وحده يظهر عليها', async ({ page }) => {
  await page.route(/functions\/v1\/leaders-api/, (route) => route.fulfill({ json: hall({ admin: true }) }));
  await page.addInitScript(() => localStorage.setItem('mi_leaders_expert_session', 'x'.repeat(40)));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(`${APP}x/s/c1`);
  const full = page.getByRole('button', { name: 'ملء الشاشة' });
  await full.click();
  await expect.poll(async () => await page.evaluate(() => { const b = document.fullscreenElement && document.querySelector('svg.hv')?.getBoundingClientRect(); return b ? b.width / innerWidth : 0; })).toBeGreaterThan(0.95);
  await expect(full).toHaveCount(0);
  await page.locator('svg.hv g[role="img"]').first().focus();
  await expect(page.locator('.hv-tip')).toContainText('سارة');
  await expect(page.locator('.hv-tip')).not.toContainText('سارة 0');
  await page.evaluate(() => document.exitFullscreen());
  await expect(full).toBeVisible();
  await expect(page.locator('.hd')).toHaveClass(/is-still/, { timeout: 8000 });
});

test('الخبير: القاعة لا تُفتح بلا موضوع، ومن لا يملك إدارتها يرى حالها بلا أزرار', async ({ page }) => {
  let can = true, open = false;
  const sent = [];
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    if (b.action === 'xp.hall-open') { sent.push(b); open = true; }
    const none = { success: true, session: null, topics: [{ id: 't1', title_ar: 'الأثر قبل المخرجات', status: 'published' }, { id: 't2', title_ar: 'أصحاب المصلحة', status: 'published' }], workshops: [] };
    const replies = {
      'xp.dashboard': { success: true, features: { hall: true, katon: false, f360: true }, expert: { full_name: 'د. سارة الحربي', title: 'مستشارة', roles: ['advisor'] }, stats: { hours: 1, participants: 50, attended: 0, upcoming: 0, no_show: 0 }, rating: { count: 0, min: 5 }, requests: [], sessions: [], criteria: {}, advisor_cohorts: [{ id: 'c1', name: 'دفعة نوفمبر 2026' }] },
      'xp.participants': { success: true, items: [], cohorts: [] }, 'xp.reviews': { success: true, advisor: true, items: [] }, 'xp.peer-list': { success: true, advisor: true, cohorts: [], items: [], pending: 0 },
    };
    await route.fulfill({ json: replies[b.action] || (b.action.startsWith('xp.hall') ? { ...(open ? hall({ admin: true, stage: 'enter' }) : none), can_control: can } : { success: true, items: [] }) });
  });
  await page.addInitScript(() => localStorage.setItem('mi_leaders_expert_session', 'x'.repeat(40)));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${APP}x?view=sessions`);
  await page.getByRole('button', { name: 'افتح القاعة' }).click();
  const region = page.getByRole('region', { name: 'القاعة الحية' });
  await region.getByRole('button', { name: 'افتح القاعة' }).click();
  await expect(region.getByRole('alert')).toContainText('اختر موضوع الجلسة أولًا');
  await expect(region.getByLabel('موضوع الجلسة')).toBeFocused();
  expect(sent).toHaveLength(0);
  await region.getByLabel('موضوع الجلسة').selectOption('t2');
  await region.getByRole('button', { name: 'افتح القاعة' }).click();
  await expect.poll(() => sent.map((b) => b.topic_id)).toEqual(['t2']);
  await expect(region.getByRole('button', { name: 'ابدأ التدريب' })).toBeVisible();
  // الرابط المباشر يفتح الغرفة، ومن لا يملك إدارتها يرى حالها وحده، والرجوع إلى «الجلسات والحضور»
  can = false;
  await page.reload();
  await expect(region).toContainText('إدارة القاعة لهذه الدفعة عند إدارة البرنامج');
  await expect(region.locator('.hr-bar')).toHaveCount(0);
  await openRow(page, 'more');
  await expect(region.getByRole('button', { name: 'أغلق القاعة' })).toHaveCount(0);
  await region.getByRole('button', { name: /الجلسات والحضور/ }).click();
  await expect(page.getByRole('button', { name: 'تابع القاعة' })).toBeVisible();
});

test('المشارك: من أجاب عن الجملة قبل الجلسة يؤكّد إجابته بنقرة فتُحسب', async ({ page }) => {
  const srv = createMockServer();
  Object.assign(srv.s, { named: true, profileDone: true, assessed: true, approved: true });
  const sent = [];
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    if (b.action === 'katon.answer') { sent.push(b); return route.fulfill({ json: { success: true } }); }
    if (b.action !== 'hall.state') return route.fulfill({ json: srv.reply(b) });
    const h = hall();
    Object.assign(h.people[7], sent.length ? { answered: true, choice: 'false', confidence: 2 } : { answered: false, before: { verdict: 'false', confidence: 2, stances: [], note: '' } });
    h.session.version += sent.length;
    return route.fulfill({ json: { ...h, me: 'p7', inside: true } });
  });
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_session', 't'.repeat(40)); localStorage.setItem('mi_leaders_welcome_seen', 'true'); });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(APP);
  await page.locator('[data-tour="nav-hall"]').locator('visible=true').first().click();
  await expect(page.locator('.hall-again')).toContainText('أجبت عن هذه الجملة قبل الجلسة');
  await expect(page.locator('.hall-receipt')).not.toContainText('استُلمت إجابتك');
  await page.getByRole('button', { name: 'أكّد إجابتي' }).click();
  await expect(page.locator('.hall-receipt')).toContainText('استُلمت إجابتك');
  await expect(page.locator('.hall-again')).toHaveText('✓ حُسبت إجابتك في هذه الجولة.');
  await expect(page.getByRole('button', { name: 'أكّد إجابتي' })).toHaveCount(0);
  await expect.poll(() => sent.map((b) => [b.verdict, b.confidence])).toEqual([['false', 2]]);
});
