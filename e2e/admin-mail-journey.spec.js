// «رحلة البريد» في مركز البريد (طابور القرار، المرحلة ج): بطاقة لكل نوع بمتى ولمن وطبقته ومفتاحه وعدّ سبعة أيام وعيّنته مع
// «أرسل نسخة لي»، ورحلة المشارك مرحلةً مرحلة. الرد مبني بالفهرس نفسه الذي يقرؤه الخادم (journeyView)، والخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { journeyView, tallyTypes } from '../supabase/functions/leaders-api/mail-catalog.js';

const BASE = process.env.E2E_ADMIN_URL || 'http://localhost:4303/';
const PILOT = '00000000-0000-4000-8000-000000960050';
const rows = [
  ...Array.from({ length: 4 }, () => ({ mail_type: 'decision-queue', status: 'sent' })),
  { mail_type: 'capstone-review', status: 'sent' }, { mail_type: 'payment', status: 'blocked' }, { mail_type: null, status: 'sent' },
];
const gallery = [{ key: 'decision-queue', label: 'بانتظار قرارك: البريد المجمّع للخبير' }, { key: 'capstone-reviewer', label: 'وثيقة مبادرة بانتظار مراجعة المستشار' }, { key: 'signin', label: 'رمز دخول المشارك' }];
const journey = (counted = true) => ({ success: true, days: 7, ...journeyView({ counts: counted ? tallyTypes(rows) : null, gallery, ctx: { dq: { experts: [PILOT] } } }) });
const sample = { success: true, mails: [{ key: 'decision-queue', family: 'experts', label: 'بانتظار قرارك', subject: 'في «ينتظرك» 3 عناصر بانتظار قرارك', html: '<p>عيّنة البريد المجمّع</p>' }] };

async function setup(page, { counted = true } = {}) {
  const calls = [];
  await page.route(/functions\/v1\/admin-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    const replies = { 'security-status': { success: true, passkeys: [], passkey_only: false, method: 'passkey' }, 'sessions-list': { success: true, sessions: [] } };
    await route.fulfill({ json: replies[b.action] ?? { success: true, contacts: [] } });
  });
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const replies = {
      'admin.mail-journey': journey(counted), 'admin.mail-gallery': sample, 'admin.mail-send-test': { success: true, to: 'o@x.com' },
      'admin.ops-health': { success: true, mail: { key: true, cap: 80, sent: 0, codes: { failed: 0, blocked: 0 }, queue: { waiting: 0 } }, slack: { configured: true, missing: [], readable: true }, alerts: { email: true, webhook: false, slack: true } },
    };
    await route.fulfill({ json: replies[b.action] ?? { success: true } });
  });
  await page.goto(BASE);
  await page.evaluate(() => {
    sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'المالك', email: 'o@x.com', role_id: 'super_admin', is_owner: true }, ts: Date.now() }));
    localStorage.clear();
  });
  await page.goto(`${BASE}#/leaders/mailcenter/journey`);
  await page.reload();
  await expect(page.getByRole('tab', { name: 'رحلة البريد' })).toHaveAttribute('aria-selected', 'true');
  return calls;
}

test('رحلة البريد: بطاقة لكل نوع بمتى ولمن وطبقته ومفتاحه الحي وعدّ سبعة أيام، والعيّنة و«أرسل نسخة لي»', async ({ page }) => {
  const calls = await setup(page);
  const dq = page.locator('[data-type="decision-queue"]');
  await expect(dq.getByRole('heading', { name: /بانتظار قرارك/ })).toBeVisible();
  await expect(dq.locator('.mj-count b')).toHaveText('4');
  await expect(dq.getByText('طابور القرار', { exact: true })).toBeVisible();
  await expect(dq.locator('[data-switch]')).toHaveAttribute('data-switch', 'partial');
  await expect(dq.getByText(/خبراء التجربة \(1\)/)).toBeVisible();
  // ما حُجب يُقال على بطاقته، وغير المصنّف في الملخص
  await expect(page.locator('[data-type="payment"]').getByText('1 لم يخرج')).toBeVisible();
  await expect(page.locator('.mj-kpis')).toContainText('5أُرسل في آخر 7 أيام');
  // المعدود يطابق عدده: 8 أنواع، 1 نوع، 1 رسالة، و44 نوعًا
  await expect(page.locator('.mj-kpis')).toContainText('8أنواع في طابور القرار');
  await expect(page.locator('.mj-kpis')).toContainText('1نوع لا يُرسل الآن');
  await expect(page.locator('.mj-kpis')).toContainText('1رسالة بلا نوع');
  await expect(page.locator('.mj-intro h3 small')).toHaveText(/44 نوعًا/);
  // مرشح الجمهور
  await page.getByRole('group', { name: 'الجمهور' }).getByRole('button', { name: 'الخبير' }).click();
  await expect(page.locator('[data-type="payment"]')).toHaveCount(0);
  await expect(page.locator('[data-type="card-review"]')).toBeVisible();
  // العيّنة من المعرض نفسه بمفتاحها، ونسخة إلى بريد المدير
  await dq.getByRole('button', { name: 'العيّنة' }).click();
  await expect(dq.locator('iframe.mj-frame')).toBeVisible();
  await expect(dq.getByText('في «ينتظرك» 3 عناصر بانتظار قرارك')).toBeVisible();
  expect(calls.find((c) => c.action === 'admin.mail-gallery')?.key).toBe('decision-queue');
  await dq.getByRole('button', { name: 'أرسل نسخة لي' }).click();
  await expect(page.getByText('أُرسلت نسخة تجريبية إلى o@x.com')).toBeVisible();
  expect(calls.find((c) => c.action === 'admin.mail-send-test')?.key).toBe('decision-queue');
  // المفتاح يُغيَّر في موضعه: «قواعد التوجيه»
  await dq.getByRole('button', { name: /غيّره من «قواعد التوجيه»/ }).click();
  await expect(page).toHaveURL(/#\/leaders\/mailcenter\/routing$/);
});

test('رحلة المشارك: المراحل بترتيبها وما يصل كل جمهور فيها، والنقر ينقل إلى بطاقة النوع', async ({ page }) => {
  await setup(page);
  await page.getByRole('group', { name: 'العرض' }).getByRole('button', { name: 'رحلة المشارك' }).click();
  const stages = page.locator('.mj-stage');
  await expect(stages).toHaveCount(7);
  await expect(stages.first()).toContainText('الدخول والتسجيل');
  const cap = page.locator('[data-stage="capstone"]');
  await expect(cap.getByText('ويصل الخبير')).toBeVisible();
  await expect(cap.getByText('ويصل الإدارة')).toBeVisible();
  await cap.getByRole('button', { name: 'وثيقة مبادرة بانتظار المراجعة' }).click();
  const card = page.locator('[data-type="capstone-review"]');
  await expect(card).toBeVisible();
  await expect(card).toHaveClass(/open/);
});

test('قبل ترحيل النوع: العدّ ينتظر ويُقال، والباقي يعمل', async ({ page }) => {
  await setup(page, { counted: false });
  await expect(page.getByText('العدّ ينتظر ترحيل نوع الرسالة في سجل البريد، والباقي يعمل.')).toBeVisible();
  await expect(page.locator('[data-type="decision-queue"] .mj-count b')).toHaveCount(0);
  await expect(page.locator('[data-type="decision-queue"]')).toBeVisible();
});
