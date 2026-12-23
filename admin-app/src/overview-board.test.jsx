// @vitest-environment jsdom
// صف نتائج الدفعة وقائمة التعثر وطابور الخبراء في بيوتها: التحليل العام، والمتوقفون، والخبراء (تصور لوحة الإدارة 2026-12-14، والرئيسية 2026-12-23): العرض وحده،
// «لم يُقس بعد» بدل الصفر، وكل خلية رابط إلى مصدرها، والتذكير الجماعي admin.remind-stuck لما على المشارك وحده، والقارئ بلا تذكير
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let reply = {};
const calls = [];
vi.mock('./leaders.js', async (orig) => ({
  ...(await orig()),
  L: vi.fn((action, body) => { calls.push([action, body]); return Promise.resolve(reply[action] ?? { success: true }); }),
}));
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast: () => {}, confirm: () => Promise.resolve(true), prompt: () => Promise.resolve('') }) }));
let phoneOn = false;
vi.mock('./mobile-ui.js', async (orig) => ({ ...(await orig()), usePhoneUi: () => phoneOn }));
const { default: StuckScreen, CohortBoard, ExpertBacklog, SCORECARD_HREF } = await import('./screens/OverviewBoard.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
const flush = async () => { for (let i = 0; i < 8; i += 1) await act(async () => { await Promise.resolve(); }); };
const row = (id, extra = {}) => ({ cohort_id: id, name: `دفعة ${id}`, org: 'جهة', members: 5, stage: 'enrolled', stage_ar: 'بدأت دفعته', completion: { pct: 80, late: 1, members: 5 },
  initiatives: { submitted: 3, approved: 1 }, impact: null, rater: null, attendance: null, stuck: 2, ...extra });
const S = (id, reason, extra = {}) => ({ participant_id: id, name: `قائد ${id}`, cohort_id: 'c1', cohort: 'دفعة c1', reason, days: 4, owner: reason === 'approval' ? 'admin' : 'participant', remindable: reason !== 'approval', ...extra });

beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); calls.length = 0; });
afterEach(() => { act(() => root.unmount()); host.remove(); reply = {}; phoneOn = false; window.location.hash = ''; });

describe('صف نتائج الدفعة', () => {
  it('لا يُرسم شيء بلا دفعات ولا متعثرين (الرد الفارغ لا يغير شكل المكتب)', async () => {
    await act(async () => root.render(<CohortBoard />));
    await flush();
    expect(host.textContent).toBe('');
  });
  it('«لم يُقس بعد» بدل الصفر، وكل خلية رابط إلى مصدرها', async () => {
    reply['admin.scorecard'] = { success: true, cohorts: [row('c1'), row('c2', { impact: { delta: 4.5, n: 3 }, rater: { delta: -1, n: 2 }, attendance: { pct: 90, held: 2 }, stuck: 0 })], stuck: [S('p1', 'profile')], stuck_total: 1 };
    await act(async () => root.render(<CohortBoard />));
    await flush();
    const c1 = host.querySelector('tr[data-cohort="c1"]');
    expect(c1.querySelector('[data-k="impact"]').textContent).toBe('لم يُقس بعد');
    expect(c1.querySelector('[data-k="rater"]').textContent).toBe('لم يُقس بعد');
    expect(c1.querySelector('[data-k="impact"]').textContent).not.toMatch(/\b0\b/);
    expect(c1.querySelector('[data-k="stage"] a').getAttribute('href')).toBe(SCORECARD_HREF.stage('c1'));
    expect(c1.querySelector('[data-k="completion"] a').getAttribute('href')).toBe('#/leaders/progress?cohort=c1');
    expect(c1.querySelector('[data-k="attendance"] a').getAttribute('href')).toBe('#/leaders/activities?cohort=c1');
    // عدد المتعثرين يفتح قسم «المتوقفون» على دفعته
    expect(c1.querySelector('[data-k="stuck"] a').getAttribute('href')).toBe('#/leaders/stuck?cohort=c1');
    const c2 = host.querySelector('tr[data-cohort="c2"]');
    expect(c2.querySelector('[data-k="impact"]').textContent).toContain('+4.5 نقطة');
    expect(c2.querySelector('[data-k="rater"]').textContent).toContain('-1 نقطة');
    expect(c2.querySelector('[data-k="attendance"]').textContent).toBe('90%');
  });
});

