// @vitest-environment jsdom
// سجل رعاية الجهة في الواجهة: «ينتظرك» بالرعاية المعلقة وسببها، سطر «سجّل» بروابطه، شريط التنبيه، تبويب السجل وتصديره
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UIProvider } from './ui.jsx';
import Orgs, { orgStartTab, OrgAlert, RegisterLine, REGISTER_COLS, SponsorRegister, ORG_TABS } from './screens/Orgs.jsx';
import { reqStatus } from './screens/Payments.jsx';
import { breakdownAddsUp, contractNote, orgAlert, pendingReqText, registerChips, registerParts, seatsClosed, waitingOf } from './org-sponsor-view.js';
import { orgSponsorBreakdown } from '../../supabase/functions/leaders-api/org-sponsor.js';
import { inactiveOrgName, payStart, reqOrgOf } from './screens/Payments.jsx';

const reply = {};
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: vi.fn((action) => Promise.resolve(reply[action] || { success: false, message: 'لا رد' })) }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); sessionStorage.clear(); window.location.hash = ''; });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const render = (el) => act(() => root.render(<UIProvider>{el}</UIProvider>));

// مثال الإنتاج: «سفراء» 48 مسجلًا، 44 بمقعد، رعاية معلّقة واحدة، 3 مغطّون بغير الجهة، والعقد منتهٍ
const summary = {
  total: 48, seat_inside: 44, seat_exception: { after: 0, before: 0, over_seats: 0, total: 0 }, derived: 0,
  pending_sponsorship: 1, covered_elsewhere: 3, rejected_or_revoked: 0, other: 0,
  contract: { state: 'ended', starts: '2026-01-01', ends: '2026-11-30', seats: 60, seats_used: 44 },
  pending: { approvals: 0, sponsorship: 1 },
};
const org = { id: 'o1', name: 'سفراء', seats: 60, seats_used: 44, stats: { total: 48, pending_approval: 0 }, sponsor: summary };

