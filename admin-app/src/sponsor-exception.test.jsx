// @vitest-environment jsdom
// القبول الاستثنائي لطلب المقعد أو العقد من «طلبات الرعاية»: السبب مطلوب، وتسمية تقول لماذا ينتظر، ولا «عدّل تاريخي العقد»
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ApproveHeld, heldWhy } from './screens/Payments.jsx';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

const req = (extra) => ({ id: 'r1', kind: 'contract', status: 'pending', contract: { starts: '2026-01-01', ends: '2026-06-30', seats: 5, used: 5 }, ...extra });
const type = (el, v) => {
  const set = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
  set.call(el, v);
  el.dispatchEvent(new Event('input', { bubbles: true }));
};

describe('heldWhy', () => {
  it('يسمي سبب الانتظار ونوع الاستثناء', () => {
    expect(heldWhy(req({ exception: 'after' })).label).toMatch(/^قبول استثنائي: العقد منتهٍ منذ .+يُوسَم خارج المدة/);
    expect(heldWhy(req({ exception: 'before' })).label).toMatch(/العقد يبدأ في/);
    expect(heldWhy(req({ kind: 'seats', exception: 'over_seats' })).label).toMatch(/ممتلئة \(5 من 5\).+فوق المقاعد/);
    expect(heldWhy(req({ exception: null })).label).toBe('');
    expect(heldWhy({ kind: null })).toBeNull();
    for (const e of ['after', 'before', 'over_seats']) expect(heldWhy(req({ exception: e })).label).not.toMatch(/عدّل تاريخي العقد/);
  });
});

describe('ApproveHeld', () => {
  it('الاستثناء لا يُرسل بلا سبب من خمسة أحرف، ثم يرسل السبب', async () => {
    const sent = [];
    act(() => root.render(<ApproveHeld x={req({ exception: 'after' })} onSubmit={(w) => { sent.push(w); }} onCancel={() => {}} />));
    const btn = host.querySelector('button[type="submit"]');
    expect(btn.textContent).toBe('اقبل استثناءً');
    expect(btn.disabled).toBe(true);
    act(() => type(host.querySelector('textarea'), 'قصر'));
    expect(btn.disabled).toBe(true);
    act(() => type(host.querySelector('textarea'), '  تمديد بانتظار العقد  '));
    expect(btn.disabled).toBe(false);
    await act(async () => { host.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(sent).toEqual(['تمديد بانتظار العقد']);
  });
  it('داخل المدة وفي العقد متسع: قبول معتاد بلا سبب', async () => {
    const sent = [];
    act(() => root.render(<ApproveHeld x={req({ exception: null })} onSubmit={(w) => { sent.push(w); }} onCancel={() => {}} />));
    expect(host.querySelector('textarea')).toBeNull();
    await act(async () => { host.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(sent).toEqual(['']);
  });
});
