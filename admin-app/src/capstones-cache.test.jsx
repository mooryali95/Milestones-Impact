// @vitest-environment jsdom
// سرعة قائمة المبادرات وصفحتها (المرحلة أ): الفلاتر المتتابعة طلب واحد بالأخير، والعودة من المبادرة بلا طلب ولا وميض،
// والتنقل للتالية يُبقي الحالية ظاهرة بشريط تقدم لا دوّار صفحة كاملة
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let reply = {};
const calls = [];
vi.mock('./leaders.js', async (orig) => ({
  ...(await orig()),
  date: (x) => String(x || ''),
  L: vi.fn((action, body) => { calls.push([action, body]); const v = typeof reply[action] === 'function' ? reply[action](body) : reply[action] ?? { success: true }; return v instanceof Promise ? v : Promise.resolve(v); }),
}));
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast: () => {}, confirm: () => Promise.resolve(true), prompt: () => Promise.resolve('') }) }));
const { default: Capstones } = await import('./screens/Capstones.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
const wait = (ms) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const ticks = async () => { for (let i = 0; i < 8; i += 1) await act(async () => { await Promise.resolve(); }); };
const STAGES = { not_started: 0, card: 0, chapters: 0, submitted: 3, returned: 0, accepted: 0, sponsor: 0, approved: 0 };
const page = (body) => ({
  success: true, total: 3, page: body.page, per: body.per, counts: { stages: STAGES, flags: {} },
  facets: { orgs: [], cohorts: [], reviewers: [] },
  rows: ['p1', 'p2', 'p3'].map((id) => ({ participant_id: id, full_name: `قائد ${id} ${body.sort || ''}`, status: 'submitted', initiative_stage: 'submitted', initiative: id })),
});
const listCalls = () => calls.filter(([a]) => a === 'admin.capstones').length;

beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); localStorage.clear(); sessionStorage.clear(); window.location.hash = '#/leaders/capstones?view=submitted'; calls.length = 0; });
afterEach(() => { act(() => root.unmount()); host.remove(); reply = {}; });

describe('سرعة المبادرات', () => {
  it('تغييرات فلتر متتابعة سريعة: طلب واحد بالأخير', async () => {
    reply['admin.capstones'] = page;
    await act(async () => root.render(<Capstones canWrite onOpen={() => {}} onPerson={() => {}} />));
    await ticks();
    const before = listCalls();
    const sel = host.querySelector('[data-testid="cap-group"]');
    for (const v of ['org', 'cohort', 'reviewer']) {
      await act(async () => { sel.value = v; sel.dispatchEvent(new Event('change', { bubbles: true })); });
      await wait(40);
    }
    await wait(200); await ticks();
    const after = calls.filter(([a]) => a === 'admin.capstones').slice(before);
    expect(after).toHaveLength(1);
    expect(after[0][1]).toMatchObject({ group: 'reviewer' });
  });

  it('فتح مبادرة ثم العودة: القائمة باقية بلا طلب جديد، والصف المفتوح مركَّز', async () => {
    reply['admin.capstones'] = page;
    reply['admin.capstone'] = { success: false, message: 'تعذّر' };
    const el = (capId) => <Capstones canWrite capId={capId} onOpen={() => {}} onPerson={() => {}} />;
    await act(async () => root.render(el(undefined)));
    await ticks();
    const n = listCalls();
    await act(async () => host.querySelector('tr[data-row="p2"]').click());
    await act(async () => root.render(el('p2')));
    await ticks();
    expect(host.querySelector('section.la-card').hidden).toBe(true);
    await act(async () => root.render(el(undefined)));
    await ticks();
    expect(listCalls()).toBe(n);
    expect(host.querySelector('.spinner')).toBeNull();
    expect(host.querySelector('section.la-card').hidden).toBe(false);
    expect(document.activeElement?.getAttribute('data-row')).toBe('p2');
  });

  it('التالية لم تصل: الحالية ظاهرة بشريط تقدم لا دوّار، وطلب واحد لها', async () => {
    let release;
    reply['admin.capstone'] = (b) => (b.participant_id === 'p1' ? { success: false, message: 'الأولى' } : (release ? { success: false, message: 'الثانية' } : new Promise((r) => { release = () => r({ success: false, message: 'الثانية' }); })));
    const el = (capId) => <Capstones canWrite capId={capId} onOpen={() => {}} onPerson={() => {}} />;
    await act(async () => root.render(el('p1')));
    await ticks();
    expect(host.textContent).toContain('الأولى');
    await act(async () => root.render(el('p2')));
    await ticks();
    expect(host.querySelector('.spinner')).toBeNull();
    expect(host.querySelector('[data-testid="cap-nav-progress"]')).not.toBeNull();
    expect(host.textContent).toContain('الأولى');
    await act(async () => release());
    await ticks();
    expect(host.textContent).toContain('الثانية');
    expect(host.querySelector('[data-testid="cap-nav-progress"]')).toBeNull();
    // البذرة الفاشلة لا تُحفظ، فتعيد الصفحة المحاولة مرة واحدة عند ظهورها (لا يبقى الخطأ عالقًا)
    expect(calls.filter(([a, b]) => a === 'admin.capstone' && b.participant_id === 'p2')).toHaveLength(2);
  });
});
