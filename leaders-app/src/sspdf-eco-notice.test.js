// SSPDF: سطر العبور الهادئ (SSPDF/src/lib/ecoNotice.js) بدل نافذة المتصفح لمن هو داخل وتعذّر عبوره.
// الاختبار هنا لأن مجلد SSPDF بلا مشغّل اختبارات.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';
import { ECO_NOTICE_FADE, ECO_NOTICE_STAY, showEcoNotice } from '../../SSPDF/src/lib/ecoNotice.js';

const read = (p) => readFileSync(join(process.cwd(), p), 'utf8');
const LINE = 'لم يكتمل العبور، أعد المحاولة بعد لحظة';
// مؤقّتات محقونة: الوقت يُقدَّم باليد فلا ينتظر الاختبار شيئًا
function clock() {
  let t = 0, id = 0;
  const q = new Map();
  return { setTimer: (fn, ms) => { id += 1; q.set(id, { fn, at: t + ms }); return id; }, clearTimer: (i) => { q.delete(i); },
    tick(ms) { t += ms; for (const [i, x] of [...q]) if (x.at <= t && q.delete(i)) x.fn(); }, pending: () => q.size };
}
function page({ still = false } = {}) {
  const win = new JSDOM('<!doctype html><html lang="ar" dir="rtl"><body><button id="b">زر</button></body></html>').window;
  win.matchMedia = (q) => ({ matches: still && /reduce/.test(q) });
  const c = clock();
  return { win, doc: win.document, c, opts: { win, setTimer: c.setTimer, clearTimer: c.clearTimer }, all: () => [...win.document.querySelectorAll('.eco-notice')] };
}

