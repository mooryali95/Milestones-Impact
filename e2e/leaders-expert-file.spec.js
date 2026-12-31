// بوابة الخبير (المرحلتان 8 و9): مشاركوه وملف المشارك في صفحة، واعتماد الختامي وتقييم المعلم من البوابة،
// وطلبات الأقران: تأكيد إجابة زميل وتصحيحها وإجابة الخبير. الخلفية مُحاكاة.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { readable } from './readable.js';
import { guardDesign } from './support/design-guard.js';
import { openFileBtn, openRow } from './support/xp-rows.js';

guardDesign(test);

const PORTAL = 'http://localhost:4304/x';
const XP_TOKEN = 'x'.repeat(40);

// وثيقة مبادرة مسلّمة لفتح مراجعتها من لوح الملف
const DOC = JSON.parse(readFileSync('e2e/initiative-doc-fixture.json', 'utf8'));
const CAP_FW = [{ dimension: 'impact', criteria: [{ key: 'case', title: 'وضوح المسوّغ والبدائل', anchors: ['1', '2', '3', '4'] }] }];
const CAP_DOC = { ...DOC, checks: [], review_levels: { frameworks: CAP_FW, chapters: DOC.sections.map((s) => ({ key: s.key, title: s.title, dimension: s.dimension })) } };

