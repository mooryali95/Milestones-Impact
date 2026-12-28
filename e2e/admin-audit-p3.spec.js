// تدقيق لوحة الإدارة 2026-11-23، المرحلة 3: تبويبات صفحة الجهة برابطها، وفهرس الإعدادات العامة وبحثها، والكتاب الأم داخل
// اللوحة بشريط رجوع وEsc وملء الشاشة، وتبويبا مركز البريد برابطيهما ومجموعات التوجيه المطوية، وJ/K واستعادة موضع القائمة
// في ملفات المشاركين، والطلب بجوار قائمة طلبات التواصل. وكلها بلا تمرير أفقي على 390. الخلفية مُحاكاة. SHOTS_DIR: لقطات.
import { test, expect } from '@playwright/test';

const BASE = 'http://localhost:4303/';
const SHOTS = process.env.SHOTS_DIR || '';
const SHOT_TAG = process.env.SHOT_TAG || 'after';
const id = (n) => `00000000-0000-4000-8000-0000000000${n}`;

const org = { id: 'o1', name: 'هيئة المثال', short_name: 'هم', sector: 'حكومي', color: '#2C4148', invite_code: 'mithal', status: 'active', domains: [], seats: 20, seats_used: 2,
  stats: { total: 2, registered: 2, pending_approval: 1, active_week: 1 }, access: { state: 'active' } };
const members = [
  { id: 'p1', full_name: 'سارة الأحمد', email: 's@x.com', job_title: 'مديرة', status: 'pending_approval', track: 'M2I2L2', created_at: '2026-10-01', last_login_at: '2026-11-01' },
  { id: 'p2', full_name: 'خالد العمر', email: 'k@x.com', job_title: 'رئيس قسم', status: 'enrolled', track: 'M1I2L2', approved: true, created_at: '2026-10-02' },
];
const people = Array.from({ length: 40 }, (_, i) => ({ id: `p${i + 1}`, full_name: `مشارك رقم ${i + 1}`, email: `p${i + 1}@x.com`, status: 'pending_approval', placements: [], created_at: `2026-10-${String((i % 28) + 1).padStart(2, '0')}` }));
const person = (p) => ({ success: true, participant: p, progress: 0, history: [], journey: [], points: { total: 0, rank: { title: 'مستكشف' } }, book: [], models: [], profile: { approved: false, dimensions: [] }, assessments: [] });

const PARA = 'المعلم في هذه المنهجية **نقطة قرار** يقف عندها الفريق ليسأل: هل ما زالت القيمة التي بدأنا من أجلها قائمة؟';
const chapter = (n, dimension, title) => ({ id: id(n), dimension, chapter_key: `k${n}`, sort: 1, title, min_level: 'beginner', md: ['المدخل', 'الخلاصة'].map((t) => `## ${t}\n\n${Array(4).fill(PARA).join('\n\n')}`).join('\n\n'), quiz_md: '', reflection: '', updated_at: '2026-11-10T00:00:00Z' });
const book = {
  success: true, version: 'v3.1', generated_at: '2026-11-16T10:00:00Z', share: null, comments_ready: true,
  viewer: { kind: 'admin', name: 'مدير', role: 'مدير', email: 'a@x.com', write: true, resolve: false, watermark: 'مدير · a@x.com', seat: null },
  chapters: [chapter('a1', 'milestone', 'تمهيد المعالم'), chapter('b1', 'impact', 'تمهيد الأثر')], comments: [], counts: { total: 0, byModule: {}, bySection: {} },
};
const series = Array.from({ length: 14 }, (_, i) => ({ day: `2026-11-${String(i + 1).padStart(2, '0')}`, sent: i, blocked: 0, failed: 0 }));
const center = {
  success: true, counter_ok: true, budget: { cap: 80, sent: 46, remaining: 34, pct: 58, codes: 6, nonCode: 40, nonCodeLimit: 60, nonCodeLeft: 20, state: 'ok' },
  budget_ar: 'الحصة تكفي', next_free_at: null, by_kind: { code: 6, notify: 40 }, by_source: { 'leaders-api': 46 }, blocked_24h: 0, failed_24h: 0, series, queue: [], lost: [],
  provider: { readable: true, reason: null, domains: [{ name: 'sunkvalue.com', status: 'verified', sender: true }], quota: {}, usage: null }, retention_days: 180, traceable: true, alert_channel: true,
};
const routing = { success: true, owner: true, ready: true, saved: true, settings: { preset: 'balanced', rows: {}, digest_hour: 9 }, legacy_payment_owner: false, counts: {}, days: 7, updated: null };
const contacts = [
  { id: 'c1', name: 'ريم السالم', organization: 'شركة الأفق', email: 'reem@x.com', phone: '0500000001', interest: 'leaders', product: 'site', status: 'new', created_at: '2026-11-20T10:00:00Z', message: 'نرغب في تسجيل عشرين من قادتنا في الدفعة القادمة، فما الخطوات؟' },
  { id: 'c2', name: 'فهد العتيبي', organization: 'جمعية النماء', email: 'fahd@x.com', phone: '0500000002', interest: 'matrix', product: 'matrix', status: 'read', created_at: '2026-11-19T10:00:00Z', message: 'سؤال عن مقياس الجاهزية لفريقنا.' },
];

