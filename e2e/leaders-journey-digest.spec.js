// بطاقة «ما الجديد في رحلتك» الأسبوعية في مركز رسائل المشارك: تظهر بما كُتب في المنصة وحدها، وتغيب حين لا جديد. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { openRow } from './doc-rows.js';

const APP = 'http://localhost:4304/?tab=messages';
const me = {
  success: true,
  participant: { id: 'p1', full_name: 'سارة الأحمد', email: 'sara@x.sa', status: 'enrolled', phone: '0500000000', job_title: 'مديرة', organization_name: 'جهة', organization_linked: true, years_experience: 8, consented_at: '2026-11-05T09:00:00Z' },
  profile: { approved: true, level: 'intermediate', track: { title: 'مسار التنفيذ' } },
  journey: [{ key: 'profile', title_ar: 'الملف الشخصي', phase: 'admission', status: 'done', items: [], done: 0, total: 0 }],
  progress: 30, passkeys: 1, prompt_passkey: false,
};
const signedIn = (page) => page.addInitScript(() => { localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_session', 'tok-digest-0000000000000000'); });
const now = new Date().toISOString();
const mock = (page, digest) => page.route(/functions\/v1\/leaders-api/, async (route) => {
  const b = JSON.parse(route.request().postData() || '{}');
  const r = {
    me,
    'me.messages': { success: true, digest, items: [{ id: 'n1', category: 'journey', title: 'اعتُمد بند في رحلتك', excerpt: '', emailed: false, read_at: null, created_at: now }], unread: 1, muted: [], categories: [] },
    certificate: { success: true, certificate: null },
  }[b.action];
  await route.fulfill({ json: r ?? { success: true } });
});

test('البطاقة تظهر بسطر لكل نوع وعدّاده', async ({ page }) => {
  await mock(page, { lines: [{ title: 'اعتُمد بند في رحلتك', count: 3, unread: 1 }, { title: 'فُتحت خدمة', count: 1, unread: 0 }], total: 4, fresh: true });
  await signedIn(page);
  await page.goto(APP);
  const card = page.getByTestId('journey-digest');
  await expect(card.locator('> summary')).toContainText('ما الجديد في رحلتك');
  await openRow(page, 'digest');
  await expect(card.getByText('اعتُمد بند في رحلتك')).toBeVisible();
  await expect(card.getByText('3')).toBeVisible();
  await expect(card.getByText('فُتحت خدمة')).toBeVisible();
});

test('لا جديد: لا بطاقة', async ({ page }) => {
  await mock(page, null);
  await signedIn(page);
  await page.goto(APP);
  await expect(page.getByRole('heading', { name: 'الرسائل', exact: false }).first()).toBeVisible();
  await expect(page.getByTestId('journey-digest')).toHaveCount(0);
});