// fail: أفعال يرفضها الخادم برسالته (التحقق من التعليل، تعذّر الحفظ) لاختبار عرض الرفض
function server({ finalStatus = 'pending', fail = {}, observations = [], queue = undefined, reviewItems = [], bundle = false, capstone = null } = {}) {
  const calls = [];
  const state = { final: finalStatus, answers: { a1: 'pending', a2: 'pending' }, rated: false };
  const answer = (id, author, text) => ({ id, text, status: state.answers[id], status_ar: { pending: 'بانتظار تأكيد الخبير', confirmed: 'أكّده الخبير', corrected: 'صحّحه الخبير', hidden: 'أخفاه الخبير' }[state.answers[id]], expert_note: null, at: '2026-11-03T10:00:00Z', author, by_expert: false, mine: false });
  const request = () => ({
    id: 'q1', text: 'كيف أربط سجل المعالم بسجل المنافع في مشروعي؟', source: 'free', source_ar: 'سؤال حر', target_team: 'guide', target_team_ar: 'فريق التوجيه',
    status: Object.values(state.answers).some((s) => s === 'confirmed' || s === 'corrected') ? 'confirmed' : 'answered', status_ar: 'أُجيب، بانتظار تأكيد الخبير', at: '2026-11-03T09:00:00Z',
    participant_id: 'p1', author: 'سارة الأحمد', mine: false, cohort: 'دفعة نوفمبر',
    answers: [answer('a1', 'خالد العتيبي', 'اجعل كل منفعة مرتبطة بمعلم قرار واحد على الأقل.'), answer('a2', 'نورة السالم', 'ضع المنافع في جدول مستقل بلا ربط.')],
    pending: Object.values(state.answers).filter((s) => s === 'pending').length,
  });
  const peerList = () => ({ success: true, advisor: true, cohorts: [{ id: 'c1', name: 'دفعة نوفمبر', supervision: 'peers_expert', supervision_ar: 'الأقران يجيبون ويؤكّد الخبير' }], items: [request()], pending: request().pending });
  const live = { score: 78, auto_score: 78, decision: 'pass', suggested: 'pass', coverage: 100, missing: [], large_adjust: false, config: { approval: 'expert', large_adjust: 15 }, config_version: 3,
    components: [{ key: 'continuous', label: 'التقييم المستمر طوال التأهيل', weight: 30, auto: 72, reason: 'من 4 مصادر', adjusted: false }, { key: 'post', label: 'القياس النهائي', weight: 40, auto: 85, reason: 'مكسب موثوق', adjusted: false }] };
  const final = () => ({ live, record: { status: state.final, adjust: { components: {} }, votes: state.final === 'approved' ? [{ by: 's@x.com', vote: 'approve', at: '2026-11-04T10:00:00Z' }] : [], submitted_by: 'a@x.com', submitted_at: '2026-11-03T10:00:00Z' }, frozen: true,
    approval: { yes: state.final === 'approved' ? 1 : 0, need: 1 }, vote_block: null, program: { id: 'pr1', name: 'برنامج القادة' }, current_version: 3 });
  const file = () => ({
    success: true, scope: 'advisor', ...(capstone ? { capstone } : {}),
    participant: { id: 'p1', full_name: 'سارة الأحمد', email: 'sara@x.sa', phone: '0500000000', job_title: 'مديرة مشاريع', organization_name: 'جهة الاختبار', sector: 'government', years_experience: 8, status: 'enrolled' },
    profile: { approved: true, track: { title: 'القيادة من خلال الآخرين' }, dimensions: [{ dimension: 'milestone', level: 'intermediate', approved: true, path: 'مسار المعالم' }, { dimension: 'impact', level: 'beginner', approved: true }, { dimension: 'leadership', level: 'advanced', approved: true }] },
    journey: [{ key: 'training', title_ar: 'التدريب', status: 'done', done: 3, total: 3 }, { key: 'ojt_coaching', title_ar: 'التوجيه على رأس العمل', status: 'active', done: 1, total: 4 }],
    progress: 55,
    milestones: [{ id: 'm1', title_ar: 'نهاية التدريب', status: 'done', done: true, scores: {}, due: '2026-10-20' }, { id: 'm2', title_ar: 'تسليم هيكل المشروع', status: 'late', done: false, late_days: 4, due: '2026-10-31', scores: {} }],
    milestone_summary: { done: 1, total: 2, late: 1, max_late: 4 },
    group: null, continuous: { index: 72, trend: { dir: 'up', delta: 6 }, components: [{ key: 'quizzes', label: 'اختبارات الكتاب', value: 80, reason: 'الصواب في 12 سؤالًا' }, { key: 'peer', label: 'الإسهام المؤكَّد في طلبات الأقران', value: null, reason: 'لم يؤكّد الخبير له إسهامًا في طلبات زملائه بعد' }], engagement: { label: 'الانخراط', value: 75 }, flags: [], events: [] },
    program: { id: 'pr1' }, assessments: [], models: [{ id: 's1', status: 'submitted', status_ar: 'بانتظار تقييمك', rating: null, submitted_at: '2026-11-01T10:00:00Z', title: 'اتفاق التعلم الثلاثي' }],
    points: { total: 40, rank: { title: 'مستكشف' } }, book: [],
    team: 'guide', team_ar: 'فريق التوجيه',
    sessions: [{ id: 'cs1', status: 'attended', starts_at: '2026-10-25T10:00:00Z', ends_at: '2026-10-25T11:00:00Z', expert: 'د. سارة الحربي' }],
    expert_requests: [],
    peer: { requests: [request()], pending_answers: request().answers.filter((a) => a.status === 'pending'), given: [] },
    final: final(),
    needs: [
      ...(state.rated ? [] : [{ key: 'submissions', n: 1, text: '1 تسليم بانتظار تقييمك' }, { key: 'milestones', n: 1, text: '1 معلم متأخر بلا اعتماد' }, { key: 'rubric', n: 1, text: '1 معلم منجز بلا تقييم بالمعيار' }]),
      ...(state.final === 'pending' ? [{ key: 'final', n: 1, text: 'تقييم ختامي بانتظار اعتمادك' }] : []),
      ...(request().pending ? [{ key: 'peer', n: request().pending, text: `${request().pending} إجابة من زملائه بانتظار تأكيدك` }] : []),
    ],
    cohort: { id: 'c1', name: 'دفعة نوفمبر', supervision: 'peers_expert' },
    observations,
  });
  const reply = (b) => {
    if (fail[b.action]) return { success: false, message: fail[b.action] };
    switch (b.action) {
      case 'xp.dashboard': return { success: true, features: { hall: true, katon: false, f360: true }, expert: { full_name: 'د. سارة الحربي', title: 'مستشارة محافظ', roles: ['advisor'] }, stats: { hours: 7.5, participants: 1, attended: 2, upcoming: 0, no_show: 0 }, rating: { count: 1, min: 5 }, requests: [], sessions: [], criteria: {}, advisor_cohorts: [{ id: 'c1', name: 'دفعة نوفمبر', supervision: 'peers_expert' }], ...(queue ? { queue } : {}), ...(bundle && !b.lite ? { preload: { peers: peerList(), reviews: { success: true, advisor: true, items: [], gates_counted: 0, capstones_counted: 0, read_counted: 0 } } } : {}) };
      case 'xp.participants': return { success: true, items: [{ id: 'p1', name: 'سارة الأحمد', first: 'سارة', title: 'مديرة مشاريع', org: 'جهة الاختبار', status: 'enrolled', cohort: 'دفعة نوفمبر', advisor: true, role_ar: null, level: 'intermediate', level_ar: 'متوسط', approved: true, stage: 'التوجيه على رأس العمل', progress: 55, late: 1, stuck_days: 4, stuck_title: 'تسليم هيكل المشروع', continuous: 72, needs: 4 }], cohorts: [] };
      case 'xp.participant': return file();
      case 'xp.capstone-doc': return { success: true, doc: CAP_DOC, changes: null, rubric: CAP_FW[0].criteria };
      case 'xp.capstone-journey': return { success: true, rubric: [], journey: { items: [], baseline: null, options: [] }, compare: null };
      case 'xp.reviews': return { success: true, advisor: true, items: reviewItems };
      case 'xp.nudge': return { success: true, sent: 1, skipped: {} };
      case 'xp.review-bulk': return { success: true };
      case 'xp.observation-remove': return { success: true };
      case 'xp.sus-state': return { success: true, ready: true, due: true, answered: false };
      case 'xp.peer-list': return peerList();
      case 'xp.peer-review': state.answers[b.answer_id] = b.status; return peerList();
      case 'xp.peer-answer': return peerList();
      case 'xp.final-eval-vote': state.final = b.vote === 'approve' ? 'approved' : 'returned'; return { success: true, status: state.final };
      case 'xp.milestone': state.rated = true; return { success: true };
      case 'xp.hall': return { success: true, session: null, topics: [{ id: 't1', title_ar: 'أساسيات المشروع', status: 'published' }] };
      default: return { success: false, message: `غير متوقع: ${b.action}` };
    }
  };
  return { calls, file, route: async (route) => { const b = JSON.parse(route.request().postData() || '{}'); calls.push(b); await route.fulfill({ json: reply(b) }); } };
}

