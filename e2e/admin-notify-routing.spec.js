// «قواعد التنبيهات» في البريد بتبويباتها الثلاثة (الإدارة، المشاركون، الخبراء): الإعدادات الجاهزة والصفوف المقفلة وصحة القنوات
// ومعاينة أثر 7 أيام وموعد الملخص، ولكل تبويب رابطه وحفظه، والتنبيه عند ترك تعديل لم يُحفظ. الخلفية مُحاكاة.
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

const TAB = { routing: 'routing', 'routing-people': 'participant-alerts', 'routing-experts': 'decision-queue' };
async function setup(page, over = {}, save = { success: true, notice: { mailed: 2, changes: 1 } }, tab = 'routing') {
  const calls = [];
  await page.route(/functions\/v1\/admin-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    const replies = { 'security-status': { success: true, passkeys: [], passkey_only: false, method: 'passkey' }, 'sessions-list': { success: true, sessions: [] } };
    await route.fulfill({ json: replies[b.action] ?? { success: true, contacts: [] } });
  });
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const replies = { 'admin.mail-center': center, 'admin.notify-routing': over.raw ?? routing(over), 'admin.ops-health': health, 'admin.settings-save': save };
    await route.fulfill({ json: replies[b.action] ?? { success: true } });
  });
  await page.goto(BASE);
  await page.evaluate(() => {
    sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'المالك', email: 'o@x.com', role_id: 'super_admin', is_owner: true }, ts: Date.now() }));
    localStorage.clear();
  });
  await page.goto(`${BASE}#/leaders/mailcenter/${tab}`);
  await page.reload();
  if (!over.raw) await expect(page.locator(`[data-section="${TAB[tab]}"]`)).toBeVisible();
  return calls;
}
const sec = (page) => page.locator('[data-section="routing"]');
// الأقسام مطوية بمجموعها، وأحداثها داخلها
const openAll = async (s) => { for (const b of await s.locator('.nt-gh[aria-expanded="false"]').all().then((x) => x.reverse())) await b.click(); };

test('التوجيه: «متوازن» افتراضيًا، والمقفل لا يُطفأ، والقناة غير المسموحة غائبة، وصحة القنوات والمعاينة وموعد الملخص', async ({ page }) => {
  await setup(page);
  const s = sec(page);
  await expect(s.getByRole('radio', { name: /متوازن/ })).toBeChecked();
  await expect(s.getByText('(الافتراضي)')).toBeVisible();
  // طلب حذف بيانات: صف مقفل، بريده «دائمًا» بلا مربع يُطفأ
  await expect(s.locator('[data-event]')).toHaveCount(0);
  await openAll(s);
  await expect(s.locator('[data-event]')).toHaveCount(77);
  const erase = s.locator('[data-event="erase_request"]');
  await expect(erase.getByText('لا يمكن إيقافه')).toBeVisible();
  await expect(erase.getByText('دائمًا')).toBeVisible();
  await expect(erase.getByRole('checkbox', { name: /بريد$/ })).toHaveCount(0);
  await expect(erase.getByRole('checkbox', { name: /Slack فوري$/ })).toBeEnabled();
  // مفتاح المساعد لا بريد له
  await expect(s.locator('[data-event="agent_key_changed"]').getByRole('checkbox', { name: /بريد$/ })).toHaveCount(0);
  await expect(s.locator('[data-event="agent_key_changed"]')).toContainText('بريد غير متاح لهذا الحدث');
  // المعلوماتي في الملخص اليومي
  await expect(s.locator('[data-event="expert_profile_done"]').getByRole('checkbox', { name: /الملخص اليومي$/ })).toBeChecked();
  await expect(s.getByRole('term').filter({ hasText: /^Slack$/ })).toBeVisible();
  await expect(s.getByText(/آخر نجاح منذ/)).toBeVisible();
  await expect(s.locator('[data-impact="email"]')).toHaveText('1');
  await expect(s.locator('[data-was]')).toHaveCount(0);
  await expect(s.getByText(/ووصلت فعلًا 9 رسائل/)).toBeVisible();
  await expect(s.getByLabel('ساعة الملخص اليومي بتوقيت الرياض')).toHaveValue('9');
  // لا تعديل: لا زر حفظ معطل، والحال تقول ما يعمل الآن
  await expect(s.getByRole('button', { name: 'احفظ القواعد' })).toHaveCount(0);
  await expect(s.getByText('لا تعديل بعد')).toBeVisible();
  await expect(s.getByText('التنبيهات على الإعداد «متوازن»')).toBeVisible();
});

