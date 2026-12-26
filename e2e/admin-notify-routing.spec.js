// قسم «التوجيه» في مركز البريد (مركز الإشعارات، المرحلة 4): المصفوفة والإعدادات الجاهزة والصفوف المقفلة وصحة القنوات
// ومعاينة أثر 7 أيام وموعد الملخص، والحفظ للمالك وحده. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';

const BASE = 'http://localhost:4303/';
const center = {
  success: true, counter_ok: true, budget: { cap: 80, sent: 10, remaining: 70, pct: 12, codes: 4, nonCode: 6, nonCodeLimit: 40, nonCodeLeft: 34, state: 'ok' },
  budget_ar: 'الحصة سليمة', next_free_at: null, by_kind: { code: 4, notify: 6 }, by_source: { 'leaders-api': 10 }, blocked_24h: 0, failed_24h: 0,
  series: Array.from({ length: 14 }, (_, i) => ({ day: `2026-11-${String(i + 1).padStart(2, '0')}`, sent: i, blocked: 0, failed: 0 })),
  queue: [], lost: [], provider: { readable: false, reason: 'غير متاح', domains: [], quota: {}, usage: null }, retention_days: 180, traceable: true, alert_channel: true,
};
const routing = (over = {}) => ({
  success: true, ready: true, settings: { preset: 'balanced', rows: {}, digest_hour: 9 }, saved: false, updated: null, legacy_payment_owner: false,
  owner: true, days: 7, counts: { mail_quota_70: 5, cert_key_missing: 1, sponsor_request: 3, expert_profile_done: 4 }, count_errors: [], capped: false,
  alert_mail_week: 9, alert_email: true, ...over,
});
const health = {
  success: true, mail: { key: true, cap: 80, sent: 10, codes: { failed: 0, blocked: 0 }, queue: { waiting: 0 } },
  slack: { configured: true, missing: [], readable: true, ok_at: new Date(Date.now() - 5 * 60e3).toISOString(), error_at: null, error: null },
  alerts: { email: true, webhook: false, slack: true },
};

async function setup(page, over = {}, save = { success: true, notice: { mailed: 2, changes: 1 } }) {
  const calls = [];
  await page.route(/functions\/v1\/admin-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    const replies = { 'security-status': { success: true, passkeys: [], passkey_only: false, method: 'passkey' }, 'sessions-list': { success: true, sessions: [] } };
    await route.fulfill({ json: replies[b.action] ?? { success: true, contacts: [] } });
  });
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const replies = { 'admin.mail-center': center, 'admin.notify-routing': routing(over), 'admin.ops-health': health, 'admin.settings-save': save };
    await route.fulfill({ json: replies[b.action] ?? { success: true } });
  });
  await page.goto(BASE);
  await page.evaluate(() => {
    sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'المالك', email: 'o@x.com', role_id: 'super_admin', is_owner: true }, ts: Date.now() }));
    localStorage.clear();
  });
  await page.goto(`${BASE}#/leaders/mailcenter/routing`);
  await page.reload();
  await expect(page.locator('[data-section="routing"]')).toBeVisible();
  return calls;
}
const sec = (page) => page.locator('[data-section="routing"]');

test('التوجيه: «متوازن» افتراضيًا، والمقفل لا يُطفأ، والقناة غير المسموحة غائبة، وصحة القنوات والمعاينة وموعد الملخص', async ({ page }) => {
  await setup(page);
  const s = sec(page);
  await expect(s.getByRole('radio', { name: /متوازن/ })).toBeChecked();
  await expect(s.getByText('(الافتراضي)')).toBeVisible();
  // طلب حذف بيانات: صف مقفل، بريده مختار ومعطل
  const erase = s.locator('tr[data-event="erase_request"]');
  await expect(erase.getByText('لا يمكن إيقافه')).toBeVisible();
  await expect(erase.getByRole('checkbox', { name: /بريد$/ })).toBeChecked();
  await expect(erase.getByRole('checkbox', { name: /بريد$/ })).toBeDisabled();
  await expect(erase.getByRole('checkbox', { name: /Slack فوري$/ })).toBeEnabled();
  // مفتاح المساعد لا بريد له
  await expect(s.locator('tr[data-event="agent_key_changed"]').getByRole('checkbox', { name: /بريد$/ })).toHaveCount(0);
  // المعلوماتي في الملخص اليومي
  await expect(s.locator('tr[data-event="expert_profile_done"]').getByRole('checkbox', { name: /الملخص اليومي$/ })).toBeChecked();
  await expect(s.getByText('Slack', { exact: true })).toBeVisible();
  await expect(s.getByText(/آخر نجاح منذ/)).toBeVisible();
  await expect(s.locator('[data-impact="draft"]')).toHaveText('1');
  await expect(s.locator('[data-impact="saved"]')).toHaveText('1');
  await expect(s.getByText(/ووصل بريد التنبيه فعلًا 9 رسالة/)).toBeVisible();
  await expect(s.getByLabel('ساعة الملخص اليومي بتوقيت الرياض')).toHaveValue('9');
  await expect(s.getByRole('button', { name: 'احفظ القواعد' })).toBeDisabled();
});