async function setup(page, hash, { size = { width: 1280, height: 900 }, role = 'super_admin', extra = {} } = {}) {
  await page.setViewportSize(size);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const calls = [];
  await page.route(/functions\/v1\/admin-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    const replies = { 'list-contacts': { success: true, contacts }, 'update-contact': { success: true }, 'security-status': { success: true, passkeys: [], passkey_only: false, method: 'passkey' }, 'sessions-list': { success: true, sessions: [] } };
    await route.fulfill({ json: replies[b.action] ?? { success: true, contacts: [] } });
  });
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const replies = {
      'admin.orgs': { success: true, orgs: [org], unassigned: { total: 0, typed: [] } },
      'admin.org': { success: true, org, participants: members, funnel: { registered: 2, withdrawn: 0, pending_approval: 1, approved: 1, completed: 0 }, by_track: { M2I2L2: 1, M1I2L2: 1 }, by_via: { link: 2 }, by_campaign: {}, by_site: {} },
      'admin.org-journey': { success: true, cohort: { id: 'c1', name: 'دفعة المثال', status: 'open' }, setup_missing: 0, setup: [], journey_map: null },
      'admin.org-team': { success: true, cohorts: [] },
      'admin.org-finance': { success: false, message: 'لا بيانات مالية في هذا الاختبار' },
      'admin.coordinator': { success: true, coordinator: null },
      'admin.sponsor-codes': { success: true, codes: [] },
      'admin.participants': { success: true, participants: people },
      'admin.participant': person(people.find((x) => x.id === b.id) || people[0]),
      'admin.settings': { success: true, ready: true, values: undefined, updated: {} },
      'admin.book': book,
      'admin.mail-center': center,
      'admin.broadcast-options': { success: true, cohorts: [], groups: [], orgs: [], people: [] }, 'admin.broadcast-log': { success: true, ready: true, items: [] },
      'admin.notify-routing': routing,
      'admin.ops-health': { success: true, slack: { configured: true }, alerts: { email: true, webhook: false } },
      'admin.inbox': { success: true, total: 0, late: 0, skipped: [], counts: {}, items: [] },
      ...extra,
    };
    if (b.action === 'admin.settings' || b.action === 'admin.settings-save') return route.fulfill({ json: await settingsReply() });
    await route.fulfill({ json: replies[b.action] ?? { success: true } });
  });
  await page.goto(BASE);
  await page.evaluate((r) => { sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x.com', role_id: r }, ts: Date.now() })); localStorage.clear(); }, role);
  await page.goto(BASE + hash);
  await page.reload();
  return calls;
}
// القيم الافتراضية من تعريف الخادم نفسه (settings.js)
let DEFAULTS = null;
async function settingsReply() {
  if (!DEFAULTS) ({ DEFAULTS } = await import('../supabase/functions/leaders-api/settings.js'));
  return { success: true, ready: true, values: DEFAULTS, updated: {} };
}
const noOverflow = async (page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
const shot = async (page, name) => { if (SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: `${SHOTS}/p3-${SHOT_TAG}-${name}-${page.viewportSize().width}.png`, fullPage: false }); } };