describe('SSPDF: سطر العبور الهادئ', () => {
  it('منطقة حالة مهذبة بالنص وحده، لا تأخذ التركيز', () => {
    const p = page();
    p.doc.getElementById('b').focus();
    showEcoNotice('<b>س</b> ' + LINE, p.opts);
    const [el] = p.all();
    expect([el.getAttribute('role'), el.getAttribute('aria-live'), el.getAttribute('dir')]).toEqual(['status', 'polite', 'rtl']);
    expect([el.textContent, el.children.length]).toEqual(['<b>س</b> ' + LINE, 0]);
    expect([el.hasAttribute('tabindex'), el.parentNode === p.doc.body, el.classList.contains('is-in')]).toEqual([false, true, true]);
    expect(p.doc.activeElement.id).toBe('b');
  });
  it('يبقى 5000 بعد خفوت الظهور، ثم يخفت 200 ويزول', () => {
    expect([ECO_NOTICE_STAY, ECO_NOTICE_FADE]).toEqual([5000, 200]);
    const p = page();
    showEcoNotice(LINE, p.opts);
    p.c.tick(5199);
    expect(p.all()[0].classList.contains('is-in')).toBe(true);
    p.c.tick(1);
    expect([p.all().length, p.all()[0].classList.contains('is-in')]).toEqual([1, false]);
    p.c.tick(199);
    expect(p.all().length).toBe(1);
    p.c.tick(1);
    expect([p.all().length, p.c.pending()]).toEqual([0, 0]);
  });
  it('يزول بلمسة أو بـEscape، ولا يسمع المفاتيح بعد زواله', () => {
    for (const how of ['tap', 'esc']) {
      const p = page();
      showEcoNotice(LINE, p.opts);
      p.doc.dispatchEvent(new p.win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      expect(p.all()[0].classList.contains('is-in'), how).toBe(true);
      if (how === 'tap') p.all()[0].click(); else p.doc.dispatchEvent(new p.win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(p.all()[0].classList.contains('is-in'), how).toBe(false);
      p.c.tick(200);
      expect([p.all().length, p.c.pending()], how).toEqual([0, 0]);
      // بعد الزوال: Escape لا يفعل شيئًا ولا يرمي
      p.doc.dispatchEvent(new p.win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(p.c.pending(), how).toBe(0);
    }
  });
  it('سطر واحد في كل مرة: الجديد يزيل السابق فورًا', () => {
    const p = page();
    showEcoNotice('الأول', p.opts);
    showEcoNotice('الثاني', p.opts);
    expect(p.all().map((n) => n.textContent)).toEqual(['الثاني']);
    p.c.tick(5200); p.c.tick(200);
    expect([p.all().length, p.c.pending()]).toEqual([0, 0]);
  });
  it('مع تخفيف الحركة: يبقى 5000 ويزول بلا خفوت', () => {
    const p = page({ still: true });
    showEcoNotice(LINE, p.opts);
    p.c.tick(4999);
    expect(p.all().length).toBe(1);
    p.c.tick(1);
    expect(p.all().length).toBe(0);
    showEcoNotice(LINE, p.opts);
    p.all()[0].click();
    expect([p.all().length, p.c.pending()]).toEqual([0, 0]);
  });
  it('بلا نص أو بلا مستند: لا شيء', () => {
    const p = page();
    expect([showEcoNotice('', p.opts), showEcoNotice('  ', p.opts), showEcoNotice(null, p.opts), showEcoNotice(LINE, { win: {} })]).toEqual([null, null, null, null]);
    expect(p.all().length).toBe(0);
  });
  it('الأنماط بعد الكتلة المشتركة: بترولي بخيط نحاسي، أسفل الوسط فوق الحافة الآمنة، وخفوت 200 يسقط مع تخفيف الحركة', () => {
    const css = read('SSPDF/src/index.css');
    const own = css.slice(css.indexOf('/* eco-hub:end */'));
    expect(css.slice(0, css.indexOf('/* eco-hub:end */'))).not.toContain('eco-notice');
    expect(css).toContain('--eco-petrol: #061318; --eco-copper: #C79A4B; --eco-ink: #F4EFE4; --eco-soft: #C9D3D8;');
    const rule = own.match(/\.eco-notice \{([^}]*)\}/)[1];
    for (const d of ['position: fixed;', 'inset-inline: 0;', 'bottom: calc(16px + env(safe-area-inset-bottom, 0px));', 'margin: 0 auto;', 'max-width: min(92vw, 360px);',
      'background: var(--eco-petrol);', 'color: var(--eco-soft);', 'box-shadow: 0 0 0 1px color-mix(in srgb, var(--eco-copper) 40%, transparent)',
      'border-radius: 4px;', 'font-size: 14px;', 'direction: rtl;', 'opacity: 0;', 'transition: opacity .2s linear;']) expect(rule, d).toContain(d);
    // الخط كما في لوحة المنظومة. اللوحة صارت شبكة بحافة 20 (قرار المالك 2026-12-03)، والسطر باقٍ بحافته 4
    expect(css).toMatch(/\.eco-panel\{[^}]*border-radius:20px;[^}]*font-size:14px;line-height:1\.5/);
    expect(own).toContain('.eco-notice.is-in { opacity: 1; }');
    expect(own).toContain('@media (prefers-reduced-motion: reduce) { .eco-notice { transition: none; } }');
  });
  it('التطبيق: السطر الهادئ لتعذّر العبور وحده، وبقية تنبيهاته كما هي', () => {
    const app = read('SSPDF/src/App.jsx');
    expect(app).toContain('import { showEcoNotice } from "./lib/ecoNotice";');
    // سطران: تعذّر الإصدار عند المصدر، وتذكرة لم تعد صالحة بعد اختيار الإكمال بحساب المصدر
    expect(app.match(/showEcoNotice\(/g).length).toBe(2);
    expect(app.match(/\balert\(/g).length).toBe(3);
    const lib = read('SSPDF/src/lib/ecoNotice.js');
    expect(lib).not.toMatch(/innerHTML|\.focus\(/);
  });
});
