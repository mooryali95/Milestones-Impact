// @vitest-environment jsdom
// صدق الشاشة (المرحلة 1 من تصور البوت والإنسان، اعتماد المالك 2026-12-06): حالة الجامع من edge_since في التقرير وحده.
// قبل التفعيل: لا «لا بوتات» ولا «بشري» ولا أصفار لحقول بلا مصدر، بل «يبدأ مع تفعيل الجامع». بعده: النصوص القائمة كما هي.
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const report = vi.hoisted(() => ({ current: null }));
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: vi.fn(() => Promise.resolve(report.current)) }));
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast: () => {}, confirm: () => Promise.resolve(true), prompt: () => Promise.resolve('') }) }));

const { default: Visits } = await import('./screens/Visits.jsx');
const V = await import('./visits.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
// رد المسار القديم وحده: كل الصفوف legacy وunknown، والأبعاد التي لا يملؤها إلا الجامع تصل بقيمة فارغة
const base = (edge) => ({
  success: true, v: 2, days: 30, edge_since: edge,
  totals: { visits: 40, views: 90, visitors: 0, engaged: 0, engage_known: 0 }, prev: { visits: 30, views: 70 },
  daily: [], pages: [], landing: [{ label: '/', visits: 40, engaged: 0 }],
  dims: { channel: [{ label: 'direct', visits: 40 }], browser: [{ label: '', visits: 40 }], os: [{ label: '', visits: 40 }], country: [{ label: '', visits: 40 }], device: [{ label: 'mobile', visits: 40 }] },
  classes: [{ label: 'unknown', visits: 40, views: 90 }], bots: [], bot_pages: [], reasons: [], rejections: [], rejections_daily: [], datacenter: [], anomalies: [], dwell: [], events: [],
});
const OFF = () => base(null);
const ON = () => base('2026-12-01T00:00:00Z');

let host, root;
beforeEach(() => { sessionStorage.clear(); localStorage.clear(); host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const open = async (tab, d) => {
  report.current = d;
  window.location.hash = tab ? `#/visits?tab=${tab}` : '#/visits';
  await act(async () => { root.render(<Visits />); });
  for (let i = 0; i < 4; i += 1) await act(async () => {});
  return host.textContent;
};
const classSelect = () => host.querySelector('select[aria-label="الفئة"]');

describe('حالة الجامع: مصدر واحد', () => {
  it('collectorOn من edge_since وحده', () => {
    expect(V.collectorOn({ edge_since: null })).toBe(false);
    expect(V.collectorOn({})).toBe(false);
    expect(V.collectorOn({ edge_since: '2026-12-01T00:00:00Z' })).toBe(true);
  });
  it('تسمية الافتراضي تتبع الحالة، والقيم الخادمية نفسها', () => {
    expect(V.defaultClassAr(false)).toBe('كل الزيارات (غير مصنفة)');
    expect(V.defaultClassAr(true)).toBe('بشري أو غير مصنف');
    expect(V.classOptions(false).map(([k]) => k)).toEqual(V.CLASS_OPTIONS.map(([k]) => k));
    expect(V.filtersText({}, false)).toBe('الفئة: كل الزيارات (غير مصنفة)');
    expect(V.filtersText({})).toBe('الفئة: بشري أو غير مصنف');
    expect(V.requestOf({})).toEqual({ days: 30 });
  });
});

describe('الجامع غير مفعّل', () => {
  it('البوتات: حالة صريحة بدل «لا بوتات»، ومثلها الصفحات المزحوفة وأسباب الاشتباه', async () => {
    const t = await open('bots', OFF());
    expect(t).toContain('جامع التصنيف غير مفعّل بعد، فلا تصنيف للبوتات');
    expect(t).toContain(V.COLLECTOR_HOW_AR);
    expect(t).not.toContain('لا بوتات ولا وكلاء مصنفون');
    expect(t).not.toContain('لا زيارات مشتبهة');
    expect(t).not.toContain('لا صفحات في هذه المدة');
  });
  it('المرشح الافتراضي لا يدعي «بشري»، مع سطر يشرح', async () => {
    const t = await open('', OFF());
    const opt = classSelect().querySelector('option[value=""]');
    expect(opt.textContent).toBe('كل الزيارات (غير مصنفة)');
    expect(t).not.toContain('بشري أو غير مصنف');
    expect(host.querySelector('[data-testid="vs-off-note"]')).not.toBeNull();
    expect(t).toContain('الزيارات (غير مصنفة)');
    expect(t).not.toContain('الزيارات (كل الزيارات');
    // سطر الحالة فوق التبويبات وحده، لا مكررًا تحت الرسم
    expect(t).not.toContain('لم يُفعَّل الجامع بعد');
  });
  it('النظرة العامة: الزوار الفريدون ومعدل التفاعل «يبدأ مع تفعيل الجامع»', async () => {
    await open('', OFF());
    const cards = [...host.querySelectorAll('.stat-card[data-pending]')].map((c) => c.querySelector('.stat-label').textContent);
    expect(cards).toEqual(['متوسط الزوار الفريدين يوميًا', 'معدل التفاعل']);
    expect(host.textContent).not.toMatch(/معدل التفاعل—/);
    // الجملة بحجم السطر الفرعي لا بحجم الرقم الكبير، وبلا تكرار في البطاقة
    for (const c of host.querySelectorAll('.stat-card[data-pending]')) {
      expect(c.querySelector('.stat-value')).toBeNull();
      expect(c.querySelector('[data-pending-value]').className).toBe('stat-sub');
    }
    expect(host.textContent).not.toContain('لا مصدر لها قبل الجامع');
  });
  it('الفئات التي لا تقع قبل الجامع معطلة، والقيم نفسها', async () => {
    await open('', OFF());
    const dis = [...classSelect().querySelectorAll('option')].filter((o) => o.disabled).map((o) => o.value);
    expect(dis.sort()).toEqual(V.CLASS_OPTIONS.map(([k]) => k).filter((k) => !['', 'all', 'unknown'].includes(k)).sort());
    expect(dis).toContain('human');
    expect(dis).not.toContain('unknown');
  });
  it('فئة من رابط قديم قبل الجامع: سطر صريح بدل «لا زيارات» وحده', async () => {
    await open('', OFF());
    expect(host.querySelector('[data-testid="vs-class-pending"]')).toBeNull();
    act(() => root.unmount()); root = createRoot(host);
    await open('overview&class=human', OFF());
    expect(host.querySelector('[data-testid="vs-class-pending"]')?.textContent).toBe(V.CLASS_PENDING_NOTE);
  });
  it('التصدير قبل الجامع بلا أبعاد الجامع وحده، وبعده كما هو', () => {
    const dimsOf = (rows) => new Set(rows.filter((r) => r.section === 'الجمهور' || r.section === 'الاكتساب').map((r) => r.dim));
    const off = dimsOf(V.reportRows(OFF(), false)), on = dimsOf(V.reportRows(ON()));
    for (const k of ['browser', 'os', 'country']) { expect(off.has(V.DIM_AR[k])).toBe(false); expect(on.has(V.DIM_AR[k])).toBe(true); }
    expect(off.has(V.DIM_AR.device)).toBe(true);
    expect(V.reportRows(OFF())).toEqual(V.reportRows(ON()));
  });
  it('الأمن: المرفوض وأعلى دقيقة ومراكز البيانات بلا أصفار', async () => {
    const t = await open('security', OFF());
    const cards = [...host.querySelectorAll('.stat-card[data-pending]')].map((c) => c.querySelector('.stat-label').textContent);
    expect(cards).toEqual(['طلبات مرفوضة', 'أعلى دقيقة', 'من مراكز البيانات']);
    expect(t).not.toContain('لا مرفوض في هذه المدة');
    expect(t).not.toContain('لا بيانات شبكة في هذه المدة');
    expect(t.split(V.PENDING_AR).length - 1).toBe(5);
  });
  it('الجمهور: المتصفح والنظام والمدمج والدولة بلا «غير معروف 100%»، والجهاز واللغة كما هما', async () => {
    const t = await open('audience', OFF());
    expect(t.split(V.PENDING_AR).length - 1).toBe(4);
    // داخل اللوحة: «مباشر أو غير معروف» اسم قناة في المرشحات الإضافية فوقها لا صف جمهور
    expect(host.querySelector('[role="tabpanel"]').textContent).not.toContain('غير معروف');
    expect(t).toContain('جوال');
  });
  it('المحتوى: مدة البقاء والتحويلات، وصفحات الهبوط بلا «تفاعل 0%»', async () => {
    const t = await open('content', OFF());
    expect(t.split(V.PENDING_AR).length - 1).toBe(2);
    expect(t).not.toContain('تفاعل 0%');
    expect(t).not.toContain('لا أحداث خروج');
  });
  it('الاكتساب: الحملات والوسيط، وسطر في منشئ UTM', async () => {
    const t = await open('acquisition', OFF());
    expect(t.split(V.PENDING_AR).length - 1).toBe(2);
    expect(host.querySelector('[data-testid="vs-utm-off"]')).not.toBeNull();
  });
});

describe('الجامع مفعّل: النصوص القائمة كما هي', () => {
  it('البوتات الفارغة «لا بوتات ولا وكلاء مصنفون»', async () => {
    const t = await open('bots', ON());
    expect(t).toContain('لا بوتات ولا وكلاء مصنفون في هذه المدة');
    expect(t).toContain('لا زيارات مشتبهة في هذه المدة.');
    expect(t).not.toContain('جامع التصنيف غير مفعّل');
  });
  it('الافتراضي «بشري أو غير مصنف» بلا سطر الحالة', async () => {
    await open('', ON());
    expect(classSelect().querySelector('option[value=""]').textContent).toBe('بشري أو غير مصنف');
    expect(host.querySelector('[data-testid="vs-off-note"]')).toBeNull();
    expect(host.querySelector('.stat-card[data-pending]')).toBeNull();
  });
  it('الأمن بنصوصه الفارغة القائمة', async () => {
    expect(await open('security', ON())).toContain('لا مرفوض في هذه المدة.');
    expect(host.textContent).not.toContain(V.PENDING_AR);
  });
  it('الاكتساب بنصوصه القائمة وبلا سطر UTM', async () => {
    expect(await open('acquisition', ON())).toContain('لا حملات موسومة في هذه المدة');
    expect(host.querySelector('[data-testid="vs-utm-off"]')).toBeNull();
  });
  it('المحتوى بنصوصه القائمة', async () => {
    expect(await open('content', ON())).toContain('لا أحداث خروج في هذه المدة.');
  });
});