// لقطات قبل/بعد: تعمل على أي ناتج (القديم أو الجديد) فلا تتحقق من سلوك المرحلة
test.describe('لقطات', () => {
  // تخطٍّ مقصود باقٍ (مراجعة أ6): أداة لقطات بصرية للمراجعة اليدوية تكتب صورًا إلى مجلد يسميه المراجع، لا اختبار سلوك؛
  // سلوك ما تصوّره محروس باختبارات الملف نفسها التي تعمل دائمًا، فتشغيلها في CI يكتب صورًا لا يقرؤها أحد.
  test.skip(!SHOTS, 'SHOTS_DIR غير مضبوط');
  for (const size of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
    test(`لقطات الشاشات (${size.width})`, async ({ page }) => {
      for (const [name, hash, ready] of [
        ['org', '#/leaders/orgs/o1', 'هيئة المثال'], ['settings', '#/leaders/settings', 'تقييم 360 للتطوير'], ['book', '#/leaders/book', 'مراجعة الكتاب وإصداره'],
        ['mail', '#/leaders/mailcenter', 'رسالة لم تصل إلى أحد؟'], ['contacts', '#/contacts', 'ريم السالم'],
      ]) {
        await setup(page, hash, { size });
        await expect(page.getByText(ready).first()).toBeVisible();
        if (name === 'contacts') await page.getByText('ريم السالم').first().click();
        await shot(page, name);
      }
    });
  }
});

