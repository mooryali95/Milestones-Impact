// المرحلة 0ب من تصور سهولة الاستخدام: الأدوار الستة (الزائر، المشارك، المقيّم، الخبير، منسق الجهة، الراعي)
// عند 320 بكسل (WCAG 1.4.10) وعلى المكتب: axe بلا مخالفة serious أو critical، ولا تمرير أفقي، ولا عنصر ظاهر يتجاوز الشاشة.
// الخلفية مُحاكاة كما في leaders-a11y.spec.js وleaders-expert-dashboard.spec.js وleaders-org-portal-states.spec.js.
import { orgMe } from './org-fixture.js';
import { test, expect } from '@playwright/test';
import { createMockServer } from '../shared/video/mock-server.js';

const AXE = require.resolve('axe-core/axe.min.js');
const BASE = process.env.LEADERS_BASE || 'http://localhost:4304';
const T = 'abcdefghijklmnopqrstuvwxyz';
const LIKERT = ['نادرًا أو أبدًا', 'في أقل من نصف المرات', 'في نحو نصف المرات', 'في أغلب المرات', 'في كل المرات تقريبًا'].map((label, k) => ({ k, label }));

const rater = { success: true, done: false, participant: 'سارة الأحمد', relation: 'المدير المباشر', rater: null, open: [{ k: 'coach', label: 'ما الذي لو بدأه أو زاد منه لصار أكثر أثرًا؟', hint: 'اكتب ما رأيته في عمله، بلا أسماء ولا تفاصيل شخصية.' }],
  questions: [{ id: 'q1', dimension: 'milestone', text: 'يختم الاجتماع بقرار موثق.', options: [...LIKERT, { k: 5, label: 'لا أستطيع الحكم' }] }] };
const expert = {
  success: true,
  expert: { full_name: 'د. سارة الحربي', title: 'مستشارة', roles: ['advisor', 'coach'], bio: 'خبرة', weekly_hours: 4, dimensions: ['impact'], levels: ['beginner'] },
  stats: { hours: 0, participants: 0, attended: 0, upcoming: 0, no_show: 0 },
  rating: { count: 0, min: 5 }, requests: [], sessions: [], criteria: {}, advisor_cohorts: [],
  preload: {
    reviews: { success: true, advisor: true, items: [] },
    participants: { success: true, items: [{ id: 'p1', name: 'خالد العتيبي', cohort: 'دفعة نوفمبر', advisor: true, level_ar: 'متوسط', approved: true, progress: 40, late: 0, needs: 1 }], cohorts: [] },
    peers: { success: true, advisor: false, cohorts: [], items: [], pending: 0 },
    sus: { success: true, ready: true, due: false, answered: false },
  },
};
const day = (n) => new Date(Date.now() - n * 864e5).toISOString();
const coord = {
  'coord.me': { success: true, consent_needed: false, coordinator: { full_name: 'منسقة' }, org: { name: 'وزارة التجربة' } },
  'coord.dashboard': {
    success: true, org: { name: 'وزارة التجربة', seats: null }, permissions: { list: true, scores: false, contact: false, export: false, activity: true },
    kpis: { total: 2, joined_week: 0, active_week: 1, approved: 1, completed: 0, avg_progress: 20 }, funnel: { registered: 2, approved: 1 }, by_track: {}, by_via: {},
    participants: [
      { id: 'p1', full_name: 'سارة الأحمد', status: 'enrolled', stage: 'التدريب', progress: 40, last_login_at: day(1) },
      { id: 'p2', full_name: 'عمر الزهراني', status: 'registered', stage: 'التأهيل', progress: 5, last_login_at: day(20) },
    ],
    impact: null, outcomes: null, raters_pending: [], initiatives: [],
  },
};
const outcome = {
  success: true, done: false, decision: 'pending', sponsor: 'م. خالد', initiative: 'أتمتة طلبات الصيانة', leader: 'سارة الأحمد', org: 'جهة الاختبار',
  checkpoint: 'مراجعة اليوم 90', period: '2027-03', narrative: 'انخفض زمن الإغلاق.', blockers: 'تأخر ربط النظام المالي.', support: 'اعتماد ميزانية الربط.',
  statuses: { done: 'منجز', active: 'جارٍ' },
  state: { benefits: [{ key: 'b1', title: 'زمن إغلاق الطلب', baseline: '12 يومًا', target: '5 أيام', value: '7 أيام', realization: 0.71, evidence: null }],
    milestones: [{ key: 'm1', title: 'إطلاق النموذج', status: 'done', actual: '2027-02-14', due: '2027-03-01' }] },
};

async function mount(page, { state = {}, session = null, extra = {} } = {}) {
  const srv = createMockServer();
  Object.assign(srv.s, state);
  const all = { 'rater.get': rater, 'xp.dashboard': expert, 'outcome.get': outcome, ...coord, ...extra };
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    await route.fulfill({ json: all[b.action] ?? srv.reply(b) });
  });
  await page.addInitScript((s) => {
    localStorage.setItem('mi_leaders_welcome_seen', 'true');
    if (s) localStorage.setItem(s[0], s[1]);
  }, session);
}

