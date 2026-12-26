// التحديث الجزئي بعد إجراء على صفحة المبادرة (تصور صفحة المبادرة، المرحلة د): «علّمه مقروءًا» والملاحظة يُدمج ردهما (شريحة الفصل)
// في الفصل وحده، فلا يُطلب admin.capstone بعدها ولا يتحرك التمرير، والفشل يسترجع الحالة السابقة برسالة الخادم.
// والخادم الأقدم (بلا شريحة) يعود لإعادة الجلب الكاملة كما كانت
import { test, expect } from '@playwright/test';
import { capTab } from './support/cap-tabs.js';

const ADMIN = 'http://localhost:4303/';
const T0 = '2026-12-01T10:00:00Z', T1 = '2026-12-05T10:00:00Z', TR = '2026-12-10T10:00:00Z';
const field = (key, label, value) => ({ key, label, type: 'text', value });
const KEYS = ['problem', 'wbs', 'benefits-register', 'raid', 'stakeholders', 'milestone-register'];
const docSections = KEYS.map((k) => ({ key: k, title: `فصل ${k}`, fields: [field('a', 'سؤال', `إجابة ${k}`)] }));
const world = () => KEYS.map((k, i) => ({ id: `m-${k}`, sub_id: `s-${k}`, key: k, title: `فصل ${k}`, icon: '◆', dimension: 'milestone', complete: true, missing: 0,
  status: 'submitted', updated_at: T1, reviewed_at: i === 0 ? T0 : null, chapter_note: true }));

function server({ slice = true, fail = false, approved = false } = {}) {
  const calls = [];
  const secs = world();
  const doc = { meta: { initiative: 'رقمنة خدمات المستفيدين', participant: { name: 'سارة الأحمد' }, org: { name: 'جهة التجربة' }, scope_title: 'مشروع', track: { title: 'مسار التنفيذ المؤثر' }, status: 'submitted' }, sections: docSections };
  const capstone = () => ({ success: true, doc, capstone: { status: approved ? 'approved' : 'draft', revisions: 0 }, ...(approved ? { qr_state: { qr: true, choice: 'follow', owner: null, available: true } } : {}), readiness: 60, sections: secs.map((x) => ({ ...x })), checks: [], leader: null, max_revisions: 1, rubric: [] });
  const route = async (r) => {
    const b = JSON.parse(r.request().postData() || '{}');
    calls.push(b);
    if (b.action === 'admin.capstone') {
      // لقطة قبل الكتابة، ثم تأخير الرد (تجديد الخلفية البطيء عند الفتح)
      const snap = capstone();
      if (srv.slow) await new Promise((ok) => setTimeout(ok, srv.slow));
      return r.fulfill({ json: snap });
    }
    if (b.action === 'admin.review-submission') {
      if (fail) return r.fulfill({ json: { success: false, message: 'تعذّر الحفظ الآن' } });
      const x = secs.find((s) => s.sub_id === b.id);
      x.reviewed_at = TR;
      if (!b.mark_read) { x.note = b.feedback || null; x.note_by = b.feedback ? { kind: 'admin', mine: true, at: TR } : undefined; }
      return r.fulfill({ json: slice && b.slice ? { success: true, slice: { participant_id: 'p1', section: { ...x }, decision_state: null, checks: [], readiness: 60 } } : { success: true } });
    }
    if (b.action === 'admin.capstone-options') return r.fulfill({ json: { success: true, qr_state: { qr: false, choice: b.qr, owner: null, available: true, admin: { by: 'مستشار', at: TR, reason: b.reason || null } }, doc_options: { admin: { qr: false } } } });
    return r.fulfill({ json: { success: true, orgs: [], unassigned: {}, capstones: [] } });
  };
  const srv = { slow: 0, calls, route, n: (a) => calls.filter((c) => c.action === a).length };
  return srv;
}
async function open(page, srv) {
  await page.setViewportSize({ width: 1280, height: 440 });
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, srv.route);
  await page.goto(ADMIN);
  await page.evaluate(() => sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مستشار', email: 'a@x', role_id: 'admin' }, ts: Date.now() })));
  await page.reload();
  await page.getByRole('button', { name: 'تطبيق القادة' }).click();
  await page.evaluate(() => { location.hash = '#/leaders/capstones/p1'; });
  await expect(page.getByRole('heading', { name: 'رقمنة خدمات المستفيدين' })).toBeVisible();
  await capTab(page, 'الفصول');
  // تجديد الخلفية عند الفتح ينتهي قبل العدّ
  await expect.poll(() => srv.n('admin.capstone')).toBeGreaterThan(0);
  await page.waitForTimeout(300);
}
const row = (page, k) => page.locator(`.cps-secs li[data-chapter="${k}"]`);
// «علّمه مقروءًا» والملاحظة في القارئ (التصميم المعتمد 2026-12-26)
const read = async (page, k) => { await row(page, k).getByTestId('chapter-read').click(); const r = page.getByTestId('chapter-reader'); await expect(r).toHaveAttribute('data-reading', k); return r; };

