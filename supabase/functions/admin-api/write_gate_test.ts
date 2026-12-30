// حارس الكتابات الحساسة (write_gate.ts): كتابات المنظومة لا تمر بجلسة رمز البريد ولا بجلسة قديمة، والقراءة كما هي،
// وindex.ts يطبّق الحارس على كل إجراء eco-* يكتب قبل أي فرع منها (عيب التدقيق 2).
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { ECO_WRITE_ACTIONS, ecoWriteBlock, FRESH_MS, NEED_SECOND, sensitiveWriteBlock, STALE } from './write_gate.ts';

const NOW = 1_800_000_000_000;
const ECO_READ_ACTIONS = ['eco-overview', 'eco-apps', 'eco-upgrades', 'eco-grants', 'eco-tool'];

Deno.test('كتابة المنظومة بجلسة رمز البريد تُرفض بطلب العامل الثاني', () => {
  for (const a of ECO_WRITE_ACTIONS) {
    const r = ecoWriteBlock(a, { method: 'email', authAt: NOW - 1000 }, NOW);
    assertEquals(r?.code, 'reauth_second_factor', a);
    assertEquals(r?.success, false);
  }
  // جلسة قديمة بلا طريقة مسجلة عامل واحد كذلك
  assertEquals(ecoWriteBlock('eco-grant-set', { method: '', authAt: NOW }, NOW)?.code, 'reauth_second_factor');
});

Deno.test('كتابة المنظومة بعامل ثانٍ ودخول قديم تُرفض بطلب دخول حديث', () => {
  for (const method of ['passkey', 'totp']) {
    const r = ecoWriteBlock('eco-app-set', { method, authAt: NOW - FRESH_MS - 1 }, NOW);
    assertEquals(r, STALE, method);
  }
});

Deno.test('كتابة المنظومة بعامل ثانٍ ودخول حديث تمر', () => {
  for (const a of ECO_WRITE_ACTIONS) {
    for (const method of ['passkey', 'totp']) assertEquals(ecoWriteBlock(a, { method, authAt: NOW - FRESH_MS + 1000 }, NOW), null, `${a} ${method}`);
  }
});

Deno.test('قراءة المنظومة لا يمسها الحارس ولو بجلسة رمز بريد قديمة', () => {
  for (const a of ECO_READ_ACTIONS) assertEquals(ecoWriteBlock(a, { method: 'email', authAt: 0 }, NOW), null, a);
});

Deno.test('الحارس العام: العامل الثاني قبل الحداثة، ورسالته الافتراضية للخروج والدخول', () => {
  assertEquals(sensitiveWriteBlock({ method: 'email', authAt: 0 }, NOW), NEED_SECOND);
  assertEquals(sensitiveWriteBlock({ method: 'totp', authAt: 0 }, NOW), STALE);
  assertEquals(sensitiveWriteBlock({ method: 'passkey', authAt: NOW }, NOW), null);
});

Deno.test('index.ts: كل إجراء eco-* إما قراءة معروفة أو تحت الحارس، والحارس قبل أول فرع منها', async () => {
  const src = await Deno.readTextFile(new URL('./index.ts', import.meta.url));
  const actions = [...new Set([...src.matchAll(/action === "(eco-[a-z-]+)"/g)].map((m) => m[1]))];
  assert(actions.length >= ECO_READ_ACTIONS.length + ECO_WRITE_ACTIONS.length, 'لم تُعثر على إجراءات المنظومة في index.ts');
  for (const a of actions) assert(ECO_READ_ACTIONS.includes(a) || ECO_WRITE_ACTIONS.includes(a), `${a}: إجراء منظومة جديد لم يُصنَّف قراءة أو كتابة في write_gate.ts`);
  for (const a of ECO_WRITE_ACTIONS) assert(actions.includes(a), `${a} في القائمة وليس في index.ts`);
  const gate = src.indexOf('ecoWriteBlock(action, session');
  assert(gate > 0, 'index.ts لا يستدعي ecoWriteBlock');
  assert(gate < src.indexOf('action === "eco-'), 'الحارس بعد أول فرع للمنظومة');
  // الحارس بعد التحقق من الجلسة، فلا يُحكم على جلسة غير موجودة
  assert(gate > src.indexOf('const session = await getAdminSession('), 'الحارس قبل قراءة الجلسة');
});

Deno.test('شاشات المنظومة في جلسة الاطلاع بلا بريد: كل قراءة منها تمر بالحجب وتعلَّم', async () => {
  const src = await Deno.readTextFile(new URL('./index.ts', import.meta.url));
  for (const field of ['people: noContact(data?.people || []), sspdf', 'requests: noContact(', 'grants: noContact(', 'people: noContact(data?.people || []), projects: noContact(']) {
    const line = src.split('\n').find((l) => l.includes(field)) || '';
    assertEquals(line.includes('...readMark'), true, field);
  }
});
