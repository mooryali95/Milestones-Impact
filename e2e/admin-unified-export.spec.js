// «تصدير المبادرات» الموحد (قرار المالك 2026-11-30): زر ظاهر في صف الدفعة يفتح نافذة واحدة بالنطاق والمحتوى والصيغة.
// المدير ذو الكتابة يرى نسخة المالك وWord، و«عرض فقط» لا يراهما. كل وثيقة تُطلب من admin.doc-export بصيغتها ونطاقها
// (فيسجلها الخادم)، والجهة بكل دفعاتها من admin.cohort-export بنطاق organization. الخلفية مُحاكاة.
import { openLaNav } from './support/la-nav.js';
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { unzipSync } from 'fflate';

const BASE = 'http://localhost:4303/';
const programs = [{ id: 'pa', name: 'برنامج القادة', is_default: true, requirements: 4, versions: [] }];
const cohorts = [{ id: 'c1', name: 'سفراء 2026', organization_id: 'o1', program_id: 'pa', status: 'running', starts_on: '2026-09-01', delivery: {}, enrolled: 0, members: 2 }];
const organizations = [{ id: 'o1', name: 'جمعية سفراء', status: 'active', seats: 50, seats_used: 2 }];
const rows = [
  { participant_id: 'p1', full_name: 'أحمد', organization: 'جمعية سفراء', initiative: 'رقمنة الأرشيف', doc_status: 'approved', approved_at: '2026-11-21' },
  { participant_id: 'p2', full_name: 'سارة', organization: 'جمعية سفراء', initiative: 'تسريع الخدمة', doc_status: 'preview' },
];

// العد المسبق كالخادم (count_only): الصيغة المعتمدة تستثني غير المعتمدة، وعضو بلا بطاقة وحساب اختبار مستثنيان بسببهما
const countOnly = (b) => {
  const ok = b.format === 'approved' ? rows.filter((r) => r.doc_status === 'approved') : rows;
  const skipped = [{ participant_id: 'p3', full_name: 'منى', reason: 'no_card' }, { participant_id: 't', full_name: 'اختبار', reason: 'test' },
    ...rows.filter((r) => !ok.includes(r)).map((r) => ({ participant_id: r.participant_id, full_name: r.full_name, reason: 'not_approved' }))];
  return { success: true, count_only: true, counts: { approved: ok.filter((r) => r.doc_status === 'approved').length, preview: ok.filter((r) => r.doc_status !== 'approved').length, skipped: skipped.length }, skipped };
};

async function setup(page, role = 'admin') {
  const calls = [];
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const replies = {
      'admin.orgs': { success: true, orgs: [], unassigned: {} },
      'admin.participants': { success: true, participants: [] },
      'admin.programs': { success: true, programs, cohorts, organizations },
      'admin.cohort-export': b.count_only ? countOnly(b) : { success: true, cohort: b.scope === 'organization' ? null : { id: 'c1', name: 'سفراء 2026' }, rows, volumes: [] },
      'admin.doc-export': { success: true, doc: { meta: { ref: `MI-${b.participant_id}`, status: b.participant_id === 'p1' ? 'approved' : 'submitted' }, sections: [] }, pdf: null },
    };
    await route.fulfill({ json: replies[b.action] ?? { success: false, message: 'غير متوقع' } });
  });
  await page.goto(BASE);
  await page.evaluate((r) => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: r }, ts: Date.now() })), role);
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  await openLaNav(page); await page.getByRole('button', { name: 'البرامج والدفعات' }).click();
  return calls;
}
const openUx = async (page) => {
  await page.getByRole('button', { name: 'تصدير المبادرات: الدفعة «سفراء 2026»' }).click();
  return page.getByRole('dialog', { name: 'تصدير المبادرات' });
};

test('زر ظاهر في صف الدفعة، وWord للمدير: ZIP واحد بأسماء منتظمة وملف بيان، وكل وثيقة مطلوبة بصيغتها', async ({ page }) => {
  const calls = await setup(page);
  const dlg = await openUx(page);
  await expect(dlg.getByTestId('unified-export-format')).toContainText('نسخة المالك');
  await expect(dlg.getByTestId('unified-export-format')).toContainText('نسخة بلا علامات');
  await expect(dlg.getByTestId('unified-export-count')).toHaveText('يدخل 1 من 4، ويُستثنى 3: 1 بلا بطاقة بعد، و1 غير معتمدة، و1 حساب اختبار.');
  // الفتح عد مسبق وحده: لا طلب صفوف ولا سطر تصدير قبل «تصدير»
  expect(calls.filter((c) => c.action === 'admin.cohort-export').every((c) => c.count_only === true)).toBe(true);
  await dlg.getByText('Word قابل للتحرير').click();
  await dlg.getByText('بطاقة المبادرة وحدها').click();
  await expect(dlg.getByTestId('unified-export-count')).toContainText(/يدخل\s*2 من 4/);
  const [file] = await Promise.all([page.waitForEvent('download'), dlg.getByRole('button', { name: 'تصدير', exact: true }).click()]);
  expect(file.suggestedFilename()).toMatch(/^Milestone-Impact_Initiatives_Editable_\d{4}-\d{2}-\d{2}\.zip$/);
  const names = Object.keys(unzipSync(new Uint8Array(readFileSync(await file.path()))));
  expect(names).toContain('بيان.csv');
  expect(names.filter((n) => n.endsWith('.docx')).sort()).toEqual(['سفراء 2026_MI-p1_أحمد_قابل للتحرير_بطاقة.docx', 'سفراء 2026_MI-p2_سارة_قابل للتحرير_بطاقة.docx']);
  const docs = calls.filter((c) => c.action === 'admin.doc-export');
  expect(docs.map((c) => [c.participant_id, c.format, c.scope])).toEqual([['p1', 'word', 'cohort'], ['p2', 'word', 'cohort']]);
  await expect(dlg.getByTestId('unified-export-report')).toBeVisible();
});

test('«عرض فقط»: بلا نسخة المالك ولا Word، والجهة بكل دفعاتها بنطاق organization', async ({ page }) => {
  const calls = await setup(page, 'viewer');
  const dlg = await openUx(page);
  await expect(dlg.getByTestId('unified-export-format')).not.toContainText('نسخة المالك');
  await expect(dlg.getByTestId('unified-export-format')).not.toContainText('Word');
  await expect(dlg.getByTestId('unified-export-format')).not.toContainText('نسخة بلا علامات');
  await dlg.getByText(/الجهة بكل دفعاتها/).click();
  await expect.poll(() => calls.filter((c) => c.action === 'admin.cohort-export' && c.scope === 'organization').map((c) => c.organization_id)).toEqual(['o1']);
  await dlg.getByRole('button', { name: 'إغلاق' }).click();
  await expect(dlg).toBeHidden();
});
