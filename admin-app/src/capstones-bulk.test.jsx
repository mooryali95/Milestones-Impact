// @vitest-environment jsdom
// الإجراءات الجماعية في قائمة المبادرات (المرحلة 5، قرار المالك 4): التحديد، و«تحديد كل نتائج الفلتر» يرسل الفلاتر لا المعرّفات،
// والمعاينة قبل التأكيد، والتنفيذ بدفعات حتى next_offset=null، وقائمة ما تعذّر و«أعد المحاولة للفاشلة» بمعرّفاتها وحدها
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
const { default: Capstones, ReviewerPanel, reviewerAr } = await import('./screens/Capstones.jsx');
const { bulkConfirmAr, runBulk } = await import('../../supabase/functions/leaders-api/capstone-bulk.js');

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

describe('الإجراءات الجماعية', () => {
  it('تحديد صفين ثم «اعتمد المحددة»: معاينة بالمعرّفات، تأكيد بالأسماء والمستثنى، تنفيذ، ثم إعادة المحاولة للفاشلة وحدها', async () => {
    reply['admin.capstones'] = page;
    reply['admin.capstones-bulk'] = (b) => (b.dry
      ? { success: true, count: b.ids.length, eligible: b.ids.length, names: b.ids.map((x) => `اسم ${x}`), skipped: [] }
      : { success: true, done: b.ids.length - 1, failed: [{ id: 'p2', name: 'قائد 2', error: 'تعذّر الآن' }], batch_id: 'b1', next_offset: null, total: b.ids.length });
    await act(async () => root.render(<Capstones canWrite onOpen={() => {}} onPerson={() => {}} />));
    await flush();
    const picks = host.querySelectorAll('[data-testid="bulk-pick"]');
    await act(async () => { picks[0].click(); });
    await act(async () => { picks[1].click(); });
    expect(host.querySelector('[data-testid="bulk-count"]').textContent).toBe('مبادرتان محددتان');
    await act(async () => host.querySelector('[data-testid="bulk-approve"]').click());
    await flush();
    const bulk = calls.filter(([a]) => a === 'admin.capstones-bulk');
    expect(bulk[0][1]).toEqual({ op: 'approve', ids: ['p1', 'p2'], dry: true });
    expect(asked[0][0]).toContain('سيُعتمد 2');
    expect(bulk[1][1]).toMatchObject({ op: 'approve', ids: ['p1', 'p2'], dry: false, offset: 0 });
    expect(host.querySelector('[data-testid="bulk-failed"]').textContent).toContain('قائد 2');
    await act(async () => host.querySelector('[data-testid="bulk-retry"]').click());
    await flush();
    expect(calls.filter(([a]) => a === 'admin.capstones-bulk').at(-2)[1]).toEqual({ op: 'approve', ids: ['p2'], dry: true });
  });

  it('«تحديد كل نتائج الفلتر (120)» يرسل الفلاتر لا المعرّفات', async () => {
    reply['admin.capstones'] = page;
    reply['admin.capstones-bulk'] = (b) => (b.dry ? { success: true, count: 120, eligible: 0, names: [], skipped: [] } : { success: true });
    await act(async () => root.render(<Capstones canWrite onOpen={() => {}} onPerson={() => {}} />));
    await flush();
    await act(async () => host.querySelector('[data-testid="bulk-select-all"]').click());
    expect(host.querySelector('[data-testid="bulk-count"]').textContent).toBe('120 مبادرة محددة');
    await act(async () => host.querySelector('[data-testid="bulk-approve"]').click());
    await flush();
    const dry = calls.find(([a]) => a === 'admin.capstones-bulk')[1];
    expect(dry.ids).toBeUndefined();
    expect(dry.filters).toMatchObject({ stage: 'accepted' });
  });

  it('القارئ للقراءة وحدها لا يرى التحديد', async () => {
    reply['admin.capstones'] = page;
    await act(async () => root.render(<Capstones canWrite={false} onOpen={() => {}} onPerson={() => {}} />));
    await flush();
    expect(host.querySelector('[data-testid="bulk-pick"]')).toBeNull();
  });

  it('runBulk يكرر بـbatch_id وnext_offset حتى ينتهي ويجمع التعذر، وbulkConfirmAr', async () => {
    const seen = [];
    const call = async (b) => { seen.push(b); return b.offset === 0 ? { success: true, done: 50, failed: [], batch_id: 'B', next_offset: 50, total: 70 } : { success: true, done: 19, failed: [{ id: 'x', error: 'e' }], batch_id: 'B', next_offset: null }; };
    const r = await runBulk(call, { op: 'approve', ids: ['a'] });
    expect([r.done, r.failed.length, seen.length, seen[1].batch_id, seen[1].offset]).toEqual([69, 1, 2, 'B', 50]);
    expect(bulkConfirmAr('approve', { eligible: 3, skipped: [{}, {}] })).toBe('سيُعتمد 3، ويُستثنى 2');
  });
});

describe('قفل التحديد في «كل نتائج الفلتر»', () => {
  it('مربعات الصفوف والرأس مقفلة حين يُحدد الكل، فلا يتقلص التحديد بصمت', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync('admin-app/src/screens/Capstones.jsx', 'utf8');
    expect(src).toMatch(/aria-label="تحديد صفوف هذه الصفحة" checked=\{sel\.all \|\| pageAll\} disabled=\{sel\.all\}/);
    expect(src).toMatch(/data-testid="bulk-pick" checked=\{sel\.all \|\| sel\.ids\.includes\(x\.participant_id\)\} disabled=\{sel\.all\}/);
  });
});

