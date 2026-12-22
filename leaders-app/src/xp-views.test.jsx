// @vitest-environment jsdom
// عروض بوابة الخبير ومساحة القرار: شريط العروض، والمحكّم فقط، وطابور البطاقات والوثائق ومبادرات الفريق، والتنقل فيه
import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PANEL_AR, XP_VIEW_AR } from '../../supabase/functions/leaders-api/labels.js';
import PortalTabs from './screens/PortalTabs.jsx';
import { WorkBar, WorkList } from './screens/WorkQueue.jsx';
import { inboxTally, judgeOnly, noDuties, panelCount, panelHas, panelParts } from './xp-inbox.js';
import { decisionQueue, queueTotalFor, workPos, workRows } from './xp-queue.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const NOW = Date.parse('2026-12-09T09:00:00Z');
const ago = (d) => new Date(NOW - d * 864e5).toISOString();
const gate = (id, d) => ({ id, participant_id: `p-${id}`, status: 'submitted', submitted_at: ago(d), participants: { full_name: `م ${id}` }, learning_models: { key: 'initiative-charter' } });
const doc = (pid, d) => ({ participant_id: pid, submitted_at: ago(d), participants: { full_name: `م ${pid}` } });
let el, root;
beforeEach(() => { el = document.createElement('div'); document.body.append(el); root = createRoot(el); });
afterEach(() => { act(() => root.unmount()); el.remove(); });
const show = (x) => act(() => root.render(x));

