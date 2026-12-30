// تحسينات الجوال (2026-12-01): شريط الحفظ مضغوط فوق شريط التبويب، وفتح الفصل لا يخفي عنوانه تحت شريط «الفصل n من N»،
// و«يحتاج تدخلك» في أول شاشة لبوابة الجهة، والشهادة بعرض الشاشة بأزرار واضحة. الخلفية مُحاكاة.
import { test, expect, devices } from '@playwright/test';
import { openRow } from './doc-rows.js';

const APP = 'http://localhost:4304/';
const { defaultBrowserType: _ignored, ...IPHONE } = devices['iPhone 14'];
const NARROW = { viewport: { width: 360, height: 780 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };

const S = (id, key, title, dimension, extra = {}) => ({ id, key, title, icon: '◆', dimension, complete: false, missing: 2, status: null, ...extra });
const SECTIONS = [
  S('m1', 'initiative-charter', 'بطاقة المبادرة', 'milestone', { complete: true, missing: 0, status: 'draft' }),
  S('m2', 'options-analysis', 'المبرر والبدائل', 'impact', { status: 'draft' }),
  S('m3', 'benefits-register', 'سجل المنافع', 'impact'),
  S('m4', 'raid', 'سجل المخاطر والافتراضات والاعتماديات', 'milestone'),
];
const CERT = { serial: 'MI-LDR-2026-TEST01', name_ar: 'سارة الأحمد', name_en: 'Sara', issued_at: '2026-11-30T10:00:00Z', hours: 30, program_ar: 'برنامج القادة', verify_url: 'https://leaders.example/v/x' };

function participant({ cert = null } = {}) {
  const me = {
    success: true,
    participant: { id: 'p1', full_name: 'سارة الأحمد', email: 'sara@x.sa', status: cert ? 'completed' : 'enrolled', name_confirmed: true },
    profile: { full_name: 'سارة الأحمد', approved: true, level: 'beginner', track: { title: 'مسار التنفيذ المؤثر' }, work_scope: 'project' },
    journey: [['profile', 'الملف الشخصي', 'admission', 'done'], ['assessment', 'تحديد المستوى', 'admission', 'done'], ['training', 'التدريب', 'qualification', 'active']]
      .map(([key, title_ar, phase, status]) => ({ key, title_ar, phase, status, items: [], done: 0, total: 0 })), progress: 80, passkeys: 1, prompt_passkey: false,
  };
  return (b) => {
    switch (b.action) {
      case 'me': return me;
      case 'capstone.get': return {
        success: true, initiative: 'موعد أول أقرب', scope: 'project', scope_title: 'مشروع', level: 'beginner', track: null,
        capstone: { status: 'draft', status_title: 'قيد البناء', summary: '' }, sections: SECTIONS, checks: [], readiness: 20, ready_min: 80,
        card: { state: 'approved', sla: 'يومي عمل' }, can_submit: false, blocker: 'فصول لم تكتمل', rubric: [], examples: { doc: false },
      };
      case 'models.get': {
        const s = SECTIONS.find((x) => x.id === b.id);
        return { success: true, model: { id: s.id, key: s.key, dimension: s.dimension, title_ar: s.title, points: 20, min_level: 'beginner', level: 'beginner',
          fields: [{ key: 'goal', label: 'الهدف', type: 'textarea', required: true }, { key: 'items', type: 'table', label: 'البنود', required: true, columns: ['الوصف', 'خط الأساس'] }] },
        submission: { status: 'draft', answers: {} }, initiative: 'موعد أول أقرب', imports: {}, capstone: { status: 'draft', locked: false } };
      }
      case 'models.save': return { success: true, submission: { status: 'draft', answers: b.answers } };
      case 'certificate': return { success: true, certificate: cert };
      default: return { success: true };
    }
  };
}

async function signIn(page, reply) {
  await page.route(/functions\/v1\/leaders-api/, (r) => r.fulfill({ json: reply(JSON.parse(r.request().postData() || '{}')) }));
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_write_view', 'full'); localStorage.setItem('mi_leaders_session', 'tok-mpol-000000000000000000000'); });
  await page.goto(APP);
}

async function openChapterFromSpine(page) {
  await page.getByRole('button', { name: 'مبادرتي' }).first().click();
  // على الهاتف: «الفصول» في الشريط أعلى الصفحة يفتح خط الوثيقة، ومنه يُختار الفصل
  await openRow(page, 'chapters');
  await page.getByRole('complementary', { name: 'خط الوثيقة' }).getByRole('button', { name: /المبرر والبدائل/ }).first().click();
  await expect(page.getByTestId('save-bar')).toBeVisible();
  await page.waitForTimeout(400);
}

for (const [name, dev] of [['iPhone 14', IPHONE], ['360px', NARROW]]) {
  test.describe(name, () => {
    test.use(dev);

    test('شريط الحفظ مضغوط (≤ 120px) وأزراره لا تقل عن 44px، وحالة الحفظ ظاهرة', async ({ page }) => {
      await signIn(page, participant());
      await openChapterFromSpine(page);
      const bar = page.getByTestId('save-bar');
      // في أثناء الكتابة: الحقل في وسط الشاشة والشريط ثابت فوق شريط التبويب
      await page.locator('.wsheet .mf').first().evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await page.waitForTimeout(200);
      const h = await bar.evaluate((el) => el.offsetHeight);
      expect(h).toBeLessThanOrEqual(120);
      await expect(bar.getByTestId('save-state')).toBeVisible();
      for (const b of await bar.locator('button:visible').all()) {
        const r = await b.boundingBox();
        expect(r.height, await b.innerText()).toBeGreaterThanOrEqual(44);
      }
      // شريط الحفظ فوق شريط التبويب لا يتداخلان
      const barBox = await bar.boundingBox();
      const tab = await page.locator('.tabbar').boundingBox();
      expect(barBox.y + barBox.height).toBeLessThanOrEqual(tab.y + 1);
    });

    test('فتح الفصل من خط الوثيقة: يبدأ من أعلاه وسطر «الفصل n من N» فيه ظاهر لا تحت الشريط، وأول حقل لا يُغطّى حين يُنتقل إليه', async ({ page }) => {
      await signIn(page, participant());
      await page.getByRole('button', { name: 'مبادرتي' }).first().click();
      // المشارك نزل في صفحة الوثيقة قبل أن يفتح الفصول (الحالة التي كان يُفتح فيها الفصل من منتصفه)
      await page.mouse.wheel(0, 900); await page.waitForTimeout(200);
      await openChapterFromSpine(page);
      const sp = await page.locator('.sp-bar').boundingBox();
      const where = await page.locator('[data-chapter-where]').boundingBox();
      expect(where.y).toBeGreaterThanOrEqual(sp.y + sp.height);
      expect(where.y + where.height).toBeLessThanOrEqual(page.viewportSize().height);
      const field = page.locator('.wsheet .mf').first();
      await field.evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await page.waitForTimeout(200);
      const sp2 = await page.locator('.sp-bar').boundingBox();
      const label = await field.locator('label').first().boundingBox();
      expect(label.y).toBeGreaterThanOrEqual(sp2.y + sp2.height);
    });

    test('الشهادة على الجوال: بعرض الشاشة بلا تمرير أفقي، وأزرار التحميل والطباعة ≥ 44px، وتلميح التكبير', async ({ page }) => {
      await signIn(page, participant({ cert: CERT }));
      const pop = page.context().waitForEvent('page');
      await page.getByRole('button', { name: 'اعرض الشهادة' }).click();
      const win = await pop;
      await expect(win.locator('[data-act="pdf"]')).toBeVisible();
      await expect(win.locator('[data-cert-hint]')).toBeVisible();
      const m = await win.evaluate(() => ({ vw: innerWidth, sw: document.documentElement.scrollWidth, page: document.querySelector('.page').getBoundingClientRect().width }));
      expect(m.vw, 'عرض الجهاز لا عرض الصفحة المطبوعة').toBeLessThan(500);
      expect(m.sw).toBeLessThanOrEqual(m.vw + 1);
      expect(m.page).toBeLessThanOrEqual(m.vw);
      expect(m.page).toBeGreaterThan(m.vw * 0.85);
      for (const act of ['pdf', 'print']) expect((await win.locator(`[data-act="${act}"]`).boundingBox()).height).toBeGreaterThanOrEqual(44);
    });
  });
}

// بوابة الجهة على iPhone 14: ما ينتظر المسؤول في أول شاشة وقبل الأرقام (الترتيب المعتمد للهاتف، المطلوب من الجهة أولًا)
const ORG_ME = { success: true, consent_needed: false, coordinator: { full_name: 'منسقة' }, org: { name: 'وزارة التجربة والتطوير المؤسسي' } };
const day = (n) => new Date(Date.now() - n * 864e5).toISOString();
const orgDash = {
  success: true, org: { name: 'وزارة التجربة والتطوير المؤسسي', seats: 20 }, permissions: { list: true, scores: false, contact: false, export: false, activity: true },
  kpis: { total: 4, joined_week: 1, active_week: 1, approved: 2, completed: 0, avg_progress: 20, seats_used: 4, seats_waiting: 1 }, funnel: { registered: 4, approved: 2 }, by_track: {}, by_via: {},
  participants: [
    { id: 'p1', full_name: 'سارة الأحمد', status: 'enrolled', stage: 'التدريب', progress: 40, last_login_at: day(1) },
    { id: 'p2', full_name: 'عمر الزهراني', status: 'enrolled', stage: 'التأهيل', progress: 30, last_login_at: day(20) },
    { id: 'p3', full_name: 'ليلى القحطاني', status: 'registered', stage: 'التأهيل', progress: 5, last_login_at: day(2) },
  ],
  impact: null, outcomes: null, initiatives: [],
  // مقيّم ينتظر التأكيد ومقعد ينتظر القرار: وهي الحالة الأثقل على أول شاشة
  raters_pending: [{ id: 'r1', participant_id: 'p1', participant: 'سارة الأحمد', email: 'boss@gmail.com', full_name: 'خالد', relation_ar: 'المدير المباشر', phase: 'pre', flags_ar: ['بريد عام'] }],
};

test.describe('بوابة الجهة على iPhone 14', () => {
  test.use(IPHONE);
  test('عنوان ما ينتظر المسؤول في أول شاشة دون تمرير، وقبل الأرقام', async ({ page }) => {
    await page.route(/functions\/v1\/leaders-api/, (r) => {
      const a = JSON.parse(r.request().postData() || '{}').action;
      return r.fulfill({ json: a === 'coord.me' ? ORG_ME : a === 'coord.dashboard' ? orgDash : { success: true } });
    });
    await page.addInitScript(() => localStorage.setItem('mi_leaders_coord_session', 'c'.repeat(40)));
    await page.goto(APP + 'org');
    const waits = page.locator('#ra-h'), figures = page.getByTestId('org-kpis');
    await expect(waits).toBeInViewport({ ratio: 1 });
    await expect(figures).toBeVisible();
    // الترتيب في الصفحة نفسها لا في الشكل وحده، فيقرؤه قارئ الشاشة كما يُرى
    await expect.poll(() => waits.evaluate((e) => !!(e.compareDocumentPosition(document.querySelector('[data-testid="org-kpis"]')) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
    await expect.poll(() => waits.evaluate((e) => e.getBoundingClientRect().bottom <= document.querySelector('[data-testid="org-kpis"]').getBoundingClientRect().top)).toBe(true);
  });
});
