// حارس طبقة الهاتف التجريبية: كل قاعدة فيها مقيدة بعرض الهاتف وبالعلم، والعلم مطفأ ولا يشغّله إلا المالك أو المدير الأعلى.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import { applyMobileUi, canToggleMobileUi, DEVICE_KEY, mobileUiFor, PHONE_MQ, phoneUiNow, readMobileUi, readMobileUiDevice, writeMobileUi } from './mobile-ui.js';

const css = readFileSync(join(__dirname, 'mobile-ui.css'), 'utf8');
const SCOPE = ':root[data-mobile-ui="on"]';

const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };

describe('mobile-ui.css', () => {
  const root = postcss.parse(css);
  it('لا قاعدة ولا at-rule خارج @media (max-width: 640px), (max-device-width: 640px)', () => {
    root.nodes.filter((n) => n.type !== 'comment').forEach((n) => {
      expect(n.type).toBe('atrule');
      expect(n.name).toBe('media');
      expect(n.params.replace(/\s+/g, '')).toBe('(max-width:640px),(max-device-width:640px)');
    });
  });
  // والمحدد :root[data-mobile-ui="on"] وحده مقبول: رموز اللوحة الداكنة على <html> نفسه تحت العلم (scripts/brand/admin-phone-dark.mjs)
  it('كل محدد يبدأ بـ :root[data-mobile-ui="on"]', () => {
    let n = 0;
    root.walkRules((r) => r.selectors.forEach((s) => { n++; expect(s.trim() === SCOPE || s.trim().startsWith(SCOPE + ' ')).toBe(true); }));
    expect(n).toBeGreaterThan(0);
  });
});

describe('علم طبقة الهاتف', () => {
  const owner = { email: 'O@x', is_owner: true, role_id: 'admin' };
  const sup = { email: 's@x', role_id: 'super_admin' };
  const admin = { email: 'a@x', role_id: 'admin' };
  it('مطفأ افتراضيًا للجميع', () => { const s = mem(); [owner, sup, admin].forEach((u) => expect(readMobileUi(u, s)).toBe(false)); });
  it('المالك والمدير الأعلى وحدهما يشغّلانه، ولكل حساب علمه', () => {
    const s = mem();
    expect(canToggleMobileUi(admin)).toBe(false);
    writeMobileUi(admin, true, s); expect(readMobileUi(admin, s)).toBe(false);
    writeMobileUi(owner, true, s); expect(readMobileUi(owner, s)).toBe(true);
    expect(readMobileUi(sup, s)).toBe(false);
    writeMobileUi(owner, false, s); expect(readMobileUi(owner, s)).toBe(false);
  });
  it('تلميح الجهاز لشاشة الدخول: يكتبه من يملك العلم ويمحوه بإطفائه، وبعد الدخول يحكم علم الحساب وحده', () => {
    const s = mem();
    expect(mobileUiFor(null, s)).toBe(false);
    writeMobileUi(admin, true, s); expect(readMobileUiDevice(s)).toBe(false);
    writeMobileUi(owner, true, s);
    expect(s.getItem(DEVICE_KEY)).toBe('on');
    expect(mobileUiFor(null, s)).toBe(true);
    expect(mobileUiFor(admin, s)).toBe(false);
    expect(mobileUiFor(owner, s)).toBe(true);
    writeMobileUi(owner, false, s);
    expect(readMobileUiDevice(s)).toBe(false);
    expect(mobileUiFor(null, s)).toBe(false);
  });
  it('التخزين المحجوب لا يكسر', () => { const bad = { getItem() { throw new Error(); }, setItem() { throw new Error(); } }; expect(readMobileUi(owner, bad)).toBe(false); expect(() => writeMobileUi(owner, true, bad)).not.toThrow(); expect(readMobileUiDevice(bad)).toBe(false); });
  it('applyMobileUi يضع السمة ويزيلها', () => {
    const el = { a: {}, setAttribute(k, v) { this.a[k] = v; }, removeAttribute(k) { delete this.a[k]; } };
    applyMobileUi(true, el); expect(el.a['data-mobile-ui']).toBe('on');
    applyMobileUi(false, el); expect(el.a['data-mobile-ui']).toBeUndefined();
  });
  it('سلوك الطبقة في JSX يعمل بالعلم وعرض الهاتف معًا، وبغيرهما الشجرة القديمة', () => {
    const doc = (on) => ({ documentElement: { getAttribute: (k) => (k === 'data-mobile-ui' && on ? 'on' : null) } });
    const win = (phone) => ({ matchMedia: (q) => ({ matches: phone && q === PHONE_MQ }) });
    expect(phoneUiNow(doc(true), win(true))).toBe(true);
    expect(phoneUiNow(doc(true), win(false))).toBe(false);
    expect(phoneUiNow(doc(false), win(true))).toBe(false);
    expect(phoneUiNow(doc(true), {})).toBe(false);
    // شاشة الهاتف الفعلية تشغّلها وإن عُرضت الصفحة بعرض حاسوب، والشرط نفسه في CSS وJSX
    expect(PHONE_MQ).toBe('(max-width: 640px), (max-device-width: 640px)');
    expect(css).toContain(`@media ${PHONE_MQ} {`);
  });
});