describe('قائمة التعثر والتذكير الجماعي', () => {
  const data = { success: true, cohorts: [row('c1')], stuck: [S('p1', 'profile'), S('p2', 'approval'), S('p3', 'assessment_todo', { cohort_id: 'c2' })], stuck_total: 3 };
  it('ما على الإدارة بلا خانة اختيار، والمحدد يُذكَّر بمعرّفاته', async () => {
    reply['admin.scorecard'] = data;
    reply['admin.remind-stuck'] = { success: true, sent: 1, skipped: {} };
    await act(async () => root.render(<StuckScreen canWrite />));
    await flush();
    const rows = host.querySelectorAll('.sc-stuck-table tbody tr');
    expect(rows.length).toBe(3);
    expect(host.querySelector('tr[data-reason="approval"] input')).toBeNull();
    await act(async () => host.querySelector('tr[data-reason="profile"] input').click());
    const btn = [...host.querySelectorAll('button')].find((b) => b.textContent.startsWith('ذكّر المحددين'));
    expect(btn.textContent).toBe('ذكّر المحددين (1)');
    await act(async () => btn.click());
    await flush();
    expect(calls.find(([a]) => a === 'admin.remind-stuck')[1]).toEqual({ participant_ids: ['p1'] });
    expect(host.textContent).toContain('أُرسل 1');
  });
  it('اختيار السبب يذكّر أصحابه كلهم بقرار الخادم، والرابط بدفعة يصفّي القائمة عليها', async () => {
    window.location.hash = '#/leaders/stuck?cohort=c1';
    reply['admin.scorecard'] = data;
    await act(async () => root.render(<StuckScreen canWrite />));
    await flush();
    expect(host.querySelectorAll('.sc-stuck-table tbody tr').length).toBe(2);
    const sel = host.querySelectorAll('.sc-stuck-bar select')[1];
    await act(async () => { sel.value = 'profile'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
    const all = [...host.querySelectorAll('button')].find((b) => b.textContent === 'ذكّر كل أصحاب هذا السبب');
    await act(async () => all.click());
    await flush();
    expect(calls.find(([a]) => a === 'admin.remind-stuck')[1]).toEqual({ reason: 'profile', cohort_id: 'c1' });
  });
  it('القارئ يرى القائمة بلا أزرار تذكير ولا خانات', async () => {
    reply['admin.scorecard'] = data;
    await act(async () => root.render(<StuckScreen canWrite={false} />));
    await flush();
    expect(host.querySelectorAll('.sc-stuck-table input').length).toBe(0);
    expect([...host.querySelectorAll('button')].some((b) => b.textContent.startsWith('ذكّر'))).toBe(false);
  });
  it('الهاتف: عشرة صفوف أولًا ثم «و n آخرون»', async () => {
    phoneOn = true;
    reply['admin.scorecard'] = { ...data, stuck: Array.from({ length: 12 }, (_, i) => S(`p${i}`, 'profile')), stuck_total: 12 };
    await act(async () => root.render(<StuckScreen canWrite />));
    await flush();
    expect(host.querySelectorAll('.sc-stuck-table tbody tr').length).toBe(10);
    expect(host.textContent).toContain('و2 آخرون');
  });
});

describe('طابور الخبراء', () => {
  it('صف لكل خبير بالمنتظر وأقدم بند والمتجاوز، ويختفي فارغًا', async () => {
    reply['admin.expert-backlog'] = { success: true, experts: [{ id: 'e1', name: 'خبير أ', open: 3, oldest_days: 12, overdue: 2 }] };
    await act(async () => root.render(<ExpertBacklog />));
    await flush();
    const tr = host.querySelector('tr[data-expert="e1"]');
    expect(tr.textContent).toContain('خبير أ');
    expect(tr.textContent).toContain('12 يومًا');
    expect(tr.querySelector('.la-chip.bad').textContent).toBe('2');
    act(() => root.unmount());
    root = createRoot(host);
    reply['admin.expert-backlog'] = { success: true, experts: [] };
    await act(async () => root.render(<ExpertBacklog />));
    await flush();
    expect(host.textContent).toBe('');
  });
});
