import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { REPLY_MAX, replyFail, replyHtml, replyText, replyTo } from './contact_reply.ts';

Deno.test('الرد: النص يُهرَّب، وفقراته وأسطره باقية', () => {
  const html = replyHtml('<b>ريم</b>', 'أهلًا <script>x</script>\nسطر ثانٍ\n\nفقرة ثانية & ختام');
  assert(!html.includes('<script>x'));
  assert(!html.includes('<b>ريم'));
  assert(html.includes('&lt;script&gt;'));
  assert(html.includes('<br>'));
  assert(html.includes('&amp; ختام'));
});
Deno.test('الرد: الفارغ والطويل يُرفضان ولا يُقصّان', () => {
  assertEquals(replyText('  \n '), null);
  assertEquals(replyText('x'.repeat(REPLY_MAX + 1)), null);
  assertEquals(replyText(' شكرًا\r\n\n\n\nلك '), 'شكرًا\n\nلك');
});
Deno.test('الرد: لا مستقبِل ثانٍ في العنوان، والسبب مفهوم', () => {
  assertEquals(replyTo('a@x.com, b@y.com'), null);
  assertEquals(replyTo('a@x.com\nBcc: b@y.com'), null);
  assertEquals(replyTo(' a@x.com '), 'a@x.com');
  assert(replyFail('mail_cap').includes('حده'));
  assert(replyFail().includes('حاول'));
});
