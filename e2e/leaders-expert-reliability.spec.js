// موثوقية بوابة الخبير (ملاحظات الخبير 11 و12 ديسمبر 2026): قرار الوثيقة بنتيجة صريحة حين لا يصل الرد (N1)، و«مشاركوك» تبقى
// بآخر قراءة وزر إعادة حين يتعذّر التحديث (N2)، وعدّاد طلبات الأقران يطابق القائمة (N11)، ولا طابع زمني خام (N12). الخلفية مُحاكاة
import { test, expect } from '@playwright/test';

// تشخيص N2 على CI (يفشل هناك أحيانًا ولا يتكرر محليًا، وملفات التتبع على مضيف محجوب عن جلسات التطوير): عند فشل أي اختبار هنا
// يُطبع في سجل CI عنوان الصفحة وعناوينها وتنبيهاتها وطلبات الخادم بترتيبها، فيُعرف السبب من السجل نفسه بدل التخمين
test.afterEach(async ({ page }, info) => {
  if (info.status === info.expectedStatus) return;
  const heads = await page.locator('h1, h2, [role=alert], [aria-busy=true]').allTextContents().catch(() => []);
  console.log(`XP-DIAG ${info.title.slice(0, 3)} url=${page.url()} | ${heads.map((t) => t.trim().slice(0, 60)).join(' | ')}`);
  console.log(`XP-DIAG calls=${JSON.stringify((info.annotations.find((x) => x.type === 'xp-calls') || {}).description || '')}`);
});

const PORTAL = 'http://localhost:4304/x';
const XP_TOKEN = 'x'.repeat(40);
const RAW_ISO = /\d{4}-\d{2}-\d{2}T\d{2}:/;

const RUBRIC = [{ key: 'c1', title: 'وضوح المشكلة', anchors: ['1', '2', '3', '4'] }];
const PERSON = { id: 'p1', name: 'سارة الأحمد', first: 'سارة', title: 'مديرة مشاريع', org: 'جهة الاختبار', status: 'enrolled', cohort: 'دفعة ديسمبر', advisor: true, role_ar: null, level: 'M2I1L3', level_ar: 'مسار M2I1L3', approved: true, stage: 'التوجيه على رأس العمل', progress: 55, late: 0, stuck_days: 0, stuck_title: null, continuous: 72, needs: 0 };

function server({ review = [], participants = [], peers = null } = {}) {
  const calls = [];
  const next = (list, fallback) => (list.length ? list.shift() : fallback);
  const reply = (b) => {
    switch (b.action) {
      case 'xp.dashboard': return { success: true, features: { hall: false, katon: false, f360: false }, expert: { full_name: 'د. سارة الحربي', title: 'مستشارة', roles: ['advisor'] }, stats: { hours: 1, participants: 1, attended: 0, upcoming: 0, no_show: 0 }, rating: { count: 0, min: 5 }, requests: [], sessions: [], criteria: {}, advisor_cohorts: [{ id: 'c1', name: 'دفعة ديسمبر', supervision: 'peers_expert' }], queue: { total: 0, items: [], idle: [], stuck: [] }, preload: {} };
      case 'xp.participants': return next(participants, { success: true, items: [PERSON], cohorts: [] });
      case 'xp.peer-list': return peers || { success: true, advisor: true, cohorts: [], items: [], pending: 0 };
      case 'xp.reviews': return { success: true, advisor: true, items: [], capstones: [] };
      case 'xp.capstone-doc': return { success: true, doc: { meta: { status: 'submitted', participant: { name: 'سارة الأحمد' }, submitted_at: '2026-12-11T11:37:36.966+00:00' } }, changes: null, rubric: RUBRIC };
      case 'xp.capstone-review': return next(review, { success: true, status: 'returned' });
      case 'xp.sus-state': return { success: true, ready: true, due: false, answered: false };
      default: return { success: true };
    }
  };
  return {
    calls,
    route: async (route) => {
      const b = JSON.parse(route.request().postData() || '{}');
      calls.push(b);
      const r = reply(b);
      if (r === 'abort') return route.abort('failed');
      return route.fulfill({ json: r });
    },
  };
}
async function open(page, s, path = '') {
  await page.route(/functions\/v1\/leaders-api/, s.route);
  await page.addInitScript((t) => localStorage.setItem('mi_leaders_expert_session', t), XP_TOKEN);
  await page.goto(PORTAL + path);
}

