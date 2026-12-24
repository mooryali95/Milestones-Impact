// @vitest-environment jsdom
// قائمة المبادرات على الخادم في الشاشة (المرحلة 1أ): الطلب يحمل الصفحة والمرحلة، والعدادات من الخادم، والتنقل بالصفحات،
// و«تنزيل كل النتائج» يطلب admin.capstones-export بالفلاتر نفسها بلا صفحة
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let reply = {};
const calls = [];
vi.mock('./leaders.js', async (orig) => ({
  ...(await orig()),
  date: (x) => String(x || ''),
  L: vi.fn((action, body, opts) => { calls.push([action, body, opts]); return Promise.resolve(typeof reply[action] === 'function' ? reply[action](body) : reply[action] ?? { success: true }); }),
}));
const toasts = [];
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast: (m) => toasts.push(m), confirm: () => Promise.resolve(true), prompt: () => Promise.resolve('') }) }));
const { default: Capstones } = await import('./screens/Capstones.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
// الفلاتر تُؤخَّر قبل الطلب (150 م ث، والبحث 300): الانتظار يتجاوزها
const flush = async () => { await act(async () => { await new Promise((r) => setTimeout(r, 320)); }); for (let i = 0; i < 8; i += 1) await act(async () => { await Promise.resolve(); }); };
const STAGES = { not_started: 3, card: 1, chapters: 2, submitted: 120, returned: 0, accepted: 0, sponsor: 0, approved: 4 };
const page = (body) => ({
  success: true, total: 120, page: body.page, per: body.per, counts: { stages: STAGES, flags: { no_reviewer: 2, sponsor_expired: 0 } },
  facets: { orgs: [{ id: 'o1', name: 'وزارة', n: 70 }], cohorts: [], reviewers: [] },
  rows: [{ participant_id: `p${body.page}`, full_name: `قائد ${body.page}`, organization: 'وزارة', status: 'submitted', initiative_stage: 'submitted', initiative: `مبادرة ${body.page}`, waited_days: 9 }],
});

beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); localStorage.clear(); sessionStorage.clear(); window.location.hash = '#/leaders/capstones?view=submitted'; calls.length = 0; toasts.length = 0; });
afterEach(() => { act(() => root.unmount()); host.remove(); reply = {}; });

