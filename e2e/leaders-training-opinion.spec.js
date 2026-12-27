// «رأيك في أيام التدريب»: سطر اختياري في الرئيسية بعد آخر يوم لمن حضر، يقول ما ينقصه بدل زر معطل، ويُطوى بـ«ليس الآن»
// ويبقى في مرحلته، ولا يُطلب مع رأي آخر. SHOTS_DIR: مجلد اللقطات
import { test, expect } from '@playwright/test';
import { createMockServer } from '../shared/video/mock-server.js';
import { buildJourney, journeyProgress, workshopStatus } from '../supabase/functions/leaders-api/logic.js';

const SHOTS = process.env.SHOTS_DIR || '';
test.use({ deviceScaleFactor: SHOTS ? 2 : 1, timezoneId: 'Asia/Riyadh' });
const NOW = '2026-11-25T10:00:00Z';
const shot = async (page, name) => { if (SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: `${SHOTS}/${name}-${page.viewportSize().width}.png` }); } };
const day = (id, title_ar, d) => ({ id, title_ar, mode: 'in_person', location_ar: 'قاعة الأثر', starts_at: `2026-11-${d}T06:00:00Z`, ends_at: `2026-11-${d}T12:00:00Z`, active: true });
const QUESTIONS = 'ما مدى إفادتك من أيام التدريب لمشروعك؟\nما مدى وضوح المحتوى وتنظيمه؟\nما مدى كفاءة المدرب في الشرح والتفاعل؟\nما مدى استعدادك لتطبيق ما تعلمته الآن؟\n(نص) ما أكثر ما أفادك؟\n(نص اختياري) ما الذي تقترح تحسينه للدفعات القادمة؟';

function journeyWith(last, answers) {
  const days = [day('d1', 'اليوم الأول', 18), day('d2', 'اليوم الثاني', last)];
  const config = { verify: 'qr', sessions_required: 2 };
  const S = (key, title_ar, phase, sort) => ({ key, title_ar, phase, sort, active: true });
  const R = (id, stage_key, kind, title_ar, sort, o = {}) => ({ id, code: id.toUpperCase(), stage_key, kind, title_ar, sort, required: true, active: true, config: {}, ...o });
  const done = { status: 'done' };
  return buildJourney({
    stages: [S('profile', 'الملف الشخصي', 'admission', 1), S('assessment', 'تحديد المستوى', 'admission', 2), S('approval', 'اعتماد المستوى', 'admission', 3), S('training', 'التدريب', 'qualification', 4), S('coaching', 'التوجيه على رأس العمل', 'qualification', 5)],
    requirements: [R('pr', 'profile', 'manual', 'بيانات الملف', 1), R('as', 'assessment', 'manual', 'إرسال القياس', 1), R('ap', 'approval', 'manual', 'اعتماد مسارك', 1),
      R('attend', 'training', 'workshop', 'حضور الأيام التدريبية', 1, { config }), R('react', 'training', 'survey', 'رأيك في أيام التدريب', 2, { required: false, config: { questions: QUESTIONS } }),
      R('coach', 'coaching', 'upload', 'خطة التوجيه', 1)],
    progress: { pr: done, as: done, ap: done, ...(answers ? { react: { status: 'done', answers } } : {}) }, levels: {}, state: {},
    activity: { attend: workshopStatus(config, days, new Set(last > 25 ? ['d1'] : ['d1', 'd2']), Date.parse(NOW)) }, today: new Date(NOW),
  });
}
async function open(page, width, { last = 19, ratings = [] } = {}) {
  const srv = createMockServer();
  Object.assign(srv.s, { named: true, profileDone: true, assessed: true, approved: true });
  const sent = [];
  let answers = null;
  const me = (r) => { const journey = journeyWith(last, answers); return { ...r, journey, progress: journeyProgress(journey), milestones: [], milestone_summary: { done: 0, total: 0, late: 0 } }; };
  await page.setViewportSize({ width, height: width > 500 ? 900 : 844 });
  await page.clock.setFixedTime(new Date(NOW));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    if (b.action === 'requirement.update') { sent.push(b.answers); answers = b.answers; return route.fulfill({ json: me(srv.reply({ ...b, action: 'me' })) }); }
    if (b.action === 'ratings.pending') return route.fulfill({ json: { success: true, items: ratings, criteria: { a: 'وضوح التوجيه' } } });
    const r = srv.reply(b);
    return route.fulfill({ json: b.action === 'me' ? { ...me(r), ...(r.preload ? { preload: { ...r.preload, ratings: undefined } } : {}) } : r });
  });
  await page.route(/cloudflareinsights|challenges\.cloudflare/, (r) => r.abort());
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_session', 'tok-opinion-00000000000000000000'); localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_next_seen', 'true'); });
  await page.goto('http://localhost:4304/');
  return sent;
}
const row = (page) => page.locator('details[data-row="opinion"]');

