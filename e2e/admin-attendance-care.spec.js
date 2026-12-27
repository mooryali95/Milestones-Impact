// «حضور لم يُسجَّل» عند الإدارة: سطره في الرئيسية يفتح ورقة ذلك اليوم مباشرة، ومن فاته يوم يفتح ملفه.
// البنود من inboxOf وattendanceItems نفسيهما في الخادم. SHOTS_DIR: مجلد اللقطات
import { test, expect } from '@playwright/test';
import { inboxOf } from '../supabase/functions/leaders-api/inbox.js';

const SHOTS = process.env.SHOTS_DIR || '';
test.use({ deviceScaleFactor: SHOTS ? 2 : 1, timezoneId: 'Asia/Riyadh' });
const NOW = '2026-11-25T10:00:00Z';
const shot = async (page, name) => { if (SHOTS) { await page.mouse.move(2, 2); await page.waitForTimeout(900); await page.screenshot({ path: `${SHOTS}/${name}-${page.viewportSize().width}.png` }); } };
const R = 'r1', C = 'c1';
const SESSION = { id: 'd1', requirement_id: R, cohort_id: C, title_ar: 'اليوم الأول', mode: 'in_person', location_ar: 'قاعة الأثر', starts_at: '2026-11-18T06:00:00Z', ends_at: '2026-11-18T12:00:00Z', active: true };
const PEOPLE = [{ id: 'p1', full_name: 'سارة الأحمد', email: 'p1@example.org' }, { id: 'p2', full_name: 'خالد العلي', email: 'p2@example.org' }];
const ROWS = [
  { id: 'p1:r1', participant_id: 'p1', title: 'سارة الأحمد', sub: 'طلب مراجعة التسجيل. لم يُسجَّل حضوره في يوم مضى', at: '2026-11-24T10:00:00Z', query: `sub=workshops&cohort=${C}&req=${R}&sheet=d1` },
  { id: 'p2:r1', participant_id: 'p2', title: 'خالد العلي', sub: 'يوم فائت وسؤال عن البديل. حضر أقل من المطلوب', at: '2026-11-22T10:00:00Z' },
];

async function admin(page, width) {
  const box = inboxOf({ attendance_check: ROWS }, new Date(NOW));
  await page.setViewportSize({ width, height: width > 500 ? 900 : 844 });
  await page.clock.setFixedTime(new Date(NOW));
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    const replies = {
      'admin.inbox': { success: true, skipped: [], ...box },
      'admin.orgs': { success: true, orgs: [], unassigned: { total: 0, typed: [] } },
      'admin.participants': { success: true, participants: [] },
      'admin.programs': { success: true, programs: [{ id: 'pa', name: 'برنامج القادة' }], cohorts: [{ id: C, name: 'دفعة نوفمبر', program_id: 'pa' }], organizations: [] },
      'admin.activities': { success: true, capacity_ready: false, requirements: [{ id: R, code: 'T-ATTEND', kind: 'workshop', title_ar: 'حضور الأيام التدريبية', program_id: 'pa', config: { sessions_required: 1, verify: 'qr' } }],
        workshops: [{ ...SESSION, attended: 0 }], coaching: [], programs: [{ id: 'pa', name: 'برنامج القادة' }], cohorts: [{ id: C, name: 'دفعة نوفمبر', program_id: 'pa' }] },
      'admin.workshop-attendance': { success: true, session: SESSION, requirement: { id: R, title_ar: 'حضور الأيام التدريبية' }, people: PEOPLE.map((p) => ({ ...p, attendance: null })) },
    };
    await route.fulfill({ json: replies[b.action] ?? { success: false, message: 'غير متوقع' } });
  });
  await page.goto('http://localhost:4303/');
  await page.evaluate(() => { sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() })); window.location.hash = '#/leaders/overview'; });
  await page.reload();
}

for (const width of [1440, 390]) {
  test(`سطر الحضور يفتح ورقة يومه، وإغلاقها لا يعيدها (${width})`, async ({ page }) => {
    await admin(page, width);
    const kind = page.locator('li[data-kind="attendance_check"]').first();
    await expect(kind).toContainText('حضور لم يُسجَّل');
    await shot(page, 'admin-home');
    await page.evaluate(() => { window.location.hash = '#/leaders/waiting'; });
    const line = page.getByRole('listitem').filter({ hasText: 'سارة الأحمد' }).first();
    await expect(line).toContainText('طلب مراجعة التسجيل');
    await shot(page, 'admin-waiting');
    await line.getByRole('button').or(line.getByRole('link')).first().click();
    const sheet = page.getByRole('dialog', { name: 'ورقة الحضور' });
    await expect(sheet.getByRole('heading', { name: 'اليوم الأول' })).toBeVisible();
    await expect(sheet).toContainText('سارة الأحمد');
    await shot(page, 'admin-sheet');
    await expect(page).not.toHaveURL(/sheet=/);
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
  });
}
