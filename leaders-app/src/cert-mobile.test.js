// @vitest-environment jsdom
// الشهادة على الجوال (2026-12-01): صفحة A4 أفقية بعرض 297mm تظهر صغيرة جدًا على 360px.
// على الشاشة الضيقة: عرض الجهاز، والصفحة بعرض الشاشة (zoom للشاشة وحدها لا للطباعة)، والتكبير بالإصبعين متاح،
// وأزرار التحميل والطباعة بحجم لمس واضح، وتلميح سطر واحد. الطباعة وملف PDF من القالب نفسه بلا تغيير.
import { describe, it, expect } from 'vitest';
import { fitCertificate, CERT_HINT_AR } from './cert-mobile.js';

const popup = (width) => {
  const doc = document.implementation.createHTMLDocument('cert');
  doc.body.innerHTML = '<div class="toolbar"><button data-act="pdf">تحميل PDF</button><button data-act="print">طباعة</button></div><article class="page"></article>';
  const listeners = {};
  return { document: doc, innerWidth: width, addEventListener: (k, fn) => { listeners[k] = fn; }, listeners };
};

describe('fitCertificate', () => {
  it('على الشاشة الضيقة: عرض الجهاز بلا منع للتكبير، والصفحة بعرض الشاشة، وتلميح وأزرار 44px', () => {
    const win = popup(360);
    fitCertificate(win, { narrow: true });
    const meta = win.document.querySelector('meta[name="viewport"]');
    expect(meta.content).toMatch(/width=device-width/);
    expect(meta.content).not.toMatch(/user-scalable=no|maximum-scale=1\b/);
    const fit = Number(win.document.documentElement.style.getPropertyValue('--cert-fit'));
    expect(fit).toBeGreaterThan(0.25); expect(fit).toBeLessThan(0.35);
    const css = win.document.querySelector('style[data-cert-mobile]').textContent;
    expect(css).toMatch(/@media screen[\s\S]*zoom:\s*var\(--cert-fit/);
    expect(css).toMatch(/\.toolbar button[^}]*min-height:\s*44px/);
    expect(css).not.toMatch(/@media print/);
    expect(win.document.querySelector('[data-cert-hint]').textContent).toBe(CERT_HINT_AR);
  });
  it('الصفحة العريضة وسّعت منفذ العرض (innerWidth أكبر من الشاشة): العرض من الشاشة', () => {
    const win = popup(1131); win.screen = { width: 390, height: 844 };
    fitCertificate(win, { narrow: true });
    expect(Number(win.document.documentElement.style.getPropertyValue('--cert-fit'))).toBeLessThan(0.35);
  });
  it('يعيد الحساب عند تدوير الهاتف', () => {
    const win = popup(360);
    fitCertificate(win, { narrow: true });
    win.innerWidth = 780; win.listeners.resize();
    expect(Number(win.document.documentElement.style.getPropertyValue('--cert-fit'))).toBeGreaterThan(0.6);
  });
  it('على الشاشة الواسعة لا يغيّر شيئًا', () => {
    const win = popup(1400);
    fitCertificate(win, { narrow: false });
    expect(win.document.querySelector('style[data-cert-mobile]')).toBeNull();
    expect(win.document.querySelector('[data-cert-hint]')).toBeNull();
  });
  it('Journey.jsx يطبّقها بعد كتابة الشهادة في النافذتين (الصادرة والنموذج)', async () => {
    const { readFileSync } = await import('node:fs');
    const j = readFileSync(`${process.cwd()}/leaders-app/src/screens/Journey.jsx`, 'utf8');
    expect((j.match(/fitCertificate\(win, \{ narrow: isPhone\(\) \}\)/g) || []).length).toBe(2);
  });
});
