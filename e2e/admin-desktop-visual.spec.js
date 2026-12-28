// حارس الحاسوب البصري (اعتماد المالك «ملائم للهاتف» 2026-12-03): كل تحسين للهاتف يجب ألا يغيّر بكسلًا واحدًا على الحاسوب.
// يفتح كل سياق وكل قسم في لوحة الإدارة على 1440×900 ببيانات مُحاكاة ثابتة ووقت مجمّد وبلا حركة، ويقارن لقطته بخط أساس مودع
// في e2e/admin-desktop-visual.spec.js-snapshots/. أي تغيير في بكسلات الحاسوب يُفشل CI.
// تحديث مقصود لخط الأساس (بعد تغيير مقصود في شكل الحاسوب): npm run admin:baseline ثم أودع الصور المتغيرة مع التعديل.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { TABS } from '../admin-app/src/leaders-tabs.js';
import { capTab } from './support/cap-tabs.js';

// E2E_ADMIN_URL: خادم محلي آخر للوحة حين يشغل المنفذ 4303 خادم جلسة أخرى (التطوير وحده؛ CI لا يضبطه)
const BASE = process.env.E2E_ADMIN_URL || 'http://localhost:4303/';
const NOW = new Date('2026-12-01T09:00:00+03:00');
const ROUTES = [
  'contacts', 'visits', 'ecosystem', 'planner', 'sspdf',
  'matrix/overview', 'matrix/regs', 'matrix/reports', 'matrix/content',
  ...TABS.map(([k]) => `leaders/${k}`),
];
// ردّ واحد ثابت لكل نداء: قوائم فارغة وأعداد صفرية، فلا يعتمد الشكل على بيانات حقيقية
const EMPTY = { success: true, contacts: [], orgs: [], unassigned: { total: 0, typed: [] }, participants: [], pending_approval: [], submitted: [], total: 0, late: 0, skipped: [], counts: {}, by_tab: {}, items: [], programs: [], cohorts: [], rows: [], flags: {}, metrics: { registered: 0, approved: 0, started: 0, in_program: 0, awaiting_approval: 0, awaiting_admin: 0 } };
// «مواضع التعثر» لا تُعرض برد بلا محطات، فلها رد ثابت: جهتان ودفعة
const stop = (key, name, o, metrics) => {
  const stages = { profile: 0, assessment_todo: 0, assessment_doing: 0, approval: 0, placed: 0, enrolled: 0, completed: 0, out: 0, ...o };
  const total = Object.values(stages).reduce((a, b) => a + b, 0);
  return { key, name, total, stages, stuck: stages.profile + stages.assessment_todo + stages.assessment_doing, waiting: stages.approval + stages.placed, approved_pct: 75, active_pct: 60, completed_pct: 0, metrics: { registered: total, awaiting_admin: stages.approval + stages.placed, ...metrics } };
};
const STOPS = { profile: 4, assessment_todo: 2, assessment_doing: 1, approval: 6, placed: 2, enrolled: 36, completed: 1, out: 1 };
// رسالة بأنماطها المضمّنة كما في قوالب البريد، بلا خط خارجي
const letter = (key, family, label, subject) => ({ key, family, label, subject, html: `<!doctype html><html dir="rtl" lang="ar"><body style="margin:0;background:#F1EEE7;color:#0B272F;font-family:Arial,sans-serif"><table role="presentation" width="100%"><tr><td align="center" style="padding:40px 12px"><table role="presentation" width="100%" style="max-width:580px;background:#FBF8EF"><tr><td style="padding:36px 40px"><h1 style="font-size:23px;line-height:1.6;margin:0 0 18px">${subject}</h1><p style="font-size:15px;line-height:1.9;margin:0 0 18px">أهلًا سارة، هذه رسالة للتجربة.</p></td></tr></table></td></tr></table></body></html>` });
// أسئلة القياس لا تُعرض برد بلا أدوات: أداة بسؤالين لكل إطار
const bankQ = (id, dimension, tier, competency_ar, text_ar) => ({ id, instrument_id: 'i1', dimension, tier, competency_ar, text_ar, code: id, form: null, sort: 1, active: true, help_ar: null, options: [{ label: 'الموافقة على التصميم قبل صرف الميزانية', score: 4 }, { label: 'الموافقة على تقرير الإنجاز قبل نشره', score: 0 }] });
const CATALOG = {
  ...EMPTY, locked_instruments: [], instruments: [{ id: 'i1', key: 'baseline-v6', kind: 'baseline', version: 6, title_ar: 'القياس المبدئي', active: true }],
  questions: ['milestone', 'impact', 'leadership'].flatMap((d) => [bankQ(`${d}-k`, d, 'knowledge', 'البوابة والمعلم', 'أي النقاط التالية تمثل بوابة مرحلة؟'), bankQ(`${d}-s`, d, 'skill', 'ضبط التغيير', 'أي التعديلات يمر بإجراء ضبط التغيير؟')]),
};
// المستويات والتسكين: معيار محفوظ ومعنى واحد مكتوب، وباقي الخانات بنص غيابها
const LEVELS = {
  placement_model: [{ id: 1, w_knowledge: 30, w_skill: 45, w_behavior: 25, min_intermediate: 55, min_advanced: 80, floor_intermediate: 40, floor_advanced: 60, borderline: 8, min_behavior_items: 3 }],
  grid_cells: [{ dimension: 'milestone', level: 'beginner', path_title_ar: 'بناء الأساسيات', description_ar: 'يحتاج بناء الأساس قبل التطبيق.' }],
};
const FIXED = {
  'admin.catalog': { ...CATALOG, ...LEVELS },
  'admin.insight': {
    success: true, experts: [],
    by_org: { groups: [stop('o1', 'هيئة المثال', { ...STOPS, enrolled: 20 }), stop('o2', 'وزارة المثال', { enrolled: 16 })], total: stop('all', 'الإجمالي', STOPS) },
    by_cohort: { groups: [stop('c1', 'دفعة نوفمبر', STOPS)], total: stop('all', 'الإجمالي', STOPS) },
  },
  'admin.mail-gallery': { success: true, mails: [
    letter('signin', 'access', 'رمز دخول المشارك', 'رمز الدخول إلى رحلتك'), letter('register', 'access', 'إكمال التسجيل', 'أكمل تسجيلك في برنامج القادة'),
    letter('approved', 'journey', 'اعتماد المستوى', 'اعتُمد مستواك في برنامج القادة'), letter('workshop-invite', 'sessions', 'دعوة الجلسة التدريبية', 'دعوة إلى جلسة تدريبية'),
    letter('coord-invite', 'organization', 'دعوة منسق الجهة', 'دعوتك إلى لوحة الجهة'), letter('coord-weekly', 'admin', 'ملخص الأسبوع', 'ملخص أسبوع البرنامج'),
  ] },
};
// ردود تخص قسمًا وحده: كتالوج بنك المحتوى بموادّه، وبلا أثر على الأقسام الأخرى التي تقرأ الكتالوج نفسه
const material = (id, dimension, title_ar, minutes, x = {}) => ({ id, dimension, title_ar, minutes, kind: 'video', url: 'https://example.com/v.mp4', sort: Number(id.slice(1)), active: true, required: true, track_keys: [], exclude_tracks: [], ...x });
// المختبر وبنك كاتون: أدوات ومنح، وموضوعات بحالاتها، وإلا صُوّر «لم تصل» بدل الصفحة
const labTool = (id, kind, dimension, title_ar, people, mastered, avg_best, x = {}) => ({ id, kind, dimension, title_ar, min_level: 'beginner', minutes: 20, points: 50, audience: 'all', active: true, length_cues: [], stats: { people, attempts: people * 2, avg_best, mastered }, ...x });
const sentences = (id, n) => ['true', 'false', 'true', 'false', 'opinion', 'true'].slice(0, n).map((key, i) => ({ id: `${id}${i}`, question: 'what', key, text_ar: 'المعلم نقطة قرار.', answers: 0, distribution: {}, tasks: {} }));
const katonTopic = (id, status, title_ar, n, issues = []) => ({ id, status, title_ar, dimension: 'milestone', layers: {}, issues, sentences: sentences(id, n) });
// المسارات الـ27 كلها، وأربعة منها فيها مشاركون
const TRACK_KEYS = [1, 2, 3].flatMap((m) => [1, 2, 3].flatMap((i) => [1, 2, 3].map((l) => `M${m}I${i}L${l}`)));
const people = (total, active, pending) => ({ total, active, pending, completed: 0 });
const BY_ROUTE = {
  'leaders/lab': { 'admin.lab': { success: true, mastery: 70, audiences: { granted: 'لمن تُفتح لهم فقط', all: 'لكل المعتمدين بحسب المستوى' }, orgs: [{ id: 'o1', name: 'هيئة المثال' }],
    items: [labTool('t1', 'tool', 'milestone', 'خريطة العمليات', 18, 8, 66, { length_cues: [{ step: 2, prompt: 'سؤال' }] }), labTool('t2', 'scenario', 'leadership', 'حوار مع راعٍ متردد', 4, 2, 69, { active: false }), labTool('t3', 'tool', 'impact', 'خط الأساس', 0, 0, null)],
    grants: [{ id: 'g1', organization_id: 'o1', item_id: null, live: true, expires_at: null }, { id: 'g2', participant_id: 'p1', participants: { full_name: 'قائد 01' }, item_id: 't1', live: false, expires_at: '2026-11-20T20:59:59Z' }] } },
  'leaders/katon': { 'admin.katon': { success: true, program_id: 'pr1', program_name: 'برنامج المثال', stances: [], points: { right: { 1: 1, 2: 2, 3: 3 }, wrong: { 1: 0, 2: -2, 3: -6 } }, points_check: { ok: true, issues: [], thresholds: { c1_c2: 0.67, c2_c3: 0.8 } },
    topics: [katonTopic('k1', 'draft', 'المعالم نقاط قرار', 6), katonTopic('k2', 'draft', 'الراعي وحدود القرار', 2, ['جملتان خاطئتان على الأقل لكل موضوع (الآن 1)']), katonTopic('k3', 'published', 'خط الأساس قبل الوعد', 6)] } },
  'leaders/tracks': { 'admin.catalog': { ...CATALOG, tracks: TRACK_KEYS.map((key) => ({ key, title_ar: `مسار المثال ${key}` })), track_stats: { M1I1L1: people(6, 4, 2), M1I1L2: people(5, 5, 0), M2I1L2: people(9, 7, 2), M3I2L3: people(1, 0, 1) } } },
  'leaders/content': { 'admin.catalog': { success: true, tracks: [{ key: 'M1I2L1', title_ar: 'مسار التأسيس بعين الأثر' }], content_items: [
    material('c1', null, 'كيف تقرأ مسارك', 10), material('c2', null, 'دليل كتابة وثيقة المبادرة', 25, { kind: 'file', required: false }),
    material('c3', 'milestone', 'سجل المعالم بمثال محلول', 12, { min_level: 'intermediate' }), material('c4', 'milestone', 'مقال عن بوابات القرار', null, { kind: 'link', active: false }),
    material('c5', 'impact', 'من المخرج إلى المنفعة', 90, { track_keys: ['M1I2L1'] }),
  ] } },
  'leaders/proofs': {
    'admin.level-opening': { success: true, mode: 'provisional', ready: true },
    'admin.proofs': { success: true, mode: 'provisional', items: [['p1', 'سلمان القرني', '2026-11-08T08:00:00Z', ['milestone', 'impact']], ['p2', 'بدر الشهراني', '2026-11-10T08:00:00Z', ['stakeholders']]].map(([id, full_name, at, dims]) => ({
      participant: { id, full_name }, organization_name: 'شركة الأفق', submitted_at: at, waiting_since: at, dims: dims.map((dimension) => ({ id: `${id}-${dimension}`, dimension, work: 'read' })) })) },
  },
  'leaders/f360': { 'admin.f360': { success: true, ready: true, totals: null, cycles: [['f1', 'هند الغامدي', 'approval', 0], ['f2', 'ماجد العنزي', 'approval', 0], ['f3', 'ريم الحربي', 'open', 3]].map(([id, participant, status, sent]) => ({
    id, participant_id: id, participant, wave: 't1', status, status_ar: '', is_test: false, closes_at: status === 'open' ? '2026-11-24T08:00:00Z' : null, invited: 5, submitted: sent, counts: { manager: { invited: 1, submitted: sent ? 1 : 0 }, peer: { invited: 4, submitted: sent ? sent - 1 : 0 } } })) } },
  'leaders/hall': { 'admin.programs': { success: true, programs: [], cohorts: [{ id: 'c1', name: 'دفعة نوفمبر', status: 'active', members: 24 }, { id: 'c2', name: 'دفعة الجامعة', status: 'open', members: 12 }] } },
};
// يثبّت ما يتحرك وحده: المؤشر، والانتقالات، وأشرطة التمرير
const FREEZE = '*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important;scroll-behavior:auto!important}';

