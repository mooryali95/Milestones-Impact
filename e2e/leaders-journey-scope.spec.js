// ملف الرحلة الموحد، المرحلة 5: سجل الرحلة للخبير (في ملف المشارك) وللمنسق (في صفحة المشارك، بطلب صريح)، على سطح المكتب و390px.
// الخلفية مُحاكاة بما يرسله الخادم بعد نطاقه (journey-scope.js): اسم الخبير فيما فعله وصفة غيره، وللمنسق الصفة وحدها.
import { test, expect } from '@playwright/test';
import { openFileBtn, openRow } from './support/xp-rows.js';

const SIZES = [{ name: 'desktop', width: 1200, height: 1400 }, { name: 'mobile', width: 390, height: 844 }];
const noHScroll = async (page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);

const XP_LEDGER = [
  { at: '2026-11-07T08:00:00Z', domain: 'stage', kind: 'override_skip', text: 'أُعفي من مرحلة «التوجيه»', who: { name: 'الإدارة', role: null }, note: null, link: null },
  { at: '2026-11-05T08:00:00Z', domain: 'doc', kind: 'return', text: 'أُعيدت الوثيقة للتحسين', who: { name: 'د. سارة الحربي', role: 'مستشار' }, note: 'أعد الميزانية', link: 'capstone' },
  { at: '2026-11-04T08:00:00Z', domain: 'book', kind: 'reviewed', text: 'روجع «اتفاق التعلم الثلاثي»', who: { name: 'مرشد', role: null }, note: null, link: 'learning' },
];
const xpFile = () => ({
  success: true, scope: 'advisor',
  participant: { id: 'p1', full_name: 'سارة الأحمد', email: null, phone: null, job_title: 'مديرة مشاريع', organization_name: 'جهة الاختبار', status: 'enrolled' },
  profile: null, journey: [{ key: 'training', title_ar: 'التدريب', status: 'done', done: 3, total: 3 }, { key: 'ojt', title_ar: 'التوجيه', status: 'active', done: 1, total: 4 }],
  journey_ledger: XP_LEDGER, progress: 55, milestones: [], milestone_summary: { done: 0, total: 0 }, group: null, continuous: null, program: { id: 'pr1' }, assessments: [], models: [],
  points: { total: 0 }, book: [], sessions: [], expert_requests: [], peer: { requests: [], pending_answers: [], given: [] }, final: null, needs: [], cohort: { id: 'c1', name: 'دفعة نوفمبر', supervision: 'peers_expert' }, observations: [], flags: [], can: {},
});

