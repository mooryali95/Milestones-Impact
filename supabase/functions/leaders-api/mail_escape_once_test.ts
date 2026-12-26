// الترميز مرة واحدة (عطل الإنتاج 2026-12-04): «أهلًا <bdi>عمر</bdi>» ظهرت نصًا في بريد الخبير ومعاينة صندوق الوارد،
// وكل اسم وقائمة فصول في الملخص اليومي، لأن ناتج bdi() (HTML) مُرّر إلى عنوان نصي أو خلية mailRows فرُمّز ثانية.
// كل قالب يُرسم هنا باسم عربي فيه <b>& ويُفحص: لا وسم bdi مرمّز في HTML، ولا HTML في العنوان والمعاينة والنص،
// ونص المستخدم مرمّز مرة واحدة بالضبط (لا خام ولا مضاعف)
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
const core = await import('./core.ts');
const cap = await import('./capstone.ts');
const { secondRequestMail } = await import('./capstone-second.ts');
const { verifyMail } = await import('./tracking.ts');
const { confirmMail } = await import('./agreement-confirm.ts');
const { modelDigestMail, fallbackDigestMail, gateMail, gateMailSubject, modelDigestLine } = await import('./model-digest.ts');
const { MODEL_DIGEST_SUBJECT } = await import('./model-review.js');
const { mailHello, mailShell, mailRows, plainText } = await import('../_shared/mail.ts');

const N = 'عمر <b>&';
const N1 = 'عمر &lt;b&gt;&amp;';
const LINK = 'https://leaders.test/x';

const preheaderOf = (h: string) => h.match(/<div style="display:none[^"]*">([\s\S]*?)&#8203;/)?.[1] ?? '';
const titleOf = (h: string) => h.match(/<title>([\s\S]*?)<\/title>/)![1];

