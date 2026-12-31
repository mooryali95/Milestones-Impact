// رحلة السبرنتات على الشاشة: خمس لحظات في ثلاثة أعداد (3 و4 و5)، برحلة يبنيها المحرك الحقيقي من المحتوى المحفوظ (sprint-scene.js).
// الأرقام والأسماء كلها من البرنامج، فالاختبار يقرأ المتوقع من الرحلة نفسها لا من نص مكتوب هنا.
import { expect, test } from '@playwright/test';
import { createMockServer } from '../shared/video/mock-server.js';
import { moments, program, scene, TRACKS } from './support/sprint-scene.js';
import { applyWindow } from '../leaders-app/src/sprint-view.js';
import { NEXT_WAIT_AR } from '../supabase/functions/leaders-api/sprint-veil.js';
import { subscribeLinks } from '../supabase/functions/leaders-api/calendar-feed.js';
import { openRow } from './doc-rows.js';
import { openFileBtn, openRow as openXpRow } from './support/xp-rows.js';

const AXE = require.resolve('axe-core/axe.min.js');
const URL = 'http://localhost:4304/';
const def = program();
const M = Object.fromEntries(Object.values(TRACKS).map((t) => [t, moments(t, def)]));
const sprintsOf = (sc) => sc.journey.filter((s) => s.sprint);

test.use({ serviceWorkers: 'block', timezoneId: 'Asia/Riyadh', contextOptions: { reducedMotion: 'reduce' } });

