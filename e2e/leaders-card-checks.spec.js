// فحوص بطاقة المبادرة عند الإرسال للاعتماد (N5 إلى N9، card-checks.js): الملخص بروابط والخطأ بجانب الحقل، وعدّاد الاسم،
// و«مطلوب للإرسال»، وتاريخ الأسبوع من بداية الدفعة، وتنبيه إعادة الإرسال بلا تعديل. الخلفية مُحاكاة
import { test, expect } from '@playwright/test';
import { openRow } from './doc-rows.js';
import { CARD_CHECKS_AR } from '../supabase/functions/leaders-api/labels.js';

const APP = 'http://localhost:4304/';
const SHOTS = process.env.CARD_SHOTS || '';
const SECTIONS = [{ id: 'm1', key: 'initiative-charter', title: 'بطاقة المبادرة', icon: '◆', dimension: 'milestone', complete: false, missing: 0, status: 'draft' }];
const FIELDS = [
  { key: 'title', label: 'اسم المبادرة', type: 'text' },
  { key: 'beneficiaries', label: 'من سيستفيد مباشرة، وكم عددهم؟', type: 'textarea', required: false },
  { key: 'start', label: 'البداية', type: 'text' }, { key: 'end', label: 'النهاية', type: 'text' },
  { key: 'sponsor', label: 'الراعي', type: 'text', required: false },
];
const ANS = { title: 'تقليل مدة انتظار المستفيدين في مراكز الخدمة لأن المراجعين ينتظرون أكثر من تسعة أيام', beneficiaries: '', start: 'الأسبوع 5–9', end: 'الأسبوع 4–8', sponsor: 'المدير العام أو الوكيل' };

function server(sub) {
  const calls = [];
  const me = { success: true, participant: { id: 'p1', full_name: 'سارة الأحمد', email: 'sara@x.sa', status: 'enrolled' },
    profile: { full_name: 'سارة الأحمد', approved: true, level: 'intermediate', track: { title: 'مسار التنفيذ المؤثر' }, work_scope: 'project' },
    journey: [['profile', 'الملف الشخصي', 'admission', 'done'], ['assessment', 'تحديد المستوى', 'admission', 'done'], ['training', 'التدريب', 'qualification', 'active']].map(([key, title_ar, phase, status]) => ({ key, title_ar, phase, status, items: [], done: 0, total: 0 })), progress: 80, passkeys: 1, prompt_passkey: false };
  const reply = (b) => {
    switch (b.action) {
      case 'me': return me;
      case 'capstone.get': return { success: true, initiative: 'مبادرة', scope: 'project', scope_title: 'مشروع', level: 'intermediate', track: null, capstone: { status: 'draft', status_title: 'قيد البناء', summary: '' },
        sections: SECTIONS, checks: [], readiness: 20, ready_min: 80, card: { state: 'draft', sla: 'يومي عمل' }, can_submit: false, blocker: '', rubric: [], examples: { doc: false } };
      case 'models.get': return { success: true, model: { id: 'm1', key: 'initiative-charter', dimension: 'milestone', title_ar: 'بطاقة المبادرة', points: 20, min_level: 'beginner', level: 'intermediate', fields: FIELDS },
        submission: sub, initiative: null, imports: {}, capstone: { status: 'draft', locked: false }, cohort_start: '2027-01-03', card_gate: 'approval' };
      case 'models.save': return { success: true, submission: { ...sub, status: b.submit ? 'submitted' : 'draft', answers: b.answers, updated_at: new Date().toISOString() } };
      default: return { success: true };
    }
  };
  return { calls, route: async (r) => { const b = JSON.parse(r.request().postData() || '{}'); calls.push(b); await r.fulfill({ json: reply(b) }); }, submits: () => calls.filter((c) => c.action === 'models.save' && c.submit) };
}
async function openCard(page, srv) {
  await page.route(/functions\/v1\/leaders-api/, srv.route);
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_write_view', 'full'); localStorage.setItem('mi_leaders_session', 'tok-cardchk-0000000000000000000'); });
  await page.goto(APP);
  await page.getByRole('button', { name: 'مبادرتي' }).first().click();
  // على الحاسوب من «كل الفصول»، وعلى الهاتف من زر «تابع» في رأس الوثيقة
  if (page.viewportSize().width > 900) await openRow(page, 'chapters');
  const side = page.getByRole('complementary', { name: 'خط الوثيقة' }).getByRole('button', { name: /بطاقة المبادرة/ }).first();
  await (page.viewportSize().width > 900 ? side : page.getByRole('button', { name: 'تابع: بطاقة المبادرة' })).click();
  await expect(page.getByRole('heading', { name: 'بطاقة المبادرة' })).toBeVisible();
}

