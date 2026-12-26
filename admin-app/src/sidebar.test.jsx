// @vitest-environment jsdom
// القائمة الجانبية الموحدة (Sidebar.jsx): كل وجهة قائمة باقية برابطها نفسه، ولكل بند أيقونة، والعدّادات والصلاحيات كما كانت
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NAV_GROUPS, OWNER_TABS, PLATFORMS, resolveTab, TAB_LABEL, TABS } from './leaders-tabs.js';
import { NAV_ICON } from './nav-icons.jsx';

vi.mock('./leaders.js', () => ({ L: vi.fn(async () => ({ success: true, values: {} })) }));
vi.mock('../../supabase/functions/leaders-api/features.js', () => ({ featureFlags: () => ({ hall: true, katon: true, f360: true }) }));
let phone = false;
vi.mock('./mobile-ui.js', () => ({ usePhoneUi: () => phone }));
const nav = vi.fn();
vi.mock('./route.js', async (orig) => ({ ...(await orig()), navigate: (...a) => nav(...a) }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root, Sidebar, resetNav;
const onContext = vi.fn(), onSettings = vi.fn(), onLogout = vi.fn();
const SUPER = { name: 'مدير', email: 'a@x.com', role_id: 'super_admin' };
beforeEach(async () => {
  ({ default: Sidebar } = await import('./Sidebar.jsx'));
  ({ resetNav } = await import('./nav-state.js'));
  resetNav(); localStorage.clear(); phone = false;
  for (const f of [nav, onContext, onSettings, onLogout]) f.mockClear();
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); });
const show = (p = {}) => act(async () => { root.render(<Sidebar user={SUPER} ctx="leaders" route={{ ctx: 'leaders', tab: 'overview' }} pending={null} onContext={onContext} onSettings={onSettings} onLogout={onLogout} {...p} />); await new Promise((r) => setTimeout(r, 0)); });
const click = (el) => act(async () => el.click());
// زر القسم في العمود أو في لوحة «كل الأقسام»، باسمه الظاهر كاملًا
const openAll = async () => { if (!host.querySelector('.als')) await click(host.querySelector('.side-more')); };
const named = (scope, t) => [...host.querySelectorAll(`${scope} button`)].filter((x) => [...x.querySelectorAll('span')].some((s) => s.textContent === t));
const type = (t) => act(async () => { const i = host.querySelector('.als-find input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, t); i.dispatchEvent(new Event('input', { bubbles: true })); });
const esc = () => act(async () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
const btn = (t) => [...host.querySelectorAll('button')].find((b) => b.textContent.includes(t));

describe('كل وجهة باقية', () => {
  it('كل قسم بند واحد يفتح رابطه: اليومي في العمود والباقي في «كل الأقسام»، ولا يتكرر بينهما', async () => {
    await show();
    const daily = NAV_GROUPS[0][1];
    const keys = NAV_GROUPS.flatMap(([, k]) => k);
    expect(keys.toSorted()).toEqual(TABS.map(([k]) => k).toSorted());
    for (const k of keys) {
      expect(NAV_ICON[k], k).toBeTruthy();
      await openAll();
      const [col, all] = [named('.la-tabs', TAB_LABEL[k]), named('.als', TAB_LABEL[k])];
      expect([col.length, all.length], k).toEqual(daily.includes(k) ? [1, 0] : [0, 1]);
      if (col[0]) expect(col[0].querySelector('svg'), k).toBeTruthy();
      nav.mockClear(); await click(col[0] || all[0]);
      expect(nav.mock.calls[0][0]).toMatchObject({ ctx: 'leaders', tab: k });
      expect(host.querySelector('.als'), `${k} يغلق اللوحة`).toBeNull();
    }
  });
  it('السياقات السبعة كلها، ولكل منها أيقونة، وتمر بـ onContext', async () => {
    await show();
    expect([...host.querySelectorAll('.ctx-tab')].map((b) => b.dataset.ctx)).toEqual(['leaders', 'contacts']);
    expect(PLATFORMS.map(([k]) => k)).toEqual(['matrix', 'planner', 'sspdf', 'visits', 'ecosystem']);
    for (const k of ['leaders', 'contacts']) { await click(host.querySelector(`.ctx-tab[data-ctx="${k}"]`)); expect(onContext).toHaveBeenLastCalledWith(k); }
    for (const [k, l] of PLATFORMS) { await openAll(); await click(named('.als [aria-label="المنصات الأخرى"]', l)[0]); expect(onContext).toHaveBeenLastCalledWith(k); expect(host.querySelector('.als')).toBeNull(); }
    for (const k of ['contacts', ...PLATFORMS.map(([x]) => x)]) expect(NAV_ICON[k], k).toBeTruthy();
  });
  it('ما فُتح من خارج العمود يظهر بندًا مضاءً تحت «كل الأقسام» وفي اللوحة', async () => {
    await show({ route: { ctx: 'leaders', tab: 'insight' } });
    expect([...host.querySelectorAll('.la-tabs [aria-current="page"]')].map((b) => b.textContent)).toEqual(['مواضع التعثر']);
    await openAll();
    expect([...host.querySelectorAll('.als [aria-current="page"]')].map((b) => b.textContent)).toEqual(['مواضع التعثر']);
    await show({ ctx: 'visits', route: { ctx: 'visits' } });
    expect(host.querySelector('.ctx-tab[data-ctx="visits"]').getAttribute('aria-current')).toBe('page');
  });
  it('البحث والإعدادات والخروج', async () => {
    await show();
    const ask = vi.fn(); window.addEventListener('mi:search', ask);
    await click(host.querySelector('.dash-search-btn')); await click(host.querySelector('.dash-settings-btn')); await click(host.querySelector('.dash-logout'));
    window.removeEventListener('mi:search', ask);
    expect([ask, onSettings, onLogout].map((f) => f.mock.calls.length)).toEqual([1, 1, 1]);
  });
});

describe('الصلاحيات والعدّادات والحال', () => {
  it('أقسام المالك لا تظهر لغيره، وعنوانها يردّه إلى «نظرة عامة»', async () => {
    await show({ user: { ...SUPER, role_id: 'viewer' } });
    await openAll();
    for (const k of OWNER_TABS) { expect(btn(TAB_LABEL[k])).toBeUndefined(); expect(resolveTab({ tab: k }, false).tab).toBe('overview'); expect(resolveTab({ tab: k }, true).tab).toBe(k); }
  });
  it('«كل الأقسام» مطوية تحمل مجموع ما فيها مرئيًا ومسموعًا، والمفتوحة لا تكرره', async () => {
    await show({ pending: { contacts: 2, badges: { total: 5, late: 1, tabs: { handbook: { n: 5, late: 1 } } } } });
    const label = host.querySelector('.side-more');
    expect(label.getAttribute('aria-expanded')).toBe('false');
    expect(label.querySelector('.la-badge').textContent).toBe('5');
    expect(label.getAttribute('aria-label')).toMatch(/^كل الأقسام، .*5/);
    await click(label);
    expect(label.getAttribute('aria-expanded')).toBe('true');
    expect(label.querySelector('.la-badge')).toBeNull();
    expect(label.getAttribute('aria-label')).toBe('كل الأقسام');
    expect(host.querySelector('.als a.side-n').textContent).toContain('5');
    expect(host.querySelector('[data-ctx="contacts"] .ctx-badge').textContent).toBe('2');
  });
  it('العدد رابط يفتح ما ينتظر في قسمه وحده، باسم مسموع فيه العدد والقسم، والصفر لا يظهر', async () => {
    await show({ pending: { badges: { total: 5, late: 1, tabs: { participants: { n: 4, late: 1 }, orgs: { n: 0, late: 0 } } } } });
    const links = [...host.querySelectorAll('.la-tabs a.side-n')];
    const p = links.find((a) => a.getAttribute('href').includes('tab=participants'));
    expect(p.getAttribute('href')).toBe('#/leaders/waiting?tab=participants');
    expect(p.getAttribute('aria-label')).toMatch(/«المشاركون».*4/);
    expect(links.some((a) => a.getAttribute('href').includes('tab=orgs'))).toBe(false);
    expect(links.every((a) => !a.closest('button'))).toBe(true);
  });
  it('من ترك «كل الأقسام» مفتوحة في القائمة السابقة (la.nav.more.v1) تبقى لوحته مطوية حتى يفتحها', async () => {
    localStorage.setItem('la.nav.more.v1', '1');
    await show();
    expect(host.querySelector('.side-more').getAttribute('aria-expanded')).toBe('false');
    expect(host.querySelector('.als')).toBeNull();
  });
  it('لوحة السبرنتات تأخذ العرض: لا قائمة أقسام، والعلامة والبحث والحساب باقية', async () => {
    await show({ route: { ctx: 'leaders', tab: 'programs', id: 'board/p1' } });
    expect(host.querySelector('.side-menu')).toBeNull();
    expect(host.querySelector('.side-more')).toBeNull();
    expect(host.querySelector('.side-brand')).toBeTruthy();
    expect(host.querySelector('.dash-logout')).toBeTruthy();
  });
});

describe('لوحة «كل الأقسام»', () => {
  it('حوار باسمه، يبدأ من البحث، وEsc يمسحه أولًا ثم يغلق ويعيد التركيز إلى الزر', async () => {
    await show();
    const more = host.querySelector('.side-more');
    expect(more.getAttribute('aria-haspopup')).toBe('dialog');
    await click(more);
    const box = host.querySelector('.als');
    expect([box.getAttribute('role'), box.getAttribute('aria-modal'), box.getAttribute('aria-label')]).toEqual(['dialog', 'true', 'كل الأقسام']);
    expect(more.getAttribute('aria-controls')).toBe(box.id);
    expect(document.activeElement).toBe(box.querySelector('input'));
    await type('شهاد');
    await esc();
    expect(box.querySelector('input').value).toBe('');
    expect(host.querySelector('.als')).toBeTruthy();
    await esc();
    expect(host.querySelector('.als')).toBeNull();
    expect(document.activeElement).toBe(more);
  });
  it('البحث يجد القسم باسمه الجديد، ومن كتب الاسم القديم فصاحبه أول النتائج وEnter يفتحه، وما لا يُوجد يُقال ومعه مخرج', async () => {
    await show(); await openAll();
    for (const [was, now] of [['مركز البريد', 'البريد'], ['الرؤية الشاملة', 'مواضع التعثر'], ['جدول التقدم الموحد', 'تقدم الدفعات'], ['قياس الأثر', 'الأثر والتحليل'], ['التحليل العام', 'الأثر والتحليل'], ['الكتاب الأم', 'مراجعة الكتاب وإصداره'], ['كتاب القائد', 'تحرير الكتاب والاختبارات']]) {
      await type(was);
      expect(host.querySelector('.als-found button span').textContent, was).toBe(now);
    }
    await type('الكتاب الأم');
    nav.mockClear();
    await act(async () => host.querySelector('.als-find input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
    expect(nav.mock.calls[0][0]).toMatchObject({ ctx: 'leaders', tab: 'book' });
    await openAll();
    await type('ققققق');
    expect(host.querySelector('.als-none').textContent).toContain('لا قسم بهذا الاسم');
    await click(host.querySelector('.als-none button'));
    expect(host.querySelectorAll('.als section').length).toBeGreaterThan(3);
  });
  it('تُغلق بالنقر خارجها وبتغير الصفحة من تحتها', async () => {
    await show(); await openAll();
    await click(host.querySelector('.als-over'));
    expect(host.querySelector('.als')).toBeNull();
    await openAll();
    await act(async () => window.dispatchEvent(new HashChangeEvent('hashchange')));
    expect(host.querySelector('.als')).toBeNull();
  });
});

describe('طبقة الهاتف', () => {
  it('شريط سفلي بخمسة، و«المزيد» يفتح القائمة ويطويها Escape ويعود التركيز إليه', async () => {
    phone = true;
    await show();
    const more = host.querySelector('.la-nav-toggle');
    expect(host.querySelectorAll('.side-bottom button')).toHaveLength(5);
    expect(more.getAttribute('aria-expanded')).toBe('false');
    await click(more);
    expect(more.getAttribute('aria-expanded')).toBe('true');
    // القائمة المفتوحة فيها كل قسم ليس في الشريط مرة واحدة بلا طي، والمنصات، والخروج، وطريق للإغلاق
    const sheet = host.querySelector('#side-all');
    expect(more.getAttribute('aria-controls')).toBe('side-all');
    expect([sheet.getAttribute('role'), sheet.getAttribute('aria-modal'), sheet.getAttribute('aria-label')]).toEqual(['dialog', 'true', 'كل الأقسام']);
    const bar = ['overview', 'participants', 'capstones', 'programs'];
    for (const [k, l] of TABS) expect(named('#side-all', l), k).toHaveLength(bar.includes(k) ? 0 : 1);
    for (const [k, l] of [['contacts', 'طلبات التواصل'], ...PLATFORMS]) expect(named('#side-all', l), k).toHaveLength(1);
    expect(sheet.querySelector('.dash-logout')).toBeTruthy();
    // على الهاتف لا يقفز لوح المفاتيح: التركيز على اللوحة لا على حقل البحث
    expect(document.activeElement).toBe(sheet);
    await esc();
    expect(more.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(more);
    await click(more);
    await click([...host.querySelectorAll('#side-all button')].find((b) => b.textContent === 'إغلاق'));
    expect(host.querySelector('#side-all')).toBeNull();
    expect(document.activeElement).toBe(more);
  });
});