// نموذج المقيّم سؤال في كل شاشة، فيُفحص كل نوع منها: الصلة، والتقديران، والسؤال المكتوب، والختام بإشعار الخصوصية
const RATER_STEPS = [
  ['الصلة', async (page) => { await page.getByRole('button', { name: 'ابدأ' }).click(); await expect(page.getByRole('radiogroup', { name: 'كم مرة ترى عمله؟' })).toBeVisible(); }],
  ['الآن', async (page) => { await page.getByRole('radio', { name: 'أسبوعيًا' }).click(); await expect(page.getByRole('radiogroup', { name: /الآن$/ })).toBeVisible(); }],
  ['قبل البرنامج', async (page) => { await page.getByRole('radio', { name: 'في أغلب المرات' }).click(); await expect(page.getByRole('radiogroup', { name: /قبل البرنامج$/ })).toBeVisible(); }],
  ['سؤال مكتوب', async (page) => { await page.getByRole('radio', { name: 'في نحو نصف المرات' }).click(); await expect(page.getByRole('textbox')).toBeVisible(); }],
  ['الختام', async (page) => {
    await page.getByRole('button', { name: 'تخطَّ' }).click();
    await expect(page.getByRole('button', { name: 'أرسل التقدير' })).toBeVisible();
  }],
];
const ROLES = [
  ['الزائر', async (page) => { await mount(page); await page.goto(`${BASE}/`); await expect(page.locator('input[type="email"]').first()).toBeVisible(); }],
  ['المشارك', async (page) => {
    await mount(page, { state: { named: true, profileDone: true, assessed: true, approved: true }, session: ['mi_leaders_session', 'tok-demo-recording-000000000000'] });
    await page.goto(`${BASE}/`); await expect(page.locator('[data-tour^="nav-"]').filter({ visible: true }).first()).toBeVisible();
  }],
  ...RATER_STEPS.map(([step], i) => /** @type {const} */ ([`المقيّم: ${step}`, async (page) => {
    await mount(page); await page.goto(`${BASE}/rate?t=${T}`);
    await expect(page.getByRole('heading', { name: /سارة الأحمد/ })).toBeVisible();
    for (const [, go] of RATER_STEPS.slice(0, i + 1)) await go(page);
  }])),
  ['الخبير', async (page) => {
    await mount(page, { session: ['mi_leaders_expert_session', 'x'.repeat(40)] }); await page.goto(`${BASE}/x`);
    await expect(page.getByRole('heading', { name: 'أهلًا د. سارة الحربي' })).toBeVisible();
  }],
  // عروض لوحة الجهة الأربعة كاملة البيانات، والجهة الفارغة، والراعي التنفيذي
  ...[['', 'اليوم'], ['?view=people', 'المشاركون'], ['?view=initiatives', 'المبادرات'], ['?view=impact', 'الأثر والتقارير'], ['', 'فارغة', { empty: true }], ['', 'راعٍ', { perms: { list: false, activity: false, initiatives: false } }]]
    .map(([q, name, o]) => [`مسؤول الجهة: ${name}`, async (page) => {
      await mount(page, { session: ['mi_leaders_coord_session', 'c'.repeat(40)] });
      await page.route(/functions\/v1\/leaders-api/, (r) => (JSON.parse(r.request().postData() || '{}').action === 'coord.me' ? r.fulfill({ json: orgMe(o) }) : r.fallback()));
      await page.goto(`${BASE}/org${q}`);
      await expect(page.locator('#op-view-h')).toBeVisible();
      await expect(page.getByTestId(o?.empty ? 'org-start' : 'org-tabs')).toBeVisible();
    }]),
  ['الراعي', async (page) => {
    await mount(page); await page.goto(`${BASE}/outcome?t=${T}`);
    await expect(page.getByText('أتمتة طلبات الصيانة').first()).toBeVisible();
  }],
];

async function axe(page) {
  await page.waitForLoadState('networkidle');
  await page.addScriptTag({ path: AXE });
  return page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } });
    if (!r.passes.length) return ['axe: لم يفحص شيئًا'];
    return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join(' | ')}`);
  });
}

// عنصر ظاهر يخرج عن عرض الشاشة ولا يقع داخل حاوية تمرير مقصودة
const clipped = (page) => page.evaluate(() => {
  const w = document.documentElement.clientWidth;
  const out = [];
  if (document.documentElement.scrollWidth > w + 1) out.push(`تمرير أفقي: ${document.documentElement.scrollWidth} > ${w}`);
  for (const el of document.body.querySelectorAll('*')) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden') continue;
    let p = el.parentElement, scroller = false;
    while (p && p !== document.body) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden' || o === 'clip') { scroller = true; break; } p = p.parentElement; }
    if (scroller) continue;
    if (r.left < -1 || r.right > w + 1) out.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} [${Math.round(r.left)}..${Math.round(r.right)}]`);
    if (out.length > 5) break;
  }
  return out;
});

for (const width of [320, 1280]) {
  for (const [name, open] of ROLES) {
    test(`«${name}» بعرض ${width}: axe بلا serious، ولا شيء مقصوص`, async ({ page }) => {
      await page.setViewportSize({ width, height: width < 600 ? 740 : 900 });
      await open(page);
      const found = await axe(page);
      const cut = await clipped(page);
      if (process.env.A11Y_SHOTS) await page.screenshot({ path: `${process.env.A11Y_SHOTS}/${name}-${width}.png`, fullPage: true });
      expect(found).toEqual([]);
      expect(cut).toEqual([]);
    });
  }
}
