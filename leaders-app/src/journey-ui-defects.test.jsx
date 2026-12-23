// @vitest-environment jsdom
// رحلتي: المراحل لا تختفي عند تدوير اللوح أو توسيع النافذة عبر 1120، وتعذّر سؤال الشهادة لا يُعرض «قيد الإصدار»
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let reply;
const calls = [];
vi.mock('./api.js', () => ({
  call: vi.fn((action) => { calls.push(action); return reply(action); }),
  bootPreload: { take: () => undefined }, lastRead: { get: () => null }, nextSeen: { get: () => null, set() {} },
  welcomeSeen: { get: () => null, set() {} }, uploadFile: vi.fn(),
}));

const { Fold, CertificateCard } = await import('./screens/Journey.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root, host;
const flush = () => act(async () => { for (let i = 0; i < 4; i += 1) await new Promise((r) => setTimeout(r, 0)); });
const mount = async (el) => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); await act(async () => root.render(el)); };

// matchMedia قابل للتحكم: narrow = العمود الواحد (أضيق من 1120)
let mq;
const media = (narrow) => {
  const ls = new Set();
  mq = { matches: narrow, addEventListener: (_, f) => ls.add(f), removeEventListener: (_, f) => ls.delete(f), set(n) { this.matches = n; ls.forEach((f) => f()); } };
  window.matchMedia = () => mq;
};
afterEach(() => { act(() => root?.unmount()); host?.remove(); delete window.matchMedia; calls.length = 0; });

describe('القسم الواسع يتبع عرض الشاشة', () => {
  it('مطوي على اللوح ثم وُسّعت الشاشة: يُفتح (سطر طيه مخفي على الحاسب)، ويعود لاختيار المشارك إن ضاقت', async () => {
    media(true);
    await mount(<Fold id="phase-x" wide title="المرحلة"><p>بنود المرحلة</p></Fold>);
    const d = () => host.querySelector('details');
    expect(d().open).toBe(false);
    await act(async () => mq.set(false));
    expect(d().open).toBe(true);
    await act(async () => mq.set(true));
    expect(d().open).toBe(false);
  });
  it('بدأ على الحاسب ثم ضاقت الشاشة: سطر الطي يظهر بحالة المشارك المحفوظة، ثم يُفتح مع التوسيع', async () => {
    media(false);
    const saved = { get: (k) => (k === 'fold:phase-y' ? true : undefined), set: vi.fn() };
    await mount(<Fold id="phase-y" store={saved} wide title="المرحلة"><p>بنود</p></Fold>);
    expect(host.querySelector('details').open).toBe(true);
    await act(async () => mq.set(true));
    expect(host.querySelector('details').open).toBe(true);
  });
  it('القسم غير الواسع لا يتأثر بعرض الشاشة', async () => {
    media(false);
    await mount(<Fold id="pass" title="الاجتياز"><p>x</p></Fold>);
    expect(host.querySelector('details').open).toBe(false);
  });
});

describe('شهادة الإتمام: الخطأ غير «قيد الإصدار»', () => {
  const participant = { name_confirmed: true, name_locked: false, full_name: 'سارة' };
  beforeEach(() => { reply = () => Promise.resolve({ success: false, code: 'network', message: 'تعذّر الاتصال بالخادم' }); });
  it('تعذّر الشبكة يُعرض خطأً بإعادة محاولة، وإعادة المحاولة تعرض الشهادة', async () => {
    await mount(<CertificateCard participant={participant} />);
    await flush();
    expect(host.textContent).not.toContain('قيد الإصدار');
    expect(host.textContent).toContain('تعذّر الاتصال بالخادم');
    reply = () => Promise.resolve({ success: true, certificate: { serial: 'MI-1' } });
    await act(async () => [...host.querySelectorAll('button')].find((b) => b.textContent.includes('حاول مرة أخرى')).click());
    await flush();
    expect(host.textContent).toContain('صدرت شهادتك');
    expect(calls.filter((a) => a === 'certificate')).toHaveLength(2);
  });
  it('شهادة واحدة: لا قائمة. وشهادتان: الأحدث في البطاقة والسابقة تحتها ببرنامجها ورقمها', async () => {
    const one = { serial: 'MI-2', program_ar: 'برنامج ب' }, old = { serial: 'MI-1', program_ar: 'برنامج أ', cohort_ar: 'دفعة الربيع' };
    reply = () => Promise.resolve({ success: true, certificate: one, certificates: [one] });
    await mount(<CertificateCard participant={participant} />);
    await flush();
    expect(host.querySelector('[data-testid="other-certs"]')).toBeNull();
    reply = () => Promise.resolve({ success: true, certificate: one, certificates: [one, old] });
    await mount(<CertificateCard key="two" participant={participant} />);
    await flush();
    expect(host.querySelector('h2').parentElement.textContent).toContain('MI-2');
    const others = host.querySelector('[data-testid="other-certs"]');
    expect(others.textContent).toContain('برنامج أ · دفعة الربيع');
    expect(others.textContent).toContain('MI-1');
    expect(others.querySelectorAll('button')).toHaveLength(1);
  });
  it('في برنامج جديد لم ينهه (expecting=false): شهادة برنامجه السابق تبقى، ولا بطاقة ولا خطأ لمن لا شهادة له، وتُسأل من جديد حين ينهيه', async () => {
    const mountFor = async (r, expecting) => { reply = () => Promise.resolve(r); await mount(<CertificateCard participant={participant} expecting={expecting} />); await flush(); };
    await mountFor({ success: true, certificate: { serial: 'MI-1', program_ar: 'برنامج أ' } }, false);
    expect(host.textContent).toContain('MI-1');
    act(() => root.unmount()); host.remove();
    await mountFor({ success: false, message: 'تعذّر' }, false);
    expect(host.innerHTML).toBe('');
    act(() => root.unmount()); host.remove();
    await mountFor({ success: true, certificate: null }, false);
    expect(host.innerHTML).toBe('');
    reply = () => Promise.resolve({ success: true, certificate: { serial: 'MI-2' } });
    await act(async () => root.render(<CertificateCard participant={participant} expecting />));
    await flush();
    expect(host.textContent).toContain('MI-2');
  });
  it('لم تصدر بعد (نجاح بلا شهادة): «قيد الإصدار» كما كان', async () => {
    reply = () => Promise.resolve({ success: true, certificate: null });
    await mount(<CertificateCard participant={participant} />);
    await flush();
    expect(host.textContent).toContain('شهادتك قيد الإصدار');
  });
});
