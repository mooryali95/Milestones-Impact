// @vitest-environment jsdom
// المحاور الثلاثة في قائمة الإدارة (قرار المالك 2026-12-09): جاهزية التقديم «عند التقديم» بعد القرار، والاكتمال، و«مكتملة» بعد «معتمدة»،
// وتفصيل «البطاقة» بحالة البطاقة في الصف وشريط المراحل. والنسبة النظيفة في قائمة الصف بصلاحية نسخة المالك: لا تظهر للمدير القارئ
import React, { act } from 'react';
import { readFileSync } from 'node:fs';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const calls = [];
vi.mock('./leaders.js', async (orig) => ({
  ...(await orig()),
  date: (x) => String(x || ''),
  L: vi.fn((action, body) => { calls.push([action, body]); return Promise.resolve(action === 'admin.capstones' ? page(body) : { success: true }); }),
}));
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast: () => {}, confirm: () => Promise.resolve(true), prompt: () => Promise.resolve('') }) }));
const { default: Capstones, rowDlCopies } = await import('./screens/Capstones.jsx');
const { default: StageBoard, cardBreakdownAr } = await import('./screens/StageBoard.jsx');
const { StatsLine } = await import('./screens/CoordinatorPanel.jsx');
const { COORD_PERM_AR, VIEWER_PERM_AR } = await import('../../supabase/functions/leaders-api/labels.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const STAGES = { not_started: 0, card: 1, chapters: 0, submitted: 0, returned: 0, accepted: 0, sponsor: 0, approved: 1 };
function page(body) {
  return {
    success: true, total: 2, page: body.page, per: body.per, counts: { stages: STAGES, flags: {}, cards: { draft: 0, waiting: 1, approved: 0 } }, facets: {},
    rows: [
      { participant_id: 'p1', full_name: 'قائد أول', organization: 'وزارة', status: 'approved', initiative_stage: 'approved', initiative: 'مبادرة معتمدة', readiness: 82,
        completeness: { done: 10, total: 10, pct: 100, closing_left: 0 }, fully_complete: true },
      { participant_id: 'p2', full_name: 'قائد ثان', organization: 'هيئة', status: 'draft', initiative_stage: 'card', card_state: 'waiting', initiative: 'بطاقة', readiness: 40,
        completeness: { done: 1, total: 8, pct: 13, closing_left: 0 } },
    ],
  };
}
let host, root;
const flush = async () => { for (let i = 0; i < 8; i += 1) await act(async () => { await Promise.resolve(); }); };
async function mount(canWrite) {
  await act(async () => root.render(<Capstones canWrite={canWrite} onOpen={() => {}} onPerson={() => {}} />));
  await flush();
}
beforeEach(() => {
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
  localStorage.clear(); sessionStorage.clear(); window.location.hash = '#/leaders/capstones?view=all'; calls.length = 0;
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

describe('المحاور الثلاثة في قائمة المبادرات', () => {
  it('الجاهزية «عند التقديم» بعد القرار، والاكتمال، و«مكتملة»، وحالة البطاقة', async () => {
    await mount(true);
    const row = (pid) => host.querySelector(`tr[data-row=${pid}]`);
    // عمود «التقدم» على الحاسوب: الجاهزية بعد القرار تُقرأ ولا تُرى
    expect(row('p1').querySelector('[data-col=progress] [data-part=ready]').className).toBe('sr-only');
    expect(row('p1').querySelector('[data-testid=cap-ready-after]').title).toBe('82٪ عند التقديم');
    expect(row('p1').querySelector('[data-testid=cap-primary]').textContent).toBe('الوثيقة معتمدة');
    expect(host.querySelector('[data-testid=cap-vocab] summary').textContent).toBe('كيف تُقرأ الحالة');
    expect(row('p2').querySelector('[data-col=progress] [data-testid=cap-ready-at]')).toBeNull();
    expect(row('p1').querySelector('[data-testid=cap-row-complete]').textContent).toBe(' · مكتملة');
    expect(row('p1').querySelector('[data-col=status] [data-testid=cap-row-complete]')).toBeNull();
    expect(row('p2').querySelector('[data-testid=cap-row-complete]')).toBeNull();
    expect(row('p1').querySelector('[data-col=progress] [data-part=completeness]').textContent).toBe('10 من 10 · مكتملة');
    expect(row('p2').querySelector('[data-stage=card]').textContent).toBe('البطاقة: بانتظار الاعتماد');
    // شريط المراحل: عدد «البطاقة» كما هو، وتفصيله تحته
    expect(host.querySelector('[data-testid=stage-card-states]').textContent).toBe('البطاقة: بانتظار الاعتماد 1');
  });

  it('النسخة النظيفة في قائمة الصف: للكاتب، ولا تظهر للمدير القارئ', async () => {
    await mount(false);
    await act(async () => { host.querySelector('tr[data-row=p1] [data-testid=row-pdf]').click(); });
    expect(document.querySelectorAll('[data-testid$=-clean]')).toHaveLength(0);
    expect(document.querySelectorAll('[data-testid$=-stamped]').length).toBeGreaterThan(0);
    act(() => root.unmount()); root = createRoot(host);
    await mount(true);
    await act(async () => { host.querySelector('tr[data-row=p1] [data-testid=row-pdf]').click(); });
    expect(document.querySelectorAll('[data-testid$=-clean]').length).toBeGreaterThan(0);
  });

  it('rowDlCopies: بلا صلاحية كتابة لا نسخة نظيفة', () => {
    expect(rowDlCopies('draft', false).map((c) => c.clean)).toEqual([false]);
    expect(rowDlCopies('draft', true).map((c) => c.clean)).toEqual([false, true]);
  });
});

describe('تفصيل «البطاقة» وإحصائيات المبادرات في المعاينة', () => {
  it('شريط المراحل بلا تفصيل حين لا يرسله الخادم', () => {
    expect(cardBreakdownAr(null)).toBe('');
    expect(cardBreakdownAr({ draft: 2, waiting: 0, approved: 1 })).toBe('مسودة 2 · معتمدة 1');
    const el = document.createElement('div'); document.body.append(el);
    const r = createRoot(el);
    act(() => r.render(<StageBoard stages={STAGES} current="" onPick={() => {}} />));
    expect(el.querySelector('[data-testid=stage-card-states]')).toBeNull();
    act(() => r.unmount()); el.remove();
  });
  it('سطر الإحصاء في معاينة الإدارة: أعداد وحدها', () => {
    const el = document.createElement('div'); document.body.append(el);
    const r = createRoot(el);
    act(() => r.render(<StatsLine s={{ by_stage: { card: 2, approved: 3 }, card_states: { waiting: 2 }, approved: 3, complete: 1 }} />));
    expect(el.textContent).toContain('البطاقة 2 (بانتظار الاعتماد 2)');
    expect(el.textContent).toContain('معتمدة 3 · مكتملة بكل بنودها 1');
    act(() => r.unmount()); el.remove();
  });
  it('إذن الإحصاء يُضبط في الإدارة ولا يُذكر للمشارك في «ماذا ترى جهتك»', () => {
    expect(COORD_PERM_AR.initiative_stats[0]).toBe('إحصائيات المبادرات');
    expect('initiative_stats' in VIEWER_PERM_AR).toBe(false);
    expect(readFileSync('admin-app/src/screens/CoordinatorPanel.jsx', 'utf8')).toContain('...Object.entries(COORD_PERM_AR)');
  });
});