async function open(page, sc, { approved = true, width = 390, dark = false, time = null, me = {} } = {}) {
  await page.setViewportSize({ width, height: width < 500 ? 844 : 900 });
  await page.clock.setFixedTime(sc.now);
  const srv = createMockServer();
  Object.assign(srv.s, { named: true, profileDone: true, assessed: true, approved });
  const calls = [];
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const body = JSON.parse(route.request().postData() || '{}');
    calls.push(body);
    const rep = srv.reply(body);
    if (body.action === 'sprint.time' && time) return route.fulfill({ json: { success: true, time } });
    await route.fulfill({ json: body.action === 'me' ? { ...rep, journey: sc.journey, progress: sc.progress, milestones: [], advisor: { full_name: 'عمر الزهراني' }, ...me } : rep });
  });
  await page.addInitScript(() => {
    localStorage.setItem('mi_leaders_session', 'tok-sprints-00000000000000');
    localStorage.setItem('mi_leaders_welcome_seen', 'true');
    localStorage.setItem('mi_leaders_next_seen', 'true');
  });
  await page.goto(URL);
  await expect(page.locator('.spr-hero')).toBeVisible();
  if (dark) await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  return { calls };
}
const noOverflow = async (page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

for (const [name, track] of Object.entries(TRACKS)) {
  test(`${track} (${name}): اللحظات الخمس على الهاتف`, async ({ page }) => {
    test.setTimeout(90000);
    const of = sprintsOf(M[track].first).length;
    const hero = page.locator('.spr-hero');
    const map = page.getByTestId('sprint-map');

    // قبل الاعتماد: لا رقم ولا عدد في أي مكان، والعدد يتحدد بعد الاعتماد
    await open(page, M[track].before, { approved: false });
    await expect(hero).toContainText('يتحدد العدد بعد اعتماد مسارك');
    await expect(page.getByTestId('sprint-no')).toHaveCount(0);
    await expect(page.locator('#main, main').first()).not.toContainText(/سبرنت \d/);
    await expect(map.locator('button')).toHaveCount(0);
    await noOverflow(page);

    // أول أسبوع
    await page.unrouteAll();
    await open(page, M[track].first);
    await expect(page.getByTestId('sprint-no')).toHaveText(`سبرنت 1 من ${of}`);
    await expect(hero.getByRole('heading', { level: 1 })).toHaveText('الجدوى');
    await expect(page.getByTestId('sprint-week')).toContainText('هذا الأسبوع، حتى');
    await expect(page.getByTestId('sprint-next')).toContainText('اقرأ');
    await expect(map.locator('[aria-current="step"]')).toHaveCount(1);
    for (const s of sprintsOf(M[track].first)) await expect(map.locator(`[data-node="${s.key}"]`)).toContainText(s.title_ar);
    await expect(page.locator('.next-bar .btn:not(.ghost)')).toHaveText('ابدأ القراءة');
    await noOverflow(page);

    // سبرنتان مفتوحان: الأقدم يقود، والثاني مذكور مفتوحًا بلا لوم
    await page.unrouteAll();
    await open(page, M[track].two);
    await expect(page.getByTestId('sprint-no')).toHaveText(`سبرنت 1 من ${of}`);
    await expect(page.getByTestId('sprint-also')).toContainText('ومفتوح لك أيضًا: سبرنت 2');
    await expect(page.getByTestId('sprint-week')).not.toContainText(/متأخر|تأخر/);
    await noOverflow(page);

    // سبرنت اكتمل: ما أنجزه وما يُفتح بعده
    await page.unrouteAll();
    await open(page, M[track].done);
    await expect(page.getByTestId('sprint-moment')).toContainText('أتممت «الجدوى»');
    await expect(page.getByTestId('sprint-moment')).toContainText('سبرنت 2');
    await noOverflow(page);

    // يوم الختام
    await page.unrouteAll();
    await open(page, M[track].closing);
    await page.getByRole('button', { name: 'عد إلى رحلتي' }).click();
    await expect(hero.getByRole('heading', { level: 1 })).toHaveText('يوم الختام');
    // نافذة التطبيق عقدة بلا سبرنت: تُعد وحدها، ولمن له نافذة فقط
    await expect(map.locator('li[data-state="done"]:not([data-node="apply"])')).toHaveCount(of + 1);
    await expect(map.locator('li[data-node="apply"][data-state="done"]')).toHaveCount(applyWindow(M[track].first.journey) ? 1 : 0);
    await noOverflow(page);
  });
}

test('زر القراءة يفتح باب هذا السبرنت لا آخر ما فُتح، والتالي منه، وزمنه مكتوب', async ({ page }) => {
  const sc = M[TRACKS.four].first;
  const lead = sprintsOf(sc)[0];
  const mine = lead.items.filter((i) => i.activity?.type === 'reading').flatMap((i) => i.activity.chapters);
  const { calls } = await open(page, sc, { time: { read: Object.fromEntries(mine.map((c) => [c.id, 6])), write: {} } });
  await expect(page.getByTestId('sprint-time')).toContainText('بقي لك في «الجدوى»: القراءة نحو');
  await noOverflow(page);
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/week.png` });
  // الكتاب كله: باب قبل أبواب السبرنت، وأبوابه، وباب بعدها. وآخر ما فُتح هو الأول
  const toc = [{ id: 'x0', title: 'قبلها' }, ...mine, { id: 'x9', title: 'بعدها' }].map((c) => ({ id: c.id, title: c.title, dimension: 'milestone', chapter_key: String(c.id), done: null, complete: false }));
  await page.evaluate(() => localStorage.setItem('mi_leaders_last_read', JSON.stringify({ id: 'x0', title: 'قبلها' })));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    if (b.action === 'handbook.toc') return route.fulfill({ json: { success: true, name: 'سارة', code: 'M2I2L2', chapters: toc, points: { total: 0, rank: { title: 'مستكشف', next: null } }, models: { total: 0, submitted: 0 } } });
    if (b.action === 'handbook.chapter') return route.fulfill({ json: { success: true, chapter: { id: b.id, title: toc.find((c) => c.id === b.id).title, dimension: 'milestone', body_md: 'نص الباب.' }, quiz: [], reading: null } });
    return route.fallback();
  });
  await page.locator('.next-bar .btn:not(.ghost)').click();
  const opened = () => calls.filter((c) => c.action === 'handbook.chapter').map((c) => c.id);
  await expect.poll(opened).toEqual([mine[0].id]);
  await expect(page.getByTestId('sprint-next-chapter')).toHaveText('التالي في «الجدوى»');
  await page.getByTestId('sprint-next-chapter').click();
  await expect.poll(opened).toEqual([mine[0].id, mine[1].id]);
  // إلى الأمام ولو لم يُكمل اختبار ما قبله
  await page.getByTestId('sprint-next-chapter').click();
  await expect.poll(opened).toEqual([mine[0].id, mine[1].id, mine[2].id]);
});

test('يوم الختام: موعد ومكان وزر واحد، ثم القاعة بعد التسجيل، والبطاقات القديمة مطوية', async ({ page }) => {
  const sc = M[TRACKS.four].closing;
  const box = page.getByTestId('sprint-closing');
  for (const width of [390, 1280]) {
    await page.unrouteAll();
    await open(page, sc, { width });
    if (width === 390) await page.getByRole('button', { name: 'عد إلى رحلتي' }).click();
    await expect(box).toContainText('الرياض');
    await expect(box.getByRole('button', { name: 'سجّل حضوري' })).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'سجّل حضوري' }).filter({ visible: true })).toHaveCount(1);
    await expect(box.getByRole('button', { name: 'ادخل القاعة' })).toHaveCount(0);
    await expect(box.getByTestId('sprint-after')).toContainText('بعدها: الدعم والتمكين');
    await expect(page.locator('.j-next')).toHaveCount(0);
    await expect(page.locator('[data-fold="closing"]')).not.toHaveAttribute('open', '');
    await noOverflow(page);
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/closing-${width}.png` });
  }
  await openRow(page, 'stages');
  // القسم المطوي يُفتح من الخريطة أيضًا، فلا تقود عقدة إلى مكان مخفي
  await page.getByTestId('sprint-map').locator('button', { hasText: 'يوم الختام' }).click();
  await expect(page.locator('[data-fold="closing"]')).toHaveAttribute('open', '');
  const inside = M[TRACKS.four].inside;
  expect(inside.journey.find((s) => s.key.endsWith('-end')).status).toBe('done');
  await page.unrouteAll();
  await open(page, inside, { me: { coach_step: { text: 'أعرض النتائج على مديري', at: '2027-03-10T10:00:00Z', with: 'د. منى' } } });
  await expect(page.locator('.spr-hero').getByRole('heading', { level: 1 })).toHaveText('يوم الختام');
  await expect(page.getByTestId('next-bar')).toHaveCount(0);
  await expect(page.locator('.j-next')).toHaveCount(0);
  await expect(page.getByTestId('coach-step')).toContainText('اتفقت مع د. منى على: أعرض النتائج على مديري');
  await expect(box.getByTestId('closing-attended')).toHaveText('سُجّل حضورك.');
  await expect(box.getByRole('button', { name: 'سجّل حضوري' })).toHaveCount(0);
  // اليوم ما زال جاريًا: لا يُطلب رأيه قبل أن ينتهي، ثم يُطلب بعد انتهائه في المكان نفسه
  await expect(box.getByRole('button', { name: 'رأيك في أيام التدريب' })).toHaveCount(0);
  await page.unrouteAll();
  await open(page, M[TRACKS.four].ended);
  await expect(box.getByTestId('closing-attended')).toHaveText('سُجّل حضورك.');
  await box.getByRole('button', { name: 'رأيك في أيام التدريب' }).click();
  await expect(page.locator('[data-fold="closing"]')).toHaveAttribute('open', '');
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/closing-in.png` });
});

test('الخطوات تُفتح بلوحة المفاتيح، والخريطة تعرض السبرنت المقفل بموعده ثم تعيد', async ({ page }) => {
  const sc = M[TRACKS.four].first;
  await open(page, sc, { width: 1280 });
  const row = page.locator('.spr-rows > li[data-step="apply"] > button');
  await row.focus();
  await page.keyboard.press('Enter');
  await expect(row).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('.spr-rows > li[data-step="apply"] .item').first()).toContainText('بطاقة المبادرة');
  await page.keyboard.press('Space');
  await expect(row).toHaveAttribute('aria-expanded', 'false');
  await openRow(page, 'stages');
  const second = sprintsOf(sc)[1];
  const node = page.getByTestId('sprint-map').locator(`[data-node="${second.key}"] button`);
  await node.focus();
  await page.keyboard.press('Enter');
  await expect(node).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('sprint-opens')).toHaveText('يُفتح يوم الأحد 17 يناير.');
  await page.getByRole('button', { name: 'عد إلى «الجدوى»' }).click();
  await expect(page.locator('#spr-steps-h')).toContainText('خطواتك في «الجدوى»');
});

test('السبرنت الثاني المفتوح يُعرض من سطره، والخطوة التالية تبقى من الأول', async ({ page }) => {
  await open(page, M[TRACKS.four].two);
  await page.getByTestId('sprint-also').getByRole('button').click();
  await expect(page.locator('#spr-steps-h')).toContainText('«البناء»');
  await expect(page.getByTestId('sprint-no')).toHaveText('سبرنت 1 من 4');
  await expect(page.locator('.next-bar .btn:not(.ghost)')).toContainText('بطاقة المبادرة');
});

test('لحظة الإتمام تُغلق مرة ولا تعود', async ({ page }) => {
  await open(page, M[TRACKS.four].done);
  await page.getByRole('button', { name: 'عد إلى رحلتي' }).click();
  await expect(page.getByTestId('sprint-moment')).toHaveCount(0);
  // الثاني يُفتح بموعده لا بإتمام الأول: يبقى في الأول، ويرى ما بعده وموعده
  await expect(page.getByTestId('sprint-no')).toHaveText('سبرنت 1 من 4');
  await expect(page.getByTestId('sprint-week')).toContainText('سلّمت ما عليك');
  await expect(page.getByTestId('sprint-after')).toContainText(/سبرنت 2، البناء، .*17 يناير/);
  await page.reload();
  await expect(page.getByTestId('sprint-no')).toBeVisible();
  await expect(page.getByTestId('sprint-moment')).toHaveCount(0);
});

test('زيارة المبادرة ثم العودة: الرأس والخطوات كما كانا (أنماط الصفحتين لا تختلط)', async ({ page }) => {
  await open(page, M[TRACKS.four].first);
  const bar = page.locator('.spr-bar');
  const before = await bar.boundingBox();
  const nav = (name) => page.locator('[data-tour^="nav-"]').filter({ visible: true, hasText: name }).first().click();
  await nav('مبادرتي');
  await expect(page.locator('.spr-hero')).toHaveCount(0);
  await page.waitForLoadState('networkidle');
  await nav('رحلتي');
  await expect(bar).toBeVisible();
  expect(await bar.boundingBox()).toEqual(before);
});

test('الوحدة كما يسميها البرنامج: «دورة»، ولا تظهر «سبرنت»', async ({ page }) => {
  await open(page, moments(TRACKS.four, program({ unit: 'دورة' })).two);
  await expect(page.getByTestId('sprint-no')).toHaveText('دورة 1 من 4');
  await expect(page.getByTestId('sprint-also')).toContainText('دورة 2');
  await expect(page.locator('body')).not.toContainText('سبرنت');
});

for (const dark of [false, true]) for (const width of [390, 1280]) {
  test(`سهولة الوصول: ${width}${dark ? ' داكن' : ''}`, async ({ page }) => {
    test.setTimeout(60000);
    for (const m of ['before', 'first', 'two', 'done', 'closing']) {
      await page.unrouteAll();
      await open(page, M[TRACKS.five][m], { width, dark, approved: m !== 'before' });
      await page.addScriptTag({ path: AXE });
      const bad = await page.evaluate(async () => (await window.axe.run(document.querySelector('.spr-page'), { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] })).violations.map((v) => `${v.id}: ${v.nodes.map((n) => `${n.target.join(' ')} ${n.any?.[0]?.message || ''}`).join(' | ')}`));
      expect(bad, m).toEqual([]);
    }
  });
}

test('نافذة التطبيق: من أنهى سبرنتاته قبل الختام يرى موضعه وفعليه، والخريطة تقف عندها', async ({ page }) => {
  const t = TRACKS.three, w = applyWindow(M[t].first.journey);
  const sc = scene({ track: t, today: `${w.from}T07:00:00Z`, def, done: (r, n) => ['profile', 'assessment', 'approval'].includes(r.stage_key) || n > 0 });
  for (const width of [390, 1280]) {
    await page.unrouteAll();
    await open(page, sc, { width });
    const back = page.getByRole('button', { name: 'عد إلى رحلتي' });
    // لحظة الإتمام تظهر مرة، ثم لا تعود في الزيارة الثانية بالمتصفح نفسه
    if (width === 390) await back.click();
    await expect(back).toHaveCount(0);
    const box = page.getByTestId('sprint-apply');
    await expect(box).toBeVisible();
    await expect(page.getByTestId('sprint-week')).toContainText('نافذة التطبيق، حتى');
    await expect(page.getByTestId('sprint-waiting').getByRole('button', { name: 'افتح خطتك' })).toBeVisible();
    const map = page.getByTestId('sprint-map');
    await expect(map.locator('[aria-current="step"]')).toHaveCount(1);
    await expect(map.locator('[data-node="apply"]')).toContainText('نافذة التطبيق');
    await expect(map.locator('[data-node="apply"] button')).toHaveCount(0);
    await noOverflow(page);
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/apply-${width}.png`, fullPage: true });
  }
});