test('ملف المشارك: ما كتبه المدير يصل المستشار مع عبارة نقاشه، ولا يُعرض حيث لا نص', async ({ page }) => {
  const s = server(), idea = 'ما الذي لو بدأه أو زاد منه لصار أكثر أثرًا؟';
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    if (b.action !== 'xp.participant') return s.route(route);
    const items = [{ text: 'يفوض المهام بوضوح', now: 'غالبًا', before: 'نادرًا' }, { text: 'يستمع قبل أن يقترح', now: 'لا أستطيع الحكم', before: null }];
    return route.fulfill({ json: { ...s.file(), manager_rating: [
      { phase: 'pre', contact_ar: 'شهريًا', idea: null, items: [{ ...items[0], before: null }] },
      { phase: 'post', contact_ar: 'أسبوعيًا', idea: 'لو فوّض القرارات الصغيرة أبكر.\nولو أطلعنا على الخطر قبل الاجتماع.', items }] } });
  });
  await page.addInitScript((t) => localStorage.setItem('mi_leaders_expert_session', t), XP_TOKEN);
  await page.goto(PORTAL);
  await page.getByTestId('xs-tab-people').click();
  await openFileBtn(page, 'سارة الأحمد').click();
  const card = page.getByRole('region', { name: 'تقدير المدير' });
  await expect(card).toContainText('بعد البرنامج · يرى عمله أسبوعيًا');
  await expect(card.getByTestId('manager-idea')).toHaveCount(1);
  await expect(card.getByTestId('manager-idea')).toContainText(idea);
  await expect(card.getByTestId('manager-idea')).toContainText('لو فوّض القرارات الصغيرة أبكر.');
  await expect(card.getByTestId('manager-idea')).toContainText('ناقش الفكرة بكلماتك ولا تنسبها إلى أحد. ولا تدخل في حساب التقييم الختامي.');
  await expect(card).toContainText('يستمع قبل أن يقترح: لا أستطيع الحكم');
});

test('سؤال عدد السبرنتات في «المطلوب منك» يفتح موضعه، والعدد لا يلتصق بعنوان طلبات التوجيه', async ({ page }) => {
  const s = server();
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    if (b.action !== 'xp.participant') return s.route(route);
    const f = s.file();
    return route.fulfill({ json: { ...f, sprint_review: { count: 5, base: 5, unit: 'sprint', reviewed: null }, needs: [...f.needs, { key: 'sprint_review', n: 1, text: 'هل يكفيه عدد السبرنتات؟' }] } });
  });
  await page.addInitScript((t) => localStorage.setItem('mi_leaders_expert_session', t), XP_TOKEN);
  await page.goto(`${PORTAL}/p/p1`);
  await page.locator('.xf-needs').getByRole('button', { name: /هل يكفيه عدد السبرنتات/ }).click();
  await expect(page.getByTestId('sprint-review')).toBeInViewport();
  await expect(page.getByRole('heading', { name: 'طلبات توجيهه · 1 إجابتان بانتظار تأكيدك' })).toBeVisible();
});

