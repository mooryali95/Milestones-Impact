// «استشارة» (تصور 2026-12-10، المرحلة م1): المدخل الواحد للعون في كل شاشة من رحلة المشارك المعتمد.
// لسان على حافة طرف السطر في الحاسوب، وحبة عائمة فوق شريط التنقل في الهاتف، ويفتحان الدرج نفسه بالطرق الثلاث القائمة.
// السياق يُكتب في نص الطلب ولا يُرسل شيء إلا بإرسال المشارك. الخلفية مُحاكاة.
// CONSULT_SHOTS=<مجلد>: لقطات الحاسوب والهاتف مفتوحًا ومغلقًا للمقارنة بالنماذج المعتمدة
import { test, expect } from '@playwright/test';

const APP = 'http://localhost:4304/';
const SHOTS = process.env.CONSULT_SHOTS;
const ago = (h) => new Date(Date.now() - h * 36e5).toISOString();
const MD = '## من المخرجات إلى النتائج\n\nلا تُقاس المبادرة بما أُنفق عليها، بل بما تغيّر بسببها. يبدأ تحليل الأثر بسؤال بسيط: ما الذي سيكون مختلفًا لدى المستفيد بعد عام لو نجحت المبادرة؟ ومن هذا السؤال تُشتق المؤشرات، لا العكس.\n\n> ما لا يُقاس لا يُدار، وما يُقاس خطأً يُدار إلى الوجهة الخطأ.\n\nالمخرجات ما تنتجه المبادرة مباشرة: ورش منعقدة، أدلة منشورة، فرق مدرّبة. أما النتائج فهي التغيّر الذي يحدث في سلوك المستفيدين أو قدرتهم.';

function server({ approved = true, demo = false, ai = true, left = { day: 8, month: 30 }, ready = true, fail = false, requests = null } = {}) {
  const calls = [];
  const me = {
    success: true,
    participant: { id: 'p1', full_name: 'نورة العمري', email: 'noura@x.sa', status: 'enrolled', consented_at: '2026-11-01T00:00:00Z', is_demo: demo },
    profile: { approved, level: 'intermediate', track: { title: 'مسار' } },
    journey: ['profile', 'assessment'].map((key) => ({ key, title_ar: key, phase: 'admission', status: 'done', items: [], done: 0, total: 0 })),
    progress: 30, passkeys: 1, prompt_passkey: false, milestones: [], notices: [], nudge: null,
    guidance: approved ? { ready, signals: ready ? ['reading'] : [], ai } : null,
  };
  const chapters = [
    { id: 'hb-1', dimension: 'impact', chapter_key: 'c1', title: 'قراءة السياق', done: true },
    { id: 'hb-2', dimension: 'impact', chapter_key: 'c2', title: 'صياغة المشكلة', done: true },
    { id: 'hb-3', dimension: 'impact', chapter_key: 'c3', title: 'تحليل الأثر وقياسه', done: null },
  ];
  const reqs = requests ?? [{ id: 'r1', role: 'coach', role_ar: 'موجّه', status: 'accepted', status_ar: 'قبِله الخبير', hint: null, dimension: 'impact', note: 'قبلت طلبك عن مؤشرات الأثر، واقترحت جلسة قصيرة لمراجعة سلسلة الأثر معك.', expert: 'د. سارة العتيبي', title: 'خبيرة أثر' }];
  const reply = (b) => {
    if (fail && (b.action === 'peer.list' || b.action === 'experts.suggest')) return { success: false, code: 'network', message: 'تعذّر الاتصال' };
    return {
      me,
      'experts.suggest': { success: true, role: 'coach', roles: [{ key: 'coach', title: 'موجّه', hint: 'لمهارة محددة' }], contexts: { program: 'خلال البرنامج', capstone: 'أثناء بناء المبادرة' }, dimensions: { impact: 'Impact' }, requests: reqs, recent: [], candidates: [], offer_hours: 48 },
      'peer.list': { success: true, supervision: 'peers_expert', supervision_ar: 'الأقران يجيبون ويؤكّد الخبير', team: 'guide', team_ar: 'فريق التوجيه', teams: { guide: 'فريق التوجيه' }, advisor: 'سارة', mine_open: 1,
        items: [
          { id: 'q1', mine: true, status: 'confirmed', status_ar: 'أكّده الخبير', text: 'كيف حددتم خط الأساس لمؤشر الرضا قبل الإطلاق؟', at: ago(26), answers: [], source_ar: 'سؤال', target_team_ar: 'الجميع' },
          { id: 'q2', mine: false, status: 'open', status_ar: 'بانتظار إجابة', text: 'من جرّب لوحة مؤشرات أسبوعية؟', author: 'خالد', at: ago(3), answers: [], can_answer: true, source_ar: 'سؤال', target_team_ar: 'الجميع' },
          { id: 'q3', mine: false, status: 'open', status_ar: 'بانتظار إجابة', text: 'هل يكفي مؤشر واحد للنتيجة؟', author: 'ريم', at: ago(5), answers: [], can_answer: true, source_ar: 'سؤال', target_team_ar: 'الجميع' },
        ] },
      'guide.state': { success: true, gate: { ok: true, reason: null }, left, limits: { day: 8, month: 30 }, retention_days: 90,
        messages: [{ id: 7, role: 'user', body: 'ما الفرق بين المخرج والنتيجة؟', created_at: ago(30) }, { id: 8, role: 'assistant', body: 'الفرق بين المخرج والنتيجة: المخرج ما تنتجه المبادرة، والنتيجة ما يتغير لدى المستفيد.', verdict: 'answered', created_at: ago(30) }] },
      'handbook.toc': { success: true, name: 'نورة العمري', code: 'M1', chapters, points: { total: 40, rank: { title: 'مستكشف', next: { title: 'ممارس', at: 75, left: 35 } } }, models: { total: 0, submitted: 0 } },
      'handbook.chapter': { success: true, reading: null, chapter: { id: b.id || 'hb-3', dimension: 'impact', title: chapters.find((c) => c.id === b.id)?.title || 'تحليل الأثر وقياسه', md: MD }, quiz: [], reflection: '', done: null, watermark: 'نورة العمري' },
      'handbook.ping': { success: true, reading: null },
      'lab.list': { success: true, items: [], points: 0 },
      certificate: { success: true, certificate: null },
    }[b.action] ?? { success: true };
  };
  return { calls, route: async (route) => { const b = JSON.parse(route.request().postData() || '{}'); calls.push(b); await route.fulfill({ json: reply(b) }); } };
}