describe('بطاقة الجهة', () => {
  it('«ينتظرك» يعدّ الرعاية المعلقة بسببها بدل «لا شيء ينتظرك»', () => {
    const w = waitingOf(org);
    expect(w.n).toBe(1);
    expect(w.text).toBe('طلبات رعاية معلّقة: 1 · انتهى العقد');
    expect(waitingOf({ ...org, sponsor: { ...summary, pending: { approvals: 2, sponsorship: 0 } } }).text).toBe('مسارات بانتظار اعتمادك: 2');
  });
  it('حال العقد غير الساري يُقال ولا تُعرض المقاعد الباقية متاحة', () => {
    expect(contractNote(summary)).toMatch(/^العقد منتهٍ منذ /);
    expect(seatsClosed(summary)).toBe(true);
    expect(contractNote({ ...summary, contract: { ...summary.contract, state: 'in_term' } })).toBeNull();
  });
  it('العقد القريب من نهايته يُقال في البطاقة والرأس، والمقاعد تبقى متاحة حتى ينتهي', () => {
    const near = { ...summary, contract: { ...summary.contract, state: 'in_term', seats_used: 10, ending: { ends: '2026-12-31', left: 12, stage: 30 } } };
    expect(contractNote(near)).toMatch(/^العقد ينتهي بعد 12 يومًا \(/);
    expect(orgAlert({ ...near, pending: { approvals: 0, sponsorship: 0 } }).text).toMatch(/^العقد ينتهي بعد 12 يومًا/);
    expect(seatsClosed(near)).toBe(false);
  });
  it('ما أغلقه النظام لا يُنسب إلى المشارك', () => {
    expect(reqStatus({ status: 'cancelled', decided_by: 'seats' })[0]).toBe('أُغلق: مغطّى بغير الجهة');
    expect(reqStatus({ status: 'cancelled', decided_by: 'participant' })[0]).toBe('ألغاه المشارك');
  });
  it('سطر «سجّل» يجتمع إلى المسجلين وكل جزء يفتح السجل مصفّى', () => {
    expect(breakdownAddsUp(summary)).toBe(true);
    const r = registerParts(org);
    expect(r.parts.map((p) => `${p.n} ${p.label}`)).toEqual(['44 بمقعد', '1 رعاية معلّقة', '3 مغطّون بغير الجهة']);
    render(<RegisterLine o={org} />);
    expect(host.textContent).toBe('48 مسجلًا: 44 بمقعد · 1 رعاية معلّقة · 3 مغطّون بغير الجهة');
    expect([...host.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual([
      '#/leaders/orgs/o1?tab=sponsor&cat=inside', '#/leaders/orgs/o1?tab=sponsor&cat=pending', '#/leaders/orgs/o1?tab=sponsor&cat=covered']);
  });
});

describe('صفحة الجهة', () => {
  it('شريط التنبيه بزر طلبات الرعاية مصفّاة بالجهة', () => {
    render(<OrgAlert o={org} s={summary} />);
    expect(host.textContent).toContain('العقد منتهٍ منذ');
    expect(host.textContent).toContain('طلبات رعاية معلّقة: 1');
    expect(host.querySelector('a').getAttribute('href')).toBe('#/leaders/payments?tab=requests&org=o1');
    expect(orgAlert({ ...summary, pending: { approvals: 0, sponsorship: 0 }, contract: { ...summary.contract, state: 'in_term', seats_used: 10 } })).toBeNull();
    expect(orgAlert({ ...summary, pending: { approvals: 0, sponsorship: 0 }, contract: { ...summary.contract, state: 'in_term', seats_used: 60 } }).text).toBe('المقاعد ممتلئة (60 من 60)');
  });
  it('تبويب «الرعاية» في تبويبات الجهة، ومعه روابط الرموز والمالية القديمة', () => {
    expect(ORG_TABS.map(([k]) => k)).toContain('sponsor');
    expect(['codes', 'finance', 'sponsor'].map((t) => orgStartTab(t, 'team'))).toEqual(['sponsor', 'sponsor', 'sponsor']);
    expect(orgStartTab(null, 'codes')).toBe('ready');
  });
  it('التبويب: ملخصه من المصدر نفسه، وجدوله بعلامة «محسوب»، والتصفية بالفئة من الرابط، وصفوف التصدير', () => {
    const o = { id: 'o1', seats: 2, contract_starts: '2026-01-01', contract_ends: '2026-11-30' };
    const members = [{ id: 'a', full_name: 'أحمد', created_at: '2026-02-01' }, { id: 'b', full_name: 'بدر', created_at: '2026-02-01' }, { id: 'c', full_name: 'جود', created_at: '2026-02-01' }];
    const ents = ['assessment', 'program'].flatMap((item) => [
      { participant_id: 'a', item, source: 'sponsor', organization_id: 'o1', revoked_at: null, created_at: '2026-03-01' },
      { participant_id: 'b', item, source: 'sponsor', organization_id: 'o1', revoked_at: null, created_at: '2026-12-02' },
    ]);
    const reqs = [{ participant_id: 'c', organization_id: 'o1', status: 'pending', kind: 'contract', created_at: '2026-12-05' }];
    const d = orgSponsorBreakdown({ org: o, members, ents, reqs, seatsUsed: 2, today: '2026-12-09' });
    expect(registerChips(d.summary).map((c) => c.label)).toEqual(['داخل المدة 1', 'خارج المدة 1 (بعد النهاية 1)', 'فوق المقاعد 0', 'معلّقة 1', 'مغطّون بغير الجهة 0', 'مرفوضة/مسحوبة 0']);
    render(<SponsorRegister o={{ id: 'o1', name: 'سفراء' }} d={d} onPerson={() => {}} />);
    expect(host.querySelectorAll('tbody tr').length).toBe(3);
    expect(host.textContent).toContain('محسوب');
    const b = d.rows.find((r) => r.id === 'b');
    expect(REGISTER_COLS.map((c) => c.get(b))[2]).toBe('بمقعد استثناءً');
    expect(REGISTER_COLS.find((c) => c.key === 'kind').get(b)).toBe('بعد نهاية العقد (محسوب)');
    act(() => root.unmount());
    root = createRoot(host);
    window.location.hash = '#/leaders/orgs/o1?tab=sponsor&cat=pending';
    render(<SponsorRegister o={{ id: 'o1', name: 'سفراء' }} d={d} onPerson={() => {}} />);
    expect(host.querySelectorAll('tbody tr').length).toBe(1);
    expect(host.querySelector('tbody').textContent).toContain('جود');
  });
});

describe('سطر «سجّل» في رأس ملف الجهة', () => {
  const seen = [];
  const rowOf = (id, full_name, category) => ({ id, full_name, category, created_at: '2026-02-01' });
  beforeEach(() => {
    seen.length = 0;
    Element.prototype.scrollIntoView = function scroll() { seen.push(this.id); };
    reply['admin.org'] = { success: true, org: { id: 'o1', name: 'سفراء', seats: 60 }, participants: [], funnel: { registered: 3 }, by_track: {}, by_via: {}, by_campaign: {}, by_site: {},
      sponsor: { summary, rows: [rowOf('a', 'أحمد', 'inside'), rowOf('b', 'بدر', 'covered'), rowOf('c', 'جود', 'pending')] } };
  });
  afterEach(() => { delete Element.prototype.scrollIntoView; delete reply['admin.org']; });
  const part = (cat) => host.querySelector(`.og-register a[href$="cat=${cat}"]`);
  const click = (el, init) => act(async () => { el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...init })); });
  const names = () => [...host.querySelectorAll('#org-sponsor-register tbody tr')].map((r) => r.querySelector('b')?.textContent);
  const open = async () => {
    window.location.hash = '#/leaders/orgs/o1';
    await act(async () => { root.render(<UIProvider><Orgs data={{ orgs: [org] }} orgId="o1" onOpen={() => {}} onPerson={() => {}} reload={() => {}} /></UIProvider>); });
  };
  it('الجزء يفتح تبويب الرعاية مصفّى بفئته من أي تبويب، ويغيّر الفئة والتبويب مفتوح', async () => {
    await open();
    expect(host.querySelector('#org-sponsor-register')).toBeNull();
    await click(part('covered'));
    expect(host.querySelector('#org-tab-sponsor').getAttribute('aria-selected')).toBe('true');
    expect(window.location.hash).toBe('#/leaders/orgs/o1?tab=sponsor&cat=covered');
    expect(names()).toEqual(['بدر']);
    expect(seen).toContain('org-sponsor-register');
    await click(part('pending'));
    expect(names()).toEqual(['جود']);
  });
  it('الجزء نفسه بعد مسح التصفية باليد يعيدها', async () => {
    await open();
    await click(part('covered'));
    await click(host.querySelector('#org-sponsor-register .flt-chip-clear'));
    expect(names()).toHaveLength(3);
    await click(part('covered'));
    expect(names()).toEqual(['بدر']);
  });
  it('النقر لنافذة أخرى يبقى للرابط', async () => {
    await open();
    let taken;
    const last = (e) => { taken = e.defaultPrevented; e.preventDefault(); };
    window.addEventListener('click', last);
    await click(part('covered'), { ctrlKey: true });
    window.removeEventListener('click', last);
    expect(taken).toBe(false);
    expect(host.querySelector('#org-sponsor-register')).toBeNull();
  });
});