test('N1 وN12: الإعادة بلا رد تُتحقق بإعادة الإرسال نفسها، فيُقال «محفوظ من قبل» لا «تعذّر الاتصال»، والتاريخ مقروء', async ({ page }) => {
  // الإرسال الأول ينقطع (القرار حُفظ على الخادم ولم يصل الرد)، والثاني يرد «محفوظ من قبل»
  const s = server({ review: ['abort', { success: true, already: true, status: 'returned' }] });
  await open(page, s, '/c/p1');
  const head = page.locator('.xd-title');
  await expect(head).toContainText('قُدّمت 11 ديسمبر 2026');
  await expect(head).not.toContainText(/\d{4}-\d{2}-\d{2}T/);
  await page.getByRole('radio', { name: 'أعدها للتحسين' }).click();
  await page.getByTestId('review-note').fill('حسّن قسم المخاطر وأضف مؤشرات القياس');
  await page.getByRole('button', { name: 'أعدها بملاحظتك' }).click();
  await page.getByTestId('confirm-dialog').getByRole('button', { name: 'أعدها بملاحظتك' }).click();
  await page.getByTestId('undo-now').click();
  await expect(page.getByText('قرارك محفوظ من قبل، ولم يُكرَّر.')).toBeVisible();
  await expect(page.getByText(/تعذّر الاتصال/)).toHaveCount(0);
  const sent = s.calls.filter((c) => c.action === 'xp.capstone-review');
  expect(sent).toHaveLength(2);
  // الإرسالان بالجسم نفسه: الخادم يعرف أنه القرار نفسه
  expect(sent[1].decision).toBe(sent[0].decision);
  expect(sent[1].note).toBe(sent[0].note);
});

test('N1: بقي المصير مجهولًا بعد التحقق: رسالة صريحة في النموذج والزر يعود للإرسال', async ({ page }) => {
  const s = server({ review: ['abort', 'abort'] });
  await open(page, s, '/c/p1');
  await page.getByRole('radio', { name: 'أعدها للتحسين' }).click();
  await page.getByTestId('review-note').fill('حسّن قسم المخاطر وأضف مؤشرات القياس');
  await page.getByRole('button', { name: 'أعدها بملاحظتك' }).click();
  await page.getByTestId('confirm-dialog').getByRole('button', { name: 'أعدها بملاحظتك' }).click();
  await page.getByTestId('undo-now').click();
  await expect(page.getByRole('alert').filter({ hasText: 'لم نتأكد بعد من حفظ قرارك' })).toBeVisible();
  await expect(page.getByTestId('decision-send')).toBeEnabled();
  await expect.poll(() => s.calls.filter((c) => c.action === 'xp.capstone-review').length).toBe(2);
});

test('N2: «مشاركوك» تبقى بآخر قراءة وسطر «تعذّر التحديث» وزر إعادة حين يتعذّر التحديث بعد الرجوع من ملف', async ({ page }) => {
  const busy = { success: false, code: 'busy', message: 'الخادم مشغول لحظيًا، حاول بعد ثوانٍ' };
  const s = server({ participants: [{ success: true, items: [PERSON], cohorts: [] }, busy, busy, busy, busy, busy, busy] });
  await open(page, s);
  test.info().annotations.push({ type: 'xp-calls', get description() { return s.calls.map((c) => c.action).join(','); } });
  await page.getByTestId('xs-tab-people').click();
  const mine = page.getByRole('region', { name: /كل المشاركين/ });
  await expect(mine).toContainText('سارة الأحمد');
  await mine.getByRole('button', { name: 'افتح الملف' }).click();
  await page.goBack();
  await expect(mine).toContainText('سارة الأحمد');
  await expect(mine).toContainText('تعذّر التحديث، والمعروض من قبل قليل.');
  await expect(mine.getByRole('button', { name: 'أعد المحاولة' })).toBeVisible();
});

test('N11: طلب مؤكَّد بقيت فيه إجابتان تنتظران: العدّاد والقائمة متفقان', async ({ page }) => {
  const answer = (id, status) => ({ id, text: `إجابة ${id}`, status, status_ar: status === 'pending' ? 'بانتظار تأكيد الخبير' : 'أكّده الخبير', at: '2026-12-11T10:00:00Z', author: 'زميل', by_expert: false, mine: false });
  const peers = { success: true, advisor: true, cohorts: [{ id: 'c1', name: 'دفعة ديسمبر', supervision: 'peers_expert', supervision_ar: 'الأقران يجيبون ويؤكّد الخبير' }],
    items: [{ id: 'q1', text: 'كيف أقيس الأثر؟', source_ar: 'سؤال حر', target_team_ar: 'فريق التوجيه', status: 'confirmed', at: '2026-12-11T09:00:00Z', author: 'سارة الأحمد', cohort: 'دفعة ديسمبر',
      answers: [answer('a1', 'confirmed'), answer('a2', 'pending'), answer('a3', 'pending')], pending: 2 }], pending: 2 };
  const s = server({ peers });
  await open(page, s);
  const q = page.getByRole('region', { name: /طلبات الأقران/ });
  await expect(q).toContainText('إجابتان بانتظار تأكيدك');
  await expect(q).toContainText('كيف أقيس الأثر؟');
  await expect(q).not.toContainText('لا طلبات مفتوحة الآن');
  await expect(q).not.toContainText(RAW_ISO);
});
