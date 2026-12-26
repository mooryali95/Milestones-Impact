// حارس طبقة الهاتف: كل قاعدة فيها مقيدة بعرض الهاتف وبالعلم، والعلم مشغّل لكل حساب إلا من عاد إلى القديمة من الإعدادات.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import { applyMobileUi, DEVICE_KEY, mobileUiFor, PHONE_MQ, phoneUiNow, readMobileUi, readMobileUiDevice, writeMobileUi } from './mobile-ui.js';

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
  const admin = { email: 'a@x', role_id: 'admin' };
  const viewer = { email: 'v@x', role_id: 'viewer' };
  it('مشغّلة افتراضيًا لكل حساب، ومن شغّلها أيام التجربة يبقى عليها', () => {
    const s = mem();
    [owner, admin, viewer].forEach((u) => expect(readMobileUi(u, s)).toBe(true));
    s.setItem('mi_admin_mobile_ui:o@x', 'on');
    expect(readMobileUi(owner, s)).toBe(true);
  });
  it('كل مستخدم يعود إلى القديمة ثم إلى الجديدة، ولكل حساب علمه', () => {
    const s = mem();
    writeMobileUi(viewer, false, s); expect(readMobileUi(viewer, s)).toBe(false);
    expect(readMobileUi(admin, s)).toBe(true);
    writeMobileUi(viewer, true, s); expect(readMobileUi(viewer, s)).toBe(true);
  });
  it('تلميح الجهاز لشاشة الدخول: يكتبه من عاد إلى القديمة ويمحوه بتشغيل الجديدة، وبعد الدخول يحكم علم الحساب وحده', () => {
    const s = mem();
    expect(mobileUiFor(null, s)).toBe(true);
    writeMobileUi(admin, false, s);
    expect(s.getItem(DEVICE_KEY)).toBe('off');
    expect(mobileUiFor(null, s)).toBe(false);
    expect(mobileUiFor(admin, s)).toBe(false);
    expect(mobileUiFor(owner, s)).toBe(true);
    writeMobileUi(admin, true, s);
    expect(readMobileUiDevice(s)).toBe(true);
    expect(mobileUiFor(null, s)).toBe(true);
  });
  it('التخزين المحجوب لا يكسر: الجديدة، والتبديل للجلسة', () => {
    const no = () => { throw new Error(); };
    const bad = { getItem: no, setItem: no, removeItem: no };
    expect(readMobileUi(owner, bad)).toBe(true); expect(readMobileUiDevice(bad)).toBe(true);
    expect(writeMobileUi(owner, false, bad)).toBe(false); expect(writeMobileUi(owner, true, bad)).toBe(true);
  });
  it('applyMobileUi يضع السمة ويزيلها', () => {
    const el = { a: {}, setAttribute(k, v) { this.a[k] = v; }, removeAttribute(k) { delete this.a[k]; } };
    applyMobileUi(true, el); expect(el.a['data-mobile-ui']).toBe('on');
    applyMobileUi(false, el); expect(el.a['data-mobile-ui']).toBeUndefined();
    // الحاسوب والعلم مشغّل: بلا السمة، فقواعده المكتوبة :not([data-mobile-ui="on"]) تبقى عاملة
    applyMobileUi(true, el, { matches: false }); expect(el.a['data-mobile-ui']).toBeUndefined();
    applyMobileUi(true, el, { matches: true }); expect(el.a['data-mobile-ui']).toBe('on');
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