test('مشاركو الخبير وملف المشارك: المطلوب الآن، اعتماد الختامي، تقييم المعلم بالمعيار، وتأكيد إجابات الأقران', async ({ page }) => {
  const s = server();
  await page.route(/functions\/v1\/leaders-api/, s.route);
  await page.addInitScript((t) => localStorage.setItem('mi_leaders_expert_session', t), XP_TOKEN);
  await page.setViewportSize({ width: 1200, height: 1400 });
  await page.goto(PORTAL);
  await expect(page.getByRole('heading', { name: 'أهلًا د. سارة الحربي' })).toBeVisible();
  // القاعة في «الجلسات والحضور»، والملف من «مشاركوك»
  await page.getByTestId('xs-tab-sessions').click();
  await expect(page.getByRole('region', { name: 'القاعة الحية' })).toContainText('لا قاعة مفتوحة لهذه الدفعة');
  await page.getByTestId('xs-tab-people').click();
  const mine = page.getByRole('region', { name: /كل المشاركين/ });
  await expect(mine).toContainText('سارة الأحمد');
  await expect(mine).toContainText('4 إجراءات بانتظارك');
  // التأخير يُعرض على المعلم العالق وحده (المرحلة 1: «عالق N يومًا» بدل عدّ المعالم المتأخرة)
  await expect(mine).toContainText('عالق 4 أيام');
  await mine.getByRole('button', { name: 'افتح الملف' }).click();

  await expect(page.getByRole('heading', { name: 'سارة الأحمد' })).toBeVisible();
  const needs = page.locator('.xf-needs');
  await expect(needs).toContainText('1 تسليم بانتظار تقييمك');
  await expect(needs).toContainText('تقييم ختامي بانتظار اعتمادك');
  await expect(needs).toContainText('2 إجابة من زملائه بانتظار تأكيدك');
  await expect(page.getByRole('region', { name: 'من هو' })).toContainText('إدارة المشروعات');
  await expect(page.getByRole('region', { name: 'أين هو' })).toContainText('التوجيه على رأس العمل');
  await expect(page.getByRole('region', { name: 'ما حدث' })).toContainText('اتفاق التعلم الثلاثي');

  // تقييم المعلم المنجز بالمعيار من البوابة
  await page.getByRole('button', { name: 'قيّم بالمعيار' }).click();
  // المعيار يُقيَّم كاملًا قبل الحفظ (المرحلة 1): كل البنود الخمسة
  for (const [k, v] of [['الفهم', '3'], ['الهيكلة', '3'], ['التنفيذ', '4'], ['الأثر', '3'], ['العرض', '3']]) await page.locator('.xf-rubric').getByLabel(k).selectOption(v);
  await page.getByRole('button', { name: 'احفظ التقييم' }).click();
  await expect.poll(() => s.calls.find((c) => c.action === 'xp.milestone')).toMatchObject({ participant_id: 'p1', milestone_id: 'm1', scores: { understanding: '3', execution: '4' } });

  // تأكيد إجابة زميل وتصحيح أخرى بملاحظة
  const peer = page.getByRole('region', { name: 'طلبات التوجيه' });
  await peer.locator('.xf-answer').first().getByRole('button', { name: 'أكّد' }).click();
  await expect.poll(() => s.calls.find((c) => c.action === 'xp.peer-review')).toMatchObject({ answer_id: 'a1', status: 'confirmed' });
  const second = peer.locator('.xf-answer').nth(1);
  await expect(second.getByRole('button', { name: 'صحّح' })).toBeDisabled();
  await second.getByLabel('ملاحظة التصحيح').fill('الربط ضروري: كل منفعة تحتاج معلم قرار يثبت تحققها.');
  await second.getByRole('button', { name: 'صحّح' }).click();
  await expect.poll(() => s.calls.filter((c) => c.action === 'xp.peer-review').length).toBe(2);
  expect(s.calls.filter((c) => c.action === 'xp.peer-review')[1]).toMatchObject({ answer_id: 'a2', status: 'corrected' });

  // اعتماد الختامي من البوابة
  const fin = page.getByRole('region', { name: 'التقييم الختامي' });
  await expect(fin).toContainText('بانتظار الاعتماد');
  await expect(fin).toContainText('78٪');
  // الاعتماد يُبلغ المشارك ويصدر الشهادة فورًا، فيسبقه تأكيد يذكر الدرجة والقرار؛ والتراجع لا يرسل شيئًا (links-expert-4)
  await fin.getByRole('button', { name: 'اعتمد' }).click();
  const ask = page.getByRole('alertdialog');
  await expect(ask).toContainText('78٪ · اجتاز');
  await expect(ask).toContainText('يُبلغ المشارك بالقرار الآن وتصدر شهادته');
  await ask.getByRole('button', { name: 'تراجع' }).click();
  await expect(ask).toHaveCount(0);
  await expect(fin.getByRole('button', { name: 'اعتمد' })).toBeFocused();
  expect(s.calls.find((c) => c.action === 'xp.final-eval-vote')).toBeUndefined();
  await fin.getByRole('button', { name: 'اعتمد' }).click();
  await ask.getByRole('button', { name: 'اعتمد التقييم' }).click();
  await expect.poll(() => s.calls.find((c) => c.action === 'xp.final-eval-vote')).toMatchObject({ participant_id: 'p1', vote: 'approve' });
  await expect(fin).toContainText('معتمد');
  // على الجوال: لا تمرير أفقي ولا نص دون 13 بكسل في ملف المشارك، ثم في رئيسية الخبير ومعها بطاقة استبيان سهولة الاستخدام
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await readable(page)).toEqual({ hscroll: false, tiny: [] });
  await page.goto(PORTAL);
  // الاستبيان على الهاتف سطر مطوي في «صندوقك»: يُفتح فتُقاس عبارته الأولى معه
  await page.getByRole('heading', { name: 'دقيقتان لرأيك في المنصة' }).click();
  await expect(page.getByText('1 من 10', { exact: true })).toBeVisible();
  expect(await readable(page)).toEqual({ hscroll: false, tiny: [] });
});

test('طابور الأقران في لوحة الخبير: إجابة الخبير نفسه تُرسل مؤكَّدة', async ({ page }) => {
  const s = server();
  await page.route(/functions\/v1\/leaders-api/, s.route);
  await page.addInitScript((t) => localStorage.setItem('mi_leaders_expert_session', t), XP_TOKEN);
  await page.goto(PORTAL);
  const q = page.getByRole('region', { name: /طلبات الأقران/ });
  await expect(q).toContainText('كيف أربط سجل المعالم');
  await expect(q).toContainText('الأقران يجيبون ويؤكّد الخبير');
  await expect(q.getByRole('button', { name: 'أجب' })).toBeDisabled();
  await q.getByLabel('إجابتك').fill('اربط كل منفعة بمعلم القرار الذي يثبتها، وراجعهما معًا في كل بوابة.');
  await q.getByRole('button', { name: 'أجب' }).click();
  await expect.poll(() => s.calls.find((c) => c.action === 'xp.peer-answer')).toMatchObject({ request_id: 'q1' });
});

// رفض الخادم كان يظهر بعلامة النجاح (✓) في منطقة role=status برأس الصفحة، خارج الشاشة حين يقع الفعل أسفلها
async function noSuccessWith(page, text) {
  await expect(page.getByRole('status').filter({ hasText: text })).toHaveCount(0);
}