test('التوجيه: «كل شيء» يغير المعاينة، والحفظ بعد تأكيد يرسل الصفوف الدنيا وساعة الملخص ويذكر البريد الأمني', async ({ page }) => {
  const calls = await setup(page);
  const s = sec(page);
  await s.getByRole('radio', { name: /كل شيء/ }).check();
  // المهم بالبريد أيضًا: 1 حرج + 5 + 3
  await expect(s.locator('[data-impact="email"]')).toHaveText('9');
  await expect(s.locator('[data-was="email"]')).toHaveText('بدل 1');
  await expect(s.locator('[data-line="important-email"]')).toHaveCount(1);
  await expect(s.locator('[data-flow]')).toContainText('البريد 9 بدل 1');
  await openAll(s);
  await s.locator('[data-event="sponsor_request"]').getByRole('checkbox', { name: /بريد$/ }).uncheck();
  await expect(s.locator('[data-event="sponsor_request"]')).toHaveClass(/custom/);
  await s.getByLabel('ساعة الملخص اليومي بتوقيت الرياض').selectOption('8');
  // الإعداد والساعة تعديلان، والصف الذي أُعيد إلى ما كان عليه قبل الإعداد الجديد لا يُعد
  await expect(s.getByText('تعديلان ينتظران الحفظ').first()).toBeVisible();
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
  await expect(s.getByText(/مفتاح «تنبيه الإدارة عند كل عملية دفع» القديم مفتوح/)).toBeVisible();
  await expect(s.locator('[data-event="payment_new"]').getByRole('checkbox', { name: /بريد$/ })).toBeDisabled();
  await expect(s.getByRole('button', { name: /^أعد المعدّل/ })).toHaveCount(0);
  await expect(s.locator('[data-event="payment_new"]').getByRole('checkbox', { name: /بريد$/ })).toBeChecked();
});

// افتراضيات ما ينتظر قرار الخبير (طابور القرار، المرحلة ب): مطفأ للجميع، وخبراء التجربة، ومفتاح بريد الإدارة عبر التوجيه
const dq = (over = {}) => ({
  values: { enabled: false, experts: [], default_mode: 'grouped', window_hours: 3, card_window_hours: 1, daily_cap: 3, quiet_from: 22, quiet_to: 7, admin_route: false, ...over },
  updated: null, experts: [{ id: '00000000-0000-4000-8000-000000000001', full_name: 'د. منى القحطاني' }], held_now: 2,
});
const dqSec = (page) => page.locator('[data-section="decision-queue"]');

test('افتراضيات ما ينتظر القرار: مطفأ للجميع، وإضافة خبير للتجربة وتفعيل التوجيه تُحفظ بالمجموعة نفسها', async ({ page }) => {
  const calls = await setup(page, { decision_queue: dq() }, undefined, 'routing-experts');
  const s = dqSec(page);
  await expect(s.locator('[data-dq-state]')).toHaveText('البريد المجمّع مطفأ للجميع');
  await expect(s.getByText('عنصران ينتظران الرسالة القادمة')).toBeVisible();
  await s.getByLabel('اختر خبيرًا للتجربة').selectOption({ label: 'د. منى القحطاني' });
  await s.getByRole('button', { name: 'أضف' }).click();
  await expect(s.locator('[data-dq-state]')).toHaveText('تجربة البريد المجمّع تعمل لخبير واحد');
  // الإزالة تعيد الاسم إلى القائمة، والإضافة مرة أخرى تعمل
  await s.getByRole('button', { name: 'أزل د. منى القحطاني من التجربة' }).click();
  await expect(s.getByText('لا أحد بعد')).toBeVisible();
  await expect(s.getByRole('button', { name: 'احفظ الافتراضيات' })).toHaveCount(0);
  await s.getByLabel('اختر خبيرًا للتجربة').selectOption({ label: 'د. منى القحطاني' });
  await s.getByRole('button', { name: 'أضف' }).click();
  await s.getByRole('checkbox', { name: 'بريد الإدارة عن المبادرة عبر قواعد التنبيهات' }).check();
  // المفتاح أسفل الصفحة، وصف الحفظ عنده على حافة الشاشة تمامًا: كسر بكسل يغيّر أي الزرين يظهر، والمراقب يخفي الآخر بعد لحظة.
  // نعود إلى الرأس فيبقى زره وحده
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.getByRole('region', { name: 'تعديل لم يُحفظ' })).toHaveCount(0);
  await s.getByRole('button', { name: 'احفظ الافتراضيات' }).click();
  await expect.poll(() => calls.some((c) => c.action === 'admin.settings-save')).toBe(true);
  const saved = calls.find((c) => c.action === 'admin.settings-save');
  expect(saved.group).toBe('decision_queue');
  expect(saved.values).toMatchObject({ enabled: false, experts: ['00000000-0000-4000-8000-000000000001'], admin_route: true, window_hours: 3 });
});

