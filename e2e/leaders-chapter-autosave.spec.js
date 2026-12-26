// حفظ فصل الوثيقة لا يضيع آخر تعديل (leaders-app/src/autosave.js): ما كُتب أثناء طلب حفظ جارٍ يبقى غير محفوظ ويُرسل
// بعده، وإخفاء الصفحة ومغادرة الحقل يحفظان فورًا، ورابط الرجوع إلى الوثيقة يمر بحفظ الفصل قبل أن يغادره.
import { test, expect } from '@playwright/test';
import { openRow } from './doc-rows.js';

const APP = 'http://localhost:4304/';
const SECTIONS = [
  { id: 'm1', key: 'initiative-charter', title: 'بطاقة المبادرة', icon: '◆', dimension: 'milestone', complete: false, missing: 1, status: 'draft' },
  { id: 'm2', key: 'options-analysis', title: 'المبرر والبدائل', icon: '◆', dimension: 'impact', complete: false, missing: 1, status: null },
];

function server({ saveFail = false } = {}) {
  const calls = [];
  const gates = [];
  let hold = false;
  const me = {
    success: true,
    participant: { id: 'p1', full_name: 'سارة الأحمد', email: 'sara@x.sa', status: 'enrolled' },
    profile: { full_name: 'سارة الأحمد', approved: true, level: 'beginner', track: { title: 'مسار التنفيذ المؤثر' }, work_scope: 'project' },
    journey: [['profile', 'الملف الشخصي', 'admission', 'done'], ['assessment', 'تحديد المستوى', 'admission', 'done'], ['training', 'التدريب', 'qualification', 'active']]
      .map(([key, title_ar, phase, status]) => ({ key, title_ar, phase, status, items: [], done: 0, total: 0 })), progress: 80, passkeys: 1, prompt_passkey: false,
  };
  const model = (id) => ({ id, key: SECTIONS.find((x) => x.id === id).key, dimension: 'milestone', title_ar: SECTIONS.find((x) => x.id === id).title, points: 20, min_level: 'beginner', level: 'beginner',
    fields: [{ key: 'note', type: 'textarea', label: 'ما المبادرة؟', required: true }] });
  const reply = (b) => {
    switch (b.action) {
      case 'me': return me;
      case 'capstone.get': return {
        success: true, initiative: 'موعد أول أقرب', scope: 'project', scope_title: 'مشروع', level: 'beginner', track: null,
        capstone: { status: 'draft', status_title: 'قيد البناء', summary: '' }, sections: SECTIONS, checks: [], readiness: 20, ready_min: 80,
        card: { state: 'approved', sla: 'يومي عمل' }, can_submit: false, blocker: 'فصول لم تكتمل', rubric: [], examples: { doc: false },
      };
      case 'models.get': return { success: true, model: model(b.id), submission: { status: 'draft', answers: {}, updated_at: '2026-12-01T10:00:00Z' }, initiative: 'موعد أول أقرب', imports: {}, capstone: { status: 'draft', locked: false } };
      case 'models.save': return saveFail ? { success: false, code: 'bad_request', message: 'تعذر الحفظ' } : { success: true, submission: { status: 'draft', answers: b.answers, updated_at: new Date().toISOString() } };
      default: return { success: true };
    }
  };
  const route = async (r) => {
    const b = JSON.parse(r.request().postData() || '{}');
    calls.push(b);
    // طلب حفظ معلَّق حتى يطلقه الاختبار: يحاكي شبكة بطيئة
    if (b.action === 'models.save' && hold) await new Promise((res) => gates.push(res));
    await r.fulfill({ json: reply(b) });
  };
  return { calls, route, holdSaves: (on) => { hold = on; }, release: () => { while (gates.length) gates.shift()(); }, saves: () => calls.filter((c) => c.action === 'models.save') };
}

