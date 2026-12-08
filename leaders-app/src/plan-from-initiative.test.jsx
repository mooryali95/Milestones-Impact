// @vitest-environment jsdom
// «حوّل مبادرتك إلى خطة» في القادة: الزر يظهر بإذن الخادم وعضوية المنظومة وحدهما، والعبور يحمل الإشارة الثابتة بلا بيانات.
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import PlanFromInitiative, { linkedLine, PLAN_AR, plannerTool } from './screens/PlanFromInitiative.jsx';
import { ECO_PLAN_MARK, ecoCross } from './eco-cross.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const T = 'a'.repeat(43);
const APPS = [{ key: 'leaders', name: 'القادة', gate: 'home' }, { key: 'planner', name: 'المخطِّط', gate: 'free', url: 'https://planner.example' }];
const MEMBER = { success: true, ready: true, member: true, links: [], apps: APPS };
const asker = (answers) => vi.fn(async (a) => answers[a]);
let root, host;
const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
async function mount(props) {
  host = document.createElement('div'); document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => { root.render(<PlanFromInitiative {...props} />); });
  await tick(); await tick();
}
const button = () => host.querySelector('button');
const click = (n) => act(async () => { n.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
afterEach(async () => { if (root) await act(async () => { root.unmount(); }); root = null; host?.remove(); });

describe('أداة المخطِّط من حال المنظومة', () => {
  it('للعضو والمخطِّط مفتوح له وحده', () => {
    expect(plannerTool(MEMBER)?.key).toBe('planner');
    for (const s of [null, { ...MEMBER, member: false }, { ...MEMBER, ready: false }, { ...MEMBER, success: false }, { ...MEMBER, apps: [APPS[0]] }]) expect(plannerTool(s)).toBeNull();
  });
});

describe('الزر', () => {
  it('لا يُرسم بلا إذن الخادم، ولا يُسأل عن المنظومة قبله', async () => {
    for (const s of [undefined, { success: true, ready: false, can: false }, { success: true, ready: true, can: false, linked: false }, { success: false, linked: true }]) {
      const ask = asker({ 'eco.plan.state': s, 'eco.state': MEMBER });
      await mount({ ask });
      expect(host.innerHTML).toBe('');
      expect(ask.mock.calls.map((c) => c[0])).toEqual(['eco.plan.state']);
      await act(async () => { root.unmount(); }); root = null;
    }
  });
  it('لا يُرسم لغير عضو المنظومة', async () => {
    const ask = asker({ 'eco.plan.state': { success: true, ready: true, can: true }, 'eco.state': { ...MEMBER, member: false } });
    await mount({ ask });
    expect(ask).toHaveBeenCalledTimes(2);
    expect(host.innerHTML).toBe('');
  });
  it('يُرسم بالإذن والعضوية، والضغطة تعبر إلى المخطِّط بالإشارة، والرفض يُعرض بجملته', async () => {
    const ask = asker({ 'eco.plan.state': { success: true, ready: true, can: true }, 'eco.state': MEMBER });
    const cross = vi.fn().mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false, message: 'لم يكتمل' });
    await mount({ ask, cross });
    expect(button().textContent).toBe(PLAN_AR.cta);
    await click(button()); await tick();
    expect(cross).toHaveBeenCalledTimes(1);
    expect(cross.mock.calls[0][0].key).toBe('planner');
    expect(cross.mock.calls[0][1]).toEqual({ mark: ECO_PLAN_MARK });
    expect(host.querySelector('[role="alert"]')).toBeNull();
    await click(button()); await tick();
    expect(host.querySelector('[role="alert"]').textContent).toBe('لم يكتمل');
  });
});