test('افتراضيات ما ينتظر القرار: فاصل البطاقة أطول من العام يُرفض قبل الإرسال، وغير المالك يراها بلا حفظ', async ({ page }) => {
  const calls = await setup(page, { decision_queue: dq() }, undefined, 'routing-experts');
  const s = dqSec(page);
  await s.getByLabel('فاصل بطاقة المبادرة بالساعات').fill('5');
  await s.getByRole('button', { name: 'احفظ الافتراضيات' }).click();
  await expect(s.getByRole('alert')).toContainText('فاصل بطاقة المبادرة لا يزيد على الفاصل العام');
  expect(calls.some((c) => c.action === 'admin.settings-save')).toBe(false);
});

test('افتراضيات ما ينتظر القرار: المدير غير المالك يراها معطلة', async ({ page }) => {
  await setup(page, { owner: false, decision_queue: dq({ enabled: true }) }, undefined, 'routing-experts');
  const s = dqSec(page);
  await expect(s.locator('[data-dq-state]')).toHaveText('البريد المجمّع يعمل لكل الخبراء');
  await expect(s.getByRole('button', { name: 'احفظ الافتراضيات' })).toHaveCount(0);
  await expect(s.getByRole('checkbox', { name: 'مفعّل لكل الخبراء' })).toBeDisabled();
});

// تنبيهات المشارك (تصور التنبيهات، المرحلة أ): قناة كل تنبيه، والمقفل بلا اختيار، ومعاينة الأثر، وحدود التذكير
const pa = (over = {}) => ({ values: { rows: {}, auto_enabled: true, gap_days: 3, never_max: 2, day_max: 2 }, updated: null, can_edit: true, counts: { 'stage-move': 4 }, ...over });
const paSec = (page) => page.locator('[data-section="participant-alerts"]');

test('تنبيهات المشارك: تفعيل بريد إعلام يعرض أثره ويُحفظ مع الحدود، والتذكير مقفل', async ({ page }) => {
  const calls = await setup(page, { participant_alerts: pa() }, undefined, 'routing-people');
  const s = paSec(page);
  await expect(s.locator('[data-alert="nudge"]').getByText('دائمًا')).toBeVisible();
  await expect(s.locator('[data-alert="nudge"] select')).toHaveCount(0);
  await expect(s.locator('[data-alert="stage-move"]')).toContainText('انتقاله إلى مرحلة أخرى كُتب 4 مرات بلا بريد');
  await expect(s.getByLabel('قناة عمل أُعيد إليه بملاحظة').locator('option')).toHaveCount(2);
  await expect(s.getByRole('button', { name: 'احفظ التنبيهات' })).toHaveCount(0);
  const move = s.getByLabel('قناة انتقاله إلى مرحلة أخرى');
  await move.selectOption('email');
  await expect(s.locator('[data-added] b')).toHaveText('4 رسائل');
  await move.selectOption('platform');
  await expect(s.getByRole('button', { name: 'احفظ التنبيهات' })).toHaveCount(0);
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
  const calls = await setup(page, { participant_alerts: pa() }, undefined, 'routing-people');
  await paSec(page).getByLabel(/أقصى تذكير آلي/).fill('9');
  await paSec(page).getByRole('button', { name: 'احفظ التنبيهات' }).click();
  await expect(paSec(page).getByRole('alert')).toContainText('بين 0 و5');
  expect(calls.some((c) => c.action === 'admin.settings-save')).toBe(false);
  await setup(page, { participant_alerts: pa({ can_edit: false, counts: null }) }, undefined, 'routing-people');
  await expect(paSec(page).locator('[data-super-only]')).toBeVisible();
  await expect(paSec(page).getByRole('button', { name: 'احفظ التنبيهات' })).toHaveCount(0);
  await expect(paSec(page).locator('[data-added]')).toContainText('تعذّر عدّ');
});

