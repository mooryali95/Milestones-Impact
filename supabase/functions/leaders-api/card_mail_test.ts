// بريد قرار بطاقة المبادرة (تصور البطاقة والوثيقة 2026-12-12، المرحلة 1): البطاقة مؤنثة وباسمها لا «نموذج»،
// والاعتماد يقول الخطوة التالية وزره يفتح «مبادرتي» (/?tab=capstone)، والفاعل بالدور (doerAr). غير البطاقة كما كان
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
const core = await import('./core.ts');
const { CARD_MAIL_AR } = await import('./labels.js');
const { plainText } = await import('../_shared/mail.ts');

const titleOf = (h: string) => h.match(/<title>([\s\S]*?)<\/title>/)![1];

Deno.test('اعتماد البطاقة: العنوان والمتن بالمؤنث، والخطوة التالية، وزر «افتح مبادرتي» إلى مبادرتي', () => {
  const html = core.reviewMail('سارة', 'بطاقة المبادرة', false, null, undefined, null, 'advisor', true);
  const text = plainText(html);
  assertEquals(titleOf(html), CARD_MAIL_AR.approvedSubject);
  assert(text.includes('راجع المستشار «بطاقة المبادرة» واعتمدها'), text);
  assert(text.includes(CARD_MAIL_AR.next), text);
  assert(html.includes(`${core.CONFIG.appUrl}/?tab=capstone`), 'الزر لا يفتح مبادرتي');
  assert(html.includes(CARD_MAIL_AR.button));
  assert(!/نموذج|واعتمده»?[ .،]|افتح رحلتي/.test(text), text);
});

Deno.test('اعتماد الإدارة نيابةً: الفاعل «فريق البرنامج»، والبطاقة المعادة بملاحظة مؤنثة بلا خطوة «ابدأ»', () => {
  assert(plainText(core.reviewMail('سارة', 'بطاقة المبادرة', false, null, undefined, null, 'admin', true)).includes('راجع فريق البرنامج «بطاقة المبادرة» واعتمدها'));
  const ret = core.reviewMail('سارة', 'بطاقة المبادرة', true, 'وضّح صاحب القرار', undefined, null, 'advisor', true);
  const t = plainText(ret);
  assertEquals(titleOf(ret), CARD_MAIL_AR.returnedSubject);
  assert(t.includes('وطلب تعديلها قبل اعتمادها') && t.includes('وضّح صاحب القرار'), t);
  assert(!t.includes(CARD_MAIL_AR.next), t);
});

// بريد الاعتماد يُرسل لأن فيه ملاحظة (topic model-returned حين feedback، admin.ts)، فالملاحظة في متنه لا تُسقط
Deno.test('اعتماد البطاقة بملاحظة: الملاحظة في المتن مع الخطوة التالية', () => {
  const t = plainText(core.reviewMail('سارة', 'بطاقة المبادرة', false, 'اختيار موفق، وحدّد المؤشر بدقة', undefined, null, 'advisor', true));
  assert(t.includes('اختيار موفق، وحدّد المؤشر بدقة') && t.includes(CARD_MAIL_AR.next), t);
});

Deno.test('غير البطاقة كما كان: «اعتُمد عملك» وزر رحلتي', () => {
  const html = core.reviewMail('سارة', 'خطة التطوير', false);
  assertEquals(titleOf(html), 'اعتُمد عملك');
  assert(plainText(html).includes('افتح رحلتي'));
});
