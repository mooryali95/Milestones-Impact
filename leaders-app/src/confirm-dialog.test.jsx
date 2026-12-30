// المرحلة 0أ من تصور سهولة الاستخدام: التأكيد قبل القرارات نافذة من التطبيق لا نافذة المتصفح
import React, { act } from 'react';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { askConfirm } from './ConfirmDialog.jsx';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const SRC = join(process.cwd(), 'leaders-app/src');
// القاعة المشتركة (shared/hall) تُعرض في تطبيق القادة أيضًا، فتدخل في الفحص نفسه
const HALL = join(process.cwd(), 'shared/hall');
const files = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? files(join(d, f)) : [join(d, f)]));
const code = (p) => readFileSync(p, 'utf8').replace(/^\s*\/\/.*$/gm, '');

describe('لا window.confirm في تطبيق القادة', () => {
  it('لا يبقى استدعاء لنافذة المتصفح في المصدر', () => {
    const hits = [...files(SRC), ...files(HALL)].filter((p) => /\.(jsx?|tsx?)$/.test(p) && !/\.test\./.test(p))
      .filter((p) => /\b(window|globalThis)\.confirm\s*\(|(^|[^.\w])confirm\s*\(\s*[`'"]/m.test(code(p)));
    expect(hits).toEqual([]);
  });
  it('غرفة القاعة في بوابة الخبير تسأل في مكانها بلوح يحمل الفعل (hall-room.test.jsx)', () => {
    const room = readFileSync(join(SRC, 'screens/HallRoom.jsx'), 'utf8');
    expect(room).toMatch(/useHall\(\{[^}]*\bconfirm\b/);
    expect(room).toContain('role="alertdialog"');
  });
  it('الخروج مبني على اللوح المشترك', () => {
    expect(readFileSync(join(SRC, 'SignOutDialog.jsx'), 'utf8')).toContain("from './ConfirmDialog.jsx'");
  });
});

describe('askConfirm', () => {
  afterEach(() => { document.body.innerHTML = ''; });
  const open = async (o) => {
    const trigger = document.createElement('button'); document.body.appendChild(trigger); trigger.focus();
    let p; await act(async () => { p = askConfirm('يُلغى الرابط فورًا.', o); });
    return { p, trigger, dlg: document.querySelector('[role="alertdialog"]') };
  };
  it('alertdialog، والتركيز الأول على التراجع، والزر يحمل الفعل', async () => {
    const { p, trigger, dlg } = await open({ ok: 'ألغِ الرابط', danger: true });
    expect(dlg.getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement.textContent).toBe('تراجع');
    const ok = [...dlg.querySelectorAll('button')].find((b) => b.textContent === 'ألغِ الرابط');
    await act(async () => { ok.click(); });
    await expect(p).resolves.toBe(true);
    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
  it('Esc يتراجع ويعيد التركيز', async () => {
    const { p, trigger, dlg } = await open({ ok: 'أرسل' });
    await act(async () => { dlg.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    await expect(p).resolves.toBe(false);
    expect(document.activeElement).toBe(trigger);
  });
  it('Tab يدور داخلها', async () => {
    const { p, dlg } = await open({ ok: 'أرسل' });
    const [ok, no] = dlg.querySelectorAll('button');
    expect(document.activeElement).toBe(no);
    await act(async () => { dlg.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true })); });
    expect(document.activeElement).toBe(ok);
    await act(async () => { no.click(); });
    await expect(p).resolves.toBe(false);
  });
  it('فوق <dialog> مفتوح (درج «استشارة»): يُركَّب داخله فلا يقع تحت الدرج المشروط الخامل ما خارجه، ويزول بعده', async () => {
    const d = document.createElement('dialog'); d.setAttribute('open', ''); document.body.appendChild(d);
    const { p, dlg } = await open({ ok: 'امسح' });
    expect(d.contains(dlg)).toBe(true);
    await act(async () => { dlg.querySelector('.acct-sheet-cancel').click(); });
    await expect(p).resolves.toBe(false);
    expect(d.querySelector('[role="alertdialog"]')).toBeNull();
    expect(d.childElementCount).toBe(0);
  });
});
