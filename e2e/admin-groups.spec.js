// المجموعات في لوحة الإدارة بخمسين مشاركًا: عدد المجموعات بحقل رقمي ومعاينة الحجم، وتوازن المستويات في كل مجموعة. الخلفية مُحاكاة.
import { goSection } from './support/la-nav.js';
import { test, expect } from '@playwright/test';

const BASE = 'http://localhost:4303/';
const LV = ['beginner', 'intermediate', 'advanced'];
const cohorts = [{ id: 'c1', name: 'دفعة نوفمبر 2026', program_id: 'pa', status: 'running', starts_on: '2026-11-01', ends_on: '2027-02-01', delivery: {}, enrolled: 50, stage_modes: {} }];
const members = Array.from({ length: 50 }, (_, i) => ({ id: `p${i}`, name: `مشارك ${i}`, group_id: i < 12 ? (i < 6 ? 'g0' : 'g1') : null, levels: { milestone: LV[i % 3], impact: LV[i % 3], leadership: LV[i % 3] } }));
const groups = [{ id: 'g0', name: 'المجموعة 1' }, { id: 'g1', name: 'المجموعة 2' }];

test('المجموعات: عدد بحقل ومعاينة الحجم، وتوازن المستويات، والتوزيع الآلي يرسل العدد بعد تأكيد', async ({ page }) => {
  const calls = [];
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const replies = {
      'admin.programs': { success: true, programs: [{ id: 'pa', name: 'برنامج القادة', is_default: true, requirements: 35, versions: [] }], cohorts, organizations: [] },
      'admin.cohort-groups': { success: true, cohort: cohorts[0], members, groups, stages: [{ key: 'training', title_ar: 'التدريب' }] },
      'admin.cohort-groups-auto': { success: true },
      'admin.cohort-team': { success: true, team_max: 30, cohort: cohorts[0], rows: [], groups: [], coverage: null, experts: [] },
    };
    await route.fulfill({ json: replies[b.action] ?? { success: true, items: [], orgs: [], participants: [] } });
  });
  await page.goto(BASE);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() })));
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  await goSection(page, 'البرامج والدفعات');
  // المجموعات تبويب في «الفريق والمجموعات» منذ تصور ربط الخبراء بالجهة (المرحلة 1)
  await page.getByRole('button', { name: /^إجراءات أخرى للدفعة/ }).first().click();
  await page.getByRole('menuitem', { name: 'الفريق والمجموعات' }).click();
  const dlg = page.getByRole('dialog', { name: 'الفريق والمجموعات: دفعة نوفمبر 2026' });
  await dlg.getByRole('tab', { name: 'المجموعات ونمط العمل' }).click();
  // الافتراضي نحو ستة في المجموعة: 50 ÷ 6 ≈ 8 مجموعات، والمعاينة تتبع الحقل
  const count = dlg.getByLabel('عدد المجموعات');
  await expect(count).toHaveValue('8');
  await expect(dlg).toContainText('نحو 7 في المجموعة');
  await count.fill('10');
  await expect(dlg).toContainText('نحو 5 في المجموعة');
  // توازن المستويات في كل مجموعة قائمة
  await expect(dlg.locator('.tm-group').first()).toContainText('تأسيسي 2، متوسط 2، احترافي 2');
  // دفعة كبيرة: خط المجموعة شريط متصل بحصة كل مستوى، لا علامة لكل عضو
  await expect(dlg.locator('.tm-group').first().locator('.tm-marks i')).toHaveCount(3);
  await dlg.getByRole('button', { name: 'توزيع متنوع المستويات' }).click();
  await page.getByRole('button', { name: 'أعد التوزيع', exact: true }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.cohort-groups-auto')).toMatchObject({ count: 10, by: 'mixed' });
});