for (const size of SIZES) {
  test(`الخبير (${size.name}): سجل الرحلة في ملف المشارك، اسمه فيما فعله وصفة غيره، بلا سبب تدخّل`, async ({ page }) => {
    const calls = [];
    await page.route(/functions\/v1\/leaders-api/, async (route) => {
      const b = JSON.parse(route.request().postData() || '{}');
      calls.push(b.action);
      const json = b.action === 'xp.dashboard' ? { success: true, features: {}, expert: { full_name: 'د. سارة الحربي', roles: ['advisor'] }, stats: { hours: 0, participants: 1, attended: 0, upcoming: 0, no_show: 0 }, rating: { count: 0, min: 5 }, requests: [], sessions: [], criteria: {}, advisor_cohorts: [] }
        : b.action === 'xp.participants' ? { success: true, items: [{ id: 'p1', name: 'سارة الأحمد', first: 'سارة', title: 'مديرة مشاريع', org: 'جهة الاختبار', status: 'enrolled', cohort: 'دفعة نوفمبر', advisor: true, approved: true, stage: 'التوجيه', progress: 55, needs: 0 }], cohorts: [] }
        : b.action === 'xp.participant' ? xpFile() : { success: true, items: [] };
      await route.fulfill({ json });
    });
    await page.addInitScript((t) => localStorage.setItem('mi_leaders_expert_session', t), 'x'.repeat(40));
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto('http://localhost:4304/x?view=people');
    await openFileBtn(page, 'سارة الأحمد').click();
    // «أين هو» على الحاسوب، وسطر «رحلته» على الهاتف
    const where = page.getByRole('region', { name: /^(أين هو|رحلته)$/ });
    await openRow(page, 'journey');
    await where.getByTestId('xf-ledger-open').click();
    const box = page.getByTestId('xf-ledger');
    await expect(box).toContainText('أُعيدت الوثيقة للتحسين');
    await expect(box).toContainText('د. سارة الحربي (مستشار)');
    await expect(box).toContainText('أعد الميزانية');
    await expect(box).toContainText('الإدارة');
    await expect(box.locator('.jl-row time').first()).toBeVisible();
    await box.locator('[data-domain="book"]').first().click();
    await expect(box.locator('.jl-row')).toHaveCount(1);
    await expect(box).not.toContainText('@');
    // الأقسام القائمة باقية
    await expect(where).toContainText('التدريب');
    await noHScroll(page);
    await expect.poll(() => calls.filter((a) => a === 'xp.participant').length).toBe(1);
  });

  test(`المنسق (${size.name}): السجل بطلب صريح من صفحة المشارك، صفة بلا اسم ولا ملاحظة`, async ({ page }) => {
    const calls = [];
    const dashboard = { success: true, org: { name: 'هيئة التطوير', seats: 50 }, permissions: { list: true, scores: false, activity: true, initiatives: false },
      funnel: { registered: 1, approved: 1, completed: 0, withdrawn: 0 }, by_track: {}, track_titles: {}, by_via: {},
      kpis: { total: 1, joined_week: 1, active_week: 1, approved: 1, completed: 0, avg_progress: 30, seats: 50, seats_used: 1, seats_waiting: 0 },
      participants: [{ id: 'p1', full_name: 'سارة الأحمد', status: 'enrolled', progress: 30, stage: 'التدريب', last_login_at: '2026-12-10T08:00:00Z', approved: true }],
      impact: { counts: { paired: 0 }, cohort: null, suppressed: 5, participants: [] }, initiatives: [], outcomes: null, raters_pending: [] };
    const person = { id: 'p1', full_name: 'سارة الأحمد', progress: 30, stage: 'التدريب', status: 'enrolled', milestones: null,
      stages: [{ key: 'training', title: 'التدريب', status: 'active', done: 1, total: 2, items: [{ title: 'ورشة', status: 'done', state: 'done', required: true, completed_at: '2026-11-01T08:00:00Z' }] }] };
    const ledger = [
      { at: '2026-11-07T08:00:00Z', domain: 'stage', kind: 'req_returned', text: 'أُعيد بند «ورشة»', who: { name: 'الإدارة', role: null } },
      { at: '2026-11-05T08:00:00Z', domain: 'doc', kind: 'approve', text: 'اعتُمدت الوثيقة', who: { name: 'مستشار', role: null } },
    ];
    await page.route(/functions\/v1\/leaders-api/, async (route) => {
      const b = JSON.parse(route.request().postData() || '{}');
      calls.push(b.action + (b.ledger ? '+ledger' : ''));
      if (b.action === 'coord.me') return route.fulfill({ json: { success: true, coordinator: { full_name: 'منسق', email: 'c@x.sa' }, org: { name: 'هيئة التطوير' }, switch_to: [], consent_needed: false,
        ...(b.with_dashboard ? { preload: { dashboard, sus: { success: true, due: false }, scorecard: { success: true } } } : {}) } });
      if (b.action === 'coord.participant') return route.fulfill({ json: { success: true, participant: b.ledger ? { ...person, ledger } : person } });
      return route.fulfill({ json: b.action === 'coord.dashboard' ? dashboard : { success: true } });
    });
    await page.addInitScript(() => localStorage.setItem('mi_leaders_coord_session', 'c'.repeat(40)));
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto('http://localhost:4304/org?view=people');
    await expect(page.getByText('هيئة التطوير').first()).toBeVisible();
    // فتح اللوحة لا يطلب رحلة ولا سجلًا (طلب اللوحة الواحد يحرسه leaders-audit-round2)
    expect(calls.some((a) => a.startsWith('coord.participant'))).toBe(false);
    const before = calls.length;
    await page.getByTestId('org-person').first().click();
    const det = page.getByTestId('org-person-detail');
    await expect(det).toContainText('ورشة');
    expect(calls.slice(before)).toEqual(['coord.participant']);
    await det.getByTestId('op-ledger-open').click();
    const box = page.getByTestId('op-ledger');
    await expect(box).toContainText('اعتُمدت الوثيقة');
    await expect(box).toContainText('الإدارة');
    await expect(box.locator('.jl-row')).toHaveCount(2);
    await expect(box.locator('button', { hasText: 'فتح' })).toHaveCount(0);
    expect(calls.slice(before)).toEqual(['coord.participant', 'coord.participant+ledger']);
    await noHScroll(page);
  });
}