// ── التبويبات: الرابط والمغادرة والرد الناقص ──
const full = { participant_alerts: pa(), decision_queue: dq() };
const hash = (page) => page.evaluate(() => location.hash);

test('التبويبات: لكل واحد رابطه، والأسهم تنقل بينها ويبقى التركيز، وقراءة واحدة تكفيها', async ({ page }) => {
  const calls = await setup(page, full);
  const tabs = page.getByRole('tablist', { name: 'لمن هذه القواعد' }).getByRole('tab');
  await expect(tabs).toHaveText(['الإدارة', 'المشاركون', 'الخبراء']);
  await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true');
  const before = calls.filter((c) => c.action === 'admin.notify-routing').length;
  await tabs.nth(1).click();
  await expect.poll(() => hash(page)).toBe('#/leaders/mailcenter/routing-people');
  await expect(paSec(page)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'قواعد التنبيهات: المشاركون' })).toHaveCount(1);
  await expect(tabs.nth(1)).toBeFocused();
  await tabs.nth(1).press('ArrowLeft');
  await expect.poll(() => hash(page)).toBe('#/leaders/mailcenter/routing-experts');
  await expect(tabs.nth(2)).toBeFocused();
  await expect(page.getByRole('tabpanel', { name: 'الخبراء' })).toBeVisible();
  await page.goBack();
  await expect(paSec(page)).toBeVisible();
  await expect.poll(() => calls.filter((c) => c.action === 'admin.notify-routing').length).toBe(before);
});

test('التبويبات: تعديل لم يُحفظ يسأل قبل قلب التبويب، والبقاء يحفظه، والمغادرة تتركه', async ({ page }) => {
  await setup(page, full);
  await sec(page).getByRole('radio', { name: /هادئ/ }).check();
  const people = page.getByRole('tab', { name: 'المشاركون' });
  await people.click();
  const ask = page.getByRole('alertdialog');
  await expect(ask).toContainText('في قواعد التنبيهات');
  await ask.getByRole('button', { name: 'إلغاء' }).click();
  await expect.poll(() => hash(page)).toBe('#/leaders/mailcenter/routing');
  await expect(sec(page).getByRole('radio', { name: /هادئ/ })).toBeChecked();
  await people.click();
  await ask.getByRole('button').filter({ hasNotText: 'إلغاء' }).first().click();
  await expect(paSec(page)).toBeVisible();
  await page.getByRole('tab', { name: 'الإدارة' }).click();
  await expect(sec(page).getByRole('radio', { name: /متوازن/ })).toBeChecked();
});

test('التبويبات: «تراجع» يعيد المحفوظ، وإعادة المعدّل تزيل الصفوف وحدها', async ({ page }) => {
  await setup(page, { settings: { preset: 'balanced', rows: { sponsor_request: { email: true, slack: true, digest: true } }, digest_hour: 9 } });
  const s = sec(page);
  // القسم الذي فيه معدّل مفتوح من أوله
  await expect(s.locator('[data-event="sponsor_request"]')).toHaveClass(/custom/);
  await s.getByRole('button', { name: 'أعد المعدّل إلى «متوازن»' }).click();
  await expect(s.locator('[data-event="sponsor_request"]')).not.toHaveClass(/custom/);
  await expect(s.getByText('تعديل واحد ينتظر الحفظ').first()).toBeVisible();
  await s.getByRole('button', { name: 'تراجع' }).click();
  await expect(s.locator('[data-event="sponsor_request"]')).toHaveClass(/custom/);
  await expect(s.getByText('لا تعديل بعد')).toBeFocused();
});

test('شريط الحفظ: يظهر حين يغيب الرأس ويحفظ بالتأكيد نفسه', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 700 });
  const calls = await setup(page, full);
  const s = sec(page);
  await openAll(s);
  await s.locator('[data-event="expert_profile_done"] input').first().click();
  const dock = page.getByRole('region', { name: 'تعديل لم يُحفظ' });
  await s.locator('[data-event]').last().scrollIntoViewIfNeeded();
  await expect(dock).toBeVisible();
  await expect(page.getByRole('button', { name: 'احفظ القواعد' })).toHaveCount(1);
  await dock.getByRole('button', { name: 'احفظ القواعد' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'احفظ القواعد' }).click();
  await expect.poll(() => calls.some((c) => c.action === 'admin.settings-save')).toBe(true);
});

