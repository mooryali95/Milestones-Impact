// @vitest-environment jsdom
// «ابقني داخلًا على هذا الجهاز»: أين يُحفظ الرمز، وما يصل الخادم، وعمر الجلسة القصيرة
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { call, coordSession, keepHere, kept, session, xpSession } from './api.js';
import { isShort, lifeOf, SHORT_MS, switchedLife } from '../../supabase/functions/leaders-api/session-life.js';

const wipe = () => { localStorage.clear(); sessionStorage.clear(); };
beforeEach(wipe);
afterEach(() => { wipe(); vi.unstubAllGlobals(); });

describe('حفظ الرمز في المتصفح', () => {
  it('معلَّم افتراضًا كما كان: يبقى بعد إغلاق النافذة', () => {
    expect(kept()).toBe(true);
    for (const s of [session, xpSession, coordSession]) { s.set('t'); expect(s.get()).toBe('t'); }
    expect([localStorage.length, sessionStorage.length]).toEqual([3, 0]);
  });
  it('مُزال: للنافذة وحدها، والدخول به يمحو رمزًا أقدم محفوظًا، والخروج يمحو الموضعين', () => {
    for (const s of [session, xpSession, coordSession]) {
      wipe(); s.set('old'); keepHere.set(false); s.set('new');
      expect(s.get()).toBe('new');
      expect(Object.keys(localStorage)).toEqual(['mi_leaders_keep']);
      s.clear();
      expect([s.get(), sessionStorage.length]).toEqual([null, 0]);
    }
  });
  it('العودة إلى الإبقاء لا تترك نسخة في النافذة', () => {
    keepHere.set(false); xpSession.set('a'); keepHere.set(true); xpSession.set('b');
    expect([xpSession.get(), sessionStorage.length]).toEqual(['b', 0]);
  });
});

describe('ما يصل الخادم', () => {
  const sent = async (action) => {
    let body; vi.stubGlobal('fetch', vi.fn(async (_u, o) => { body = JSON.parse(o.body); return new Response(JSON.stringify({ success: true }), { status: 200, headers: { 'content-type': 'application/json' } }); }));
    await call(action, { email: 'a@x.sa' }); return body;
  };
  it('المُزال وحده يُذكر، ومع أفعال فتح الجلسة وحدها', async () => {
    expect((await sent('auth.verify')).keep).toBeUndefined();
    keepHere.set(false);
    expect((await sent('auth.verify')).keep).toBe(false);
    expect((await sent('passkey.auth-verify')).keep).toBe(false);
    expect((await sent('me')).keep).toBeUndefined();
  });
});

describe('عمر الجلسة على الخادم', () => {
  const now = Date.parse('2026-12-30T08:00:00Z');
  it('المعتادة 14 يومًا ولحظتها من القاعدة، والقصيرة 12 ساعة وتُعرف من عمرها', () => {
    expect(lifeOf(14, undefined, now)).toEqual({ expires_at: new Date(now + 14 * 864e5).toISOString() });
    const s = lifeOf(14, false, now);
    expect(Date.parse(s.expires_at) - Date.parse(s.created_at)).toBe(SHORT_MS);
    expect([isShort(s), isShort({ created_at: s.created_at, ...lifeOf(14, true, now) }), isShort(null)]).toEqual([true, false, false]);
  });
  it('تبديل الحساب من قصيرة يبقيها قصيرة بنهايتها نفسها', () => {
    const s = lifeOf(14, false, now), t = switchedLife(s, 14, 30, now + 3 * 36e5);
    expect(t).toEqual(s);
    expect(isShort(t)).toBe(true);
  });
});