test.describe('المرحلة 3', () => {
  // تخطٍّ مقصود باقٍ (مراجعة أ6): لا يتخطى شيئًا في CI (SHOTS غير مضبوط فيه فتعمل المرحلة 3 كلها)؛ يُتخطى وحده حين يُصوَّر
  // الناتج القديم قبل التغيير، لأن تلك الشجرة لا تحمل سلوك المرحلة 3 فتأكيداته عليها تفشل بطبيعتها.
  test.skip(!!SHOTS && SHOT_TAG === 'before', 'لقطات الناتج القديم وحدها');

  test('صفحة الجهة: خمسة تبويبات تبدأ بالجاهزية، والأسهم تتنقل، والتبويب في الرابط والجلسة، وكل قسم قائم يُبلغ', async ({ page }) => {
    await setup(page, '#/leaders/orgs/o1');
    const tabs = page.getByRole('tablist', { name: 'أقسام صفحة الجهة' });
    await expect(tabs.getByRole('tab')).toHaveText([/^الجاهزية/, 'الرحلة', 'الفريق', /^المشاركون/, /^الرعاية/]);
    await expect(tabs.getByRole('tab', { name: 'الجاهزية' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('heading', { name: 'جاهزية الجهة' })).toBeVisible();
    await expect(page.locator('#org-coordinator')).toBeVisible();
    // الأسهم: الأيسر للتالي (من اليمين لليسار)
    await tabs.getByRole('tab', { name: 'الجاهزية' }).focus();
    await page.keyboard.press('ArrowLeft');
    await expect(tabs.getByRole('tab', { name: 'الرحلة' })).toHaveAttribute('aria-selected', 'true');
    await expect(tabs.getByRole('tab', { name: 'الرحلة' })).toBeFocused();
    await expect(page.locator('#org-journey')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'جاهزية الجهة' })).toBeHidden();
    await page.keyboard.press('End');
    await expect(tabs.getByRole('tab', { name: 'الرعاية' })).toHaveAttribute('aria-selected', 'true');
    await expect.poll(async () => await page.evaluate(() => location.hash)).toBe('#/leaders/orgs/o1?tab=sponsor');
    await tabs.getByRole('tab', { name: 'المشاركون' }).click();
    await expect(page.locator('#org-members')).toContainText('سارة الأحمد');
    await expect(page.locator('#org-tracks')).toBeVisible();
    await expect(page.locator('#org-sources')).toContainText('كيف وصلوا');
    for (const [t, sels] of [['الفريق', ['#org-team']], ['الرعاية', ['#org-finance', '#org-sponsor-register', '#org-sponsor-codes']]]) {
      await tabs.getByRole('tab', { name: t }).click();
      for (const sel of sels) await expect(page.locator(sel)).toBeVisible();
    }
    // الروابط القديمة (رموز، مالية) تفتح التبويب الذي جمعها
    for (const old of ['codes', 'finance']) {
      await page.goto(`${BASE}#/leaders/orgs/o1?tab=${old}`);
      await page.reload();
      await expect(page.getByRole('tab', { name: 'الرعاية' })).toHaveAttribute('aria-selected', 'true');
    }
    // الرابط المباشر بتبويب يفتح عليه
    await page.goto(`${BASE}#/leaders/orgs/o1?tab=team`);
    await page.reload();
    await expect(page.getByRole('tab', { name: 'الفريق' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#org-team')).toBeVisible();
    // بلا تبويب في الرابط: آخر تبويب في الجلسة
    await page.goto(`${BASE}#/leaders/orgs`);
    await page.getByRole('button', { name: 'لوحة الجهة' }).click();
    await expect(page.getByRole('tab', { name: 'الفريق' })).toHaveAttribute('aria-selected', 'true');
    await shot(page, 'org-tabs');
  });

  test('صفحة الجهة على 390: التبويبات بلا تمرير أفقي للصفحة', async ({ page }) => {
    await setup(page, '#/leaders/orgs/o1?tab=members', { size: { width: 390, height: 844 } });
    await expect(page.getByRole('tab', { name: 'المشاركون' })).toHaveAttribute('aria-selected', 'true');
    await noOverflow(page);
  });

  test('الإعدادات العامة: مجموعة واحدة من فهرس ملتصق، والبحث يجد الإعداد باسمه أو شرحه في كل المجموعات، والرقم يُحفظ وحده', async ({ page }) => {
    const calls = await setup(page, '#/leaders/settings');
    const saves = () => calls.filter((c) => c.action === 'admin.settings-save');
    const idx = page.getByRole('navigation', { name: 'فهرس الإعدادات' });
    const vis = page.locator('form[data-group="visibility"]');
    await expect(idx).toHaveCSS('position', 'sticky');
    await expect(idx.getByRole('button', { name: 'الميزات قيد البناء' })).toHaveAttribute('aria-current', 'true');
    await expect(vis).toBeHidden();
    const box = page.getByRole('searchbox', { name: 'ابحث في الإعدادات' });
    await box.fill('مهلة رد الخبير');
    await expect(page.getByLabel('مهلة رد الخبير بالساعات')).toBeVisible();
    await expect(page.locator('form[data-group="feedback360"]')).toBeHidden();
    await expect(idx.getByRole('button', { name: 'طلبات الخبراء' })).toBeVisible();
    await expect(idx.getByRole('button', { name: 'تقييم 360 للتطوير' })).toBeHidden();
    // الرقم يُحفظ بمغادرته، والمرسل ما تغيّر وحده
    await page.getByLabel('مهلة رد الخبير بالساعات').fill('72');
    await page.keyboard.press('Enter');
    await expect.poll(() => saves().at(-1)).toMatchObject({ group: 'experts', values: { offer_hours: 72 } });
    await box.fill('الرؤية');
    await expect(vis).toBeVisible();
    // مفاتيح الرؤية تحت من تخصه
    await expect(vis.getByRole('heading', { level: 3 }).first()).toBeVisible();
    await box.fill('كلمة لا توجد أبدًا');
    await expect(page.getByText('لا إعداد يطابق «كلمة لا توجد أبدًا».')).toBeVisible();
    await box.fill('');
    await idx.getByRole('button', { name: 'طلبات الخبراء' }).click();
    await expect(page).toHaveURL(/#\/leaders\/settings\/experts$/);
    await expect(page.getByRole('heading', { name: 'طلبات الخبراء' })).toBeFocused();
    await shot(page, 'settings-index');
    // زر الرجوع يعيد المجموعة السابقة
    await page.goBack();
    await expect(idx.getByRole('button', { name: 'الميزات قيد البناء' })).toHaveAttribute('aria-current', 'true');
  });

  test('الإعدادات: ما كُتب ولم يُحفظ يبقى عند الانتقال إلى مجموعة أخرى، ويقوله الفهرس', async ({ page }) => {
    const calls = await setup(page, '#/leaders/settings/blackout');
    const idx = page.getByRole('navigation', { name: 'فهرس الإعدادات' });
    const g = page.locator('[data-group="blackout"]');
    await g.getByRole('button', { name: 'أضف فترة' }).click();
    await g.getByLabel('اسم الفترة').fill('إجازة');
    await idx.getByRole('button', { name: 'طلبات الخبراء' }).click();
    await expect(g).toBeHidden();
    await expect(idx.getByRole('button', { name: /الأيام المحجوبة/ })).toContainText('لم يُحفظ');
    await idx.getByRole('button', { name: /الأيام المحجوبة/ }).click();
    await expect(g.getByLabel('اسم الفترة')).toHaveValue('إجازة');
    await g.getByRole('button', { name: 'تراجع' }).click();
    await expect(g).toContainText('لا فترة محجوبة بعد');
    await expect(idx.getByRole('button', { name: /الأيام المحجوبة/ })).not.toContainText('لم يُحفظ');
    await expect.poll(() => calls.filter((c) => c.action === 'admin.settings-save').length).toBe(0);
  });

  for (const width of [1280, 390]) {
    test(`الأيام المحجوبة (${width}): اقتراح رمضان والعيدين يُعدَّل ثم يُحفظ، ولا يُحفظ ما لم يكتمل`, async ({ page }) => {
      const calls = await setup(page, '#/leaders/settings/blackout', { size: { width, height: 900 } });
      const g = page.locator('[data-group="blackout"]');
      await expect(g).toContainText('لا فترة محجوبة بعد');
      await g.getByRole('button', { name: 'اقترح رمضان والعيدين' }).click();
      const rows = g.locator('.st-range');
      const n = await rows.count();
      expect(n).toBeGreaterThanOrEqual(6);
      await expect(rows.first().getByLabel('اسم الفترة')).toHaveValue(/رمضان|عيد/);
      await expect(g.getByRole('button', { name: 'اقترح رمضان والعيدين' })).toHaveCount(0);
      await noOverflow(page);
      if (SHOTS) await g.screenshot({ path: `${SHOTS}/blackout-${width}.png` });
      await g.getByRole('button', { name: 'أضف فترة' }).click();
      await g.getByRole('button', { name: 'احفظ' }).click();
      await expect(g.getByRole('alert')).toContainText('اكتب اسم كل فترة');
      expect(calls.some((c) => c.action === 'admin.settings-save')).toBe(false);
      await rows.last().getByRole('button', { name: /احذف/ }).click();
      await g.getByRole('button', { name: 'احفظ' }).click();
      await expect.poll(() => calls.filter((c) => c.action === 'admin.settings-save').at(-1)?.values?.ranges?.length).toBe(n);
    });
  }

  test('الإعدادات على 390: الفهرس فوق المجموعات بلا تمرير أفقي', async ({ page }) => {
    await setup(page, '#/leaders/settings', { size: { width: 390, height: 844 } });
    await expect(page.getByRole('searchbox', { name: 'ابحث في الإعدادات' })).toBeVisible();
    await noOverflow(page);
  });

  for (const size of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
    test(`الكتاب الأم داخل اللوحة (${size.width}): ترويسة مضغوطة وفعل واحد و«إجراءات ▾»، والعلامة المائية باقية، وملء الشاشة وحده، وEsc`, async ({ page }) => {
      await setup(page, '#/leaders/book', { size });
      const bar = page.getByRole('navigation', { name: 'شريط الكتاب الأم' });
      // المرحلة 20: لا مسار، والرجوع لا يظهر خارج ملء الشاشة
      await expect(bar).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'مراجعة الكتاب وإصداره', exact: true })).toBeVisible();
      await expect(page.locator('.mb-hero')).toHaveCount(0);
      await expect(page.locator('.mbs').getByRole('button', { name: /^(افتح الكتاب|تابع القراءة)/ })).toHaveCount(1);
      await expect(page.getByRole('button', { name: /^إجراءات/ })).toBeVisible();
      await expect(page.locator('.mb-status')).not.toContainText('·');
      await expect(page.locator('.mb-wm')).toHaveCount(1);
      expect(Number(await page.locator('.mb-wm').evaluate((e) => getComputedStyle(e).opacity))).toBeGreaterThanOrEqual(0.07);
      if (size.width > 500) {
        // رأس اللوحة وشريطها ظاهران: القارئ لا يغطيهما
        await expect(page.getByRole('navigation', { name: 'أقسام تطبيق القادة' })).toBeVisible();
        const nav = await page.getByRole('navigation', { name: 'أقسام تطبيق القادة' }).boundingBox();
        const frame = await page.locator('.mbs-frame').boundingBox();
        expect(nav.x + nav.width <= frame.x + 1 || frame.x + frame.width <= nav.x + 1).toBe(true);
      }
      await noOverflow(page);
      await shot(page, 'book-inline');
      // ملء الشاشة: يظهر الرجوع، ثم Esc يخرج منه، وEsc ثانية تعود إلى اللوحة
      await page.locator('.screen-head').getByRole('button', { name: 'ملء الشاشة' }).click();
      await expect(bar.getByRole('button', { name: 'الخروج من ملء الشاشة' })).toBeFocused();
      await expect(page.locator('.mbs-frame')).toHaveCSS('position', 'fixed');
      await expect(bar.getByRole('button', { name: 'رجوع إلى لوحة الإدارة' })).toBeInViewport();
      await shot(page, 'book-full');
      await page.keyboard.press('Escape');
      await expect(bar).toHaveCount(0);
      await expect(page.locator('.screen-head').getByRole('button', { name: 'ملء الشاشة' })).toBeFocused();
      await page.keyboard.press('Escape');
      await expect.poll(() => page.evaluate(() => location.hash)).toBe('#/leaders/handbook');
    });
  }

  test('الكتاب الأم: نسخة PDF من «إجراءات ▾»، وEsc داخل نافذة القارئ تغلقها وحدها، والرجوع من ملء الشاشة يعود إلى اللوحة', async ({ page }) => {
    await setup(page, '#/leaders/book');
    await page.getByRole('button', { name: /^إجراءات/ }).click();
    await page.getByRole('menuitem', { name: 'نسخة PDF' }).click();
    await expect(page.getByRole('dialog', { name: 'نسخة PDF' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'نسخة PDF' })).toHaveCount(0);
    await expect.poll(async () => await page.evaluate(() => location.hash)).toBe('#/leaders/book');
    await page.getByRole('button', { name: 'ملء الشاشة' }).click();
    await page.getByRole('button', { name: 'رجوع إلى لوحة الإدارة' }).click();
    await expect.poll(() => page.evaluate(() => location.hash)).toBe('#/leaders/handbook');
  });

  // المرحلة 3 من تصور الكتب: كتاب الإدارة على قارئ كتاب القائد، وكل وظائف المراجعة باقية فيه
  test('كتاب الإدارة مفتوح: يُقلب بلوحة المفاتيح، ويُبحث فيه، ويُعلَّق على قسم ومقطع، ويُقرأ بمستوى', async ({ page }) => {
    const md = ['المدخل', 'الخلاصة'].map((t) => `## ${t}\n\n${Array(9).fill(PARA).join('\n\n')}`).join('\n\n') + `\n\n::: min=advanced\nفقرة للمستوى المتقدم وحده.\n:::`;
    const chapters = [{ ...chapter('a1', 'milestone', 'تمهيد المعالم'), md }, chapter('b1', 'impact', 'تمهيد الأثر')];
    const quote = 'نقطة قرار يقف عندها الفريق ليسأل';
    const note = { id: 'n1', module_id: id('a1'), section: 'المدخل', quote, body: 'مثال أقرب', author_name: 'د. سارة', author_role: 'لجنة المحتوى', author_kind: 'expert', status: 'open', replies: [], created_at: '2026-11-20T10:00:00Z' };
    const calls = await setup(page, '#/leaders/book', { size: { width: 1440, height: 900 }, extra: { 'admin.book': { ...book, chapters, comments: [note], counts: { total: 1, byModule: { [id('a1')]: 1 }, bySection: { [`${id('a1')}|المدخل`]: 1 } } } } });
    await page.locator('.toc-ch', { hasText: 'تمهيد المعالم' }).click();
    await expect(page.locator('.bt-2')).toBeVisible();
    // التعليق عند جملته في هامش الصفحة، وعدده بجانب عنوان قسمه
    await expect(page.locator('.bt-x .bn-ask').first()).toBeVisible();
    await expect(page.locator('.ob-h').first()).toHaveText('1');
    await expect(page.locator('.ob-tier')).toContainText('فقرة للمستوى المتقدم وحده.');
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('.br-pg')).toContainText('2 من');
    await page.keyboard.press('ArrowRight');
    // تعليق جديد على فقرة مختارة
    await page.locator('.bt-x p').nth(1).click();
    await page.getByRole('toolbar', { name: 'أدوات المقطع' }).getByRole('button', { name: 'علّق على المقطع' }).click();
    const thread = page.getByRole('dialog', { name: 'التعليقات' });
    await expect(thread).toContainText('المدخل');
    await thread.locator('textarea').fill('ملاحظة على المقطع');
    await thread.getByRole('button', { name: /^(علّق|أرسل|أضف)/ }).click();
    await expect.poll(() => calls.find((c) => c.action === 'admin.book-comment')).toMatchObject({ module_id: id('a1'), section: 'المدخل', body: 'ملاحظة على المقطع' });
    expect(calls.find((c) => c.action === 'admin.book-comment').quote).toContain('نقطة قرار');
    await page.keyboard.press('Escape');
    // أدوات القسم من زره، وEsc يغلق اللوحة وحدها
    await page.locator('.ob-h').first().click();
    await expect(page.getByRole('dialog', { name: 'المدخل' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => location.hash)).toContain('#/leaders/book');
    // المستوى يخفي ما خُص بغيره
    await page.getByRole('button', { name: 'إعدادات القراءة' }).click();
    await page.getByRole('radiogroup', { name: 'اعرض الكتاب كما يراه مستوى' }).getByRole('radio', { name: 'تأسيسي' }).check();
    await page.keyboard.press('Escape');
    await expect(page.locator('.ob-tier')).toHaveCount(0);
    await page.getByRole('button', { name: 'اعرض كل المستويات' }).click();
    // البحث يفتح الموضع في باب آخر
    await page.locator('.br-bar').getByRole('button', { name: 'ابحث' }).click();
    await page.getByRole('searchbox', { name: 'بحث في الكتاب' }).fill('تمهيد الاثر');
    await page.locator('.br-hits button').first().click();
    await expect(page.locator('.ob h1')).toHaveText('تمهيد الأثر');
    // ختام الباب بعد آخر صفحة
    for (let i = 0; i < 6 && !(await page.locator('.ob-end').count()); i += 1) { await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(60); }
    await expect(page.getByRole('region', { name: 'ختام الباب' })).toBeVisible();
    await noOverflow(page);
  });

  test('البريد: أربعة تبويبات بروابطها، والقواعد صفحة منه بمجموعات تُطوى وإعداداتها الجاهزة', async ({ page }) => {
    await setup(page, '#/leaders/mailcenter');
    const tabs = page.getByRole('tablist', { name: 'أقسام البريد' });
    await expect(tabs.getByRole('tab')).toHaveText(['الحالة', /^لم تصل/, 'رحلة كل رسالة', 'أرسل تنبيهًا']);
    await expect(tabs.getByRole('tab', { name: 'الحالة' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('heading', { name: 'رسالة لم تصل إلى أحد؟' })).toBeVisible();
    await expect(page.locator('[data-section="routing"]')).toHaveCount(0);
    await page.getByRole('button', { name: 'قواعد التنبيهات' }).click();
    await expect.poll(() => page.evaluate(() => location.hash)).toBe('#/leaders/mailcenter/routing');
    await expect(page.locator('[data-section="routing"]')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'رسالة لم تصل إلى أحد؟' })).toHaveCount(0);
    await expect(page.getByRole('radiogroup', { name: 'الإعداد الجاهز' }).getByRole('radio')).toHaveCount(3);
    // الطي بالفئة: مطوية بمجموعها، وفتحها يظهر صفوفها وحدها
    const sec = page.getByRole('button', { name: /الأمان والخصوصية/ });
    await expect(sec).toHaveAttribute('aria-expanded', 'false');
    const before = await page.locator('[data-event]').count();
    await sec.click();
    await expect(sec).toHaveAttribute('aria-expanded', 'true');
    await expect.poll(async () => await page.locator('[data-event]').count()).toBeGreaterThan(before);
    await sec.click();
    await expect(page.locator('[data-event]')).toHaveCount(before);
    // الرابط المباشر، والأسهم بين التبويبين
    await page.goto(`${BASE}#/leaders/mailcenter/routing`);
    await page.reload();
    await expect(page.locator('[data-section="routing"]')).toBeVisible();
    await expect(page.getByRole('tab')).toHaveText(['الإدارة', 'المشاركون', 'الخبراء']);
    await page.locator('#adm-main').getByRole('button', { name: 'البريد', exact: true }).click();
    await expect.poll(() => page.evaluate(() => location.hash)).toBe('#/leaders/mailcenter');
    await page.getByRole('tab', { name: 'رحلة كل رسالة' }).click();
    await page.getByRole('tab', { name: 'رحلة كل رسالة' }).press('ArrowLeft');
    await expect(page.getByRole('tab', { name: 'أرسل تنبيهًا' })).toHaveAttribute('aria-selected', 'true');
    await expect.poll(() => page.evaluate(() => location.hash)).toBe('#/leaders/mailcenter/send');
    await page.getByRole('tab', { name: 'أرسل تنبيهًا' }).press('ArrowLeft');
    await expect(page.getByRole('tab', { name: 'الحالة' })).toHaveAttribute('aria-selected', 'true');
    await expect.poll(() => page.evaluate(() => location.hash)).toBe('#/leaders/mailcenter');
    await page.getByRole('tab', { name: 'الحالة' }).press('ArrowLeft');
    await expect(page.getByRole('tab', { name: /^لم تصل/ })).toHaveAttribute('aria-selected', 'true');
    await expect.poll(() => page.evaluate(() => location.hash)).toBe('#/leaders/mailcenter/lost');
    await page.getByRole('tab', { name: /^لم تصل/ }).press('ArrowRight');
    await expect.poll(() => page.evaluate(() => location.hash)).toBe('#/leaders/mailcenter');
    await shot(page, 'mail-tabs');
  });

  test('«البريد» على 390: التبويبات بلا تمرير أفقي', async ({ page }) => {
    await setup(page, '#/leaders/mailcenter/routing', { size: { width: 390, height: 844 } });
    await expect(page.locator('[data-section="routing"]')).toBeVisible();
    await noOverflow(page);
  });

  test('ملفات المشاركين: J وK بين الملفات لا داخل الحقول، والرجوع يعيد موضع القائمة وتركيز الصف', async ({ page }) => {
    await setup(page, '#/leaders/participants?view=approval', { size: { width: 1280, height: 700 } });
    const row = page.locator('tr[data-pid="p30"]');
    await row.scrollIntoViewIfNeeded();
    const y = await page.evaluate(() => window.scrollY);
    expect(y).toBeGreaterThan(200);
    await row.click();
    await expect(page.locator('#pf-name').first()).toHaveText('مشارك رقم 30');
    await page.keyboard.press('KeyJ');
    await expect(page.locator('#pf-name').first()).toHaveText('مشارك رقم 31');
    await page.keyboard.press('KeyK');
    await expect(page.locator('#pf-name').first()).toHaveText('مشارك رقم 30');
    // داخل حقل نص: J حرف لا تنقل. الملف لا حقل فيه الآن، فيُضاف حقل اختبار داخل .pf-main ليُختبر الحارس فعلًا لا يُتخطى بصمت
    await page.locator('.pf-main').first().evaluate((m) => { const t = document.createElement('textarea'); t.dataset.e2eField = '1'; m.prepend(t); });
    const field = page.locator('.pf-main textarea[data-e2e-field]');
    await expect(field).toBeVisible();
    await field.focus();
    await page.keyboard.press('KeyJ');
    await expect(page.locator('#pf-name').first()).toHaveText('مشارك رقم 30');
    await field.blur();
    await page.goBack();
    await page.goBack();
    await page.goBack();
    await expect(page.locator('tr[data-pid="p30"]')).toBeFocused();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(y - 40);
  });

  test('طلبات التواصل على الشاشة العريضة: الرسالة بجوار القائمة تتبع النقر، بلا نافذة حاجبة', async ({ page }) => {
    await setup(page, '#/contacts');
    const list = page.getByRole('complementary', { name: 'قائمة الطلبات' });
    await list.getByText('ريم السالم').click();
    await expect(page.getByRole('article', { name: /ريم السالم/ })).toContainText('نرغب في تسجيل عشرين من قادتنا');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await list.getByText('فهد العتيبي').click();
    await expect(page.getByRole('article', { name: /فهد العتيبي/ })).toContainText('سؤال عن مقياس الجاهزية');
    await expect(page.getByRole('article')).toHaveCount(1);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await noOverflow(page);
    await shot(page, 'contacts-pane');
  });

  test('طلبات التواصل على 390: النقر يفتح العرض الكامل بالرسالة، وبلا تمرير أفقي', async ({ page }) => {
    await setup(page, '#/contacts', { size: { width: 390, height: 844 } });
    await expect(page.getByRole('list', { name: 'الطلبات' }).getByText('ريم السالم')).toBeVisible();
    await expect(page.getByRole('article')).toHaveCount(0);   // القائمة وحدها حتى يُختار طلب
    await page.getByText('ريم السالم').first().click();
    const dlg = page.getByRole('dialog', { name: 'تفاصيل طلب ريم السالم' });
    await expect(dlg).toContainText('نرغب في تسجيل عشرين من قادتنا');
    await page.keyboard.press('Escape');
    await expect(dlg).toHaveCount(0);
    await noOverflow(page);
  });
});