async function expertFile(page, { review = null, width = 1200, unread = false } = {}) {
  const calls = [];
  const sc = M[TRACKS.five].two;
  await page.clock.setFixedTime(sc.now);
  const person = { id: 'p1', full_name: 'سارة الأحمد', job_title: 'مديرة مشاريع', organization_name: 'جهة الاختبار', status: 'enrolled' };
  const answers = {
    'xp.dashboard': { success: true, features: {}, expert: { full_name: 'د. سارة الحربي', title: 'مستشارة', roles: ['advisor'] }, stats: { hours: 0, participants: 1, attended: 0, upcoming: 0, no_show: 0 }, rating: { count: 0, min: 5 }, requests: [], sessions: [], criteria: {}, advisor_cohorts: [{ id: 'c1', name: 'دفعة يناير' }] },
    'xp.participants': { success: true, items: [{ id: 'p1', name: person.full_name, first: 'سارة', title: person.job_title, org: person.organization_name, status: 'enrolled', cohort: 'دفعة يناير', advisor: true, role_ar: null, level: null, approved: true, stage: 'الجدوى', progress: sc.progress, late: 0, needs: 0 }], cohorts: [] },
    'xp.participant': { success: true, scope: 'advisor', participant: person, profile: { approved: true, dimensions: [] }, journey: sc.journey, progress: sc.progress, milestones: [], milestone_summary: { done: 0, total: 0, late: 0 },
      continuous: { index: null, components: [] }, program: { id: 'pr1' }, assessments: [], models: [], book: [], sessions: [], expert_requests: [], peer: { requests: [], pending_answers: [], given: [] }, needs: [], cohort: { id: 'c1', name: 'دفعة يناير' }, observations: [] },
  };
  if (review) answers['xp.participant'].sprint_review = review;
  // كما يرسلها الخادم قبل قراءة دليله (sprint-veil.js): بلا عدد ولا ما لم يُفتح
  if (unread) Object.assign(answers['xp.participant'], { ...(unread === 'wait' ? { stage_now: { stage: NEXT_WAIT_AR, stages: [NEXT_WAIT_AR], together: false, tracks: [], label: `المرحلة الحالية: ${NEXT_WAIT_AR}` } } : {}), profile: null, level_hidden: true, journey_cut: true, needs: [{ key: 'proof', n: 1, text: 'اقرأ دليل مستواه أولًا' }],
    journey: sc.journey.filter((s) => !(s.sprint && s.status === 'locked')).map((s) => ({ ...s, lock_reason: null, ...(s.sprint ? { sprint: { ...s.sprint, of: null } } : {}) })) });
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    if (b.action === 'xp.sprint-review') Object.assign(answers['xp.participant'].sprint_review, { count: 5 + (b.choice === 'more' ? 1 : 0), more: null, reviewed: { at: sc.now.toISOString(), choice: b.choice } });
    await route.fulfill({ json: b.action === 'xp.sprint-review' ? { success: true, choice: b.choice, count: 6 } : answers[b.action] || { success: true, items: [] } });
  });
  await page.addInitScript(() => localStorage.setItem('mi_leaders_expert_session', 'x'.repeat(40)));
  await page.setViewportSize({ width, height: 1000 });
  await page.goto(`${URL}x`);
  await page.getByTestId('xs-tab-people').click();
  await openFileBtn(page, person.full_name).click();
  return calls;
}
test('ملف المشارك عند مستشاره: الموضع بالرقم الذي يراه المشارك، ورقم كل سبرنت بدأه بجانب اسمه', async ({ page }) => {
  await expertFile(page);
  await expect(page.getByTestId('xf-sprint')).toHaveText('سبرنت 1 من 5، الجدوى');
  await expect(page.locator('.xf-journey').first()).toContainText('البناء سبرنت 2');
  await expect(page.getByTestId('sprint-review')).toHaveCount(0);
});

