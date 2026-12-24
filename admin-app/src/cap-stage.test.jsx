// صفحة المبادرات بالتصميم المعتمد (2026-12-24): عند من المبادرة الآن، والمشهد، والأسطر
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let reply = {};
const calls = [];
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: vi.fn((a, b) => { calls.push([a, b]); return Promise.resolve(reply[a] ?? { success: true }); }) }));
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast: () => {}, confirm: async () => true }) }));
import Capstones, { capQuery, capSort } from './screens/Capstones.jsx';
import { bigOf, riverSteps, stateOf } from './screens/CapStage.jsx';
import { clearCapCaches } from './query-cache.js';
import { facetCounts, predicates, TURN_KEYS, turnOf, turnSummary, viewQuery } from '../../supabase/functions/leaders-api/capstone-views.js';

const NOW = Date.parse('2026-12-24T09:00:00Z');
const ago = (d) => new Date(NOW - d * 864e5).toISOString();

describe('عند من المبادرة الآن', () => {
  const at = (stage, x = {}) => turnOf({ stage, ...x }, NOW);
  it('المقدَّمة عند خبيرها ما دامت في المهلة، وعندك بلا خبير ولا مشرف أو بعد ضعف المهلة', () => {
    expect(at('submitted', { at: ago(2), reviewer_id: 'e1', supervisor: true })).toBe('experts');
    expect(at('submitted', { at: ago(9), reviewer_id: 'e1', supervisor: true })).toBe('experts');
    expect(at('submitted', { at: ago(9), reviewer_id: 'e1', supervisor: false })).toBe('mine');
    expect(at('submitted', { at: ago(15), reviewer_id: 'e1', supervisor: true })).toBe('mine');
    expect(at('submitted', { at: ago(1) })).toBe('mine');
  });
  it('البطاقة المسندة إلى الفريق عندك، والمعادة وما يُكتب عند أصحابها', () => {
    expect(at('card', { card_state: 'waiting', at: ago(0), reviewer_id: 'e1', supervisor: true, review_owner: 'team' })).toBe('mine');
    expect(at('card', { card_state: 'returned', at: ago(3) })).toBe('owners');
    for (const s of ['not_started', 'chapters', 'returned']) expect(at(s)).toBe('owners');
    for (const s of ['accepted', 'sponsor']) expect(at(s)).toBe('rated');
    expect(at('approved')).toBe('approved');
  });
  const rows = [
    { participant_id: 'a', initiative_stage: 'submitted', turn: 'mine', waited_days: 12, waiting: { over: true }, org_id: 'o1' },
    { participant_id: 'b', initiative_stage: 'submitted', turn: 'mine', waited_days: 1, waiting: { over: false }, org_id: 'o2' },
    { participant_id: 'c', initiative_stage: 'submitted', turn: 'experts', waited_days: 20, waiting: { over: true }, org_id: 'o1' },
    { participant_id: 'd', initiative_stage: 'approved', turn: 'approved', org_id: 'o1' },
  ];
  it('الملخص للمجموعة كلها، والمتأخر والأقدم مما عندك وحده', () => {
    expect(turnSummary(rows)).toMatchObject({ turns: { mine: 2, experts: 1, owners: 0, rated: 0, approved: 1 }, late: 1, oldest: { id: 'a', days: 12 } });
  });
  it('عدّ التبويبات لا يتغير بالتبويب المختار ويتبع بقية الفلاتر، ومجموعها الكل', () => {
    const q = { turn: 'mine', org: 'o1' };
    const { turns } = facetCounts(rows, predicates(q), q);
    expect(turns).toEqual({ mine: 1, experts: 1, owners: 0, rated: 0, approved: 1 });
    expect(TURN_KEYS.reduce((a, k) => a + turns[k], 0)).toBe(3);
  });
  it('صفوف الخبير بلا خانة: تبويب الإدارة لا يُفرغ قائمته', () => expect(predicates({ turn: 'mine' }).turn({})).toBe(true));
  it('التبويب في الرابط وفي الطلب، والأطول انتظارًا أولًا', () => {
    expect(viewQuery('mine')).toEqual({ stage: '', flag: '', turn: 'mine' });
    expect(viewQuery('approved')).toEqual({ stage: 'approved', flag: '' });
    expect(capQuery({ view: 'mine' }, '')).toMatchObject({ turn: 'mine', page: 1 });
    expect(capSort({ view: 'mine' })).toBe('-waited');
  });
});

describe('المشهد والأسطر', () => {
  it('النهر تراكمي: لا محطة أكثر مما قبلها، والمعادة وصلت إلى الوثيقة', () => {
    expect(riverSteps({ not_started: 7, card: 10, chapters: 13, submitted: 19, returned: 4, accepted: 4, sponsor: 1, approved: 14 }).map(([, n]) => n)).toEqual([65, 55, 42, 19, 14]);
  });
  it('الرقم الكبير جواب التبويب، ولا رقم حين لا يُعرف', () => {
    expect(bigOf({ turn: 'mine', waited_days: 12, waiting: { over: true } })).toEqual({ n: 12, unit: 'يومًا في الانتظار', late: true });
    expect(bigOf({ turn: 'mine', waited_days: 0 })).toMatchObject({ n: 'اليوم', word: true });
    expect(bigOf({ turn: 'owners', completeness: { done: 9, total: 36 } })).toMatchObject({ n: '25%' });
    expect(bigOf({ turn: 'approved', score: 82 })).toEqual({ n: 82, unit: 'من 100' });
    expect(bigOf({ turn: 'owners', completeness: null })).toBeNull();
    expect(bigOf({ turn: 'approved', score: null })).toBeNull();
  });
  it('التنبيه في السطر: بلا مراجع، وتجاوز المهلة، ومهلة الراعي، والبريد', () => {
    const t = (x) => stateOf(x).notes.filter((n) => n.bad).map((n) => n.t).join('|');
    expect(t({ status: 'submitted', initiative_stage: 'submitted', turn: 'mine', reviewer: { state: 'none' }, waiting: { over: true }, mail_skipped: true })).toMatch(/تجاوز المهلة\|بلا مراجع\|.*لم يصل/);
    expect(t({ status: 'accepted', initiative_stage: 'sponsor', turn: 'rated', sponsor_state: 'expired' })).toMatch(/الراعي/);
  });
});

