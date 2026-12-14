// حارس الحاسوب البصري (اعتماد المالك «ملائم للهاتف» 2026-12-03): كل تحسين للهاتف يجب ألا يغيّر بكسلًا واحدًا على الحاسوب.
// يفتح كل سياق وكل قسم في لوحة الإدارة على 1440×900 ببيانات مُحاكاة ثابتة ووقت مجمّد وبلا حركة، ويقارن لقطته بخط أساس مودع
// في e2e/admin-desktop-visual.spec.js-snapshots/. أي تغيير في بكسلات الحاسوب يُفشل CI.
// تحديث مقصود لخط الأساس (بعد تغيير مقصود في شكل الحاسوب): npm run admin:baseline ثم أودع الصور المتغيرة مع التعديل.
import { test, expect } from '@playwright/test';
import { TABS } from '../admin-app/src/leaders-tabs.js';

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
      await page.route(/^https?:\/\/(?!localhost)/, (route) => (/functions\/v1\//.test(route.request().url()) ? route.fulfill({ json: EMPTY }) : route.abort()));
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
});
