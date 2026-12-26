// م7 جاهزية «سفراء»: رحلة مشارك تأسيسي واحدة من التسكين إلى الشهادة على خادم مُحاكى واحد الحالة:
// التسكين في المستوى التأسيسي، ثم بطاقة المبادرة يعتمدها المشرف العام (لا محكّم للدفعة فتُحال إليه)، ثم الفصول،
// ثم تقديم الوثيقة، ثم قرار المشرف العام بالمعيار، ثم الدرجة في التقييم الختامي، ثم تأكيد الاسم وصدور الشهادة.
// المشارك لا يُخبَر بأنه بلا محكّم: الإحالة تظهر للمشرف وحده.
import { test, expect } from '@playwright/test';
import { RUBRIC as BASE_RUBRIC } from '../supabase/functions/leaders-api/capstone.js';
import { openRow } from './doc-rows.js';
// معيار البرنامج بيانات (المرحلة هـ): أربعة معايير مخصصة بأوصاف سلوكية، يصل المراجع من xp.capstone-doc ويقيّم به
const RUBRIC = BASE_RUBRIC.slice(0, 4).map((r, i) => ({ key: `c${i + 1}`, title: `معيار البرنامج ${i + 1}`, dimension: r.dimension, anchors: ['بادئ الوصف', 'نامٍ الوصف', 'متمكن الوصف', `متميز الوصف ${i + 1}`] }));

const APP = 'http://localhost:4304/';
const PORTAL = 'http://localhost:4304/x';
const XP_TOKEN = 's'.repeat(40);
const NAME = 'نورة سالم القحطاني';
const INITIATIVE = 'سفراء القيم في المدارس';

