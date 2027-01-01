// جهة كل بند ودفعته في بوابة الخبير، ومرشح الدفعة لكل الأنواع (?cohort=) بأعداده وبقائه بعد الرجوع، وواجهة المحكّم بالاسم المحايد.
// على الحاسوب والهاتف. الخلفية مُحاكاة. لقطات للمراجعة بمتغير EA_SHOTS وحده
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { blindJudgeDoc } from '../supabase/functions/leaders-api/blind-doc.js';
import { BLIND_AR, PANEL_AR, STAFF_MESSAGES_TEXT, XP_QUEUE_AR, XP_SCOPE_AR } from '../supabase/functions/leaders-api/labels.js';
import { stageTitle } from '../leaders-app/src/xp-stage.js';
import { SECOND_AR } from '../supabase/functions/leaders-api/capstone-second.js';
import { openFilter } from './support/xp-rows.js';

const PORTAL = 'http://localhost:4304/x';
const SHOTS = process.env.EA_SHOTS;
if (SHOTS) test.use({ deviceScaleFactor: 2 });
const shot = async (page, name, fullPage = true) => { if (!SHOTS) return; await page.waitForTimeout(400); await page.screenshot({ path: `${SHOTS}/${name}-${page.viewportSize().width}.png`, fullPage }); };
const ago = (d) => new Date(Date.now() - d * 864e5).toISOString();
const HZ = { org_id: 'o1', org_name: 'هيئة الأفق للخدمات', cohort_id: 'cA', cohort_name: 'دفعة الرياض' };
const SEA = { org_id: 'o2', org_name: 'شركة البحر الأحمر للتشغيل', cohort_id: 'cB', cohort_name: 'دفعة جدة' };
const ONE = { org_id: null, org_name: null, cohort_id: 'cB', cohort_name: 'دفعة جدة' };
const who = (full_name) => ({ full_name, organization_name: 'ما كتبه المشارك', is_test: false });
const CARD = { key: 'initiative-charter', title_ar: 'بطاقة المبادرة', fields: [{ key: 'goal', label: 'الهدف' }] };
const reviews = {
  success: true, advisor: true, supervisor: false,
  items: [
    { id: 'g1', participant_id: 'p1', status: 'submitted', submitted_at: ago(9), participants: who('خالد العتيبي'), learning_models: CARD, ...HZ },
    { id: 'g2', participant_id: 'p2', status: 'submitted', submitted_at: ago(1), participants: who('منى الزهراني'), learning_models: CARD, ...ONE },
    { id: 'r1', participant_id: 'p1', status: 'submitted', submitted_at: ago(2), participants: who('خالد العتيبي'), learning_models: { key: 'milestone-register', title_ar: 'سجل المعالم' }, ...HZ },
  ],
  capstones: [{ participant_id: 'p3', status: 'submitted', submitted_at: ago(2), revisions: 1, participants: who('ريم القحطاني'), ...SEA }],
  team_items: [], to_read: 0, to_decide: 0, team_finals: [{ participant_id: 'p4', submitted_at: ago(1), participants: who('ناصر الشهري'), ...HZ }],
  gates_total: 2, gates_counted: 2, gates_late: 1, gates_late_counted: 1, capstones_total: 1, capstones_counted: 1, capstones_late: 0, capstones_late_counted: 0, queue_total: 3, queue_counted: 3,
  read_total: 1, read_shown: 1, read_counted: 1, core_updates_counted: 0, core_updates_late_counted: 0, card_reopens_counted: 1, card_reopens_late_counted: 0, f360_counted: 0, f360_late_counted: 0,
  cohorts: [{ id: 'cA', name: 'دفعة الرياض' }, { id: 'cB', name: 'دفعة جدة' }],
  scopes: [{ ...HZ, card: 1, card_all: 1, card_late: 1, card_late_all: 1, reading: 1, reading_all: 1, final: 1, final_all: 1 }, { ...ONE, card: 1, card_all: 1 }, { ...SEA, doc: 1, doc_all: 1, card_reopen: 1, card_reopen_all: 1 }],
};
const dashboard = {
  success: true, expert: { full_name: 'د. سارة الحربي', title: 'مستشارة', roles: ['advisor'], bio: 'خبرة', weekly_hours: 4, dimensions: ['impact'], levels: ['beginner'] },
  stats: { hours: 2, participants: 5, attended: 1, upcoming: 1, no_show: 0 }, rating: { count: 0, min: 5 }, criteria: {}, advisor_cohorts: [{ id: 'cA', name: 'دفعة الرياض' }, { id: 'cB', name: 'دفعة جدة' }],
  requests: [{ id: 'o1', status: 'offered', role_ar: 'موجّه', participant: { name: 'نورة السالم' }, independent: true, expires_at: new Date(Date.now() + 30 * 36e5).toISOString() }],
  sessions: [
    { id: 'ss1', status: 'attended', to_rate: true, participant: 'ليلى الدوسري', participant_id: 'p5', starts_at: ago(2), ends_at: ago(2), ...SEA },
    { id: 'ss3', status: 'booked', participant: 'منى الزهراني', participant_id: 'p2', starts_at: ago(-3), ends_at: ago(-3.05), ...ONE },
    { id: 'ss2', status: 'booked', participant: 'خالد العتيبي', participant_id: 'p1', starts_at: ago(-2), ends_at: ago(-2.05), join_url: 'https://meet.example.test/a', ...HZ },
  ],
  groups: [{ id: 'gg1', title: 'مراجعة خطط المعالم', cohort: 'دفعة الرياض', cohort_id: 'cA', orgs: ['أفراد', 'هيئة الأفق للخدمات'], starts_at: ago(-1), ends_at: ago(-1.05), count: 6, attended: 0, no_show: 0, sheet: false }],
  assignments: [], queue: {
    items: [
      { type: 'card', key: 'card_reopen', n: 1, participant_id: 'p6', name: 'هند المطيري', since: ago(1), is_test: false, text: 'طلب تعديل بطاقة معتمدة بانتظار قرارك في ملفه', ...SEA },
      { type: 'gate', key: 'rubric', n: 2, participant_id: 'p1', name: 'خالد العتيبي', since: ago(3), is_test: false, text: '2 مَعلم منجز بلا تقييم بالمعيار', ...HZ },
    ], by_key: { card_reopen: 1, rubric: 2 }, by_type: {}, total: 3, stuck: [], idle: [{ participant_id: 'p5', name: 'ليلى الدوسري', days: 9, mentor: true, ...SEA }], per: {}, participants_waiting: 2, raters: 0, raters_by: {},
  },
};
const J = [{ id: 'a1', version_id: 'v1', cohort_id: 'cA', name: 'مشارك 312', cohort: 'دفعة الرياض', state: 'open', due_date: ago(-6), no_conflict: false },
  { id: 'a2', version_id: 'v2', cohort_id: 'cB', name: 'مشارك 748', cohort: 'دفعة جدة', state: 'open', due_date: ago(1), overdue: true, no_conflict: false }];
