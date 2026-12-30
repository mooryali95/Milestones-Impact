// جلسة الاطلاع (قرار المالك 2026-12-30): تفتح اللوحة للقراءة 30 يومًا على الجهاز، والتعديل والتنزيل بعد تأكيد الهوية،
// وانتهاء مدة التعديل يعيد اللوحة للاطلاع ولا يخرج أحدًا. والدخول: الخيار غير معلَّم، والجهاز المعروف يعرض بريده محجوبًا
import { test, expect } from '@playwright/test';

const ADMIN = 'http://localhost:4303/';
const COHORT = '11111111-1111-1111-1111-111111111111';
const activities = {
  success: true, coaching: [], workshops: [], programs: [{ id: 'pa', name: 'برنامج القادة' }],
  cohorts: [{ id: COHORT, name: 'دفعة نوفمبر', program_id: 'pa', status: 'running' }],
  requirements: [{ id: 'r1', program_id: 'pa', kind: 'workshop', code: 'T-ATTEND', title_ar: 'حضور اليومين التدريبيين', config: { verify: 'join', sessions_required: 2 } }],
};
const reading = { success: true, role: 'super_admin', method: 'read', remembered: true, reading: true, write_until: 0, can_write: false, can_elevate: true, read_only_reason: 'second_factor' };
const open = () => ({ success: true, role: 'super_admin', method: 'totp', remembered: true, reading: false, write_until: Date.now() + 4 * 36e5, can_write: true, can_elevate: false });

async function serve(page, state = { me: reading }) {
  const calls = [];
  await page.route(/functions\/v1\//, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    calls.push(b);
    const replies = {
      me: state.me, 'security-status': { success: true, passkeys: [{ id: 'k1' }], passkey_only: false, method: 'read', totp_enabled: true },
      'login-send': { success: true, message: 'أُرسل' }, 'admin.activities': activities,
      'login-verify': { success: true, token: 'n'.repeat(40), user: { name: 'مدير', email: 'manager@x.sa', role_id: 'super_admin', totp_enabled: true, method: 'totp', remembered: !!b.remember, write_until: Date.now() + 36e5 } },
      'admin.orgs': { success: true, orgs: [], unassigned: {} }, 'admin.participants': { success: true, participants: [] },
    };
    if (b.action === 'step-up-totp') { state.me = open(); return route.fulfill({ json: { success: true, elevated: true, method: 'totp', remembered: true } }); }
    if (b.action === 'login-verify') state.me = b.remember ? open() : { ...open(), remembered: false };
    return route.fulfill({ json: replies[b.action] ?? { success: true, contacts: [] } });
  });
  return { calls, state };
}
const enter = async (page, user = {}) => {
  await page.goto(ADMIN);
  await page.evaluate((u) => { localStorage.clear(); sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't'.repeat(40), user: { name: 'مدير', email: 'manager@x.sa', role_id: 'super_admin', totp_enabled: true, method: 'read', remembered: true, ...u }, ts: Date.now() })); }, user);
  await page.goto(`${ADMIN}#/leaders/activities?form=sessions`);
  await page.reload();
};
const bar = (page) => page.getByRole('status').filter({ hasText: 'للاطلاع.' });
const dialog = (page) => page.getByRole('dialog', { name: 'أكّد هويتك' });
const confirm = async (page) => { await dialog(page).getByLabel('رمز تطبيق المصادقة').fill('123456'); await dialog(page).getByRole('button', { name: 'أكّد بالرمز' }).click(); await expect(dialog(page)).toHaveCount(0); };

test('جلسة الاطلاع: تفتح مباشرة للقراءة، والتأكيد يفتح التعديل في مكانه', async ({ page }) => {
  await serve(page);
  await enter(page);
  await expect(page.getByText('حضور اليومين التدريبيين')).toBeVisible();
  await expect(bar(page)).toBeVisible();
  await expect(page.getByRole('button', { name: '+ موعد' })).toHaveCount(0);
  await bar(page).getByRole('button', { name: 'أكّد هويتك' }).click();
  await expect(dialog(page)).toContainText('ولا تخرج');
  await confirm(page);
  await expect(bar(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: '+ موعد' })).toBeVisible();
});

test('الإلغاء يبقي الاطلاع كما هو بلا خروج', async ({ page }) => {
  await serve(page);
  await enter(page);
  await bar(page).getByRole('button', { name: 'أكّد هويتك' }).click();
  await dialog(page).getByRole('button', { name: 'إلغاء' }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(bar(page)).toBeVisible();
});

test('الدخول: الخيار غير معلَّم أول مرة، ولا يُرسل إلا لمن علّمه', async ({ page }) => {
  const { calls } = await serve(page);
  await page.goto(ADMIN);
  const box = page.getByRole('checkbox', { name: /ابقني داخلًا للاطلاع 30 يومًا/ });
  await expect(box).not.toBeChecked();
  await box.check();
  await page.getByLabel('البريد الإلكتروني').fill('manager@x.sa');
  await page.getByRole('button', { name: 'أرسل رمز الدخول' }).click();
  await expect.poll(() => calls.some((c) => c.action === 'login-send')).toBe(true);
});

test('الجهاز المعروف: بريد محجوب ومفتاح المرور أولًا، و«لست أنت؟» يمحوه', async ({ page }) => {
  await serve(page);
  await page.goto(ADMIN);
  await page.evaluate(() => { localStorage.setItem('mi_admin_who', 'manager@x.sa'); });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'أهلًا بعودتك' })).toBeVisible();
  await expect(page.getByText('m•••@x.sa')).toBeVisible();
  await expect(page.getByText('manager@x.sa')).toHaveCount(0);
  await page.getByRole('button', { name: 'لست أنت؟' }).click();
  await expect(page.getByRole('heading', { name: 'تسجيل الدخول' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('mi_admin_who'))).toBeNull();
});