describe('الخطة القائمة وتقدمها (م3)', () => {
  it('السطر: بالتقدم السليم وحده، وإلا الجملة العامة', () => {
    expect(linkedLine({ pct: 42, health: 'at_risk', as_of: '2026-12-08' })).toBe('خطة مبادرتك في المخطِّط: 42% · معرّضة للتأخر');
    expect(linkedLine({ pct: 0, health: 'on_track' })).toContain('0% · على المسار');
    expect(linkedLine({ pct: 100, health: 'late' })).toContain('100% · متأخرة');
    for (const p of [null, undefined, {}, { pct: 101, health: 'late' }, { pct: -1, health: 'late' }, { pct: 4.5, health: 'late' }, { pct: 5, health: 'toString' }, { pct: '5', health: 'late' }]) expect(linkedLine(p)).toBe(PLAN_AR.linked);
  });
  it('يُعرض لصاحب الخطة مع «افتح خطتك»، والعبور عادي بلا إشارة', async () => {
    const ask = asker({ 'eco.plan.state': { success: true, ready: true, can: false, linked: true, progress: { pct: 30, health: 'on_track', as_of: '2026-12-08' } }, 'eco.state': MEMBER });
    const cross = vi.fn().mockResolvedValue({ ok: true });
    await mount({ ask, cross });
    expect(host.querySelector('[data-testid="plan-progress"]').textContent).toBe('خطة مبادرتك في المخطِّط: 30% · على المسار');
    expect(button().textContent).toBe(PLAN_AR.open);
    await click(button()); await tick();
    expect(cross.mock.calls[0][1]).toEqual({});
  });
  it('بلا ملخص منشور: الجملة العامة والرابط', async () => {
    const ask = asker({ 'eco.plan.state': { success: true, ready: true, can: false, linked: true, progress: null }, 'eco.state': MEMBER });
    await mount({ ask });
    expect(host.querySelector('[data-testid="plan-progress"]').textContent).toBe(PLAN_AR.linked);
  });
});

describe('الإشارة في العبور', () => {
  const win = (store = true) => {
    const tab = { location: { replace: vi.fn() }, document: { open() {}, write() {}, close() {}, documentElement: {} }, close: vi.fn() };
    return { tab, open: vi.fn(() => tab), location: { assign: vi.fn() }, localStorage: store ? { setItem() {} } : { setItem() { throw new Error('x'); } } };
  };
  it('العبور المباشر: تُلحق بعد «eco-go»', async () => {
    const w = win();
    await ecoCross({ key: 'planner', url: 'https://planner.example', hop: true }, { win: w, pulse: async () => {}, mark: ECO_PLAN_MARK });
    expect(w.open).toHaveBeenCalledWith('https://planner.example#eco-go=leaders&eco-plan=1', '_blank');
  });
  it('العبور بالتذكرة: تُلحق بعد التذكرة', async () => {
    const w = win();
    await ecoCross({ key: 'planner', url: 'https://planner.example' }, { win: w, mark: ECO_PLAN_MARK, ask: async () => ({ success: true, ticket: T, url: 'https://planner.example' }) });
    expect(w.tab.location.replace).toHaveBeenCalledWith(`https://planner.example/#eco=${T}&eco-plan=1`);
  });
  it('إشارة غير الثابتة تُهمل، وبلا إشارة يبقى الرابط كما كان', async () => {
    for (const mark of [undefined, 'x=1', 'eco-plan=2', '&eco=zzz']) {
      const w = win();
      await ecoCross({ key: 'planner', url: 'https://planner.example', hop: true }, { win: w, pulse: async () => {}, mark });
      expect(w.open).toHaveBeenCalledWith('https://planner.example#eco-go=leaders', '_blank');
    }
  });
  it('الإشارة هي نفسها في المخطِّط', () => {
    const f = join(process.cwd(), '..', 'planner', 'src', 'ui', 'ecoPlan.js');
    let src = null;
    try { src = readFileSync(f, 'utf8'); } catch { /* المخطِّط في مستودعه */ }
    if (src) expect(src).toContain(`ECO_PLAN_MARK = '${ECO_PLAN_MARK}'`);
    expect(ECO_PLAN_MARK).toBe('eco-plan=1');
  });
});