test('علّمه مقروءًا: الفصل والعداد يتحدثان بلا طلب admin.capstone، والتمرير والتركيز في موضعهما', async ({ page }) => {
  const srv = server();
  await open(page, srv);
  const before = srv.n('admin.capstone');
  const r = await read(page, 'raid');
  await r.getByTestId('mark-read').scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, 40));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  // الموضع كما تراه العين: مكان سطر ظاهر في الشاشة، لا مقدار التمرير (المتصفح يعوّض سطرًا زاد فوق الشاشة في دليل الشريط)
  const seenAt = () => row(page, 'wbs').evaluate((e) => Math.round(e.getBoundingClientRect().top));
  const y0 = await seenAt();
  await expect(page.getByTestId('read-counter')).toContainText('ولم تقرأ');
  await r.getByTestId('mark-read').click();
  await expect(r.getByTestId('mark-read')).toHaveCount(0);
  await expect(page.getByTestId('read-counter')).toContainText('قرأت منها واحدًا');
  await expect.poll(() => srv.calls.find((c) => c.action === 'admin.review-submission')).toMatchObject({ id: 's-raid', mark_read: true, slice: true });
  await page.waitForTimeout(500);
  expect(srv.n('admin.capstone')).toBe(before);
  await expect.poll(async () => Math.abs((await seenAt()) - y0)).toBeLessThanOrEqual(2);
  // ملاحظة جديدة على فصل آخر: تظهر من الشريحة، ولا إعادة جلب
  const w = await read(page, 'wbs');
  await w.getByTestId('note-edit').click();
  await w.locator('textarea').fill('وضّح حدود النطاق');
  await w.getByTestId('note-save').click();
  await expect(row(page, 'wbs').getByTestId('chapter-note')).toContainText('وضّح حدود النطاق');
  await page.waitForTimeout(500);
  expect(srv.n('admin.capstone')).toBe(before);
});

test('فشل الحفظ: يعود الفصل كما كان (لا «قرأته» متفائل باقٍ) برسالة الخادم، ولا إعادة جلب', async ({ page }) => {
  const srv = server({ fail: true });
  await open(page, srv);
  const before = srv.n('admin.capstone');
  const r = await read(page, 'raid');
  await r.getByTestId('mark-read').click();
  await expect(page.getByText('تعذّر الحفظ الآن')).toBeVisible();
  await expect(r.getByTestId('mark-read')).toHaveCount(1);
  await expect(page.getByTestId('read-counter')).toContainText('ولم تقرأ');
  expect(srv.n('admin.capstone')).toBe(before);
});

test('خادم بلا شريحة: يعود لإعادة الجلب الكاملة كما كان', async ({ page }) => {
  const srv = server({ slice: false });
  await open(page, srv);
  const before = srv.n('admin.capstone');
  await (await read(page, 'raid')).getByTestId('mark-read').click();
  await expect.poll(() => srv.n('admin.capstone')).toBe(before + 1);
  await expect(page.getByTestId('read-counter')).toContainText('قرأت منها واحدًا');
});

test('تجديد الفتح البطيء لا يكتب فوق «قرأته» المدموج بعده', async ({ page }) => {
  const srv = server();
  await open(page, srv);
  // العودة بعد أن يتجاوز عمر المحفوظ ثانيتين: يُعرض المحفوظ ويبدأ تجديد خلفي بطيء
  await page.evaluate(() => { location.hash = '#/leaders/capstones'; });
  await page.waitForTimeout(2200);
  srv.slow = 2500;
  const before = srv.n('admin.capstone');
  await page.evaluate(() => { location.hash = '#/leaders/capstones/p1'; });
  await expect(page.getByRole('heading', { name: 'رقمنة خدمات المستفيدين' })).toBeVisible();
  await capTab(page, 'الفصول');
  await expect.poll(() => srv.n('admin.capstone')).toBe(before + 1);
  const r = await read(page, 'raid');
  await r.getByTestId('mark-read').click();
  await expect(page.getByTestId('read-counter')).toContainText('قرأت منها واحدًا');
  // يصل رد التجديد (لقطة ما قبل الكتابة) بعد الدمج، والحالة المدموجة باقية
  await page.waitForTimeout(3000);
  await expect(r.getByTestId('mark-read')).toHaveCount(0);
  await expect(page.getByTestId('read-counter')).toContainText('قرأت منها واحدًا');
});

test('قرار رمز التحقق: يُدمج من الرد بلا إعادة جلب admin.capstone', async ({ page }) => {
  const srv = server({ approved: true });
  await open(page, srv);
  const before = srv.n('admin.capstone');
  await capTab(page, 'بعد الاعتماد');
  const qr = page.locator('.cps-qr');
  await expect(qr).toHaveAttribute('data-qr', 'on');
  await qr.getByLabel('منع').check();
  await qr.getByRole('button').last().click();
  await expect(qr).toHaveAttribute('data-qr', 'off');
  await expect.poll(() => srv.calls.find((c) => c.action === 'admin.capstone-options')).toMatchObject({ participant_id: 'p1', qr: 'withhold' });
  await page.waitForTimeout(500);
  expect(srv.n('admin.capstone')).toBe(before);
});