describe('قائمة المبادرات على الخادم', () => {
  it('صفحة بالصفوف وحدها تغيّر مجموعها: العدادات القديمة لا تُدمج، ويُطلب الرد الكامل', async () => {
    let n = 120;
    reply['admin.capstones'] = (body) => ({ ...page(body), total: n, ...(body.rows_only ? { rows_only: 1, counts: undefined, facets: undefined } : { counts: { stages: { ...STAGES, submitted: n }, flags: {} } }) });
    await act(async () => root.render(<Capstones canWrite onOpen={() => {}} onPerson={() => {}} />));
    await flush();
    n = 117;
    await act(async () => [...host.querySelectorAll('[data-testid="pager"] button')].find((b) => b.textContent === 'التالي').click());
    await flush();
    const list = calls.filter(([a]) => a === 'admin.capstones');
    expect(list.at(-2)[1]).toMatchObject({ page: 2, rows_only: 1 });
    expect('rows_only' in list.at(-1)[1]).toBe(false);
    expect(host.querySelector('.cps-board-step[aria-pressed="true"]').textContent).toContain('117');
  });
  it('كتابة منذ آخر قراءة: القراءة التالية تطلب fresh من الخادم مرة واحدة', async () => {
    const { capWritten, clearCapCaches } = await import('./query-cache.js');
    clearCapCaches();
    reply['admin.capstones'] = page;
    capWritten('p9');
    await act(async () => root.render(<Capstones canWrite onOpen={() => {}} onPerson={() => {}} />));
    await flush();
    expect(calls.filter(([a]) => a === 'admin.capstones')[0][1]).toMatchObject({ fresh: 1 });
    act(() => root.unmount());
    root = createRoot(host);
    clearCapCaches();
    await act(async () => root.render(<Capstones canWrite onOpen={() => {}} onPerson={() => {}} />));
    await flush();
    expect('fresh' in calls.filter(([a]) => a === 'admin.capstones').at(-1)[1]).toBe(false);
  });
  it('قراءة fresh فشلت: يعود العلم، فالقراءة التالية تطلب fresh أيضًا', async () => {
    const { capWritten, clearCapCaches } = await import('./query-cache.js');
    clearCapCaches();
    reply['admin.capstones'] = { success: false, message: 'شبكة' };
    capWritten('p9');
    await act(async () => root.render(<Capstones canWrite onOpen={() => {}} onPerson={() => {}} />));
    await flush();
    expect(calls.filter(([a]) => a === 'admin.capstones')[0][1]).toMatchObject({ fresh: 1 });
    act(() => root.unmount());
    root = createRoot(host);
    clearCapCaches();
    reply['admin.capstones'] = page;
    await act(async () => root.render(<Capstones canWrite onOpen={() => {}} onPerson={() => {}} />));
    await flush();
    expect(calls.filter(([a]) => a === 'admin.capstones').at(-1)[1]).toMatchObject({ fresh: 1 });
    act(() => root.unmount());
    root = createRoot(host);
    clearCapCaches();
    await act(async () => root.render(<Capstones canWrite onOpen={() => {}} onPerson={() => {}} />));
    await flush();
    expect('fresh' in calls.filter(([a]) => a === 'admin.capstones').at(-1)[1]).toBe(false);
  });
  it('الطلب الأول بالمرحلة الافتراضية والصفحة الأولى، والعدادات من الخادم، والتالي يطلب الصفحة الثانية', async () => {
    reply['admin.capstones'] = page;
    await act(async () => root.render(<Capstones canWrite onOpen={() => {}} onPerson={() => {}} />));
    await flush();
    const list = calls.filter(([a]) => a === 'admin.capstones');
    expect(list[0][1]).toMatchObject({ stage: 'submitted', page: 1, per: 50 });
    // المرحلة من «مراحل المبادرات» وحدها (توحيد الفلاتر): لا مراحل في صف العروض السريعة
    const pressed = host.querySelector('.cps-board-step[aria-pressed="true"]');
    expect(pressed.textContent).toContain('120');
    expect(host.querySelector('.flt-presets')).toBeNull();
    expect(host.querySelector('[data-testid="pager"]').textContent).toContain('صفحة 1 من 3');
    expect(host.querySelector('td[data-col="waited"]').textContent).toBe('9 أيام');
    await act(async () => [...host.querySelectorAll('[data-testid="pager"] button')].find((b) => b.textContent === 'التالي').click());
    await flush();
    // صفحة أخرى للفلاتر نفسها: الصفوف وحدها، والعدادات من الرد السابق
    expect(calls.filter(([a]) => a === 'admin.capstones').at(-1)[1]).toMatchObject({ stage: 'submitted', page: 2, rows_only: 1 });
    expect(host.querySelector('tr[data-row="p2"]')).not.toBeNull();
  });
  it('«تنزيل كل النتائج (n)» يطلب التنزيل من الخادم بالفلاتر نفسها بلا صفحة', async () => {
    reply['admin.capstones'] = page;
    reply['admin.capstones-export'] = { success: true, rows: [], total: 120, truncated: false };
    await act(async () => root.render(<Capstones canWrite onOpen={() => {}} onPerson={() => {}} />));
    await flush();
    const btn = host.querySelector('[data-testid="export-all"]');
    expect(btn.textContent).toBe('تنزيل كل النتائج (120)');
    await act(async () => btn.click());
    await flush();
    const ex = calls.find(([a]) => a === 'admin.capstones-export');
    expect(ex[1]).toMatchObject({ stage: 'submitted' });
    expect('page' in ex[1] || 'per' in ex[1]).toBe(false);
  });
  it('تنزيل مقصوص عند السقف ينبّه بأن الملف جزئي', async () => {
    reply['admin.capstones'] = page;
    reply['admin.capstones-export'] = { success: true, rows: [{ participant_id: 'p1' }], total: 2500, truncated: true, cap: 2000 };
    await act(async () => root.render(<Capstones canWrite onOpen={() => {}} onPerson={() => {}} />));
    await flush();
    await act(async () => host.querySelector('[data-testid="export-all"]').click());
    await flush();
    expect(toasts.some((t) => t.includes('2000') && t.includes('2500'))).toBe(true);
  });
  it('خطأ الشبكة في التنزيل لا يعلّق الزر', async () => {
    reply['admin.capstones'] = page;
    reply['admin.capstones-export'] = () => Promise.reject(new Error('net'));
    await act(async () => root.render(<Capstones canWrite onOpen={() => {}} onPerson={() => {}} />));
    await flush();
    await act(async () => host.querySelector('[data-testid="export-all"]').click());
    await flush();
    expect(host.querySelector('[data-testid="export-all"]').textContent).toBe('تنزيل كل النتائج (120)');
    expect(toasts.length).toBe(1);
  });
  it('رد متأخر لطلب أقدم لا يكتب فوق الأحدث، وتغيير فلتر يعيد الصفحة الأولى', async () => {
    let release;
    reply['admin.capstones'] = (b) => (b.page === 2 ? new Promise((res) => { release = () => res(page(b)); }) : page(b));
    await act(async () => root.render(<Capstones canWrite onOpen={() => {}} onPerson={() => {}} />));
    await flush();
    await act(async () => [...host.querySelectorAll('[data-testid="pager"] button')].find((b) => b.textContent === 'التالي').click());
    await flush();
    const all = [...host.querySelectorAll('.flt-preset')].find((b) => b.getAttribute('aria-pressed') !== 'true');
    await act(async () => all.click());
    await flush();
    expect(calls.filter(([a]) => a === 'admin.capstones').at(-1)[1]).toMatchObject({ page: 1 });
    await act(async () => release());
    await flush();
    expect(host.querySelector('tr[data-row="p2"]')).toBeNull();
    expect(host.querySelector('tr[data-row="p1"]')).not.toBeNull();
  });
  it('توحيد الفلاتر 3: المرحلة من «مراحل المبادرات» ترفع حالة البطاقة، والرقاقة «البطاقة: …» تلخص المفعّل، والتنبيهات صف منفصل', async () => {
    window.location.hash = '#/leaders/capstones?view=card&card=returned';
    reply['admin.capstones'] = page;
    await act(async () => root.render(<Capstones canWrite onOpen={() => {}} onPerson={() => {}} />));
    await flush();
    expect(calls.filter(([a]) => a === 'admin.capstones')[0][1]).toMatchObject({ stage: 'card', card: 'returned' });
    const chips = [...host.querySelectorAll('.flt-chip')].map((c) => c.textContent);
    expect(chips).toEqual(expect.arrayContaining(['البطاقة×', 'البطاقة: معادة×']));
    expect(host.querySelector('[data-testid="cap-flags"]').textContent).toContain('ضمن الفلاتر الحالية');
    expect(host.querySelector('select[aria-label="حالة البطاقة"]')).toBeNull();
    await act(async () => host.querySelector('.cps-board-step[data-stage="chapters"]').click());
    await flush();
    const last = calls.filter(([a]) => a === 'admin.capstones').at(-1)[1];
    expect(last).toMatchObject({ stage: 'chapters' });
    expect(last.card).toBeUndefined();
  });
  it('الطلب الجاري يُلغى حين تتغير الفلاتر قبل رده', async () => {
    let n = 0;
    reply['admin.capstones'] = (b) => (n++ === 0 ? page(b) : b.page === 2 ? new Promise(() => {}) : page(b));
    await act(async () => root.render(<Capstones canWrite onOpen={() => {}} onPerson={() => {}} />));
    await flush();
    await act(async () => [...host.querySelectorAll('[data-testid="pager"] button')].find((b) => b.textContent === 'التالي').click());
    await flush();
    const pending = calls.filter(([a]) => a === 'admin.capstones').at(-1);
    expect(pending[1]).toMatchObject({ page: 2 });
    await act(async () => host.querySelector('.cps-board-step[data-stage="approved"]').click());
    await flush();
    expect(pending[2].signal.aborted).toBe(true);
    expect(calls.filter(([a]) => a === 'admin.capstones').at(-1)[1]).toMatchObject({ stage: 'approved', page: 1 });
  });
  it('صفحة بعد الأخيرة في الرابط تنتقل إلى آخر صفحة', async () => {
    window.location.hash = '#/leaders/capstones?page=5';
    reply['admin.capstones'] = (b) => (b.page > 3 ? { ...page(b), rows: [] } : page(b));
    await act(async () => root.render(<Capstones canWrite onOpen={() => {}} onPerson={() => {}} />));
    await flush();
    expect(calls.filter(([a]) => a === 'admin.capstones').at(-1)[1]).toMatchObject({ page: 3 });
    expect(host.querySelector('tr[data-row="p3"]')).not.toBeNull();
  });
});
