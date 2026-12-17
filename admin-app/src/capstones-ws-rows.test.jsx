// @vitest-environment jsdom
// قائمة مساحة العمل المضغوطة (المنطقة الأولى) من صفوف الجدول نفسها بفلاترها وفرزها، لا من الرد الخام (القائمة القديمة في العميل)
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('./leaders.js', async (orig) => ({
  ...(await orig()),
  date: (x) => String(x || ''),
  L: vi.fn((action) => Promise.resolve(action === 'admin.capstones'
    ? { success: true, capstones: [
      { participant_id: 'p1', full_name: 'أ', status: 'submitted', initiative: 'مسلّمة' },
      { participant_id: 'p2', full_name: 'ب', status: 'draft', initiative: 'مسودة' },
    ] }
    : { success: false, message: 'x' })),
}));
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast: () => {}, confirm: () => Promise.resolve(true), prompt: () => Promise.resolve('') }) }));
const { default: Capstones } = await import('./screens/Capstones.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root, width;
beforeEach(() => { width = window.innerWidth; window.innerWidth = 1440; host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); localStorage.clear(); sessionStorage.clear(); window.location.hash = '#/leaders/capstones/p1'; });
afterEach(() => { act(() => root.unmount()); host.remove(); window.innerWidth = width; });

it('القائمة القديمة مفلترة على «بانتظار المراجعة»: المنطقة الأولى لا تعرض المسودة ويُعد ما فيها وحده', async () => {
  await act(async () => root.render(<Capstones canWrite capId="p1" onOpen={() => {}} onPerson={() => {}} />));
  for (let i = 0; i < 10; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
  expect(host.querySelector('[data-testid="cap-ws"]')).not.toBeNull();
  const ids = [...host.querySelectorAll('[data-ws-row]')].map((a) => a.getAttribute('data-ws-row'));
  expect(ids).toEqual(['p1']);
});
