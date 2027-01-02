// @vitest-environment jsdom
// البحث الشامل لا يقول «لا نتائج» لما لم يُقرأ، ويسأل الخادم عمن ليس في الفهرس، ويعرض آخر ما فُتح
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const calls = [];
let answers = {};
vi.mock('./leaders.js', async (orig) => ({
  ...(await orig()),
  L: vi.fn(async (action, body = {}) => {
    calls.push([action, body]);
    const a = answers[body.search ? `${action}?` : action];
    return typeof a === 'function' ? a(body) : a || { success: true };
  }),
}));
const { default: Palette } = await import('./Palette.jsx');
const { UIProvider } = await import('./ui.jsx');
const { clearRecent, noteRecent, recentList } = await import('./recent.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const P = (id, full_name) => ({ id, full_name, email: `${id}@x.sa` });
let host, root;
beforeEach(() => {
  calls.length = 0; clearRecent(); window.location.hash = '';
  answers = { 'admin.participants': { success: true, participants: [P('p1', 'أحمد محمد القحطاني')] } };
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); });
const flush = () => act(async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); });
const open = async () => { act(() => root.render(<UIProvider><Palette owner canWrite /></UIProvider>)); act(() => { window.dispatchEvent(new Event('mi:search')); }); await flush(); };
const type = async (v) => {
  const el = document.querySelector('.pal-in');
  act(() => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); });
  await flush();
};
const settle = async () => { await act(async () => { await new Promise((r) => setTimeout(r, 340)); }); await flush(); };
const text = () => document.querySelector('.pal').textContent;

describe('البحث الشامل', () => {
  it('الأول والعائلة يجدان الاسم الثلاثي', async () => {
    await open(); await type('احمد القحطاني');
    expect(text()).toContain('أحمد محمد القحطاني');
  });
  it('تعذّر المشاركين: يُسمّى مع إعادة المحاولة، ولا يُقال «لا نتائج»', async () => {
    answers['admin.participants'] = { success: false, message: 'x' };
    answers['admin.participants?'] = { success: false, message: 'x' };
    await open(); await type('هدى الشمري'); await settle();
    expect(text()).toContain('تعذّرت قراءة المشاركين');
    expect(text()).not.toContain('لا نتائج');
    answers['admin.participants'] = { success: true, participants: [P('p2', 'هدى الشمري')] };
    act(() => { [...document.querySelectorAll('.pal-miss button')][0].click(); });
    await flush();
    expect(text()).toContain('هدى الشمري');
    expect(text()).not.toContain('تعذّرت');
  });
  it('ليس في الفهرس: يُسأل الخادم مرة واحدة بالنص، ثم «لا نتائج» إن لم يجد', async () => {
    answers['admin.participants?'] = ({ search }) => ({ success: true, participants: search === 'ليلى' ? [P('p9', 'ليلى جديدة')] : [] });
    await open(); await type('ليلى');
    expect(text()).toContain('يبحث…');
    await settle();
    expect(text()).toContain('ليلى جديدة');
    await type('لا أحد هنا'); await settle();
    expect(text()).toContain('لا نتائج لـ«لا أحد هنا»');
    expect(calls.filter(([, b]) => b.search).length).toBe(2);
  });
  it('النتائج في مجموعات بعناوينها، والأسهم تمشي عليها بترتيب الشاشة', async () => {
    answers['admin.capstones'] = { success: true, capstones: [{ participant_id: 'p1', initiative: 'منصة حجز المواعيد', full_name: 'أحمد محمد القحطاني' }] };
    await open(); await type('احمد');
    expect([...document.querySelectorAll('.pal-group')].map((x) => x.textContent)).toEqual(['أشخاص', 'مبادرات']);
    const on = () => document.querySelector('.pal-hit.on b').textContent;
    expect(on()).toBe('أحمد محمد القحطاني');
    act(() => { document.querySelector('.pal-in').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })); });
    expect(on()).toBe('منصة حجز المواعيد');
  });
  it('آخر ما فُتح: معرّفات وحدها في المتصفح، والاسم من الفهرس', async () => {
    noteRecent('#/leaders/participants/p1'); noteRecent('#/leaders/mailcenter/routing');
    expect(sessionStorage.getItem('mi_admin_recent')).toBe('[{"kind":"participant","id":"p1"}]');
    await open();
    expect(document.querySelector('.pal-group').textContent).toBe('آخر ما فتحت');
    expect(document.querySelector('.pal-hit').textContent).toContain('أحمد محمد القحطاني');
    clearRecent(); expect(recentList()).toEqual([]);
  });
});