for (const width of [390, 1200]) {
  test(`قبل قراءة دليل المستوى (${width}): رقم سبرنته بلا عدد، وسطر يقول متى تظهر البقية، والمطلوب يفتح الدليل`, async ({ page }) => {
    await expertFile(page, { unread: true, width });
    const cut = page.getByTestId('xf-journey-cut');
    if (width < 620) await openXpRow(page, 'journey');
    await expect(cut).toHaveText('تظهر بقية رحلته بعد قراءة دليله.');
    await expect(page.getByTestId('xf-sprint')).toHaveText('سبرنت 1، الجدوى');
    await expect(page.locator('main, .xf').first()).not.toContainText(/من null|من 5/);
    await expect(page.getByTestId('sprint-review')).toHaveCount(0);
    await noOverflow(page);
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/unread-${width}.png`, fullPage: true });
    await page.locator('.xf-needs').getByRole('button', { name: 'اقرأ دليل مستواه أولًا' }).click();
    await expect(page).toHaveURL(/\/l\/p1/);
  });
}

test('أنهى ما فُتح له ولم يُقرأ دليله: موضعه «انتظار ما يُفتح له» على الهاتف والحاسوب، لا المرحلة التي تلي', async ({ page }) => {
  await expertFile(page, { unread: 'wait', width: 390 });
  await expect(page.getByTestId('xf-at')).toContainText('في انتظار ما يُفتح له، أنجز');
  await page.setViewportSize({ width: 1200, height: 1000 });
  await expect(page.locator('.xf')).toContainText('المرحلة الحالية: انتظار ما يُفتح له');
  await expect(page.getByTestId('xf-sprint')).toHaveCount(0);
});

for (const width of [390, 1200]) {
  test(`مراجعة المستشار للعدد (${width}): ثلاثة خيارات، والمنع بسببه قبل الضغط، والزيادة بسبب مكتوب مرة واحدة`, async ({ page }) => {
    const review = { unit: 'سبرنت', count: 5, base: 5, more: { title: 'التوسع', ask: 'كيف تكبر؟', no: '' }, less: { title: 'الأثر', ask: '', no: 'بدأ هذا السبرنت' }, reviewed: null };
    const calls = await expertFile(page, { review, width });
    const box = page.getByTestId('sprint-review');
    await expect(box).toContainText('هل تكفيه رحلة من 5 سبرنتات؟');
    await expect(box.getByRole('button', { name: 'أنقص «الأثر»' })).toBeDisabled();
    await expect(box).toContainText('بدأ هذا السبرنت.');
    if (process.env.SHOTS_DIR) await box.screenshot({ path: `${process.env.SHOTS_DIR}/review-${width}.png` });
    await box.getByRole('button', { name: 'زد «التوسع»' }).click();
    await box.getByRole('button', { name: 'أضفه إلى رحلته' }).click();
    await expect(box.getByRole('alert')).toContainText('اكتب السبب');
    expect(calls.some((c) => c.action === 'xp.sprint-review')).toBe(false);
    await box.getByLabel('السبب').fill('مبادرته أوسع من مستواه');
    await noOverflow(page);
    await box.getByRole('button', { name: 'أضفه إلى رحلته' }).click();
    await expect(box).toContainText('رحلته من 6 سبرنتات');
    await expect(box).toContainText('زدت واحدًا');
    expect(calls.filter((c) => c.action === 'xp.sprint-review')).toEqual([expect.objectContaining({ participant_id: 'p1', choice: 'more', count: 5, note: 'مبادرته أوسع من مستواه' })]);
  });
}

test('الخطوة المتفق عليها في «هذا الأسبوع»: نصها ومع من ومن يراها', async ({ page }) => {
  const sc = M[TRACKS.five].two;
  await open(page, sc, { me: { coach_step: { text: 'أعرض خطة القياس على مديري قبل الخميس', at: '2027-01-10T10:00:00Z', with: 'د. منى القحطاني' } } });
  const step = page.getByTestId('coach-step');
  await expect(step).toContainText('اتفقت مع د. منى القحطاني على: أعرض خطة القياس على مديري قبل الخميس');
  await expect(step).toContainText('تبدأ جلستك القادمة بسؤال: هل تمت؟');
  await expect(step).toContainText('ولا تراها جهتك');
  await noOverflow(page);
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/agreed.png`, fullPage: true });
});

