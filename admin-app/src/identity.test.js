// تأكيد الهوية على الفعل المرفوض (identity.js): يُسأل مرة، ثم يُعاد الطلب نفسه، ولا يصل نموذجًا رد حُجب منه التواصل
import { afterEach, describe, expect, it, vi } from 'vitest';
import { askIdentity, confirmFirst, setIdentityAsker, setIdentityState, viewOnly, withIdentity } from './identity.js';
import { maskEmail } from './who.js';

const refuse = (code) => ({ success: false, code, message: 'x' });
const replies = (...list) => vi.fn(async () => (list.length > 1 ? list.shift() : list[0]));
afterEach(() => { setIdentityAsker(null); setIdentityState({}); vi.unstubAllGlobals(); });

describe('withIdentity', () => {
  it('بلا نافذة مسجلة: رد الخادم كما هو', async () => {
    const send = replies(refuse('mfa_required'));
    expect(await withIdentity(send, false)).toMatchObject({ code: 'mfa_required' });
    expect(send).toHaveBeenCalledTimes(1);
  });
  it('كل رد بما يطلبه، ثم يُعاد الطلب مرة واحدة', async () => {
    for (const [code, want] of [['mfa_required', {}], ['reauth_second_factor', {}], ['reauth', { fresh: true }], ['reauth_passkey', { fresh: true, passkey: true }]]) {
      const ask = vi.fn(async () => true);
      setIdentityAsker(ask);
      const send = replies(refuse(code), { success: true, n: 1 });
      expect(await withIdentity(send, false)).toEqual({ success: true, n: 1 });
      expect(ask).toHaveBeenCalledWith(want);
      const stuck = replies(refuse(code));
      expect(await withIdentity(stuck, false)).toMatchObject({ code });
      expect(stuck).toHaveBeenCalledTimes(2);
    }
  });
  it('الإلغاء يعيد الرفض بلا إعادة، وبقية الأخطاء لا تسأل', async () => {
    const ask = vi.fn(async () => false);
    setIdentityAsker(ask);
    const send = replies(refuse('mfa_required'));
    expect(await withIdentity(send, false)).toMatchObject({ code: 'mfa_required' });
    expect(send).toHaveBeenCalledTimes(1);
    await withIdentity(replies(refuse('not_found')), false);
    expect(ask).toHaveBeenCalledTimes(1);
  });
  it('قراءة تلقائية بلا ضغطة لا تفتح النافذة، والكتابة تفتحها', async () => {
    vi.stubGlobal('navigator', { userActivation: { isActive: false } });
    const ask = vi.fn(async () => true);
    setIdentityAsker(ask);
    await withIdentity(replies(refuse('mfa_required')), true);
    expect(ask).not.toHaveBeenCalled();
    await withIdentity(replies(refuse('mfa_required'), { success: true }), false);
    expect(ask).toHaveBeenCalledTimes(1);
  });
  it('انتهت مدة التعديل والشاشة مفتوحة له: الرد المحجوب يُعاد طلبه بعد التأكيد، وفي الاطلاع يمر كما هو', async () => {
    const ask = vi.fn(async () => true);
    setIdentityAsker(ask);
    const masked = { success: true, email: null, reading: true };
    expect(await withIdentity(replies(masked), true)).toBe(masked);
    expect(ask).not.toHaveBeenCalled();
    setIdentityState({ writing: true });
    expect(await withIdentity(replies(masked, { success: true, email: 'p@x.sa' }), true)).toEqual({ success: true, email: 'p@x.sa' });
    expect(ask).toHaveBeenCalledWith({ lapsed: true });
  });
  it('طلبات متزامنة سؤال واحد', async () => {
    let done;
    const ask = vi.fn(() => new Promise((r) => { done = r; }));
    setIdentityAsker(ask);
    const all = [askIdentity(), askIdentity(), askIdentity()];
    done(true);
    expect(await Promise.all(all)).toEqual([true, true, true]);
    expect(ask).toHaveBeenCalledTimes(1);
  });
  it('confirmFirst: التنزيل يمضي في الجلسة المؤكدة، ويقف بعد السؤال في غيرها', async () => {
    const ask = vi.fn(async () => true);
    setIdentityAsker(ask);
    expect([await confirmFirst(), viewOnly()]).toEqual([false, false]);
    setIdentityState({ locked: true });
    expect([await confirmFirst(), viewOnly()]).toEqual([true, true]);
    expect(ask).toHaveBeenCalledWith({ again: true });
  });
});

it('البريد المحفوظ على الجهاز يُعرض بأول حرف ونطاقه', () => { expect(maskEmail('manager@x.sa')).toBe('m•••@x.sa'); });