// المبسّط: المجموعات وخبراؤها أولًا، ومن بلا مجموعة «وزّعهم»، وتحذير المجموعة بلا خبير، ثم شرائح نمط العمل بافتراضيها
test('نمط العمل: شرائح بافتراضي من نوع المرحلة، نقرة تبدّل، وإعادة للافتراضي، وتحذير بلا خبير، ووزّعهم', async ({ page }) => {
  const calls = [];
  const few = [{ id: 'p1', name: 'أ', group_id: 'g0', levels: {} }, { id: 'p2', name: 'ب', group_id: null, levels: {} }, { id: 'p3', name: 'ج', group_id: null, levels: {} }];
  const gs = [{ id: 'g0', name: 'المجموعة 1', advisor_expert_id: 'e1' }, { id: 'g1', name: 'المجموعة 2', advisor_expert_id: null }];
  const stages = [{ key: 'training', title_ar: 'التدريب', default_mode: 'shared' }, { key: 'ojt', title_ar: 'التوجيه', default_mode: 'groups' }, { key: 'profile', title_ar: 'الملف', default_mode: 'individual' }];
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const replies = {
      'admin.programs': { success: true, programs: [{ id: 'pa', name: 'برنامج القادة', is_default: true, requirements: 35, versions: [] }], cohorts, organizations: [] },
      'admin.cohort-groups': { success: true, cohort: cohorts[0], members: few, groups: gs, stages, group_advisor_ready: true, experts: [{ id: 'e1', full_name: 'خبير' }] },
      'admin.cohort-team': { success: true, team_max: 30, cohort: cohorts[0], rows: [], groups: [], coverage: null, experts: [] },
    };
    await route.fulfill({ json: replies[b.action] ?? { success: true, items: [], orgs: [], participants: [] } });
  });
  await page.goto(BASE);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin' }, ts: Date.now() })));
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  await goSection(page, 'البرامج والدفعات');
  await page.getByRole('button', { name: /^إجراءات أخرى للدفعة/ }).first().click();
  await page.getByRole('menuitem', { name: 'الفريق والمجموعات' }).click();
  const dlg = page.getByRole('dialog', { name: 'الفريق والمجموعات: دفعة نوفمبر 2026' });
  await dlg.getByRole('tab', { name: 'المجموعات ونمط العمل' }).click();
  // المجموعات قبل نمط العمل
  const top = async (loc) => (await loc.boundingBox()).y;
  expect(await top(dlg.locator('.tm-groups'))).toBeLessThan(await top(dlg.getByTestId('work-modes')));
  await expect(dlg.getByTestId('groups-no-expert')).toHaveText('بلا خبير: المجموعة 2، فيتابع أعضاءها مستشار الدفعة.');
  await expect(dlg.getByTestId('mode-training')).toHaveAttribute('data-mode', 'shared');
  await expect(dlg.getByTestId('mode-ojt')).toHaveAttribute('data-mode', 'groups');
  await expect(dlg.getByTestId('mode-profile')).toHaveAttribute('data-mode', 'individual');
  // معاني الأنماط مطوية في «كيف تُقرأ» لا بين الشرائح وزر الحفظ
  await expect(dlg.locator('.la-mode-legend')).toBeHidden();
  await dlg.getByTestId('how-work-modes').locator('summary').click();
  await expect(dlg.locator('.la-mode-legend')).toBeVisible();
  await expect(dlg.getByTestId('work-modes')).toContainText('يرى المشارك في المرحلة مجموعته وخبيرها');
  await expect(dlg.getByRole('button', { name: 'حفظ نمط العمل' })).toBeDisabled();
  await dlg.getByTestId('mode-training').click();
  await expect(dlg.getByTestId('mode-training')).toHaveAttribute('data-mode', 'groups');
  await dlg.getByRole('button', { name: 'حفظ نمط العمل' }).click();
  await expect.poll(() => calls.find((c) => c.action === 'admin.cohort-save')?.stage_modes).toEqual({ training: 'groups' });
  await dlg.getByRole('button', { name: 'إعادة للافتراضي' }).click();
  await expect(dlg.getByTestId('mode-training')).toHaveAttribute('data-mode', 'shared');
  // وزّعهم: اثنان بلا مجموعة إلى الأصغر تباعًا (المجموعة 2 ثم المجموعة 1 عند التعادل)
  await dlg.getByTestId('groups-unassigned').getByRole('button', { name: 'وزّعهم' }).click();
  await expect.poll(() => calls.filter((c) => c.action === 'admin.cohort-group-assign').map((c) => [c.participant_id, c.group_id])).toEqual([['p2', 'g1'], ['p3', 'g0']]);
});
