// @vitest-environment jsdom
// جلسة الإدارة (تشخيص خروج المالك على سفاري الهاتف 2026-12-04): العمر المنزلق بسقف مطلق في _shared/admin-session.js
// (مصدر واحد لـ admin-api وleaders-api واللوحة)، وحفظ اللوحة للجلسة على الجهاز مع قراءة sessionStorage القديمة احتياطًا
import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ABS_MS, absoluteEnd, IDLE_MS, issueTimes, openWrite, REMEMBER_IDLE_MS, REMEMBER_MS, sessionAccess, slideExpiry, slideSession, slideWrite } from '../../supabase/functions/_shared/admin-session.js';
import { session, SESSION_KEY } from './api.js';

const H = 60 * 60 * 1000;
const T0 = Date.parse('2026-12-04T08:00:00Z');

describe('عمر الجلسة على الخادم', () => {
  it('القيم: خمول 4 ساعات وسقف مطلق 12 ساعة', () => { expect(IDLE_MS).toBe(4 * H); expect(ABS_MS).toBe(12 * H); });
  it('الإصدار: الانتهاء بعد مدة الخمول، والسقف المطلق في meta', () => {
    const t = issueTimes(T0);
    expect(Date.parse(t.expires_at)).toBe(T0 + IDLE_MS);
    expect(t.abs_exp).toBe(T0 + ABS_MS);
  });
  it('لا تمديد ما بقي أكثر من نصف مدة الخمول (لا كتابة مع كل نداء)', () => {
    expect(slideExpiry({ expiresAt: T0 + 3 * H, meta: { abs_exp: T0 + ABS_MS }, now: T0 })).toBeNull();
  });
  it('التمديد حين يبقى أقل من النصف، إلى مدة خمول كاملة من الآن', () => {
    const now = T0 + 3 * H;
    expect(Date.parse(slideExpiry({ expiresAt: T0 + 4 * H, meta: { abs_exp: T0 + ABS_MS }, now }))).toBe(now + IDLE_MS);
  });
  it('لا يتجاوز التمديد السقف المطلق، ولا تمديد بعده', () => {
    const now = T0 + 10 * H;
    expect(Date.parse(slideExpiry({ expiresAt: T0 + 11 * H, meta: { abs_exp: T0 + ABS_MS }, now }))).toBe(T0 + ABS_MS);
    expect(slideExpiry({ expiresAt: T0 + ABS_MS, meta: { abs_exp: T0 + ABS_MS }, now: T0 + ABS_MS - H })).toBeNull();
  });
  it('الجلسة المنتهية لا تُحيا بالتمديد', () => {
    expect(slideExpiry({ expiresAt: T0, meta: { abs_exp: T0 + ABS_MS }, now: T0 + 1 })).toBeNull();
  });
  it('جلسة صدرت قبل التعديل: السقف من auth_at، وبلاه لا انزلاق', () => {
    expect(absoluteEnd({ auth_at: T0 })).toBe(T0 + ABS_MS);
    expect(absoluteEnd({})).toBe(0);
    expect(slideExpiry({ expiresAt: T0 + H, meta: {}, now: T0 })).toBeNull();
  });
  it('الوظيفتان تقرآن المصدر نفسه: admin-api يصدر ويمدد، وleaders-api يمدد، ولا عمر ثابت باقٍ', () => {
    const fn = (f) => readFileSync(join(__dirname, '../../supabase/functions', f), 'utf8');
    const admin = fn('admin-api/index.ts');
    expect(admin).toContain('from "../_shared/admin-session.js"');
    expect(admin).toMatch(/issueTimes\(now, remember\)/);
    expect(admin).toMatch(/slideSession\(/);
    expect(admin).not.toMatch(/SESSION_TTL_MS\s*=/);
    const leaders = fn('leaders-api/admin.ts');
    expect(leaders).toContain("from '../_shared/admin-session.js'");
    expect(leaders).toMatch(/slideSession\(/);
  });
});

describe('حفظ الجلسة في اللوحة', () => {
  beforeEach(() => { sessionStorage.clear(); localStorage.clear(); });
  const user = { email: 'a@x', name: 'مدير' };
  it('الحفظ على الجهاز وفي النافذة معًا، فنافذة جديدة (sessionStorage فارغ) تجد الجلسة', () => {
    session.save('t'.repeat(40), user);
    expect(JSON.parse(localStorage.getItem(SESSION_KEY)).token).toBe('t'.repeat(40));
    sessionStorage.clear();
    expect(session.load()?.user.email).toBe('a@x');
  });
  it('جلسة قديمة في sessionStorage وحده تُقرأ كما كانت', () => {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ token: 'x'.repeat(40), user, ts: Date.now() }));
    expect(session.load()?.token).toBe('x'.repeat(40));
  });
  it('نسخة النافذة تسبق نسخة الجهاز (نافذة مفتوحة على حسابها)', () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ token: 'b'.repeat(40), user: { email: 'b@x' }, ts: Date.now() }));
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ token: 'a'.repeat(40), user, ts: Date.now() }));
    expect(session.load()?.user.email).toBe('a@x');
  });
  it('الخروج يمسح النسختين', () => {
    session.save('t'.repeat(40), user);
    session.clear();
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
    expect(sessionStorage.getItem(SESSION_KEY)).toBeNull();
    expect(session.load()).toBeNull();
  });
  it('لا يبقى على الجهاز توكن أقدم من السقف المطلق', () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ token: 't'.repeat(40), user, ts: Date.now() - ABS_MS - 1 }));
    expect(session.load()).toBeNull();
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
  });
  it('تحديث بيانات المستخدم لا يمدد العمر', () => {
    const ts = Date.now() - H;
    localStorage.setItem(SESSION_KEY, JSON.stringify({ token: 't'.repeat(40), user, ts }));
    session.patchUser({ name: 'جديد' });
    const d = JSON.parse(localStorage.getItem(SESSION_KEY));
    expect(d.user.name).toBe('جديد');
    expect(d.ts).toBe(ts);
  });
  it('adopt: خروج في نافذة أخرى يمسح نسخة هذه النافذة، ودخول فيها يحل هنا', () => {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ token: 'a'.repeat(40), user, ts: Date.now() }));
    expect(session.adopt(null)).toBeNull();
    expect(sessionStorage.getItem(SESSION_KEY)).toBeNull();
    const raw = JSON.stringify({ token: 'c'.repeat(40), user: { email: 'c@x' }, ts: Date.now() });
    localStorage.setItem(SESSION_KEY, raw);
    expect(session.adopt(raw)?.user.email).toBe('c@x');
  });
  it('التخزين المحجوب لا يكسر', () => {
    const bad = { getItem() { throw new Error(); }, setItem() { throw new Error(); }, removeItem() { throw new Error(); } };
    const ss = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
    const ls = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'sessionStorage', { value: bad, configurable: true });
    Object.defineProperty(globalThis, 'localStorage', { value: bad, configurable: true });
    try {
      expect(() => session.save('t'.repeat(40), user)).not.toThrow();
      expect(session.load()).toBeNull();
      expect(() => session.clear()).not.toThrow();
    } finally {
      Object.defineProperty(globalThis, 'sessionStorage', ss);
      Object.defineProperty(globalThis, 'localStorage', ls);
    }
  });
});

