// @vitest-environment jsdom
// الدفع في ملف المشارك: ما دفعه بمبلغه وتاريخه ورابط ملفه، وتعذّر القراءة يُقال ولا يختفي السطر
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

let answer;
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: vi.fn(async () => answer) }));
const { PersonAccess } = await import('./screens/Payments.jsx');
const { UIProvider } = await import('./ui.jsx');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const show = async () => { await act(async () => { root.render(<UIProvider><PersonAccess participantId="p1" canWrite /></UIProvider>); }); };

it('المبلغ والحالة ورابط ملف العملية، والمنتهية لا تُعرض', async () => {
  answer = { success: true, entitlements: [{ participant_id: 'p1', item: 'program', source: 'payment' }], payments: [
    { id: 'pay1', item: 'program', amount_cents: 125000, currency: 'USD', status: 'paid', mode: 'live', paid_at: '2026-12-01T09:00:00Z' },
    { id: 'pay2', item: 'program', amount_cents: 1, status: 'expired', created_at: '2026-11-01T09:00:00Z' }] };
  await show();
  const a = host.querySelectorAll('.pay-person-list a');
  expect(a).toHaveLength(1);
  expect(a[0].getAttribute('href')).toBe('#/leaders/payments/pay1');
  expect(host.textContent).toContain('$1,250');
  expect(host.textContent).toContain('مدفوع');
});
it('تعذّر القراءة: رسالة وإعادة محاولة', async () => {
  answer = { success: false, message: 'x' };
  await show();
  expect(host.querySelector('[role=alert]').textContent).toContain('تعذّرت قراءة الدفع');
  expect(host.querySelector('button').textContent).toBe('حاول مرة أخرى');
});