function safaraaServer() {
  const s = { card: 'waiting', chapter: false, status: 'draft', scores: null, certificate: null, confirmed: false };
  const calls = [];
  const sections = () => [
    { id: 'm-charter', key: 'initiative-charter', title: 'بطاقة المبادرة', icon: '◆', dimension: 'milestone', complete: true, missing: 0, status: s.card === 'approved' ? 'reviewed' : 'submitted' },
    { id: 'm-wbs', key: 'wbs', title: 'هيكل تجزئة العمل', icon: '◆', dimension: 'milestone', complete: s.chapter, missing: s.chapter ? 0 : 1, status: s.chapter ? 'submitted' : 'draft' },
  ];
  const ready = () => s.card === 'approved' && s.chapter;
  const score = () => (s.scores ? Math.round((Object.values(s.scores).reduce((a, b) => a + b, 0) / (RUBRIC.length * 4)) * 100) : null);
  const capstone = () => ({
    success: true, initiative: INITIATIVE, scope: 'project', scope_title: 'مشروع', level: 'beginner',
    track: { title: 'مسار سفراء', priority: 'milestone' },
    capstone: { status: s.status, status_title: { draft: 'قيد البناء', submitted: 'بانتظار المراجعة', accepted: 'مقبولة' }[s.status], summary: '' },
    sections: sections(), checks: [],
    readiness: ready() ? 100 : 50, ready_min: 80,
    card: { state: s.card, sla: 'يومي عمل' },
    can_submit: ready() && s.status === 'draft', blocker: ready() ? null : 'فصول لم تكتمل: هيكل تجزئة العمل',
    rubric: RUBRIC.map((r) => ({ key: r.key, title: r.title, anchors: ['1', '2', '3', '4'] })),
  });
  const me = () => ({
    success: true,
    participant: { id: 'p-saf', full_name: NAME, name_en: 'Noura Alqahtani', name_locked: false, name_confirmed: s.confirmed, email: 'noura@safaraa.sa', status: 'enrolled',
      phone: '0500000001', job_title: 'معلمة', organization_name: 'سفراء', years_experience: 3 },
    profile: { full_name: NAME, approved: true, level: 'beginner', track: { title: 'مسار سفراء' }, work_scope: 'project' },
    journey: [['profile', 'الملف الشخصي', 'admission', 'done'], ['assessment', 'تحديد المستوى', 'admission', 'done'], ['training', 'التدريب', 'qualification', s.status === 'accepted' ? 'done' : 'active']]
      .map(([key, title_ar, phase, status]) => ({ key, title_ar, phase, status, items: [], done: 0, total: 0 })),
    progress: s.status === 'accepted' ? 100 : 60, passkeys: 1, prompt_passkey: false,
    final: s.status === 'accepted' ? { score: score(), decision: 'pass', decision_ar: 'اجتاز', decided_at: '2026-11-30T10:00:00Z', notes: null } : null,
  });
  const model = () => ({
    success: true, capstone: { status: s.status, locked: false }, initiative: INITIATIVE, imports: {},
    model: { id: 'm-wbs', key: 'wbs', title_ar: 'هيكل تجزئة العمل', points: 10, dimension: 'milestone', fields: [{ key: 'goal', label: 'هدف الهيكل', type: 'textarea' }] },
    submission: s.chapter ? { status: 'submitted', answers: { goal: 'ثلاث حزم عمل لكل مدرسة' } } : null,
  });
  // المشرف العام: يصله من بلا محكّم (referred) ببطاقته ثم بوثيقته
  const reviews = () => ({
    success: true, advisor: true, supervisor: true,
    items: s.card === 'waiting' ? [{ id: 'sub-card', status: 'submitted', referred: 'no_judge', submitted_at: '2026-11-20T10:00:00Z', participant_id: 'p-saf',
      participants: { full_name: NAME }, learning_models: { key: 'initiative-charter', title_ar: 'بطاقة المبادرة', fields: [{ key: 'name', label: 'اسم المبادرة' }] }, answers: { name: INITIATIVE } }] : [],
    capstones: s.status === 'submitted' ? [{ participant_id: 'p-saf', referred: 'no_judge', submitted_at: '2026-11-28T10:00:00Z', revisions: 0, participants: { full_name: NAME } }] : [],
  });
  const dashboard = () => ({
    success: true,
    expert: { full_name: 'د. فهد المشرف', title: 'المشرف العام', roles: ['advisor'], bio: 'خبرة', weekly_hours: 4, dimensions: ['milestone'], levels: ['beginner'] },
    stats: { hours: 0, participants: 1, attended: 0, upcoming: 0, no_show: 0 },
    rating: { count: 0, min: 5 }, requests: [], sessions: [], criteria: {}, advisor_cohorts: [],
    preload: { reviews: reviews(), participants: { success: true, items: [], cohorts: [] }, peers: { success: true, advisor: false, cohorts: [], items: [], pending: 0 }, sus: { success: true, ready: true, due: false, answered: false } },
  });
  const reply = (b) => {
    calls.push(b);
    switch (b.action) {
      case 'me': return me();
      case 'capstone.get': return capstone();
      case 'models.get': return model();
      case 'models.save': if (b.submit && b.answers?.goal) s.chapter = true; return { ...model(), success: true };
      case 'capstone.summary': return { success: true };
      case 'capstone.submit': s.status = 'submitted'; return capstone();
      case 'certificate': return { success: true, certificate: s.certificate };
      case 'profile.confirm-name': s.confirmed = true; s.certificate = { serial: 'MI-LDR-2026-SAFARA', name_ar: NAME }; return { ...me(), certificate: { serial: s.certificate.serial } };
      case 'xp.dashboard': return b.lite ? { ...dashboard(), preload: undefined } : dashboard();
      case 'xp.reviews': return reviews();
      case 'xp.participants': return { success: true, items: [], cohorts: [] };
      case 'xp.review': if (b.id === 'sub-card' && b.status === 'reviewed') s.card = 'approved'; return { success: true };
      case 'xp.capstone-doc': return { success: true, doc: { meta: { initiative: INITIATIVE } }, changes: null, rubric: RUBRIC };
      case 'xp.capstone-review': if (b.decision === 'accept') { s.status = 'accepted'; s.scores = b.scores; } return { success: true };
      default: return { success: true };
    }
  };
  return { s, calls, reply };
}

