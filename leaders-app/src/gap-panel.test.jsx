// @vitest-environment jsdom
// لوحة الفجوات (تصور لوحة الفجوات م4-م6): شارة كل معيار بأيقونة ونص، والخلاصة، و«الفجوات فقط»، وروابط الأدلة إلى الوثيقة،
// وصلاحيات الدور (المستقل بلا رأي آلي ولا درجة سابقة)، والمسودة «غير معروضة»، والقفزة داخل الإطار، وتقرير الإدارة من المصدر نفسه
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import GapPanel from '../../shared/ui/GapPanel.jsx';
import { aiSignal, expertRole, gapSignals, gapView, gapCriteria } from '../../shared/ui/gap-panel.js';
import { docTarget, DOC_SCROLL, listenDocScroll, postDocScroll, scrollDocTo } from '../../shared/ui/doc-scroll.js';
import { gapReportDoc } from '../../shared/ui/gap-report.js';
import { GAP_PANEL_AR } from '../../supabase/functions/leaders-api/labels.js';
import { reviewContext } from './screens/CapstoneReview.jsx';

const FW = [
  { dimension: 'impact', criteria: [{ key: 'case', title: 'وضوح المسوّغ' }] },
  { dimension: 'milestone', criteria: [{ key: 'plan', title: 'واقعية الخطة' }] },
  { dimension: 'leadership', criteria: [{ key: 'lead', title: 'القيادة' }] },
];
const DOC = {
  meta: { status: 'submitted', initiative: 'مبادرة الأثر', participant: { name: 'سارة' }, org: { name: 'جهة' } },
  checks: [{ key: 'raci-a', ok: false, title: 'محاسب واحد', detail: 'مهمة بلا محاسب' }],
  sections: [
    { key: 'problem', title: 'المشكلة', dimension: 'impact', gap: { complete: false, missing: ['الوضع الحالي'] } },
    { key: 'wbs', title: 'تجزئة العمل', dimension: 'milestone', gap: { complete: true, missing: [] } },
    { key: 'governance', title: 'الحوكمة', dimension: 'leadership', draft_hidden: true, gap: { complete: null, missing: [] } },
  ],
};

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
afterEach(() => { act(() => root?.unmount()); host?.remove(); host = root = null; });
const mount = async (el) => { host = document.createElement('div'); document.body.append(host); root = createRoot(host); await act(async () => { root.render(el); }); };

describe('gap-panel.js', () => {
  it('المعايير بإطارها، والرأي الآلي من لوحته الجاهزة', () => {
    expect(gapCriteria(FW).map((c) => c.dimension)).toEqual(['impact', 'milestone', 'leadership']);
    expect(aiSignal({ status: 'ready', criteria: { case: { level: 3 } } })).toEqual({ scores: { case: 3 } });
    expect(aiSignal({ status: 'pending' })).toBeNull();
  });
  it('دور الخبير: المستقل والرأي الثاني واللجنة ومن لا يقرّر لا يرون إلا البنية', () => {
    expect(expertRole(null)).toBe('decider');
    expect(expertRole(null, true)).toBe('blind');
    expect(expertRole({ my_role: 'second' })).toBe('second');
    expect(expertRole({ my_role: 'panel' })).toBe('panel');
    expect(expertRole({ my_role: 'member', can_decide: false })).toBe('blind');
  });
  it('الحالة بالبنية: فجوة من حقل ناقص، ومسودة غير معروضة لا فجوة', () => {
    const v = gapView(FW, gapSignals(DOC), 'blind');
    const by = Object.fromEntries(v.rows.map((r) => [r.key, r]));
    expect(by.case.status).toBe('gap');
    expect(by.case.evidence).toEqual([{ section: 'problem', field: 'الوضع الحالي', key: null }]);
    expect(by.lead.status).toBe('draft_hidden');
    expect(v.tally.gap).toBeGreaterThanOrEqual(1);
  });
  it('المقرِّر يرى التقدير الآلي والمستقل لا يراه', () => {
    const sig = gapSignals(DOC, { ai: { status: 'ready', criteria: { plan: { level: 4 } } } });
    expect(gapView(FW, sig, 'decider').rows.find((r) => r.key === 'plan').basis).toBe('ai');
    expect(gapView(FW, sig, 'second').rows.find((r) => r.key === 'plan').basis).not.toBe('ai');
  });
});

describe('reviewContext: إشارات اللوحة ودور الخبير', () => {
  it('الرأي الثاني بلا درجات ولا رأي آلي', () => {
    const x = reviewContext({ success: true, my_role: 'second', doc: { ...DOC, review_levels: { frameworks: FW } }, ai: { status: 'ready', criteria: { plan: { level: 4 } } } });
    expect(x.role).toBe('second');
    expect(x.signals.sections).toHaveLength(3);
    expect(x.titles.problem).toBe('المشكلة');
  });
});