async function open(page, s, { seen = true } = {}) {
  await page.route(/functions\/v1\/leaders-api/, s.route);
  await page.addInitScript((sn) => {
    localStorage.setItem('mi_leaders_welcome_seen', 'true');
    localStorage.setItem('mi_leaders_session', 'tok-consult-0000000000000000000');
    if (sn) localStorage.setItem('mi_consult_seen', '1');
  }, seen);
  await page.goto(APP);
}
const toBook = async (page) => {
  await page.getByRole('button', { name: 'كتابي' }).first().click();
  await expect(page.locator('.book-hero')).toBeVisible();
};

test.describe('الحاسوب', () => {
  test.use({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 });

  test('اللسان بنقطة الرد الجديد، والدرج بالسياق والطرق الثلاث والمتابعات، وEsc يعيد التركيز إليه', async ({ page }) => {
    const s = server();
    await open(page, s);
    await toBook(page);
    const tab = page.locator('[data-consult="tab"]');
    await expect(tab).toBeVisible();
    await expect(page.locator('[data-consult="fab"]')).toBeHidden();
    await expect(tab).toHaveAttribute('aria-label', 'استشارة، ردّ جديد');
    await expect(tab).toHaveAttribute('aria-expanded', 'false');
    await expect(tab.locator('.cs-dot')).toBeVisible();
    // على طرف السطر: يسار الشاشة في RTL
    expect((await tab.boundingBox()).x).toBe(0);
    if (SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: `${SHOTS}/impl-desktop-closed.png` }); }

    await tab.click();
    const drawer = page.getByRole('dialog', { name: 'استشارة', exact: true });
    await expect(drawer).toBeVisible();
    await expect(tab).toHaveAttribute('aria-expanded', 'true');
    await expect(drawer.getByRole('heading', { name: 'بماذا نعينك الآن؟' })).toBeVisible();
    await expect.poll(async () => Math.round((await drawer.boundingBox()).x)).toBe(0);
    expect((await drawer.boundingBox()).width).toBeGreaterThan(400);
    await expect(drawer.locator('.cs-chip')).toContainText('عن: الباب 3 · تحليل الأثر وقياسه');
    await expect(drawer.locator('[data-path]')).toHaveCount(3);
    await expect(drawer.locator('[data-path="ai"]')).toContainText('بقي لك 8 أسئلة اليوم');
    await expect(drawer.locator('[data-path="ai"]')).toHaveClass(/best/);
    await expect(drawer.locator('[data-path="expert"]')).toContainText('يرد عادة خلال يومين');
    await expect(drawer.locator('[data-path="team"]')).toContainText('سؤالان ينتظرانك');
    const follow = drawer.locator('[data-follow]');
    await expect(follow).toHaveCount(3);
    await expect(follow.first()).toContainText('د. سارة العتيبي');
    await expect(follow.first()).toContainText('ردّ جديد');
    await expect(drawer).toContainText('لا يصل شيء من مسودتك لأحد إلا بإرسالك أنت.');
    if (SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: `${SHOTS}/impl-desktop-open.png` }); }
    // لا يُرسل شيء بالفتح
    expect(s.calls.some((c) => ['guide.ask', 'experts.choose', 'peer.ask'].includes(c.action))).toBe(false);

    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(tab).toBeFocused();
    await expect(tab).toHaveAttribute('aria-expanded', 'false');
  });

  test('الإغلاق بزر ✕ أو بالنقر على الخلفية يعيد التركيز إلى اللسان أيضًا (لا إلى أول الصفحة)', async ({ page }) => {
    await open(page, server());
    const tab = page.locator('[data-consult="tab"]');
    const drawer = page.getByRole('dialog', { name: 'استشارة', exact: true });
    await tab.click();
    await drawer.getByRole('button', { name: 'إغلاق' }).click();
    await expect(drawer).toBeHidden();
    await expect(tab).toBeFocused();
    await tab.click();
    await expect(drawer).toBeVisible();
    await page.mouse.click(1300, 450);
    await expect(drawer).toBeHidden();
    await expect(tab).toBeFocused();
  });

  test('المساعد: السياق في أول السؤال يعدّله المشارك، و«تغيير» يجعله عامًا، ولا يُرسل شيء تلقائيًا', async ({ page }) => {
    const s = server();
    await open(page, s);
    await toBook(page);
    await page.locator('[data-consult="tab"]').click();
    const drawer = page.getByRole('dialog', { name: 'استشارة', exact: true });
    await drawer.locator('[data-path="ai"]').click();
    const box = drawer.getByLabel('سؤالك');
    await expect(box).toHaveValue('في باب «تحليل الأثر وقياسه»: ');
    await expect(box).toBeFocused();
    expect(s.calls.some((c) => c.action === 'guide.ask')).toBe(false);
    await drawer.getByRole('button', { name: 'كل الطرق' }).click();
    await drawer.getByRole('button', { name: 'تغيير' }).click();
    await drawer.getByRole('button', { name: 'رحلتك كلها' }).click();
    await expect(drawer.locator('.cs-chip')).toContainText('عن: رحلتك كلها');
    await drawer.locator('[data-path="expert"]').click();
    await expect(drawer.getByLabel(/ما الذي تحتاجه؟/)).toHaveValue('');
    expect(s.calls.some((c) => c.action === 'experts.choose')).toBe(false);
  });

  test('بلغ حد اليوم: البطاقة تقول ذلك وتتجه إلى الخبير', async ({ page }) => {
    await open(page, server({ left: { day: 0, month: 12 } }));
    await page.locator('[data-consult="tab"]').click();
    const drawer = page.getByRole('dialog', { name: 'استشارة', exact: true });
    const ai = drawer.locator('[data-path="ai"]');
    await expect(ai).toContainText('بلغت حد اليوم');
    await expect(drawer.locator('[data-path="expert"]')).toHaveClass(/best/);
    await ai.click();
    await expect(drawer.getByRole('heading', { name: 'اطلب خبيرًا' }).first()).toBeVisible();
  });

  test('أول مرة: سطر يشرح الطرق، وقبل البداية «افتح كتابي» والخبير متاح', async ({ page }) => {
    await open(page, server({ ready: false }), { seen: false });
    await page.locator('[data-consult="tab"]').click();
    const drawer = page.getByRole('dialog', { name: 'استشارة', exact: true });
    await expect(drawer.locator('[data-consult-first]')).toContainText('ثلاث طرق للعون');
    await expect(drawer.getByRole('status')).toContainText('ابدأ بقراءة الباب الأول');
    await expect(drawer.locator('[data-path="expert"]')).toBeVisible();
    await drawer.getByRole('button', { name: 'افتح كتابي' }).click();
    await expect(drawer).toBeHidden();
    await expect(page.locator('.book-hero')).toBeVisible();
  });

  test('تعذّر التحميل: سطر بإعادة المحاولة، والمدخل باقٍ', async ({ page }) => {
    await open(page, server({ fail: true }));
    await page.locator('[data-consult="tab"]').click();
    const drawer = page.getByRole('dialog', { name: 'استشارة', exact: true });
    await expect(drawer.getByRole('alert')).toContainText('تعذّر تحميل متابعاتك');
    await expect(drawer.getByRole('button', { name: 'أعد المحاولة' })).toBeVisible();
    await expect(drawer.locator('[data-path="expert"]')).toBeVisible();
  });

  test('من لم يُعتمد مساره لا يرى المدخل، ولا قبل الدخول', async ({ page }) => {
    await open(page, server({ approved: false }));
    await expect(page.getByRole('button', { name: 'رحلتي' }).first()).toBeVisible();
    await page.waitForTimeout(300);
    await expect(page.locator('[data-consult]')).toHaveCount(0);
  });

  test('حساب العرض: لا بطاقة للمساعد ولا يُطلب guide.state', async ({ page }) => {
    const s = server({ demo: true });
    await open(page, s);
    // «رحلتي» نفسها قد تطلب البوابة (GuidancePanel)؛ المدخل لا يزيد عليها طلبًا لحساب العرض
    await page.waitForTimeout(1500);
    const mark = s.calls.length;
    await page.locator('[data-consult="tab"]').click();
    const drawer = page.getByRole('dialog', { name: 'استشارة', exact: true });
    await expect(drawer.locator('[data-path="expert"]')).toBeVisible();
    await expect(drawer.locator('[data-path="ai"]')).toHaveCount(0);
    await page.waitForTimeout(300);
    expect(s.calls.slice(mark).some((c) => c.action === 'guide.state')).toBe(false);
  });
});