test.describe('حارس الحاسوب البصري 1440×900', () => {
  // عند تعطل تثبيت خطوط النظام في CI تختلف رسوم الحروف اللاتينية والأرقام عن صور الأساس، فيُتخطى الحارس بدل إخفاق كاذب
  test.skip(process.env.PW_DEPS_FAILED === '1', 'تعذّر تثبيت خطوط النظام في CI، فالمقارنة البصرية غير موثوقة في هذا التشغيل');
  test.use({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, timezoneId: 'Asia/Riyadh', locale: 'ar-SA', colorScheme: 'light', reducedMotion: 'reduce' });

  for (const r of ROUTES) {
    test(r, async ({ page }) => {
      await page.clock.setFixedTime(NOW);
      // لا يخرج طلب من الاختبار: الخلفية مُحاكاة وما سواها من خارج الخادم المحلي يُقطع
      await page.route(/^https?:\/\/(?!localhost)/, (route) => (/functions\/v1\//.test(route.request().url()) ? route.fulfill({ json: { ...FIXED, ...BY_ROUTE[r] }[JSON.parse(route.request().postData() || '{}').action] ?? EMPTY }) : route.abort()));
      await page.goto(BASE);
      await page.evaluate(() => {
        localStorage.clear();
        sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير المنصة', email: 'a@x', role_id: 'super_admin', is_owner: true }, ts: Date.now() }));
      });
      await page.goto(`${BASE}#/${r}`);
      await page.reload();
      await page.addStyleTag({ content: FREEZE });
      await page.waitForLoadState('networkidle');
      await page.evaluate(() => document.fonts.ready);
      await expect(page).toHaveScreenshot(`${r.replace('/', '-')}.png`, { animations: 'disabled', caret: 'hide', maxDiffPixelRatio: 0.002, timeout: 15_000 });
    });
  }

  // جدول التقدم الموحد بدفعة مختارة وبيانات مُحاكاة ثابتة (لقطة الطريق وحدها بلا دفعة لا ترى الجدول): الملخص والشرائح والأشرطة
  // والرأس والاسم الثابتان. البيانات هنا وحدها لهذه اللقطة، وما سواها من نداءات يأخذ الرد الفارغ نفسه
  test('leaders/progress بدفعة مختارة', async ({ page }) => {
    const row = (i) => ({
      participant_id: `p${i}`, name: `قائد ${String(i).padStart(2, '0')}`, organization: i % 2 ? 'هيئة المثال' : 'وزارة المثال', track: i % 3 ? 'القائد التنفيذي' : null,
      state: i % 4 ? 'ontime' : 'late', progress: 10 + i * 7, late: !(i % 4), days: i % 9, card_state: ['approved', 'waiting', 'returned', 'draft'][i % 4],
      doc_status: i % 5 ? 'draft' : 'approved', doc_state: i % 5 ? 'draft' : 'approved', doc_label: i % 5 ? 'مسودة' : 'معتمدة', derived: true,
      readiness: 50 + i * 3, readiness_shown: true, ready: i % 5 ? 50 + i * 3 >= 80 : null, readiness_reason: null,
      completeness: { done: i % 11, total: 10, pct: Math.min(100, (i % 11) * 10) }, fully_complete: false, last_active_at: '2026-11-28T08:00:00Z',
    });
    const rows = Array.from({ length: 12 }, (_, i) => row(i + 1));
    const counts = { card_ok: 3, doc_ok: 2, card_ok_doc_not: 2, late: 3, ready_unsent: null, complete_waiting: null, idle: 0 };
    const replies = {
      'admin.programs': { ...EMPTY, cohorts: [{ id: 'c1', name: 'دفعة نوفمبر', is_default: false, status: 'running' }] },
      'admin.progress-table': { success: true, cohort: { id: 'c1', name: 'دفعة نوفمبر' }, rows, total: 12, members: 12, per: 50, next_cursor: null, counts, derived: false },
    };
    await page.clock.setFixedTime(NOW);
    await page.route(/^https?:\/\/(?!localhost)/, (route) => {
      if (!/functions\/v1\//.test(route.request().url())) return route.abort();
      const b = JSON.parse(route.request().postData() || '{}');
      return route.fulfill({ json: replies[b.action] ?? EMPTY });
    });
    await page.goto(BASE);
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير المنصة', email: 'a@x', role_id: 'super_admin', is_owner: true }, ts: Date.now() }));
    });
    await page.goto(`${BASE}#/leaders/progress?cohort=c1`);
    await page.reload();
    await page.addStyleTag({ content: FREEZE });
    await expect(page.getByTestId('progress-table').locator('tbody tr')).toHaveCount(12);
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot('leaders-progress-cohort.png', { animations: 'disabled', caret: 'hide', maxDiffPixelRatio: 0.002, timeout: 15_000 });
  });

  // صفحة المبادرة (لوحة الفصول) ووضع «فحص» ببيانات وثيقة ثابتة (e2e/initiative-doc-fixture.json كما في gap-panel.spec.js):
  // فصل ينقصه حقل مسمّى بمفتاحه، وفصل مسودة مخفية، وفصول مكتملة. اللقطتان: leaders-capstone-detail.png وleaders-capstone-inspect.png
  const FULL = JSON.parse(readFileSync('e2e/initiative-doc-fixture.json', 'utf8'));
  const FW = [
    { dimension: 'impact', criteria: [{ key: 'case', title: 'وضوح المسوّغ والبدائل', anchors: ['1', '2', '3', '4'] }] },
    { dimension: 'milestone', criteria: [{ key: 'plan', title: 'واقعية الخطة', anchors: ['1', '2', '3', '4'] }] },
    { dimension: 'leadership', criteria: [{ key: 'lead', title: 'قيادة أصحاب المصلحة', anchors: ['1', '2', '3', '4'] }] },
  ];
  const CP_DOC = {
    ...FULL,
    checks: [{ key: 'raci-a', ok: true, title: 'محاسب واحد' }],
    sections: FULL.sections.map((s) => (s.key === 'options-analysis' ? { ...s, gap: { complete: false, missing: ['معايير المقارنة وأوزانها'], missing_keys: ['criteria'] } }
      : s.dimension === 'leadership' && s.key === 'governance' ? { ...s, draft_hidden: true, gap: { complete: null, missing: [], missing_keys: [] } }
      : { ...s, gap: { complete: true, missing: [], missing_keys: [] } })),
    review_levels: { frameworks: FW, chapters: FULL.sections.map((s) => ({ key: s.key, title: s.title, dimension: s.dimension })) },
  };
  const CP_SECS = [
    { id: 'm-opt', sub_id: 's-opt', key: 'options-analysis', title: 'المبرر والبدائل', dimension: 'impact', complete: false, missing: 1, missing_fields: ['معايير المقارنة وأوزانها'], missing_keys: ['criteria'], status: 'submitted', updated_at: '2026-11-28T10:00:00Z' },
    { id: 'm-gov', sub_id: 's-gov', key: 'governance', title: 'الحوكمة', dimension: 'leadership', complete: false, missing: 1, missing_fields: ['المسؤوليات'], missing_keys: ['roles'], status: 'draft', draft_hidden: true, updated_at: '2026-11-28T10:00:00Z' },
  ];
  const CP_REPLIES = {
    'admin.capstones': { ...EMPTY, capstones: [], page: 1, per: 50, pages: 1, counts: { stages: {}, flags: {} }, facets: {}, ids: [] },
    'admin.capstone': { success: true, doc: CP_DOC, readiness: 80, ready_min: 85, checks: CP_DOC.checks, max_revisions: 2, returns_left: null, priority: null, qr_state: null, sections: CP_SECS,
      return_kind: null, sponsor_email: null, changes: null, rubric: [], capstone: { status: 'submitted', revisions: 0 }, path: [], leader: null, decision_state: null, pdf: null, ai: { status: 'ready', criteria: { plan: { level: 4, confidence: 'high' } } } },
    'admin.capstone-journey': { success: true, rubric: [], journey: { items: [], baseline: null, options: [] }, compare: null },
  };
  async function capstonePage(page) {
    await page.clock.setFixedTime(NOW);
    await page.route(/^https?:\/\/(?!localhost)/, (route) => {
      if (!/functions\/v1\//.test(route.request().url())) return route.abort();
      const b = JSON.parse(route.request().postData() || '{}');
      return route.fulfill({ json: CP_REPLIES[b.action] ?? EMPTY });
    });
    await page.goto(BASE);
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير المنصة', email: 'a@x', role_id: 'super_admin', is_owner: true }, ts: Date.now() }));
    });
    await page.goto(`${BASE}#/leaders/capstones/p01`);
    await page.reload();
    await page.addStyleTag({ content: FREEZE });
    await expect(page.getByTestId('gap-inspect-btn')).toBeVisible();
  }
  const snap = async (page, name) => {
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot(name, { animations: 'disabled', caret: 'hide', maxDiffPixelRatio: 0.002, timeout: 15_000 });
  };

  test('leaders/capstones/p01 لوحة الفصول', async ({ page }) => {
    await capstonePage(page);
    await capTab(page, 'الفصول');
    await expect(page.getByTestId('chapter-title-jump').first()).toBeVisible();
    await snap(page, 'leaders-capstone-detail.png');
  });

  test('leaders/capstones/p01 فحص', async ({ page }) => {
    await capstonePage(page);
    await page.getByTestId('gap-inspect-btn').click();
    await expect(page.getByTestId('gap-inspect')).toBeVisible();
    await page.waitForFunction(() => !!document.querySelector('.gap-inspect iframe')?.contentDocument?.querySelector('[data-sec="options-analysis"][data-field]'));
    await page.addStyleTag({ content: FREEZE });
    await snap(page, 'leaders-capstone-inspect.png');
  });
});