test('رفع قناة عن حدث معدّل: خط متقطع وعدد «بدل» وإن بقي غيره على القناة', async ({ page }) => {
  const row = { email: true, slack: true, digest: true };
  await setup(page, { counts: { payment_new: 6, sponsor_request: 3 }, settings: { preset: 'balanced', rows: { sponsor_request: row, payment_new: row }, digest_hour: 9 } });
  const s = sec(page);
  await s.locator('[data-event="payment_new"]').getByRole('checkbox', { name: /بريد$/ }).uncheck();
  await expect(s.locator('[data-line="important-email"]')).toHaveClass('is-less');
  await expect(s.locator('[data-was="email"]')).toHaveText('بدل 9');
  await expect(s.getByText('يُرفع البريد عن «عملية دفع جديدة»')).toBeVisible();
});

test('بعد الحفظ لا يُسأل عن المغادرة وإن تأخرت القراءة، والقراءة المتأخرة لا تمحو تعديلًا بعدها', async ({ page }) => {
  await setup(page, full);
  let free;
  const gate = new Promise((ok) => { free = ok; });
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    if (JSON.parse(route.request().postData() || '{}').action !== 'admin.notify-routing') return route.fallback();
    await gate;
    return route.fulfill({ json: routing({ ...full, saved: true, settings: { preset: 'quiet', rows: {}, digest_hour: 9 } }) });
  });
  const s = sec(page);
  await s.getByRole('radio', { name: /هادئ/ }).check();
  await s.getByRole('button', { name: 'احفظ القواعد' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'احفظ القواعد' }).click();
  await expect(s.getByText('التنبيهات على الإعداد «هادئ»')).toBeVisible();
  await expect(s.getByText('لا تعديل بعد')).toBeVisible();
  await page.getByRole('tab', { name: 'المشاركون' }).click();
  await expect(paSec(page)).toBeVisible();
  await page.getByRole('tab', { name: 'الإدارة' }).click();
  await s.getByLabel('ساعة الملخص اليومي بتوقيت الرياض').selectOption('8');
  const back = page.waitForResponse((r) => r.url().includes('leaders-api') && (r.request().postData() || '').includes('admin.notify-routing'));
  free();
  await (await back).finished();
  await expect(s.getByText('لم يُعدّل بعد')).toBeVisible();
  await expect(s.getByText('تعديل واحد ينتظر الحفظ').first()).toBeVisible();
  await expect(s.getByLabel('ساعة الملخص اليومي بتوقيت الرياض')).toHaveValue('8');
});

test('رد ينقصه حقل: يُعرض ما وصل، ولا حفظ يكتب الافتراضي فوق المحفوظ', async ({ page }) => {
  const people = pa();
  delete people.values.gap_days;
  const queue = dq();
  delete queue.values.quiet_to;
  await setup(page, { participant_alerts: people, decision_queue: queue }, undefined, 'routing-people');
  await expect(paSec(page).getByText(/لم تصل كل القيم المحفوظة/)).toBeVisible();
  await expect(paSec(page).getByLabel('قناة انتقاله إلى مرحلة أخرى')).toBeDisabled();
  await page.getByRole('tab', { name: 'الخبراء' }).click();
  await expect(dqSec(page).getByText(/لم تصل كل القيم المحفوظة/)).toBeVisible();
  await expect(dqSec(page).getByText('لم تصل ساعات الهدوء')).toBeVisible();
  await expect(dqSec(page).getByRole('checkbox', { name: 'مفعّل لكل الخبراء' })).toBeDisabled();
  await expect(page.locator('.dash-body')).not.toContainText(/NaN|undefined/);
});

for (const tab of Object.keys(TAB)) {
  test(`رد بلا قيم لا يُسقط الصفحة ولا يدّعي إعدادًا: ${tab}`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await setup(page, { raw: { success: true } }, undefined, tab);
    await expect(page.getByText(/لم تصل هذه القواعد/)).toBeVisible();
    await expect(page.getByRole('tab')).toHaveCount(3);
    await expect(page.getByText(/متوازن|مطفأ للجميع/)).toHaveCount(0);
    expect(errors).toEqual([]);
  });
  for (const width of [390, 360]) {
    test(`بلا تمرير أفقي على ${width}: ${tab}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await setup(page, full, undefined, tab);
      if (tab === 'routing') await openAll(sec(page));
      if (tab === 'routing') await expect(page.locator('[data-event]')).toHaveCount(77);
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    });
  }
}