test.describe('الهاتف', () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, isMobile: true, hasTouch: true });

  test('حبة فوق شريط التنقل، وورقة سفلية بمقبض، وEsc يغلقها', async ({ page }) => {
    await open(page, server());
    await toBook(page);
    const fab = page.locator('[data-consult="fab"]');
    await expect(fab).toBeVisible();
    await expect(page.locator('[data-consult="tab"]')).toBeHidden();
    const f = await fab.boundingBox();
    const bar = await page.locator('nav.tabbar').boundingBox();
    expect(f.y + f.height).toBeLessThanOrEqual(bar.y);
    expect(f.height).toBeGreaterThanOrEqual(44);
    expect(f.x).toBeLessThan(40);
    if (SHOTS) { await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(600); await page.screenshot({ path: `${SHOTS}/impl-phone-closed.png` }); }
    await fab.click();
    const sheet = page.getByRole('dialog', { name: 'استشارة', exact: true });
    await expect(sheet).toBeVisible();
    await expect(sheet.locator('.cs-handle')).toBeVisible();
    await expect.poll(async () => { const b = await sheet.boundingBox(); return Math.round(b.y + b.height); }).toBe(844);
    const b = await sheet.boundingBox();
    expect(b.width).toBe(390);
    for (const p of await sheet.locator('[data-path]').all()) expect((await p.boundingBox()).height).toBeGreaterThanOrEqual(72);
    await expect(sheet.locator('[data-follow]:visible')).toHaveCount(1);
    if (SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: `${SHOTS}/impl-phone-open.png` }); }
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
  });

  // طبقة لاصقة واحدة (تدقيق الهاتف 2026-12-18): مع شريط «خطوتك التالية» تختفي الحبة، والاستشارة زر ثانوي داخل الشريط
  test('مع شريط «خطوتك التالية» في «رحلتي» الاستشارة داخل الشريط لا حبة فوقه، ولا يُغطى رابط التذييل', async ({ page }) => {
    await open(page, server());
    await toBook(page);
    await page.getByRole('button', { name: 'ابدأ القراءة' }).click();
    await expect(page.getByRole('article')).toBeVisible();
    await page.getByRole('button', { name: 'رحلتي' }).first().click();
    const fab = page.locator('[data-consult="fab"]');
    const next = page.getByTestId('next-bar');
    await expect(next).toBeVisible();
    await expect(fab).toBeHidden();
    const inBar = page.locator('.stp [data-consult-entry="journey"]');
    await expect(inBar).toBeVisible();
    await inBar.click();
    await expect(page.getByRole('dialog', { name: 'استشارة', exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    if (SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: `${SHOTS}/impl-phone-next.png` }); }
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const legal = page.locator('footer.foot a').first();
    await expect(legal).toBeVisible();
    await legal.click({ trial: true });
  });

  test('عرض 320: لا تمرير أفقي والدرج مفتوح أو مغلق', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await open(page, server());
    await toBook(page);
    await expect(page.locator('[data-consult="fab"]')).toBeVisible();
    const over = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(await over()).toBeLessThanOrEqual(0);
    await page.locator('[data-consult="fab"]').click();
    await expect(page.getByRole('dialog', { name: 'استشارة', exact: true })).toBeVisible();
    expect(await over()).toBeLessThanOrEqual(0);
    const sheet = page.getByRole('dialog', { name: 'استشارة', exact: true });
    expect(await sheet.evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(0);
  });
});
