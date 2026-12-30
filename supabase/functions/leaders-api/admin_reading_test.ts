// جلسة الاطلاع في leaders-api (قرار المالك 2026-12-30): تقرأ ولا تكتب ولا تنزّل ولا يصلها تواصل حتى تأكيد الهوية
import './_test_env.ts';
import { assertEquals, assertThrows } from 'jsr:@std/assert@1.0.19';
import type { Admin } from './admin.ts';
import { sessionAccess } from '../_shared/admin-session.js';

const { canWrite, mayDownload, needsSecondFactor, requireConfirmed, requireWrite } = await import('./admin.ts');

const a = (over: Partial<Admin> = {}): Admin => ({ email: 'o@x.sa', role: 'super_admin', method: 'passkey', id: 'u1', ...over });
const reading = { method: 'read', reading: true };
const code = (fn: () => unknown) => { try { fn(); return null; } catch (e) { return (e as { code?: string }).code ?? null; } };

Deno.test('الاطلاع: الكتابة والتنزيل يردان mfa_required للمدير، والمراقب ممنوع من الكتابة ويؤكد للتنزيل', () => {
  for (const role of ['admin', 'super_admin'] as const) {
    assertEquals([canWrite(a({ role, ...reading })), needsSecondFactor(a({ role, ...reading }))], [false, true]);
    assertEquals(code(() => requireWrite(a({ role, ...reading }))), 'mfa_required');
    assertEquals(code(() => requireConfirmed(a({ role, ...reading }))), 'mfa_required');
  }
  assertEquals(code(() => requireWrite(a({ role: 'viewer', ...reading }))), 'forbidden');
  assertEquals(code(() => requireConfirmed(a({ role: 'viewer', ...reading }))), 'mfa_required');
});

Deno.test('التنزيل كالتعديل: جلسة رمز البريد لا تنزّل، والمؤكدة والمراقب بجلسته العادية ينزّلان', () => {
  assertEquals(code(() => requireConfirmed(a({ method: 'email' }))), 'mfa_required');
  for (const x of [a(), a({ role: 'admin', method: 'totp' }), a({ role: 'viewer', method: 'email' })]) requireConfirmed(x);
  assertThrows(() => requireConfirmed(a({ method: '' })), Error, 'أكّد هويتك');
});

Deno.test('كل إجراء تنزيل في الموزّع يمر بالحارس نفسه', async () => {
  const src = await Deno.readTextFile(new URL('./index.ts', import.meta.url));
  for (const act of ['admin.participants-export', 'admin.cohort-export', 'admin.capstones-export', 'admin.capstone-saved-doc', 'admin.doc-export', 'admin.docs-bundle', 'admin.progress-table']) {
    const line = src.split('\n').find((l) => l.trimStart().startsWith(`'${act}':`)) || '';
    assertEquals(/A\.confirmed\(|A\.requireConfirmed\(/.test(line), true, act);
  }
  // والرد في الاطلاع بلا تواصل ومعلَّم
  assertEquals(/contactForRole\(a\.reading \? 'viewer' : a\.role/.test(src), true);
});

Deno.test('الجلسة العادية لا يمسها شيء: طريقتها ولحظتها كما في meta', () => {
  assertEquals(sessionAccess({ method: 'email', auth_at: 5 }), { method: 'email', authAt: 5, remembered: false, reading: false });
});

Deno.test('وثيقة المبادرة تُقرأ في الاطلاع بلا تذكرة ملفها، ومفتاح المرور وحده وحال رابط التقويم بحكم الدور', async () => {
  assertEquals([mayDownload(a()), mayDownload(a(reading)), mayDownload(a({ method: 'email' })), mayDownload(a({ role: 'viewer', method: 'email' }))], [true, false, false, true]);
  const src = (f: string) => Deno.readTextFile(new URL(f, import.meta.url));
  assertEquals(/mayDownload\(a\)\) return null;\s+return docTicket\(`admin-/.test(await src('./capstone.ts')), true);
  assertEquals(/if \(admin\) \(await import\('\.\/admin\.ts'\)\)\.requireConfirmed\(admin\);/.test(await src('./pdf-ticket.ts')), true);
  assertEquals(/const can_write = writerRole\(a\);/.test(await src('./calendar-feed.ts')), true);
});