test('التوجيه: «كل شيء» يغير المعاينة، والحفظ بعد تأكيد يرسل الصفوف الدنيا وساعة الملخص ويذكر البريد الأمني', async ({ page }) => {
  const calls = await setup(page);
  const s = sec(page);
  await s.getByRole('radio', { name: /كل شيء/ }).check();
  // المهم بالبريد أيضًا: 1 حرج + 5 + 3
  await expect(s.locator('[data-impact="draft"]')).toHaveText('9');
  await s.locator('tr[data-event="sponsor_request"]').getByRole('checkbox', { name: /بريد$/ }).uncheck();
  await expect(s.locator('tr[data-event="sponsor_request"]')).toHaveClass(/custom/);
  await s.getByLabel('ساعة الملخص اليومي بتوقيت الرياض').selectOption('8');
  await s.getByRole('button', { name: 'احفظ القواعد' }).click();
  expect(calls.some((c) => c.action === 'admin.settings-save')).toBe(false);
  await page.getByRole('alertdialog').getByRole('button', { name: 'احفظ القواعد' }).click();
  await expect(page.getByText('حُفظت القواعد، وأُرسل البريد الأمني إلى 2 من الملاك')).toBeVisible();
  const saved = calls.find((c) => c.action === 'admin.settings-save');
  expect(saved.group).toBe('notifications');
  expect(saved.values).toEqual({ preset: 'all', rows: { sponsor_request: { email: false, slack: true, digest: true } }, digest_hour: 8 });
});

test('التوجيه: رفض الخادم يظهر برسالته', async ({ page }) => {
  await setup(page, {}, { success: false, code: 'locked_row', message: 'صف مقفل لا يُطفأ بريده: رسائل الأمان والمال والحذف تصل بالبريد دائمًا' });
  const s = sec(page);
  await s.getByRole('radio', { name: /هادئ/ }).check();
  await s.getByRole('button', { name: 'احفظ القواعد' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'احفظ القواعد' }).click();
  await expect(s.getByRole('alert')).toContainText('صف مقفل لا يُطفأ بريده');
});

test('التوجيه: المدير غير المالك يرى المصفوفة معطلة بلا زر حفظ، والمفتاح القديم للدفعة يظهر في صفيها', async ({ page }) => {
  await setup(page, { owner: false, legacy_payment_owner: true });
  const s = sec(page);
  await expect(s.getByText('الحفظ للمالك وحده. ترى هنا ما يجري الآن.')).toBeVisible();
  await expect(s.getByRole('radio', { name: /هادئ/ })).toBeDisabled();
  await expect(s.getByRole('button', { name: 'احفظ القواعد' })).toHaveCount(0);
  await expect(s.getByText(/مفتاح «تنبيه الإدارة عند كل دفعة» القديم مفتوح/)).toBeVisible();
  await expect(s.locator('tr[data-event="payment_new"]').getByRole('checkbox', { name: /بريد$/ })).toBeChecked();
});

// افتراضيات ما ينتظر قرار الخبير (طابور القرار، المرحلة ب): مطفأ للجميع، وخبراء التجربة، ومفتاح بريد الإدارة عبر التوجيه
const dq = (over = {}) => ({
  values: { enabled: false, experts: [], default_mode: 'grouped', window_hours: 3, card_window_hours: 1, daily_cap: 3, quiet_from: 22, quiet_to: 7, admin_route: false, ...over },
  updated: null, experts: [{ id: '00000000-0000-4000-8000-000000000001', full_name: 'د. منى القحطاني' }], held_now: 2,
});
const dqSec = (page) => page.locator('[data-section="decision-queue"]');

test('افتراضيات ما ينتظر القرار: مطفأ للجميع، وإضافة خبير للتجربة وتفعيل التوجيه تُحفظ بالمجموعة نفسها', async ({ page }) => {
  const calls = await setup(page, { decision_queue: dq() });
  const s = dqSec(page);
  await expect(s.locator('[data-dq-state]')).toHaveText('مطفأ للجميع');
  await expect(s.getByText('ينتظر الإرسال المجمّع الآن: 2')).toBeVisible();
  await s.getByLabel('اختر خبيرًا للتجربة').selectOption({ label: 'د. منى القحطاني' });
  await s.getByRole('button', { name: 'أضف' }).click();
  await expect(s.locator('[data-dq-state]')).toHaveText('مفعّل لخبراء التجربة (1)');
  await s.getByRole('checkbox', { name: 'بريد الإدارة عن المبادرة عبر قواعد التنبيهات' }).check();
  await s.getByRole('button', { name: 'احفظ الافتراضيات' }).click();
  const saved = calls.find((c) => c.action === 'admin.settings-save');
  expect(saved.group).toBe('decision_queue');
  expect(saved.values).toMatchObject({ enabled: false, experts: ['00000000-0000-4000-8000-000000000001'], admin_route: true, window_hours: 3 });
});

