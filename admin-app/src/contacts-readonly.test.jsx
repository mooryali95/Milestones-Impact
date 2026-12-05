// @vitest-environment jsdom
// تدقيق 2026-12-05: جلسة الإدارة للقراءة فقط كانت تفتح الطلب فيعلّمه المؤقت مقروءًا (update-contact) فيرفضه الخادم 403،
// لأن App.jsx لم يمرر canWrite إلى <Contacts />. القراءة فقط: لا طلب كتابة عند الفتح ولا عند زر الحالة.
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const calls = [];
const ROWS = [{ id: 7, name: 'سارة الأحمد', email: 'sara@example.sa', status: 'new', product: 'MI-LEADERS', interest: 'x', created_at: '2026-12-01T10:00:00Z', message: 'مرحبا' }];
vi.mock('./api.js', async (orig) => ({ ...(await orig()), call: vi.fn((action, body) => { calls.push([action, body]); return Promise.resolve(action === 'list-contacts' ? { success: true, contacts: ROWS } : { success: true }); }) }));
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useWide: () => true }));
const { UIProvider } = await import('./ui.jsx');
const { default: Contacts, READ_AFTER_MS, READ_ONLY_AR } = await import('./screens/Contacts.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(() => { calls.length = 0; sessionStorage.clear(); localStorage.clear(); window.location.hash = '#/contacts'; host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); });

const openFirst = async (canWrite) => {
  vi.useFakeTimers();
  await act(async () => { root.render(<UIProvider><Contacts canWrite={canWrite} /></UIProvider>); await vi.advanceTimersByTimeAsync(0); });
  await act(async () => { host.querySelector('.ct-open').click(); });
  await act(async () => { await vi.advanceTimersByTimeAsync(READ_AFTER_MS + 50); });
};
const writes = () => calls.filter(([a]) => a === 'update-contact');

describe('طلبات التواصل لجلسة القراءة فقط', () => {
  it('فتح الطلب لا يعلّمه مقروءًا، وزر الحالة لا يرسل طلبًا بل يقول السبب', async () => {
    await openFirst(false);
    expect(writes()).toEqual([]);
    await act(async () => { host.querySelector('.status-btn:not(.active)').click(); });
    expect(writes()).toEqual([]);
    expect(host.textContent).toContain(READ_ONLY_AR);
  });
  it('من يكتب: التعليم بالمقروء بعد المهلة كما كان', async () => {
    await openFirst(true);
    expect(writes()).toEqual([['update-contact', { id: 7, fields: { status: 'read' } }]]);
  });
  it('App.jsx يمرر canWrite إلى شاشة التواصل', () => {
    expect(readFileSync(join(__dirname, 'App.jsx'), 'utf8')).toContain('<Contacts canWrite={canWrite} />');
  });
});
