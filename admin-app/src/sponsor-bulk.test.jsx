// @vitest-environment jsdom
// القرار الواحد لعدة طلبات رعاية: من جهة واحدة، وبسبب واحد، وكل طلب يمر بالقرار نفسه، ومن تعذّر يبقى معلقًا بسببه
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import SponsorBulk from './SponsorBulk.jsx';
import { bulkPlan, canPick, heldOf, runDecisions, togglePick } from './sponsor-bulk.js';
import { orgAlert } from './org-sponsor-view.js';
import { payStart } from './screens/Payments.jsx';
import { UIProvider } from './ui.jsx';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); document.body.innerHTML = ''; });

const req = (id, extra = {}) => ({ id, kind: 'contract', status: 'pending', organization_id: 'o1', exception: 'after', participants: { full_name: `مشارك ${id}` }, contract: { ends: '2026-12-12', seats: 60, used: 53 }, ...extra });

describe('المنطق', () => {
  it('لا يُحدد إلا المعلق من طلبات المقعد والعقد، ومن جهة واحدة', () => {
    const list = [req('a'), req('b'), req('c', { organization_id: 'o2' }), req('d', { kind: 'claim' }), req('e', { status: 'approved' })];
    expect(list.map(canPick)).toEqual([true, true, true, false, false]);
    expect(togglePick(['a'], list[2], list)).toEqual(['a']);
    expect(togglePick(['a'], list[1], list)).toEqual(['a', 'b']);
    expect(togglePick(['a', 'b'], list[0], list)).toEqual(['b']);
    expect(heldOf(list, 'o1')).toEqual(['a', 'b']);
  });
  it('الخطة تقول ما سيحدث، والسبب يلزم للاستثناء أو المقعد المضاف وحدهما', () => {
    expect(bulkPlan([req('a'), req('b')])).toMatchObject({ outside: 2, added: 0, needReason: true });
    const inTerm = { exception: null, contract: { seats: 60, used: 58 } };
    expect(bulkPlan([req('a', inTerm), req('b', inTerm)])).toMatchObject({ added: 0, needReason: false, lines: ['العقد ساري وفيه متسع: قبول معتاد.'] });
    const p = bulkPlan(['a', 'b', 'c'].map((i) => req(i, inTerm)));
    expect([p.added, p.needReason, p.lines]).toEqual([1, true, ['قد يُضاف إلى العقد حتى مقعد واحد.']]);
    expect(bulkPlan([req('a', { exception: null, contract: { seats: null, used: 9 } })]).added).toBe(0);
  });
  it('واحدًا بعد واحد، والتعذّر لا يوقف الباقي ويُعاد بسببه', async () => {
    const sent = []; let live = 0, max = 0;
    const call = async (a, b) => { live += 1; max = Math.max(max, live); await null; live -= 1; sent.push([a, b.id, b.approve, b.reason]); if (b.id === 'b') return { success: false, message: 'امتلأت المقاعد' }; if (b.id === 'c') throw new Error('انقطع'); return { success: true }; };
    const r = await runDecisions(call, ['a', 'b', 'c', 'd'].map((i) => req(i)), { approve: true, reason: 'تمديد' });
    expect(r).toEqual({ done: 2, failed: [{ id: 'b', name: 'مشارك b', error: 'امتلأت المقاعد' }, { id: 'c', name: 'مشارك c', error: 'انقطع' }] });
    expect(max).toBe(1);
    expect(sent[0]).toEqual(['admin.sponsor-decide', 'a', true, 'تمديد']);
  });
  it('بعد تمديد العقد يصير زر الجهة تثبيت المعلقين، ورابطه يحددهم', () => {
    const s = (state) => ({ pending: { sponsorship: 3, unlinked: 0 }, contract: { state, ends: '2026-12-12', seats: 60, seats_used: 53 } });
    expect(orgAlert(s('ended')).settle).toBeUndefined();
    expect(orgAlert(s('in_term')).settle).toBe(true);
    expect(payStart('tab=requests&org=o1&pick=1')).toEqual({ tab: 'requests', org: 'o1', pick: true });
  });
});

describe('الشريط', () => {
  const press = (t) => act(async () => { [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === t).click(); });
  it('القبول لا يُتاح قبل السبب ويقول ما بقي، ثم يؤكد بالأسماء وينفّذ', async () => {
    const calls = [], done = [];
    const rows = [req('a'), req('b')];
    act(() => root.render(<UIProvider><SponsorBulk rows={rows} orgName="سفراء" onClear={() => {}} onDone={(r) => done.push(r)} call={async (_a, b) => { calls.push(b); return { success: true }; }} /></UIProvider>));
    const main = () => [...host.querySelectorAll('button')].find((b) => b.textContent === 'اقبل المحددين');
    expect(main().disabled).toBe(true);
    expect(host.textContent).toContain('اكتب السبب لتفعيل القبول');
    expect(host.querySelectorAll('.primary').length).toBe(1);
    const ta = host.querySelector('textarea');
    act(() => { Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set.call(ta, 'العقد قيد التمديد'); ta.dispatchEvent(new Event('input', { bubbles: true })); });
    expect(main().disabled).toBe(false);
    await press('اقبل المحددين');
    expect(document.body.textContent).toContain('مشارك a، مشارك b');
    expect(calls).toEqual([]);
    await act(async () => { [...document.querySelectorAll('button')].filter((b) => b.textContent.trim() === 'اقبل المحددين').at(-1).click(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(calls.map((c) => [c.id, c.approve, c.reason])).toEqual([['a', true, 'العقد قيد التمديد'], ['b', true, 'العقد قيد التمديد']]);
    expect(done).toEqual([{ done: 2, failed: [] }]);
  });
});