test('رفض الخادم في ملف المشارك يُعرض خطأً في قسمه وفي مجال الرؤية: الختامي وتأكيد إجابة زميل', async ({ page }) => {
  const s = server({ finalStatus: 'draft', fail: { 'xp.final-eval-save': 'اكتب تعليلًا واضحًا لتعديل «القياس النهائي»', 'xp.peer-review': 'تعذّر الحفظ، حاول مرة أخرى' } });
  await page.route(/functions\/v1\/leaders-api/, s.route);
  await page.addInitScript((t) => localStorage.setItem('mi_leaders_expert_session', t), XP_TOKEN);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(PORTAL);
  await page.getByTestId('xs-tab-people').click();
  await openFileBtn(page, 'سارة الأحمد').click();
  await expect(page.getByRole('heading', { name: 'سارة الأحمد' })).toBeVisible();

  const fin = page.getByRole('region', { name: 'التقييم الختامي' });
  await openRow(page, 'final');
  await fin.getByLabel('قيمة معدلة لـالقياس النهائي').fill('80');
  await fin.getByRole('button', { name: 'حفظ مسودة' }).click();
  await expect.poll(() => s.calls.filter((c) => c.action === 'xp.final-eval-save').length).toBe(1);
  const finErr = fin.getByRole('alert');
  await expect(finErr).toContainText('اكتب تعليلًا واضحًا لتعديل «القياس النهائي»');
  await expect(finErr).toBeInViewport();
  await expect(finErr.locator('.ico')).toHaveText('!');
  await noSuccessWith(page, 'اكتب تعليلًا');

  const peer = page.getByRole('region', { name: 'طلبات التوجيه' });
  await openRow(page, 'peer');
  await peer.locator('.xf-answer').first().getByRole('button', { name: 'أكّد' }).click();
  const peerErr = peer.getByRole('alert');
  await expect(peerErr).toContainText('تعذّر الحفظ، حاول مرة أخرى');
  await expect(peerErr).toBeInViewport();
  await noSuccessWith(page, 'تعذّر الحفظ');

  // والنجاح بعدها يبقى نجاحًا في قسمه: تقييم المعلم يُعلن «حُفظ» في «رحلته» لا تحذيرًا موروثًا من رفض سابق
  const where = page.getByRole('region', { name: 'رحلته' });
  await openRow(page, 'journey');
  await where.getByRole('button', { name: 'قيّم بالمعيار' }).click();
  for (const k of ['الفهم', 'الهيكلة', 'التنفيذ', 'الأثر', 'العرض']) await where.locator('.xf-rubric').getByLabel(k).selectOption('3');
  await where.getByRole('button', { name: 'احفظ التقييم' }).click();
  await expect(where.getByRole('status')).toContainText('حُفظ');
  await expect(where.getByRole('alert')).toHaveCount(0);
});

