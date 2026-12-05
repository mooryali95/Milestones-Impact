// @vitest-environment jsdom
// «حاول مرة أخرى» في قائمة المشاركين: كان onClick={load} فيُمرَّر حدث النقر بدل نص البحث،
// فيُرسل الحدث نفسه بحثًا ({ search: <حدث> }) ولا تعود القائمة. الإصلاح: يعيد التحميل بالبحث الجاري نفسه
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const calls = [];
vi.mock('./leaders.js', async (orig) => {
  const m = await orig();
  return {
    ...m,
    L: vi.fn(async (action, body) => {
      calls.push([action, body]);
      if (action === 'admin.participants') return { success: false, message: 'تعذّر التحميل' };
      return { success: false, message: '' };
    }),
  };
});

const { default: Participants } = await import('./screens/Participants.jsx');
const { UIProvider } = await import('./ui.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(() => { calls.length = 0; host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const flush = () => act(async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); });

describe('قائمة المشاركين: إعادة المحاولة بعد الخطأ', () => {
  it('تعيد طلب القائمة بلا حدث النقر في جسم الطلب', async () => {
    await act(async () => root.render(<UIProvider><Participants orgs={[]} canWrite onOpen={() => {}} /></UIProvider>));
    await flush();
    const btn = [...host.querySelectorAll('button')].find((b) => b.textContent === 'حاول مرة أخرى');
    expect(btn).toBeTruthy();
    const before = calls.filter(([a]) => a === 'admin.participants').length;
    await act(async () => { btn.click(); });
    await flush();
    const reqs = calls.filter(([a]) => a === 'admin.participants');
    expect(reqs.length).toBe(before + 1);
    // الطلب الجديد كالأول: بلا بحث (لا حدث نقر مكان نص البحث)
    expect(reqs.at(-1)[1]).toEqual({});
  });
});
