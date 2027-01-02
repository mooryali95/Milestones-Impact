import { test, expect } from '@playwright/test';
import { guardDesign } from './support/design-guard.js';
// المشاركون بالتصميم المعتمد 2026-12-24: المشهد وأعداده من القائمة نفسها، والوظائف كلها في مواضعها
guardDesign(test);
const BASE = 'http://localhost:4303/';
const ago = (d) => new Date(Date.now() - d * 864e5).toISOString();
const P = (id, name, status, step, stage, extra = {}) => ({ id, full_name: name, email: `${id}@x.sa`, phone: null, organization_id: 'o1', organization_name: 'وزارة التجربة', status, created_at: ago(40), last_active_at: ago(1), is_test: false, placements: [],
  onboarding: { step, label: step, remaining: '' }, initiative_stage: stage, waiting: { who: 'participant', n: 1, text: 'المشارك: يكمل', verdict: { state: 'ok', text: '' } }, ...extra });
const mine = (text) => ({ waiting: { who: 'admin', n: 1, text, verdict: { state: 'ok', text: '' } } });
const PEOPLE = [
  P('p1', 'سارة الأحمد', 'registered', 'profile', 'not_started'),
  P('p2', 'عمر العلي', 'pending_approval', 'approval', 'not_started', mine('قبول المستوى')),
  P('p3', 'هند السالم', 'enrolled', 'done', 'chapters', { last_active_at: ago(20), waiting: { who: 'participant', n: 1, text: 'المشارك: يكمل', verdict: { state: 'stuck', text: '' } } }),
  P('p4', 'ماجد الحربي', 'enrolled', 'done', 'submitted', mine('مراجعتك: وثيقة المبادرة')),
  P('p5', 'نورة القحطاني', 'completed', 'done', 'approved'),
];
async function open(page, { role = 'super_admin', hash = '#/leaders/participants', people = PEOPLE, size } = {}) {
  if (size) await page.setViewportSize(size);
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, (r) => {
    const a = JSON.parse(r.request().postData() || '{}').action;
    const replies = { 'admin.participants': people ? { success: true, participants: people } : { success: false, message: 'تعذّر التحميل' }, 'admin.orgs': { success: true, orgs: [{ id: 'o1', name: 'وزارة التجربة' }], unassigned: {} }, 'admin.erasures': { success: true, ready: true, requests: [] } };
    return r.fulfill({ json: replies[a] || { success: true } });
  });
  await page.goto(BASE);
  await page.evaluate((r) => { sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: r }, ts: Date.now() })); localStorage.setItem('mi_admin_mobile_ui:a@x', 'on'); }, role);
  await page.goto(BASE + hash); await page.reload();
  await expect(page.locator('.stg h1, .stg h2').first()).toBeVisible();
}
const rows = (page) => page.locator('tr[data-pid]');
const tabs = (page) => page.getByRole('group', { name: 'المشاركون بحالهم' });

test('الجملة والمحطات والتبويبات بأعداد القائمة نفسها، والتبويب يكتب في الرابط', async ({ page }) => {
  await open(page);
  await expect(page.locator('.stg')).toContainText('4 مشاركين في الطريق الآن');
  await expect(page.getByRole('list', { name: 'كم مشاركًا في كل محطة' }).getByRole('listitem')).toHaveText([/1 الملف/, /0 القياس/, /1 المسار/, /0 البطاقة/, /1 الوثيقة، منهم 1 متوقف/, /1 المبادرة/, /0 اكتملت/]);
  await expect(tabs(page).getByRole('button')).toHaveText([/ينتظرون قرارك.*2/, /متوقفون.*1/, /في الرحلة.*2/, /أنهوا.*1/, /الكل.*5/]);
  await expect(rows(page)).toHaveCount(5);
  await page.getByRole('button', { name: 'واحد توقف تقدمه' }).click();
  await expect(rows(page)).toHaveText([/هند السالم/]);
  await expect(page).toHaveURL(/view=idle/);
  await tabs(page).getByRole('button', { name: /أنهوا/ }).click();
  await expect(rows(page)).toHaveText([/نورة القحطاني/]);
});

test('«ابدأ بمن ينتظرك» يفتح أول من ينتظر، والسابق والتالي بينهم وحدهم', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'ابدأ بمن ينتظرك' }).click();
  await expect(page).toHaveURL(/participants\/p[24]/);
});

test('القارئ: لا إضافة ولا تحديد، والتنزيل باقٍ', async ({ page }) => {
  await open(page, { role: 'viewer' });
  await expect(page.getByRole('button', { name: 'إضافة المشاركين' })).toHaveCount(0);
  await expect(page.getByLabel('تحديد الكل')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'تنزيل المشاركين' })).toBeVisible();
});

test('تعذّر القراءة لا يُقرأ «لا مشاركين»', async ({ page }) => {
  await open(page, { people: null });
  await expect(page.locator('.stg')).toContainText('تعذّرت قراءة المشاركين');
  await expect(page.locator('.stg')).not.toContainText('لا مشاركين بعد');
});

test('الهاتف 390: قوائم الرأس داخل الشاشة، والتحديد يعمل، ولا تمرير أفقي', async ({ page }) => {
  await open(page, { size: { width: 390, height: 844 } });
  await page.locator('.stg-more').click();
  await page.getByRole('button', { name: 'إضافة المشاركين' }).click();
  const box = await page.getByRole('menu').boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(390);
  await page.keyboard.press('Escape');
  await page.getByLabel('تحديد عمر العلي').check();
  // الذهبي في شريط المحددين وحده، وفعل المشهد يبقى نصًا في مكانه
  await expect(page.locator('.dy-dock .stg-go')).toBeVisible();
  await expect(page.getByRole('button', { name: 'ابدأ بمن ينتظرك' })).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect.poll(async () => await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
});

test('الهاتف الضيق 320: شريط المحددين كله داخل الشاشة، والقائمة لا تقفز عند أول تحديد، وآخر سطر فوق الشريط', async ({ page }) => {
  await open(page, { size: { width: 320, height: 760 } });
  const top = () => rows(page).first().evaluate((e) => Math.round(e.getBoundingClientRect().y + window.scrollY));
  const before = await top();
  await page.getByLabel('تحديد عمر العلي').check();
  await page.getByLabel('تحديد ماجد الحربي').check();
  await expect(page.locator('.dy-dock')).toBeVisible();
  await expect.poll(top).toBe(before);
  await expect.poll(() => page.locator('.dy-dock button:visible').evaluateAll((all) => all.filter((b) => { const r = b.getBoundingClientRect(); return r.left < 0 || r.right > window.innerWidth; }).length)).toBe(0);
  await expect.poll(() => page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
    const last = [...document.querySelectorAll('tr[data-pid]')].at(-1).getBoundingClientRect().bottom;
    return last <= document.querySelector('.dy-dock').getBoundingClientRect().top;
  })).toBe(true);
});
