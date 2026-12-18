// @vitest-environment jsdom
// إصلاحات لوحة الفجوات بعد المراجعة: القفزة في إطارها وحده (قناة)، والحقل بالاسم الكامل قبل ما قبل النقطتين،
// وإطار وضع الفحص لا يحرك الصفحة خلفه، والوثيقة العمياء تقول سبب تعذّر رسمها، وتسميات التقرير والإطار من labels
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { docTarget, DOC_SCROLL, listenDocScroll, postDocScroll, scrollDocTo } from '../../shared/ui/doc-scroll.js';
import { gapReportDoc } from '../../shared/ui/gap-report.js';
import { GAP_PANEL_AR } from '../../supabase/functions/leaders-api/labels.js';

const render = vi.hoisted(() => ({ impl: null }));
vi.mock('./capstone-render.js', () => ({ capstoneEmbedHtml: (...a) => render.impl(...a) }));
const { BlindDocSplit } = await import('./screens/CapstoneReview.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root, host;
afterEach(() => { if (root) act(() => root.unmount()); host?.remove(); root = null; });

describe('doc-scroll: القناة والمطابقة', () => {
  const parse = (h) => new DOMParser().parseFromString(h, 'text/html');
  it('حقلان يشتركان فيما قبل النقطتين: كل واحد إلى نفسه، والمفتاح أولًا', () => {
    const d = parse('<div data-sec="k" data-field="المؤشر: الأساس" id="sec-k-base"></div><div data-sec="k" data-field="المؤشر: المستهدف" id="sec-k-target"></div>');
    expect(docTarget(d, { section: 'k', field: 'المؤشر: المستهدف' }).id).toBe('sec-k-target');
    expect(docTarget(d, { section: 'k', field: 'المؤشر: الأساس' }).id).toBe('sec-k-base');
    expect(docTarget(d, { section: 'k', field: 'المؤشر: المستهدف', key: 'base' }).id).toBe('sec-k-base');
  });
  it('الرسالة بقناة تصل إطارها وحده، وبلا قناة الإطار بلا قناة وحده', () => {
    const mk = () => { const d = parse('<span id="ch-p"></span>'); const s = vi.fn(); d.getElementById('ch-p').scrollIntoView = s; return [d, s]; };
    const [a, sa] = mk();
    const [b, sb] = mk();
    const [c, sc] = mk();
    const offs = [listenDocScroll(() => a, window, null, { channel: 'gap-view' }), listenDocScroll(() => b, window, null, { channel: 'gap-inspect' }), listenDocScroll(() => c)];
    const fire = (data) => window.dispatchEvent(new MessageEvent('message', { data: { type: DOC_SCROLL, section: 'p', ...data }, source: window, origin: window.location.origin }));
    fire({ channel: 'gap-inspect' });
    expect([sa.mock.calls.length, sb.mock.calls.length, sc.mock.calls.length]).toEqual([0, 1, 0]);
    fire({});
    expect([sa.mock.calls.length, sb.mock.calls.length, sc.mock.calls.length]).toEqual([0, 1, 1]);
    offs.forEach((o) => o());
    const post = vi.fn();
    postDocScroll({ section: 'x' }, { postMessage: post, location: { origin: 'http://a' } }, 'gap-view');
    expect(post).toHaveBeenCalledWith({ type: DOC_SCROLL, section: 'x', field: null, channel: 'gap-view' }, 'http://a');
  });
  it('host=false: الإطار المتمرر في داخله لا يمرر الصفحة المضيفة', () => {
    const f = document.createElement('iframe');
    document.body.appendChild(f);
    f.contentDocument.body.innerHTML = '<div data-sec="w" data-field="ح" id="x"></div>';
    const x = f.contentDocument.getElementById('x');
    x.scrollIntoView = vi.fn();
    const spy = vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
    expect(scrollDocTo(f.contentDocument, { section: 'w', field: 'ح' }, { host: false })).toBe(true);
    expect(x.scrollIntoView).toHaveBeenCalled();
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
    f.remove();
  });
});

describe('BlindDocSplit: الرسم المحجوب أو المتعذر', () => {
  const mount = async () => { host = document.createElement('div'); document.body.append(host); root = createRoot(host); await act(async () => root.render(<BlindDocSplit doc={{ sections: [] }} label="x">{(j) => <span data-testid="jump">{j ? 'on' : 'off'}</span>}</BlindDocSplit>)); for (let i = 0; i < 5; i += 1) await act(async () => { await Promise.resolve(); }); };
  it('محجوب: رسالته مكان «جارٍ الرسم»', async () => {
    render.impl = async () => ({ blocked: true, message: 'لا يُعرض الآن' });
    await mount();
    expect(host.querySelector('[data-testid="blind-doc-status"]').textContent).toBe('لا يُعرض الآن');
    expect(host.textContent).not.toContain(GAP_PANEL_AR.rendering);
  });
  it('متعذر: رسالة خطأ لا دوامة', async () => {
    render.impl = async () => { throw new Error('chunk load failed'); };
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    await mount();
    err.mockRestore();
    const t = host.querySelector('[data-testid="blind-doc-status"]').textContent;
    expect(t).toBeTruthy();
    expect(t).not.toBe(GAP_PANEL_AR.rendering);
    expect(host.querySelector('[data-testid="jump"]').textContent).toBe('off');
  });
});

describe('التسميات والأنماط من مصدرها', () => {
  it('أسطر رأس التقرير من GAP_PANEL_AR.reportRows', () => {
    const { meta } = gapReportDoc({ doc: { meta: { initiative: 'م', participant: { name: 'ق' }, org: { name: 'ج' } } } }, new Date('2026-12-01T00:00:00Z'));
    expect(meta.rows.map(([k]) => k)).toEqual(Object.values(GAP_PANEL_AR.reportRows));
  });
  it('أنماط الفجوات المشتركة بلا استعلام وسائط، والفحص لا يتجاوز عرض الهاتف بلا علم', () => {
    const css = readFileSync(join(process.cwd(), 'shared/css/gap-panel.css'), 'utf8');
    expect(css).not.toMatch(/@media/);
    expect(css).toMatch(/\.gap-inspect-body \{[^}]*minmax\(min\(320px, 40%\), 420px\)/);
  });
  it('عمود الاختيار الجماعي ثابت، والعمود بعده يلصق بجواره', () => {
    const css = readFileSync(join(process.cwd(), 'admin-app/src/leaders-admin.css'), 'utf8');
    expect(css).toMatch(/> \.cps-pick \{ position: sticky; inset-inline-start: 0;[^}]*inline-size: 2\.5rem/);
    expect(css).toMatch(/> \.cps-pick \+ :is\(th, td\) \{ inset-inline-start: 2\.5rem; \}/);
  });
});
