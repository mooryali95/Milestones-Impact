// @vitest-environment jsdom
// «اعرض المزيد» في جدول المشاركين (قرار المالك 2026-12-21): يُرسم ROWS_STEP صفًا ثم يزيد بالطلب، والتحديد
// على ما يطابق الفلاتر كله لا على المرسوم وحده، والدفعة الصغيرة (كاليوم) بلا أي تغيير مرئي
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let count = 250, full = false;
const row = (i) => ({ id: `p${i}`, full_name: `مشارك ${i}`, email: `p${i}@example.com`, status: 'active', created_at: '2026-12-01T00:00:00Z', placements: [],
  // full: كما يرد الخادم، بخطوة كل مشارك ومرحلته
  ...(full ? { status: i % 2 ? 'registered' : 'enrolled', onboarding: { step: i % 2 ? 'profile' : 'done', label: '' }, initiative_stage: 'not_started', waiting: { who: null, verdict: { state: i % 5 ? 'none' : 'stuck', text: '' }, quiet_days: 12 } } : {}) });
vi.mock('./leaders.js', async (orig) => {
  const m = await orig();
  return { ...m, L: vi.fn(async (action) => (action === 'admin.participants'
    ? { success: true, participants: Array.from({ length: count }, (_, i) => row(i)), cohorts: [], track_titles: {} }
    : { success: false, message: '' })) };
});

const { default: Participants, ROWS_STEP } = await import('./screens/Participants.jsx');
const { UIProvider } = await import('./ui.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const flush = () => act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); });
const mount = async () => {
  await act(async () => root.render(<UIProvider><Participants orgs={[]} canWrite onOpen={() => {}} /></UIProvider>));
  await flush();
};
const rows = () => host.querySelectorAll('tr[data-pid]').length;

describe('جدول المشاركين: اعرض المزيد', () => {
  it('يرسم دفعة ثم يزيد بالطلب حتى يكتمل، ويختفي الزر عند آخر صف', async () => {
    count = 250;
    await mount();
    expect(rows()).toBe(ROWS_STEP);
    const more = () => host.querySelector('[data-testid="rows-more"] button');
    expect(host.querySelector('[data-testid="rows-more"]').textContent).toContain(`يظهر ${ROWS_STEP} من 250`);
    await act(async () => { more().click(); });
    expect(rows()).toBe(ROWS_STEP * 2);
    await act(async () => { more().click(); });
    expect(rows()).toBe(250);
    expect(host.querySelector('[data-testid="rows-more"]')).toBeNull();
  });
  it('«تحديد الكل» يحدد كل ما يطابق الفلاتر لا المرسوم وحده', async () => {
    count = 250;
    await mount();
    await act(async () => { host.querySelector('th.col-pick input').click(); });
    await act(async () => { host.querySelector('[data-testid="rows-more"] button').click(); });
    const boxes = [...host.querySelectorAll('tr[data-pid] td.col-pick input')];
    expect(boxes.length).toBe(ROWS_STEP * 2);
    expect(boxes.every((b) => b.checked)).toBe(true);
  });
  it('تحديد بعض الصفوف يُرى في مربع «تحديد الكل»، ومربع الصف داخل موضع لمس باسمه', async () => {
    count = 3;
    await mount();
    const box = host.querySelector('tr[data-pid] td.col-pick .dy-pick input');
    expect(box.getAttribute('aria-label')).toBe('تحديد مشارك 0');
    await act(async () => { box.parentElement.click(); });
    const head = host.querySelector('th.col-pick input');
    expect([box.checked, head.checked, head.indeterminate]).toEqual([true, false, true]);
  });
  it('دفعة بحجم اليوم: كل الصفوف مرسومة ولا زر', async () => {
    count = 60;
    await mount();
    expect(rows()).toBe(60);
    expect(host.querySelector('[data-testid="rows-more"]')).toBeNull();
  });
  it('ألفا مشارك: رقم المشهد مجموع المحطات، والمحطة تفتح من عُدّ فيها، و«تحديد الكل» يحدد الجميع بلا حد', async () => {
    count = 2000; full = true;
    await mount();
    full = false;
    const nums = [...host.querySelectorAll('.ppl-fig li b')].map((b) => Number(b.textContent));
    expect(nums.reduce((a, n) => a + n, 0)).toBe(2000);
    expect(host.querySelector('.stg-line').textContent).toContain('2000');
    const stop = [...host.querySelectorAll('.ppl-fig li button')][0], n = Number(stop.querySelector('b').textContent);
    await act(async () => { stop.click(); });
    await flush();
    expect(host.querySelector('.ppl-fig li button').getAttribute('aria-pressed')).toBe('true');
    await act(async () => { host.querySelector('th.col-pick input').click(); });
    expect(host.querySelector('[data-testid="picked-dock"]').textContent).toContain(String(n));
  });
});