test('رفض الخادم في لوحة الخبير: طابور الأقران والقاعة يعرضان الخطأ في قسميهما لا نجاحًا', async ({ page }) => {
  const s = server({ fail: { 'xp.peer-review': 'تعذّر الحفظ، حاول مرة أخرى', 'xp.hall-open': 'لا تملك فتح قاعة لهذه الدفعة' } });
  await page.route(/functions\/v1\/leaders-api/, s.route);
  await page.addInitScript((t) => localStorage.setItem('mi_leaders_expert_session', t), XP_TOKEN);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(PORTAL);

  const q = page.getByRole('region', { name: /طلبات الأقران/ });
  await q.locator('.xf-answer').first().getByRole('button', { name: 'أكّد' }).click();
  const qErr = q.getByRole('alert');
  await expect(qErr).toContainText('تعذّر الحفظ، حاول مرة أخرى');
  await expect(qErr).toBeInViewport();
  await noSuccessWith(page, 'تعذّر الحفظ');

  await page.getByTestId('xs-tab-sessions').click();
  await page.getByRole('button', { name: 'افتح القاعة' }).click();
  await expect(page).toHaveURL(/\/x\/h\//);
  const hall = page.getByRole('region', { name: 'القاعة الحية' });
  await hall.getByRole('button', { name: 'افتح القاعة' }).click();
  await expect(hall.getByRole('alert')).toContainText('لا تملك فتح قاعة لهذه الدفعة');
  await noSuccessWith(page, 'لا تملك فتح قاعة');
});

// التأكيد قبل القرار (تصور سهولة الاستخدام 0أ): اللوح يحمل الفعل، و«تراجع» لا يرسل شيئًا، والفعل يرسل
async function confirmSheet(page, { open, verb, text, action, calls }) {
  await open();
  const ask = page.getByRole('alertdialog');
  await expect(ask).toContainText(text);
  await expect(ask.getByRole('button', { name: verb })).toBeVisible();
  await ask.getByRole('button', { name: 'تراجع' }).click();
  await expect(ask).toHaveCount(0);
  expect(calls.find((c) => c.action === action)).toBeUndefined();
  await open();
  await page.getByRole('alertdialog').getByRole('button', { name: verb }).click();
  await expect.poll(() => calls.find((c) => c.action === action)).toBeTruthy();
  return calls.find((c) => c.action === action);
}

test('لوحة الخبير: «ذكّر» العالق و«علّمها كلها مقروءة» بلوح تأكيد يحمل الفعل', async ({ page }) => {
  const sub = (id, at) => ({ id, status: 'submitted', participant_id: 'p1', submitted_at: at, participants: { full_name: 'سارة الأحمد', organization_name: 'جهة الاختبار' }, learning_models: { key: 'stakeholders', title_ar: 'خريطة أصحاب المصلحة' } });
  const s = server({ queue: { total: 1, items: [], idle: [{ participant_id: 'p1', name: 'سارة الأحمد', mentor: true, days: 9 }], stuck: [] }, reviewItems: [sub('r1', '2026-11-02T10:00:00Z'), sub('r2', '2026-11-01T10:00:00Z')] });
  await page.route(/functions\/v1\/leaders-api/, s.route);
  await page.addInitScript((t) => localStorage.setItem('mi_leaders_expert_session', t), XP_TOKEN);
  await page.goto(PORTAL);
  await page.getByTestId('xs-tab-people').click();
  const idle = page.getByTestId('triage-idle');
  const nudge = await confirmSheet(page, { calls: s.calls, action: 'xp.nudge', verb: 'أرسل التذكير', text: 'يصل سارة الأحمد تذكير باسمك',
    open: () => idle.getByRole('button', { name: 'ذكّر' }).click() });
  expect(nudge.participant_ids).toEqual(['p1']);
  await page.getByTestId('xs-tab-mine').click();
  const bulk = await confirmSheet(page, { calls: s.calls, action: 'xp.review-bulk', verb: 'علّمها مقروءة', text: 'ستُعلِّم تسليمين من سارة الأحمد مقروءًا',
    open: () => page.getByRole('button', { name: /علّمها كلها مقروءة/ }).click() });
  expect(bulk.participant_id).toBe('p1');
});

test('ملف المشارك: حذف ملاحظة الخبير بلوح تأكيد «احذف الملاحظة»', async ({ page }) => {
  const s = server({ observations: [{ id: 'o1', kind: 'note', title: '', body: 'يحتاج دعمًا في هيكلة المشروع.', source: 'advisor', visible: false, mine: true, created_at: '2026-11-02T10:00:00Z' }] });
  await page.route(/functions\/v1\/leaders-api/, s.route);
  await page.addInitScript((t) => localStorage.setItem('mi_leaders_expert_session', t), XP_TOKEN);
  await page.goto(PORTAL);
  await page.getByTestId('xs-tab-people').click();
  await openFileBtn(page, 'سارة الأحمد').click();
  const notes = page.getByRole('region', { name: 'ملاحظات الملف' });
  await expect(notes).toContainText('يحتاج دعمًا في هيكلة المشروع.');
  const rm = await confirmSheet(page, { calls: s.calls, action: 'xp.observation-remove', verb: 'احذف الملاحظة', text: 'تُحذف الملاحظة من ملفه',
    open: () => notes.getByRole('button', { name: 'احذف', exact: true }).click() });
  expect(rm.id).toBe('o1');
});

test('إجابة حُسمت في ملف المشارك تخرج من طلبات الأقران ومن عددها عند الرجوع', async ({ page }) => {
  const s = server({ bundle: true });
  await page.route(/functions\/v1\/leaders-api/, s.route);
  await page.addInitScript((t) => localStorage.setItem('mi_leaders_expert_session', t), XP_TOKEN);
  await page.goto(PORTAL);
  const queue = page.locator('section[aria-labelledby="xp-peer"]');
  await expect(queue.getByRole('button', { name: 'أكّد' })).toHaveCount(2);
  await expect(page.getByTestId('xp-inbox-total')).toHaveText('2');
  await page.getByTestId('xs-tab-people').click();
  await openFileBtn(page, 'سارة الأحمد').click();
  const peer = page.getByRole('region', { name: 'طلبات التوجيه' });
  for (const n of [1, 0]) {
    await peer.locator('.xf-answer').getByRole('button', { name: 'أكّد' }).first().click();
    await expect(peer.getByRole('button', { name: 'أكّد' })).toHaveCount(n);
  }
  await page.goBack();
  await page.getByTestId('xs-tab-mine').click();
  await expect(queue).toBeVisible();
  await expect(queue.getByRole('button', { name: 'أكّد' })).toHaveCount(0);
  await expect(page.getByTestId('xp-peer-pending')).toHaveCount(0);
  await expect(page.getByTestId('xp-inbox-total')).toHaveText('0');
});

// ما في اللوح الداكن أعلى الملف يُقرأ في الوضعين: روابطه وأزراره الهادئة لا ترث لون الصفحة الفاتحة
const contrast = (loc) => loc.evaluate((el) => {
  const cx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgb = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const m = cx.getImageData(0, 0, 1, 1).data; return { v: [...m.slice(0, 3)], a: m[3] / 255 }; };
  const lum = (v) => { const [r, g, b] = v.map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  // اللوح خلفيته تدرّج لا لون، فأفتح ألوانه هو أسوأ خلفية للنص الفاتح
  const layers = [];
  for (let n = el; n; n = n.parentElement) {
    const s = getComputedStyle(n), c = rgb(s.backgroundColor);
    if (c.a > 0) layers.push(c);
    const grad = s.backgroundImage.match(/(?:color\([^)]*\)|oklab\([^)]*\)|rgba?\([^)]*\))/g);
    if (grad) { layers.push(grad.map(rgb).filter((x) => x.a === 1).sort((x, y) => lum(y.v) - lum(x.v))[0]); break; }
    if (c.a === 1) break;
  }
  const bg = layers.reverse().reduce((b, c) => b.map((x, i) => x * (1 - c.a) + c.v[i] * c.a), [255, 255, 255]);
  const [a, b] = [lum(rgb(getComputedStyle(el).color).v), lum(bg)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
});
for (const theme of ['light', 'dark']) {
  test(`لوح الملف: روابط الوثيقة وأزرارها مقروءة (${theme})`, async ({ page }) => {
    const s = server({ capstone: { status: 'submitted', revisions: 1 } });
    await page.route(/functions\/v1\/leaders-api/, s.route);
    await page.addInitScript(([t, d]) => { localStorage.setItem('mi_leaders_expert_session', t); localStorage.setItem('mi_leaders_xp_theme', d); }, [XP_TOKEN, theme]);
    await page.goto(`${PORTAL}/p/p1`);
    const top = page.locator('.page.xf > .card').first();
    await expect(top.getByRole('button', { name: /اقرأ الوثيقة/ })).toBeVisible();
    for (const l of [top.getByRole('button', { name: /اقرأ الوثيقة/ }), top.getByRole('button', { name: 'راجعها' })]) expect(await contrast(l)).toBeGreaterThan(4.5);
    await top.getByRole('button', { name: 'راجعها' }).click();
    await expect(top.getByRole('button', { name: 'إلغاء' })).toBeVisible();
    // كل نص ظاهر في اللوح، قبل اختيار القرار وبعد كل خيار
    const read = async (at) => {
      const low = [];
      for (const l of await top.locator('*:visible').all()) {
        if (!(await l.evaluate((e) => !e.disabled && !e.closest(':disabled') && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())))) continue;
        const c = await contrast(l);
        if (c < 4.5) low.push(`${at}: ${(await l.textContent()).trim().slice(0, 40)} ${c.toFixed(2)}`);
      }
      return low;
    };
    const low = await read('المراجعة');
    for (const k of ['قيّمها واعتمدها', 'أعدها للتحسين']) { await top.locator('.dz-choice', { hasText: k }).click(); await expect(top.locator('.dz-choice.on')).toContainText(k); low.push(...await read(k)); }
    expect(low).toEqual([]);
  });
}