for (const width of [390, 1280]) {
  test.describe(`العرض ${width}`, () => {
    test.use({ viewport: { width, height: width === 390 ? 844 : 900 }, deviceScaleFactor: 2 });
    test('الإرسال يُمنع بأخطاء بجانب حقولها وملخص بروابط، والعدّاد وتاريخ الأسبوع ظاهران', async ({ page }) => {
      const srv = server({ status: 'draft', answers: ANS, updated_at: '2026-12-01T10:00:00Z' });
      await openCard(page, srv);
      await expect(page.locator('[data-field="beneficiaries"] [data-testid="send-required"]')).toContainText(CARD_CHECKS_AR.sendRequired);
      await expect(page.getByTestId('name-counter')).toContainText('من 70 حرفًا');
      await expect(page.locator('[data-field="end"] [data-testid="week-anchor"]')).toHaveText('من 24 يناير 2027 إلى 27 فبراير 2027');
      await expect(page.getByTestId('sponsor-hint')).toHaveText(CARD_CHECKS_AR.sponsorOr);
      await page.getByRole('button', { name: /^تقديم/ }).click();
      const sum = page.getByTestId('error-summary');
      await expect(sum).toBeFocused();
      await expect(sum.getByTestId('card-check-item')).toHaveCount(3);
      await expect(page.locator('[data-field="start"] [data-testid="card-check-error"]')).toContainText(CARD_CHECKS_AR.startAfterEnd);
      await expect(page.locator('[data-field="title"] input')).toHaveAttribute('aria-invalid', 'true');
      await expect.poll(() => srv.submits().length).toBe(0);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/card-errors-${width}.png`, fullPage: true });
      // الرابط في الملخص ينقل التركيز إلى الحقل
      await sum.getByTestId('card-check-item').filter({ hasText: 'اسم المبادرة' }).getByRole('link').click();
      await expect(page.locator('[data-field="title"] input')).toBeFocused();
    });
  });
}

test('البطاقة المعادة بلا تعديل: ملاحظة الخبير وتأكيد قبل الإرسال، و«أرسلها كما هي» يرسل', async ({ page }) => {
  const ok = { title: 'تسريع صرف المستحقات', beneficiaries: 'عشرون موردًا من المتعاملين مع الإدارة كل شهر', start: 'الأسبوع 1', end: 'الأسبوع 4–8', sponsor: 'المدير العام' };
  const srv = server({ status: 'returned', answers: ok, feedback_ar: 'وضّح عدد المستفيدين ومن يشغّل الحل بعدها', reviewed_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z', unchanged_since_return: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await openCard(page, srv);
  await page.getByRole('button', { name: /^تقديم/ }).click();
  const box = page.getByTestId('resend-unchanged');
  await expect(box).toContainText(CARD_CHECKS_AR.unchangedAsk);
  await expect(box).toContainText('وضّح عدد المستفيدين');
  await expect.poll(() => srv.submits().length).toBe(0);
  if (SHOTS) await box.screenshot({ path: `${SHOTS}/card-resend-1280.png` });
  await box.getByRole('button', { name: CARD_CHECKS_AR.unchangedSend }).click();
  await expect.poll(() => srv.submits().length).toBe(1);
});
