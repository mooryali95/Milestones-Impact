// @vitest-environment jsdom
// وثيقة الإدارة ووضع الفحص: وثيقة جديدة تُرسم من جديد ويُمحى خطأ سابقها، والفحص حوار مشروط (Tab يدور داخله والصفحة خلفه خاملة)
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GAP_PANEL_AR } from '../../supabase/functions/leaders-api/labels.js';

const render = vi.hoisted(() => ({ impl: null }));
vi.mock('../../shared/capstone-render.js', () => ({ capstoneEmbedHtml: (...a) => render.impl(...a) }));
const { useDocHtml, useGapInspect } = await import('./GapInspect.jsx');
const GapInspect = ({ d }) => { const g = useGapInspect(d); return <>{g.toggle('stg-act')}<button type="button" onClick={g.inspect} data-testid="gap-inspect-btn">فحص</button>{g.panel}{g.dialog}</>; };

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root, host;
afterEach(() => { if (root) act(() => root.unmount()); host?.remove(); root = null; document.getElementById('root')?.remove(); });
const flush = async () => { for (let i = 0; i < 6; i += 1) await act(async () => { await Promise.resolve(); }); };

function Probe({ doc }) { const { html, err } = useDocHtml(doc, true); return <p data-html={html} data-err={err} />; }

describe('useDocHtml', () => {
  it('وثيقة جديدة تُرسم من جديد، والخطأ السابق يُمحى، والوثيقة نفسها لا تُرسم مرتين', async () => {
    const calls = [];
    render.impl = async (doc) => { calls.push(doc); if (doc.bad) throw new Error('x'); return { html: `<b>${doc.v}</b>` }; };
    host = document.createElement('div'); document.body.append(host); root = createRoot(host);
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const bad = { bad: true };
    await act(async () => root.render(<Probe doc={bad} />)); await flush();
    expect(host.querySelector('p').getAttribute('data-err')).toBeTruthy();
    const a = { v: 1 };
    await act(async () => root.render(<Probe doc={a} />)); await flush();
    expect(host.querySelector('p').getAttribute('data-err')).toBe('');
    expect(host.querySelector('p').getAttribute('data-html')).toBe('<b>1</b>');
    const b = { v: 2 };
    await act(async () => root.render(<Probe doc={b} />)); await flush();
    expect(host.querySelector('p').getAttribute('data-html')).toBe('<b>2</b>');
    await act(async () => root.render(<Probe doc={b} />)); await flush();
    expect(calls.length).toBe(3);
    err.mockRestore();
  });
});

describe('وضع الفحص', () => {
  it('Tab يدور داخل الحوار، و#root خامل ما دام مفتوحًا', async () => {
    render.impl = async () => ({ html: '<p>x</p>' });
    const app = document.createElement('div'); app.id = 'root'; document.body.append(app);
    host = document.createElement('div'); app.append(host); root = createRoot(host);
    const d = { doc: { meta: {}, review_levels: { frameworks: [] } } };
    await act(async () => root.render(<GapInspect d={d} />)); await flush();
    await act(async () => host.querySelector('[data-testid="gap-inspect-btn"]').click()); await flush();
    const dlg = document.querySelector('[data-testid="gap-inspect"]');
    expect(dlg).toBeTruthy();
    expect(app.inert).toBe(true);
    const els = [...dlg.querySelectorAll('button, iframe')];
    const last = els[els.length - 1];
    last.focus();
    const ev = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    document.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(els[0]);
    const back = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
    document.dispatchEvent(back);
    expect(document.activeElement).toBe(last);
    await act(async () => document.querySelector('[data-testid="gap-inspect-close"]').click()); await flush();
    expect(app.inert).toBe(false);
    expect(GAP_PANEL_AR.inspect).toBeTruthy();
  });
});
