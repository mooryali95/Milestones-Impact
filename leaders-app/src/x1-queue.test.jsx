// @vitest-environment jsdom
// طابور الخبير الواحد (X1/X2): الترتيب بأنواع مختلطة، والمتأخر الواحد، والعروض المستعجلة، وتعذّر العدّ، وإيقاع القاعة، وعزل السقوط
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { decisionQueue } from './xp-queue.js';
import { changeLate, inboxTally, panelLate, queueExtras, secondLate, sectionCount, splitOffers } from './xp-inbox.js';
import { todayLine } from './xp-today.js';
import { SectionBoundary } from './ErrorBoundary.jsx';
import HallControl from '../../shared/hall/HallControl.jsx';
import { POLL_MS } from '../../shared/hall/useHall.js';
import { XP_TODAY_AR } from '../../supabase/functions/leaders-api/labels.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const NOW = Date.parse('2026-12-21T12:00:00Z');
const ago = (d) => new Date(NOW - d * 864e5).toISOString();
const inH = (h) => new Date(NOW + h * 36e5).toISOString();
const card = (id, d) => ({ id, participant_id: id, submitted_at: ago(d), participants: { full_name: id } });
const change = (key, id, d) => ({ key, participant_id: id, name: id, since: ago(d), text: 'طلب' });

describe('طابور واحد بأنواع مختلطة', () => {
  it('المتأخر أولًا أيًا كان نوعه، ثم الأقرب إلى مهلته، وطلب التعديل صف بينها', () => {
    const q = decisionQueue({ gates: [card('g-new', 0), card('g-late', 4)], caps: [card('d-new', 1), card('d-late', 9)], changes: [change('card_reopen', 'c-late', 12), change('core_update', 'c-new', 0)] }, NOW);
    const firstOk = q.findIndex((r) => !r.age.late);
    expect(q.slice(0, firstOk).map((r) => r.pid).sort()).toEqual(['c-late', 'd-late', 'g-late']);
    expect(q[0].pid).toBe('c-late');
    expect(q.slice(firstOk).every((r) => !r.age.late)).toBe(true);
    expect(q.find((r) => r.pid === 'c-late')).toMatchObject({ kind: 'change', key: 'change:card_reopen:c-late' });
  });
  it('عدد القسم مجموع أنواعه، وتحت شريحة نوعٍ عددها وحدها', () => {
    const t = inboxTally({ reviews: { success: true, advisor: true, items: [], gates_counted: 5, capstones_counted: 2, read_counted: 9 }, queue: { by_key: { card_reopen: 1 } }, peers: 3, now: NOW });
    expect(sectionCount(t)).toBe(8);
    expect(sectionCount(t, 'doc')).toBe(2);
    expect(sectionCount(t, 'change')).toBe(1);
  });
});

describe('المتأخر يشمل الرأي الثاني والتحكيم', () => {
  it('الموعد بتاريخ الرياض: ما موعده اليوم ليس متأخرًا', () => {
    expect(secondLate([{ due_date: '2026-12-20' }, { due_date: '2026-12-21' }, { due_date: null }], NOW)).toBe(1);
    expect(secondLate([{ due_date: '2026-12-21' }], Date.parse('2026-12-21T21:30:00Z'))).toBe(1);
    expect(panelLate({ progress: { late: 2 } })).toBe(2);
    expect(panelLate(null)).toBe(0);
  });
  it('محكّم بلا مشاركين وله بند متأخر: الجملة لا تقول «لا شيء متأخر»', () => {
    const t = inboxTally({ panel: 3, extraLate: 1, now: NOW });
    expect(t).toMatchObject({ total: 3, late: 1, lateMixed: true });
    const { text } = todayLine({ decisions: t.total, decisionsOnly: t.decisionsOnly, late: t.late, lateMixed: t.lateMixed });
    expect(text).not.toContain('ولا شيء متأخر');
    expect(text).toContain('تجاوز مهلته');
  });
  it('متأخر طلب التعديل لا يُعدّ مرتين: رقم xp.reviews إن حمله، وإلا بند الصندوق', () => {
    const queue = { items: [change('card_reopen', 'a', 9)] };
    expect(queueExtras(queue)).toHaveLength(1);
    expect(changeLate({}, queue, NOW)).toBe(1);
    expect(changeLate({ card_reopens_late_counted: 1 }, queue, NOW)).toBe(0);
  });
  it('تعذّر العدّ يُقال، ولا يبقى «نعدّ» ولا رقم ناقص', () => {
    const l = todayLine({ decisions: 4, late: 0, failed: true });
    expect(l.failed).toBe(true);
    expect(l.text).toBe(XP_TODAY_AR.failed);
  });
});

describe('العروض', () => {
  it('ما ينتهي خلال ست ساعات وحده مستعجل، والأقرب انتهاءً أولًا في القسمين', () => {
    const s = splitOffers([{ id: 'c', expires_at: inH(30) }, { id: 'b', expires_at: inH(5) }, { id: 'a', expires_at: inH(1) }, { id: 'd' }, { id: 'e', expires_at: inH(6.1) }], NOW);
    expect(s.urgent.map((x) => x.id)).toEqual(['a', 'b']);
    expect(s.later.map((x) => x.id)).toEqual(['e', 'c', 'd']);
  });
});

let root, host;
const mount = async (el) => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); await act(async () => root.render(el)); };
afterEach(() => { act(() => root?.unmount()); host?.remove(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe('إيقاع القاعة', () => {
  const ticks = async (session) => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const call = vi.fn(() => Promise.resolve({ success: true, session, topics: [], workshops: [], teams: [], members: [], people: [] }));
    await mount(<HallControl cohortId="c1" call={call} />);
    const opened = call.mock.calls.length;
    await act(async () => { vi.advanceTimersByTime(POLL_MS.idle); });
    return [opened, call.mock.calls.length - opened];
  };
  it('بلا قاعة: سؤال كل 15 ثانية لا كل ثانيتين', async () => {
    expect(POLL_MS).toEqual({ live: 2000, idle: 15000 });
    expect(await ticks(null)).toEqual([1, 1]);
  });
});

describe('سقوط قسم', () => {
  it('يبقى جاره، ويُبلَّغ الأب، و«أعد المحاولة» يعيده', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let bad = true;
    const Part = () => { if (bad) throw new Error('x'); return <p>قسم سليم</p>; };
    const onFail = vi.fn();
    await mount(<><SectionBoundary inline title="راجع" onFail={onFail}><Part /></SectionBoundary><p>جار</p></>);
    expect(host.textContent).toContain('جار');
    expect(host.querySelector('[data-testid="section-crash"]').textContent).toContain('راجع');
    expect(onFail).toHaveBeenLastCalledWith(true);
    bad = false;
    await act(async () => host.querySelector('[data-testid="section-crash"] button').click());
    expect(host.textContent).toContain('قسم سليم');
    expect(onFail).toHaveBeenLastCalledWith(false);
  });
});
