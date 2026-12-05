// دخول الإدارة بعاملين (admin-api login_factors.ts): رمز البريد أولًا، ثم رمز تطبيق المصادقة حين يطلبه الخادم (need_totp).
// الشاشة ترسل الرمزين معًا في الطلب الثاني، ولا ترسل رمز التطبيق بديلًا عن رمز البريد
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

const calls = [];
vi.mock('./api.js', () => ({
  validEmail: (v) => /@/.test(v),
  call: vi.fn(async (action, body) => {
    calls.push({ action, ...body });
    if (action === 'login-send') return { success: true, message: 'أُرسل' };
    if (action === 'login-verify') {
      if (body.code !== '111111') return { success: false, message: 'الرمز غير صحيح' };
      if (!body.totp) return { success: false, code: 'need_totp', message: 'أدخل الرمز من تطبيق المصادقة لإكمال الدخول' };
      return body.totp === '222222' ? { success: true, token: 't'.repeat(40), user: { name: 'م', email: 'a@x.sa' } } : { success: false, message: 'الرمز غير صحيح' };
    }
    return { success: false };
  }),
}));
vi.mock('./passkey.js', () => ({ passkeySupported: () => false, passkeyGet: vi.fn(), passkeyCancelled: () => false }));
vi.mock('./mobile-ui.js', () => ({ usePhoneUi: () => false }));
const { default: Login } = await import('./screens/Login.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root, host;
afterEach(() => { act(() => root?.unmount()); host?.remove(); calls.length = 0; });
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const type = (el, v) => {
  const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  act(() => { set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); });
};
const submit = async (el) => { act(() => { el.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); }); await flush(); };

describe('دخول الإدارة: رمز البريد ثم رمز التطبيق', () => {
  it('يطلب رمز التطبيق بعد رمز البريد ويرسلهما معًا', async () => {
    const onSignedIn = vi.fn();
    host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
    act(() => root.render(<Login onSignedIn={onSignedIn} />));
    type(host.querySelector('#loginEmail'), 'a@x.sa');
    await submit(host);
    type(host.querySelector('#loginCode'), '111111');
    expect(host.querySelector('#loginTotp')).toBeNull();
    await submit(host);
    expect(onSignedIn).not.toHaveBeenCalled();
    const totp = host.querySelector('#loginTotp');
    expect(totp).not.toBeNull();
    expect(host.textContent).toContain('أدخل الرمز من تطبيق المصادقة لإكمال الدخول');
    // رمز تطبيق خاطئ: يُمسح وحده ويبقى رمز البريد
    type(totp, '999999');
    await submit(host);
    expect(host.querySelector('#loginCode').value).toBe('111111');
    expect(host.querySelector('#loginTotp').value).toBe('');
    type(host.querySelector('#loginTotp'), '222222');
    await submit(host);
    expect(onSignedIn).toHaveBeenCalledTimes(1);
    expect(calls.filter((c) => c.action === 'login-verify').map((c) => [c.code, c.totp])).toEqual([['111111', undefined], ['111111', '999999'], ['111111', '222222']]);
  });
});