for (const width of [390, 1440]) {
  test(`بعد آخر يوم: سطر اختياري يقول ما ينقص، ويُرسل، ثم يختفي (${width})`, async ({ page }) => {
    const sent = await open(page, width);
    const r = row(page);
    await expect(r.locator('summary')).toContainText('رأيك في أيام التدريب');
    await expect(r.locator('summary')).toContainText('اختياري، 3 دقائق');
    // ليس خطوة: الزر الذهبي لما بعد التدريب
    await expect(page.getByTestId('next-bar').getByRole('button').first()).not.toContainText('رأيك');
    await r.scrollIntoViewIfNeeded();
    await shot(page, 'opinion-closed');
    await r.locator('summary').click();
    await expect(r).toContainText('رأيك لا يؤثر في تقييمك، ويقرأ فريق البرنامج خلاصة الآراء بلا أسماء.');
    const send = r.getByRole('button', { name: 'أرسل إجاباتك' });
    await send.click();
    await expect(r.getByTestId('survey-left')).toHaveText('بقي: ما مدى إفادتك من أيام التدريب لمشروعك؟');
    for (const g of await r.getByRole('radiogroup').all()) await g.getByRole('radio', { name: '4 من 5' }).click();
    await expect(r.getByTestId('survey-left')).toHaveText('بقي: ما أكثر ما أفادك؟');
    // النجوم تبدأ من حيث يبدأ السؤال
    const stars = r.getByRole('radiogroup').first();
    await expect.poll(async () => { const [a, b] = await Promise.all([stars.getByRole('radio', { name: '1 من 5' }).boundingBox(), stars.getByRole('radio', { name: '5 من 5' }).boundingBox()]); return a.x > b.x; }).toBe(true);
    await shot(page, 'opinion-stars');
    await r.getByTestId('survey-left').scrollIntoViewIfNeeded();
    await shot(page, 'opinion-open');
    await r.getByRole('textbox', { name: 'ما أكثر ما أفادك؟' }).fill('أمثلة من مشاريع حقيقية');
    await expect(r.getByTestId('survey-left')).toHaveCount(0);
    await send.click();
    await expect(row(page)).toHaveCount(0);
    await expect(page.getByText('شكرًا، وصلت إجاباتك.')).toBeVisible();
    expect(sent).toEqual([{ q1: 4, q2: 4, q3: 4, q4: 4, q5: 'أمثلة من مشاريع حقيقية' }]);
    // وفي مرحلته يظهر مرسلًا لا نموذجًا فارغًا
    await page.locator('details[data-row="stages"] > summary').click();
    const stage = page.locator('#stage-training');
    await stage.locator('.stage-top').click();
    await expect(stage.locator('#item-react')).toBeVisible();
    await expect(stage.getByRole('button', { name: 'أرسل إجاباتك' })).toHaveCount(0);
  });
}

test('«ليس الآن» يطويه من الرئيسية ويبقى في مرحلته، ولا يعود بعد فتح الصفحة', async ({ page }) => {
  await open(page, 390);
  await row(page).locator('summary').click();
  await row(page).getByRole('button', { name: 'ليس الآن' }).click();
  await expect(row(page)).toHaveCount(0);
  await expect(page.getByText('تجده متى أردت في مراحل رحلتك.')).toBeVisible();
  await page.reload();
  await page.locator('details[data-row="stages"] > summary').click();
  await expect(row(page)).toHaveCount(0);
  const stage = page.locator('#stage-training');
  await stage.locator('.stage-top').click();
  await expect(stage.locator('#item-react')).toContainText('رأيك في أيام التدريب');
  await stage.locator('#item-react').getByRole('button').first().click();
  await expect(stage.getByRole('button', { name: 'أرسل إجاباتك' })).toBeVisible();
});

test('قبل آخر يوم لا يظهر، ومع تقييم خبير ينتظر دوره', async ({ page }) => {
  await open(page, 390, { last: 28 });
  await expect(page.locator('details[data-row="stages"]')).toBeVisible();
  await expect(row(page)).toHaveCount(0);
  await page.unrouteAll();
  await open(page, 390, { ratings: [{ kind: 'session', id: 's1', what: 'الجلسة', expert: 'خالد العتيبي', when: NOW }] });
  await expect(page.locator('details[data-row="rate"]')).toBeVisible();
  await expect(row(page)).toHaveCount(0);
});
