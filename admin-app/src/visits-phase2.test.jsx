// @vitest-environment jsdom
// زيارات الموقع، المرحلة 2 (تحليل كامل وضبط، 2026-12-06): رقائق من المرشحات المطبقة في الخادم والمرفوضة، ونطاق كل تبويب،
// والمسح يبقي التبويب والموقع والمدة، والمدة المخصصة ترسل from وto، والجذر لا يرشح، وصدق المقاييس (متوسط الزوار، الأيام
// المخفية، نسب التحويل، صفر تحت المرشحات)، وعمود التغير بقاعدة k، وخطوات التسجيل المخفية، ومنشئ UTM، والتصدير الكامل.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const report = vi.hoisted(() => ({ current: null, calls: [] }));
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: vi.fn((a, b) => { report.calls.push(b); return Promise.resolve(report.current); }) }));
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast: () => {}, confirm: () => Promise.resolve(true), prompt: () => Promise.resolve('') }) }));

const S = await import('./screens/Visits.jsx');
const V = await import('./visits.js');
const Visits = S.default;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const ON = (over = {}) => ({
  success: true, v: 2, days: 30, edge_since: '2026-11-01T00:00:00Z', from: '2026-11-06T21:00:00.000Z', to: '2026-12-06T21:00:00.000Z',
  prevFrom: '2026-10-07T21:00:00.000Z', prevTo: '2026-11-06T10:00:00.000Z',
  filters: { class: 'likely_human' }, dropped: [],
  totals: { visits: 40, views: 90, visitors: 30, engaged: 10, engage_known: 20 }, prev: { visits: 30, views: 70 },
  daily: [], prev_daily: [], pages: [], landing: [{ label: '/', visits: 40, engaged: 8 }],
  dims: { channel: [{ label: 'search', visits: 30 }, { label: 'direct', visits: 10 }], device: [{ label: 'mobile', visits: 40 }] },
  prev_by: { channel: { search: 20 }, source: {}, campaign: {}, landing: { '/': 50 }, pages: {} },
  classes: [{ label: 'human', visits: 40, views: 90 }], bots: [], bot_pages: [], reasons: [], rejections: [], rejections_daily: [], datacenter: [], anomalies: [], dwell: [], events: [],
  ...over,
});

let host, root;
beforeEach(() => { sessionStorage.clear(); localStorage.clear(); report.calls = []; host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const open = async (q, d) => {
  report.current = d;
  window.location.hash = q ? `#/visits?${q}` : '#/visits';
  await act(async () => { root.render(<Visits />); });
  for (let i = 0; i < 4; i += 1) await act(async () => {});
  return host.textContent;
};
const qs = () => new URLSearchParams(window.location.hash.split('?')[1] || '');

describe('رسم الأيام: اللون المميز لليوم المختار وحده', () => {
  it('لا يوم مختار أولًا، والسهم يختار يومًا واحدًا ويقول رقمه، والجدول باقٍ', async () => {
    await open('', ON({ daily: [1, 2, 3, 4].map((n) => ({ day: `2026-12-0${n}`, visits: 10 + n, views: 20 + n })) }));
    const on = () => host.querySelectorAll('.vs-chart .is-on');
    expect(host.querySelectorAll('.vs-chart .vs-bar').length).toBeGreaterThan(3);
    expect(on()).toHaveLength(0);
    const press = (key) => act(async () => { host.querySelector('.vs-chart svg').dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })); });
    await press('ArrowRight'); await press('ArrowRight');
    expect(on()).toHaveLength(1);
    expect(host.querySelector('.vs-tip').textContent).toMatch(/زيار/);
    expect(host.textContent).toContain('عرض كجدول');
  });
});