describe('إسناد مراجع المبادرة (قرار المالك 2026-12-04)', () => {
  const EXPERTS = { success: true, experts: [{ id: 'e1', name: 'خالد المراجع' }, { id: 'e2', name: 'منى' }] };
  const pickIn = async (sel, v) => { await act(async () => { const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set; set.call(sel, v); sel.dispatchEvent(new Event('change', { bubbles: true })); }); };

  it('«أسند مراجعًا» جماعيًا: المنتقي من المعتمدين، والمعاينة باسم المراجع، ثم «أعد إلى المراجع الافتراضي» يرسل expert_id: null', async () => {
    reply['admin.capstones'] = page;
    reply['admin.capstone-reviewer-options'] = EXPERTS;
    reply['admin.capstones-bulk'] = (b) => (b.dry
      ? { success: true, count: b.ids.length, eligible: b.ids.length, names: [], skipped: [], expert: b.expert_id ? { id: b.expert_id, name: 'خالد المراجع' } : null }
      : { success: true, done: b.ids.length, failed: [], batch_id: 'b1', next_offset: null });
    await act(async () => root.render(<Capstones canWrite onOpen={() => {}} onPerson={() => {}} />));
    await flush();
    await act(async () => { host.querySelectorAll('[data-testid="bulk-pick"]')[0].click(); });
    const sel = host.querySelector('[data-testid="bulk-bar"] select[aria-label="المراجع"]');
    expect([...sel.options].map((o) => o.textContent)).toEqual(['اختر المراجع', 'خالد المراجع', 'منى', 'أعد إلى المراجع الافتراضي']);
    await pickIn(sel, 'e1');
    const btn = [...host.querySelectorAll('[data-testid="bulk-bar"] button')].find((x) => x.textContent === 'أسند مراجعًا');
    await act(async () => btn.click());
    await flush();
    let bulk = calls.filter(([a]) => a === 'admin.capstones-bulk');
    expect(bulk[0][1]).toEqual({ op: 'assign_reviewer', ids: ['p1'], expert_id: 'e1', dry: true });
    expect(asked[0][0]).toContain('سيُسند خالد المراجع مراجعًا لـ 1');
    expect(bulk[1][1]).toMatchObject({ op: 'assign_reviewer', expert_id: 'e1', dry: false });
    await act(async () => { host.querySelectorAll('[data-testid="bulk-pick"]')[1].click(); });
    await pickIn(host.querySelector('[data-testid="bulk-bar"] select[aria-label="المراجع"]'), '__default__');
    await act(async () => [...host.querySelectorAll('[data-testid="bulk-bar"] button')].find((x) => x.textContent === 'أسند مراجعًا').click());
    await flush();
    bulk = calls.filter(([a]) => a === 'admin.capstones-bulk');
    expect(bulk.at(-2)[1]).toEqual({ op: 'assign_reviewer', ids: ['p2'], expert_id: null, dry: true });
    expect(asked.at(-1)[0]).toContain('ستُعاد إلى المراجع الافتراضي');
  });

  it('عمود المراجع: «مُسنَد: الاسم»، والافتراضي كما هو', () => {
    expect(reviewerAr({ state: 'assigned_override', name: 'خالد' })).toBe('مُسنَد: خالد');
    expect(reviewerAr({ state: 'assigned', name: 'سارة' })).toBe('سارة');
  });

  it('لوحة المراجع في صفحة المبادرة: الفعلي ومصدره والافتراضي، والإسناد والإعادة بالدالة نفسها', async () => {
    const seen = [];
    const call = (a, b) => { seen.push([a, b]); return Promise.resolve({ success: true }); };
    const r = { state: 'assigned_override', name: 'خالد المراجع', default: { state: 'assigned', name: 'سارة' } };
    let saved = 0;
    await act(async () => root.render(<ReviewerPanel id="p1" r={r} started canWrite call={call} options={EXPERTS.experts} onSaved={() => { saved += 1; }} />));
    expect(host.querySelector('[data-testid="cap-reviewer"]').textContent).toContain('مُسنَد: خالد المراجع');
    expect(host.querySelector('[data-testid="cap-reviewer-default"]').textContent).toContain('سارة');
    await pickIn(host.querySelector('[data-testid="cap-reviewer-pick"]'), 'e2');
    await act(async () => host.querySelector('[data-testid="cap-reviewer-save"]').click());
    await act(async () => host.querySelector('[data-testid="cap-reviewer-clear"]').click());
    await flush();
    expect(seen).toEqual([['admin.capstone-reviewer', { participant_id: 'p1', expert_id: 'e2' }], ['admin.capstone-reviewer', { participant_id: 'p1', expert_id: null }]]);
    expect(saved).toBe(2);
  });

  it('القارئ وحده يرى المراجع بلا تحكم، وغير المبدوءة بلا منتقٍ', async () => {
    await act(async () => root.render(<ReviewerPanel id="p1" r={{ state: 'assigned', name: 'سارة' }} started canWrite={false} options={[]} />));
    expect(host.querySelector('[data-testid="cap-reviewer-pick"]')).toBeNull();
    await act(async () => root.render(<ReviewerPanel id="p1" r={{ state: 'assigned', name: 'سارة' }} started={false} canWrite options={[]} />));
    expect(host.querySelector('[data-testid="cap-reviewer-pick"]')).toBeNull();
  });
});
