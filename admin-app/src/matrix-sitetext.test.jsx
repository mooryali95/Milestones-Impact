// @vitest-environment jsdom
// تدقيق 2026-12-05: حفظ نص واحد في «نصوص الموقع» كان يعيد التحميل بـ setEdit({}) فيمسح تعديلات النصوص الأخرى غير المحفوظة
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let server = [];
vi.mock('../../src/lib/api.js', async (orig) => ({ ...(await orig()), publicRead: vi.fn(() => Promise.resolve(server.map((x) => ({ ...x })))) }));
vi.mock('./api.js', async (orig) => ({ ...(await orig()), call: vi.fn((action, body) => { if (action === 'save-content') server = server.map((x) => (x.key === body.key ? { ...x, value: body.value } : x)); return Promise.resolve({ success: true }); }) }));
const { SiteText } = await import('./screens/Matrix.jsx');
const { UIProvider } = await import('./ui.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(() => { server = [{ key: 'a.title', value: 'أ' }, { key: 'b.title', value: 'ب' }]; host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const area = (k) => host.querySelector(`textarea[aria-label="${k}"]`);
const type = (el, v) => act(() => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); });

describe('نصوص الموقع: حفظ نص لا يمسح غيره', () => {
  it('تعديل النص الآخر غير المحفوظ يبقى بعد حفظ الأول', async () => {
    act(() => root.render(<UIProvider><SiteText canWrite /></UIProvider>));
    await flush();
    type(area('a.title'), 'أ جديد');
    type(area('b.title'), 'ب لم يُحفظ');
    const saveA = area('a.title').parentElement.querySelector('.btn-sm.primary');
    await act(async () => { saveA.click(); });
    await flush();
    expect(area('a.title').value).toBe('أ جديد');
    expect(area('a.title').parentElement.querySelector('.btn-sm.primary')).toBeNull();
    expect(area('b.title').value).toBe('ب لم يُحفظ');
    expect(area('b.title').parentElement.querySelector('.btn-sm.primary')).not.toBeNull();
  });
});
