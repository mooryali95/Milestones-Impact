// @vitest-environment jsdom
// شاشة جدول التقدم الموحد: الدفعة والتصفية في الرابط، والعرض الجاهز يُطلب من الخادم، و«المزيد» بالمؤشر، والتنزيل من النقطة نفسها
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let reply = {};
const calls = [];
vi.mock('./leaders.js', async (orig) => ({
  ...(await orig()),
  date: (x) => String(x || ''),
  L: vi.fn((action, body) => { calls.push([action, body]); return Promise.resolve(typeof reply[action] === 'function' ? reply[action](body) : reply[action] ?? { success: true }); }),
}));
const wrote = [];
vi.mock('../../src/lib/brand/xlsx.js', () => ({ exportWorkbook: vi.fn((meta, head, body) => { wrote.push({ meta, head, body }); return Promise.resolve(); }) }));
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast: () => {}, confirm: () => Promise.resolve(true), prompt: () => Promise.resolve('') }) }));
const { default: ProgressTable } = await import('./screens/ProgressTable.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
const flush = async () => { for (let i = 0; i < 8; i += 1) await act(async () => { await Promise.resolve(); }); };
const R = (id) => ({ participant_id: id, name: `قائد ${id}`, organization: 'جهة أ', state: 'late', progress: 40, late: true, days: 5, card_state: 'approved', doc_status: 'draft', doc_state: 'draft', doc_label: 'مسودة', derived: true, readiness: 60, ready: false, readiness_reason: 'الجاهزية 60% وتلزم 80%.', last_active_at: '2026-12-01' });
const page = (body) => ({ success: true, members: 60, total: 60, per: 50, counts: { late: 60, card_ok_doc_not: 60, idle: 0, ready_unsent: null, complete_waiting: null },
  rows: body.export ? Array.from({ length: 60 }, (_, i) => ({ ...R(`e${i}`), email: 'x@y.sa', phone: null })) : body.cursor ? [R('p51')] : [R('p1')], next_cursor: body.cursor || body.export ? null : '1e', cohort: { id: 'c1', name: 'دفعة أ' } });

beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); window.location.hash = '#/leaders/progress?cohort=c1'; calls.length = 0; wrote.length = 0; });
afterEach(() => { act(() => root.unmount()); host.remove(); reply = {}; });

describe('جدول التقدم الموحد', () => {
  it('يفتح الدفعة من الرابط، والعرض الجاهز يُطلب ويُكتب في الرابط، والمزيد بالمؤشر، والتنزيل بأعمدة الشاشة والتواصل للكاتب', async () => {
    reply['admin.programs'] = { success: true, cohorts: [{ id: 'c1', name: 'دفعة أ' }] };
    reply['admin.progress-table'] = page;
    await act(async () => root.render(<ProgressTable canWrite onPerson={() => {}} />));
    await flush();
    const first = calls.filter(([a]) => a === 'admin.progress-table');
    expect(first[0][1]).toEqual({ cohort_id: 'c1' });
    expect(host.querySelector('tbody').textContent).toContain('قائد p1');
    expect(host.querySelector('tbody').textContent).toContain('الجاهزية 60% وتلزم 80%.');
    await act(async () => host.querySelector('[data-testid="pt-preset-late"]').click());
    await flush();
    expect(calls.filter(([a]) => a === 'admin.progress-table').at(-1)[1]).toEqual({ cohort_id: 'c1', preset: 'late' });
    expect(window.location.hash).toContain('preset=late');
    await act(async () => host.querySelector('[data-testid="pt-more"]').click());
    await flush();
    expect(calls.at(-1)[1]).toEqual({ cohort_id: 'c1', preset: 'late', cursor: '1e' });
    expect(host.querySelectorAll('tbody tr').length).toBe(2);
    await act(async () => host.querySelector('[data-testid="pt-export"]').click());
    await flush();
    await act(async () => host.querySelector('form[aria-label="تصدير Excel"]').requestSubmit());
    await flush();
    expect(calls.at(-1)[1]).toEqual({ cohort_id: 'c1', preset: 'late', export: true });
    expect(wrote[0].body.length).toBe(60);
    expect(wrote.length).toBe(1);
    expect(JSON.stringify(wrote[0].head)).toContain('حالة البطاقة');
  });
  it('من لا يكتب لا يجد التواصل خيارًا في التنزيل', async () => {
    reply['admin.programs'] = { success: true, cohorts: [] };
    reply['admin.progress-table'] = page;
    await act(async () => root.render(<ProgressTable canWrite={false} />));
    await flush();
    await act(async () => host.querySelector('[data-testid="pt-export"]').click());
    await flush();
    await act(async () => host.querySelector('form[aria-label="تصدير Excel"]').requestSubmit());
    await flush();
    expect(JSON.stringify(wrote[0].head)).not.toContain('البريد');
  });
  it('خلية الجاهزية زر يفتح الفحوص المفتوحة لهذا العضو وحده عند الطلب، ويغلقها، ولا يعيد الطلب', async () => {
    reply['admin.programs'] = { success: true, cohorts: [] };
    reply['admin.progress-table'] = page;
    reply['admin.progress-readiness'] = (b) => ({ success: true, participant_id: b.participant_id, readiness: 60, ready_min: 80,
      required: [{ key: 'readiness', title: 'ارفع الجاهزية إلى 80% (هي الآن 60%)', detail: null }], improve: [{ key: 'check:kpi', title: 'مؤشر بلا خط أساس', detail: null }] });
    await act(async () => root.render(<ProgressTable />));
    await flush();
    expect(calls.some(([a]) => a === 'admin.progress-readiness')).toBe(false);
    const btn = host.querySelector('[data-testid="pt-ready-toggle"]');
    expect(btn.tagName).toBe('BUTTON');
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect(btn.textContent).toContain('غير جاهزة 60%');
    btn.focus();
    await act(async () => btn.click());
    await flush();
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(btn);
    const panel = host.querySelector('[data-testid="pt-checks"]');
    expect(btn.getAttribute('aria-controls')).toBe(panel.id);
    expect(panel.getAttribute('role')).toBe('region');
    expect(calls.filter(([a]) => a === 'admin.progress-readiness')).toEqual([['admin.progress-readiness', { participant_id: 'p1' }]]);
    expect(host.querySelector('[data-testid="pt-checks-required"]').textContent).toContain('ارفع الجاهزية إلى 80%');
    expect(host.querySelector('[data-testid="pt-checks-improve"]').textContent).toContain('مؤشر بلا خط أساس');
    // السبب يبقى سطرًا واحدًا في عموده
    expect(host.querySelector('td[data-label="سبب عدم الجاهزية"]').textContent).toBe('الجاهزية 60% وتلزم 80%.');
    await act(async () => btn.click());
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect(host.querySelector('[data-testid="pt-checks"]')).toBeNull();
    await act(async () => btn.click());
    await flush();
    expect(calls.filter(([a]) => a === 'admin.progress-readiness').length).toBe(1);
  });
});