// كل بريد: لا وسم مرمّز مرتين، ولا رمز مضاعف، والمعاينة والعنوان والنص بلا وسوم
function clean(key: string, html: string, subject = '') {
  assert(!/&lt;\/?bdi/i.test(html), `${key}: <bdi> مرمّز يظهر نصًا`);
  assert(!/&amp;(lt|gt|amp|quot|#39);/.test(html), `${key}: رمز مضاعف`);
  assert(!/<[a-z/]|&lt;\/?bdi|&amp;(lt|gt|amp|quot|#39);/i.test(preheaderOf(html)), `${key}: HTML في سطر المعاينة`);
  assert(!/<\/?bdi|&lt;bdi/i.test(titleOf(html)), `${key}: HTML في الوسم title`);
  const text = plainText(html);
  assert(!/<\/?bdi|&lt;|&gt;|&amp;/i.test(text), `${key}: وسم أو رمز في النص البديل`);
  if (subject) assert(!/<\/?bdi|&lt;|&amp;/i.test(subject), `${key}: HTML في العنوان`);
  return text;
}
// القالب يحمل الاسم: مرمّزًا مرة واحدة في HTML، وخامًا كما كُتب في النص البديل، ولا يظهر خامًا في HTML
function once(key: string, html: string, subject = '') {
  const text = clean(key, html, subject);
  assert(html.includes(N1), `${key}: الاسم غير مرمّز مرة واحدة`);
  assert(!html.includes(N), `${key}: الاسم خام في HTML`);
  assert(text.includes(N), `${key}: الاسم لا يظهر كما هو في النص البديل`);
}

Deno.test('معرض البريد: كل قالب بلا وسم مرمّز مرتين ولا HTML في العنوان والمعاينة والنص', () => {
  assert(core.MAIL_GALLERY.length > 40);
  for (const m of core.MAIL_GALLERY) clean(m.key, m.html(), m.subject);
});

Deno.test('قوالب الرحلة والجلسات والحساب: الاسم المعادي مرمّز مرة واحدة', () => {
  const cases: [string, string][] = [
    ['signin', core.signInMail(N, '153262', LINK, false)],
    ['approved', core.approvedMail(N)],
    ['level-confirmed', core.levelConfirmedMail(N).html],
    ['review-light', core.reviewMail('سارة', N, true, N, { who: N })],
    ['review-light-ok', core.reviewMail('سارة', 'خطة', false, null, { who: N })],
    ['review', core.reviewMail(N, N, true, N)],
    ['stage-move', core.stageMoveMail(N, N)],
    ['service-unlock', core.serviceUnlockMail(N, N)],
    ['nudge', core.nudgeMail(N, `خطوتك في ${N}`, `نص ${N}`, N)],
    ['observation', core.observationMail(N, `تنبيه ${N}`, `ملاحظة ${N}`)],
    ['retake', core.retakeMail(N, `أعد ${N}`)],
    ['final', core.finalDecisionMail(N, 'extend', N)],
    ['pay-reminder', core.payReminderMail(N, 3)],
    ['pay-abandon', core.paymentAbandonMail(N, N)],
    ['pay-owner', core.paymentOwnerMail('دفعة جديدة', [['المشارك', N]])],
    ['certificate', core.certificateMail(N, LINK)],
    ['rater', core.raterMail(N, N, LINK, 'post')],
    ['f360', core.raterMail(N, N, LINK, 'f360', { promise: 'وعد', closes: 'الأحد' })],
    ['f360-list', core.feedbackMail('list', N, N, { url: LINK })],
    ['session-reminder', core.sessionReminderMail(N, 'الأحد', N, LINK)],
    ['erase-request', core.eraseRequestMail(N, 30)],
    ['erase-owner', core.eraseOwnerMail('erase_request', { name: N, days_left: 3, due_at: '2026-12-10T09:00:00Z', request: 'r1', reason: N })],
    ['new-device', core.newDeviceMail(N, N, 'الأحد')],
    ['coord-invite', core.coordinatorInviteMail(N, N, {})],
    ['coord-weekly', core.coordinatorWeeklyMail(N, N, { total: 1 }, [{ participant: N, relation_ar: 'زميل' }])],
    ['org-access', core.orgAccessMail(N, N, [N])],
    ['ops-alert', core.alertMail(N, { who: N })],
  ];
  for (const [k, h] of cases) once(k, h);
});

Deno.test('بريد الوثيقة والخبراء: التحية في العنوان معزولة مرة واحدة، وبلا اسم «أهلًا» وحدها', () => {
  const h1 = (h: string) => h.match(/<h1 [^>]*>([\s\S]*?)<\/h1>/)![1];
  const cases: [string, string][] = [
    ['submit-reviewer', cap.submitReviewerMail(N, N, N, false, LINK)],
    ['submit-confirm', cap.submitConfirmMail(N, N, false)],
    ['appeal', cap.appealDecisionMail(N, true, N)],
    ['core-decision', cap.coreDecisionMail(N, true, N)],
    ['core-request', cap.coreRequestMailBody(N, N, LINK)],
    ['closing-open', cap.closingOpenMail(N, [N, 'سجل المنافع'])],
    ['end-pending', cap.endPendingMail(N, N, LINK)],
    ['sponsor', cap.sponsorMail(N, N, N, LINK)],
    ['sponsor-reminder', cap.sponsorReminderMail(N, N, N, LINK, 'الأحد')],
    ['second', secondRequestMail(N, LINK, N)],
    ['verify', verifyMail(N, N, N, N, LINK)],
    ['agreement', confirmMail(N, N, { behaviors: N, manager: N, review: N }, LINK)],
  ];
  for (const [k, h] of cases) once(k, h);
  // لقطة الإنتاج: «وثيقة مبادرة بانتظار مراجعتك» للخبير عمر
  assertEquals(h1(cap.submitReviewerMail('عمر', 'سارة', null, false, LINK)), 'أهلًا <bdi>عمر</bdi>');
  assertEquals(titleOf(cap.submitReviewerMail('عمر', 'سارة', null, false, LINK)), 'أهلًا عمر');
  assertEquals(h1(cap.submitReviewerMail(null, 'سارة', null, false, LINK)), 'أهلًا فريق البرنامج');
  assertEquals(h1(cap.submitConfirmMail(null, null, false)), 'أهلًا');
  assertEquals(h1(secondRequestMail('', LINK, null)), 'أهلًا');
  assertEquals(h1(core.reviewMail('سارة', 'خطة', true, null, { who: 'Dr. Mona' })), '<bdi>Dr. Mona</bdi> يقترح تعديلًا على عملك');
});

Deno.test('الملخص اليومي للمراجع: الأسماء والفصول في الجدول مرمّزة ومعزولة مرة واحدة', () => {
  const g = { key: 'e1', kind: 'advisor', reviewer: { id: 'e1', full_name: 'عمر' }, total: 3, ids: ['a', 'b', 'c'],
    participants: [{ id: 'p1', name: N, count: 2, titles: ['الموارد والتكلفة', N] }, { id: 'p2', name: 'عبد الله فؤاد', count: 1, titles: [] }] } as any;
  const h = modelDigestMail(g);
  once('model-digest', h);
  assert(h.includes(`>${N1}</td>`));
  assert(h.includes(`<bdi>الموارد والتكلفة، ${N1}</bdi>`));
  assert(h.includes('<bdi>1</bdi>'));
  assert(plainText(h).includes(`${N}: الموارد والتكلفة، ${N}`));
  clean('fallback-digest', fallbackDigestMail(N, 3, 2, 1));
});

const eyebrow = (h: string) => h.match(/text-transform:uppercase[^>]*>([^<]*)</)![1];
Deno.test('بريد المراجع: عائلة الخبير لا رحلة المشارك، والعدد بتمييزه العربي ومتسق مع العنوان', () => {
  const g = (total: number, people: number, kind = 'advisor') => ({ key: 'e1', kind, reviewer: kind === 'team' ? null : { id: 'e1', full_name: 'عمر' }, total, ids: [],
    participants: Array.from({ length: people }, (_, i) => ({ id: `p${i}`, name: `م${i}`, count: 1, titles: [] })) }) as any;
  assertEquals(eyebrow(modelDigestMail(g(24, 4))), 'EXPERT NETWORK');
  assertEquals(eyebrow(modelDigestMail(g(3, 1, 'team'))), 'ADMIN REPORT');
  assertEquals(eyebrow(fallbackDigestMail('عمر', 3, 2, 0)), 'EXPERT NETWORK');
  assertEquals(modelDigestLine(24, 4), 'سُلّم أو تغيّر منذ أمس 24 نموذجًا من 4 مشاركين');
  assertEquals(modelDigestLine(1, 1), 'سُلّم أو تغيّر منذ أمس نموذج واحد من مشارك واحد');
  assertEquals(modelDigestLine(2, 2), 'سُلّم أو تغيّر منذ أمس نموذجان من مشاركَين');
  assertEquals(modelDigestLine(5, 12), 'سُلّم أو تغيّر منذ أمس 5 نماذج من 12 مشاركًا');
  // العنوان والمتن يقولان المدة نفسها
  assert(MODEL_DIGEST_SUBJECT.includes('منذ أمس') && plainText(modelDigestMail(g(24, 4))).includes('منذ أمس'));
  assert(!plainText(modelDigestMail(g(24, 4))).includes('ملخصك السابق'));
});

Deno.test('بريد بطاقة المبادرة: العنوان باسم المشارك لا اسم النموذج، والعائلة CAPSTONE للمستشار', () => {
  assertEquals(gateMailSubject('سارة الأحمد'), 'بطاقة مبادرة بانتظار اعتمادك: سارة الأحمد');
  assertEquals(gateMailSubject(''), 'بطاقة مبادرة بانتظار اعتمادك');
  assert(!gateMailSubject('سارة').includes('بطاقة المبادرة'));
  const adv = gateMail({ full_name: N }, 'بطاقة المبادرة', { id: 'e1', full_name: 'عمر' });
  once('gate', adv, gateMailSubject(N));
  assertEquals(eyebrow(adv), 'CAPSTONE');
  assertEquals(eyebrow(gateMail({ full_name: 'سارة' }, 'بطاقة المبادرة', null)), 'ADMIN REPORT');
  assert(adv.includes('أهلًا <bdi>عمر</bdi>'));
});

Deno.test('mailHello وmailRows: القيمة الخام تُعزل وتُرمّز مرة، والعنوان النصي يُرمّز كما هو', () => {
  const h = mailShell(mailHello(N), mailRows([[N, N]]), { preheader: `${N} ينتظر` });
  assertEquals(h.match(/<h1 [^>]*>([\s\S]*?)<\/h1>/)![1], `أهلًا <bdi>${N1}</bdi>`);
  assertEquals(titleOf(h), `أهلًا ${N1}`);
  assertEquals(preheaderOf(h), `${N1} ينتظر`);
  assertEquals(mailHello(''), 'أهلًا');
  assertEquals(mailHello(null, 'أهلًا فريق البرنامج'), 'أهلًا فريق البرنامج');
});

// حارس المصدر: عنوان نصي (string) يُرمّز في mailShell، فلا يُبنى من bdi() أو esc()؛ وخلية mailRows تعزل قيمتها،
// وسطر المعاينة نص خام. يمسك الصيغ التي سببت العطل قبل أن تصل بريدًا
Deno.test('حارس المصدر: لا bdi() ولا esc() في عنوان نصي أو خلية جدول أو سطر معاينة', async () => {
  const root = new URL('..', import.meta.url);
  const bad: string[] = [];
  const rules: [RegExp, string][] = [
    [/(?:mailShell|[^\w.]shell)\((?:'\w+',\s*)?(?:[^,`]*\?\s*)?`[^`]*\$\{(?:bdi|esc)\(/, 'عنوان نصي من bdi/esc'],
    [/(?:mailShell|[^\w.]shell)\((?:'\w+',\s*)?esc\(/, 'عنوان نصي من esc'],
    [/mailRows\([^;]*?\[\s*(?:bdi|esc)\(|mailRows\([^;]*?,\s*(?:bdi|esc)\([^)]*\)\s*\]/, 'خلية جدول من bdi/esc'],
    [/preheader:\s*[^,}]*\b(?:bdi|esc)\(/, 'سطر معاينة من bdi/esc'],
  ];
  async function walk(dir: URL) {
    for await (const e of Deno.readDir(dir)) {
      const u = new URL(e.name + (e.isDirectory ? '/' : ''), dir);
      if (e.isDirectory) { if (e.name !== 'node_modules') await walk(u); continue; }
      if (!/\.(ts|js)$/.test(e.name) || /_test\.ts$/.test(e.name)) continue;
      const lines = (await Deno.readTextFile(u)).split('\n');
      lines.forEach((l, i) => { for (const [re, why] of rules) if (re.test(l)) bad.push(`${e.name}:${i + 1} ${why}`); });
    }
  }
  await walk(root);
  assertEquals(bad, []);
});