describe('الصفحة', () => {
  let host, root;
  const row = (id, x = {}) => ({ participant_id: id, full_name: `قائد ${id}`, organization: 'وزارة', status: 'submitted', initiative_stage: 'submitted', initiative: `مبادرة ${id}`, turn: 'mine', waited_days: 4, reviewer: { state: 'none' }, ...x });
  const counts = { stages: { submitted: 2 }, flags: { over_sla: 1 }, cards: { waiting: 3 }, turns: { mine: 2, experts: 0, owners: 0, rated: 0, approved: 0 } };
  const list = { success: true, rows: [row('p1'), row('p2', { waited_days: 1 })], total: 2, page: 1, per: 50, counts, facets: { orgs: [{ id: 'o1', name: 'وزارة' }], cohorts: [], reviewers: [] },
    summary: { stages: { submitted: 2 }, turns: counts.turns, late: 1, oldest: { id: 'p1', days: 4 } } };
  const flush = async () => { for (let i = 0; i < 6; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 40)); }); };
  const mount = async (props = {}) => { await act(async () => root.render(<Capstones canWrite onOpen={() => {}} onPerson={() => {}} {...props} />)); await flush(); };
  beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); localStorage.clear(); sessionStorage.clear(); clearCapCaches(); window.location.hash = '#/leaders/capstones'; calls.length = 0; reply = { 'admin.capstones': list, 'admin.capstone-approve-pending': { success: true, count: 0 } }; });
  afterEach(() => { act(() => root.unmount()); host.remove(); });

  it('تبدأ بما ينتظرك، وفعلها الذهبي يفتح الأقدم بسياق قائمته', async () => {
    const onOpen = vi.fn();
    await mount({ onOpen });
    expect(calls.find(([a]) => a === 'admin.capstones')[1]).toMatchObject({ turn: 'mine' });
    expect(host.querySelector('.stg-line').textContent).toBe('مبادرتان تنتظران قرارك');
    expect(host.querySelectorAll('.stg-go')).toHaveLength(1);
    await act(async () => host.querySelector('.stg-go').click());
    expect(onOpen).toHaveBeenCalledWith('p1', expect.stringContaining('mine'));
  });
  it('كل سطر يفتح مبادرته، والتحديد يُظهر الشريط، والجدول باقٍ بأعمدته ويُتذكر', async () => {
    const onOpen = vi.fn();
    await mount({ onOpen });
    expect(host.querySelectorAll('[data-testid="cap-rows"] [data-row]')).toHaveLength(2);
    await act(async () => host.querySelector('[data-row="p2"] .stg-open').click());
    expect(onOpen.mock.calls[0][0]).toBe('p2');
    await act(async () => host.querySelector('[data-row="p1"] [data-testid="bulk-pick"]').click());
    expect(host.querySelector('.cap-bulk.is-on [data-testid="bulk-count"]').textContent).toContain('مبادرة واحدة');
    await act(async () => host.querySelector('[data-testid="cap-as-table"]').click());
    expect(host.querySelector('.cps-table tr[data-row="p1"]')).not.toBeNull();
    expect(localStorage.getItem('mi_cap_table')).toBe('1');
  });
  it('لا وظيفة ضاعت: المراحل والتنبيهات وحالة البطاقة والتجميع في «تصفية» بأعدادها', async () => {
    await mount();
    await act(async () => [...host.querySelectorAll('.flt-more')].find((b) => /تصفية/.test(b.textContent)).click());
    const labels = [...host.querySelectorAll('.flt-panel select')].map((s) => s.getAttribute('aria-label'));
    for (const l of ['المرحلة أو التنبيه', 'حالة البطاقة', 'الانتظار', 'القرار', 'تجميع']) expect(labels).toContain(l);
    const text = host.querySelector('.flt-panel').textContent;
    expect(text).toContain('تجاوز المهلة (1)');
    const card = host.querySelector('.flt-panel select[aria-label="حالة البطاقة"]');
    await act(async () => { card.value = 'waiting'; card.dispatchEvent(new Event('change', { bubbles: true })); });
    await flush();
    expect(calls.filter(([a]) => a === 'admin.capstones').at(-1)[1]).toMatchObject({ stage: 'card', card: 'waiting' });
  });
  it('عرض فقط: لا تحديد ولا أفعال جماعية', async () => {
    await mount({ canWrite: false });
    expect(host.querySelector('[data-testid="bulk-pick"]')).toBeNull();
    expect(host.querySelector('.stg-go').textContent).toBe('اقرأ الأقدم');
  });
  it('تعذّر القراءة: جملته وزر الإعادة، بلا أعداد', async () => {
    reply['admin.capstones'] = { success: false, message: 'تعذّر' };
    await mount();
    expect(host.querySelector('.stg-line').textContent).toBe('تعذّرت قراءة المبادرات');
    expect(host.querySelector('.load-err button')).not.toBeNull();
  });
});