describe('GapPanel', () => {
  it('الشارات بأيقونة ونص، والخلاصة، و«الفجوات فقط» يُبقي الفجوات وحدها', async () => {
    await mount(<GapPanel frameworks={FW} signals={gapSignals(DOC)} role="blind" />);
    const chips = [...host.querySelectorAll('[data-testid="criterion-status"]')];
    expect(chips).toHaveLength(3);
    expect(chips[0].textContent).toContain(GAP_PANEL_AR.icon.gap);
    expect(chips[0].textContent).toContain('فجوة');
    expect(host.querySelector('[data-testid="gap-tally"]').textContent).toMatch(/مكتمل · .* جزئي · .* فجوة · .* لم يُقيَّم/);
    expect(host.textContent).toContain('مسودة – غير معروضة');
    await act(async () => { host.querySelector('[data-testid="gap-only"]').click(); });
    expect(host.querySelector('[data-testid="gap-only"]').getAttribute('aria-pressed')).toBe('true');
    expect([...host.querySelectorAll('[data-testid="criterion-status"]')].every((c) => c.dataset.status === 'gap')).toBe(true);
  });
  it('رابط الدليل ينادي onJump بالفصل والحقل، وبلا وثيقة تبقى الفجوة نصًا', async () => {
    const onJump = vi.fn();
    await mount(<GapPanel frameworks={FW} signals={gapSignals(DOC)} role="admin" onJump={onJump} titles={{ problem: 'المشكلة' }} />);
    const a = host.querySelector('[data-testid="gap-jump"]');
    expect(a.textContent).toBe('المشكلة: الوضع الحالي');
    await act(async () => { a.click(); });
    expect(onJump).toHaveBeenCalledWith({ section: 'problem', field: 'الوضع الحالي' });
    act(() => root.unmount()); root = null;
    await mount(<GapPanel frameworks={FW} signals={gapSignals(DOC)} role="admin" />);
    expect(host.querySelector('[data-testid="gap-jump"]')).toBeNull();
    expect(host.querySelector('[data-testid="criterion-gaps"]').textContent).toContain('الوضع الحالي');
  });
});

describe('doc-scroll.js', () => {
  const doc = () => new DOMParser().parseFromString('<span id="ch-problem" class="cp-anchor"></span><section>x</section><div class="cp-f" data-sec="wbs" data-field="الحزم" id="sec-wbs-packages">y</div>', 'text/html');
  it('الحقل بالاسم قبل سببه، وإلا بداية الفصل', () => {
    const d = doc();
    expect(docTarget(d, { section: 'wbs', field: 'الحزم: 3 صفوف على الأقل' }).id).toBe('sec-wbs-packages');
    expect(docTarget(d, { section: 'problem', field: 'غائب' }).id).toBe('ch-problem');
    expect(docTarget(d, { section: 'none' })).toBeNull();
  });
  it('داخل إطار بارتفاع محتواه: تمرر الصفحة المضيفة وتنزل تحت شريط التبويبات الملتصق', () => {
    const f = document.createElement('iframe');
    document.body.innerHTML = '<div role="tablist" style="position:sticky;top:0"></div>';
    document.body.appendChild(f);
    const tabs = document.querySelector('[role="tablist"]');
    tabs.getBoundingClientRect = () => ({ top: 0, bottom: 120, height: 120 });
    const fd = f.contentDocument;
    fd.body.innerHTML = '<div data-sec="wbs" data-field="الحزم" id="x"></div>';
    f.getBoundingClientRect = () => ({ top: 50 });
    fd.getElementById('x').getBoundingClientRect = () => ({ top: 900 });
    const x = fd.getElementById('x');
    x.scrollIntoView = vi.fn();
    const spy = vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
    expect(scrollDocTo(fd, { section: 'wbs', field: 'الحزم' })).toBe(true);
    expect(x.scrollIntoView).toHaveBeenCalled();
    expect(spy).toHaveBeenCalledWith(0, 950 - 120 - 12);
    spy.mockRestore();
    document.body.innerHTML = '';
  });
  it('القفزة تمرر وتبرز، والرسالة تصل المستمع', async () => {
    const d = doc();
    const el = d.getElementById('sec-wbs-packages');
    el.scrollIntoView = vi.fn();
    expect(scrollDocTo(d, { section: 'wbs', field: 'الحزم' })).toBe(true);
    expect(el.scrollIntoView).toHaveBeenCalled();
    expect(el.hasAttribute('data-gap-hit')).toBe(true);
    const spy = vi.fn();
    d.getElementById('ch-problem').scrollIntoView = spy;
    const off = listenDocScroll(() => d);
    const fire = (init) => window.dispatchEvent(new MessageEvent('message', init));
    // بلا مصدر، أو من أصل آخر، أو بقيم غير نصية/طويلة: تُتجاهل
    fire({ data: { type: DOC_SCROLL, section: 'problem' } });
    fire({ data: { type: DOC_SCROLL, section: 'problem' }, source: window, origin: 'https://evil.example' });
    fire({ data: { type: DOC_SCROLL, section: { x: 1 } }, source: window });
    fire({ data: { type: DOC_SCROLL, section: 'problem', field: 'x'.repeat(500) }, source: window });
    expect(spy).not.toHaveBeenCalled();
    fire({ data: { type: DOC_SCROLL, section: 'problem' }, source: window, origin: window.location.origin });
    expect(spy).toHaveBeenCalled();
    off();
    const post = vi.fn();
    postDocScroll({ section: 'x', field: 'y' }, { postMessage: post, location: { origin: 'http://a' } });
    expect(post).toHaveBeenCalledWith({ type: DOC_SCROLL, section: 'x', field: 'y' }, 'http://a');
  });
});