test('افتراضيات ما ينتظر القرار: فاصل البطاقة أطول من العام يُرفض قبل الإرسال، وغير المالك يراها بلا حفظ', async ({ page }) => {
  const calls = await setup(page, { decision_queue: dq() });
  const s = dqSec(page);
  await s.getByLabel('فاصل بطاقة المبادرة بالساعات').fill('5');
  await s.getByRole('button', { name: 'احفظ الافتراضيات' }).click();
  await expect(s.getByRole('alert')).toContainText('فاصل بطاقة المبادرة لا يزيد على الفاصل العام');
  expect(calls.some((c) => c.action === 'admin.settings-save')).toBe(false);
});

test('افتراضيات ما ينتظر القرار: المدير غير المالك يراها معطلة', async ({ page }) => {
  await setup(page, { owner: false, decision_queue: dq({ enabled: true }) });
  const s = dqSec(page);
  await expect(s.locator('[data-dq-state]')).toHaveText('مفعّل لكل الخبراء');
  await expect(s.getByRole('button', { name: 'احفظ الافتراضيات' })).toHaveCount(0);
  await expect(s.getByRole('checkbox', { name: 'مفعّل لكل الخبراء' })).toBeDisabled();
});

// تنبيهات المشارك (تصور التنبيهات، المرحلة أ): قناة كل تنبيه، والمقفل بلا اختيار، ومعاينة الأثر، وحدود التذكير
const pa = (over = {}) => ({ values: { rows: {}, auto_enabled: true, gap_days: 3, never_max: 2, day_max: 2 }, updated: null, can_edit: true, counts: { 'stage-move': 4 }, ...over });
const paSec = (page) => page.locator('[data-section="participant-alerts"]');

test('تنبيهات المشارك: تفعيل بريد إعلام يعرض أثره ويُحفظ مع الحدود، والتذكير مقفل', async ({ page }) => {
  const calls = await setup(page, { participant_alerts: pa() });
  const s = paSec(page);
  await expect(s.locator('tr[data-alert="nudge"]').getByText('لا يمكن إيقافه')).toBeVisible();
  await expect(s.locator('tr[data-alert="nudge"] select')).toHaveCount(0);
  await expect(s.getByLabel('قناة عمل أُعيد إليه بملاحظة').locator('option')).toHaveCount(2);
  await expect(s.getByRole('button', { name: 'احفظ التنبيهات' })).toBeDisabled();
  const move = s.getByLabel('قناة انتقاله إلى مرحلة أخرى');
  await move.selectOption('email');
  await expect(s.locator('[data-added] b')).toHaveText('4');
  await move.selectOption('platform');
  await expect(s.getByRole('button', { name: 'احفظ التنبيهات' })).toBeDisabled();
  await move.selectOption('email');
  await s.getByLabel(/أقل مدة بين تذكيرين/).fill('5');
  await s.getByLabel(/التذكير الآلي الأسبوعي/).uncheck();
  await s.getByRole('button', { name: 'احفظ التنبيهات' }).click();
  await expect(page.getByText('حُفظت تنبيهات المشارك')).toBeVisible();
  const saved = calls.find((c) => c.action === 'admin.settings-save');
  expect(saved.group).toBe('participant_alerts');
  expect(saved.values).toEqual({ rows: { 'stage-move': 'email' }, auto_enabled: false, gap_days: 5, never_max: 2, day_max: 2 });
});

test('تنبيهات المشارك: رقم خارج الحد يُرفض قبل الإرسال، ومن لا يملك الحفظ يرى بلا زر', async ({ page }) => {
  const calls = await setup(page, { participant_alerts: pa() });
  await paSec(page).getByLabel(/أقصى تذكير آلي/).fill('9');
  await paSec(page).getByRole('button', { name: 'احفظ التنبيهات' }).click();
  await expect(paSec(page).getByRole('alert')).toContainText('بين 0 و5');
  expect(calls.some((c) => c.action === 'admin.settings-save')).toBe(false);
  await setup(page, { participant_alerts: pa({ can_edit: false, counts: null }) });
  await expect(paSec(page).locator('[data-super-only]')).toBeVisible();
  await expect(paSec(page).getByRole('button', { name: 'احفظ التنبيهات' })).toHaveCount(0);
  await expect(paSec(page).locator('[data-added]')).toContainText('تعذّر عدّ');
});