async function participant(browser, srv) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.route(/functions\/v1\/leaders-api/, (r) => r.fulfill({ json: srv.reply(JSON.parse(r.request().postData() || '{}')) }));
  await page.addInitScript(() => { localStorage.setItem('mi_leaders_welcome_seen', 'true'); localStorage.setItem('mi_leaders_session', 'tok-safaraa-000000000000000000'); });
  return { ctx, page };
}
async function supervisor(browser, srv) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.route(/functions\/v1\/leaders-api/, (r) => r.fulfill({ json: srv.reply(JSON.parse(r.request().postData() || '{}')) }));
  await page.addInitScript((t) => localStorage.setItem('mi_leaders_expert_session', t), XP_TOKEN);
  await page.goto(PORTAL);
  await expect(page.getByTestId('xp-role-line')).toContainText('المشرف العام');
  return { ctx, page };
}

test('سفراء: مشارك تأسيسي من التسكين إلى الشهادة، والمشرف العام يعتمد عند غياب المحكّم', async ({ browser }) => {
  test.setTimeout(90_000);
  const srv = safaraaServer();
  const P = await participant(browser, srv);
  const p = P.page;

  // 1. التسكين: تحديد المستوى منجز والوثيقة بمستوى تأسيسي، والبطاقة بانتظار الاعتماد بلا ذكر لغياب محكّم
  await p.goto(APP);
  await p.getByRole('button', { name: 'مبادرتي' }).first().click();
  await expect(p.getByRole('heading', { name: INITIATIVE })).toBeVisible();
  await expect(p.locator('[data-card-gate="waiting"]')).toContainText('بطاقة مبادرتك بانتظار الاعتماد');
  await expect(p.getByRole('button', { name: 'قدّم الوثيقة إلى المستشار' })).toHaveCount(0);
  await openRow(p, 'tasks');
  await expect(p.getByTestId('submit-blocker')).not.toBeEmpty();
  await expect(p.locator('body')).not.toContainText(/بلا محكّم|لا محكّم|لا مشرف|محال/);

  // 2. البطاقة: المشرف العام يراها «وصلك: …» في طابور «قرارات تنتظرك»، ويفتحها في لوحة القرار المركزة ويعتمدها
  const S = await supervisor(browser, srv);
  const x = S.page;
  await expect(x.getByTestId('xp-referred').first()).toContainText('وصلك');
  await x.getByTestId('xp-q-review').first().click();
  await x.getByRole('radiogroup', { name: 'التقدير' }).getByRole('radio').last().click();
  await x.getByRole('button', { name: 'اعتمد', exact: true }).click();
  // سرعة القرار: القرار يُرسل بعد نافذة التراجع، و«أرسل الآن» يختصرها
  await x.getByTestId('undo-now').click();
  await expect(x.getByText('اعتُمدت البطاقة.')).toBeVisible();
  expect(srv.s.card).toBe('approved');

  // 3. النماذج: يكمل الفصل الناقص فتبلغ الجاهزية حدها
  await p.reload();
  await p.getByRole('button', { name: 'مبادرتي' }).first().click();
  await expect(p.locator('[data-card-gate="waiting"]')).toHaveCount(0);
  await p.getByRole('button', { name: /هيكل تجزئة العمل/ }).first().click();
  await p.getByRole('textbox', { name: 'هدف الهيكل' }).fill('ثلاث حزم عمل لكل مدرسة');
  await p.locator('button[data-finish]').click();
  // تلميحات ما قبل الإنهاء نصح لا منع
  await p.getByRole('button', { name: 'أنهيته على أي حال' }).click();
  await expect.poll(() => srv.s.chapter).toBe(true);

  // 4. التقديم
  await p.goto(APP);
  await p.getByRole('button', { name: 'مبادرتي' }).first().click();
  await expect(p.locator('.cp-meter b')).toHaveText('100٪');
  await p.getByTestId('attest').getByRole('checkbox').check();
  await p.getByRole('button', { name: 'قدّم الوثيقة إلى المستشار' }).click();
  await p.getByTestId('submit-ask').getByRole('button', { name: 'قدّم الوثيقة' }).click();
  await expect(p.getByTestId('submit-ok-top')).toContainText('قُدّمت الوثيقة للمراجعة');
  expect(srv.s.status).toBe('submitted');

  // 5. قرار المراجع: المشرف العام يقبل الوثيقة بالمعيار
  await x.reload();
  await expect(x.getByTestId('xp-open-decide')).toBeVisible();
  // صفحة القرار (المرحلة 3 من تقرير خبراء الوثيقة): الوثيقة والمعيار والقرار في صفحة واحدة برابطها. «راجع» في صف الوثيقة يفتحها
  await x.getByTestId('xp-open-decide').click();
  await expect(x).toHaveURL(/\/x\/c\/p-saf/);
  await expect(x.getByTestId('expert-decision')).toBeVisible();
  // لا قرار مختار سلفًا: المراجع يختار القبول صراحة، ثم يرى الملخص قبل الإرسال
  await expect(x.getByRole('radiogroup', { name: 'القرار' }).getByRole('radio', { checked: true })).toHaveCount(0);
  await x.getByRole('radio', { name: 'قيّمها واعتمدها' }).click();
  for (const r of RUBRIC) await x.getByRole('radiogroup', { name: r.title }).getByRole('radio').last().click();
  await expect(x.getByTestId('review-rubric').locator('li')).toHaveCount(RUBRIC.length);
  // وصف المستويات ظاهر في بطاقاتها لا في تلميح
  await expect(x.getByTestId('rubric-levels').first().getByRole('radio', { checked: true })).toContainText('متميز الوصف 1');
  await x.getByRole('button', { name: 'قيّم واعتمد' }).click();
  const sheet = x.getByTestId('confirm-dialog');
  await expect(sheet.getByTestId('confirm-lines')).toContainText('ومجموعها 100 من 100');
  await expect(sheet.getByTestId('confirm-lines')).toContainText('لم تكتب ملاحظة للمشارك');
  await sheet.getByRole('button', { name: 'قيّم واعتمد' }).click();
  await x.getByTestId('undo-now').click();
  await expect(x.getByText('قُيّمت الوثيقة بمعيارك')).toBeVisible();
  expect(srv.calls.find((c) => c.action === 'xp.capstone-review')).toMatchObject({ participant_id: 'p-saf', decision: 'accept', scores: { c1: 4, c2: 4, c3: 4, c4: 4 } });

  // 6. الدرجة ثم 7. الشهادة: النتيجة الختامية، ثم «هكذا يظهر اسمك» فالإصدار
  await p.goto(APP);
  await expect(p.getByText('نتيجة تقييمك الختامي:')).toContainText('اجتاز');
  await expect(p.getByText('نتيجة تقييمك الختامي:')).toContainText('100');
  await expect(p.getByRole('heading', { name: 'خطوة واحدة قبل شهادتك' })).toBeVisible();
  await p.getByRole('group', { name: 'هكذا يظهر اسمك على الشهادة' }).getByRole('button', { name: 'الاسم صحيح، أكّده' }).click();
  await expect(p.getByRole('heading', { name: 'مبارك، صدرت شهادتك' })).toBeVisible();
  await expect(p.locator('body')).not.toContainText(/بلا محكّم|لا محكّم|لا مشرف|محال/);

  expect(srv.calls.map((c) => c.action)).toEqual(expect.arrayContaining(['capstone.submit', 'xp.review', 'xp.capstone-review', 'profile.confirm-name']));
  await S.ctx.close();
  await P.ctx.close();
});
