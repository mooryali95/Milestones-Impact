// @vitest-environment jsdom
// القائمة الجانبية الموحدة (Sidebar.jsx): كل وجهة قائمة باقية برابطها نفسه، ولكل بند أيقونة، والعدّادات والصلاحيات كما كانت
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NAV_GROUPS, OWNER_TABS, resolveTab, TAB_LABEL, TABS } from './leaders-tabs.js';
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
const btn = (t) => [...host.querySelectorAll('button')].find((b) => b.textContent.includes(t));

describe('كل وجهة باقية', () => {
  it('كل قسم بند واحد يفتح رابطه، وله أيقونة واسم', async () => {
    await show();
    const keys = NAV_GROUPS.flatMap(([, k]) => k);
    expect(keys.toSorted()).toEqual(TABS.map(([k]) => k).toSorted());
    for (const k of keys) {
      expect(NAV_ICON[k], k).toBeTruthy();
      const b = [...host.querySelectorAll('.la-tabs button:not(.la-tab-group-label):not(.ctx-tab)')].filter((x) => x.querySelector('.side-t').textContent === TAB_LABEL[k]);
      expect(b, k).toHaveLength(1);
      expect(b[0].querySelector('svg'), k).toBeTruthy();
      nav.mockClear(); await click(b[0]);
      expect(nav.mock.calls[0][0]).toMatchObject({ ctx: 'leaders', tab: k });
    }
  });
  it('السياقات السبعة كلها، ولكل منها أيقونة، وتمر بـ onContext', async () => {
    await show();
    const all = ['leaders', 'contacts', 'matrix', 'planner', 'sspdf', 'visits', 'ecosystem'];
    expect([...host.querySelectorAll('.ctx-tab')].map((b) => b.dataset.ctx)).toEqual(all);
    for (const k of all) { await click(host.querySelector(`.ctx-tab[data-ctx="${k}"]`)); expect(onContext).toHaveBeenLastCalledWith(k); }
    for (const k of all.slice(1)) expect(NAV_ICON[k], k).toBeTruthy();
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
    for (const k of OWNER_TABS) { expect(btn(TAB_LABEL[k])).toBeUndefined(); expect(resolveTab({ tab: k }, false).tab).toBe('overview'); expect(resolveTab({ tab: k }, true).tab).toBe(k); }
  });
  it('المجموعة المطوية تحمل مجموع ما فيها مرئيًا ومسموعًا، والمفتوحة لا تكرره', async () => {
    await show({ pending: { contacts: 2, badges: { total: 5, late: 1, tabs: { mailcenter: { n: 5, late: 1 } } } } });
    const label = [...host.querySelectorAll('.la-tab-group-label')].find((b) => b.textContent.includes('التشغيل'));
    expect(label.getAttribute('aria-expanded')).toBe('false');
    expect(label.querySelector('.la-badge').textContent).toBe('5');
    expect(label.getAttribute('aria-label')).toMatch(/التشغيل، .*5/);
    await click(label);
    expect(label.getAttribute('aria-expanded')).toBe('true');
    expect(label.querySelector('.la-badge')).toBeNull();
    expect(host.querySelector('[data-ctx="contacts"] .ctx-badge').textContent).toBe('2');
  });
  it('لوحة السبرنتات تأخذ العرض: لا قائمة أقسام، والعلامة والبحث والحساب باقية', async () => {
    await show({ route: { ctx: 'leaders', tab: 'programs', id: 'board/p1' } });
    expect(host.querySelector('#la-nav')).toBeNull();
    expect(host.querySelector('.side-brand')).toBeTruthy();
    expect(host.querySelector('.dash-logout')).toBeTruthy();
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
    // القائمة المفتوحة فيها كل الأقسام بلا طي، والخروج
    expect(host.querySelectorAll('#la-nav .shut')).toHaveLength(0);
    expect(host.querySelector('#la-nav .dash-logout')).toBeTruthy();
    await act(async () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
    expect(more.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(more);
  });
});
