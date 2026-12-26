// مرافق بناء المبادرة (4د): «تحتاج توجيهًا؟» عند التعثر، و«عندي سؤال هنا» إلى مختص يعرف السياق
// التصور: docs/content/2026-11-14-تصور-مرافق-بناء-المبادرة-v1.md
import { test, expect } from '@playwright/test';
import { openRow } from './doc-rows.js';

const APP = 'http://localhost:4304/';
const ago = (days) => new Date(Date.now() - days * 864e5).toISOString();

function server() {
  const calls = [];
  const sections = [
    { id: 'm-charter', key: 'initiative-charter', title: 'بطاقة المبادرة', icon: '◆', dimension: 'milestone', complete: true, missing: 0, status: 'reviewed', updated_at: ago(30) },
    { id: 'm-cost', key: 'cost-plan', title: 'الموارد والتكلفة', icon: '◆', dimension: 'milestone', complete: true, missing: 0, status: 'draft', updated_at: ago(9) },
    { id: 'm-raid', key: 'raid', title: 'سجل المخاطر', icon: '◆', dimension: 'milestone', complete: false, missing: 2, status: 'draft', updated_at: ago(20) },
  ];
  const capstone = () => ({
    success: true, initiative: 'موعد أول أقرب', scope: 'project', scope_title: 'مشروع', level: 'beginner', track: null,
    capstone: { status: 'draft', status_title: 'قيد البناء', summary: '' }, sections,
    checks: [{ key: 'cost-envelope', title: 'التكلفة مع الاحتياطي ضمن الموازنة المتاحة', ok: false, blocking: true, detail: 'التكلفة مع الاحتياطي 410,000 تتجاوز الميزانية 300,000.' }],
    readiness: 60, ready_min: 80, card: { state: 'approved', sla: 'يومي عمل' }, can_submit: false, blocker: 'فحوص لازمة', rubric: [],
  });
  const me = {
    success: true,
    participant: { id: 'p1', full_name: 'سارة الأحمد', email: 'sara@x.sa', status: 'enrolled' },
    profile: { full_name: 'سارة الأحمد', approved: true, level: 'beginner', track: { title: 'مسار' }, work_scope: 'project' },
    journey: [['profile', 'الملف الشخصي', 'admission', 'done'], ['assessment', 'تحديد المستوى', 'admission', 'done'], ['training', 'التدريب', 'qualification', 'active']]
      .map(([key, title_ar, phase, status]) => ({ key, title_ar, phase, status, items: [], done: 0, total: 0 })), progress: 80, passkeys: 1, prompt_passkey: false,
  };
  const suggest = () => ({
    success: true, requests: [], recent: [],
    roles: [{ key: 'coach', title: 'موجّه', hint: 'جلسات التوجيه' }, { key: 'specialist', title: 'خبير موضوعي', hint: 'تخصص في بُعد' }, { key: 'advisor', title: 'مستشار', hint: 'تقييم النماذج' }],
    dimensions: { milestone: 'Milestone', impact: 'Impact', leadership: 'Leadership' }, contexts: { program: 'خلال البرنامج', capstone: 'أثناء بناء المبادرة' },
    candidates: [{ id: 'e1', full_name: 'د. ريم الشهري', title: 'خبيرة إدارة مشاريع صحية', years: 12 }],
  });
  const reply = (b) => {
    calls.push(b);
    switch (b.action) {
      case 'me': return me;
      case 'capstone.get': return capstone();
      case 'experts.suggest': return suggest();
      case 'experts.choose': return { success: true, expert: 'د. ريم الشهري' };
      case 'certificate': return { success: true, certificate: null };
      default: return { success: true };
    }
  };
  return { calls, reply };
}

async function open(page, srv) {
  await page.route(/functions\/v1\/leaders-api/, (r) => r.fulfill({ json: srv.reply(JSON.parse(r.request().postData() || '{}')) }));
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_session', 'tok-stuck-0000000000000000000000'); });
  await page.goto(APP);
  await page.getByRole('button', { name: 'مبادرتي' }).first().click();
}

test('فحص لازم فاشل وفصله لم يُلمس أسبوعًا: «تحتاج توجيهًا؟» بأولويته، و«ليس الآن» لا يعيده', async ({ page }) => {
  const srv = server();
  await open(page, srv);
  const card = page.getByRole('region', { name: 'تحتاج توجيهًا؟' });
  await expect(card).toHaveAttribute('data-stuck', 'check');
  await expect(card).toContainText('التكلفة مع الاحتياطي ضمن الموازنة المتاحة');
  await expect(card.getByRole('button', { name: 'افتح «الموارد والتكلفة»' })).toBeVisible();
  await expect(card.getByRole('button', { name: 'اعرض المثال' })).toBeVisible();
  await card.getByRole('button', { name: 'ليس الآن' }).click();
  // الإشارة التالية: سجل المخاطر متوقف منذ 20 يومًا
  await expect(page.getByRole('region', { name: 'تحتاج توجيهًا؟' })).toHaveAttribute('data-stuck', 'draft');
  await page.reload();
  await page.getByRole('button', { name: 'مبادرتي' }).first().click();
  await expect(page.getByRole('region', { name: 'تحتاج توجيهًا؟' })).toContainText('«سجل المخاطر» متوقف منذ 20 يومًا');
});