async function openChapter(page, srv) {
  await page.route(/functions\/v1\/leaders-api/, srv.route);
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_session', 'tok-autosave-0000000000000000000'); });
  await page.goto(APP);
  await page.getByRole('button', { name: 'مبادرتي' }).first().click();
  await openRow(page, 'chapters');
  await page.getByRole('complementary', { name: 'خط الوثيقة' }).getByRole('button', { name: /بطاقة المبادرة/ }).first().click();
  await expect(page.getByRole('heading', { name: 'بطاقة المبادرة' })).toBeVisible();
  return page.locator('form textarea').first();
}

test('ما كُتب أثناء حفظ جارٍ لا يُعلَّم محفوظًا، ويُرسل بعده', async ({ page }) => {
  const srv = server();
  const box = await openChapter(page, srv);
  srv.holdSaves(true);
  await box.fill('السطر الأول');
  await expect.poll(() => srv.saves().length, { timeout: 6000 }).toBe(1);
  await expect(page.getByTestId('save-state')).toHaveAttribute('data-state', 'saving');
  await box.fill('السطر الأول والسطر الأخير');
  srv.holdSaves(false);
  srv.release();
  // نجاح الطلب الأقدم لا يجعل الأحدث محفوظًا: يُرسل الأحدث بعده مباشرة
  await expect.poll(() => srv.saves().length, { timeout: 6000 }).toBe(2);
  expect(srv.saves()[1].answers.note).toBe('السطر الأول والسطر الأخير');
  await expect(page.getByTestId('save-state')).toHaveAttribute('data-state', 'saved');
});

test('إخفاء الصفحة يحفظ ما كُتب فورًا دون انتظار المهلة', async ({ page }) => {
  const srv = server();
  const box = await openChapter(page, srv);
  await box.fill('كتبته ثم أغلقت الشاشة');
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(() => srv.saves().length, { timeout: 1500 }).toBe(1);
  expect(srv.saves()[0].answers.note).toBe('كتبته ثم أغلقت الشاشة');
});

test('مغادرة الحقل إلى خارج الورقة تحفظ الآن', async ({ page }) => {
  const srv = server();
  const box = await openChapter(page, srv);
  await box.fill('ثم ضغطت خارج الحقل');
  await page.getByRole('heading', { name: 'بطاقة المبادرة' }).click();
  await box.evaluate((el) => el.blur());
  await expect.poll(() => srv.saves().length, { timeout: 1500 }).toBe(1);
});

test('رابط الرجوع إلى الوثيقة يحفظ الفصل قبل أن يغادره، ثم يعيد تحميل الوثيقة', async ({ page }) => {
  const srv = server();
  const box = await openChapter(page, srv);
  await box.fill('قبل الرجوع مباشرة');
  const loadsBefore = srv.calls.filter((c) => c.action === 'capstone.get').length;
  await page.getByRole('button', { name: '→ وثيقة مبادرتك' }).click();
  // صفحة الوثيقة ظهرت، والفصل أُغلق (عنوانه اسمه وحده، وعنوان الخطوة في الوثيقة أطول منه)
  await expect(page.locator('.stp-head')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'بطاقة المبادرة', exact: true })).toBeHidden();
  const iSave = srv.calls.findIndex((c) => c.action === 'models.save');
  const iLoad = srv.calls.findIndex((c, k) => c.action === 'capstone.get' && srv.calls.slice(0, k + 1).filter((x) => x.action === 'capstone.get').length > loadsBefore);
  expect(iSave).toBeGreaterThan(-1);
  expect(iSave).toBeLessThan(iLoad);
  expect(srv.calls[iSave].answers.note).toBe('قبل الرجوع مباشرة');
});

test('تعذّر الحفظ يبقي المشارك في الفصل عند الرجوع، وما كتبه في الصفحة', async ({ page }) => {
  const srv = server({ saveFail: true });
  const box = await openChapter(page, srv);
  await box.fill('لم يصل إلى الخادم');
  await page.getByRole('button', { name: '→ وثيقة مبادرتك' }).click();
  await expect(page.getByTestId('save-state')).toHaveAttribute('data-state', 'error');
  await expect(page.getByRole('heading', { name: 'بطاقة المبادرة' })).toBeVisible();
  await expect(box).toHaveValue('لم يصل إلى الخادم');
});