const RUBRIC = [{ key: 'case', title: 'وضوح المسوّغ والبدائل', anchors: ['1', '2', '3', '4'] }, { key: 'plan', title: 'واقعية الخطة', anchors: ['1', '2', '3', '4'] }];
const FULL = JSON.parse(readFileSync('e2e/initiative-doc-fixture.json', 'utf8'));
const DOC = { ...FULL, review_levels: { frameworks: [{ dimension: 'impact', criteria: RUBRIC }], chapters: FULL.sections.map((s) => ({ key: s.key, title: s.title, dimension: s.dimension })) } };
const panel = {
  panel_calls: { success: true, calls: [] },
  panel_items: { success: true, items: J, total: 2, page: 1, pages: 1, progress: { total: 2, done: 0, open: 2, late: 1, text: 'سلّمت 0 من 2' }, cohorts: [{ id: 'cA', name: 'دفعة الرياض', open: 1, late: 0 }, { id: 'cB', name: 'دفعة جدة', open: 1, late: 1 }], summaries: [] },
  second: { success: true, items: [{ id: 'so1', name: 'مشارك 529', independent: true, due_date: ago(-4), at: ago(1) }] },
};

async function mount(page, over = {}, dash = {}) {
  const calls = [];
  const pl = { reviews, participants: { success: true, items: [], cohorts: [] }, sus: { success: true, ready: true, due: false }, second: { success: true, items: [] },
    peers: { success: true, advisor: true, cohorts: [{ name: 'دفعة الرياض', supervision_ar: 'مراجعة' }], pending: 1, items: [{ id: 'pr1', status: 'open', pending: 1, author: 'سعد الغامدي', cohort: 'دفعة الرياض', source_ar: 'الأثر', target_team_ar: 'المعالم', at: ago(1), text: 'كيف أقيس خط الأساس؟', answers: [{ id: 'an1', status: 'pending', status_ar: 'بانتظار التأكيد', author: 'زميل', text: 'ابدأ بمتوسط ثلاثة أشهر' }], ...HZ }] },
    returned: { success: true, total: 1, items: [{ kind: 'doc', id: 'p7', participant_id: 'p7', name: 'فهد السبيعي', at: ago(4), note: 'وضّح المستهدف', ...HZ }] }, ...over };
  const d = { ...dashboard, ...dash };
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    if (b.action === 'xp.dashboard') return route.fulfill({ json: b.lite ? d : { ...d, preload: pl } });
    if (over.page && b.action === 'xp.reviews') { const json = over.page(b); if (json) return route.fulfill({ json }); }
    if (b.action === 'xp.panel-items') return route.fulfill({ json: { ...pl.panel_items, items: (pl.panel_items?.items || []).filter((x) => !b.cohort || x.cohort_id === b.cohort) } });
    const json = { 'xp.reviews': b.part === 'queue' ? { ...pl.reviews, part: 'queue', items: pl.reviews.items.filter((x) => x.learning_models.key === CARD.key) } : pl.reviews, 'xp.participants': pl.participants, 'xp.peer-list': pl.peers, 'xp.second-opinions': pl.second, 'xp.panel-calls': pl.panel_calls || { success: true, calls: [] }, 'xp.returned-mine': pl.returned,
      'xp.queue': { success: true, queue: d.queue }, 'xp.workshops': { success: true, sessions: [] }, 'xp.f360': pl.f360 || { success: true, approvals: [], reports: [] },
      'xp.messages': pl.messages || { success: true, unread: 0, muted: [], categories: [], items: [] },
      'xp.card': { success: true, state: 'open', item: { ...reviews.items[0], fields: CARD.fields, answers: { goal: 'خفض زمن الانتظار إلى يوم واحد' } } },
      'xp.capstone-doc': { success: true, doc: { ...DOC, meta: { ...DOC.meta, participant: { name: 'ريم القحطاني' } } }, changes: null, rubric: RUBRIC, ...SEA },
      'xp.capstone-journey': { success: true, rubric: [], journey: { items: [], baseline: null, options: [] }, compare: null },
      'xp.panel-open': { success: true, id: b.id, name: 'مشارك 312', state: 'open', due_date: ago(-6), doc: blindJudgeDoc(DOC, 'مشارك 312'), rubric: RUBRIC, mine: null },
      'xp.second-opinion': { success: true, id: 'so1', name: 'مشارك 529', due_date: ago(-4), doc: blindJudgeDoc(DOC, 'مشارك 529', { cohort: false }), rubric: RUBRIC },
      'xp.participant': { success: false, message: 'غير متاح في هذا الاختبار' } }[b.action];
    return route.fulfill({ json: json || { success: true } });
  });
  await page.addInitScript(() => localStorage.setItem('mi_leaders_expert_session', 'x'.repeat(40)));
  return calls;
}
const chip = (page, name) => page.getByTestId('xp-cohort-filter').getByRole('radio', { name, exact: true });
// الجهات: صف الماسات على الحاسوب، وتحت «تصفية» على الهاتف
const orgPicks = (page) => page.getByTestId(page.viewportSize().width > 620 ? 'xp-stage-orgs' : 'xp-filter-orgs').getByRole('button');
const all = (page) => page.getByRole('radiogroup', { name: 'نوع العمل' }).getByRole('radio').first();
// العدد مرة واحدة: مع «الكل» على الحاسوب، وفي العنوان الكبير على الهاتف
const total = async (page, n) => {
  if (page.viewportSize().width > 620) return expect(all(page)).toHaveText(`الكل ${n}`);
  await expect(all(page)).toHaveText('الكل');
  await expect(page.getByTestId('xp-stage-title')).toHaveText(stageTitle({ total: n, decisionsOnly: false }).join(' '));
};
// الهاتف: الوثيقة أولًا، والتقييم بزر «ابدأ التقييم»
const rate = async (page) => { if (page.viewportSize().width <= 620) await page.getByTestId('blind-start').click(); };
const flat = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test.describe(`${vp.width}`, () => {
    test.beforeEach(async ({ page }) => page.setViewportSize(vp));

    test('كل صف يقول الجهة والدفعة، ومن لا جهة له «أفراد»، والعرض بلا جهة', async ({ page }) => {
      await mount(page, panel);
      await page.goto(PORTAL);
      const row = (k) => page.locator(`[data-xp-row="${k}"] [data-testid="xp-scope"]`);
      await expect(row('gate:g1')).toHaveText('هيئة الأفق للخدمات · دفعة الرياض');
      await expect(row('gate:g2')).toHaveText('أفراد · دفعة جدة');
      await expect(row('doc:p3')).toHaveText('شركة البحر الأحمر للتشغيل · دفعة جدة');
      await expect(row('final:p4')).toHaveText('هيئة الأفق للخدمات · دفعة الرياض');
      for (const k of ['gate:g1', 'gate:g2', 'doc:p3', 'final:p4']) { const b = await row(k).boundingBox(); expect(b.width > 60 && b.height > 10, k).toBe(true); }
      for (const k of ['rate:session:ss1', 'rate:rubric:p1']) await expect(page.locator(`[data-inbox-key="${k}"] [data-testid="xp-scope"]`)).toBeVisible();
      // «للقراءة» على الهاتف سطر مطوي
      if (vp.width < 620) await page.locator('details[data-row="reading"] > summary').click();
      await expect(page.locator('[data-xp-group="p1"] [data-testid="xp-scope"]').first()).toBeVisible();
      await expect(page.locator('[data-inbox-key="offer::o1"]')).not.toContainText('دفعة');
      expect(await flat(page)).toBe(true);
      await shot(page, 'inbox');
    });

    test('شاشة البداية: الجهات بعددها، واختيار جهة يقصر الصندوق عليها ويُكتب في العنوان ويبقى بعد التحديث، و«كل الجهات» يعيده، و«ابدأ» يفتح أول بند', async ({ page }) => {
      await mount(page);
      await page.goto(PORTAL);
      const title = page.getByTestId('xp-stage-title');
      await expect(title).toHaveText('عشرة بنود تنتظرك اليوم');
      const orgs = orgPicks(page);
      await openFilter(page);
      await expect(orgs).toHaveCount(4);
      const sum = await orgs.evaluateAll((l) => l.map((b) => { const s = b.querySelector('.sr-only, small').textContent; if (/^\d+$/.test(s)) return Number(s); return /واحد/.test(s) ? 1 : /بندان/.test(s) ? 2 : Number(s.match(/\d+/)[0]); }).reduce((a, b) => a + b, 0));
      expect(sum).toBe(10);
      await orgs.first().click();
      await expect(page).toHaveURL(/[?&]by_org=/);
      await expect(orgs.first()).toHaveAttribute('aria-pressed', 'true');
      await expect(title).toHaveText('هيئة الأفق للخدمات خمسة بنود تنتظرك اليوم');
      const names = page.locator('[data-testid="xp-queue"] .xpp-qrow .xpp-qsub');
      await expect.poll(() => names.evaluateAll((l) => l.length > 0 && l.every((x) => x.parentElement.textContent.includes('هيئة الأفق')))).toBe(true);
      await page.reload();
      await expect(title).toHaveText(/^هيئة الأفق للخدمات/);
      await page.getByTestId('xp-stage-all').click();
      await expect(page).not.toHaveURL(/by_org=/);
      await expect(title).toHaveText('عشرة بنود تنتظرك اليوم');
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
      await page.getByTestId('xp-open-first').click();
      await expect(page.locator('.xpp-focus')).toBeVisible();
    });
    test('اختيار جهة وشريحة نوع قائمة: يعود إلى «الكل» فتظهر بنودها، ولا يبقى الصندوق فارغًا', async ({ page }) => {
      await mount(page);
      await page.goto(PORTAL);
      const orgs = orgPicks(page);
      await openFilter(page);
      await orgs.filter({ hasText: 'بنود مستقلة' }).click();
      await expect(page).toHaveURL(/[?&]k=/);
      await orgs.first().click();
      await expect(page).toHaveURL(/[?&]by_org=/);
      await expect(page).not.toHaveURL(/[?&]k=/);
      await expect(page.locator('[data-testid="xp-queue"] .xpp-qrow').first()).toBeVisible();
    });
    test('مرشح الدفعة: كل الأنواع وأعدادها، والاختيار في العنوان ويبقى بعد فتح ملف والرجوع وبعد التحديث', async ({ page }) => {
      const calls = await mount(page, panel);
      await page.goto(PORTAL);
      // بطاقتان ووثيقة وختامي وطلب تعديل، ورأي ثانٍ، وتحكيمان، وقرين، وعرض، وتقديران بالمعيار وتقدير جلسة
      await total(page, 13);
      await openFilter(page);
      await chip(page, 'دفعة الرياض').click();
      await total(page, 6);
      await expect(page).toHaveURL(/cohort=cA/);
      await expect(page.getByTestId('xp-cohort-outside')).toContainText(XP_SCOPE_AR.outside(2));
      await expect(page.locator('[data-xp-row="gate:g2"], [data-xp-row="doc:p3"], [data-inbox-key="rate:session:ss1"]')).toHaveCount(0);
      await expect(page.locator('[data-inbox-key="offer::o1"]')).toBeHidden();
      await expect(page.locator('[data-inbox-key="peer::pr1"]')).toBeVisible();
      await expect(page.getByTestId('panel-item')).toHaveCount(1);
      await shot(page, 'inbox-cohort');
      await chip(page, 'دفعة جدة').click();
      await total(page, 5);
      await expect(page.locator('[data-xp-row="gate:g1"], [data-inbox-key="peer::pr1"]')).toHaveCount(0);
      await expect(page.getByTestId('panel-item')).toContainText('مشارك 748');
      // ملف ثم رجوع، ثم تحديث: الاختيار وأعداده كما هي
      await page.locator('[data-xp-row="change:card_reopen:p6"]').getByTestId('xp-q-review').click();
      await expect(page).toHaveURL(/\/x\/p\/p6\?.*cohort=cB/);
      await page.goBack();
      // الاختيار على زر «تصفية» وهي مطوية
      if (vp.width < 620) await expect(page.getByTestId('xp-filter-open')).toHaveText('تصفية: دفعة جدة');
      await openFilter(page);
      await expect(chip(page, 'دفعة جدة')).toHaveAttribute('aria-checked', 'true');
      await total(page, 5);
      await page.reload();
      await total(page, 5);
      await page.getByTestId('xp-cohort-outside').getByRole('button').click();
      await total(page, 13);
      await expect(page).not.toHaveURL(/cohort=/);
      expect(calls.filter((c) => c.action === 'xp.dashboard').every((c) => !('cohort' in c))).toBe(true);
      expect(await flat(page)).toBe(true);
    });

    test('دفعة في العنوان لا عمل فيها: يُقال ذلك ولا يُقال إن الصندوق فرغ، ومخرجها ظاهر', async ({ page }) => {
      await mount(page);
      await page.goto(`${PORTAL}?cohort=gone`);
      await expect(page.getByTestId('xp-today-line')).toHaveText(XP_SCOPE_AR.empty);
      await openFilter(page);
      await chip(page, XP_SCOPE_AR.all).click();
      await expect(page.locator('[data-xp-row="gate:g1"]')).toBeVisible();
    });

    test('رأس صفحة القرار وصفحة البطاقة، والجلسات: الجهة والدفعة ظاهرتان', async ({ page }) => {
      await mount(page);
      await page.goto(`${PORTAL}/c/p3`);
      await expect(page.locator('.xd-title').getByTestId('xp-scope')).toHaveText('شركة البحر الأحمر للتشغيل · دفعة جدة');
      await expect(page.locator('.xd-title').getByTestId('xp-scope')).toBeVisible();
      await shot(page, 'decision', false);
      await page.goto(`${PORTAL}/g/g1`);
      await expect(page.locator('.xpp-focus-head').getByTestId('xp-scope')).toHaveText('هيئة الأفق للخدمات · دفعة الرياض');
      await shot(page, 'card');
      await page.goto(`${PORTAL}?view=sessions`);
      await expect(page.locator('[aria-labelledby="xp-sessions"]').getByTestId('xp-scope')).toHaveText(['هيئة الأفق للخدمات · دفعة الرياض', 'أفراد · دفعة جدة']);
      await expect(page.getByTestId('xp-groups')).toContainText('هيئة الأفق للخدمات');
      expect(await flat(page)).toBe(true);
      await shot(page, 'sessions');
      await page.goto(`${PORTAL}?view=people`);
      await expect(page.locator('[aria-labelledby="xp-follow"]').getByTestId('xp-scope')).toBeVisible();
    });

    test('دفعة طابورها بعد الصفحة المحمّلة: «أعد المحاولة» عند التعذّر لا «لا شيء ينتظرك»، ثم يصل، وتغيير الترتيب يطلبه ثانية', async ({ page }) => {
      const many = Array.from({ length: 12 }, (_, i) => ({ ...reviews.items[0], id: `a${i}`, participant_id: `pa${i}`, participants: who(`قائد ${i}`) }));
      const late = { ...reviews.items[1], id: 'far', participants: who('منى الزهراني') };
      const base = { ...reviews, items: many, capstones: [], team_finals: [], gates_total: 13, gates_counted: 13, capstones_total: 0, capstones_counted: 0, queue_total: 13, queue_counted: 13, card_reopens_counted: 0, read_total: 0, read_counted: 0,
        scopes: [{ ...HZ, card: 12, card_all: 12 }, { ...ONE, card: 1, card_all: 1 }] };
      let down = true;
      const asks = [];
      await mount(page, { reviews: base, page: (b) => {
        if (b.part !== 'queue') return base;
        asks.push([b.order, b.offset]);
        if (!b.offset) return { ...base, part: 'queue' };
        return down ? { success: false, message: 'تعذّر الاتصال' } : { ...base, part: 'queue', items: [...many.slice(-2), late] };
      } }, { sessions: [], requests: [], queue: { ...dashboard.queue, items: [], by_key: {}, total: 0, idle: [] } });
      await page.goto(`${PORTAL}?cohort=cB`);
      const partial = page.getByTestId('xp-cohort-partial');
      await expect(partial).toContainText(XP_QUEUE_AR.cohortFailed);
      await expect(page.getByTestId('xp-clear')).toHaveCount(0);
      await expect(page.locator('#xp-reviews')).not.toContainText(XP_QUEUE_AR.emptyDecisions);
      const failedAsks = asks.length;
      down = false;
      await partial.getByRole('button', { name: XP_QUEUE_AR.retry }).click();
      await expect(page.locator('[data-xp-row="gate:far"]')).toBeVisible();
      await expect(partial).toHaveCount(0);
      expect(asks.length).toBe(failedAsks + 1);
      // ترتيب آخر يعيد الصفحة الأولى وحدها، فيُطلب ما بعدها للدفعة المختارة من جديد
      await openFilter(page);
      await chip(page, XP_SCOPE_AR.all).click();
      await page.getByTestId('xp-queue-order').getByRole('radio').nth(1).click();
      await chip(page, 'دفعة جدة').click();
      await expect(page.locator('[data-xp-row="gate:far"]')).toBeVisible();
    });

    test('تعذّرت مواضع البنود: كل العمل يبقى ظاهرًا ومعه «أعد المحاولة»، ثم تعمل التصفية', async ({ page }) => {
      let bad = true;
      const broken = { ...reviews, scopes: undefined, scope_error: true, items: reviews.items.map(({ org_id: _o, org_name: _n, cohort_id: _c, cohort_name: _m, ...x }) => x) };
      await mount(page, { reviews: broken, page: () => (bad ? broken : reviews) });
      await page.goto(`${PORTAL}?cohort=cA`);
      const note = page.getByTestId('xp-cohort-failed');
      await expect(note).toContainText(XP_SCOPE_AR.failed);
      await expect(page.locator('[data-xp-row="gate:g1"]')).toBeVisible();
      await expect(page.locator('[data-xp-row="gate:g2"]')).toBeVisible();
      await expect(page.getByTestId('xp-clear')).toHaveCount(0);
      bad = false;
      await note.getByRole('button', { name: XP_SCOPE_AR.retry }).click();
      await expect(note).toHaveCount(0);
      await expect(page.locator('[data-xp-row="gate:g1"]')).toBeVisible();
      await expect(page.locator('[data-xp-row="gate:g2"]')).toHaveCount(0);
      await expect(page).toHaveURL(/cohort=cA/);
    });

    test('«المحال إليّ» يعدّ الختامي المحال ويُبقي صفه، ويخفي ما لم يُحل', async ({ page }) => {
      const ref = { ...reviews, supervisor: true, team_finals: [{ ...reviews.team_finals[0], referred: true }, { participant_id: 'p8', submitted_at: ago(1), participants: who('سعود البقمي'), ...HZ }] };
      await mount(page, { reviews: ref }, { supervisor: true });
      await page.goto(`${PORTAL}?view=inbox`);
      const f = page.getByTestId('xp-referred-filter');
      await expect(f.getByRole('radio').nth(1)).toContainText('1');
      await f.getByRole('radio').nth(1).click();
      await expect(page.locator('[data-xp-row="final:p4"]')).toBeVisible();
      await expect(page.locator('[data-xp-row="final:p8"], [data-xp-row="gate:g1"]')).toHaveCount(0);
    });

    test('بند من الرسائل يُفتح بلا دفعة مختارة: الاختيار والعنوان يُمسحان معًا', async ({ page }) => {
      await mount(page, { messages: { success: true, unread: 1, muted: [], categories: [], items: [{ id: 'n1', category: 'review', title: 'بطاقة تنتظرك', excerpt: '', ref: 'model:p2:m1', action_until: ago(-3), resolved_at: null, read_at: null, emailed: false, created_at: ago(0) }] } });
      await page.goto(`${PORTAL}?cohort=cA`);
      await expect(page.locator('[data-xp-row="gate:g2"]')).toHaveCount(0);
      await page.goto(`${PORTAL}?cohort=cA&tab=messages`);
      await page.getByTestId(/^(notify-item|msg-wait)$/).getByRole('link', { name: STAFF_MESSAGES_TEXT.expert.waitingGo }).click();
      await expect(page.locator('[data-xp-row="gate:g2"]')).toBeVisible();
      await expect(page).not.toHaveURL(/cohort=/);
      await openFilter(page);
      await expect(chip(page, 'دفعة الرياض')).toHaveAttribute('aria-checked', 'false');
    });

    test('«مشاركوك»: قائمة 360 والمقيّمون المنتظرون يقولان الجهة والدفعة', async ({ page }) => {
      await mount(page, { f360: { success: true, approvals: [{ id: 'c1', participant: 'خالد العتيبي', nominees: [], ...HZ }], reports: [] },
        participants: { success: true, cohorts: [], items: [], raters_pending: [{ id: 'rt1', participant: 'منى الزهراني', participant_id: 'p2', relation_ar: 'مدير', email: 'r@example.test', flags_ar: ['بريد عام'], ...ONE }] } }, { features: { f360: true } });
      await page.goto(`${PORTAL}?view=people`);
      await expect(page.locator('[aria-labelledby="a360-h"]').getByTestId('xp-scope')).toHaveText('هيئة الأفق للخدمات · دفعة الرياض');
      await expect(page.locator('.xpp-person', { hasText: 'r@example.test' }).getByTestId('xp-scope')).toHaveText('أفراد · دفعة جدة');
      expect(await flat(page)).toBe(true);
    });

    test('المحكّم والرأي الثاني: الاسم المحايد في القائمة والنموذج والوثيقة، ولا اسم ولا جهة ولا رقم نسخة في الصفحة', async ({ page }) => {
      await mount(page, panel);
      await page.goto(`${PORTAL}?k=panel`);
      const work = page.getByTestId('panel-work');
      await expect(work.getByTestId('panel-item').first()).toContainText('مشارك 312');
      await expect(work.getByTestId('panel-blind')).toHaveText(BLIND_AR.note);
      await expect(work.getByLabel(PANEL_AR.filters.org)).toHaveCount(0);
      await work.getByTestId('panel-item').first().getByRole('button', { name: PANEL_AR.open }).click();
      await page.getByTestId('panel-coi').getByRole('checkbox').check();
      await page.getByTestId('panel-coi').getByRole('button', { name: PANEL_AR.open }).click();
      await expect(page.getByTestId('blind-doc-split')).toBeVisible({ timeout: 15000 });
      await rate(page);
      await expect(page.getByTestId('panel-judge-form')).toBeVisible({ timeout: 15000 });
      const clean = async (root) => {
        const text = await root.evaluate((el) => [el.innerText, ...[...el.querySelectorAll('iframe')].map((f) => f.contentDocument?.documentElement?.outerHTML || '')].join('\n'));
        for (const v of [FULL.meta.participant.name, FULL.meta.org.name, FULL.meta.host, FULL.meta.sponsor]) expect(text, v).not.toContain(v);
        expect(text).not.toMatch(/MI-CP-\S*-V\d/);
      };
      if (vp.width > 900) await page.waitForFunction(() => !!document.querySelector('[data-testid="blind-doc-split"] iframe')?.contentDocument?.querySelector('[data-sec]'));
      await clean(work);
      expect(await flat(page)).toBe(true);
      await shot(page, 'judge', vp.width < 900);
      const [win] = await Promise.all([page.waitForEvent('popup'), page.getByTestId('panel-judge-form').getByRole('button', { name: /اقرأ الوثيقة/ }).click()]);
      await expect(win.locator('body')).toContainText('مشارك 312', { timeout: 15000 });
      await clean(win.locator('html'));
      expect(await win.title()).not.toContain(FULL.meta.participant.name);
      await win.close();
      await page.goto(`${PORTAL}?k=second`);
      const second = page.getByTestId('second-inbox');
      await expect(second).toContainText('مشارك 529');
      await second.getByRole('button', { name: SECOND_AR.give }).click();
      await expect(page.getByTestId('blind-name')).toHaveText('مشارك 529', { timeout: 15000 });
      await clean(second);
      await shot(page, 'second', vp.width < 900);
    });

    test('تقييم الرأي الثاني يبقى إن انتقل الخبير وعاد، وإغلاقه يسأل، وزر إرساله زر لا رابط', async ({ page }) => {
      await mount(page, panel);
      await page.goto(`${PORTAL}?k=second`);
      const second = page.getByTestId('second-inbox');
      const give = () => second.getByRole('button', { name: SECOND_AR.give }).click();
      const picked = () => page.getByTestId('second-opinion-form').locator('[role="radio"][aria-checked="true"]');
      await give();
      await rate(page);
      await page.getByTestId('second-opinion-form').locator('.dz-crits [role="radio"]').nth(1).click();
      await expect(picked()).toHaveCount(1);
      if (vp.width > 620) {
        await expect.poll(() => page.getByTestId('second-send').evaluate((el) => getComputedStyle(el).backgroundColor)).not.toMatch(/, 0\)|transparent/);
        await page.getByTestId('xs-tab-sessions').click();
      }
      // الهاتف: الصفحة بملء الشاشة، ورجوع الجهاز يعيد إلى «صندوقك» ويُبقي ما قُيّم
      if (vp.width <= 620) await page.goBack();
      await expect(page.getByTestId('second-opinion-form')).toBeHidden();
      if (vp.width > 620) await page.goBack();
      if (!(await page.getByTestId('second-opinion-form').isVisible())) await give();
      await expect(picked()).toHaveCount(1);
      await page.getByTestId('second-opinion-form').getByRole('button', { name: 'إلغاء' }).click();
      const ask = page.getByTestId('confirm-dialog');
      await expect(ask).toContainText('لم ترسل تقييمك');
      await ask.getByRole('button', { name: 'عد إلى التقييم' }).click();
      await expect(picked()).toHaveCount(1);
      await page.getByTestId('second-opinion-form').getByRole('button', { name: 'إلغاء' }).click();
      await ask.getByRole('button', { name: 'أغلقه واحذفه' }).click();
      await expect(page.getByTestId('second-opinion-form')).toHaveCount(0);
      await give();
      await rate(page);
      await expect(page.getByTestId('second-opinion-form')).toBeVisible();
      await expect(picked()).toHaveCount(0);
    });
  });
}