// م2 «توحيد المداخل»: بطاقة التعثر وفحوص الوثيقة وزر الرأس تفتح المدخل الواحد «استشارة» بسياق الفصل والفحص، ونوع الحاجة في طريق الخبير
const DRAWER = (page) => page.getByRole('dialog', { name: 'استشارة', exact: true });

test('«أريد التحدث مع مختص»: نوع الحاجة يختار الدور، والوصف يحمل الفصل والفحص، ويُرسل مع السؤال', async ({ page }) => {
  const srv = server();
  await open(page, srv);
  await page.getByRole('region', { name: 'تحتاج توجيهًا؟' }).getByRole('button', { name: 'استشارة', exact: true }).click();
  const drawer = DRAWER(page);
  await expect(drawer).toHaveAttribute('data-consult-from', 'stuck');
  await expect(drawer.locator('.cs-chip')).toContainText('عن: الموارد والتكلفة · التكلفة مع الاحتياطي ضمن الموازنة المتاحة');
  await drawer.locator('[data-path="expert"]').click();
  await expect(drawer.locator('[data-consult-need]')).toBeVisible();
  await expect.poll(() => srv.calls.filter((c) => c.action === 'experts.suggest').at(-1)).toMatchObject({ role: 'specialist', dimension: 'milestone' });
  const note = drawer.getByRole('textbox');
  await expect(note).toHaveValue('فصل «الموارد والتكلفة» في وثيقة مبادرتي (التكلفة مع الاحتياطي ضمن الموازنة المتاحة). سؤالي: ');
  await drawer.getByRole('radio', { name: 'علقت ولا أعرف كيف أكمل' }).click();
  await expect.poll(() => srv.calls.filter((c) => c.action === 'experts.suggest').at(-1)?.role).toBe('coach');
  await note.fill(`${await note.inputValue()}هل أقلص النطاق أم أطلب موازنة أكبر؟`);
  expect(srv.calls.some((c) => c.action === 'experts.choose')).toBe(false);
  await drawer.getByRole('button', { name: 'اختره' }).click();
  await expect.poll(() => srv.calls.find((c) => c.action === 'experts.choose')).toMatchObject({
    role: 'coach', context: 'capstone', expert_id: 'e1', note: expect.stringContaining('هل أقلص النطاق أم أطلب موازنة أكبر؟'),
  });
});

test('«استشارة» بجانب الفحص الفاشل يفتح المدخل الواحد عن فصله وفحصه', async ({ page }) => {
  await open(page, server());
  // الفحوص مطوية في ذيل «ما بقي على وثيقتك» (تقرير خبراء الوثيقة، المرحلة 2)
  await openRow(page, 'tasks');
  const fold = page.getByTestId('doc-checks');
  if (!(await fold.evaluate((d) => d.open))) await fold.locator('summary').click();
  const btn = page.locator('.cp-checks').getByRole('button', { name: 'استشارة', exact: true });
  await btn.click();
  const drawer = DRAWER(page);
  await expect(drawer).toHaveAttribute('data-consult-from', 'check');
  await expect(drawer.locator('.cs-chip')).toContainText('عن: الموارد والتكلفة · التكلفة مع الاحتياطي');
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(btn).toBeFocused();
});

test('«مبادرتي»: سطر «استشارة» يفتح المدخل الواحد، لا لوحة في الصفحة ولا درج ثانٍ، وبطاقة التعثر تفتحه بسياقها', async ({ page }) => {
  await open(page, server());
  await expect(page.locator('.page.capstone > section.gd')).toHaveCount(0);
  await expect(page.locator('[data-guidance-button]')).toHaveCount(0);
  const btn = page.locator('.stp [data-consult-entry="capstone"]');
  await expect(btn).toHaveText('استشارة');
  await btn.click();
  const drawer = DRAWER(page);
  await expect(drawer).toBeVisible();
  await expect(page.locator('dialog[open]')).toHaveCount(1);
  await expect(drawer.locator('.cs-chip')).toContainText('عن: مبادرتي');
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(btn).toBeFocused();
  await page.getByRole('region', { name: 'تحتاج توجيهًا؟' }).getByRole('button', { name: 'استشارة', exact: true }).click();
  await expect(drawer.locator('.cs-chip')).toContainText('عن: الموارد والتكلفة');
  // «تغيير» يعيد إلى سياق القسم أو الرحلة كلها
  await drawer.getByRole('button', { name: 'تغيير' }).click();
  await expect(drawer.getByRole('group', { name: 'عن' }).getByRole('button')).toHaveText([/الموارد والتكلفة/, 'مبادرتي', 'رحلتك كلها']);
  await drawer.getByRole('button', { name: 'إغلاق', exact: true }).click();
  await expect(drawer).toBeHidden();
  await btn.click();
  await expect(drawer.locator('.cs-chip')).toContainText('عن: مبادرتي');
  await expect(drawer).not.toHaveAttribute('data-consult-from', /./);
});
