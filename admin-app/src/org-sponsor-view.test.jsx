// @vitest-environment jsdom
// سجل رعاية الجهة في الواجهة: «ينتظرك» بالرعاية المعلقة وسببها، سطر «سجّل» بروابطه، شريط التنبيه، تبويب السجل وتصديره
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UIProvider } from './ui.jsx';
import Orgs, { orgStartTab, OrgAlert, RegisterLine, REGISTER_COLS, SponsorRegister, ORG_TABS } from './screens/Orgs.jsx';
import OrgFinance, { useOrgFinance } from './screens/OrgFinance.jsx';
import { reqStatus } from './screens/Payments.jsx';
import { breakdownAddsUp, codeUse, contractNote, exceptionKindsText, mergeSponsor, orgAlert, pendingFirst, pendingReqText, personLine, registerParts, SEAT_CELLS, seatPlan, seatsClosed, settleText, termPlan, waitingOf } from './org-sponsor-view.js';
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
    expect(exceptionKindsText(d.summary)).toBe('1 بعد نهاية العقد');
    render(<SponsorRegister o={{ id: 'o1', name: 'سفراء' }} d={d} onPerson={() => {}} />);
    expect(host.querySelectorAll('.os-ppl > li').length).toBe(3);
    // الفئات بأعدادها عوامل تصفية، ولا يظهر منها ما لا أحد فيه
    expect([...host.querySelectorAll('.flt-preset')].map((x) => x.textContent)).toEqual(['الكل3', 'معلّقة1', 'استثناء1', 'بمقعد1']);
    act(() => host.querySelector('[aria-label="تفاصيل رعاية بدر"]').click());
    expect(host.querySelector('.os-more').textContent).toContain('محسوب');
    const b = d.rows.find((r) => r.id === 'b');
    expect(REGISTER_COLS.map((c) => c.get(b))[2]).toBe('بمقعد استثناءً');
    expect(REGISTER_COLS.find((c) => c.key === 'kind').get(b)).toBe('بعد نهاية العقد (محسوب)');
    act(() => root.unmount());
    root = createRoot(host);
    window.location.hash = '#/leaders/orgs/o1?tab=sponsor&cat=pending';
    render(<SponsorRegister o={{ id: 'o1', name: 'سفراء' }} d={d} onPerson={() => {}} />);
    expect(host.querySelectorAll('.os-ppl > li').length).toBe(1);
    expect(host.querySelector('.os-ppl').textContent).toContain('جود');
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
  const names = () => [...host.querySelectorAll('#org-sponsor-register .os-ppl > li')].map((r) => r.querySelector('.os-who button')?.textContent);
  // في تبويب الرعاية نفسه حلّت عوامل التصفية بأعدادها محل سطر «سجّل»
  const view = (label) => [...host.querySelectorAll('#org-sponsor-register .flt-preset')].find((b) => b.textContent.startsWith(label));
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
    await click(view('معلّقة'));
    expect(names()).toEqual(['جود']);
  });
  it('الجزء نفسه بعد مسح التصفية باليد يعيدها', async () => {
    await open();
    await click(part('covered'));
    await click(host.querySelector('#org-sponsor-register .flt-chip-clear'));
    expect(names()).toHaveLength(3);
    await click(host.querySelector('#org-tab-team'));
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

describe('مقاعد العقد ومدته في مشهد تبويب الرعاية', () => {
  const sum = (inside, wait, state = 'in_term', more = {}) => ({ seat_inside: inside, seat_exception: { total: 0 }, pending_holding_seat: 0, pending: { sponsorship: wait, approvals: 0 }, contract: { state, seats_used: inside }, ...more });
  const count = (p, k) => p.cells.filter((c) => c === k).length;
  it('مقعد لكل خانة، والصيغة تتبع العدد', () => {
    const p = seatPlan({ seats: 30, used: 22, summary: sum(22, 2) });
    expect([count(p, 'in'), count(p, 'wait'), count(p, 'free'), p.per, p.edge]).toEqual([22, 2, 6, 1, null]);
    expect([p.words.confirmed, p.words.waiting, p.words.free]).toEqual(['مثبتًا', 'ينتظران قرارك', 'متاحة']);
    expect(seatPlan({ seats: 3, used: 1, summary: sum(1, 1) }).words).toEqual({ confirmed: 'مثبت', waiting: 'ينتظر قرارك', free: 'متاح' });
  });
  it('العدد الكبير يُجمع في خانات بعدد يُقال، ولا تختفي فئة فيها أحد', () => {
    for (const [seats, used, wait] of [[1200, 638, 2], [61, 1, 1], [9000, 8999, 1], [250000, 3, 0]]) {
      const p = seatPlan({ seats, used, summary: sum(used, wait) });
      expect(p.per).toBeGreaterThan(1);
      expect(p.cells.length).toBeLessThanOrEqual(SEAT_CELLS);
      expect(count(p, 'in')).toBeGreaterThan(0);
      expect(count(p, 'wait') > 0).toBe(wait > 0);
    }
  });
  it('من يشغل مقعدًا ورعايته معلقة منتظر لا مثبت، ومن زاد يُعد فوق المقاعد', () => {
    const p = seatPlan({ seats: 10, used: 5, summary: sum(4, 1, 'in_term', { pending_holding_seat: 1 }) });
    expect([p.confirmed, p.waiting, p.free]).toEqual([4, 1, 5]);
    const over = seatPlan({ seats: 20, used: 22, summary: sum(22, 2) });
    expect([over.over, over.free, over.edge, over.cells.length]).toEqual([2, 0, 20, 24]);
  });
  it('بلا حد مقاعد، وبلا أحد، وبعدد لم يصل: لا رقم مخترع', () => {
    expect(seatPlan({ seats: null, used: 3, summary: sum(3, 0) })).toMatchObject({ free: 0, over: 0, left: null, edge: null });
    expect(seatPlan({ seats: null, used: 0, summary: null }).cells).toEqual([]);
    expect(seatPlan({ seats: 30, used: null, summary: null })).toBeNull();
    // بلا ملخص لا يُقال «مثبت» لمن شغل مقعدًا
    expect(seatPlan({ seats: 30, used: 4, summary: null }).words.confirmed).toBe('مشغولة');
    expect(seatPlan({ seats: 30, used: 4, summary: sum(4, 0, 'ended') }).words.free).toBe('لا يُمنح الآن');
  });
  it('مدة العقد: سارية، ولم تبدأ، وانتهت، وناقصة الطرف، وبلا مدة', () => {
    const t = (starts, ends) => termPlan({ contract_starts: starts, contract_ends: ends }, null, '2026-12-26');
    expect(t('2026-10-01', '2027-09-30')).toMatchObject({ state: 'in_term', pct: 23.6, note: null });
    expect(t('2027-01-15', '2027-09-30')).toMatchObject({ state: 'before', pct: 0 });
    expect(t('2026-01-01', '2026-11-30')).toMatchObject({ state: 'ended', pct: 100 });
    expect(t('2026-10-01', null)).toMatchObject({ pct: null, starts: '2026-10-01' });
    expect(t(null, null)).toMatchObject({ state: 'none', pct: null });
    expect(t('2026-12-26', '2026-12-26').pct).toBeNull();
    expect(t('2026-10-01', '2027-01-04').note).toMatch(/^العقد ينتهي بعد 9 أيام/);
  });
  it('زر المعلقين بعددهم', () => { expect([1, 2, 3, 12].map(settleText)).toEqual(['ثبّت المعلّقة', 'ثبّت المعلّقتين', 'ثبّت المعلّقات', 'ثبّت المعلّقات']); });
});

describe('القائمة الواحدة: سجل الرعاية وقيمة كل مشارك', () => {
  const reg = [{ id: 'a', full_name: 'أحمد', category: 'inside', created_at: '2026-02-01' }, { id: 'c', full_name: 'جود', category: 'pending', created_at: '2026-01-01' }];
  const fin = [{ id: 'a', full_name: 'أحمد', value_cents: 7500, via: 'link' }, { id: 'z', full_name: 'ريم', value_cents: 7500, via: 'admin', joined: '2026-03-01' }];
  it('من وُجد في أحد الردين دون الآخر يبقى، ولا يتكرر من فيهما', () => {
    const all = mergeSponsor(reg, fin);
    expect(all.map((x) => [x.id, !!x.reg, !!x.fin])).toEqual([['a', true, true], ['c', true, false], ['z', false, true]]);
    expect(mergeSponsor(reg, null)).toHaveLength(2);
    expect(mergeSponsor(undefined, fin)).toHaveLength(2);
    expect(pendingFirst(all).map((x) => x.id)).toEqual(['c', 'a', 'z']);
  });
  it('من اعتمد الاستثناء (عنوان بريد) لا يُعرض في السطر', () => {
    const l = personLine({ reg: { category: 'exception', exception_kind: 'before', approved_by: 'admin@example.org', reason: 'طلب من الجهة', decided_at: '2026-09-24T09:00:00Z' }, fin: null });
    expect(l.status).toBe('استثناء، قبل بدء العقد');
    expect(l.note).toContain('طلب من الجهة');
    expect(Object.values(l).join(' ')).not.toContain('@');
  });
  it('تعذّر أحد الردين يُقال، والقائمة بما وصل', () => {
    const o = { id: 'o1', name: 'سفراء' };
    render(<SponsorRegister o={o} d={{ summary, rows: reg }} fin={{ success: false }} />);
    expect(host.querySelectorAll('.os-ppl > li')).toHaveLength(2);
    expect(host.querySelector('[role="status"].stg-late').textContent).toContain('لم تصل القيمة');
    act(() => root.unmount()); root = createRoot(host);
    render(<SponsorRegister o={o} d={undefined} fin={{ success: true, currency: 'USD', rows: fin }} />);
    expect(host.querySelectorAll('.os-ppl > li')).toHaveLength(2);
    expect(host.textContent).toContain('تعذّر قراءة سجل الرعاية الآن، فالقائمة بالقيمة وحدها');
    expect(host.textContent).toContain('75 USD');
  });
  it('الباقون خلف زر بعددهم، ويصلهم التركيز', async () => {
    const rows = Array.from({ length: 24 }, (_, i) => ({ id: `p${i}`, full_name: `مشارك ${i}`, category: 'inside', created_at: '2026-02-01' }));
    render(<SponsorRegister o={{ id: 'o1', name: 'سفراء' }} d={{ summary, rows }} />);
    expect(host.querySelectorAll('.os-ppl > li')).toHaveLength(8);
    await act(async () => { [...host.querySelectorAll('button')].find((b) => b.textContent === 'اعرض الباقين (16)').click(); });
    await act(async () => { await new Promise((r) => { setTimeout(r, 40); }); });
    expect(host.querySelectorAll('.os-ppl > li')).toHaveLength(24);
    expect(document.activeElement.textContent).toBe('مشارك 8');
  });
  it('الردود بلا بيانات (success وحدها) لا تُسقط التبويب ولا تكتب رقمًا', async () => {
    for (const a of ['admin.org-finance', 'admin.sponsor-codes', 'admin.org-intake']) reply[a] = { success: true };
    reply['admin.org'] = { success: true, org: { id: 'o1', name: 'سفراء' } };
    window.location.hash = '#/leaders/orgs/o1?tab=sponsor';
    await act(async () => { root.render(<UIProvider><Orgs data={{ orgs: [{ id: 'o1', name: 'سفراء' }] }} orgId="o1" onOpen={() => {}} onPerson={() => {}} reload={() => {}} /></UIProvider>); });
    const t = host.querySelector('#org-pane-sponsor, [role="tabpanel"]')?.textContent || host.textContent;
    expect(t).toContain('لم تصل أرقام القيمة');
    expect(t).toContain('تعذّر قراءة سجل الرعاية الآن');
    expect(host.textContent).toContain('لم تصل قائمة الرموز');
    expect(host.textContent).toContain('لم يصل عدد المقاعد');
    expect(host.textContent).not.toMatch(/NaN|undefined|null|0 USD/);
    for (const a of ['admin.org', 'admin.org-finance', 'admin.sponsor-codes', 'admin.org-intake']) delete reply[a];
  });
  it('البحث يجد من اعتمد والسبب، ومن لم تُثبّت قيمته لا يُقال إنه انضم إلى الرعاية', async () => {
    const rows = [{ ...reg[0], category: 'exception', exception_kind: 'after', approved_by: 'manal@example.org', decided_at: '2026-12-09T09:00:00Z' }, reg[1]];
    render(<SponsorRegister o={{ id: 'o1', name: 'سفراء' }} d={{ summary, rows }} fin={{ success: true, currency: 'USD', rows: [{ id: 'c', full_name: 'جود', value_cents: null, joined: '2026-01-01' }] }} />);
    expect(host.querySelector('.os-ppl').textContent).toMatch(/القرار 9 ديسمبر/);
    act(() => host.querySelector('[aria-label="تفاصيل رعاية جود"]').click());
    expect(host.querySelector('.os-more').textContent).toContain('تاريخ الانضمام');
    expect(host.querySelector('.os-more').textContent).toContain('لا قيمة مثبّتة');
    expect(host.querySelector('.os-more').textContent).not.toContain('انضم إلى الرعاية');
    const q = host.querySelector('input[type="search"]');
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(q, 'manal'); q.dispatchEvent(new Event('input', { bubbles: true })); });
    expect([...host.querySelectorAll('.os-who button')].map((x) => x.textContent)).toEqual(['أحمد']);
    expect(host.querySelector('.flt-status').textContent).toContain('1 من 2 مشارك');
  });
  it('مرحلة لم يصل عددها لا تُذكر، ولا يُقال «لا شهادة» بلا عدد', () => {
    const at = (kpis) => { render(<OrgFinance d={{ success: true, currency: 'USD', org: { name: 'سفراء', contract_cents: 7500 }, kpis, rows: [] }} />); return host.textContent; };
    const t = at({ value_cents: 7500, over: 4, funnel: { registered: 24, assessed: 20 } });
    expect(t).toContain('أنهى القياس 20 من 24، والمسجلون فوق عدد المقاعد 4');
    expect(t).not.toMatch(/undefined|NaN|لا شهادة بعد/);
    expect(at({ value_cents: 0, certified: 0, funnel: { registered: 0 } })).toMatch(/لا شهادة بعد.*لا مشاركين بعد/);
    expect(at({ value_cents: 7500, certified: 1, per_certified: 7500, funnel: { registered: 1, assessed: 1, journey: 1, certified: 1 } })).toContain('أنهى القياس 1 من 1، وفي الرحلة 1، وأكمل بشهادة 1');
  });
  it('رد قيمة متأخر لا يكتب فوق الأحدث', async () => {
    const waits = [];
    const next = () => { reply['admin.org-finance'] = new Promise((r) => { waits.push(r); }); };
    const res = (v) => ({ success: true, currency: 'USD', org: {}, kpis: { value_cents: v, funnel: { registered: 0 } }, rows: [] });
    const Probe = ({ stamp }) => { const [d] = useOrgFinance('o1', true, stamp); return <p>{d ? d.kpis.value_cents : 'يُقرأ'}</p>; };
    next(); await act(async () => { root.render(<Probe stamp={1} />); });
    next(); await act(async () => { root.render(<Probe stamp={2} />); });
    await act(async () => { waits[1](res(200)); });
    await act(async () => { waits[0](res(100)); });
    expect(host.textContent).toBe('200');
    delete reply['admin.org-finance'];
  });
  it('استعمال الرمز بجملته', () => {
    expect(codeUse({ used: 6, max_uses: 20 })).toEqual({ text: '6 من 20', pct: 30 });
    expect(codeUse({ used: 0, max_uses: 20 }).text).toBe('لم يُستعمل، حده 20');
    expect(codeUse({ used: 2 })).toEqual({ text: 'استُعمل مرتين', pct: null });
    expect(codeUse({}).text).toBe('لم يُستعمل');
  });
});

it('مقاسات التبويب لا تتسرب إلى بقية تبويبات الجهة: كل خاصية يعرّفها ملفه لا يقرؤها ملف آخر', () => {
  const dir = join(process.cwd(), 'admin-app/src');
  const css = (f) => readFileSync(join(dir, f), 'utf8');
  const mine = [...new Set(css('org-sponsor.css').match(/--[\w-]+(?=\s*:)/g))];
  expect(mine.length).toBeGreaterThan(5);
  const read = readdirSync(dir).filter((f) => f.endsWith('.css') && f !== 'org-sponsor.css').map(css).join('');
  expect(mine.filter((v) => read.includes(`var(${v})`) || read.includes(`var(${v},`))).toEqual([]);
});