test('«المطلوب منك الآن» يُضغط فيصل إلى موضعه: التسليم والمعيار والختامي وإجابات الزملاء', async ({ page }) => {
  const s = server({ capstone: { status: 'submitted', submitted_at: '2026-11-02T10:00:00Z', revisions: 0 } });
  await page.route(/functions\/v1\/leaders-api/, s.route);
  await page.addInitScript((t) => localStorage.setItem('mi_leaders_expert_session', t), XP_TOKEN);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${PORTAL}/p/p1`);
  const need = (k) => page.locator(`[data-need="${k}"]`);
  await expect(need('submissions')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('needs.png') });
  for (const b of await page.locator('.xf-need').all()) expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(44);
  // بند بلا موضع في الملف (معلم متأخر، دين على المشارك) يبقى نصًا لا رابطًا ميتًا
  await expect(page.locator('.xf-needs li').filter({ hasText: 'معلم متأخر' }).getByRole('button')).toHaveCount(0);
  await need('submissions').click();
  await expect(page.locator('.xf-model-head').first()).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('.xf-model-head').first()).toBeInViewport();
  await need('rubric').click();
  await expect(page.locator('.xf-rubric')).toBeInViewport();
  // اسم المَعلم وأول حقوله تحت الشريط العلوي لا خلفه
  const under = (l) => l.evaluate((el) => el.getBoundingClientRect().top - document.querySelector('.topbar').getBoundingClientRect().bottom);
  await expect.poll(() => under(page.locator('.ms-list > li').filter({ has: page.locator('.xf-rubric') }).locator('b').first())).toBeGreaterThanOrEqual(0);
  await expect(page.locator('.xf-rubric select').first()).toBeFocused();
  await need('final').click();
  await expect(page.getByRole('region', { name: 'التقييم الختامي' })).toBeInViewport();
  await need('peer').click();
  await expect(page.getByRole('region', { name: 'طلبات التوجيه' })).toBeInViewport();
});

test('الملف على الهاتف: سطر لكل قسم بقيمته، والمطلوب يفتح قسمه، وتدوير الجهاز لا يضيع ما كُتب', async ({ page }) => {
  const s = server();
  await page.route(/functions\/v1\/leaders-api/, s.route);
  await page.addInitScript((t) => localStorage.setItem('mi_leaders_expert_session', t), XP_TOKEN);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${PORTAL}/p/p1`);
  const row = (id) => page.locator(`details.xi-row[data-row="${id}"]`);
  await expect(row('final')).toBeVisible();
  await expect(page.locator('.page.xf details.xi-row[open]')).toHaveCount(0);
  await expect(page.getByTestId('xf-at')).toHaveText(/^في التوجيه على رأس العمل/);
  await expect(row('who').locator('summary small')).toHaveText('القيادة من خلال الآخرين');
  await expect(row('final').locator('summary small')).toContainText('78');
  await expect(row('peer').locator('summary small')).toContainText('إجابتان');
  // التواصل فوق الأقسام، وعنوان القسم لا يتكرر تحت سطره
  const y = async (l) => (await l.boundingBox()).y;
  expect(await y(page.locator('.xf-acts').getByRole('button').first())).toBeLessThan(await y(row('who')));
  await openRow(page, 'notes');
  await expect(page.getByRole('heading', { name: 'ملاحظات الملف' })).toHaveCount(1);
  await page.getByLabel('نص الملاحظة').fill('يحتاج مثالًا على التفويض');
  await page.locator('[data-need="peer"]').click();
  await expect(row('peer')).toHaveAttribute('open', '');
  await expect(row('final')).not.toHaveAttribute('open', '');
  await page.setViewportSize({ width: 1200, height: 900 });
  await expect(page.getByLabel('نص الملاحظة')).toHaveValue('يحتاج مثالًا على التفويض');
  await expect(row('final').locator('summary').first()).toBeHidden();
  await expect(page.getByRole('region', { name: 'التقييم الختامي' })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByLabel('نص الملاحظة')).toHaveValue('يحتاج مثالًا على التفويض');
  await expect(row('final')).not.toHaveAttribute('open', '');
  expect(await readable(page)).toEqual({ hscroll: false, tiny: [] });
});