test('رحلة بلا سبرنتات كما كانت: الحلقة وبطاقات المراحل، ولا شيء من هذه الشاشة', async ({ page }) => {
  const srv = createMockServer();
  Object.assign(srv.s, { named: true, profileDone: true, assessed: true, approved: true });
  await page.route(/functions\/v1\/leaders-api/, async (route) => route.fulfill({ json: srv.reply(JSON.parse(route.request().postData() || '{}')) }));
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_session', 'tok-sprints-00000000000000'); localStorage.setItem('mi_leaders_welcome_seen', 'true'); });
  await page.goto(URL);
  await openRow(page, 'summary');
  await expect(page.getByTestId('summary-card').locator('.ring')).toBeVisible();
  await expect(page.locator('.spr-hero, .spr-week, .spr-map, .spr-page')).toHaveCount(0);
});

const CAL = 'https://p.supabase.co/functions/v1/leaders-hooks/calendar/p.x.ics';
const calView = (o = {}) => ({ success: true, ready: true, active: true, can_open: true, last_read_at: null, url: CAL, links: subscribeLinks(CAL), ...o });
/** ردود الفعلين الجديدين فوق محاكاة open @param {any} page @param {Record<string, (b: any) => any>} on */
async function answers(page, on) {
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    return on[b.action] ? route.fulfill({ json: on[b.action](b) }) : route.fallback();
  });
}

