// @vitest-environment jsdom
// التحديد يصل التصدير (تصور ZIP 2026-12-06، المرحلة 1)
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
const asked = [];
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast: () => {}, confirm: (m, o) => { asked.push([m, o]); return Promise.resolve(true); }, prompt: () => Promise.resolve('') }) }));
const { default: Capstones } = await import('./screens/Capstones.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
const flush = async () => { for (let i = 0; i < 10; i += 1) await act(async () => { await Promise.resolve(); }); };
const STAGES = { not_started: 0, card: 0, chapters: 0, submitted: 0, returned: 0, accepted: 120, sponsor: 0, approved: 0 };
const page = () => ({
  success: true, total: 120, page: 1, per: 50, counts: { stages: STAGES, flags: {} }, facets: { orgs: [], cohorts: [], reviewers: [] },
  rows: [1, 2, 3].map((n) => ({ participant_id: `p${n}`, full_name: `قائد ${n}`, status: 'accepted', initiative_stage: 'accepted', initiative: `مبادرة ${n}` })),
});

beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); localStorage.clear(); sessionStorage.clear(); window.location.hash = '#/leaders/capstones?view=accepted'; calls.length = 0; asked.length = 0; });
afterEach(() => { act(() => root.unmount()); host.remove(); reply = {}; });


describe('التحديد يصل زر Excel', () => {
  it('صفان محددان: الزر «(2 محدد)» والنافذة تعرض «المحدد» أولًا', async () => {
    reply['admin.capstones'] = page;
    await act(async () => root.render(<Capstones canWrite onOpen={() => {}} onPerson={() => {}} />));
    await flush();
    const picks = host.querySelectorAll('[data-testid="bulk-pick"]');
    await act(async () => { picks[0].click(); });
    await act(async () => { picks[2].click(); });
    const btn = [...host.querySelectorAll('button')].find((b) => b.textContent.startsWith('تصدير هذه الصفحة'));
    expect(btn.textContent).toBe('تصدير هذه الصفحة (2 محدد)');
    await act(async () => btn.click());
    const radios = [...document.querySelectorAll('.exp-set label')].map((l) => l.textContent);
    expect(radios[0]).toContain('(2)');
  });

  it('«تحديد كل نتائج الفلتر»: الزر يجلب كل النتائج من الخادم بالفلاتر نفسها', async () => {
    reply['admin.capstones'] = page;
    reply['admin.capstones-export'] = { success: true, rows: page().rows };
    await act(async () => root.render(<Capstones canWrite onOpen={() => {}} onPerson={() => {}} />));
    await flush();
    await act(async () => host.querySelector('[data-testid="bulk-select-all"]').click());
    const btn = [...host.querySelectorAll('button')].find((b) => b.textContent.startsWith('تصدير كل النتائج المحددة'));
    expect(btn.textContent).toBe('تصدير كل النتائج المحددة (120)');
    // لا زرين للفعل نفسه: «تنزيل كل النتائج» يختفي ما دامت كل النتائج محددة
    expect(host.querySelector('[data-testid="export-all"]')).toBeNull();
    await act(async () => btn.click());
    await flush();
    const ex = calls.find(([a]) => a === 'admin.capstones-export');
    expect(ex[1]).toMatchObject({ stage: 'accepted' });
    expect(ex[1].page).toBeUndefined();
  });
});
