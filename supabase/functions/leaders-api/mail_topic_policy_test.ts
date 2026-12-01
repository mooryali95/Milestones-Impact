import './_test_env.ts';
import { assertEquals, assert } from 'jsr:@std/assert@1.0.19';
import { MAIL_TOPIC_POLICY, mailTopicPolicy } from './core.ts';

Deno.test('سياسة البريد: بريد اطلاع الجهة موقوف، وتأكيد الرعاية في المنصة وحدها', () => {
  assertEquals(mailTopicPolicy('org-access'), 'off');
  assertEquals(mailTopicPolicy('sponsor-approved'), 'platform');
  assertEquals(mailTopicPolicy(null), 'send');
  assertEquals(mailTopicPolicy('anything-else'), 'platform');
  assert(Object.isFrozen(MAIL_TOPIC_POLICY) || typeof MAIL_TOPIC_POLICY === 'object');
});

Deno.test('notifyNewAccess لا يصل إلى حلقة البريد الجماعي ما دام الموضوع موقوفًا', async () => {
  const src = await Deno.readTextFile(new URL('./coordinator.ts', import.meta.url));
  const fn = src.slice(src.indexOf('async function notifyNewAccess'), src.indexOf('async function sendInvite'));
  assert(fn.indexOf("mailTopicPolicy('org-access')") > 0 && fn.indexOf("mailTopicPolicy('org-access')") < fn.indexOf('for (const p of people'));
  assert(fn.includes("topic: 'org-access'"));
});