// ردّ الملف نفسه بما يخص الاختبار: patch على نتيجة الخادم المحاكى
async function openFileWith(page, s, patch, extra = null) {
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    const own = extra?.(b);
    if (own) return route.fulfill({ json: await own });
    if (b.action !== 'xp.participant') return s.route(route);
    let body;
    await s.route({ request: () => route.request(), fulfill: ({ json }) => { body = json; } });
    return route.fulfill({ json: { ...body, ...patch() } });
  });
  await page.addInitScript((t) => localStorage.setItem('mi_leaders_expert_session', t), XP_TOKEN);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${PORTAL}/p/p1`);
}
const NEED_CARD = { key: 'card', n: 1, gate: true, text: 'بطاقة المبادرة بانتظار اعتمادك' };
const NEED_SUBS = { key: 'submissions', n: 1, text: '1 تسليم بانتظار تقييمك' };
// البطاقة أولًا: الخادم لا يعد بترتيب
const TWO = [{ id: 'sub-card', status: 'submitted', title: 'بطاقة المبادرة', gate: true }, { id: 'sub-old', status: 'submitted', title: 'اتفاق التعلم', gate: false }];

test('«المطلوب منك الآن»: البطاقة تفتح صفحة قرارها، والتسليم يفتح التسليم لا البطاقة، والوثيقة نموذج مراجعتها', async ({ page }) => {
  await openFileWith(page, server({ capstone: { status: 'submitted', submitted_at: '2026-11-02T10:00:00Z', revisions: 0 } }),
    () => ({ needs: [{ key: 'capstone', n: 1, gate: true, text: 'وثيقة المبادرة بانتظار مراجعتك' }, NEED_CARD, NEED_SUBS], models: TWO }));
  await page.locator('[data-need="submissions"]').click();
  await expect(page.locator('.xf-model-head').filter({ hasText: 'اتفاق التعلم' })).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('.xf-model-head').filter({ hasText: 'بطاقة المبادرة' })).toHaveAttribute('aria-expanded', 'false');
  await page.locator('[data-need="capstone"]').click();
  await expect(page.locator('[data-need-at="capstone"]').getByRole('button', { name: 'راجعها' })).toHaveCount(0);
  await expect(page.locator('[data-need-at="capstone"]')).toBeInViewport();
  await page.locator('[data-need="card"]').click();
  await expect(page).toHaveURL(/\/x\/g\/sub-card/);
  await page.goBack();
  await expect(page.locator('[data-need="card"]')).toBeVisible();
});

test('«المطلوب منك الآن» لغير مستشاره: البطاقة تُفتح للقراءة في الملف، وما حُجبت تسليماته يبقى نصًا', async ({ page }) => {
  let models = TWO;
  await openFileWith(page, server(), () => ({ scope: 'assigned', needs: [NEED_CARD, NEED_SUBS], models }));
  await page.locator('[data-need="card"]').click();
  await expect(page.locator('.xf-model-head').filter({ hasText: 'بطاقة المبادرة' })).toHaveAttribute('aria-expanded', 'true');
  await expect(page).toHaveURL(/\/p\/p1/);
  models = [];
  await page.reload();
  await expect(page.locator('.xf-needs')).toContainText('1 تسليم بانتظار تقييمك');
  await expect(page.locator('.xf-need')).toHaveCount(0);
});

test('«المطلوب منك الآن»: تحديث الوثيقة يُنتظر قسمه إن تأخر، ويخرج بنده بعد القرار', async ({ page }) => {
  let open = true, release;
  const late = new Promise((r) => { release = r; });
  await openFileWith(page, server({ capstone: { status: 'approved' } }),
    () => ({ needs: open ? [{ key: 'core_update', n: 1, gate: true, text: 'تحديث وثيقة معتمدة بانتظار قرارك في ملفه' }] : [] }),
    (b) => (b.action === 'xp.capstone-doc' ? late.then(() => ({ success: true, doc: null, changes: null, rubric: [], core_update: { reason: 'تغيّر المورد', chapters: [] } }))
      : b.action === 'xp.capstone-update' ? ((open = false), { success: true }) : null));
  await page.locator('[data-need="core_update"]').click();
  await expect(page.getByTestId('core-update-review')).toHaveCount(0);
  release();
  await expect(page.getByTestId('core-update-review')).toBeInViewport();
  await page.getByRole('button', { name: 'اعتمد التحديث' }).click();
  await expect(page.getByText('اعتُمد التحديث')).toBeVisible();
  await expect(page.locator('[data-need="core_update"]')).toHaveCount(0);
});
