// @vitest-environment jsdom
// المرحلة 7 من تصور تطبيق القادة (2026-11-26): شريط واحد من NAV_GROUPS بشكلين بالأنماط، طي غير النشط، aria-current،
// التركيز إلى h1 عند التبديل، ومجموعة «تجريبي» أخيرة مطوية بشارة باهتة
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FEATURE_TABS, navGroups, NAV_GROUPS, TRIAL_GROUP } from './leaders-tabs.js';

// الخلفية: الميزات كلها مطفأة، وكل نداء آخر رد فارغ
vi.mock('./leaders.js', () => ({ L: vi.fn(async (a) => (a === 'admin.settings' ? { success: true, values: {} } : { success: true, orgs: [], unassigned: {} })) }));
vi.mock('../../supabase/functions/leaders-api/features.js', () => ({ featureFlags: () => ({ hall: false, katon: false, f360: false }) }));
vi.mock('./lazy-retry.js', () => ({ lazyRetry: () => () => null, lazyNamed: () => () => null }));

describe('navGroups', () => {
  it('بلا ميزات مخفية هي NAV_GROUPS نفسها', () => {
    expect(navGroups()).toEqual(NAV_GROUPS);
  });
  it('المخفي من FEATURE_TABS وحده ينتقل إلى مجموعة «تجريبي» أخيرة، ولا يتكرر قسم', () => {
    const g = navGroups((k) => k in FEATURE_TABS || k === 'overview');
    expect(g.at(-1)).toEqual([TRIAL_GROUP, ['hall', 'f360', 'katon']]);
    const all = g.flatMap(([, k]) => k);
    expect(new Set(all).size).toBe(all.length);
    expect(all).toContain('overview');
    expect(g.slice(0, -1).flatMap(([, k]) => k).some((k) => k in FEATURE_TABS)).toBe(false);
  });
});

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root, Leaders, Sidebar, reset, resetNav, route;
// القائمة خرجت من شاشة القادة إلى إطار اللوحة (Sidebar.jsx)، فتُرسمان معًا كما في App.jsx
const USER = { name: 'مدير', email: 'a@x.com', role_id: 'super_admin' };
const Shell = () => { const r = route.useRoute(); return <><Sidebar user={USER} ctx="leaders" route={r} pending={null} onContext={() => {}} onSettings={() => {}} onLogout={() => {}} /><Leaders canWrite pending={null} isSuper /></>; };
beforeEach(async () => {
  ({ default: Leaders } = await import('./screens/Leaders.jsx'));
  ({ default: Sidebar } = await import('./Sidebar.jsx'));
  ({ resetNav } = await import('./nav-state.js'));
  route = await import('./route.js');
  resetNav();
  ({ __resetPageHeaderFocus: reset } = await import('./PageHeader.jsx'));
  try { localStorage.clear(); } catch { /* */ }
  window.location.hash = '#/leaders/overview';
  reset();
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); });
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

describe('شريط تطبيق القادة', () => {
  it('شريط واحد (لا يُرسم الشكلان معًا)، والقسم الحالي aria-current=page، و«كل الأقسام» مطوية', async () => {
    await act(async () => root.render(<Shell />));
    await flush();
    expect(host.querySelectorAll('nav[aria-label="أقسام تطبيق القادة"]')).toHaveLength(1);
    expect(host.querySelectorAll('nav[aria-label="أقسام تطبيق القادة"] [aria-current="page"]')).toHaveLength(1);
    expect(host.querySelector('nav[aria-label="أقسام تطبيق القادة"] [aria-current="page"]').textContent).toContain('الرئيسية');
    const grp = (g) => host.querySelector(`[role="group"][aria-label="${g}"]`);
    expect(grp('العمل اليومي')).toBeTruthy();
    expect([...host.querySelectorAll('nav[aria-label="أقسام تطبيق القادة"] [role="group"]')].at(-1).getAttribute('aria-label')).toBe('كل الأقسام');
    const more = host.querySelector('.side-more');
    expect(more.getAttribute('aria-expanded')).toBe('false');
    expect(host.querySelector('.als')).toBeNull();
    await act(async () => more.click());
    const sec = (g) => host.querySelector(`.als section[aria-label="${g}"]`);
    expect([...host.querySelectorAll('.als section')].at(-1).getAttribute('aria-label')).toBe(TRIAL_GROUP);
    expect(sec(TRIAL_GROUP).querySelector('h2').textContent).toBe('تجريبي');
    expect([...sec(TRIAL_GROUP).querySelectorAll('button')].map((b) => b.textContent)).toEqual(['القاعة الحية', 'تقييم 360', 'بنك كاتون'].map((t) => `${t}، مخفي عن المستخدمين`));
    expect(sec('المتابعة').textContent).not.toContain('القاعة الحية');
  });
  it('التبديل بين الأقسام ينقل التركيز إلى h1، والتحميل الأول لا يسحبه', async () => {
    await act(async () => root.render(<Shell />));
    await flush();
    expect(document.activeElement).not.toBe(host.querySelector('h1'));
    const btn = [...host.querySelectorAll('nav button')].find((b) => b.textContent.includes('المشاركون'));
    await act(async () => { btn.click(); window.dispatchEvent(new HashChangeEvent('hashchange')); });
    await flush();
    expect(window.location.hash).toContain('participants');
    expect(host.querySelector('nav[aria-label="أقسام تطبيق القادة"] [aria-current="page"]').textContent).toContain('المشاركون');
    expect(document.activeElement).toBe(host.querySelector('h1'));
  });
});

// المرحلة 6 من تصور لوحة الإدارة: كل رابط قديم يصل إلى بيته الجديد، والرابط العميق يحمل سؤاله (?…) معه
describe('الروابط القديمة بعد إعادة تنظيم الشريط', () => {
  const at = async (hash) => {
    window.location.hash = hash;
    await act(async () => root.render(<Shell />));
    await flush(); await flush();
  };
  it('الاسم البديل القديم يُستبدل بعنوانه الجديد مع فلاتره', async () => {
    await at('#/leaders/guidance-access?q=%D8%B3%D8%A7%D8%B1%D8%A9');
    expect(window.location.hash).toBe('#/leaders/ai/access?q=%D8%B3%D8%A7%D8%B1%D8%A9');
    expect(host.querySelector('nav[aria-label="أقسام تطبيق القادة"] [aria-current="page"]').textContent).toContain('المساعد الذكي');
  });
  it('الاسم البديل بلا سؤال يبقى بلا سؤال', async () => {
    await at('#/leaders/agent');
    expect(window.location.hash).toBe('#/leaders/ai/site');
  });
  it('«مواضع التعثر» برابطها القديم وسؤاله تبقى في مكانها، والتحليل العام صار داخل «الأثر والتحليل»', async () => {
    await at('#/leaders/insight?cohort=c1');
    expect(window.location.hash).toBe('#/leaders/insight?cohort=c1');
    expect(host.querySelector('nav[aria-label="أقسام تطبيق القادة"] [aria-current="page"]').textContent).toContain('مواضع التعثر');
    await at('#/leaders/analytics');
    expect(window.location.hash).toBe('#/leaders/analytics');
    expect(host.querySelectorAll('nav[aria-label="أقسام تطبيق القادة"] [aria-current]')).toHaveLength(1);
    expect(host.querySelector('nav[aria-label="أقسام تطبيق القادة"] [aria-current="true"]').textContent).toContain('الأثر والتحليل');
  });
});