describe('الرقائق من المرشحات المطبقة والمرفوضة', () => {
  it('chipsOf: من d.filters لا من الرابط، والمرفوض «تعذّر تطبيق مرشح»، والفئة الافتراضية بلا رقيقة', () => {
    const d = ON({ filters: { class: 'likely_human', campaign: 'ramadan-2027', path: '/leaders' }, dropped: [{ key: 'country', value: 'sa' }] });
    const c = V.chipsOf(d, { campaign: 'Ramadan-2027', path: '/leaders', country: 'sa' }, 'overview');
    expect(c.map(([k, t, m]) => [k, t, m.dropped])).toEqual([
      ['campaign', 'الحملة: ramadan-2027', false],
      ['path', 'القسم يبدأ بـ /leaders', false],
      ['country', 'تعذّر تطبيق مرشح: الدولة sa', true],
    ]);
  });
  it('الرقيقة المرفوضة تظهر بزر إزالة يمحوها من الرابط', async () => {
    await open('country=sa', ON({ dropped: [{ key: 'country', value: 'sa' }] }));
    const chip = [...host.querySelectorAll('.vs-chip')].find((x) => x.textContent.includes('تعذّر تطبيق مرشح'));
    expect(chip).toBeTruthy();
    expect(chip.className).toContain('flt-chip');
    await act(async () => { chip.querySelector('button').click(); });
    expect(qs().get('country')).toBeNull();
  });
  it('tabScope: البوتات والأمن يتبعان الموقع والمدة وحدهما، فرقيقة القناة باهتة مع سطر وتبقى في الرابط', async () => {
    expect(V.tabScope('bots')).toEqual([]);
    expect(V.tabScope('content')).toEqual(V.FILTER_KEYS);
    await open('tab=security&channel=search', ON({ filters: { class: 'likely_human', channel: 'search' } }));
    const chip = host.querySelector('.vs-chip[data-inactive="1"]');
    expect(chip?.textContent).toContain('القناة');
    expect(chip.getAttribute('title')).toBe(V.INACTIVE_AR);
    expect(host.querySelector('[data-testid="vs-scope-note"]').textContent).toContain(V.SCOPE_NOTE);
    expect(qs().get('channel')).toBe('search');
  });
  it('مسح مرشحات التفصيل يبقي التبويب والموقع والمدة', async () => {
    await open('tab=content&site=mi-home&days=7&channel=search&device=mobile', ON({ filters: { class: 'likely_human', site: 'mi-home', channel: 'search', device: 'mobile' } }));
    const btn = [...host.querySelectorAll('button')].find((b) => b.textContent === 'مسح مرشحات التفصيل');
    await act(async () => { btn.click(); });
    expect(qs().get('tab')).toBe('content');
    expect(qs().get('site')).toBe('mi-home');
    expect(qs().get('days')).toBe('7');
    expect(qs().get('channel')).toBeNull();
    expect(qs().get('device')).toBeNull();
    expect(Object.keys(V.resetPatch()).sort()).toEqual([...V.FILTER_KEYS].sort());
  });
  it('المدة المخصصة ترسل from وto، والشهر الماضي مدى كامل، والمستقبل يُرفض', async () => {
    expect(V.requestOf({ from: '2026-11-01', to: '2026-11-10' })).toMatchObject({ from: '2026-11-01', to: '2026-11-10' });
    expect(V.requestOf({ from: '2026-11-10', to: '2026-11-01' }).from).toBeUndefined();
    const now = Date.parse('2026-12-06T10:00:00Z');
    expect(V.monthRange('lastmonth', now)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(V.monthRange('month', now)).toEqual({ from: '2026-12-01', to: '2026-12-06' });
    expect(V.monthRange('lastmonth', Date.parse('2026-01-05T10:00:00Z'))).toEqual({ from: '2025-12-01', to: '2025-12-31' });
    expect(V.periodOf({ from: '2026-11-01', to: '2026-11-30' }, now)).toBe('lastmonth');
    expect(V.periodOf({ from: '2026-11-02', to: '2026-11-09' }, now)).toBe('custom');
    expect(V.customRange({ from: '2026-12-01', to: '2099-01-01' }, now)).toBeNull();
    await open('from=2026-11-02&to=2026-11-09', ON());
    expect(report.calls.at(-1)).toMatchObject({ from: '2026-11-02', to: '2026-11-09' });
    expect(host.querySelector('input[type=date][aria-label="من"]').value).toBe('2026-11-02');
  });
  it('المدى المخصص لا يتجاوز حد الخادم MAX_DAYS، والعنوان بما طبقه الخادم، والمرفوض يقال', async () => {
    const now = Date.parse('2026-12-06T10:00:00Z');
    expect(V.minFromDay(now)).toBe('2025-11-07');
    expect(V.customRange({ from: '2025-11-06', to: '2026-01-01' }, now)).toBeNull();
    expect(V.customRange({ from: '2025-11-07', to: '2026-01-01' }, now)).toEqual({ from: '2025-11-07', to: '2026-01-01' });
    const { visitFilters } = await import('../../supabase/functions/leaders-api/visit-report.js');
    const bad = visitFilters({ from: '2024-01-01', to: '2024-02-01' }, now);
    expect(bad.days).toBe(30);
    expect(bad.dropped).toEqual([{ key: 'range', value: '2024-01-01 إلى 2024-02-01' }]);
    expect(visitFilters({ from: '2026-11-02', to: '2026-11-09' }, now).dropped).toEqual([]);
    expect(V.chipsOf(ON({ dropped: bad.dropped }), {}).at(-1)[1]).toBe('تعذّر تطبيق المدة المخصصة 2024-01-01 إلى 2024-02-01، والمعروض آخر 30 يومًا');
    // العنوان من d.from وd.to لا من الرابط
    await open('from=2026-11-02&to=2026-11-09', ON({ from: '2026-11-02T21:00:00.000Z', to: '2026-11-09T21:00:00.000Z' }));
    expect(host.querySelector('#vs-range').textContent).toContain('إلى');
    expect(host.querySelector('input[type=date][aria-label="من"]').getAttribute('min')).toBe(V.minFromDay());
  });
  it('بادئة المسار المرمّزة تُعرض بحروفها ومطابقتها تقريبية، والتبويب الجديد يبدأ بلا فرز', () => {
    expect(V.chipText('path', '/leaders')).toBe('القسم يبدأ بـ /leaders');
    expect(V.chipText('path', '/%D8%A7')).toBe('القسم يبدأ بـ /ا (مطابقة تقريبية)');
    expect(V.chipText('path', '/%E0%A4%A')).toContain('مطابقة تقريبية');
  });
  it('الجذر / لا يرشح شيئًا (بادئة كل المسارات)، وما يرفضه الخادم لا يبدو قابلًا للنقر', () => {
    expect(V.filterable('path', '/')).toBe(false);
    expect(V.filterable('path', '/leaders/')).toBe(true);
    expect(V.filterable('channel', 'search')).toBe(true);
    expect(V.filterable('channel', 'nope')).toBe(false);
    expect(V.filterable('country', '')).toBe(false);
    expect(V.filterable('source', V.OTHER)).toBe(false);
  });
});

describe('صدق المقاييس', () => {
  it('متوسط الزوار الفريدين يوميًا: منذ أول يوم جامع، والمخفية في المقام بتقديرها لا خارجه', () => {
    const day = (n) => `2026-12-${String(n).padStart(2, '0')}`;
    // ما قبل الجامع (visitors 0) خارج المقام، ويوم مخفي واحد من خمسة يُقدَّر 2
    expect(V.avgVisitors([{ day: day(1), visitors: 0 }, { day: day(2), visitors: 10 }, { day: day(3), visitors: 20 }, { day: day(4), visitors: 30 }, { day: day(5), visitors: 40 }, { day: day(6), visitors: null, small: true }])).toBe(Math.round(102 / 5));
    expect(V.avgVisitors([{ visitors: 0 }])).toBeNull();
    // موقع ضعيف: تسعة أيام مخفية ويوم بخمسين لا يعطي 50، بل غير متاح
    const weak = [...Array.from({ length: 9 }, (_, i) => ({ day: day(i + 1), visitors: null, small: true })), { day: day(10), visitors: 50 }];
    expect(V.avgVisitors(weak, '2026-11-30T21:00:00Z')).toBeNull();
    expect(V.avgVisitors([{ day: day(2), visitors: 50 }, ...weak.slice(0, 9)])).toBeNull();
    // ما قبل الجامع خارج المقام بيوم التفعيل
    expect(V.avgVisitors([{ day: day(1), visitors: 0, visits: 40 }, { day: day(2), visitors: 10 }, { day: day(3), visitors: 20 }], '2026-12-01T21:00:00Z')).toBe(15);
  });
  it('fillDays تحمل small، والجدول والتلميح «أقل من 5»', async () => {
    const r = V.fillDays([{ day: '2026-12-05', visits: null, views: null, small: true }], 3, Date.parse('2026-12-06T10:00:00Z'));
    expect(r.find((x) => x.day === '2026-12-05')).toMatchObject({ small: true });
    await open('', ON({ daily: [{ day: '2026-12-05', visits: null, views: null, visitors: null, small: true }, { day: '2026-12-04', visits: 9, views: 9, visitors: 8 }] }));
    expect(host.querySelector('[data-small="1"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="vs-legend"]')).not.toBeNull();
    await act(async () => { [...host.querySelectorAll('button')].find((b) => b.textContent === 'عرض كجدول').click(); });
    expect(host.querySelector('.vs-table').textContent).toContain(V.SMALL_AR);
  });
  it('نسب التحويل من كل الزيارات، والفارغ «لا تحويلات في هذه المدة»', async () => {
    expect(V.conversionRate(4, { totals: { visits: 40 } })).toBe(10);
    let t = await open('tab=content', ON());
    expect(t).toContain(S.NO_EVENTS_AR);
    act(() => root.unmount()); root = createRoot(host);
    t = await open('tab=content', ON({ events: [{ label: 'cta_click', n: 12, visits: 8 }] }));
    const li = [...host.querySelectorAll('.vs-list li')].find((x) => x.textContent.includes('نقر زر الدعوة'));
    expect(li.textContent).toContain('20%'); // 8 من 40 زيارة، لا 100% من مجموع الأحداث
    expect(li.textContent).toContain('12 مرة');
  });
  it('صفر تحت المرشحات: بطاقة فارغة واحدة بزرَّي إزالة أحدث مرشح وآخر 90 يومًا، والفرق لا يحمر حين الجارية صفر', async () => {
    expect(V.deltaTone(V.delta(0, 20))).toBe('');
    expect(V.deltaTone(V.delta(10, 20))).toBe('down');
    await open('channel=search', ON({ filters: { class: 'likely_human', channel: 'search' }, totals: { visits: 0, views: 0 } }));
    const card = host.querySelector('[data-testid="vs-empty-filters"]');
    expect(card).not.toBeNull();
    expect(host.querySelectorAll('.vs-stats .stat-card')).toHaveLength(0);
    const btns = [...card.querySelectorAll('button')].map((b) => b.textContent);
    expect(btns).toEqual(['أزل «القناة: بحث»', 'اعرض آخر 90 يومًا']);
  });
  it('خمس بطاقات، ولا شرطة قيمةً، وسطر المقارنة بالتاريخين بلا شرطة', async () => {
    const t = await open('', ON({ totals: { visits: 40, views: 90, engage_known: 0 } }));
    expect(host.querySelectorAll('.vs-stats .stat-card')).toHaveLength(5);
    expect(t).toContain(S.NO_DATA);
    expect(host.querySelector('[data-testid="vs-compare"]').textContent).toMatch(/^مقارنة بـ .+ إلى .+$/);
  });
  it('لا شرطة طويلة ولا قصيرة في نصوص الشاشة وثوابتها', () => {
    for (const p of ['screens/Visits.jsx', 'visits.js']) expect(readFileSync(join(__dirname, p), 'utf8'), p).not.toMatch(/[–—]/);
  });
});

describe('التغير والخطوات والبوتات', () => {
  it('rowChange: لا تغير لصف مخفي أو أقل من k أو «أخرى» أو بلا سابقة', () => {
    expect(V.rowChange({ label: 'search', visits: 30 }, { search: 20 })).toMatchObject({ diff: 10, pct: 50 });
    expect(V.rowChange({ label: 'ai', visits: 3 }, { ai: 20 })).toBeNull();
    expect(V.rowChange({ label: V.OTHER, visits: 30 }, { [V.OTHER]: 20 })).toBeNull();
    expect(V.rowChange({ label: 'x', visits: null, small: true }, { x: 20 })).toBeNull();
    expect(V.rowChange({ label: 'new', visits: 30 }, { search: 20 })).toBeNull();
    expect(V.changeText(V.delta(30, 20))).toBe('▲ 50%');
  });
  it('عمود التغير في القنوات يظهر للقناة ذات السابقة وحدها', async () => {
    await open('tab=acquisition', ON());
    const lis = [...host.querySelectorAll('.vs-list li')];
    expect(lis.find((x) => x.textContent.includes('بحث')).querySelector('.vs-change').textContent).toBe('▲ 50%');
    expect(lis.find((x) => x.textContent.includes('مباشر')).querySelector('.vs-change')).toBeNull();
  });
  it('خطوات التسجيل: الغائب «أقل من 5» حين توجد أحداث، وصفر حين لا شيء، والمخفي مخفي', () => {
    const s = V.funnelSteps({ totals: { visits: 50 }, events: [{ label: 'cta_click', visits: 9, n: 11 }, { label: OTHERS, visits: null, small: true }] });
    expect(s.map((x) => x.visits)).toEqual([50, 9, null, null, null]);
    expect(V.funnelSteps({ totals: { visits: 50 }, events: [] }).map((x) => x.visits)).toEqual([50, 0, 0, 0, 0]);
    expect(V.funnelSteps({ totals: { small: true, visits: null }, events: [] })[0].visits).toBeNull();
  });
  it('البوتات: سطر JavaScript، وعمود robots، وتعليم المحجوب الذي زحف، وملاحظة السقف', async () => {
    const bots = Array.from({ length: 60 }, (_, i) => ({ class: 'ai_agent', label: i === 0 ? 'GPTBot' : `Bot${i}`, ai_kind: 'training', visits: 60 - i, views: 70 - i, paths: 3 }));
    const t = await open('tab=bots', ON({ bots }));
    expect(t).toContain(S.BOTS_JS_LINE);
    expect(host.querySelector('.vs-bots thead').textContent).toContain('سياسة الزحف');
    expect(host.querySelector('.vs-bots tbody tr').textContent).toContain('محجوب في robots');
    expect(t).toContain('زحف رغم حجبه في robots.txt: GPTBot');
    expect(t).toContain('يعرض أعلى 60');
  });
  it('الفرز في الرابط: النقر على المشاهدات يرتب بها ويكتب sort', async () => {
    const pages = [{ site: 'mi-home', path: '/a', visits: 20, views: 21 }, { site: 'mi-home', path: '/b', visits: 10, views: 50 }];
    await open('tab=content', ON({ pages }));
    const th = [...host.querySelectorAll('.vs-pages th button')].find((b) => b.textContent.startsWith('المشاهدات'));
    await act(async () => { th.click(); });
    for (let i = 0; i < 3; i += 1) await act(async () => {});
    expect(qs().get('sort')).toBe('views');
    expect(host.querySelector('.vs-pages tbody tr').textContent).toContain('/b');
  });
});
const OTHERS = V.OTHER;

describe('منشئ UTM والتصدير', () => {
  it('الافتراضي برنامج القادة على mi، والتنبيه لصفحة غير مقيسة، والحملة لاتينية صغيرة', async () => {
    expect(V.UTM_DEFAULT_BASE).toBe('https://mi.sunkvalue.com/leaders/');
    expect(V.measuredBase('https://sunkvalue.com/')).toBe(false);
    expect(V.measuredBase('https://matrix.sunkvalue.com/#/tools')).toBe(true);
    expect(V.utmSlug('Cohort 2027')).toBe('cohort-2027');
    expect(V.utmSlug('حملة رمضان')).toMatch(/^[a-z0-9._-]+$/);
    expect(V.utmUrl(V.UTM_DEFAULT_BASE, { source: 'whatsapp', medium: 'social', campaign: 'رمضان' })).toMatch(/utm_campaign=[a-z0-9-]+$/);
    await open('tab=acquisition', ON());
    expect(host.querySelector('.vs-utm select').value).toBe(V.UTM_DEFAULT_BASE);
    expect(host.querySelector('[data-testid="vs-utm-unmeasured"]')).toBeNull();
  });
  it('reportRows يغطي كل كتلة معروضة بترتيب التبويبات، والعنوان الفرعي بالمرشحات المطبقة والفترة السابقة', () => {
    const d = ON({
      daily: [{ day: '2026-12-01', visits: 9, views: 9, visitors: 6 }], prev_daily: [{ day: '2026-11-01', visits: 9, views: 9, visitors: 4 }],
      events: [{ label: 'cta_click', n: 11, visits: 9 }], dwell: [{ label: '2-10s', visits: 7 }], pages: [{ site: 'mi-home', path: '/', visits: 30, views: 40 }],
      dims: { channel: [{ label: 'search', visits: 30 }], device: [{ label: 'mobile', visits: 40 }] },
      bots: [{ class: 'ai_agent', label: 'GPTBot', visits: 6, views: 6 }], bot_pages: [{ label: '/', views: 6 }], reasons: [{ label: 'burst', visits: 6 }],
      rejections: [{ label: 'bad_origin', n: 7 }], datacenter: [{ day: '2026-12-01', dc: 6, known: 30 }], anomalies: [{ hour: '2026-12-01T10:00:00Z', visits: 50, median: 5 }],
    });
    const rows = V.reportRows(d);
    const sections = [...new Set(rows.map((r) => r.section))];
    expect(sections).toEqual(['الإجمالي', 'الفترة السابقة', 'يوميًا', 'من الزائر', 'من الزيارة إلى التسجيل', 'الاكتساب', 'الجمهور', 'صفحات الهبوط', 'الصفحات', 'مشاهدات الصفحات حسب مدة البقاء', 'التحويلات', 'البوتات والوكلاء', 'ما زحفته البوتات', 'أسباب الاشتباه', 'المرفوض', 'مراكز البيانات يوميًا', 'الساعات الشاذة']);
    expect(rows.find((r) => r.label === 'متوسط الزوار الفريدين يوميًا')).toMatchObject({ visits: 6, prev: 4 });
    expect(rows.find((r) => r.label === 'معدل التفاعل %')).toMatchObject({ visits: 50 });
    expect(rows.find((r) => r.section === 'الاكتساب' && r.label === 'بحث')).toMatchObject({ visits: 30, prev: 20 });
    expect(rows.find((r) => r.section === 'صفحات الهبوط')).toMatchObject({ prev: 50, dim: 'تفاعل 20%' });
    expect(V.REPORT_COLS.map((c) => c.key)).toContain('prev');
    // ما زحفته البوتات مشاهدات وحدها: عمود الزيارات فارغ لا صفر، كما في الشاشة
    expect(rows.find((r) => r.section === 'ما زحفته البوتات')).toMatchObject({ visits: '', views: 6 });
    const dd = ON({ filters: { class: 'likely_human', channel: 'search' }, dropped: [{ key: 'country', value: 'sa' }] });
    expect(S.serverFiltersText(dd, { channel: 'search', country: 'sa' }, true)).toBe('الفئة: بشري أو غير مصنف · القناة: بحث · تعذّر تطبيق مرشح: الدولة sa');
    expect(S.compareText(dd)).toMatch(/ إلى /);
  });
});

describe('طبقة الهاتف وحدها', () => {
  it('على الهاتف بالعلم: المرشحات مطوية خلف «المرشحات (n)» والإضافية داخلها؛ وبلا العلم كما على الحاسوب', async () => {
    const mm = window.matchMedia;
    window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
    document.documentElement.setAttribute('data-mobile-ui', 'on');
    try {
      await open('channel=search', ON({ filters: { class: 'likely_human', channel: 'search' } }));
      const btn = [...host.querySelectorAll('button')].find((b) => b.textContent.startsWith('المرشحات ('));
      expect(btn?.textContent).toBe('المرشحات (1)');
      expect(host.querySelector('select[aria-label="الموقع"]')).toBeNull();
      expect(host.querySelector('.vs-more')).toBeNull();
      await act(async () => { btn.click(); });
      expect(host.querySelector('select[aria-label="الموقع"]')).not.toBeNull();
      expect(host.querySelector('.vs-more')).not.toBeNull();
    } finally {
      document.documentElement.removeAttribute('data-mobile-ui');
      window.matchMedia = mm;
    }
    act(() => root.unmount()); root = createRoot(host);
    await open('', ON());
    expect([...host.querySelectorAll('button')].some((b) => b.textContent.startsWith('المرشحات ('))).toBe(false);
    expect(host.querySelector('select[aria-label="الموقع"]')).not.toBeNull();
  });
});

describe('جملة الصفحة على الهاتف', () => {
  it('على الهاتف سطر وحدها يلتف، وعلى الواسع بجانب العنوان، ولا تُكرر', async () => {
    const mm = window.matchMedia;
    window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
    document.documentElement.setAttribute('data-mobile-ui', 'on');
    try {
      await open('', ON());
      expect(host.querySelector('.page-title-ar')).toBeNull();
      expect(host.querySelector('p.vs-slogan').textContent).toBe(S.VISITS_SLOGAN);
    } finally {
      document.documentElement.removeAttribute('data-mobile-ui');
      window.matchMedia = mm;
    }
    act(() => root.unmount()); root = createRoot(host);
    await open('', ON());
    expect(host.querySelector('.page-title-ar').textContent).toBe(S.VISITS_SLOGAN);
    expect(host.querySelector('p.vs-slogan')).toBeNull();
  });
  it('لون الأعمدة من رمز ينقلب مع الداكن', () => {
    const css = readFileSync(join(__dirname, 'leaders-admin.css'), 'utf8');
    expect(css.match(/--vs-mark: [^;]+/)[0]).toContain('var(--brand-muted)');
  });
});
