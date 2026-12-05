// @vitest-environment jsdom
// القاعة: الإجابة المعلقة لصاحبها وحده (لا تُرسل باسم من دخل بعده على الجهاز نفسه)، والتحديث الدوري لا يتداخل مع تحميل جارٍ
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const calls = [];
let state;
vi.mock('./api.js', () => ({ call: vi.fn((action, body) => { calls.push([action, body]); return action === 'hall.state' ? state() : Promise.resolve({ success: true }); }) }));
vi.mock('./FirstOpen.jsx', () => ({ default: () => null }));

const { default: Hall } = await import('./screens/Hall.jsx');
const { hallPendingKey, clearHallPending, HALL_PENDING_PREFIX } = await import('./hall-pending.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root, host;
const flush = () => act(async () => { for (let i = 0; i < 5; i += 1) await new Promise((r) => setTimeout(r, 0)); });
const mount = async (el) => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); await act(async () => root.render(el)); };
beforeEach(() => { calls.length = 0; localStorage.clear(); state = () => Promise.resolve({ success: true, session: null }); });
afterEach(() => { act(() => root?.unmount()); host?.remove(); vi.useRealTimers(); });

describe('الإجابة المعلقة مربوطة بصاحبها', () => {
  it('لا تُرسل إجابة حساب آخر ولا إجابة المفتاح القديم بلا معرّف', async () => {
    localStorage.setItem(HALL_PENDING_PREFIX, JSON.stringify({ sentence_id: 's1', choice: 3 }));
    localStorage.setItem(hallPendingKey('u1'), JSON.stringify({ sentence_id: 's1', choice: 5 }));
    await mount(<Hall userId="u2" onBack={() => {}} />);
    await flush();
    expect(calls.filter(([a]) => a === 'katon.answer')).toEqual([]);
    expect(localStorage.getItem(HALL_PENDING_PREFIX)).toBeNull();
    expect(localStorage.getItem(hallPendingKey('u1'))).not.toBeNull();
  });
  it('تُرسل إجابة صاحبها نفسه بعد عودته', async () => {
    localStorage.setItem(hallPendingKey('u1'), JSON.stringify({ sentence_id: 's1', choice: 5 }));
    await mount(<Hall userId="u1" onBack={() => {}} />);
    await flush();
    expect(calls.filter(([a]) => a === 'katon.answer').map(([, b]) => b)).toEqual([{ sentence_id: 's1', choice: 5 }]);
    expect(localStorage.getItem(hallPendingKey('u1'))).toBeNull();
  });
  it('الخروج يمسح كل إجابة معلقة على الجهاز', () => {
    localStorage.setItem(HALL_PENDING_PREFIX, '{}');
    localStorage.setItem(hallPendingKey('u1'), '{}');
    localStorage.setItem(hallPendingKey('u2'), '{}');
    localStorage.setItem('mi_leaders_hall_attended', '1');
    clearHallPending();
    expect(Object.keys(localStorage)).toEqual(['mi_leaders_hall_attended']);
  });
});

describe('لا تحميلان متداخلان', () => {
  it('السؤال الدوري لا يبدأ وتحميل سابق لم يعد، والتحميل المفروض ينتظر دوره', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    let release;
    state = () => new Promise((r) => { release = () => r({ success: true, session: null }); });
    await mount(<Hall userId="u1" onBack={() => {}} />);
    expect(calls.filter(([a]) => a === 'hall.state')).toHaveLength(1);
    await act(async () => { vi.advanceTimersByTime(8000 * 3); });
    expect(calls.filter(([a]) => a === 'hall.state')).toHaveLength(1);
    state = () => Promise.resolve({ success: true, session: null });
    await act(async () => release());
    await flush();
    expect(host.textContent).toContain('لا قاعة مفتوحة');
  });
});
