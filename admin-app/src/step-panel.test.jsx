// @vitest-environment jsdom
// المرحلة 6: لوح الخطوة تفاعليًا: فتح وإغلاق بالنقر وEscape مع إعادة التركيز، والعرض فقط بلا أزرار إجراء، وبلا بريد
import React, { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import InitiativeStepper from './InitiativeStepper.jsx';
import StepPanel from './StepPanel.jsx';
import { decisionState } from '../../supabase/functions/leaders-api/capstone.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const raf = globalThis.requestAnimationFrame;
let host, root;
beforeEach(() => { globalThis.requestAnimationFrame = (f) => { f(); return 0; }; host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); globalThis.requestAnimationFrame = raf; });

const path = [
  { key: 'card', label: 'بطاقة المبادرة', state: 'current', by: 'old@mi.sa', by_role: 'القائد' },
  { key: 'chapters', label: 'الفصول', state: 'todo' },
];
const capstone = { status: 'draft' };
const d = { capstone, sections: [], decision_state: decisionState({ capstone, card: { id: 'c', status: 'submitted', submitted_at: '2026-11-20' }, cardOpen: false }) };
function Host({ canWrite }) {
  const [sel, setSel] = useState(null);
  return <InitiativeStepper path={path} selected={sel} onSelect={setSel} renderPanel={(s) => <StepPanel step={s} d={d} canWrite={canWrite} onAct={() => {}} onClose={() => setSel(null)} />} />;
}
const stepBtn = (k) => host.querySelector(`[data-step="${k}"] button`);
const panel = () => host.querySelector('#ist-panel');

describe('لوح الخطوة', () => {
  it('النقر يفتح والنقر ثانية يغلق، ولوح واحد فقط', async () => {
    await act(async () => root.render(<Host canWrite />));
    await act(async () => stepBtn('card').click());
    expect(stepBtn('card').getAttribute('aria-expanded')).toBe('true');
    expect(panel().dataset.step).toBe('card');
    await act(async () => stepBtn('chapters').click());
    expect(host.querySelectorAll('#ist-panel').length).toBe(1);
    expect(panel().dataset.step).toBe('chapters');
    expect(stepBtn('card').getAttribute('aria-expanded')).toBe('false');
    await act(async () => stepBtn('chapters').click());
    expect(panel()).toBe(null);
  });
  it('Escape يغلق ويعيد التركيز إلى الخطوة', async () => {
    await act(async () => root.render(<Host canWrite />));
    await act(async () => stepBtn('card').click());
    await act(async () => panel().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(panel()).toBe(null);
    expect(document.activeElement).toBe(stepBtn('card'));
  });
  it('الإجراءات نقل تركيز فتبقى للعرض فقط مع تنبيه أن أزرار القرار لا تظهر، ولا بريد', async () => {
    await act(async () => root.render(<Host canWrite />));
    await act(async () => stepBtn('card').click());
    expect(host.querySelector('[data-testid="ist-act-card"]')).not.toBe(null);
    expect(host.querySelector('[data-testid="ist-message"]').textContent).toContain('يومي عمل');
    expect(host.textContent).not.toContain('@');
    await act(async () => root.render(<Host canWrite={false} key="v" />));
    await act(async () => stepBtn('card').click());
    expect(host.querySelector('[data-testid="ist-act-card"]')).not.toBe(null);
    expect(host.querySelector('[data-testid="ist-viewonly"]')).not.toBe(null);
    expect(host.textContent).not.toContain('@');
  });
});
