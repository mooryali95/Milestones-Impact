// @vitest-environment jsdom
// المرحلة 10 من تصور تطبيق القادة: الجهات (شريط مهمة الربط، Meter بمقام صريح، تعميم keepSpot)
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UIProvider } from './ui.jsx';
import { Funnel, UnassignedTask } from './screens/Orgs.jsx';
import { OrgRows, OrgsHead, orgTabs, Seats } from './screens/OrgStage.jsx';
import { keepSpot, takeSpot } from './review-queue.js';
import { trackCounts } from './matrix.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); sessionStorage.clear(); });
afterEach(() => { act(() => root.unmount()); host.remove(); vi.restoreAllMocks(); });
const render = (el) => act(() => root.render(<UIProvider>{el}</UIProvider>));
const src = (p) => readFileSync(resolve(__dirname, p), 'utf8');
const orgs = [{ id: 'o1', name: 'جهة أ' }];

describe('تبويب «بلا جهة»', () => {
  it('يختفي عند الصفر', () => {
    render(<UnassignedTask un={{ total: 0 }} list={orgs} canWrite onOpen={() => {}} />);
    expect(host.querySelector('.org-unassigned')).toBeNull();
  });
  it('من يكتب يرى العدد وزرًا حقيقيًا يفتح onOpen(none)', () => {
    const onOpen = vi.fn();
    render(<UnassignedTask un={{ total: 3, typed: [{ name: 'أرامكو', n: 2 }] }} list={orgs} canWrite onOpen={onOpen} />);
    expect(host.textContent).toContain('3 مشاركين بلا جهة');
    const btn = [...host.querySelectorAll('button')].find((b) => b.textContent === 'افتح قائمتهم وانقلهم');
    act(() => btn.click());
    expect(onOpen).toHaveBeenCalledWith('none');
    expect(host.querySelector('select[aria-label="جهة أرامكو"]')).not.toBeNull();
  });
  it('من لا يملك canWrite يرى العدد وحده بلا زر ولا ربط', () => {
    render(<UnassignedTask un={{ total: 3, typed: [{ name: 'أرامكو', n: 2 }] }} list={orgs} canWrite={false} onOpen={() => {}} />);
    expect(host.textContent).toContain('3 مشاركين بلا جهة');
    expect(host.textContent).not.toContain('انقلهم');
    expect(host.querySelector('button, select')).toBeNull();
  });
  it('لا بطاقة إحصاء «بدون جهة» ولا بطاقة وهمية في الشبكة، والمسار none والشرط !isNone باقيان', () => {
    const o = src('screens/Orgs.jsx');
    expect(o).not.toMatch(/la-org none/);
    expect(o).not.toMatch(/stat-label">بدون جهة/);
    expect(o).toMatch(/const isNone = o\.id === 'none'/);
    expect(o).toMatch(/assignOrgGuarded\(\{ typed_name: t\.name, organization_id: org\.id \}, confirm\)/);
    expect(o).toMatch(/بجهة «\$\{org\.name\}»/);
  });
});

describe('Meter بمقام صريح في الجهات', () => {
  it('القمع: كل مرحلة Meter مقامها المسجلون ومكتوب في التسمية', () => {
    act(() => root.render(<Funnel f={{ registered: 10, started: 4 }} />));
    const ms = [...host.querySelectorAll('[role="meter"]')];
    expect(ms.length).toBeGreaterThan(0);
    for (const m of ms) { expect(m.getAttribute('aria-label')).toMatch(/من المسجلين/); expect(m.getAttribute('aria-valuemax')).toBe('10'); }
  });
  it('المقاعد بمقام العقد «من N مقعدًا»، ولا نسب مضمنة في السطر', () => {
    act(() => root.render(<Seats org={{ seats: 20, seats_used: 12 }} members={16} />));
    const m = host.querySelector('[role="meter"]');
    expect(m.getAttribute('aria-valuemax')).toBe('20');
    expect(m.getAttribute('aria-label')).toBe('المقاعد المشغولة: 12 من 20');
    expect(host.textContent).toContain('12 من 20 مقعدًا');
    act(() => root.render(<Seats org={{ seats: 10, seats_used: 12 }} members={12} />));
    expect(host.textContent).toContain('فوقها 2');
    act(() => root.render(<Seats org={{ seats: null }} members={5} />));
    expect(host.textContent).toContain('بلا حد مقاعد في العقد');
    const o = src('screens/OrgStage.jsx');
    expect(o).not.toMatch(/\* 100\)\.toFixed/);
  });
  it('مقياس المصفوفة مصلح قبلها: السعة لا أكبر قيمة', () => {
    const [c] = trackCounts([{ dates: { p1: 'x' } }, { dates: {} }], [{ key: 'p1', trackId: 't' }, { key: 'p2', trackId: 't' }], [{ id: 't' }]);
    expect(c.cap).toBe(4); expect(c.pct).toBe(25);
  });
  it('قائمة السطر باسم الجهة، والتحرير خلف canWrite', () => {
    const o = src('screens/OrgStage.jsx');
    expect(o).toMatch(/<MoreMenu label=\{`إجراءات: جهة «\$\{o\.name\}»`\}/);
    expect(o).toMatch(/!phoneUi && canWrite && \{ label: 'تحرير'/);
    // في طبقة الهاتف التجريبية وحدها «تحرير» زر ظاهر في السطر (المرحلة 5 من تصور الهاتف)، وما زال خلف canWrite
    expect(o).toMatch(/phoneUi && canWrite && <button type="button" className="stg-act og-edit"[^\n]*>تحرير<\/button>/);
  });
});

describe('تبويبات قائمة الجهات', () => {
  it('الكل وبلا جهة وما فيه أحد وحده، والمختار يبقى ولو فرغ', () => {
    const t = orgTabs({ total: 4, counts: { waiting: 2, full: 0 }, unassigned: 3, on: 'all' });
    expect(t.map((x) => [x.key, x.n])).toEqual([['all', 4], ['none', 3], ['waiting', 2]]);
    expect(orgTabs({ total: 4, counts: {}, unassigned: 0, on: 'full' }).map((x) => x.key)).toEqual(['all', 'full']);
  });
});

describe('أرقام القائمة ونصوصها', () => {
  it('عدد المشاركين والمقاعد من الجهات العاملة وحدها، لا من الموقوفة', () => {
    const list = [
      { id: 'a', status: 'active', seats: 20, seats_used: 6, stats: { total: 6 } }, { id: 'b', status: 'active', stats: { total: 4 } },
      { id: 'c', status: 'inactive', seats: 50, seats_used: 40, stats: { total: 40 } },
    ];
    render(<OrgsHead list={list} un={{}} counts={{}} tabs={[]} on="all" onTab={() => {}} />);
    expect(host.textContent).toContain('جهتان تعملان، فيها 10 مشاركين');
    expect(host.textContent).toContain('شُغل 6 من 20 مقعدًا في عقودها');
  });
  it('سطر الجهة يقول ظاهرًا إن باقي مقاعد العقد المنتهي لا يُمنح، ومن يشغل مقعدًا ورعايته معلقة', () => {
    const sponsor = { contract: { state: 'ended', ends: '2026-11-30' }, pending: { approvals: 0, sponsorship: 0 }, pending_holding_seat: 1 };
    render(<OrgRows rows={[{ id: 'o1', name: 'جهة أ', status: 'active', seats: 50, seats_used: 46, stats: { total: 46 }, sponsor }]} onOpen={() => {}} onEdit={() => {}} copy={() => {}} toast={() => {}} />);
    const t = host.querySelector('.og-seats').textContent;
    expect(t).toMatch(/العقد منتهٍ منذ .+، 4 مقاعد لا تُمنح إلا بتمديد العقد أو استثناء/);
    expect(t).toContain('منها 1 يشغل مقعدًا بإلحاقه في دفعة الجهة ورعايته بانتظار القرار');
  });
});

describe('keepSpot معمم بنطاق', () => {
  it('موضع الجهات لا تستهلكه قائمة المشاركين، ويُستهلك مرة واحدة', () => {
    keepSpot(420, 'o1', 'orgs');
    expect(takeSpot()).toBeNull();
    expect(takeSpot('orgs')).toEqual({ y: 420, id: 'o1' });
    expect(takeSpot('orgs')).toBeNull();
  });
  it('المشاركون كما كانوا بلا نطاق', () => {
    keepSpot(10, 'p1');
    expect(takeSpot()).toEqual({ y: 10, id: 'p1' });
  });
  it('سطر الجهة يحفظ موضعه عند الفتح ويعيده', () => {
    const o = src('screens/Orgs.jsx');
    expect(o).toMatch(/keepSpot\(window\.scrollY, id, 'orgs'\)/);
    expect(o).toMatch(/takeSpot\('orgs'\)/);
    expect(src('screens/OrgStage.jsx')).toMatch(/data-org=\{o\.id\}/);
  });
});