describe('طلبات الرعاية بالجهة', () => {
  it('التبويب والجهة من الرابط، وجهة الطلب من طلبه أو من المشارك', () => {
    expect(payStart('tab=requests&org=o1')).toEqual({ tab: 'requests', org: 'o1' });
    expect(payStart('tab=nope')).toEqual({ tab: 'payments', org: '' });
    expect(reqOrgOf({ organization_id: null, participants: { organization_id: 'o2' } })).toBe('o2');
  });
});

describe('طلبات الرعاية المعلقة مقابل فئة السجل', () => {
  const org = { id: 'o1', seats: 2, contract_starts: '2026-01-01', contract_ends: '2026-11-30' };
  const both = (pid) => ['assessment', 'program'].map((item) => ({ participant_id: pid, item, source: 'sponsor', organization_id: 'o1', revoked_at: null, created_at: '2026-02-01T10:00:00Z' }));
  const reqs = ['a', 'b', 'x'].map((p) => ({ participant_id: p, organization_id: 'o1', status: 'pending', kind: 'seats', created_at: '2026-12-01' }));
  const { summary } = orgSponsorBreakdown({ org, members: [{ id: 'a' }, { id: 'b' }], ents: both('a'), reqs, seatsUsed: 1, today: '2026-12-09' });
  const o = { id: 'o1', sponsor: summary };
  // a له مقعد حي من الجهة: طلبه المعلق قديم حسمه المقعد فلا يُعد
  it('الشارة والتنبيه يسميان الطلبات ويفصلان غير المرتبطين، والسطر يعد الفئة', () => {
    expect(pendingReqText(summary.pending)).toBe('طلبات رعاية معلّقة: 2 (منها 1 غير مرتبط بالجهة)');
    expect(waitingOf(o).text).toContain('طلبات رعاية معلّقة: 2 (منها 1 غير مرتبط بالجهة) · انتهى العقد');
    expect(orgAlert(summary).text).toContain('طلبات رعاية معلّقة: 2 (منها 1 غير مرتبط بالجهة)');
    expect(registerParts(o).parts.find((p) => p.key === 'pending').n).toBe(1);
  });
  it('جهة غير نشطة في فلتر الطلبات تظهر باسمها', () => {
    expect(inactiveOrgName([{ organization_id: 'o9', participants: { organization_name: 'سفراء' } }], 'o9')).toBe('سفراء (غير نشطة)');
    expect(inactiveOrgName([], 'o9')).toBe('جهة غير نشطة (غير نشطة)');
  });
});