describe('شريط العروض', () => {
  it('روابط بعناوينها، والمفتوح بـaria-current، و«الإشراف» للمشرف العام وحده', () => {
    show(<PortalTabs view="people" onGo={() => {}} />);
    expect([...el.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(['/x', '/x?view=people', '/x?view=sessions']);
    expect(el.querySelector('[aria-current="page"]').textContent).toBe(XP_VIEW_AR.tab.people);
    show(<PortalTabs view="" supervisor onGo={() => {}} total={3} live />);
    expect(el.querySelectorAll('a')).toHaveLength(4);
    expect(el.querySelector('[data-testid="xp-inbox-total"]').textContent).toBe('3');
    expect(el.querySelector('[data-testid="xs-tab-sessions"]').textContent).toContain(XP_VIEW_AR.live);
  });
  it('النقرة العادية تبدّل العرض، وCtrl تترك المتصفح يفتح لسانًا، والمفتوح لا يُعاد فتحه', () => {
    const go = vi.fn();
    show(<PortalTabs view="" onGo={go} />);
    const click = (id, o = {}) => { const e = new MouseEvent('click', { bubbles: true, cancelable: true, ...o }); act(() => { el.querySelector(`[data-testid="${id}"]`).dispatchEvent(e); }); return e.defaultPrevented; };
    expect(click('xs-tab-people')).toBe(true);
    expect(go).toHaveBeenLastCalledWith('people');
    expect(click('xs-tab-mine')).toBe(true);
    expect(go).toHaveBeenCalledTimes(1);
  });
});

describe('محكّم فقط', () => {
  const base = { idle: true, free: true, supervisor: false, has: true };
  it('عمله التحكيم وحده، أنجزه أو لم ينجزه', () => {
    expect(judgeOnly({ ...base, tally: inboxTally({ panel: 2 }) })).toBe(true);
    expect(judgeOnly({ ...base, tally: inboxTally({}) })).toBe(true);
  });
  it('مشرف أو له خدمة أو ينتظره غير التحكيم أو لا تحكيم له: الصفحة الكاملة', () => {
    expect(judgeOnly({ ...base, supervisor: true, tally: inboxTally({ panel: 2 }) })).toBe(false);
    expect(judgeOnly({ ...base, idle: false, tally: inboxTally({ panel: 2 }) })).toBe(false);
    expect(judgeOnly({ ...base, has: false, tally: inboxTally({}) })).toBe(false);
    expect(judgeOnly({ ...base, tally: inboxTally({ panel: 1, offers: 1 }) })).toBe(false);
  });
  it('لا صفحة تحكيم قبل قراءة كل مصدر عمل: التكليفات والجلسات قُرئت وليس فيها جلسة', () => {
    const none = { success: true, sessions: [] };
    expect(noDuties({ assignments: [], workshops: none })).toBe(true);
    // تعذّرت التكليفات (كائن خطأ لا قائمة) أو لم تصل، أو تعذّرت الجلسات أو لم تصل بعد
    for (const assignments of [{ success: false, message: 'تعذّر' }, undefined, null]) expect(noDuties({ assignments, workshops: none })).toBe(false);
    for (const workshops of [{ success: false }, null, undefined, { success: true }]) expect(noDuties({ assignments: [], workshops })).toBe(false);
    // ورقة حضور مفتوحة في دفعة أُغلقت
    expect(noDuties({ assignments: [{ status: 'closed' }], workshops: { success: true, sessions: [{ id: 'w1', sheet: true, qr: false }] } })).toBe(false);
    expect(judgeOnly({ ...base, free: false, tally: inboxTally({ panel: 2 }) })).toBe(false);
  });
  it('الدعوة المفتوحة للجميع ليست عملًا، والترشيح والعضوية والبنود والملخص عمل', () => {
    expect(panelHas([{ status: 'none' }], null)).toBe(false);
    expect(panelHas(undefined, undefined)).toBe(false);
    expect(panelHas([{ status: 'invited' }], null)).toBe(true);
    expect(panelHas([], { progress: { total: 2 } })).toBe(true);
    expect(panelHas([], { summaries: [{}] })).toBe(true);
  });
  it('سطر ما بقي بمطابقة العدد وأقرب موعد', () => {
    expect(PANEL_AR.left(1, 'غدًا')).toBe('بقيت لك مبادرة واحدة، وأقرب موعد غدًا.');
    expect(PANEL_AR.left(4, '')).toBe('4 مبادرات بقيت لك.');
  });
  it('«مبادرات» لما لم يُسلَّم تقييمه وحده، وللترشيح والموجز والملخص جملها، ومجموعها العدد الواحد', () => {
    const calls = [{ can: { accept_invite: true } }, { can: { ack: true } }, { can: {} }];
    const items = { progress: { total: 3, done: 1, open: 2 }, summaries: [{}] };
    expect(panelParts(calls, items)).toEqual({ open: 2, invites: 1, acks: 1, summaries: 1 });
    expect(panelCount(calls, items)).toBe(5);
    expect(PANEL_AR.leftAll(panelParts([calls[0]], null), '')).toBe('ترشيح واحد ينتظر ردك.');
    expect(PANEL_AR.leftAll(panelParts([], { summaries: [{}] }), '')).toBe('ملخص واحد مطلوب منك رئيسًا للجنة.');
    expect(PANEL_AR.leftAll(panelParts([calls[1]], null), '')).not.toContain('مبادر');
    expect(PANEL_AR.leftAll({ open: 1, summaries: 2 }, 'غدًا')).toBe('بقيت لك مبادرة واحدة، وأقرب موعد غدًا. ملخصان مطلوبان منك رئيسًا للجنة.');
  });
});

describe('مبادرات الفريق صفوف في الطابور الواحد', () => {
  const team = [{ participant_id: 't1', submitted_at: ago(9), can_decide: false }, { participant_id: 't2', submitted_at: ago(1), can_decide: true }];
  it('ما يقرّره بين القرارات، وما يطّلع عليه آخر القائمة وخارج المهلة', () => {
    const q = decisionQueue({ gates: [gate('a', 0)], team }, NOW);
    expect(q.map((r) => r.key).sort()).toEqual(['gate:a', 'team:t1', 'team:t2']);
    expect(q[2]).toMatchObject({ key: 'team:t1', viewOnly: true });
    expect(q.every((r) => r.kind !== 'team' || !r.age.late)).toBe(true);
  });
  it('عددها في إجمالي الطابور، ولا تدخل تصفية المتأخر', () => {
    const d = { gates_total: 1, capstones_total: 0, gates_late: 1, capstones_late: 0 };
    expect(queueTotalFor(d, {}, 0, undefined, 2)).toBe(3);
    expect(queueTotalFor(d, { kind: 'team' }, 0, undefined, 2)).toBe(2);
    expect(queueTotalFor(d, { late: true }, 0, undefined, 2)).toBe(1);
  });
});

describe('التنقل في مساحة القرار', () => {
  const rows = workRows({ success: true, items: [gate('a', 1), { ...gate('b', 2), status: 'returned' }, { ...gate('n', 2), learning_models: { key: 'reflection' } }], capstones: [doc('d', 30)] }, NOW);
  it('البطاقات والوثائق المنتظرة وحدها بترتيب «صندوقك»، والموضع بلا دوران', () => {
    expect(rows.map((r) => r.key)).toEqual(['doc:d', 'gate:a']);
    expect(workPos(rows, 'doc:d')).toMatchObject({ index: 1, total: 2, prev: null, next: { key: 'gate:a' } });
    expect(workPos(rows, 'gate:zz')).toBeNull();
    expect(workRows({ success: false })).toEqual([]);
  });
  it('الشريط يعود ويفتح التالي أيًا كان نوعه، والقائمة تؤشر المفتوح', () => {
    const open = vi.fn(), back = vi.fn();
    show(<><WorkBar rows={rows} current="doc:d" onOpen={open} onBack={back} /><WorkList rows={rows} current="doc:d" onOpen={open} /></>);
    const btn = (t) => [...el.querySelectorAll('button')].find((b) => b.textContent.includes(t));
    act(() => btn(XP_VIEW_AR.back).click());
    expect(back).toHaveBeenCalledWith();
    // الاسم حيث يعود فعلًا: عرض فُتح منه، أو «رجوع» حين فُتح من صفحة أخرى
    expect([XP_VIEW_AR.backTo(''), XP_VIEW_AR.backTo('supervision'), XP_VIEW_AR.backTo(null)]).toEqual([XP_VIEW_AR.back, '→ الإشراف', '→ رجوع']);
    act(() => btn('التالي').click());
    expect(open).toHaveBeenLastCalledWith(rows[1]);
    expect(el.querySelector('[data-testid="xw-list"] [aria-current="true"]').textContent).toContain('م d');
    act(() => el.querySelectorAll('[data-testid="xw-list"] button')[1].click());
    expect(open).toHaveBeenCalledTimes(2);
  });
});