test('سؤالان بعد السبرنت: نقرتان تُحفظان، والتأجيل يطويهما، ولا يظهران لمن أجاب ولا قبل التسليم', async ({ page }) => {
  const saved = [];
  let given = { useful: null, hours: null };
  await open(page, M.M3I3L3.done);
  await answers(page, { 'sprint.pulse': () => ({ success: true, ready: true, answers: given }), 'sprint.pulse-save': (b) => { saved.push(b); return { success: true }; } });
  await page.reload();
  const card = page.getByTestId('sprint-pulse');
  // لحظة الإتمام وحدها أولًا، ثم السؤالان بعد أن يغلقها: لا يُفتحان معًا
  await expect(page.getByTestId('sprint-moment')).toBeVisible();
  await expect(card).toHaveCount(0);
  await page.getByRole('button', { name: 'عد إلى رحلتي' }).click();
  await expect(card).toContainText('سؤالان عن «الجدوى»');
  await expect(card).toContainText('لا يؤثران في تقييمك');
  await card.getByRole('group', { name: 'هل ستستعمل ما عملته فيه؟' }).getByRole('button', { name: 'نعم' }).click();
  await card.getByRole('group', { name: 'كم أخذ من وقتك؟' }).getByRole('button', { name: 'من 2 إلى 4 ساعات' }).click();
  await expect(card).toContainText('وصلنا رأيك');
  await expect(card.getByRole('button', { name: 'نعم' })).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => saved.map((b) => [b.useful ?? null, b.hours ?? null])).toEqual([[1, null], [null, 2]]);
  await noOverflow(page);
  if (process.env.SHOTS_DIR) await card.screenshot({ path: `${process.env.SHOTS_DIR}/pulse.png` });
  given = { useful: 1, hours: 2 };
  await page.reload();
  await expect(page.locator('.spr-more')).toBeVisible();
  await expect(card).toHaveCount(0);
  given = { useful: null, hours: null };
  await page.reload();
  await card.getByRole('button', { name: 'تخطَّ السؤالين' }).click();
  await expect(card).toHaveCount(0);
  await expect(page.locator('#spr-steps-h')).toBeFocused();
  await page.reload();
  await expect(page.locator('.spr-more')).toBeVisible();
  await expect(card).toHaveCount(0);
});

