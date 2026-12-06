// حسابان مختلفان عند الوصول من المنظومة (SSPDF/src/lib/ecoChoice.js): نافذة حوار بزرين، والبقاء هو الأصل.
// الاختبار هنا لأن مجلد SSPDF بلا مشغّل اختبارات.
import { describe, expect, it } from 'vitest';
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ECO_CHOICE_TEXT, showEcoChoice } from '../../SSPDF/src/lib/ecoChoice.js';

const read = (p) => readFileSync(join(process.cwd(), p), 'utf8');
function env() {
  const win = new JSDOM('<!doctype html><html dir="rtl"><body><button id="was">x</button></body></html>').window;
  win.document.getElementById('was').focus();
  return { win, doc: win.document, key: (k) => win.document.dispatchEvent(new win.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })) };
}
const TWO = { email: 'other@x.sa', mine: 'mine@x.sa' };

describe('SSPDF: خيار الحسابين', () => {
  it('نافذة حوار باسمها ووصفها، والحسابان معزولا الاتجاه، والتركيز على البقاء', async () => {
    const e = env();
    const p = showEcoChoice(TWO, { win: e.win });
    const box = e.doc.querySelector('.eco-choice .eco-choice-box');
    expect([box.getAttribute('role'), box.getAttribute('aria-modal'), box.getAttribute('aria-labelledby'), box.getAttribute('aria-describedby')]).toEqual(['alertdialog', 'true', 'ecoChoiceTitle', 'ecoChoiceBody']);
    expect(e.doc.getElementById('ecoChoiceTitle').textContent).toBe('حسابان مختلفان');
    expect([...e.doc.querySelectorAll('#ecoChoiceBody p')].map((n) => n.textContent)).toEqual(['هذه الأداة مفتوحة بحساب mine@x.sa', 'وجئت من المنظومة بحساب other@x.sa']);
    expect([...box.querySelectorAll('bdi')].map((b) => b.getAttribute('dir'))).toEqual(['ltr', 'ltr']);
    expect([...box.querySelectorAll('button')].map((b) => [b.type, b.textContent])).toEqual([['button', 'ابقَ في الحساب الحالي'], ['button', 'أكمل بحساب المصدر']]);
    expect(e.doc.activeElement.className).toBe('eco-choice-stay');
    box.querySelector('.eco-choice-go').click();
    expect(await p).toBe('switch');
    expect([e.doc.querySelector('.eco-choice'), e.doc.activeElement.id]).toEqual([null, 'was']);
  });
  it('البقاء بزره وبـEscape وبالضغط خارج النافذة، وTab يدور بين الزرين وحدهما', async () => {
    let e = env();
    let p = showEcoChoice(TWO, { win: e.win });
    e.key('Tab');
    expect(e.doc.activeElement.className).toBe('eco-choice-go');
    e.key('Tab');
    expect(e.doc.activeElement.className).toBe('eco-choice-stay');
    e.doc.querySelector('.eco-choice-stay').click();
    expect(await p).toBe('stay');
    e = env(); p = showEcoChoice(TWO, { win: e.win }); e.key('Escape');
    expect(await p).toBe('stay');
    e = env(); p = showEcoChoice(TWO, { win: e.win });
    e.doc.querySelector('.eco-choice-box').click();
    expect(e.doc.querySelector('.eco-choice')).not.toBe(null);
    e.doc.querySelector('.eco-choice').click();
    expect(await p).toBe('stay');
    expect(e.doc.querySelector('.eco-choice')).toBe(null);
  });
  it('نافذة واحدة: الثانية تحسم الأولى بالبقاء، وبلا بريد لا نافذة', async () => {
    const e = env();
    const a = showEcoChoice(TWO, { win: e.win });
    const b = showEcoChoice({ email: 'third@x.sa', mine: '' }, { win: e.win });
    expect(await a).toBe('stay');
    expect(e.doc.querySelectorAll('.eco-choice').length).toBe(1);
    expect([...e.doc.querySelectorAll('#ecoChoiceBody p')].map((n) => n.textContent)).toEqual(['وجئت من المنظومة بحساب third@x.sa']);
    e.key('Escape');
    expect(await b).toBe('stay');
    expect(await showEcoChoice({ email: '', mine: 'mine@x.sa' }, { win: e.win })).toBe('stay');
  });
  it('النصوص بلا شرطة، والأنماط بألوان اللوحة وهدف لمس 44، والتطبيق يسأل بعد زوال الإطار ويحمّل الصفحة بعد الدخول', () => {
    for (const x of Object.values(ECO_CHOICE_TEXT)) expect(x).not.toMatch(/[—–-]/);
    const css = read('SSPDF/src/index.css');
    expect(css).toMatch(/\.eco-choice-box button \{[^}]*min-height: 44px/);
    expect(css).toMatch(/\.eco-choice-box \{[^}]*background: var\(--eco-petrol\)/);
    expect(css).not.toMatch(/eco-choice[^{]*\{[^}]*!important/);
    const app = read('SSPDF/src/App.jsx');
    expect(app).toContain('const two = ready ? ecoChoice() : null;');
    expect(app).toContain('showEcoChoice(two).then((pick) => resolveEcoChoice(supabase, pick)).then((r) => {');
    expect(app).toContain('if (r === "ok") window.location.reload();');
    expect(app).toContain('else if (r === "stale") showEcoNotice(ECO_SWITCH_FAIL);');
    // البريد لا يمر في رابط: لا يُكتب في العنوان ولا يُقرأ منه
    expect(read('SSPDF/src/lib/ecoChoice.js')).not.toMatch(/location|history|href/);
  });
});
