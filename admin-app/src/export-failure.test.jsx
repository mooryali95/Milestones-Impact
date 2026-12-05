// @vitest-environment jsdom
// تدقيق 2026-12-05: فشل التصدير (وحدة Excel لا تُحمَّل أو بناء الملف يرمي) كان يترك زر «جارٍ التصدير…» معطلًا بلا رجعة
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/lib/brand/xlsx.js', () => ({ exportWorkbook: vi.fn(() => Promise.reject(new Error('boom'))) }));
const { ExportDialog, EXPORT_FAILED } = await import('./ExportButton.jsx');
const { UIProvider } = await import('./ui.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

describe('فشل التصدير', () => {
  it('الزر يعود صالحًا، والنافذة تبقى، ورسالة تقول ما حدث', async () => {
    const onClose = vi.fn();
    act(() => root.render(<UIProvider><ExportDialog scope="t" meta={{ kind: 'X', title: 't', file: 'f' }} columns={[{ key: 'name', label: 'الاسم', get: (r) => r.name }]} sets={{ selected: [], filtered: [{ name: 'أ' }], all: [{ name: 'أ' }] }} noun="سجل" onClose={onClose} /></UIProvider>));
    const btn = host.querySelector('button[type="submit"]');
    await act(async () => { host.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); await new Promise((r) => setTimeout(r, 0)); });
    expect(btn.disabled).toBe(false);
    expect(btn.textContent).not.toContain('جارٍ التصدير');
    expect(onClose).not.toHaveBeenCalled();
    expect(host.textContent).toContain(EXPORT_FAILED);
  });
});