describe('تقرير الفجوات للإدارة', () => {
  it('الإطار ← المعيار ← الحالة ← الفجوات بتاريخ الرياض، من الحالة نفسها بدور الإدارة', () => {
    const r = gapReportDoc({ doc: { ...DOC, review_levels: { frameworks: FW } }, checks: DOC.checks }, new Date('2026-12-16T22:30:00Z'));
    expect(r.meta.title).toBe(GAP_PANEL_AR.reportTitle);
    expect(r.meta.rows.find(([k]) => k === 'التاريخ')[1]).toContain('17');
    expect(r.body).toContain('وضوح المسوّغ');
    expect(r.body).toContain('الوضع الحالي');
    expect(r.body).toContain(GAP_PANEL_AR.tally(r.tally));
    expect(r.rows.find((x) => x.key === 'lead').status).toBe('draft_hidden');
  });
});

describe('روابط الفحوص والإفصاح (طلب المالك: أضغط على الفجوة فأنتقل إليها، وصفحة أقل كلامًا)', () => {
  const CD = { meta: { status: 'submitted' }, checks: [{ key: 'wbs-owner', ok: false, title: 'مالك لكل مهمة', detail: 'مهمة بلا مالك' }],
    sections: [{ key: 'wbs', title: 'تجزئة العمل', dimension: 'milestone', gap: { complete: true, missing: [] } }] };
  it('checkTarget: أول فصل ظاهر من فصول الفحص، ولا شيء لفصل مخفي', async () => {
    const { checkTarget } = await import('../../shared/ui/doc-scroll.js');
    expect(checkTarget('raci-cover', [{ key: 'wbs' }])).toEqual({ section: 'wbs' });
    expect(checkTarget('raci-a', [{ key: 'governance', draft_hidden: true }])).toBe(null);
    expect(checkTarget('nope', [])).toBe(null);
    expect(checkTarget('sponsor')).toEqual({ section: 'initiative-charter' });
  });
  it('الفحص المخفق دليل يقفز إلى فصله', async () => {
    const onJump = vi.fn();
    await mount(<GapPanel frameworks={FW} signals={gapSignals(CD)} role="decider" onJump={onJump} titles={{ wbs: 'تجزئة العمل' }} />);
    const b = host.querySelector('[data-testid="gap-jump"][data-check="wbs-owner"]');
    expect(b?.textContent).toBe('مهمة بلا مالك');
    await act(async () => { b.click(); });
    expect(onJump).toHaveBeenCalledWith({ section: 'wbs', field: null });
  });
  it('المستويات مطوية ابتداءً، والتقييم الجاري يظهر «تقييمك الحالي» ولا يرى غيره درجة', async () => {
    const fw = [{ dimension: 'impact', criteria: [{ key: 'case', title: 'وضوح المسوّغ', anchors: ['أ', 'ب', 'ج', 'د'] }] }];
    await mount(<GapPanel frameworks={fw} signals={gapSignals(DOC)} role="second" own={{ case: 3 }} />);
    const d = host.querySelector('[data-testid="criteria-levels"]');
    expect(d.open).toBe(false);
    expect(host.querySelector('[data-testid="criteria-feeds"]').textContent).toContain(GAP_PANEL_AR.ownNow(3, 4));
    expect(host.querySelector('[data-testid="criterion-status"]').getAttribute('title')).toContain('الأساس');
  });
});

describe('blindContext: الرأي الثاني واللجنة', () => {
  it('البنية وحدها: لا درجات ولا رأي آلي، والدور مستقل', async () => {
    const { blindContext } = await import('./screens/CapstoneReview.jsx');
    const x = blindContext({ ...DOC, review_levels: { frameworks: FW, chapters: [] } }, 'second');
    expect(x.role).toBe('second');
    expect(x.scores).toBe(null);
    expect(x.signals.ai).toBe(null);
    expect(x.frameworks).toHaveLength(3);
  });
});