// جلسة الاطلاع (قرار المالك 2026-12-30): 30 يومًا للقراءة، وتسقط بعد سبعة أيام بلا استعمال، والتعديل نافذة بمدتي الجلسة العادية
describe('جلسة الاطلاع', () => {
  const D = 24 * H;
  const born = { remember: true, method: 'passkey', abs_exp: T0 + REMEMBER_MS, ...openWrite('passkey', T0) };
  it('الإصدار: سبعة أيام خمول و30 يومًا سقفًا، والعادية كما كانت', () => {
    const t = issueTimes(T0, true);
    expect([Date.parse(t.expires_at) - T0, t.abs_exp - T0]).toEqual([7 * D, 30 * D]);
    expect(REMEMBER_IDLE_MS).toBe(7 * D);
  });
  it('بعد الدخول تعدّل، وبعد أربع ساعات بلا عمل تعود للاطلاع ولا تخرج', () => {
    expect(sessionAccess(born, T0 + H)).toEqual({ method: 'passkey', authAt: T0, remembered: true, reading: false });
    expect(sessionAccess(born, T0 + 5 * H)).toEqual({ method: 'read', authAt: 0, remembered: true, reading: true });
    expect(sessionAccess({ method: 'totp', auth_at: T0 }, T0 + 5 * H)).toMatchObject({ method: 'totp', remembered: false, reading: false });
  });
  it('العمل يمدد نافذة التعديل حتى 12 ساعة من التأكيد، والمغلقة لا يفتحها عمل', () => {
    const a = slideWrite(born, T0 + 3 * H);
    expect(a.write_exp).toBe(T0 + 7 * H);
    expect(slideWrite(born, T0 + H)).toBeNull();
    expect(slideWrite({ ...born, write_exp: T0 + 11 * H }, T0 + 10 * H).write_exp).toBe(T0 + ABS_MS);
    expect(slideWrite({ ...born, write_exp: T0 + 20 * H }, T0 + 13 * H)).toBeNull();
    expect(slideWrite(born, T0 + 5 * H)).toBeNull();
    expect(slideWrite({ method: 'totp', abs_exp: T0 + ABS_MS }, T0)).toBeNull();
  });
  it('الخمول سبعة أيام من آخر استعمال، ولا يجاوز الثلاثين', () => {
    const at = (now, left) => slideExpiry({ expiresAt: now + left, meta: born, now });
    expect(at(T0 + 60e3, 7 * D - 60e3)).toBeNull();
    expect(Date.parse(at(T0 + 2 * D, 5 * D))).toBe(T0 + 9 * D);
    expect(Date.parse(at(T0 + 28 * D, D))).toBe(T0 + REMEMBER_MS);
  });
  it('تمديد النافذة يُكتب فوق قيمتها المقروءة وحدها، فلا يمحو تأكيدًا حديثًا', async () => {
    const writes = [];
    const sb = { from: () => ({ update: (patch) => { const w = { patch, eq: {} }; writes.push(w); const q = { eq: (k, v) => { w.eq[k] = v; return q; }, then: (ok) => Promise.resolve({ error: null }).then(ok) }; return q; } }) };
    await slideSession(sb, 'h', { expires_at: new Date(T0 + 7 * D - 3 * H).toISOString(), meta: born }, T0 + 3 * H);
    expect(writes.map((w) => Object.keys(w.patch)[0])).toEqual(['expires_at', 'meta']);
    expect(writes[1].eq).toMatchObject({ token_hash: 'h', kind: 'admin', 'meta->>write_exp': String(born.write_exp) });
    // التحديث الدوري للأعداد يبقي الاطلاع ولا يمد نافذة التعديل على شاشة تُركت
    writes.length = 0;
    await slideSession(sb, 'h', { expires_at: new Date(T0 + 7 * D - 3 * H).toISOString(), meta: born }, T0 + 3 * H, true);
    expect(writes.map((w) => Object.keys(w.patch)[0])).toEqual(['expires_at']);
  });
  it('اللوحة تحفظ توكن جلسة الاطلاع 30 يومًا، والعادية 12 ساعة', () => {
    const put = (user, ago) => localStorage.setItem(SESSION_KEY, JSON.stringify({ token: 't', user: { email: 'a@x.sa', ...user }, ts: Date.now() - ago }));
    sessionStorage.clear(); put({ remembered: true }, 20 * D);
    expect(session.load()?.token).toBe('t');
    put({ remembered: true }, 31 * D);
    expect(session.load()).toBeNull();
    put({}, 13 * H);
    expect(session.load()).toBeNull();
  });
});
