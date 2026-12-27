// زر الرئيسية يفتح ما يعد به: خطوة في صفها فعل، ومن ينتظر تسجيل حضوره يرى أيامه ويطلب مراجعتها، لا زرًا لا يفتح شيئًا.
// وعند الإدارة: سطر «حضور لم يُسجَّل» يفتح ورقة ذلك اليوم. SHOTS_DIR: مجلد اللقطات
import { test, expect } from '@playwright/test';
import { createMockServer } from '../shared/video/mock-server.js';
import { buildJourney, journeyProgress, workshopStatus } from '../supabase/functions/leaders-api/logic.js';

const SHOTS = process.env.SHOTS_DIR || '';
test.use({ deviceScaleFactor: SHOTS ? 2 : 1, timezoneId: 'Asia/Riyadh' });
const NOW = '2026-11-25T10:00:00Z';
const shot = async (page, name) => { if (SHOTS) { await page.mouse.move(2, 2); await page.waitForTimeout(400); await page.screenshot({ path: `${SHOTS}/${name}-${page.viewportSize().width}.png` }); } };
const day = (id, title_ar, d) => ({ id, title_ar, mode: 'in_person', location_ar: 'قاعة الأثر', starts_at: `2026-11-${d}T06:00:00Z`, ends_at: `2026-11-${d}T12:00:00Z`, active: true });
const DAYS = [day('d1', 'اليوم الأول', 18), day('d2', 'اليوم الثاني', 19)];

function journeyWith(attended) {
  const config = { verify: 'qr', sessions_required: 2 };
  const S = (key, title_ar, phase, sort) => ({ key, title_ar, phase, sort, active: true });
  const R = (id, stage_key, kind, title_ar, sort, o = {}) => ({ id, code: id.toUpperCase(), stage_key, kind, title_ar, sort, required: true, active: true, config: {}, ...o });
  return buildJourney({
    stages: [S('profile', 'الملف الشخصي', 'admission', 1), S('assessment', 'تحديد المستوى', 'admission', 2), S('approval', 'اعتماد المستوى', 'admission', 3), S('training', 'التدريب', 'qualification', 4), S('coaching', 'التوجيه على رأس العمل', 'qualification', 5)],
    requirements: [R('pr', 'profile', 'manual', 'بيانات الملف', 1), R('as', 'assessment', 'manual', 'إرسال القياس', 1), R('ap', 'approval', 'manual', 'اعتماد مسارك', 1), R('plan', 'training', 'upload', 'خطة التطبيق الأولية', 1), R('attend', 'training', 'workshop', 'حضور الأيام التدريبية', 2, { config }),
      R('react', 'training', 'survey', 'رأيك في أيام التدريب', 3, { config: { questions: 'ما مدى إفادتك من أيام التدريب؟\n(نص) ما أكثر ما أفادك؟' } }), R('coach', 'coaching', 'upload', 'خطة التوجيه', 1)],
    progress: { pr: { status: 'done' }, as: { status: 'done' }, ap: { status: 'done' }, plan: { status: 'done' } }, levels: {}, state: {}, activity: { attend: workshopStatus(config, DAYS, new Set(attended), Date.parse(NOW)) }, today: new Date(NOW),
  });
}
async function participant(page, width, attended) {
  const srv = createMockServer();
  Object.assign(srv.s, { named: true, profileDone: true, assessed: true, approved: true });
  const sent = [];
  let days = attended, asked = null;
  await page.setViewportSize({ width, height: width > 500 ? 900 : 844 });
  await page.clock.setFixedTime(new Date(NOW));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    if (b.action === 'workshop.ask') { sent.push(b.kind); asked = { kind: b.kind, at: NOW }; return route.fulfill({ json: { success: true, attendance: { requirement_id: 'attend', asked } } }); }
    const r = srv.reply(b);
    const journey = journeyWith(days);
    return route.fulfill({ json: b.action === 'me' ? { ...r, journey, progress: journeyProgress(journey), milestones: [], milestone_summary: { done: 0, total: 0, late: 0 }, attendance: { requirement_id: 'attend', asked } } : r });
  });
  await page.route(/cloudflareinsights|challenges\.cloudflare/, (r) => r.abort());
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_session', 'tok-hold-0000000000000000000000'); localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_next_seen', 'true'); });
  await page.goto('http://localhost:4304/');
  return { sent, set: (d) => { days = d; } };
}

for (const width of [390, 1440]) {
  test(`حضوره لم يُسجَّل: يرى أيامه ويطلب المراجعة، ولا زر لا يفتح شيئًا (${width})`, async ({ page }) => {
    const w = await participant(page, width, []);
    const hold = page.getByTestId('attendance-hold');
    await expect(page.locator('#home-h')).toHaveText(/بقي تسجيل حضورك$/);
    await expect(page.getByTestId('home-line')).toContainText('يسجّل فريق البرنامج حضورك');
    await expect(hold.getByRole('listitem')).toHaveCount(2);
    await expect(hold.getByText('لم يُسجَّل حضورك بعد')).toHaveCount(2);
    await expect(page.getByTestId('next-bar')).toHaveCount(0);
    const ask = hold.getByRole('button', { name: 'حضرتُ، راجعوا التسجيل' });
    await expect(ask).toBeInViewport();
    const missed = hold.getByRole('button', { name: 'فاتني يوم، ما البديل؟' });
    expect((await missed.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await shot(page, 'hold-before');
    await ask.click();
    await expect(page.getByTestId('attendance-asked')).toContainText('وصل طلبك إلى فريق البرنامج');
    await expect(ask).toHaveCount(0);
    await shot(page, 'hold-asked');
    expect(w.sent).toEqual(['attended']);
    // يبقى ما وصل بعد فتح الصفحة من جديد
    await page.reload();
    await expect(page.getByTestId('attendance-asked')).toBeVisible();
  });
}

test('سُجّل حضوره: الزر يعود، ويفتح استبانة تُكتب', async ({ page }) => {
  await participant(page, 390, ['d1', 'd2']);
  await expect(page.getByTestId('attendance-hold')).toHaveCount(0);
  const go = page.getByTestId('next-bar').getByRole('button');
  await expect(go).toHaveText('ابدأ «رأيك في أيام التدريب»');
  await go.click();
  const item = page.locator('#item-react');
  await expect(item).toBeFocused();
  await expect(item).toBeInViewport();
  await expect(item.getByRole('textbox')).toBeEditable();
});
