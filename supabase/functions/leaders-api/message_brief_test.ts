// حارس مقتطف مركز الرسائل: كل قالب في معرض البريد (MAIL_GALLERY) يعطي مضمونه وحده، بلا ترويسة ولا توقيع ولا حقوق
// ولا mailto ولا رابط خام ولا سطر إيقاف البريد، وهو ما يكتبه notifyParticipant وnotifyStaff في المركز
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { messageBrief, mailShell, mailButton, mailText } from '../_shared/mail.ts';
import { MESSAGES_TEXT, STAFF_MESSAGES_TEXT } from './labels.js';
const { MAIL_GALLERY } = await import('./core.ts');
const { JOURNEY_GALLERY } = await import('./mail-journey.ts');

const BAD: [string, RegExp][] = [
  ['brand', /^◆?\s*Milestone\s+Impact\s*$/im], ['©', /©/], ['mailto', /mailto/i], ['url', /https?:\/\//i], ['rights', /جميع الحقوق محفوظة/],
  ['ignore', /إن لم تطلب هذه الرسالة/], ['sign', /من النية/], ['unsub', new RegExp(`${MESSAGES_TEXT.mailFooter}|${STAFF_MESSAGES_TEXT.coordinator.mailFooter}`)],
];

for (const g of [...MAIL_GALLERY, ...(JOURNEY_GALLERY as any[])]) {
  Deno.test(`مقتطف المركز نظيف: ${g.key}`, async () => {
    const html = await g.html();
    const { excerpt: full, href } = messageBrief(html, g.subject);
    // السطر الأخير «التسمية: الرابط» فعل الرسالة الرئيسي مقصود؛ ما قبله مضمون نظيف
    const lines = full.split('\n');
    if (href) assertEquals(lines.at(-1)!.endsWith(`: ${href}`), true, `${g.key}: الفعل سطرًا أخيرًا`);
    const excerpt = (href ? lines.slice(0, -1) : lines).join('\n');
    for (const [k, r] of BAD) assert(!r.test(excerpt), `${g.key}: ${k} في المقتطف:\n${excerpt}`);
    assert(!/^أهلًا[^\n]{0,40}$/m.test(excerpt), `${g.key}: التحية وحدها سطرًا:\n${excerpt}`);
  });
}

Deno.test('الرابط الرئيسي يعود منفصلًا والتحية تسقط', () => {
  const html = mailShell('عنوان', `${mailText('أهلًا سارة،')}${mailText('اعتُمد بندك.')}${mailButton('https://leaders.test/x', 'افتح')}`);
  const r = messageBrief(html, 'عنوان');
  assertEquals(r.excerpt, 'اعتُمد بندك.\nافتح: https://leaders.test/x');
  assertEquals(r.href, 'https://leaders.test/x');
});

Deno.test('إشعار مشارك جديد بزر: المقتطف المخزن يعطي زر الفعل في المركز', async () => {
  const { cleanMessage } = await import('../_shared/message-brief.js');
  const html = mailShell('تذكير بالموعد', `${mailText('أهلًا سارة،')}${mailText('بقي يومان على موعد التسليم.')}${mailButton('https://leaders.test/journey', 'افتح رحلتك')}`);
  const { excerpt } = messageBrief(html, 'تذكير بالموعد');
  const r = cleanMessage(excerpt, { title: 'تذكير بالموعد' });
  assertEquals(r.body, 'بقي يومان على موعد التسليم.');
  assertEquals(r.action, { label: 'افتح رحلتك', href: 'https://leaders.test/journey' });
  const long = messageBrief(mailShell('ع', `${mailText('ن '.repeat(500))}${mailButton('https://leaders.test/y', 'افتح')}`), 'ع', 'أعاد التسليم');
  assert(long.excerpt.startsWith('أعاد التسليم'));
  assert(long.excerpt.endsWith('افتح: https://leaders.test/y'), 'القص لا يبتر الرابط');
});