test('قبل تسليم أول سبرنت لا يُسأل ولا يُطلب شيء', async ({ page }) => {
  const { calls } = await open(page, M.M3I3L3.first);
  await expect(page.getByTestId('sprint-week')).toBeVisible();
  await expect(page.getByTestId('sprint-pulse')).toHaveCount(0);
  await expect.poll(() => calls.filter((c) => c.action === 'sprint.pulse').length).toBe(0);
});

test('تقويم رحلتي: لا يُقرأ قبل فتحه، ويُنشأ ويوقف بتأكيد، وعلى الهاتف بلا تجاوز', async ({ page }) => {
  const ops = [];
  let now = calView({ active: false, url: null, links: null });
  const asked = [];
  await open(page, M.M3I3L3.first);
  await answers(page, {
    'me.calendar-link': (b) => { asked.push(b); return now; },
    'me.calendar-link-set': (b) => { ops.push(b.op); now = b.op === 'off' ? calView({ active: false, url: null, links: null }) : calView(); return now; },
  });
  await page.reload();
  await openRow(page, 'stages');
  const card = page.getByTestId('my-calendar');
  await expect(card).toBeVisible();
  expect(asked).toEqual([]);
  await card.getByText('أضف مواعيدك إلى تقويمك').click();
  await card.getByRole('button', { name: 'أنشئ رابط تقويمي' }).click();
  await expect(card.getByRole('link', { name: 'أضف إلى تقويم Google' })).toHaveAttribute('href', subscribeLinks(CAL).google);
  await expect(card.getByRole('link', { name: 'أضف إلى تقويم Apple' })).toHaveAttribute('href', /^webcal:/);
  await noOverflow(page);
  if (process.env.SHOTS_DIR) await card.screenshot({ path: `${process.env.SHOTS_DIR}/calendar.png` });
  await page.addScriptTag({ path: AXE });
  const bad = await page.evaluate(async () => (await window.axe.run('[data-testid="my-calendar"]', { runOnly: ['wcag2a', 'wcag2aa', 'wcag22aa'] })).violations.map((v) => v.id));
  expect(bad).toEqual([]);
  await card.getByRole('button', { name: 'أوقف الرابط' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'أوقف الرابط' }).click();
  await expect(card.getByRole('button', { name: 'أنشئ رابط تقويمي' })).toBeVisible();
  await expect(card.getByTestId('my-calendar-note')).toContainText('أُوقف رابط تقويمك');
  await expect.poll(() => ops).toEqual(['on', 'off']);
});