describe('مقاعد الجهة حين انتهى العقد، والمقعد بالإلحاق ورعايته معلقة', () => {
  const ended = { contract: { state: 'ended', ends: '2026-11-30' }, pending: { sponsorship: 3 }, pending_holding_seat: 1 };
  it('العقد منتهٍ ومقاعد باقية: لا تُمنح إلا بتمديد أو استثناء، و«لا مقاعد متاحة» حين امتلأت وحدها', async () => {
    const { closedSeatsText } = await import('./org-sponsor-view.js');
    expect(closedSeatsText({ seats: 50, seats_used: 46, sponsor: ended })).toBe('4 مقاعد لا تُمنح إلا بتمديد العقد أو استثناء');
    expect(closedSeatsText({ seats: 50, seats_used: 50, sponsor: ended })).toBe('لا مقاعد متاحة');
    expect(closedSeatsText({ seats: 50, seats_used: 10, sponsor: { contract: { state: 'in_term' } } })).toBe('');
  });
  it('التلميح وزر الحسم وحالة الصف', async () => {
    const { decideRequestsLink, rowStatusAr, seatsHint } = await import('./org-sponsor-view.js');
    expect(seatsHint(ended)).toContain('بانتظار القرار');
    expect(decideRequestsLink({ id: 'o1', sponsor: ended })).toEqual({ label: 'احسم طلبات الرعاية (3)', href: '#/leaders/payments?tab=requests&org=o1' });
    expect(decideRequestsLink({ id: 'o1', sponsor: { pending: { sponsorship: 0 } } })).toBe(null);
    expect(rowStatusAr({ category: 'pending', holds_seat: true })).toContain('يشغل مقعدًا بإلحاقه في دفعة الجهة');
    expect(rowStatusAr({ category: 'pending' })).toContain('بانتظار قرار الرعاية');
  });
});
